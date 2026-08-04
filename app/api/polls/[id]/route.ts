import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { authorizeManage } from "@/lib/auth";

// โหลดโพลเพื่อหา guildId (ใช้ตรวจสิทธิ์ manage ของห้องนั้น)
async function loadPoll(id: string) {
  return prisma.poll.findUnique({
    where: { id },
    select: { guildId: true },
  });
}

// PATCH /api/polls/[id] — แก้คำถาม / ปิด-เปิดรับโหวต (หัวกิลด์/admin)
// body: { question?: string, closed?: boolean }
export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;

  const poll = await loadPoll(id);
  if (!poll) {
    return NextResponse.json({ error: "ไม่พบโพล" }, { status: 404 });
  }

  const auth = await authorizeManage(poll.guildId, request.headers);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.reason }, { status: 403 });
  }

  let body: { question?: string; closed?: boolean };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "body ไม่ถูกต้อง" }, { status: 400 });
  }

  const data: { question?: string; closed?: boolean; closedAt?: Date | null } =
    {};
  if (typeof body.question === "string") {
    const q = body.question.trim().slice(0, 200);
    if (!q) {
      return NextResponse.json({ error: "คำถามห้ามว่าง" }, { status: 400 });
    }
    data.question = q;
  }
  if (typeof body.closed === "boolean") {
    data.closed = body.closed;
    // บันทึกเวลาที่กดปิด · เปิดใหม่ล้างเวลาปิด
    data.closedAt = body.closed ? new Date() : null;
  }
  if (Object.keys(data).length === 0) {
    return NextResponse.json({ error: "ไม่มีข้อมูลให้แก้" }, { status: 400 });
  }

  await prisma.poll.update({ where: { id }, data });
  return NextResponse.json({ ok: true });
}

// DELETE /api/polls/[id] — ลบโพล (cascade ลบผลโหวต) (หัวกิลด์/admin)
export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;

  const poll = await loadPoll(id);
  if (!poll) {
    return NextResponse.json({ error: "ไม่พบโพล" }, { status: 404 });
  }

  const auth = await authorizeManage(poll.guildId, request.headers);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.reason }, { status: 403 });
  }

  await prisma.poll.delete({ where: { id } });
  return NextResponse.json({ ok: true });
}
