import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { authorizeManage } from "@/lib/auth";
import { getWeekStart, isCurrentWeek } from "@/lib/week";

// POST /api/activities/[id]/assign — จัดคนเข้า/ออกช่องปาร์ตี้ (หัวกิลด์/admin)
// body:
//   { action: "assign", memberId, partyNo, slotNo }  ใส่คนลงช่อง (เด้งคนเดิมออก)
//   { action: "clear", partyNo, slotNo }             เคลียร์ช่องนั้น
export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id: activityId } = await params;

  const activity = await prisma.activity.findUnique({
    where: { id: activityId },
    select: {
      guildId: true,
      partyCount: true,
      partySize: true,
      weekStart: true,
      createdAt: true,
    },
  });
  if (!activity) {
    return NextResponse.json({ error: "ไม่พบตารางบอส" }, { status: 404 });
  }

  const auth = await authorizeManage(activity.guildId, request.headers);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.reason }, { status: 403 });
  }

  // แก้ไขได้เฉพาะสัปดาห์ปัจจุบัน — สัปดาห์ที่ผ่านมาดูอย่างเดียว
  const weekStart = activity.weekStart ?? getWeekStart(activity.createdAt);
  if (!isCurrentWeek(weekStart)) {
    return NextResponse.json(
      { error: "สัปดาห์นี้ผ่านไปแล้ว แก้ไขไม่ได้ (ดูได้อย่างเดียว)" },
      { status: 403 },
    );
  }

  let body: {
    action?: "assign" | "clear" | "move";
    memberId?: string;
    partyNo?: number;
    slotNo?: number;
    fromParty?: number;
    fromSlot?: number;
    toParty?: number;
    toSlot?: number;
  };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "body ไม่ถูกต้อง" }, { status: 400 });
  }

  const inBounds = (party: number, slot: number) =>
    Number.isInteger(party) &&
    party >= 1 &&
    party <= activity.partyCount &&
    Number.isInteger(slot) &&
    slot >= 1 &&
    slot <= activity.partySize;

  // ── move/swap: ลากวางสลับตำแหน่ง ──
  if (body.action === "move") {
    const fp = Number(body.fromParty);
    const fs = Number(body.fromSlot);
    const tp = Number(body.toParty);
    const ts = Number(body.toSlot);
    if (!inBounds(fp, fs) || !inBounds(tp, ts)) {
      return NextResponse.json({ error: "ช่องไม่ถูกต้อง" }, { status: 400 });
    }
    if (fp === tp && fs === ts) return NextResponse.json({ ok: true });

    const src = await prisma.signup.findFirst({
      where: { activityId, partyNo: fp, slotNo: fs },
    });
    if (!src) {
      return NextResponse.json({ error: "ช่องต้นทางว่าง" }, { status: 400 });
    }
    const dst = await prisma.signup.findFirst({
      where: { activityId, partyNo: tp, slotNo: ts },
    });

    // ลบทั้งสองช่อง แล้ววางใหม่ (src→to, dst→from = สลับ; ถ้า dst ว่าง = ย้าย)
    const ops = [
      prisma.signup.deleteMany({
        where: {
          activityId,
          OR: [
            { partyNo: fp, slotNo: fs },
            { partyNo: tp, slotNo: ts },
          ],
        },
      }),
      prisma.signup.create({
        data: { activityId, memberId: src.memberId, partyNo: tp, slotNo: ts },
      }),
    ];
    if (dst) {
      ops.push(
        prisma.signup.create({
          data: {
            activityId,
            memberId: dst.memberId,
            partyNo: fp,
            slotNo: fs,
          },
        }),
      );
    }
    await prisma.$transaction(ops);
    return NextResponse.json({ ok: true });
  }

  const partyNo = Number(body.partyNo);
  const slotNo = Number(body.slotNo);
  if (!inBounds(partyNo, slotNo)) {
    return NextResponse.json({ error: "ช่องปาร์ตี้ไม่ถูกต้อง" }, { status: 400 });
  }

  if (body.action === "clear") {
    await prisma.signup.deleteMany({
      where: { activityId, partyNo, slotNo },
    });
    return NextResponse.json({ ok: true });
  }

  // action = assign — วางคนลงช่อง (คนซ้ำหลายช่องได้ ไม่ดึงออกจากช่องอื่น)
  const memberId = body.memberId;
  if (!memberId) {
    return NextResponse.json({ error: "ต้องระบุสมาชิก" }, { status: 400 });
  }
  const member = await prisma.member.findUnique({ where: { id: memberId } });
  if (!member || member.guildId !== activity.guildId) {
    return NextResponse.json({ error: "ไม่พบสมาชิกในกิลด์" }, { status: 404 });
  }

  await prisma.$transaction([
    prisma.signup.deleteMany({ where: { activityId, partyNo, slotNo } }),
    prisma.signup.create({
      data: { activityId, memberId, partyNo, slotNo },
    }),
  ]);

  return NextResponse.json({ ok: true });
}
