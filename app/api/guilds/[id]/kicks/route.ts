import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { authorizeManage } from "@/lib/auth";
import type { PublicKickLog } from "@/lib/serialize";

// GET /api/guilds/[id]/kicks — ประวัติการเตะ (หัวกิลด์/admin เท่านั้น · ผู้ชมห้ามเห็น)
export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;

  const auth = await authorizeManage(id, request.headers);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.reason }, { status: 403 });
  }

  const logs = await prisma.kickLog.findMany({
    where: { guildId: id },
    orderBy: { kickedAt: "desc" },
  });

  const kicks: PublicKickLog[] = logs.map((k) => ({
    id: k.id,
    ign: k.ign,
    job: k.job,
    reason: k.reason,
    kickedAt: k.kickedAt.toISOString(),
  }));

  return NextResponse.json({ kicks });
}
