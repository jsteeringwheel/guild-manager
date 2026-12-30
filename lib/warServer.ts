import type { GuildWar, GuildWarEntry, GuildWarImage } from "@prisma/client";
import { authorizeContribute, type ContributeAuth } from "./auth";
import {
  isDateKey,
  normalizeName,
  WAR_STAGES,
  type PublicWar,
  type WarResult,
  type WarStage,
  type WarStatus,
} from "./guildWar";
import { prisma } from "./prisma";

// ── ฝั่งเซิร์ฟเวอร์ของกิลด์วอร์: serialize / validate / สิทธิ์แก้ ──────

// รูปตัวละครเก็บในตาราง GuildWarImage เดียวกัน แยกด้วยชื่อไฟล์ (ไม่ต้องแก้ schema)
export const FACE_MARK = "/face-";
export const LEAVE_MARK = "/leave-"; // รูปหลักฐานการลา
export const personPrefix = (mark: string, memberId: string) =>
  `${mark}${memberId}-`;
function personImages(images: GuildWarImage[], mark: string) {
  return images.flatMap((im) => {
    const at = im.path.indexOf(mark);
    if (at < 0) return [];
    const memberId = im.path.slice(at + mark.length).split("-")[0];
    return [{ id: im.id, memberId, url: im.url }];
  });
}

// เหตุผลที่ลาเก็บต่อท้ายสถานะ "leave:ติดงาน" (ไม่ต้องแก้ schema)
const LEAVE_PREFIX = "leave:";
const MAX_REASON = 200;
function readStatus(raw: string): { status: WarStatus; reason: string } {
  return raw.startsWith(LEAVE_PREFIX)
    ? { status: "leave", reason: raw.slice(LEAVE_PREFIX.length) }
    : { status: raw as WarStatus, reason: "" };
}

type WarRow = GuildWar & { entries: GuildWarEntry[]; images: GuildWarImage[] };

function parseStages(raw: string | null): WarStage[] {
  let arr: unknown = [];
  try {
    arr = raw ? JSON.parse(raw) : [];
  } catch {
    // ใช้ค่าว่าง
  }
  return cleanStages(arr);
}

// ตัด editKey ออกเสมอ — เลือกส่งทีละ field
export function toPublicWar(w: WarRow): PublicWar {
  return {
    id: w.id,
    warDate: w.warDate,
    opponent: w.opponent,
    result: w.result as WarResult,
    ourScore: w.ourScore,
    enemyScore: w.enemyScore,
    stages: parseStages(w.stages),
    seasonPoints: w.seasonPoints,
    season: w.season,
    note: w.note ?? "",
    recordedBy: w.recordedBy ?? "",
    updatedAt: w.updatedAt.toISOString(),
    entries: w.entries.map((e) => ({
      memberId: e.memberId,
      ign: e.ign,
      ...readStatus(e.status),
      damage: e.damage,
    })),
    images: w.images
      .filter(
        (im) => !im.path.includes(FACE_MARK) && !im.path.includes(LEAVE_MARK),
      )
      .map((im) => ({ id: im.id, url: im.url })),
    faces: personImages(w.images, FACE_MARK),
    leavePhotos: personImages(w.images, LEAVE_MARK),
  };
}

// จำนวนเต็มในช่วงของ Int4 · อย่างอื่น = null
function cleanInt(v: unknown, min = 0): number | null {
  if (typeof v !== "number" || !Number.isInteger(v)) return null;
  return v >= min && v <= 2_000_000_000 ? v : null;
}

function cleanStages(v: unknown): WarStage[] {
  const arr = Array.isArray(v) ? v : [];
  return Array.from({ length: WAR_STAGES }, (_, i) => ({
    our: cleanInt(arr[i]?.our),
    enemy: cleanInt(arr[i]?.enemy),
  }));
}

const STATUSES: WarStatus[] = ["joined", "full", "leave", "absent"];
const RESULTS: WarResult[] = ["win", "lose", "draw"];
const MAX_ENTRIES = 300;

type CleanEntry = {
  memberId: string | null;
  ign: string;
  status: string; // ค่าที่เขียนลง DB (ลา = "leave:เหตุผล")
  damage: number | null;
};

