// ── ระบบสัปดาห์ผูกกับรอบรีเซ็ตบอส ────────────────────────────────
// บอสรีเซ็ตทุกวันพฤหัส — หนึ่งสัปดาห์ "สลับ" ที่วันพฤหัส 23:00 เวลาไทย (UTC+7)
// ไฟล์นี้เป็น pure function ใช้ได้ทั้งฝั่ง server และ client

const TZ = 7 * 60 * 60 * 1000; // Asia/Bangkok offset
const DAY = 24 * 60 * 60 * 1000;
const THURSDAY = 4; // 0=Sun ... 4=Thu
const CUTOVER = 23 * 60 * 60 * 1000; // เส้นแบ่งสัปดาห์ = 23:00 ของวันพฤหัส (เลื่อนจาก 00:00)

/** instant (UTC) ของวันพฤหัส 00:00 เวลาไทย ของสัปดาห์ที่ `date` อยู่ */
function thursdayMidnight(date: Date): Date {
  const shifted = new Date(date.getTime() + TZ); // อ่านฟิลด์เป็นเวลาไทย
  const since = (shifted.getUTCDay() - THURSDAY + 7) % 7; // กี่วันนับจากพฤหัสที่แล้ว
  const thaiMidnight =
    Date.UTC(
      shifted.getUTCFullYear(),
      shifted.getUTCMonth(),
      shifted.getUTCDate(),
    ) -
    since * DAY;
  return new Date(thaiMidnight - TZ);
}

/** instant (UTC) ของ "ต้นสัปดาห์" = วันพฤหัส 23:00 เวลาไทย ของสัปดาห์ที่ `date` อยู่
 *  (เลื่อนเวลากลับ 23 ชม. หาพฤหัส 00:00 ของสัปดาห์ที่ถูกต้อง แล้วบวก 23 ชม. คืน) */
export function getWeekStart(date: Date): Date {
  const base = thursdayMidnight(new Date(date.getTime() - CUTOVER));
  return new Date(base.getTime() + CUTOVER);
}

function toDate(w: Date | string): Date {
  return typeof w === "string" ? new Date(w) : w;
}

/** weekStart นี้คือสัปดาห์ปัจจุบันไหม (now อยู่ในช่วงสัปดาห์นั้น) */
export function isCurrentWeek(weekStart: Date | string): boolean {
  return toDate(weekStart).getTime() === getWeekStart(new Date()).getTime();
}

/** วันสิ้นสุดสัปดาห์ (วันพุธ) */
export function getWeekEnd(weekStart: Date | string): Date {
  return new Date(toDate(weekStart).getTime() + 7 * DAY - 1);
}

/** label ภาษาไทย: "12 มิ.ย. – 18 มิ.ย." */
export function formatWeekLabel(weekStart: Date | string): string {
  const ws = toDate(weekStart);
  const end = new Date(ws.getTime() + 6 * DAY);
  const fmt = (d: Date) =>
    d.toLocaleDateString("th-TH", {
      day: "numeric",
      month: "short",
      timeZone: "Asia/Bangkok",
    });
  return `${fmt(ws)} – ${fmt(end)}`;
}

/** ISO string ของสัปดาห์ปัจจุบัน (ใช้เป็น key เริ่มต้น) */
export function currentWeekKey(): string {
  return getWeekStart(new Date()).toISOString();
}
