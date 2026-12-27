"use client";

import { lockGuild, readAccessCode, readIdentity } from "./identity";
import { beginLoading, endLoading } from "./loading";
import type { PublicWar, WarInput, WarReadResult } from "./guildWar";
import { readWarKey } from "./warKeys";
import type { GuildCard, GuildDetail, PublicKickLog } from "./serialize";

// fetch ที่นับ loading ให้อัตโนมัติ (โชว์ overlay ทั้งจอ)
async function apiFetch(input: RequestInfo | URL, init?: RequestInit) {
  beginLoading();
  try {
    return await fetch(input, init);
  } finally {
    endLoading();
  }
}

// แนบ header สิทธิ์จัดการให้อัตโนมัติจาก identity ฝั่ง client
function manageHeaders(guildId?: string): HeadersInit {
  const id = readIdentity();
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };
  if (id.isAdmin) {
    // admin ส่งรหัสมาสเตอร์ที่เก็บไว้หลังยืนยัน
    const code = window.localStorage.getItem("gm.adminCode");
    if (code) headers["x-admin-code"] = code;
  }
  if (guildId && id.leaderKeys[guildId]) {
    headers["x-leader-key"] = id.leaderKeys[guildId];
  }
  // ผู้ชม: แนบรหัสห้องไว้ด้วย — backend ใช้ตรวจสิทธิ์ endpoint ที่ผู้ชมเขียนได้
  // (manage endpoint จะไม่สนใจ header นี้ จึงไม่กระทบหัวกิลด์/admin)
  if (guildId) {
    const code = readAccessCode(guildId);
    if (code) headers["x-access-code"] = code;
  }
  return headers;
}

async function parse<T>(res: Response): Promise<T> {
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    // 413 มาจาก Vercel (body เกิน 4.5MB) ไม่ใช่ JSON ของเรา — แปลให้อ่านรู้เรื่อง
    if (res.status === 413) throw new Error("ไฟล์ใหญ่เกินไป (เกิน 4.5MB)");
    throw new Error((data as { error?: string }).error || `ผิดพลาด (${res.status})`);
  }
  return data as T;
}

// parse สำหรับ endpoint "contribute" ที่ผู้ชมเขียนได้ (signups/รูปสถิติ/โหวต)
// ถ้าโดน 403 ทั้งที่เป็นผู้ชมล้วน (ไม่มี leaderKey/admin) = รหัสห้องที่จำไว้ใช้ไม่ได้แล้ว
// (เช่น หัวกิลด์เปลี่ยนรหัสห้อง) → ล้างรหัสเก่า + ล็อกห้อง ให้ GuildShell พากลับไปกรอกใหม่
async function parseContribute<T>(res: Response, guildId: string): Promise<T> {
  if (res.status === 403) {
    const id = readIdentity();
    if (!id.isAdmin && !id.leaderKeys[guildId] && readAccessCode(guildId)) {
      lockGuild(guildId, "รหัสผ่านห้องเปลี่ยนแล้ว กรุณากรอกรหัสใหม่");
    }
  }
  return parse<T>(res);
}

export async function fetchGuilds(): Promise<GuildCard[]> {
  const res = await apiFetch("/api/guilds", { cache: "no-store" });
  const data = await parse<{ guilds: GuildCard[] }>(res);
  return data.guilds;
}

export async function fetchGuild(id: string): Promise<GuildDetail> {
  const res = await apiFetch(`/api/guilds/${id}`, { cache: "no-store" });
  const data = await parse<{ guild: GuildDetail }>(res);
  return data.guild;
}

export async function createGuild(input: {
  name: string;
  world?: string;
  emblem?: string;
  username: string;
  password: string;
  viewerPassword: string;
}) {
  const res = await apiFetch("/api/guilds", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
  return parse<{
    guild: { id: string; name: string; emblem: string };
    accessCode: string;
    leaderKey: string;
  }>(res);
}

// login หัวกิลด์ด้วย username + password → ได้ guildId + leaderKey
export async function loginLeader(username: string, password: string) {
  const res = await apiFetch("/api/guilds/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username, password }),
  });
  return parse<{ guildId: string; name: string; leaderKey: string }>(res);
}

export async function verifyGuildCode(guildId: string, code: string) {
  const res = await apiFetch(`/api/guilds/${guildId}/verify`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ code }),
  });
  return parse<{ ok: boolean; role?: string; leaderKey?: string; error?: string }>(
    res,
  );
}

