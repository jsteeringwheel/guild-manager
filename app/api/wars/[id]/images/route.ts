import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { MAX_WAR_IMAGES, WAR_IMAGE_TYPES } from "@/lib/guildWar";
import { deletePartyImages, storageReady, uploadPartyImage } from "@/lib/storage";
import { authorizeWarEdit } from "@/lib/warServer";

const MAX_BYTES = 4 * 1024 * 1024; // sync กับ UPLOAD_MAX_BYTES ใน lib/image.ts

class OverLimitError extends Error {}

// POST /api/wars/[id]/images — แนบรูปหลักฐาน 1 รูป (คนที่ลงวอร์นี้ หรือหัวกิลด์/admin)
export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  if (!storageReady()) {
    return NextResponse.json(
      { error: "ยังไม่ได้ตั้งค่าที่เก็บรูป (Supabase Storage)" },
      { status: 503 },
    );
  }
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

  const form = await request.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File)) {
    return NextResponse.json({ error: "ไม่มีไฟล์รูป" }, { status: 400 });
  }
  if (!WAR_IMAGE_TYPES.some((t) => t === file.type)) {
    return NextResponse.json(
      { error: "รองรับเฉพาะรูป JPG/PNG/WebP/GIF" },
      { status: 400 },
    );
  }
  if (file.size > MAX_BYTES) {
    return NextResponse.json({ error: "รูปใหญ่เกิน 4MB" }, { status: 400 });
  }

  const ext = file.type.split("/")[1].replace("jpeg", "jpg");
  const path = `${war.guildId}/war/${id}/${crypto.randomUUID()}.${ext}`;
  let uploaded;
  try {
    uploaded = await uploadPartyImage(
      path,
      Buffer.from(await file.arrayBuffer()),
      file.type,
    );
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "อัปโหลดไม่สำเร็จ" },
      { status: 500 },
    );
  }

  // ล็อกแถววอร์ก่อนนับ — แนบพร้อมกันก็ไม่เกินเพดาน
  try {
    const image = await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "GuildWar" WHERE id = ${id} FOR UPDATE`;
      const n = await tx.guildWarImage.count({ where: { warId: id } });
      if (n >= MAX_WAR_IMAGES) throw new OverLimitError();
      return tx.guildWarImage.create({ data: { warId: id, ...uploaded } });
    });
    return NextResponse.json(
      { image: { id: image.id, url: image.url } },
      { status: 201 },
    );
  } catch (e) {
    await deletePartyImages([uploaded.path]); // ไม่ได้บันทึก → ลบไฟล์กำพร้า
    if (e instanceof OverLimitError) {
      return NextResponse.json(
        { error: `แนบได้ไม่เกิน ${MAX_WAR_IMAGES} รูปต่อวอร์` },
        { status: 409 },
      );
    }
    throw e;
  }
}
