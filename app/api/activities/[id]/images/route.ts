import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { authorizeContribute, authorizeManage } from "@/lib/auth";
import { storageReady, uploadPartyImage } from "@/lib/storage";

const MAX_PER_BOSS = 4; // แนบได้ไม่เกิน 4 รูปต่อบอส/ปาร์ตี้
const MAX_BYTES = 6 * 1024 * 1024; // 6MB

// POST /api/activities/[id]/images — แนบรูปสถิติใต้ปาร์ตี้ (หัวกิลด์/admin)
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
    return NextResponse.json({ error: "รูปใหญ่เกิน 6MB" }, { status: 400 });
  }

  const count = await prisma.partyImage.count({
    where: { activityId: id, partyNo, boss },
  });
  if (count >= MAX_PER_BOSS) {
    return NextResponse.json(
      { error: `แนบได้ไม่เกิน ${MAX_PER_BOSS} รูปต่อบอส` },
      { status: 400 },
    );
  }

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

  const image = await prisma.partyImage.create({
    data: { activityId: id, partyNo, boss, path: uploaded.path, url: uploaded.url },
  });

  return NextResponse.json(
    { image: { id: image.id, partyNo, boss, url: image.url } },
    { status: 201 },
  );
}

// PATCH /api/activities/[id]/images — ย้ายรูปไปปาร์ตี้ใหม่ (ตอนสลับลำดับปาร์ตี้) (หัวกิลด์/admin)
// body: { items: { id: string, partyNo: number }[] }
export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;

  const activity = await prisma.activity.findUnique({
    where: { id },
    select: { guildId: true, partyCount: true },
  });
  if (!activity) {
    return NextResponse.json({ error: "ไม่พบตารางบอส" }, { status: 404 });
  }

  const auth = await authorizeManage(activity.guildId, request.headers);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.reason }, { status: 403 });
  }

  let body: { items?: { id?: string; partyNo?: number }[] };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "body ไม่ถูกต้อง" }, { status: 400 });
  }

  // รูปที่มีจริงในตารางบอสนี้ (กันแก้รูปตารางอื่น)
  const owned = await prisma.partyImage.findMany({
    where: { activityId: id },
    select: { id: true },
  });
  const ownedIds = new Set(owned.map((im) => im.id));

  const updates: { id: string; partyNo: number }[] = [];
  for (const it of Array.isArray(body.items) ? body.items : []) {
    const imgId = String(it?.id ?? "");
    const pn = Number(it?.partyNo);
    if (!ownedIds.has(imgId)) continue;
    if (!Number.isInteger(pn) || pn < 1 || pn > activity.partyCount) continue;
    updates.push({ id: imgId, partyNo: pn });
  }

  if (updates.length) {
    await prisma.$transaction(
      updates.map((u) =>
        prisma.partyImage.update({
          where: { id: u.id },
          data: { partyNo: u.partyNo },
        }),
      ),
    );
  }

  return NextResponse.json({ ok: true, count: updates.length });
}
