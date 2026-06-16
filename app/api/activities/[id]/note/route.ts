import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { authorizeManage } from "@/lib/auth";
import { getWeekStart, isCurrentWeek } from "@/lib/week";

// POST /api/activities/[id]/note — ตั้ง/ลบ หมายเหตุของปาร์ตี้ (หัวกิลด์/admin, สัปดาห์ปัจจุบัน)
// body: { partyNo, note }  (note ว่าง = ลบหมายเหตุ)
export async function POST(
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
      partyNotes: true,
    },
  });
  if (!activity) {
    return NextResponse.json({ error: "ไม่พบตารางบอส" }, { status: 404 });
  }

  const auth = await authorizeManage(activity.guildId, request.headers);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.reason }, { status: 403 });
  }

  const weekStart = activity.weekStart ?? getWeekStart(activity.createdAt);
  if (!isCurrentWeek(weekStart)) {
    return NextResponse.json(
      { error: "สัปดาห์นี้ผ่านไปแล้ว แก้ไขไม่ได้" },
      { status: 403 },
    );
  }

  let body: { partyNo?: number; note?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "body ไม่ถูกต้อง" }, { status: 400 });
  }

  const partyNo = Number(body.partyNo);
  if (!Number.isInteger(partyNo) || partyNo < 1 || partyNo > activity.partyCount) {
    return NextResponse.json({ error: "ปาร์ตี้ไม่ถูกต้อง" }, { status: 400 });
  }

  // อ่าน map เดิม แล้ว set/ลบ key ของปาร์ตี้นี้
  let notes: Record<string, string> = {};
  try {
    if (activity.partyNotes) notes = JSON.parse(activity.partyNotes);
  } catch {
    notes = {};
  }
  const note = (body.note ?? "").trim().slice(0, 300);
  if (note) notes[String(partyNo)] = note;
  else delete notes[String(partyNo)];

  await prisma.activity.update({
    where: { id },
    data: {
      partyNotes: Object.keys(notes).length ? JSON.stringify(notes) : null,
    },
  });

  return NextResponse.json({ ok: true });
}
