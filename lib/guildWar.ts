// ── ตรรกะกิลด์วอร์ร่วม client/server (pure — ไม่มี DB/DOM) ──────────

export const WAR_ROOM_SIZE = 20; // ห้องวอร์เข้าได้ฝั่งละ 20 คน (20v20)
export const WAR_STAGES = 3; // จำนวนด่านต่อวอร์
export const MAX_WAR_IMAGES = 6; // รูปหลักฐานต่อวอร์ (ใช้ทั้ง API และ UI)
// ชนิดรูปที่รับ (browser เปิดได้ทุกตัว)
export const WAR_IMAGE_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
] as const;

export const WAR_CONFLICT_MESSAGE = "วอร์นี้มีคนแก้ไขไปก่อนแล้ว ให้รีเฟรชแล้วดูอีกที";

export type WarStatus = "joined" | "full" | "leave" | "absent";
export type WarResult = "win" | "lose" | "draw";

export const WAR_STATUS: {
  value: WarStatus;
  label: string;
  icon: string;
  color: string;
}[] = [
  { value: "joined", label: "มาวอร์", icon: "⚔️", color: "var(--green)" },
  { value: "full", label: "ห้องเต็ม", icon: "🚪", color: "var(--orange)" },
  { value: "leave", label: "แจ้งลา", icon: "📝", color: "var(--purple)" },
  { value: "absent", label: "ไม่มา", icon: "🚫", color: "var(--red)" },
];

export const WAR_RESULT: { value: WarResult; label: string; color: string }[] =
  [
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
  reason: string; // เหตุผลที่ลา — มีเฉพาะ leave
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
  faces: WarFace[]; // รูปตัวละคร Top 3 (ไม่ปนใน images)
  leavePhotos: WarFace[]; // รูปหลักฐานการลา คนละ 1 รูป (ไม่ปนใน images)
};

export type WarFace = { id: string; memberId: string; url: string };

export type WarInput = Omit<
  PublicWar,
  "id" | "updatedAt" | "images" | "faces" | "leavePhotos"
>;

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

// อ่านช่องกรอกดาเมจ: "17,381.95" / "17381.95B" / "17.38T" / "10,348.26B (6%)" → หน่วย B
// ว่าง = null · อ่านไม่ออก = undefined
export function parseDamageText(text: string): number | null | undefined {
  const t = text.replace(/\(\d+%\)/, "").replace(/[,\s]/g, "");
  if (!t) return null;
  const m = /^(\d+(?:\.\d+)?)([KMBT])?$/i.exec(t);
  if (!m) return undefined;
  return (
    Math.round(Number(m[1]) * UNIT_TO_B[(m[2] ?? "B").toUpperCase()] * 100) /
    100
  );
}

// แยกข้อความหลายบรรทัดที่วาง (เช่นก๊อปจาก Live Text / Google Lens) เป็นดาเมจทีละบรรทัด
// "Lv. 262 Hiyosaka 10,348.26B (6%)" → "10,348.26B" · หาเลขท้ายบรรทัดไม่เจอ = คืนบรรทัดเดิมให้คนแก้
export function splitDamageLines(text: string): string[] {
  return text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)
    .map((l) => {
      const m = /(?:^|\s)(\d[\d,]*(?:\.\d+)?\s*[KMBT]?)\s*(?:\(\d+%\))?$/i.exec(
        l,
      );
      return m ? m[1] : l;
    });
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

// ป้ายสั้นใต้กราฟ "27 ธ.ค."
export function formatShortDate(key: string): string {
  return new Date(`${key}T00:00:00Z`).toLocaleDateString("th-TH", {
    timeZone: "UTC",
    day: "numeric",
    month: "short",
  });
}

export function countStatus(w: PublicWar, s: WarStatus): number {
  return w.entries.filter((e) => e.status === s).length;
}

export function totalDamage(w: PublicWar): number {
  return w.entries.reduce((n, e) => n + (e.damage ?? 0), 0);
}

