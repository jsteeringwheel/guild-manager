// ── ตรรกะกิลด์วอร่วม client/server (pure — ไม่มี DB/DOM) ──────────

export const WAR_ROOM_SIZE = 20; // ห้องวอเข้าได้ฝั่งละ 20 คน (20v20)
export const WAR_STAGES = 3; // จำนวนด่านต่อนัด
export const MAX_WAR_IMAGES = 6; // รูปหลักฐานต่อนัด (ใช้ทั้ง API และ UI)
// ชนิดรูปที่รับ — ตรงกับที่ Claude API อ่านได้
export const WAR_IMAGE_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
] as const;
export type WarImageType = (typeof WAR_IMAGE_TYPES)[number];

export const WAR_CONFLICT_MESSAGE =
  "นัดนี้มีคนแก้ไขไปก่อนแล้ว ให้รีเฟรชแล้วดูอีกที";

export type WarStatus = "joined" | "full" | "absent";
export type WarResult = "win" | "lose" | "draw";

export const WAR_STATUS: {
  value: WarStatus;
  label: string;
  icon: string;
  color: string;
}[] = [
  { value: "joined", label: "มาวอ", icon: "⚔️", color: "var(--green)" },
  { value: "full", label: "ห้องเต็ม", icon: "🚪", color: "var(--orange)" },
  { value: "absent", label: "ไม่มา", icon: "🚫", color: "var(--red)" },
];

export const WAR_RESULT: { value: WarResult; label: string; color: string }[] = [
  { value: "win", label: "ชนะ", color: "var(--green)" },
  { value: "draw", label: "เสมอ", color: "var(--gold)" },
  { value: "lose", label: "แพ้", color: "var(--red)" },
];

export type WarStage = { our: number | null; enemy: number | null };

export type PublicWarEntry = {
  memberId: string | null;
  ign: string;
  status: WarStatus;
  damage: number | null; // หน่วย B
};

export type PublicWar = {
  id: string;
  warDate: string; // "YYYY-MM-DD"
  opponent: string;
  result: WarResult;
  ourScore: number | null;
  enemyScore: number | null;
  stages: WarStage[]; // ยาว WAR_STAGES เสมอ
  seasonPoints: number | null;
  season: number | null;
  note: string;
  recordedBy: string;
  updatedAt: string; // ISO — ใช้เป็น baseUpdatedAt ตอนแก้
  entries: PublicWarEntry[];
  images: { id: string; url: string }[];
};

export type WarInput = Omit<PublicWar, "id" | "updatedAt" | "images">;

// ผลการอ่านรูป 1 รูป (หลังแปลงหน่วย + จับคู่สมาชิกแล้ว)
export type WarReadResult = {
  opponent: string | null;
  ourScore: number | null;
  enemyScore: number | null;
  stages: WarStage[];
  seasonPoints: number | null;
  season: number | null;
  rows: { name: string; memberId: string | null; damage: number | null }[];
};

// ชื่อสำหรับเทียบ: ตัดช่องว่าง + ไม่สนตัวพิมพ์
export function normalizeName(name: string): string {
  return name.normalize("NFKC").replace(/\s+/g, "").toLowerCase();
}

export function resultFromScore(our: number, enemy: number): WarResult {
  return our > enemy ? "win" : our < enemy ? "lose" : "draw";
}

// ตัวคูณแปลงเป็นหน่วย B
const UNIT_TO_B: Record<string, number> = {
  K: 1e-6,
  M: 1e-3,
  B: 1,
  T: 1e3,
};

export function toDamageB(value: number, unit: string): number | null {
  const mul = UNIT_TO_B[unit.toUpperCase()];
  if (!mul || !Number.isFinite(value) || value < 0) return null;
  return Math.round(value * mul * 100) / 100;
}

// อ่านช่องกรอกดาเมจ: "17,381.95" / "17381.95B" / "17.38T" → หน่วย B
// ว่าง = null · อ่านไม่ออก = undefined
export function parseDamageText(text: string): number | null | undefined {
  const t = text.replace(/[,\s]/g, "");
  if (!t) return null;
  const m = /^(\d+(?:\.\d+)?)([KMBT])?$/i.exec(t);
  if (!m) return undefined;
  return toDamageB(Number(m[1]), m[2] ?? "B") ?? undefined;
}

export function formatDamage(b: number): string {
  return `${b.toLocaleString("en-US", { maximumFractionDigits: 2 })}B`;
}

// วันนี้ตามเวลาไทย "YYYY-MM-DD" (en-CA ให้รูปแบบ ISO)
export function todayKey(now: Date = new Date()): string {
  return now.toLocaleDateString("en-CA", { timeZone: "Asia/Bangkok" });
}

export function isDateKey(s: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().startsWith(s);
}

// "2026-12-27" → "อา. 27 ธ.ค. 69"
export function formatWarDate(key: string): string {
  return new Date(`${key}T00:00:00Z`).toLocaleDateString("th-TH", {
    timeZone: "UTC",
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "2-digit",
  });
}

export type MemberWarStat = {
  memberId: string;
  ign: string;
  joined: number;
  full: number;
  absent: number;
  rate: number | null; // % ที่มา (นับคนที่มาแต่ห้องเต็มด้วย) · null = ยังไม่มีข้อมูล
  avgDamage: number | null;
  bestDamage: number | null;
};

// สรุปรายสมาชิก (เฉพาะคนที่ยังอยู่ในกิลด์) เรียง % มา → ดาเมจเฉลี่ย
export function buildMemberStats(
  members: { id: string; ign: string }[],
  wars: PublicWar[],
): MemberWarStat[] {
  const byMember = new Map<string, PublicWarEntry[]>();
  for (const w of wars) {
    for (const e of w.entries) {
      if (!e.memberId) continue;
      const list = byMember.get(e.memberId);
      if (list) list.push(e);
      else byMember.set(e.memberId, [e]);
    }
  }
  return members
    .map((m) => {
      const list = byMember.get(m.id) ?? [];
      const n = (s: WarStatus) => list.filter((e) => e.status === s).length;
      const joined = n("joined");
      const full = n("full");
      const dmg = list.flatMap((e) => (e.damage === null ? [] : [e.damage]));
      return {
        memberId: m.id,
        ign: m.ign,
        joined,
        full,
        absent: n("absent"),
        rate: list.length
          ? Math.round(((joined + full) / list.length) * 100)
          : null,
        avgDamage: dmg.length
          ? dmg.reduce((a, b) => a + b, 0) / dmg.length
          : null,
        bestDamage: dmg.length ? Math.max(...dmg) : null,
      };
    })
    .sort(
      (a, b) =>
        (b.rate ?? -1) - (a.rate ?? -1) ||
        (b.avgDamage ?? -1) - (a.avgDamage ?? -1),
    );
}
