// ── ตรรกะร่วมของ "ปาร์ตี้ในตารางบอส" ─────────────────────────────
// ใช้ร่วมกันระหว่างหน้าตารางบอส (ActivityBoard) และ "ลำดับคิวปาร์ตี้บอส" (PartyQueue)
// NO MAGIC: กฎการเรียงปาร์ตี้ตามเวลานัด + ชื่อวัน อยู่ที่ไฟล์นี้ที่เดียว

import type { PartyTime, PublicActivity } from "./serialize";

/** ข้อความเมื่อบันทึกชนกับคนอื่น (ข้อมูลบน server เปลี่ยนไปหลังเราโหลดมา) — ใช้ทั้ง API และ UI */
export const PARTY_CONFLICT_MESSAGE =
  "ข้อมูลปาร์ตี้มีการเปลี่ยนแปลงให้รีเฟรชแล้วดูอีกที";

/** ชื่อวันย่อในรอบบอส (สัปดาห์เริ่มพฤหัส 00:00 เวลาไทย) — index 0-6 จากต้นสัปดาห์ */
export const DAY_LABELS = ["พฤ", "ศ", "ส", "อา", "จ", "อ", "พ"] as const;

/** ชื่อวันเต็ม — index เดียวกับ DAY_LABELS (ใช้เป็นหัวกลุ่มวันในหน้าลำดับปาร์ตี้) */
export const DAY_FULL = [
  "พฤหัสบดี",
  "ศุกร์",
  "เสาร์",
  "อาทิตย์",
  "จันทร์",
  "อังคาร",
  "พุธ",
] as const;

/** เวลาตั้งต้นตอนกดเพิ่มเวลานัดให้ปาร์ตี้ */
export const DEFAULT_PARTY_TIME: PartyTime = { day: 0, start: "20:00" };

/** ป้ายเวลาแบบอ่านง่าย เช่น "พฤ 20:00" */
export function fmtPartyTime(t: PartyTime): string {
  return `${DAY_LABELS[t.day] ?? "?"} ${t.start}`;
}

/**
 * คีย์เรียงปาร์ตี้ตามเวลานัด — วันมาก่อน แล้วค่อยเวลาเริ่ม
 * ปาร์ตี้ที่ยังไม่ตั้งเวลา = ท้ายสุดเสมอ
 */
export function timeRank(t: PartyTime | null | undefined): number {
  if (!t) return Number.POSITIVE_INFINITY;
  const [h, m] = t.start.split(":").map(Number);
  return t.day * 1440 + h * 60 + m;
}

/**
 * ลำดับ partyNo ของตารางหนึ่ง เรียงตามเวลานัด
 * (เวลาเท่ากันหรือยังไม่ตั้งเวลา → เรียงตามเลขปาร์ตี้จริง)
 * `timeOf` ให้ผู้เรียกดึงเวลาจากที่ไหนก็ได้ — draft (Map) หรือข้อมูลที่บันทึกแล้ว (Record)
 */
export function orderedPartyNos(
  partyCount: number,
  timeOf: (partyNo: number) => PartyTime | undefined,
): number[] {
  const list = Array.from({ length: partyCount }, (_, i) => i + 1);
  return list.sort((a, b) => {
    const ra = timeRank(timeOf(a));
    const rb = timeRank(timeOf(b));
    if (ra !== rb) return ra - rb;
    return a - b;
  });
}

// ── คิวลงบอสรวมทุกตาราง (หน้า "ลำดับคิวปาร์ตี้บอส") ────────────────

/** หนึ่งคิว = หนึ่งปาร์ตี้จากตารางใดก็ได้ */
export type QueueItem = {
  key: string;
  activityId: string; // ตารางต้นทาง (ไว้ยิง API ตอนกดเคลียร์)
  partyNo: number; // partyNo จริงใน DB (ไม่ใช่เลขที่ผู้ใช้เห็น)
  time: PartyTime | null;
  bosses: string[]; // บอสของตารางนั้น (ว่าง = ใช้ชื่อตารางแทน)
  title: string;
  partyLabel: number; // เลขปาร์ตี้ที่ผู้ใช้เห็น (ลำดับตามเวลาในตารางนั้น)
  cleared: boolean;
  collectStats: boolean; // ตารางนี้เปิดให้แนบรูปสถิติไหม
  members: { ign: string; slotNo: number; absent: boolean }[];
  images: PublicActivity["images"]; // รูปสถิติของปาร์ตี้นี้
};

