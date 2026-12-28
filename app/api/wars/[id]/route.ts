import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { WAR_CONFLICT_MESSAGE } from "@/lib/guildWar";
import {
  authorizeWarEdit,
  cleanWarInput,
  duplicateWarMessage,
} from "@/lib/warServer";

class ConflictError extends Error {}

function conflict() {
  return NextResponse.json({ error: WAR_CONFLICT_MESSAGE }, { status: 409 });
}

// โหลดวอร์ + ตรวจสิทธิ์แก้ (คนที่ลงเอง หรือหัวกิลด์/admin)
async function loadForEdit(id: string, headers: Headers) {
  const war = await prisma.guildWar.findUnique({
    where: { id },
    select: { guildId: true, editKey: true, createdAt: true },
  });
  if (!war) {
    return {
      error: NextResponse.json({ error: "ไม่พบสถิติวอร์นี้" }, { status: 404 }),
    };
  }
  const auth = await authorizeWarEdit(war, headers);
  if (!auth.ok) {
    return {
      error: NextResponse.json({ error: auth.reason }, { status: 403 }),
    };
  }
  return { guildId: war.guildId, createdAt: war.createdAt };
}

// PATCH /api/wars/[id] — แก้ทั้งวอร์ (แทนที่รายชื่อทั้งชุด)
// ต้องส่ง baseUpdatedAt · ถ้ามีคนแก้ไปก่อน → 409 ไม่เขียนทับ
export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const war = await loadForEdit(id, request.headers);
  if (war.error) return war.error;

  const body = await request.json().catch(() => null);
  const base = new Date(String(body?.baseUpdatedAt ?? ""));
  if (Number.isNaN(base.getTime())) {
    return NextResponse.json({ error: "baseUpdatedAt ไม่ถูกต้อง" }, { status: 400 });
  }
  const input = await cleanWarInput(war.guildId, body, war.createdAt);
  if ("error" in input) {
    return NextResponse.json({ error: input.error }, { status: 400 });
  }

  try {
    await prisma.$transaction(async (tx) => {
      const r = await tx.guildWar.updateMany({
        where: { id, updatedAt: base },
        data: { ...input.data, updatedAt: new Date() },
      });
      if (r.count === 0) throw new ConflictError();
      await tx.guildWarEntry.deleteMany({ where: { warId: id } });
      await tx.guildWarEntry.createMany({
        data: input.entries.map((e) => ({ ...e, warId: id })),
      });
    });
  } catch (e) {
    if (e instanceof ConflictError) return conflict();
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
      return NextResponse.json(
        { error: duplicateWarMessage(input.data.warDate, input.data.opponent) },
        { status: 409 },
      );
    }
    throw e;
  }
  return NextResponse.json({ ok: true });
}

// DELETE /api/wars/[id] — ลบวอร์ (รายชื่อ/ระเบียนรูปหายตาม cascade · ไฟล์รูปใน storage คงไว้)
export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const war = await loadForEdit(id, request.headers);
  if (war.error) return war.error;
  await prisma.guildWar.deleteMany({ where: { id } });
  return NextResponse.json({ ok: true });
}
