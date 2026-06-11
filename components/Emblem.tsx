/* eslint-disable @next/next/no-img-element */
// ตรากิลด์ — รองรับทั้ง emoji และรูปที่อัปโหลด (data URL / url)

export function isImageEmblem(value: string): boolean {
  return /^(data:image\/|https?:\/\/)/.test(value);
}

export function Emblem({ value, size }: { value: string; size: number }) {
  if (isImageEmblem(value)) {
    return (
      <img
        src={value}
        alt="ตรากิลด์"
        className="block h-full w-full object-cover"
        draggable={false}
      />
    );
  }
  return (
    <span style={{ fontSize: Math.round(size * 0.56), lineHeight: 1 }}>
      {value}
    </span>
  );
}
