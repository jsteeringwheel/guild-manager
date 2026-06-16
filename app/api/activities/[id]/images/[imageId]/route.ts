import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { authorizeManage } from "@/lib/auth";
import { deletePartyImages } from "@/lib/storage";

// DELETE /api/activities/[id]/images/[imageId] — ลบรูปสถิติ (หัวกิลด์/admin)
export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string; imageId: string }> },
) {
  const { id, imageId } = await params;

  const img = await prisma.partyImage.findUnique({
    where: { id: imageId },
    select: {
      id: true,
      activityId: true,
      path: true,
      activity: { select: { guildId: true } },
    },
  });
  if (!img || img.activityId !== id) {
    return NextResponse.json({ error: "ไม่พบรูป" }, { status: 404 });
  }

  const auth = await authorizeManage(img.activity.guildId, request.headers);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.reason }, { status: 403 });
  }

  await deletePartyImages([img.path]);
  await prisma.partyImage.delete({ where: { id: imageId } });

  return NextResponse.json({ ok: true });
}
