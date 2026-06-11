import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { authorizeManage } from "@/lib/auth";
import { ROLES } from "@/lib/game";

// DELETE /api/guilds/[id]/members/[memberId] — เตะสมาชิก (หัวกิลด์/admin)
export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string; memberId: string }> },
) {
  const { id, memberId } = await params;

  const auth = await authorizeManage(id, request.headers);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.reason }, { status: 403 });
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

  await prisma.member.delete({ where: { id: memberId } });
  return NextResponse.json({ ok: true });
}