// เพิ่มสมาชิกได้ทีละหลายชื่อ
export async function addMembers(guildId: string, igns: string[]) {
  const res = await apiFetch(`/api/guilds/${guildId}/members`, {
    method: "POST",
    headers: manageHeaders(guildId),
    body: JSON.stringify({ igns }),
  });
  return parse<{ ok: boolean; count: number }>(res);
}

// แก้ชื่อ/บอส + จัดลำดับสมาชิก พร้อมกัน
export async function renameMembers(
  guildId: string,
  updates: { id: string; ign?: string; bosses?: string[] }[],
  order: string[] = [],
) {
  const res = await apiFetch(`/api/guilds/${guildId}/members`, {
    method: "PATCH",
    headers: manageHeaders(guildId),
    body: JSON.stringify({ updates, order }),
  });
  return parse<{ ok: boolean; count: number }>(res);
}

// เตะสมาชิก — ต้องระบุเหตุผล (บันทึกประวัติ)
export async function removeMember(
  guildId: string,
  memberId: string,
  reason: string,
) {
  const res = await apiFetch(`/api/guilds/${guildId}/members/${memberId}`, {
    method: "DELETE",
    headers: manageHeaders(guildId),
    body: JSON.stringify({ reason }),
  });
  return parse<{ ok: boolean }>(res);
}

// ประวัติการเตะ (หัวกิลด์/admin)
export async function fetchKicks(guildId: string) {
  const res = await apiFetch(`/api/guilds/${guildId}/kicks`, {
    headers: manageHeaders(guildId),
    cache: "no-store",
  });
  const data = await parse<{ kicks: PublicKickLog[] }>(res);
  return data.kicks;
}

// ลบรายการประวัติการเตะ (หัวกิลด์/admin)
export async function deleteKick(guildId: string, kickId: string) {
  const res = await apiFetch(`/api/guilds/${guildId}/kicks/${kickId}`, {
    method: "DELETE",
    headers: manageHeaders(guildId),
  });
  return parse<{ ok: boolean }>(res);
}

export async function createActivity(
  guildId: string,
  input: {
    title: string;
    bosses?: string[];
    partyCount?: number;
    partySize?: number;
    collectStats?: boolean;
    scheduledAt?: string;
    weekStart?: string;
  },
) {
  const res = await apiFetch(`/api/guilds/${guildId}/activities`, {
    method: "POST",
    headers: manageHeaders(guildId),
    body: JSON.stringify(input),
  });
  return parse<{ activity: { id: string } }>(res);
}

// ลบกิลด์ (admin เท่านั้น)
export async function deleteGuild(guildId: string) {
  const res = await apiFetch(`/api/guilds/${guildId}`, {
    method: "DELETE",
    headers: manageHeaders(guildId),
  });
  return parse<{ ok: boolean }>(res);
}

export type GuildSettings = {
  name: string;
  world: string;
  emblem: string;
  username: string;
  accessCode: string;
};

// อ่านค่าตั้งกิลด์ (สำหรับ prefill หน้าแก้ไข)
export async function getGuildSettings(guildId: string) {
  const res = await apiFetch(`/api/guilds/${guildId}/settings`, {
    headers: manageHeaders(guildId),
    cache: "no-store",
  });
  return parse<GuildSettings>(res);
}

// แก้ไขกิลด์ (password เว้นว่าง = ไม่เปลี่ยน)
export async function updateGuildSettings(
  guildId: string,
  input: {
    name: string;
    world: string;
    emblem: string;
    username: string;
    password?: string;
    accessCode: string;
  },
) {
  const res = await apiFetch(`/api/guilds/${guildId}/settings`, {
    method: "PATCH",
    headers: manageHeaders(guildId),
    body: JSON.stringify(input),
  });
  return parse<{ ok: boolean }>(res);
}

// คัดลอกกิจกรรม+ปาร์ตี้ จากสัปดาห์ fromWeek ไปแทนที่สัปดาห์ toWeek
export async function copyWeek(
  guildId: string,
  fromWeek: string,
  toWeek: string,
) {
  const res = await apiFetch(`/api/guilds/${guildId}/copy-week`, {
    method: "POST",
    headers: manageHeaders(guildId),
    body: JSON.stringify({ fromWeek, toWeek }),
  });
  return parse<{ ok: boolean; copied: number }>(res);
}

// จัดลำดับกิจกรรม (ids เรียงตามลำดับที่ต้องการให้แสดง)
// จัดลำดับรายชื่อกิลด์หน้าแรก (admin เท่านั้น) — manageHeaders() แนบ x-admin-code ให้
export async function reorderGuilds(ids: string[]) {
  const res = await apiFetch(`/api/guilds/order`, {
    method: "PUT",
    headers: manageHeaders(),
    body: JSON.stringify({ ids }),
  });
  return parse<{ ok: boolean }>(res);
}

