// ── shape ข้อมูลที่ส่งให้ client ──────────────────────────────
// ตัด leaderKey/accessCode ออกเสมอ ยกเว้นกรณีหัวกิลด์เพิ่งสร้าง

import type { Activity, Guild, Member, Signup } from "@prisma/client";
import { getWeekStart } from "./week";

export type GuildCard = {
  id: string;
  name: string;
  tag: string | null;
  world: string | null;
  emblem: string;
  memberCount: number;
  activityCount: number;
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
  scheduledAt: string | null;
  weekStart: string; // ISO ของวันพฤหัสเริ่มสัปดาห์ (รอบบอส)
  updatedAt: string; // ISO เวลาแก้ไขล่าสุด
  partyNotes: Record<string, string>; // { "1": "หมายเหตุปาร์ตี้ 1", ... }
  clearedParties: number[]; // เลขปาร์ตี้ที่เคลียร์แล้ว เช่น [1, 3]
  signups: {
    memberId: string;
    ign: string;
    partyNo: number;
    slotNo: number;
  }[];
};

export type GuildDetail = {
  id: string;
  name: string;
  tag: string | null;
  world: string | null;
  emblem: string;
  members: PublicMember[];
  activities: PublicActivity[];
};

type ActivityWithSignups = Activity & {
  signups: (Signup & { member: Pick<Member, "ign"> })[];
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

export function toGuildDetail(
  guild: Guild & {
    members: Member[];
    activities: ActivityWithSignups[];
  },
): GuildDetail {
  return {
    id: guild.id,
    name: guild.name,
    tag: guild.tag,
    world: guild.world,
    emblem: guild.emblem,
    members: guild.members.map((m) => ({
      id: m.id,
      ign: m.ign,
      role: m.role,
      bosses: m.bosses
        ? m.bosses
            .split(",")
            .map((s) => s.trim())
            .filter(Boolean)
        : [],
    })),
    activities: guild.activities.map((a) => ({
      id: a.id,
      title: a.title,
      bosses: a.boss
        ? a.boss
            .split(",")
            .map((s) => s.trim())
            .filter(Boolean)
        : [],
      partyCount: a.partyCount,
      partySize: a.partySize,
      scheduledAt: a.scheduledAt ? a.scheduledAt.toISOString() : null,
      weekStart: (a.weekStart ?? getWeekStart(a.createdAt)).toISOString(),
      updatedAt: a.updatedAt.toISOString(),
      partyNotes: parsePartyNotes(a.partyNotes),
      clearedParties: parseClearedParties(a.clearedParties),
      signups: a.signups.map((s) => ({
        memberId: s.memberId,
        ign: s.member.ign,
        partyNo: s.partyNo,
        slotNo: s.slotNo,
      })),
    })),
  };
}
