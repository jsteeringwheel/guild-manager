import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { authorizeContribute } from "@/lib/auth";
import { PARTY_CONFLICT_MESSAGE } from "@/lib/party";

// DELETE /api/activities/[id]/images/[imageId] — เอารูปออกจากการแสดง (contribute — ทุกคนในห้อง)
// ลบแค่ระเบียนใน DB — ไฟล์จริงใน storage คงไว้ (ไม่ลบ)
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
      activity: { select: { guildId: true } },
    },
  });
  if (!img) {
    // รูปถูกลบไปแล้ว (มีคนอื่นลบก่อน — หน้าเรายังโชว์รูปเก่าอยู่)
    return NextResponse.json({ error: PARTY_CONFLICT_MESSAGE }, { status: 409 });
  }
  if (img.activityId !== id) {
    return NextResponse.json({ error: "ไม่พบรูป" }, { status: 404 });
  }

  const auth = await authorizeContribute(img.activity.guildId, request.headers);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.reason }, { status: 403 });
  }

  // deleteMany ไม่ throw ถ้ามีคนลบตัดหน้าไประหว่างตรวจสิทธิ์ (delete จะโยน P2025 → 500)
  const r = await prisma.partyImage.deleteMany({ where: { id: imageId } });
  if (r.count === 0) {
    return NextResponse.json({ error: PARTY_CONFLICT_MESSAGE }, { status: 409 });
  }

  return NextResponse.json({ ok: true });
}
