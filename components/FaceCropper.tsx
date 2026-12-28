"use client";
/* eslint-disable @next/next/no-img-element */

import { useRef, useState } from "react";
import { TOP_N, type WarFace } from "@/lib/guildWar";

type Point = { x: number; y: number };
export type FaceCrop = {
  url: string;
  width: number; // ขนาดจริงของรูป (px)
  height: number;
  size: number; // ด้านของกรอบ (px ของรูปจริง)
  boxes: Point[]; // มุมซ้ายบนของกรอบอันดับ 1-3
  memberIds: (string | null)[]; // null = ใช้คนที่ดาเมจอันดับนั้น
};

const MIN_SIZE = 0.03; // กรอบเล็กสุด/ใหญ่สุด เทียบด้านสั้นของรูป
const MAX_SIZE = 0.5;

const clamp = (v: number, max: number) => Math.max(0, Math.min(v, max));

// ตำแหน่งตัวละครในหน้าสรุปผลของเกม
//  แคปทั้งจอ (วัดจาก 1920×1080): หน้าต่างอยู่กลางจอ ขยายตามความสูง
//  แคปเฉพาะแถบอันดับ (วัดจาก 434×497): ขยายตามความกว้าง
function guessBoxes(width: number, height: number) {
  const full = width / height > 1.2;
  const k = full ? height / 1080 : width / 434;
  const x = full ? width / 2 - 608 * k : 73 * k;
  const [y, gap, size] = full ? [269, 205, 150] : [18, 165, 121];
  const s = Math.min(size * k, width, height);
  return {
    size: s,
    boxes: Array.from({ length: TOP_N }, (_, i) => ({
      x: clamp(x, width - s),
      y: clamp((y + gap * i) * k, height - s),
    })),
  };
}

// รูปที่อยู่บน storage แล้ว: ขอแบบ CORS (ไม่งั้น canvas อ่านไม่ได้)
// ?crop กันไปเจอ cache ของรูปเดียวกันที่โหลดไว้แบบไม่มี CORS
const corsUrl = (url: string) => (url.startsWith("http") ? `${url}?crop` : url);

function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("เปิดรูปนี้เพื่อตัดไม่ได้"));
    img.src = url;
  });
}

export async function cropFaces(crop: FaceCrop): Promise<File[]> {
  const img = await loadImage(crop.url);
  const px = Math.max(1, Math.round(Math.min(crop.size, 320)));
  return Promise.all(
    crop.boxes.map(async (b, i) => {
      const canvas = document.createElement("canvas");
      canvas.width = px;
      canvas.height = px;
      canvas
        .getContext("2d")
        ?.drawImage(img, b.x, b.y, crop.size, crop.size, 0, 0, px, px);
      const blob = await new Promise<Blob | null>((r) =>
        canvas.toBlob(r, "image/png"),
      );
      if (!blob) throw new Error("ตัดรูปตัวละครไม่ได้");
      return new File([blob], `top${i + 1}.png`, { type: "image/png" });
    }),
  );
}

