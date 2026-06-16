import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { isAdminCode } from "@/lib/auth";

// PUT /api/guilds/order — จัดลำดับรายชื่อกิลด์หน้าแรก (admin เท่านั้น)
// body: { ids: string[] } เรียงตามลำดับที่ต้องการให้แสดง → ตั้ง sortOrder = index
export async function PUT(request: Request) {
  if (!isAdminCode(request.headers.get("x-admin-code"))) {
    return NextResponse.json({ error: "เฉพาะ admin เท่านั้น" }, { status: 403 });
  }

  let body: { ids?: string[] };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "body ไม่ถูกต้อง" }, { status: 400 });
  }
  const ids = Array.isArray(body.ids)
    ? body.ids.filter((x) => typeof x === "string")
    : [];
  if (ids.length === 0) {
    return NextResponse.json({ error: "ไม่มีรายการ" }, { status: 400 });
  }

  await prisma.$transaction(
    ids.map((id, index) =>
      prisma.guild.updateMany({ where: { id }, data: { sortOrder: index } }),
    ),
  );

  return NextResponse.json({ ok: true });
}
