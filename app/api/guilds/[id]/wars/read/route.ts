import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { authorizeContribute } from "@/lib/auth";
import { todayKey, WAR_IMAGE_TYPES } from "@/lib/guildWar";
import { readWarImage, WarReadError, warReaderReady } from "@/lib/warReader";

export const maxDuration = 60; // อ่านรูปใช้เวลาหลายวินาที

const MAX_BYTES = 4 * 1024 * 1024; // sync กับ UPLOAD_MAX_BYTES ใน lib/image.ts
// เพดานต่อวัน — ทุกครั้งเสียเงินจริง และใครก็สร้างห้องเองได้ จึงต้องมีเพดานรวมทั้งเว็บด้วย
const DAILY_PER_GUILD = 30;
const DAILY_TOTAL = 100;

async function hit(key: string): Promise<number> {
  const r = await prisma.aiReadUsage.upsert({
    where: { key },
    create: { key, count: 1 },
    update: { count: { increment: 1 } },
  });
  return r.count;
}

// POST /api/guilds/[id]/wars/read — อ่านรูป 1 รูปด้วย AI (contribute) · ไม่บันทึกอะไร
// multipart/form-data: file
export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const auth = await authorizeContribute(id, request.headers);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.reason }, { status: 403 });
  }
  if (!warReaderReady()) {
    return NextResponse.json(
      { error: "ยังไม่ได้เปิดใช้การอ่านรูปอัตโนมัติ (ANTHROPIC_API_KEY)" },
      { status: 503 },
    );
  }

  const form = await request.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File)) {
    return NextResponse.json({ error: "ไม่มีไฟล์รูป" }, { status: 400 });
  }
  const mediaType = WAR_IMAGE_TYPES.find((t) => t === file.type);
  if (!mediaType) {
    return NextResponse.json(
      { error: "รองรับเฉพาะรูป JPG/PNG/WebP/GIF" },
      { status: 400 },
    );
  }
  if (file.size > MAX_BYTES) {
    return NextResponse.json({ error: "รูปใหญ่เกิน 4MB" }, { status: 400 });
  }

  const guild = await prisma.guild.findUnique({
    where: { id },
    select: {
      name: true,
      members: {
        select: { id: true, ign: true },
        orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
      },
    },
  });
  if (!guild) {
    return NextResponse.json({ error: "ไม่พบห้องกิลด์" }, { status: 404 });
  }

  const day = todayKey();
  if (
    (await hit(`${day}:${id}`)) > DAILY_PER_GUILD ||
    (await hit(day)) > DAILY_TOTAL
  ) {
    return NextResponse.json(
      { error: "วันนี้อ่านรูปอัตโนมัติครบโควตาแล้ว กรอกเองหรือลองใหม่พรุ่งนี้" },
      { status: 429 },
    );
  }

  try {
    const result = await readWarImage({
      data: Buffer.from(await file.arrayBuffer()).toString("base64"),
      mediaType,
      guildName: guild.name,
      members: guild.members,
    });
    return NextResponse.json({ result });
  } catch (e) {
    if (e instanceof WarReadError) {
      return NextResponse.json({ error: e.message }, { status: 502 });
    }
    throw e;
  }
}
