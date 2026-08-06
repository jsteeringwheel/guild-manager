import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { authorizeManage } from "@/lib/auth";
import { ROLES } from "@/lib/game";

// DELETE /api/guilds/[id]/members/[memberId] — เตะสมาชิก (หัวกิลด์/admin)
// body: { reason: string } — บังคับ · บันทึกประวัติ (snapshot ชื่อ) ก่อนลบ
export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string; memberId: string }> },
) {
  const { id, memberId } = await params;

  const auth = await authorizeManage(id, request.headers);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.reason }, { status: 403 });
  }

  let body: { reason?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "body ไม่ถูกต้อง" }, { status: 400 });
  }
  const reason = String(body.reason ?? "").trim().slice(0, 300);
  if (!reason) {
    return NextResponse.json({ error: "ต้องใส่เหตุผลไล่ออก" }, { status: 400 });
  }

  const member = await prisma.member.findUnique({ where: { id: memberId } });
  if (!member || member.guildId !== id) {
    return NextResponse.json({ error: "ไม่พบสมาชิก" }, { status: 404 });
  }
  if (member.role === ROLES.LEADER) {
    return NextResponse.json(
      { error: "เตะหัวกิลด์ไม่ได้" },
      { status: 400 },
    );
  }

  // บันทึกประวัติ (snapshot) แล้วค่อยลบ — อะตอมมิก
  await prisma.$transaction([
    prisma.kickLog.create({
      data: { guildId: id, ign: member.ign, job: member.job, reason },
    }),
    prisma.member.delete({ where: { id: memberId } }),
  ]);
  return NextResponse.json({ ok: true });
}