export type MemberWarStat = {
  memberId: string;
  ign: string;
  joined: number;
  full: number;
  leave: number;
  absent: number;
  rate: number | null; // % ที่มา (นับห้องเต็มด้วย · ไม่นับวันที่ลา) · null = ยังไม่มีข้อมูล
  totalDamage: number | null;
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
      const leave = n("leave");
      const counted = list.length - leave;
      const dmg = list.flatMap((e) => (e.damage === null ? [] : [e.damage]));
      const sum = dmg.reduce((a, b) => a + b, 0);
      return {
        memberId: m.id,
        ign: m.ign,
        joined,
        full,
        leave,
        absent: n("absent"),
        rate: counted ? Math.round(((joined + full) / counted) * 100) : null,
        totalDamage: dmg.length ? sum : null,
        avgDamage: dmg.length ? sum / dmg.length : null,
        bestDamage: dmg.length ? Math.max(...dmg) : null,
      };
    })
    .sort(
      (a, b) =>
        (b.rate ?? -1) - (a.rate ?? -1) ||
        (b.avgDamage ?? -1) - (a.avgDamage ?? -1),
    );
}

// ── วางข้อมูลวอร์ (จากหน้าอ่านรูป หรือแชต AI) ──────────────

export type ImportedPlayer = {
  name: string;
  status: "joined" | "full";
  damage: string;
};
export type ImportedWar = {
  warDate?: string;
  opponent?: string;
  result?: WarResult;
  our?: string;
  enemy?: string;
  stages: ({ our: string; enemy: string } | null)[];
  seasonPoints?: string;
  season?: string;
  players: ImportedPlayer[];
};

const RESULT_WORD: Record<string, WarResult> = {
  ชนะ: "win",
  แพ้: "lose",
  เสมอ: "draw",
};

// "คู่แข่ง: X" / "ด่าน 1: 410 - 590" / "มาวอร์:" ตามด้วย "ชื่อ = 17,381.95B" / "ห้องเต็ม:" ตามด้วยชื่อ
// ไม่เจอข้อมูลที่รู้จักเลย = null
export function parseWarText(text: string): ImportedWar | null {
  const out: ImportedWar = {
    stages: Array.from({ length: WAR_STAGES }, () => null),
    players: [],
  };
  let section: ImportedPlayer["status"] | null = null;
  let found = false;
  const int = (v: string) => {
    const n = v.replace(/[,\s]/g, "");
    return /^-?\d{1,9}$/.test(n) ? n : undefined;
  };
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith("```")) continue;
    // รับ "มาวอ" ด้วย: หน้าอ่านรูปยังส่งหัวข้อแบบเดิม
    const head = /^(มาวอ(?:ร์)?|ห้องเต็ม)\s*[:：]$/.exec(line);
    if (head) {
      section = head[1] === "ห้องเต็ม" ? "full" : "joined";
      continue;
    }
    if (section) {
      // ชื่อในเกมมี "=" ได้ → ตัดที่ตัวสุดท้าย
      const at = section === "joined" ? line.lastIndexOf("=") : -1;
      const name = (at < 0 ? line : line.slice(0, at)).trim();
      if (!name) continue;
      out.players.push({
        name,
        status: section,
        damage: at < 0 ? "" : line.slice(at + 1).trim(),
      });
      found = true;
      continue;
    }
    const m = /^([^:：]+)[:：]\s*(.+)$/.exec(line);
    if (!m) continue;
    const key = m[1].trim();
    const value = m[2].trim();
    const stage = /^ด่าน\s*(\d)$/.exec(key);
    if (stage) {
      const s = /^([\d,]+)\s*[-–:]\s*([\d,]+)$/.exec(value);
      const i = Number(stage[1]) - 1;
      if (!s || i < 0 || i >= WAR_STAGES) continue;
      out.stages[i] = { our: int(s[1]) ?? "", enemy: int(s[2]) ?? "" };
    } else if (key === "วันที่" && isDateKey(value)) out.warDate = value;
    else if (key === "คู่แข่ง") out.opponent = value.slice(0, 60);
    else if (key === "ผล") out.result = RESULT_WORD[value];
    else if (key === "แต้มเรา") out.our = int(value);
    else if (key === "แต้มคู่แข่ง") out.enemy = int(value);
    else if (key === "แต้มซีซั่น") out.seasonPoints = int(value);
    else if (key === "ฤดูกาล") out.season = int(value);
    else continue;
    found = true;
  }
  return found ? out : null;
}