// ตรวจ body ของ POST/PATCH → ข้อมูลพร้อมเขียน DB หรือข้อความ error
// สมาชิกที่ไม่ได้ส่งมา = "ไม่มา" · memberSince (ตอนแก้วอร์เก่า) = เวลาที่ลงวอร์นั้น
// คนที่เข้ากิลด์หลังจากนั้นจะไม่ถูกนับว่าขาด
export async function cleanWarInput(
  guildId: string,
  body: unknown,
  memberSince?: Date,
) {
  const b = (body && typeof body === "object" ? body : {}) as Record<
    string,
    unknown
  >;
  const text = (v: unknown, max: number) =>
    typeof v === "string" ? v.trim().slice(0, max) : "";

  const warDate = text(b.warDate, 10);
  if (!isDateKey(warDate)) return { error: "วันที่ไม่ถูกต้อง" };
  const opponent = text(b.opponent, 60);
  if (!opponent) return { error: "กรอกชื่อกิลด์คู่แข่งก่อน" };
  const result = RESULTS.find((r) => r === b.result);
  if (!result) return { error: "เลือกผลแพ้/ชนะก่อน" };

  const members = await prisma.member.findMany({
    where: { guildId },
    select: { id: true, ign: true, createdAt: true },
  });
  const ignById = new Map(members.map((m) => [m.id, m.ign]));

  const seen = new Set<string>();
  const entries: CleanEntry[] = [];
  const raw = Array.isArray(b.entries) ? b.entries.slice(0, MAX_ENTRIES) : [];
  for (const e of raw) {
    const status = STATUSES.find((s) => s === e?.status);
    if (!status) continue;
    // สมาชิกที่ถูกเตะไปแล้วระหว่างกรอก → เก็บเป็นชื่อเฉย ๆ (memberId null) ไม่ทิ้งสถิติ
    const id = typeof e.memberId === "string" ? e.memberId : "";
    const memberId = ignById.has(id) ? id : null;
    const ign = memberId ? ignById.get(memberId)! : text(e.ign, 40);
    if (!ign) continue;
    const key = memberId ?? `name:${normalizeName(ign)}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const dmg = e.damage;
    const damage =
      status === "joined" &&
      typeof dmg === "number" &&
      Number.isFinite(dmg) &&
      dmg >= 0
        ? Math.round(dmg * 100) / 100
        : null;
    entries.push({
      memberId,
      ign,
      status:
        status === "leave" ? LEAVE_PREFIX + text(e.reason, MAX_REASON) : status,
      damage,
    });
  }
  for (const m of members) {
    if (seen.has(m.id) || (memberSince && m.createdAt > memberSince)) continue;
    entries.push({
      memberId: m.id,
      ign: m.ign,
      status: "absent",
      damage: null,
    });
  }

  const stages = cleanStages(b.stages);
  const hasStage = stages.some((s) => s.our !== null || s.enemy !== null);
  return {
    entries,
    data: {
      warDate,
      opponent,
      opponentKey: normalizeName(opponent),
      result,
      ourScore: cleanInt(b.ourScore),
      enemyScore: cleanInt(b.enemyScore),
      stages: hasStage ? JSON.stringify(stages) : null,
      seasonPoints: cleanInt(b.seasonPoints, -1_000_000),
      season: cleanInt(b.season, 1),
      note: text(b.note, 500) || null,
      recordedBy: text(b.recordedBy, 40) || null,
    },
  };
}

// แก้/ลบวอร์ = หัวกิลด์/admin หรือคนที่ลงวอร์นั้นเอง (x-war-key) ซึ่งยังต้องมีสิทธิ์ในห้องอยู่
export async function authorizeWarEdit(
  war: { guildId: string; editKey: string },
  headers: Headers,
): Promise<ContributeAuth> {
  const auth = await authorizeContribute(war.guildId, headers);
  if (!auth.ok || auth.role !== "viewer") return auth;
  if (headers.get("x-war-key") === war.editKey) return auth;
  return { ok: false, reason: "แก้ได้เฉพาะคนที่ลงสถิติวอร์นี้หรือหัวกิลด์" };
}

export function duplicateWarMessage(warDate: string, opponent: string) {
  return `มีคนลงสถิติวอร์วันที่ ${warDate} เจอ ${opponent} ไว้แล้ว ลงซ้ำไม่ได้`;
}
