/* eslint-disable @next/next/no-img-element */
// ไอคอนเห็ด (แทน emoji 🍄 ทุกจุด)

export function Mushroom({ size = 24 }: { size?: number }) {
  return (
    <img
      src="/logo.png"
      alt=""
      width={size}
      height={size}
      draggable={false}
      className="inline-block shrink-0 align-middle"
      style={{ objectFit: "contain" }}
    />
  );
}
