import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { authorizeContribute } from "@/lib/auth";

// POST /api/polls/[id]/vote — เลือกชื่อสมาชิกลงตัวเลือก หรือถอนออก (contribute)
// ผู้ชมที่มีรหัสห้องก็โหวตได้ — ตาม threat model เบา (รหัสห้องไม่ผูกตัวบุคคล)
// body: { memberId?: string, memberIds?: string[], optionId: string | "none" }
//   - memberIds = เลือกหลายคนพร้อมกัน (batch) · memberId = คนเดียว (เช่นถอนชื่อ)
export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;

  const poll = await prisma.poll.findUnique({
    where: { id },
    select: {
      guildId: true,
      closed: true,
      options: { select: { id: true } },
    },
  });
  if (!poll) {
    return NextResponse.json({ error: "ไม่พบโพล" }, { status: 404 });
  }

  const auth = await authorizeContribute(poll.guildId, request.headers);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.reason }, { status: 403 });
  }

  if (poll.closed) {
    return NextResponse.json({ error: "โพลปิดรับโหวตแล้ว" }, { status: 409 });
  }

  let body: { memberId?: string; memberIds?: string[]; optionId?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "body ไม่ถูกต้อง" }, { status: 400 });
  }

  const optionId = String(body.optionId ?? "");
  // รับได้ทั้งหลายคน (memberIds) หรือคนเดียว (memberId)
  const rawIds = Array.isArray(body.memberIds)
    ? body.memberIds
    : body.memberId
      ? [body.memberId]
      : [];
  const wantIds = [...new Set(rawIds.map((s) => String(s)).filter(Boolean))];
  if (wantIds.length === 0) {
    return NextResponse.json({ error: "ต้องเลือกสมาชิก" }, { status: 400 });
  }

  // กรองเฉพาะสมาชิกที่มีจริงในกิลด์เดียวกับโพล
  const members = await prisma.member.findMany({
    where: { id: { in: wantIds }, guildId: poll.guildId },
    select: { id: true },
  });
  const ids = members.map((m) => m.id);
  if (ids.length === 0) {
    return NextResponse.json({ error: "ไม่พบสมาชิกในกิลด์นี้" }, { status: 400 });
  }

  if (optionId === "none") {
    // ถอนชื่อออกจากโพล
    await prisma.pollVote.deleteMany({
      where: { pollId: id, memberId: { in: ids } },
    });
  } else {
    // ตัวเลือกต้องเป็นของโพลนี้
    if (!poll.options.some((o) => o.id === optionId)) {
      return NextResponse.json({ error: "ไม่พบตัวเลือกนี้" }, { status: 400 });
    }
    // ลง/ย้ายตัวเลือกทีละคน — unique(pollId, memberId) ทำให้หนึ่งคนอยู่ได้ตัวเลือกเดียว
    await prisma.$transaction(
      ids.map((memberId) =>
        prisma.pollVote.upsert({
          where: { pollId_memberId: { pollId: id, memberId } },
          create: { pollId: id, memberId, optionId },
          update: { optionId },
        }),
      ),
    );
  }

  return NextResponse.json({ ok: true, count: ids.length });
}
