import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { authorizeContribute } from "@/lib/auth";
import { PARTY_CONFLICT_MESSAGE } from "@/lib/party";

class ConflictError extends Error {}

function conflict() {
  return NextResponse.json({ error: PARTY_CONFLICT_MESSAGE }, { status: 409 });
}

// PUT /api/activities/[id]/signups
// แทนที่การจัดสมาชิกทั้งหมดของกิจกรรมในครั้งเดียว (กดบันทึกจาก draft)
// body: { slots, notes, times, cleared, absent, baseUpdatedAt }
// optimistic lock: baseUpdatedAt = activity.updatedAt ที่ client โหลดมา
// ถ้าบน server เปลี่ยนไปแล้ว (มีคนอื่นบันทึกก่อน) → 409 ไม่เขียนทับ
// ตอบกลับ updatedAt ใหม่ ให้ client ใช้เป็น base ของการบันทึกครั้งถัดไป
export async function PUT(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;

  const activity = await prisma.activity.findUnique({
    where: { id },
    select: {
      guildId: true,
      weekStart: true,
      createdAt: true,
      partyCount: true,
      partySize: true,
    },
  });
  if (!activity) {
    return NextResponse.json({ error: "ไม่พบตารางบอส" }, { status: 404 });
  }

  const auth = await authorizeContribute(activity.guildId, request.headers);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.reason }, { status: 403 });
  }

  let body: {
    slots?: { partyNo?: number; slotNo?: number; memberId?: string }[];
    notes?: Record<string, string>; // { "1": "หมายเหตุปาร์ตี้ 1", ... }
    times?: Record<string, { day?: unknown; start?: unknown }>;
    cleared?: number[]; // เลขปาร์ตี้ที่เคลียร์แล้ว
    absent?: string[]; // ช่องที่คนไม่มา key "partyNo:slotNo"
    baseUpdatedAt?: string; // ISO — ไม่ส่งมา (client เก่า) = ข้ามการตรวจชน
  };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "body ไม่ถูกต้อง" }, { status: 400 });
  }
  const slotsIn = Array.isArray(body.slots) ? body.slots : [];

  // สมาชิกที่มีจริงในกิลด์
  const members = await prisma.member.findMany({
    where: { guildId: activity.guildId },
    select: { id: true },
  });
  const memberIds = new Set(members.map((m) => m.id));

  // clean: ในขอบเขต, สมาชิกมีจริง, หนึ่งช่อง=หนึ่งคน, และ "หนึ่งคนต่อกิจกรรม" (กันซ้ำ)
  const bySlot = new Map<string, string>();
  const usedMembers = new Set<string>();
  for (const s of slotsIn) {
    const p = Number(s?.partyNo);
    const sl = Number(s?.slotNo);
    const mid = String(s?.memberId ?? "");
    if (!Number.isInteger(p) || p < 1 || p > activity.partyCount) continue;
    if (!Number.isInteger(sl) || sl < 1 || sl > activity.partySize) continue;
    if (!memberIds.has(mid)) continue;
    if (usedMembers.has(mid)) continue; // คนนี้ถูกจัดในกิจกรรมนี้แล้ว
    bySlot.set(`${p}:${sl}`, mid);
    usedMembers.add(mid);
  }

  const data = [...bySlot.entries()].map(([k, memberId]) => {
    const [p, sl] = k.split(":");
    return {
      activityId: id,
      memberId,
      partyNo: Number(p),
      slotNo: Number(sl),
    };
  });

  // clean หมายเหตุปาร์ตี้ (partyNo ในขอบเขต, trim, จำกัดความยาว, ตัดที่ว่าง)
  const notesIn = body.notes && typeof body.notes === "object" ? body.notes : {};
  const notes: Record<string, string> = {};
  for (const [k, v] of Object.entries(notesIn)) {
    const pn = Number(k);
    if (!Number.isInteger(pn) || pn < 1 || pn > activity.partyCount) continue;
    const txt = String(v ?? "").trim().slice(0, 300);
    if (txt) notes[String(pn)] = txt;
  }
  const partyNotes = Object.keys(notes).length ? JSON.stringify(notes) : null;

  // clean เวลานัดปาร์ตี้ (partyNo ในขอบเขต, day 0-6, start HH:mm)
  const timesIn = body.times && typeof body.times === "object" ? body.times : {};
  const times: Record<string, { day: number; start: string }> = {};
  for (const [k, v] of Object.entries(timesIn)) {
    const pn = Number(k);
    if (!Number.isInteger(pn) || pn < 1 || pn > activity.partyCount) continue;
    if (!v || typeof v !== "object") continue;
    const day = Number(v.day);
    const start = String(v.start ?? "");
    if (!Number.isInteger(day) || day < 0 || day > 6) continue;
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(start)) continue;
    times[String(pn)] = { day, start };
  }
  const partyTimes = Object.keys(times).length ? JSON.stringify(times) : null;

  // clean ปาร์ตี้ที่เคลียร์แล้ว (ในขอบเขต)
  const clearedSet = new Set<number>();
  for (const n of Array.isArray(body.cleared) ? body.cleared : []) {
    const pn = Number(n);
    if (Number.isInteger(pn) && pn >= 1 && pn <= activity.partyCount) {
      clearedSet.add(pn);
    }
  }
  const clearedParties = clearedSet.size
    ? JSON.stringify([...clearedSet])
    : null;

  // clean ช่องที่คนไม่มา (key "p:s" ในขอบเขต)
  const absentSet = new Set<string>();
  for (const k of Array.isArray(body.absent) ? body.absent : []) {
    if (typeof k !== "string") continue;
    const [p, s] = k.split(":").map(Number);
    if (
      Number.isInteger(p) && p >= 1 && p <= activity.partyCount &&
      Number.isInteger(s) && s >= 1 && s <= activity.partySize
    ) {
      absentSet.add(`${p}:${s}`);
    }
  }
  const absentSlots = absentSet.size ? JSON.stringify([...absentSet]) : null;

  const base = body.baseUpdatedAt ? new Date(body.baseUpdatedAt) : null;
  if (base && Number.isNaN(base.getTime())) {
    return NextResponse.json({ error: "baseUpdatedAt ไม่ถูกต้อง" }, { status: 400 });
  }
  // updateMany + where updatedAt = compare-and-set แบบ atomic (row lock ทำให้คนที่สองรอแล้วเจอ 0 แถว)
  const where = base ? { id, updatedAt: base } : { id };
  const updatedAt = new Date();

  try {
    // ผู้ชม: แก้ได้แค่สถานะ "เคลียร์แล้ว" + "ไม่มา" — ไม่แตะ slot/หมายเหตุ/เวลา (กันเขียนทับงานหัวกิลด์)
    if (auth.role === "viewer") {
      const r = await prisma.activity.updateMany({
        where,
        data: { clearedParties, absentSlots, updatedAt },
      });
      if (r.count === 0) return conflict();
      return NextResponse.json({
        ok: true,
        count: 0,
        viewer: true,
        updatedAt: updatedAt.toISOString(),
      });
    }

    // อัปเดตแถว activity ก่อน (ได้ row lock) แล้วค่อยแทนที่ signup
    // — กันสองคนบันทึกพร้อมกันแล้ว deleteMany/createMany สลับกันจนชน unique ของช่อง
    await prisma.$transaction(async (tx) => {
      const r = await tx.activity.updateMany({
        where,
        data: { partyNotes, partyTimes, clearedParties, absentSlots, updatedAt },
      });
      if (r.count === 0) throw new ConflictError();
      await tx.signup.deleteMany({ where: { activityId: id } });
      if (data.length) await tx.signup.createMany({ data });
    });
  } catch (e) {
    if (e instanceof ConflictError) return conflict();
    // P2002 = ช่องซ้ำ (ชนกับการบันทึกพร้อมกัน) → ถือเป็นข้อมูลเปลี่ยนเช่นกัน
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
      return conflict();
    }
    throw e;
  }

  return NextResponse.json({
    ok: true,
    count: data.length,
    updatedAt: updatedAt.toISOString(),
  });
}
