// ── shape ข้อมูลที่ส่งให้ client ──────────────────────────────
// ตัด leaderKey/accessCode ออกเสมอ ยกเว้นกรณีหัวกิลด์เพิ่งสร้าง

import type {
  Activity,
  Guild,
  Member,
  PartyImage,
  Poll,
  PollOption,
  PollVote,
  Signup,
} from "@prisma/client";
import { getWeekStart } from "./week";
import { sortBosses } from "./game";

export type GuildCard = {
  id: string;
  name: string;
  tag: string | null;
  world: string | null;
  emblem: string;
  memberCount: number;
  activityCount: number;
};

// เวลานัดของปาร์ตี้: วัน (0-6 จากต้นสัปดาห์/พฤหัส) + เวลา "HH:mm"
export type PartyTime = {
  day: number;
  start: string;
};

export type PublicMember = {
  id: string;
  ign: string;
  role: string;
  bosses: string[]; // บอสที่สมาชิกลง
};

export type PublicActivity = {
  id: string;
  title: string;
  bosses: string[]; // เลือกได้หลายบอสต่อกิจกรรม
  partyCount: number;
  partySize: number;
  collectStats: boolean; // เก็บภาพสถิติใต้ปาร์ตี้ไหม (false = ซ่อนส่วนอัปโหลด)
  scheduledAt: string | null;
  weekStart: string; // ISO ของวันพฤหัสเริ่มสัปดาห์ (รอบบอส)
  updatedAt: string; // ISO เวลาแก้ไขล่าสุด
  partyNotes: Record<string, string>; // { "1": "หมายเหตุปาร์ตี้ 1", ... }
  partyTimes: Record<string, PartyTime>; // { "1": { day, start }, ... }
  clearedParties: number[]; // เลขปาร์ตี้ที่เคลียร์แล้ว เช่น [1, 3]
  absentSlots: string[]; // ช่องที่คนไม่มา key "partyNo:slotNo" เช่น ["1:3"]
  signups: {
    memberId: string;
    ign: string;
    partyNo: number;
    slotNo: number;
  }[];
  images: {
    id: string;
    partyNo: number;
    boss: string;
    url: string;
  }[]; // รูปสถิติแนบใต้ปาร์ตี้
};

// โพลนัดหมาย — คำถาม + ตัวเลือกที่กำหนดเอง + รายชื่อสมาชิกที่ถูกจัดลงแต่ละตัวเลือก
export type PublicPoll = {
  id: string;
  question: string;
  closed: boolean;
  createdAt: string; // ISO เวลาสร้างโพล
  closedAt: string | null; // ISO เวลาที่กดปิด (null = ยังไม่เคยปิด)
  options: { id: string; label: string }[]; // ตัวเลือกของโพล (เรียงตาม sortOrder)
  votes: { memberId: string; ign: string; optionId: string }[];
};

// ประวัติการเตะสมาชิก — ส่งผ่าน endpoint แยก (เฉพาะหัวกิลด์) ไม่อยู่ใน GuildDetail
export type PublicKickLog = {
  id: string;
  ign: string;
  job: string | null;
  reason: string;
  kickedAt: string; // ISO
};

export type GuildDetail = {
  id: string;
  name: string;
  tag: string | null;
  world: string | null;
  emblem: string;
  members: PublicMember[];
  activities: PublicActivity[];
  polls: PublicPoll[];
  warCount: number; // จำนวนนัดกิลด์วอที่ลงไว้ (รายละเอียดโหลดแยกที่ /wars)
};

type ActivityWithSignups = Activity & {
  signups: (Signup & { member: Pick<Member, "ign"> })[];
  images: PartyImage[];
};

// แปลง JSON string ของ partyNotes → map (กัน parse พัง)
function parsePartyNotes(raw: string | null): Record<string, string> {
  if (!raw) return {};
  try {
    const o = JSON.parse(raw);
    if (o && typeof o === "object") {
      const out: Record<string, string> = {};
      for (const [k, v] of Object.entries(o)) {
        if (typeof v === "string" && v) out[k] = v;
      }
      return out;
    }
  } catch {
    // ใช้ค่าว่าง
  }
  return {};
}

