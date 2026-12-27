import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { isAdminCode } from "@/lib/auth";
import { toGuildDetail } from "@/lib/serialize";

// GET /api/guilds/[id] — รายละเอียดห้อง (roster + กิจกรรม + การลงชื่อ)
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;

  const guild = await prisma.guild.findUnique({
    where: { id },
    include: {
      _count: { select: { wars: true } },
      members: { orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }] },
      activities: {
        orderBy: [{ sortOrder: "asc" }, { createdAt: "desc" }],
        include: {
          signups: { include: { member: { select: { ign: true } } } },
          images: { orderBy: { createdAt: "asc" } },
        },
      },
      polls: {
        orderBy: [{ sortOrder: "asc" }, { createdAt: "desc" }],
        include: {
          options: { orderBy: { sortOrder: "asc" } },
          votes: { include: { member: { select: { ign: true } } } },
        },
      },
    },
  });

  if (!guild) {
    return NextResponse.json({ error: "ไม่พบห้องกิลด์" }, { status: 404 });
  }

  return NextResponse.json({ guild: toGuildDetail(guild) });
}

// DELETE /api/guilds/[id] — ลบกิลด์ (admin เท่านั้น)
// cascade ลบสมาชิก/กิจกรรม/การลงชื่อทั้งหมด
export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;

  if (!isAdminCode(request.headers.get("x-admin-code"))) {
    return NextResponse.json(
      { error: "เฉพาะ admin เท่านั้นที่ลบกิลด์ได้" },
      { status: 403 },
    );
  }

  const guild = await prisma.guild.findUnique({
    where: { id },
    select: { id: true },
  });
  if (!guild) {
    return NextResponse.json({ error: "ไม่พบห้องกิลด์" }, { status: 404 });
  }

  await prisma.guild.delete({ where: { id } });
  return NextResponse.json({ ok: true });
}