// เลือกรูปหน้าสรุปผล → กรอบ 3 คนขึ้นให้เอง ลาก/ปรับขนาดได้
export function FaceCropper({
  pictures,
  crop,
  memberIds,
  people,
  saved,
  onChange,
  onRemoveSaved,
}: {
  pictures: { id: string; url: string }[];
  crop: FaceCrop | null;
  memberIds: (string | null)[]; // เจ้าของรูปแต่ละกรอบ ณ ตอนนี้
  people: { memberId: string; ign: string }[];
  saved: WarFace[];
  onChange: (crop: FaceCrop | null) => void;
  onRemoveSaved: (id: string) => void;
}) {
  const [error, setError] = useState("");
  const frame = useRef<HTMLDivElement>(null);
  const drag = useRef<{ i: number; dx: number; dy: number } | null>(null);
  const small = { padding: "4px 10px", fontSize: 14 };

  async function pick(raw: string) {
    setError("");
    try {
      const url = corsUrl(raw);
      const { naturalWidth: width, naturalHeight: height } =
        await loadImage(url);
      onChange({
        url,
        width,
        height,
        ...guessBoxes(width, height),
        memberIds: Array(TOP_N).fill(null),
      });
    } catch (e) {
      setError(e instanceof Error ? e.message : "เปิดรูปไม่ได้");
    }
  }

  function moveBox(c: FaceCrop, i: number, x: number, y: number) {
    const to = {
      x: clamp(x, c.width - c.size),
      y: clamp(y, c.height - c.size),
    };
    onChange({ ...c, boxes: c.boxes.map((b, j) => (j === i ? to : b)) });
  }

  function resize(c: FaceCrop, size: number) {
    // ขยายจากกลางกรอบ
    const d = (c.size - size) / 2;
    onChange({
      ...c,
      size,
      boxes: c.boxes.map((b) => ({
        x: clamp(b.x + d, c.width - size),
        y: clamp(b.y + d, c.height - size),
      })),
    });
  }

  // พิกัดนิ้ว/เมาส์ → พิกัดในรูปจริง
  function toImage(c: FaceCrop, e: React.PointerEvent): Point {
    const r = frame.current!.getBoundingClientRect();
    const k = c.width / r.width;
    return { x: (e.clientX - r.left) * k, y: (e.clientY - r.top) * k };
  }

  const short = crop ? Math.min(crop.width, crop.height) : 0;

  return (
    <section className="flex flex-col gap-2">
      <div className="font-display">🏅 รูปตัวละคร Top {TOP_N}</div>
      {saved.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {saved.map((f) => (
            <span key={f.id} className="relative">
              <img
                src={f.url}
                alt={`รูปของ ${people.find((p) => p.memberId === f.memberId)?.ign ?? "สมาชิก"}`}
                style={{ width: 72, height: 72, borderRadius: 8 }}
              />
              <button
                type="button"
                className="btn-pixel btn-red absolute right-0 top-0"
                style={{ padding: "0 7px", fontSize: 14 }}
                aria-label="ลบรูปตัวละครนี้"
                onClick={() => onRemoveSaved(f.id)}
              >
                ✕
              </button>
            </span>
          ))}
        </div>
      )}

      {pictures.length === 0 ? (
        <p className="text-ink-soft" style={{ fontSize: 14 }}>
          เพิ่มรูปหน้าสรุปผล (มีอันดับ DMG กิลด์) ที่ด้านบนก่อน แล้วกลับมาเลือกตัดตรงนี้
        </p>
      ) : (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-ink-soft" style={{ fontSize: 14 }}>
            ตัดจากรูปหน้าสรุปผล:
          </span>
          {pictures.map((p, i) => {
            const on = crop?.url === corsUrl(p.url);
            return (
              <button
                key={p.id}
                type="button"
                aria-pressed={on}
                aria-label={`ตัดตัวละครจากรูป ${i + 1}`}
                onClick={() => pick(p.url)}
                style={{
                  border: `3px solid ${on ? "var(--orange)" : "var(--wood-soft)"}`,
                  borderRadius: 8,
                  overflow: "hidden",
                  cursor: "pointer",
                }}
              >
                <img
                  src={p.url}
                  alt=""
                  style={{ width: 84, height: 50, objectFit: "cover" }}
                />
              </button>
            );
          })}
          {crop && (
            <button
              type="button"
              className="btn-pixel btn-ghost"
              style={small}
              onClick={() => onChange(null)}
            >
              ไม่ใช้
            </button>
          )}
        </div>
      )}
      {error && (
        <p className="text-red" role="alert" style={{ fontSize: 15 }}>
          ⚠ {error}
        </p>
      )}

      {crop && (
        <>
          <p className="text-ink-soft" style={{ fontSize: 14 }}>
            กรอบไม่ตรง ลากเลื่อนได้เลย
          </p>
          <div ref={frame} className="relative select-none overflow-hidden">
            <img
              src={crop.url}
              alt="รูปที่กำลังตัด"
              draggable={false}
              className="block w-full"
            />
            {crop.boxes.map((b, i) => (
              <div
                key={i}
                role="button"
                tabIndex={0}
                aria-label={`กรอบอันดับ ${i + 1} (ลาก หรือใช้ปุ่มลูกศร)`}
                className="absolute"
                style={{
                  left: `${(b.x / crop.width) * 100}%`,
                  top: `${(b.y / crop.height) * 100}%`,
                  width: `${(crop.size / crop.width) * 100}%`,
                  height: `${(crop.size / crop.height) * 100}%`,
                  border: `2px solid var(--medal-${i + 1})`,
                  boxShadow: "0 0 0 1px #000",
                  cursor: "move",
                  touchAction: "none",
                }}
                onPointerDown={(e) => {
                  const p = toImage(crop, e);
                  drag.current = { i, dx: p.x - b.x, dy: p.y - b.y };
                  e.currentTarget.setPointerCapture(e.pointerId);
                }}
                onPointerMove={(e) => {
                  const d = drag.current;
                  if (d?.i !== i) return;
                  const p = toImage(crop, e);
                  moveBox(crop, i, p.x - d.dx, p.y - d.dy);
                }}
                onPointerUp={() => (drag.current = null)}
                onPointerCancel={() => (drag.current = null)}
                onKeyDown={(e) => {
                  const step = {
                    ArrowLeft: [-1, 0],
                    ArrowRight: [1, 0],
                    ArrowUp: [0, -1],
                    ArrowDown: [0, 1],
                  }[e.key];
                  if (!step) return;
                  e.preventDefault();
                  const n = short / 200;
                  moveBox(crop, i, b.x + step[0] * n, b.y + step[1] * n);
                }}
              />
            ))}
          </div>
          <label className="flex items-center gap-2" style={{ fontSize: 14 }}>
            ขนาดกรอบ
            <input
              type="range"
              className="min-w-0 flex-1"
              min={MIN_SIZE}
              max={MAX_SIZE}
              step={0.002}
              value={crop.size / short}
              onChange={(e) => resize(crop, Number(e.target.value) * short)}
            />
          </label>
          <div className="grid grid-cols-3 gap-2">
            {crop.boxes.map((b, i) => (
              <div key={i} className="min-w-0">
                <div
                  aria-label={`ตัวอย่างอันดับ ${i + 1}`}
                  role="img"
                  className="aspect-square w-full rounded-lg"
                  style={{
                    border: `3px solid var(--medal-${i + 1})`,
                    backgroundImage: `url("${crop.url}")`,
                    backgroundSize: `${(crop.width / crop.size) * 100}% ${(crop.height / crop.size) * 100}%`,
                    backgroundPosition: `${(b.x / (crop.width - crop.size || 1)) * 100}% ${(b.y / (crop.height - crop.size || 1)) * 100}%`,
                  }}
                />
                <select
                  className="input-pixel mt-1 w-full"
                  style={{ fontSize: 14, padding: "4px 6px" }}
                  aria-label={`อันดับ ${i + 1} คือใคร`}
                  value={memberIds[i] ?? ""}
                  onChange={(e) =>
                    onChange({
                      ...crop,
                      memberIds: crop.memberIds.map((m, j) =>
                        j === i ? e.target.value : m,
                      ),
                    })
                  }
                >
                  <option value="">ไม่ใช้รูปนี้</option>
                  {people.map((p) => (
                    <option key={p.memberId} value={p.memberId}>
                      {p.ign}
                    </option>
                  ))}
                </select>
              </div>
            ))}
          </div>
        </>
      )}
    </section>
  );
}
