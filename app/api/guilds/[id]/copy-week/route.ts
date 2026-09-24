import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { authorizeManage } from "@/lib/auth";
import { getWeekStart } from "@/lib/week";

// POST /api/guilds/[id]/copy-week — คัดลอกกิจกรรม+ปาร์ตี้ จากสัปดาห์ fromWeek
// ไปแทนที่สัปดาห์ toWeek ทั้งหมด (หัวกิลด์/admin)
// body: { fromWeek: ISO, toWeek: ISO }
//
// คัดลอก "โครงตาราง + คน + เวลา": title/boss/partyCount/partySize/collectStats/sortOrder
// + partyNotes + partyTimes + signups
// ไม่คัดลอก "สถานะของรอบที่ผ่านมา": clearedParties / absentSlots / รูปสถิติ
// — สัปดาห์ใหม่ยังไม่ได้ลงบอส จึงต้องเริ่มจากยังไม่เคลียร์เสมอ
export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id: guildId } = await params;

  const auth = await authorizeManage(guildId, request.headers);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.reason }, { status: 403 });
  }

  let body: { fromWeek?: string; toWeek?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "body ไม่ถูกต้อง" }, { status: 400 });
  }

  if (!body.fromWeek || !body.toWeek) {
    return NextResponse.json(
      { error: "ต้องระบุสัปดาห์ต้นทาง/ปลายทาง" },
      { status: 400 },
    );
  }
  const f = new Date(body.fromWeek);
  const t = new Date(body.toWeek);
  if (Number.isNaN(f.getTime()) || Number.isNaN(t.getTime())) {
    return NextResponse.json({ error: "สัปดาห์ไม่ถูกต้อง" }, { status: 400 });
  }
  const fromWeek = getWeekStart(f);
  const toWeek = getWeekStart(t);
  if (fromWeek.getTime() === toWeek.getTime()) {
    return NextResponse.json(
      { error: "ต้นทางและปลายทางเป็นสัปดาห์เดียวกัน" },
      { status: 400 },
    );
  }

  const copied = await prisma.$transaction(async (tx) => {
    // ล้างกิจกรรมสัปดาห์ปลายทางก่อน (คัดลอกแบบแทนที่ ทำซ้ำได้)
    await tx.activity.deleteMany({
      where: { guildId, weekStart: toWeek },
    });

    const sources = await tx.activity.findMany({
      where: { guildId, weekStart: fromWeek },
      include: { signups: true },
      orderBy: { sortOrder: "asc" },
    });

    for (const src of sources) {
      const na = await tx.activity.create({
        data: {
          guildId,
          title: src.title,
          boss: src.boss,
          partyCount: src.partyCount,
          partySize: src.partySize,
          collectStats: src.collectStats,
          partyNotes: src.partyNotes,
          partyTimes: src.partyTimes, // เวลานัดของแต่ละปาร์ตี้ติดไปด้วย
          sortOrder: src.sortOrder,
          weekStart: toWeek,
        },
      });
      if (src.signups.length) {
        await tx.signup.createMany({
          data: src.signups.map((s) => ({
            activityId: na.id,
            memberId: s.memberId,
            partyNo: s.partyNo,
            slotNo: s.slotNo,
          })),
        });
      }
    }
    return sources.length;
  });

  return NextResponse.json({ ok: true, copied });
}
