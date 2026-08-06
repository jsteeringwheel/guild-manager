import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { authorizeManage } from "@/lib/auth";

// DELETE /api/guilds/[id]/kicks/[kickId] — ลบรายการประวัติการเตะ (หัวกิลด์/admin)
export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string; kickId: string }> },
) {
  const { id, kickId } = await params;

  const auth = await authorizeManage(id, request.headers);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.reason }, { status: 403 });
  }

  const log = await prisma.kickLog.findUnique({ where: { id: kickId } });
  if (!log || log.guildId !== id) {
    return NextResponse.json({ error: "ไม่พบรายการ" }, { status: 404 });
  }

  await prisma.kickLog.delete({ where: { id: kickId } });
  return NextResponse.json({ ok: true });
}
