// ── รูปแบบวันเวลาไทย (ใช้ร่วมทุกที่) ────────────────────────────
// fix timeZone + locale ให้ค่าตรงกันทั้ง server/client (กัน hydration mismatch)

const TZ = "Asia/Bangkok";

// วัน + วันที่ + เวลา (ไม่เอาเดือน/ปี) เช่น "พฤ. 12 · 20:30"
export function formatThaiDateTime(iso: string): string {
  const d = new Date(iso);
  const day = d.toLocaleDateString("th-TH", { timeZone: TZ, weekday: "short" });
  const date = d.toLocaleDateString("th-TH", { timeZone: TZ, day: "numeric" });
  const time = d.toLocaleTimeString("th-TH", {
    timeZone: TZ,
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
  return `${day} ${date} · ${time}`;
}
