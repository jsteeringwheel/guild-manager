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
// → ตั้งเพดาน 4MB เผื่อ overhead ของ multipart · sync กับ MAX_BYTES ใน
//   app/api/activities/[id]/images/route.ts
export const UPLOAD_MAX_BYTES = 4 * 1024 * 1024;
const UPLOAD_MAX_EDGE = 2560; // ด้านยาวสุดหลังย่อ (px) — ยังอ่านตัวเลขสถิติชัด
const JPEG_QUALITIES = [0.9, 0.8, 0.7, 0.6];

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

// รูปที่เล็กกว่าเพดานส่งไปตามเดิม (คงคุณภาพ/PNG) · ใหญ่กว่า → ย่อขนาด + แปลงเป็น JPEG
// ลดคุณภาพทีละขั้น ถ้ายังไม่พอค่อยลดขนาดด้านลงอีก
export async function shrinkForUpload(file: File): Promise<File> {
  if (file.size <= UPLOAD_MAX_BYTES) return file;

  const img = await loadImage(file);
  let edge = Math.min(UPLOAD_MAX_EDGE, Math.max(img.width, img.height));
  const name = file.name.replace(/\.[^.]+$/, "") + ".jpg";

  for (let round = 0; round < 4; round++) {
    const scale = edge / Math.max(img.width, img.height);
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
      if (blob && blob.size <= UPLOAD_MAX_BYTES) {
        return new File([blob], name, { type: "image/jpeg" });
      }
    }
    edge = Math.round(edge * 0.75);
  }
  throw new Error("รูปใหญ่เกินไป ย่อแล้วยังเกิน 4MB");
}
