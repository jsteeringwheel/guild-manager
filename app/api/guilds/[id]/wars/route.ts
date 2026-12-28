import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { authorizeContribute } from "@/lib/auth";
import { cleanWarInput, duplicateWarMessage, toPublicWar } from "@/lib/warServer";

// GET /api/guilds/[id]/wars — สถิติกิลด์วอร์ทุกวอร์ (contribute — ต้องมีรหัสห้อง)
export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const auth = await authorizeContribute(id, request.headers);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.reason }, { status: 403 });
  }

  const wars = await prisma.guildWar.findMany({
    where: { guildId: id },
    orderBy: [{ warDate: "desc" }, { createdAt: "desc" }],
    include: { entries: true, images: { orderBy: { createdAt: "asc" } } },
  });
  return NextResponse.json({ wars: wars.map(toPublicWar) });
}

// POST /api/guilds/[id]/wars — ลงสถิติวอร์ใหม่ (contribute — ผู้ชมก็ลงได้)
// ตอบ editKey ให้คนที่ลงเก็บไว้แก้ของตัวเอง · วอร์เดิม (วัน+คู่แข่ง) มีแล้ว = 409
export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const auth = await authorizeContribute(id, request.headers);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.reason }, { status: 403 });
  }

  const input = await cleanWarInput(id, await request.json().catch(() => null));
  if ("error" in input) {
    return NextResponse.json({ error: input.error }, { status: 400 });
  }

  const editKey = crypto.randomUUID();
  try {
    const war = await prisma.guildWar.create({
      data: {
        ...input.data,
        guildId: id,
        editKey,
        entries: { createMany: { data: input.entries } },
      },
      select: { id: true },
    });
    return NextResponse.json({ id: war.id, editKey }, { status: 201 });
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
      return NextResponse.json(
        { error: duplicateWarMessage(input.data.warDate, input.data.opponent) },
        { status: 409 },
      );
    }
    throw e;
  }
}