// ชื่อในเว็บมักมีชื่อเล่นต่อท้าย "Murasakijang (เจ้า)" → เทียบเฉพาะส่วนหน้า
export function baseName(name: string): string {
  const cut = name.replace(/\s*[(（][^()（）]*[)）]\s*$/, "");
  return normalizeName(cut || name);
}

// ความต่างของชื่อ 0 (เหมือน) – 1 (คนละชื่อ) ใช้เรียงชื่อที่น่าจะใช่
export function nameDistance(a: string, b: string): number {
  const s = [...baseName(a)];
  const t = [...baseName(b)];
  let row = t.map((_, j) => j + 1);
  s.forEach((c, i) => {
    let diag = i;
    let left = i + 1;
    row = row.map((up, j) => {
      const v = Math.min(up + 1, left + 1, diag + (c === t[j] ? 0 : 1));
      diag = up;
      left = v;
      return v;
    });
  });
  return (row[t.length - 1] ?? s.length) / Math.max(s.length, t.length, 1);
}

// ── ตารางแดนเหนือ & ใต้ ──────────────────────────────────────

export const TOP_N = 3; // จำนวนอันดับที่ขึ้นรูปตัวละคร
export const REGION_SIZE = 10; // แดนละ 10 คน: เหนือ 1-10 · ใต้ 11-20

const byDamageDesc = (
  a: { damage: number | null },
  b: { damage: number | null },
) => (b.damage ?? 0) - (a.damage ?? 0);

// แบ่งคนมาวอร์ตามอันดับดาเมจ · rest = เกินอันดับ 20 หรือยังไม่กรอกดาเมจ
export function splitRegions(war: PublicWar) {
  const joined = war.entries.filter((e) => e.status === "joined");
  const ranked = joined.filter((e) => e.damage !== null).sort(byDamageDesc);
  return {
    north: ranked.slice(0, REGION_SIZE),
    south: ranked.slice(REGION_SIZE, REGION_SIZE * 2),
    rest: [
      ...ranked.slice(REGION_SIZE * 2),
      ...joined.filter((e) => e.damage === null),
    ],
  };
}

// รูปตัวละครล่าสุดของแต่ละคน (wars เรียงใหม่ → เก่า ตามที่ API ส่งมา)
export function latestFaces(wars: PublicWar[]): Map<string, string> {
  const map = new Map<string, string>();
  for (const w of wars) {
    for (const f of w.faces) {
      if (!map.has(f.memberId)) map.set(f.memberId, f.url);
    }
  }
  return map;
}

// ── ปฏิทินซีซั่น: วอร์ทุกเสาร์-อาทิตย์ ซีซั่นละ 4 สัปดาห์ ──────────

const DAY_MS = 86_400_000;
const SEASON_DAYS = 28;
// จุดอ้างอิงจากในเกม: ฤดูกาล 22 = 28 ธ.ค. 2026 (จันทร์) – 24 ม.ค. 2027 (อาทิตย์)
// ถ้าเกมเลื่อนรอบ แก้ตรงนี้ที่เดียว · ซีซั่นก่อนหน้านี้ไม่มีปฏิทิน (ยังไม่ได้ใช้ระบบ)
export const FIRST_SEASON = 22;
const FIRST_SEASON_START = Date.parse("2026-12-28T00:00:00Z");
export const WAR_TIME = "20:10 - 20:25"; // เวลาวอร์โดยประมาณ
export const CHILL_TIME = "21:00"; // เลยเวลานี้ (เวลาไทย) ยังไม่มีผล = หยุดวอร์
export const CHILL_LABEL = "หนีสงครามไป Chilling";

