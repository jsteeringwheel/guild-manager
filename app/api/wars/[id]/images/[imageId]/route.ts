import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { authorizeWarEdit } from "@/lib/warServer";

// DELETE /api/wars/[id]/images/[imageId] — เอารูปออก (ลบแค่ระเบียน ไฟล์จริงคงไว้)
export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string; imageId: string }> },
) {
  const { id, imageId } = await params;
  const war = await prisma.guildWar.findUnique({
    where: { id },
    select: { guildId: true, editKey: true },
  });
  if (!war) {
    return NextResponse.json({ error: "ไม่พบสถิติวอร์นี้" }, { status: 404 });
  }
  const auth = await authorizeWarEdit(war, request.headers);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.reason }, { status: 403 });
  }
  // deleteMany: ถูกลบไปก่อนแล้วก็ถือว่าสำเร็จ
  await prisma.guildWarImage.deleteMany({ where: { id: imageId, warId: id } });
  return NextResponse.json({ ok: true });
}