/** กลุ่มตามวัน — day = null คือ "ยังไม่กำหนดเวลา" (ท้ายสุด) */
export type DayGroup = { day: number | null; items: QueueItem[] };

/**
 * รวมทุกปาร์ตี้ของสัปดาห์ที่เลือกเป็นคิวเดียว แล้วจัดกลุ่มตามวัน
 * ลำดับ: เวลา (วันก่อน→เวลาเริ่ม) → ลำดับตารางที่หัวกิลด์จัดไว้ → เลขปาร์ตี้
 * ปาร์ตี้ที่ยังไม่ตั้งเวลาไปอยู่กลุ่มท้ายสุด
 */
export function buildPartyQueue(
  activities: PublicActivity[],
  weekStart: string,
): DayGroup[] {
  const items: (QueueItem & { actIndex: number })[] = [];

  activities
    .filter((a) => a.weekStart === weekStart)
    .forEach((a, actIndex) => {
      orderedPartyNos(a.partyCount, (p) => a.partyTimes[String(p)]).forEach(
        (partyNo, idx) => {
          const members = a.signups
            .filter((s) => s.partyNo === partyNo)
            .sort((x, y) => x.slotNo - y.slotNo)
            .map((s) => ({
              ign: s.ign,
              slotNo: s.slotNo,
              absent: a.absentSlots.includes(`${partyNo}:${s.slotNo}`),
            }));
          items.push({
            key: `${a.id}:${partyNo}`,
            activityId: a.id,
            partyNo,
            time: a.partyTimes[String(partyNo)] ?? null,
            bosses: a.bosses,
            title: a.title,
            partyLabel: idx + 1,
            cleared: a.clearedParties.includes(partyNo),
            collectStats: a.collectStats,
            members,
            images: a.images.filter((im) => im.partyNo === partyNo),
            actIndex,
          });
        },
      );
    });

  items.sort((a, b) => {
    const ra = timeRank(a.time);
    const rb = timeRank(b.time);
    if (ra !== rb) return ra - rb;
    if (a.actIndex !== b.actIndex) return a.actIndex - b.actIndex;
    return a.partyLabel - b.partyLabel;
  });

  // จัดกลุ่มตามวัน (ลำดับที่เรียงมาแล้วคงอยู่)
  const out: DayGroup[] = [];
  for (const it of items) {
    const day = it.time ? it.time.day : null;
    const last = out[out.length - 1];
    if (last && last.day === day) last.items.push(it);
    else out.push({ day, items: [it] });
  }
  return out;
}

/**
 * แยกคิวเป็น 2 ชุด: ยังไม่เคลียร์ (ขึ้นก่อน) กับเคลียร์แล้ว (ลงท้าย)
 * ลำดับภายในแต่ละชุดยังเป็นลำดับเดิม (วัน → เวลา) และกลุ่มวันที่ว่างจะถูกตัดทิ้ง
 */
export function splitQueueByCleared(groups: DayGroup[]): {
  pending: DayGroup[];
  cleared: DayGroup[];
  clearedCount: number;
} {
  const pending: DayGroup[] = [];
  const cleared: DayGroup[] = [];
  let clearedCount = 0;

  for (const g of groups) {
    const todo = g.items.filter((i) => !i.cleared);
    const done = g.items.filter((i) => i.cleared);
    if (todo.length) pending.push({ day: g.day, items: todo });
    if (done.length) {
      cleared.push({ day: g.day, items: done });
      clearedCount += done.length;
    }
  }

  return { pending, cleared, clearedCount };
}