const dayMs = (key: string) => Date.parse(`${key}T00:00:00Z`);
const toKey = (ms: number) => new Date(ms).toISOString().slice(0, 10);

export function seasonOf(dateKey: string): number {
  const days = (dayMs(dateKey) - FIRST_SEASON_START) / DAY_MS;
  return FIRST_SEASON + Math.floor(days / SEASON_DAYS);
}

export function isWarDay(dateKey: string): boolean {
  const d = new Date(dayMs(dateKey)).getUTCDay();
  return d === 6 || d === 0;
}

// วันวอร์ล่าสุดที่ผ่านมา (รวมวันนี้) — ค่าเริ่มต้นตอนลงสถิติย้อนหลัง
export function lastWarDay(today: string): string {
  let ms = dayMs(today);
  while (!isWarDay(toKey(ms))) ms -= DAY_MS;
  return toKey(ms);
}

export type SeasonDay = {
  date: string;
  week: number; // 1-4
  wars: PublicWar[];
  // played = ลงผลแล้ว · chill = เลย 3 ทุ่มไม่มีผล · today = วันนี้รอผล · upcoming = ยังไม่ถึง
  state: "played" | "chill" | "today" | "upcoming";
};

// 8 วันวอร์ของซีซั่น · คำนวณตอนเปิดดู ไม่เก็บลง DB → มาลงผลทีหลังได้ ป้าย Chilling หายเอง
export function buildSeasonDays(
  season: number,
  wars: PublicWar[],
  now: number,
): SeasonDay[] {
  const start =
    FIRST_SEASON_START + (season - FIRST_SEASON) * SEASON_DAYS * DAY_MS;
  const today = todayKey(new Date(now));
  return [5, 6, 12, 13, 19, 20, 26, 27].map((offset) => {
    const date = toKey(start + offset * DAY_MS);
    const played = wars.filter((w) => w.warDate === date);
    const closed = now >= Date.parse(`${date}T${CHILL_TIME}:00+07:00`);
    return {
      date,
      week: Math.floor(offset / 7) + 1,
      wars: played,
      state: played.length
        ? "played"
        : closed
          ? "chill"
          : date === today
            ? "today"
            : "upcoming",
    };
  });
}

// ── แจ้งเตือนคนขาด / คนลา ─────────────────────────────────────

export const ABSENT_LIMIT = 2; // ขาดครบ 2 ครั้ง = เข้าคิวจองตั๋ว
export const LEAVE_LIMIT = 3; // ลาเกิน 2 ครั้ง (= ตั้งแต่ครั้งที่ 3) = อาคารขาออก

export type Passenger = {
  memberId: string;
  ign: string;
  trips: { date: string; reason: string; photo?: string }[]; // เก่า → ใหม่
};

// สมาชิกปัจจุบันที่มีสถานะนี้ครบ limit ครั้ง เรียงมาก → น้อย
export function buildPassengers(
  members: { id: string; ign: string }[],
  wars: PublicWar[],
  status: "absent" | "leave",
  limit: number,
): Passenger[] {
  const sorted = [...wars].sort((a, b) => a.warDate.localeCompare(b.warDate));
  return members
    .map((m) => ({
      memberId: m.id,
      ign: m.ign,
      trips: sorted.flatMap((w) =>
        w.entries
          .filter((e) => e.memberId === m.id && e.status === status)
          .map((e) => ({
            date: w.warDate,
            reason: e.reason,
            photo: w.leavePhotos.find((f) => f.memberId === m.id)?.url,
          })),
      ),
    }))
    .filter((p) => p.trips.length >= limit)
    .sort((a, b) => b.trips.length - a.trips.length);
}