export async function reorderActivities(guildId: string, ids: string[]) {
  const res = await apiFetch(`/api/guilds/${guildId}/activities/order`, {
    method: "PUT",
    headers: manageHeaders(guildId),
    body: JSON.stringify({ ids }),
  });
  return parse<{ ok: boolean }>(res);
}

// แก้ไขกิจกรรม (หัวกิลด์/admin, สัปดาห์ปัจจุบัน)
export async function updateActivity(
  guildId: string,
  activityId: string,
  input: {
    title: string;
    bosses: string[];
    partyCount: number;
    partySize: number;
    collectStats?: boolean;
  },
) {
  const res = await apiFetch(`/api/activities/${activityId}`, {
    method: "PATCH",
    headers: manageHeaders(guildId),
    body: JSON.stringify(input),
  });
  return parse<{ ok: boolean }>(res);
}

// ลบกิจกรรม (หัวกิลด์/admin, สัปดาห์ปัจจุบัน)
export async function deleteActivity(guildId: string, activityId: string) {
  const res = await apiFetch(`/api/activities/${activityId}`, {
    method: "DELETE",
    headers: manageHeaders(guildId),
  });
  return parse<{ ok: boolean }>(res);
}

// บันทึกการจัดสมาชิก + หมายเหตุปาร์ตี้ ทั้งกิจกรรมทีเดียว (จาก draft)
// baseUpdatedAt = activity.updatedAt ที่ใช้เป็นฐานของการแก้ — ถ้ามีคนบันทึกก่อนจะได้ 409
// (PARTY_CONFLICT_MESSAGE) · สำเร็จแล้วคืน updatedAt ใหม่ไว้ใช้เป็นฐานครั้งถัดไป
export async function setSignups(
  guildId: string,
  activityId: string,
  slots: { partyNo: number; slotNo: number; memberId: string }[],
  notes: Record<string, string>,
  cleared: number[],
  times: Record<string, { day: number; start: string }>,
  absent: string[],
  baseUpdatedAt: string,
) {
  const res = await apiFetch(`/api/activities/${activityId}/signups`, {
    method: "PUT",
    headers: manageHeaders(guildId),
    body: JSON.stringify({ slots, notes, cleared, times, absent, baseUpdatedAt }),
  });
  return parseContribute<{ ok: boolean; count: number; updatedAt: string }>(
    res,
    guildId,
  );
}

// แนบรูปสถิติใต้ปาร์ตี้ (multipart) — เลือกบอสที่ tag
export async function uploadPartyImage(
  guildId: string,
  activityId: string,
  file: File,
  partyNo: number,
  boss: string,
) {
  const form = new FormData();
  form.append("file", file);
  form.append("partyNo", String(partyNo));
  form.append("boss", boss);
  // ไม่ตั้ง Content-Type ให้ browser ใส่ boundary เอง แต่ยังแนบ header สิทธิ์
  const headers = manageHeaders(guildId) as Record<string, string>;
  delete headers["Content-Type"];
  const res = await apiFetch(`/api/activities/${activityId}/images`, {
    method: "POST",
    headers,
    body: form,
  });
  return parseContribute<{
    image: { id: string; partyNo: number; boss: string; url: string };
  }>(res, guildId);
}

// ลบรูปสถิติ
export async function deletePartyImage(
  guildId: string,
  activityId: string,
  imageId: string,
) {
  const res = await apiFetch(
    `/api/activities/${activityId}/images/${imageId}`,
    { method: "DELETE", headers: manageHeaders(guildId) },
  );
  return parseContribute<{ ok: boolean }>(res, guildId);
}

// ── โพลโหวต ────────────────────────────────────────────────

// ตั้งโพลใหม่ พร้อมตัวเลือกที่กำหนดเอง (หัวกิลด์/admin)
export async function createPoll(
  guildId: string,
  question: string,
  options: string[],
) {
  const res = await apiFetch(`/api/guilds/${guildId}/polls`, {
    method: "POST",
    headers: manageHeaders(guildId),
    body: JSON.stringify({ question, options }),
  });
  return parse<{ poll: { id: string } }>(res);
}

// แก้คำถาม / ปิด-เปิดรับโหวต (หัวกิลด์/admin)
export async function updatePoll(
  guildId: string,
  pollId: string,
  input: { question?: string; closed?: boolean },
) {
  const res = await apiFetch(`/api/polls/${pollId}`, {
    method: "PATCH",
    headers: manageHeaders(guildId),
    body: JSON.stringify(input),
  });
  return parse<{ ok: boolean }>(res);
}

