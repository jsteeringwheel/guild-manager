import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { authorizeContribute } from "@/lib/auth";
import { deletePartyImages, storageReady, uploadPartyImage } from "@/lib/storage";
import { PARTY_CONFLICT_MESSAGE } from "@/lib/party";

const MAX_PER_BOSS = 4; // แนบได้ไม่เกิน 4 รูปต่อบอส/ปาร์ตี้
// 4MB — Vercel ตัด body เกิน 4.5MB ทิ้งก่อนถึงโค้ด · sync กับ UPLOAD_MAX_BYTES ใน lib/image.ts
// (client ย่อรูปให้ต่ำกว่านี้ก่อนส่งอยู่แล้ว)
const MAX_BYTES = 4 * 1024 * 1024;

class OverLimitError extends Error {}

function overLimit() {
  return NextResponse.json(
    { error: `แนบได้ไม่เกิน ${MAX_PER_BOSS} รูปต่อบอส — ${PARTY_CONFLICT_MESSAGE}` },
    { status: 409 },
  );
}

// POST /api/activities/[id]/images — แนบรูปสถิติใต้ปาร์ตี้ (contribute — ทุกคนในห้อง)
// multipart/form-data: file, partyNo, boss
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

  const activity = await prisma.activity.findUnique({
    where: { id },
    select: { guildId: true, partyCount: true, boss: true },
  });
  if (!activity) {
    return NextResponse.json({ error: "ไม่พบตารางบอส" }, { status: 404 });
  }

  const auth = await authorizeContribute(activity.guildId, request.headers);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.reason }, { status: 403 });
  }

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return NextResponse.json({ error: "body ไม่ถูกต้อง" }, { status: 400 });
  }

  const file = form.get("file");
  const partyNo = Number(form.get("partyNo"));
  const boss = String(form.get("boss") ?? "").trim();

  if (!(file instanceof File)) {
    return NextResponse.json({ error: "ไม่มีไฟล์รูป" }, { status: 400 });
  }
  if (!Number.isInteger(partyNo) || partyNo < 1 || partyNo > activity.partyCount) {
    return NextResponse.json({ error: "ปาร์ตี้ไม่ถูกต้อง" }, { status: 400 });
  }
  const bosses = activity.boss
    ? activity.boss.split(",").map((s) => s.trim()).filter(Boolean)
    : [];
  if (!bosses.includes(boss)) {
    return NextResponse.json(
      { error: "บอสนี้ไม่อยู่ในตารางบอส" },
      { status: 400 },
    );
  }
  if (!file.type.startsWith("image/")) {
    return NextResponse.json({ error: "ต้องเป็นไฟล์รูปภาพ" }, { status: 400 });
  }
  if (file.size > MAX_BYTES) {
    return NextResponse.json({ error: "รูปใหญ่เกิน 4MB" }, { status: 400 });
  }

  const count = await prisma.partyImage.count({
    where: { activityId: id, partyNo, boss },
  });
  // เช็คเร็วก่อนอัป (กันอัปไฟล์ทิ้งเปล่า ๆ) — ตัวจริงที่กันชนอยู่ใน transaction ข้างล่าง
  // UI ซ่อนปุ่มแนบเมื่อครบแล้ว → มาถึงตรงนี้ได้แปลว่ามีคนอื่นแนบไปก่อน (หน้าเราไม่อัปเดต)
  if (count >= MAX_PER_BOSS) return overLimit();

  const buf = Buffer.from(await file.arrayBuffer());
  const ext = (file.type.split("/")[1] || "png").replace("jpeg", "jpg");
  const path = `${activity.guildId}/${id}/${partyNo}/${crypto.randomUUID()}.${ext}`;

  let uploaded;
  try {
    uploaded = await uploadPartyImage(path, buf, file.type);
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "อัปโหลดไม่สำเร็จ" },
      { status: 500 },
    );
  }

  // นับ + บันทึกแบบ atomic: ล็อกแถว Activity (FOR UPDATE) ให้คนที่แนบพร้อมกันเข้าคิวทีละคน
  // ไม่งั้นสองคนที่เห็น 3 รูปพร้อมกันจะผ่านทั้งคู่ → ได้ 5 รูป
  // (FOR UPDATE ไม่แตะ updatedAt จึงไม่ทำให้ draft ของตารางนี้ชน 409)
  let image;
  try {
    image = await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "Activity" WHERE id = ${id} FOR UPDATE`;
      const n = await tx.partyImage.count({
        where: { activityId: id, partyNo, boss },
      });
      if (n >= MAX_PER_BOSS) throw new OverLimitError();
      return tx.partyImage.create({
        data: { activityId: id, partyNo, boss, path: uploaded.path, url: uploaded.url },
      });
    });
  } catch (e) {
    // ไฟล์อัปไปแล้วแต่ไม่ได้บันทึก → ลบทิ้งกันไฟล์กำพร้าใน bucket
    await deletePartyImages([uploaded.path]);
    if (e instanceof OverLimitError) return overLimit();
    throw e;
  }

  return NextResponse.json(
    { image: { id: image.id, partyNo, boss, url: image.url } },
    { status: 201 },
  );
}
