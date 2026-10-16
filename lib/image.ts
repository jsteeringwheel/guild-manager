// ย่อ/ครอบรูปให้เป็นจัตุรัส size×size แล้วคืน data URL (PNG) — ใช้ฝั่ง client
export function resizeToDataUrl(file: File, size: number): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      URL.revokeObjectURL(url);
      const canvas = document.createElement("canvas");
      canvas.width = size;
      canvas.height = size;
      const ctx = canvas.getContext("2d");
      if (!ctx) return reject(new Error("no canvas"));
      // crop แบบ cover (เต็มกรอบ ไม่บีบรูป)
      const scale = Math.max(size / img.width, size / img.height);
      const w = img.width * scale;
      const h = img.height * scale;
      ctx.drawImage(img, (size - w) / 2, (size - h) / 2, w, h);
      resolve(canvas.toDataURL("image/png"));
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("โหลดรูปไม่ได้"));
    };
    img.src = url;
  });
}

// ── ย่อรูปสถิติก่อนอัปโหลด ─────────────────────────────────────
// Vercel Functions รับ request body ได้ไม่เกิน 4.5MB (เกินจะโดนตัดเป็น 413 ก่อนถึงโค้ด)
// → เพดานแข็ง 4MB เผื่อ overhead ของ multipart · sync กับ MAX_BYTES ใน
//   app/api/activities/[id]/images/route.ts
export const UPLOAD_MAX_BYTES = 4 * 1024 * 1024;
// บีบอัดทุกรูปให้เหลือราว ๆ นี้ — อัปเร็วบนเน็ตมือถือ + ประหยัด bucket
const COMPRESS_TARGET_BYTES = 1024 * 1024;
// รูปที่เล็กกว่านี้และขนาดไม่เกิน → ส่งไฟล์เดิม (ไม่ re-encode ให้เสียคมชัดเปล่า ๆ)
const SKIP_BELOW_BYTES = 500 * 1024;
// ด้านยาวสุดหลังย่อ (px) — แคปจอมือถือ (เช่น 1080×2400) ไม่ถูกย่อ ตัวเลขสถิติยังชัด
const UPLOAD_MAX_EDGE = 2400;
const JPEG_QUALITIES = [0.85, 0.75, 0.65, 0.55];
// ชนิดที่ทุก browser เปิดได้ — ถ้าไม่ใช่ (เช่น HEIC) ต้อง re-encode เป็น JPEG เสมอ
const WEB_SAFE_TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif"];

function loadImage(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("เปิดรูปนี้ไม่ได้ ลองแปลงเป็น JPG/PNG ก่อน"));
    };
    img.src = url;
  });
}

function canvasToBlob(canvas: HTMLCanvasElement, quality: number): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", quality));
}

// บีบอัดรูปสถิติก่อนอัปโหลด (ฝั่ง client) — ย่อด้านยาวไม่เกิน UPLOAD_MAX_EDGE แล้วแปลงเป็น JPEG
// ลดคุณภาพทีละขั้นจนต่ำกว่า COMPRESS_TARGET_BYTES · ยังไม่พอ → ลดขนาดด้านลงอีกรอบ
// ทำไม่ถึงเป้าแต่ยังไม่เกินเพดานแข็ง (4MB) ก็ส่งตัวที่เล็กสุดที่ได้
export async function shrinkForUpload(file: File): Promise<File> {
  const img = await loadImage(file);
  const longEdge = Math.max(img.width, img.height);
  if (
    file.size <= SKIP_BELOW_BYTES &&
    longEdge <= UPLOAD_MAX_EDGE &&
    WEB_SAFE_TYPES.includes(file.type)
  ) {
    return file;
  }

  let edge = Math.min(UPLOAD_MAX_EDGE, longEdge);
  const name = file.name.replace(/\.[^.]+$/, "") + ".jpg";
  let best: Blob | null = null;

  for (let round = 0; round < 4; round++) {
    const scale = edge / longEdge;
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(img.width * scale));
    canvas.height = Math.max(1, Math.round(img.height * scale));
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("ย่อรูปไม่ได้ (browser ไม่รองรับ canvas)");
    ctx.fillStyle = "#fff"; // JPEG ไม่มี alpha — พื้นโปร่งใสให้เป็นขาว
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

    for (const q of JPEG_QUALITIES) {
      const blob = await canvasToBlob(canvas, q);
      if (!blob) continue; // บาง browser มือถือคืน null ถ้า canvas ใหญ่/หน่วยความจำไม่พอ
      if (!best || blob.size < best.size) best = blob;
      if (blob.size <= COMPRESS_TARGET_BYTES) {
        return new File([blob], name, { type: "image/jpeg" });
      }
    }
    edge = Math.round(edge * 0.75);
  }

  if (best && best.size <= UPLOAD_MAX_BYTES) {
    return new File([best], name, { type: "image/jpeg" });
  }
  // บีบไม่ได้เลย (canvas คืน null ทุกครั้ง) แต่ไฟล์เดิมเล็กพอ → ส่งของเดิม
  if (file.size <= UPLOAD_MAX_BYTES && WEB_SAFE_TYPES.includes(file.type)) return file;
  throw new Error("รูปใหญ่เกินไป บีบอัดแล้วยังเกิน 4MB");
}