// ลบโพล (หัวกิลด์/admin)
export async function deletePoll(guildId: string, pollId: string) {
  const res = await apiFetch(`/api/polls/${pollId}`, {
    method: "DELETE",
    headers: manageHeaders(guildId),
  });
  return parse<{ ok: boolean }>(res);
}

// เลือกชื่อสมาชิกลงตัวเลือก หรือถอนออก (optionId = "none" คือถอน) (contribute — ผู้ชมก็ทำได้)
export async function votePoll(
  guildId: string,
  pollId: string,
  memberId: string,
  optionId: string,
) {
  const res = await apiFetch(`/api/polls/${pollId}/vote`, {
    method: "POST",
    headers: manageHeaders(guildId),
    body: JSON.stringify({ memberId, optionId }),
  });
  return parseContribute<{ ok: boolean }>(res, guildId);
}

// เลือกหลายชื่อลงตัวเลือกเดียวกันทีเดียว (กดยืนยันโหวตครั้งเดียว)
export async function votePollMany(
  guildId: string,
  pollId: string,
  memberIds: string[],
  optionId: string,
) {
  const res = await apiFetch(`/api/polls/${pollId}/vote`, {
    method: "POST",
    headers: manageHeaders(guildId),
    body: JSON.stringify({ memberIds, optionId }),
  });
  return parseContribute<{ ok: boolean; count: number }>(res, guildId);
}

// ── กิลด์วอ ────────────────────────────────────────────────

// header ของคำขอที่แก้นัดเดิม — แนบกุญแจของคนที่ลงนัดนั้น (ถ้าเครื่องนี้เป็นคนลง)
function warHeaders(guildId: string, warId?: string): Record<string, string> {
  const headers = { ...(manageHeaders(guildId) as Record<string, string>) };
  const key = warId ? readWarKey(warId) : undefined;
  if (key) headers["x-war-key"] = key;
  return headers;
}

export async function fetchWars(guildId: string) {
  const res = await apiFetch(`/api/guilds/${guildId}/wars`, {
    headers: warHeaders(guildId),
    cache: "no-store",
  });
  return parseContribute<{ wars: PublicWar[]; canRead: boolean }>(res, guildId);
}

export async function createWar(guildId: string, input: WarInput) {
  const res = await apiFetch(`/api/guilds/${guildId}/wars`, {
    method: "POST",
    headers: warHeaders(guildId),
    body: JSON.stringify(input),
  });
  return parseContribute<{ id: string; editKey: string }>(res, guildId);
}

// 403 ของการแก้/ลบนัด มักแปลว่าไม่ใช่คนลง (ไม่ใช่รหัสห้องผิด) → ใช้ parse ธรรมดา ไม่ล็อกห้อง
export async function updateWar(
  guildId: string,
  warId: string,
  input: WarInput,
  baseUpdatedAt: string,
) {
  const res = await apiFetch(`/api/wars/${warId}`, {
    method: "PATCH",
    headers: warHeaders(guildId, warId),
    body: JSON.stringify({ ...input, baseUpdatedAt }),
  });
  return parse<{ ok: boolean }>(res);
}

export async function deleteWar(guildId: string, warId: string) {
  const res = await apiFetch(`/api/wars/${warId}`, {
    method: "DELETE",
    headers: warHeaders(guildId, warId),
  });
  return parse<{ ok: boolean }>(res);
}

function fileForm(file: File, headers: Record<string, string>) {
  const body = new FormData();
  body.append("file", file);
  delete headers["Content-Type"]; // ให้ browser ใส่ boundary เอง
  return { method: "POST", headers, body };
}

// ให้ AI อ่านรูป 1 รูป (ยังไม่บันทึก)
export async function readWarScreenshot(guildId: string, file: File) {
  const res = await apiFetch(
    `/api/guilds/${guildId}/wars/read`,
    fileForm(file, warHeaders(guildId)),
  );
  const data = await parseContribute<{ result: WarReadResult }>(res, guildId);
  return data.result;
}

export async function uploadWarImage(guildId: string, warId: string, file: File) {
  const res = await apiFetch(
    `/api/wars/${warId}/images`,
    fileForm(file, warHeaders(guildId, warId)),
  );
  return parse<{ image: { id: string; url: string } }>(res);
}

export async function deleteWarImage(
  guildId: string,
  warId: string,
  imageId: string,
) {
  const res = await apiFetch(`/api/wars/${warId}/images/${imageId}`, {
    method: "DELETE",
    headers: warHeaders(guildId, warId),
  });
  return parse<{ ok: boolean }>(res);
}
