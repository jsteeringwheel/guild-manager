import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { authorizeManage } from "@/lib/auth";
import { getWeekStart, isCurrentWeek } from "@/lib/week";

// POST /api/guilds/[id]/copy-week — คัดลอกกิจกรรม+ปาร์ตี้จากสัปดาห์ก่อนหน้า
// มาแทนที่สัปดาห์ปัจจุบันทั้งหมด (หัวกิลด์/admin)
// body: { fromWeek: ISO }
export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id: guildId } = await params;

  const auth = await authorizeManage(guildId, request.headers);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.reason }, { status: 403 });
  }

  let body: { fromWeek?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "body ไม่ถูกต้อง" }, { status: 400 });
  }

  if (!body.fromWeek) {
    return NextResponse.json({ error: "ต้องระบุสัปดาห์ต้นทาง" }, { status: 400 });
  }
  const fromWeek = new Date(body.fromWeek);
  if (Number.isNaN(fromWeek.getTime())) {
    return NextResponse.json({ error: "สัปดาห์ไม่ถูกต้อง" }, { status: 400 });
  }
  if (isCurrentWeek(fromWeek)) {
    return NextResponse.json(
      { error: "เป็นสัปดาห์ปัจจุบันอยู่แล้ว" },
      { status: 400 },
    );
  }

  const currentWeek = getWeekStart(new Date());

  const copied = await prisma.$transaction(async (tx) => {
    // ล้างกิจกรรมสัปดาห์ปัจจุบันก่อน (คัดลอกแบบแทนที่ ทำซ้ำได้)
    await tx.activity.deleteMany({
      where: { guildId, weekStart: currentWeek },
    });

    const sources = await tx.activity.findMany({
      where: { guildId, weekStart: fromWeek },
      include: { signups: true },
    });

    for (const src of sources) {
      const na = await tx.activity.create({
        data: {
          guildId,
          title: src.title,
          boss: src.boss,
          partyCount: src.partyCount,
          partySize: src.partySize,
          weekStart: currentWeek,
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