// แปลง JSON ของเวลานัดปาร์ตี้ → map (กัน parse พัง + validate รูปแบบ)
function parsePartyTimes(raw: string | null): Record<string, PartyTime> {
  if (!raw) return {};
  try {
    const o = JSON.parse(raw);
    if (!o || typeof o !== "object") return {};
    const out: Record<string, PartyTime> = {};
    for (const [k, v] of Object.entries(o as Record<string, unknown>)) {
      if (!v || typeof v !== "object") continue;
      const t = v as { day?: unknown; start?: unknown };
      const day = Number(t.day);
      const start = String(t.start ?? "");
      if (!Number.isInteger(day) || day < 0 || day > 6) continue;
      if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(start)) continue;
      out[k] = { day, start };
    }
    return out;
  } catch {
    return {};
  }
}

// แปลง JSON array ของปาร์ตี้ที่เคลียร์แล้ว → number[]
function parseClearedParties(raw: string | null): number[] {
  if (!raw) return [];
  try {
    const arr = JSON.parse(raw);
    if (Array.isArray(arr)) {
      return [...new Set(arr.map(Number).filter((n) => Number.isInteger(n) && n >= 1))];
    }
  } catch {
    // ใช้ค่าว่าง
  }
  return [];
}

// ช่องที่คนไม่มา — JSON array ของ key "partyNo:slotNo"
function parseAbsentSlots(raw: string | null): string[] {
  if (!raw) return [];
  try {
    const arr = JSON.parse(raw);
    if (Array.isArray(arr)) {
      return [...new Set(arr.filter((s) => typeof s === "string" && /^\d+:\d+$/.test(s)))];
    }
  } catch {
    // ใช้ค่าว่าง
  }
  return [];
}

type PollWithVotes = Poll & {
  options: PollOption[];
  votes: (PollVote & { member: Pick<Member, "ign"> })[];
};

export function toGuildDetail(
  guild: Guild & {
    members: Member[];
    activities: ActivityWithSignups[];
    polls: PollWithVotes[];
    _count: { wars: number };
  },
): GuildDetail {
  return {
    id: guild.id,
    name: guild.name,
    tag: guild.tag,
    world: guild.world,
    emblem: guild.emblem,
    warCount: guild._count.wars,
    members: guild.members.map((m) => ({
      id: m.id,
      ign: m.ign,
      role: m.role,
      bosses: sortBosses(
        m.bosses
          ? m.bosses
              .split(",")
              .map((s) => s.trim())
              .filter(Boolean)
          : [],
      ),
    })),
    activities: guild.activities.map((a) => ({
      id: a.id,
      title: a.title,
      bosses: sortBosses(
        a.boss
          ? a.boss
              .split(",")
              .map((s) => s.trim())
              .filter(Boolean)
          : [],
      ),
      partyCount: a.partyCount,
      partySize: a.partySize,
      collectStats: a.collectStats,
      scheduledAt: a.scheduledAt ? a.scheduledAt.toISOString() : null,
      weekStart: (a.weekStart ?? getWeekStart(a.createdAt)).toISOString(),
      updatedAt: a.updatedAt.toISOString(),
      partyNotes: parsePartyNotes(a.partyNotes),
      partyTimes: parsePartyTimes(a.partyTimes),
      clearedParties: parseClearedParties(a.clearedParties),
      absentSlots: parseAbsentSlots(a.absentSlots),
      signups: a.signups.map((s) => ({
        memberId: s.memberId,
        ign: s.member.ign,
        partyNo: s.partyNo,
        slotNo: s.slotNo,
      })),
      images: a.images.map((im) => ({
        id: im.id,
        partyNo: im.partyNo,
        boss: im.boss,
        url: im.url,
      })),
    })),
    polls: guild.polls.map((p) => ({
      id: p.id,
      question: p.question,
      closed: p.closed,
      createdAt: p.createdAt.toISOString(),
      closedAt: p.closedAt ? p.closedAt.toISOString() : null,
      options: p.options.map((o) => ({ id: o.id, label: o.label })),
      votes: p.votes.map((v) => ({
        memberId: v.memberId,
        ign: v.member.ign,
        optionId: v.optionId,
      })),
    })),
  };
}
