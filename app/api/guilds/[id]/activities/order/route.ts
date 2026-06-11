import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { authorizeManage } from "@/lib/auth";

// PUT /api/guilds/[id]/activities/order
// จัดลำดับกิจกรรม — body: { ids: string[] } เรียงตามลำดับที่ต้องการให้แสดง
// ตั้ง sortOrder = index ให้แต่ละกิจกรรม (หัวกิลด์/admin)
export async function PUT(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id: guildId } = await params;

  const auth = await authorizeManage(guildId, request.headers);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.reason }, { status: 403 });
  }

  let body: { ids?: string[] };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "body ไม่ถูกต้อง" }, { status: 400 });
  }
  const ids = Array.isArray(body.ids) ? body.ids.filter((x) => typeof x === "string") : [];
  if (ids.length === 0) {
    return NextResponse.json({ error: "ไม่มีรายการ" }, { status: 400 });
  }

  // อัปเดตเฉพาะกิจกรรมที่อยู่ในกิลด์นี้จริง
  await prisma.$transaction(
    ids.map((activityId, index) =>
      prisma.activity.updateMany({
        where: { id: activityId, guildId },
        data: { sortOrder: index },
      }),
    ),
  );

  return NextResponse.json({ ok: true });
}
