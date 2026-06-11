import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { authorizeManage } from "@/lib/auth";
import { getWeekStart, isCurrentWeek } from "@/lib/week";

async function loadAndAuthorize(activityId: string, headers: Headers) {
  const activity = await prisma.activity.findUnique({
    where: { id: activityId },
    select: {
      guildId: true,
      weekStart: true,
      createdAt: true,
      partyCount: true,
      partySize: true,
    },
  });
  if (!activity) return { error: "ไม่พบกิจกรรม", status: 404 as const };

  const auth = await authorizeManage(activity.guildId, headers);
  if (!auth.ok) return { error: auth.reason, status: 403 as const };

  const weekStart = activity.weekStart ?? getWeekStart(activity.createdAt);
  if (!isCurrentWeek(weekStart)) {
    return { error: "สัปดาห์นี้ผ่านไปแล้ว แก้ไขไม่ได้", status: 403 as const };
  }
  return { activity };
}

// PATCH /api/activities/[id] — แก้ไขกิจกรรม (หัวกิลด์/admin, สัปดาห์ปัจจุบัน)
export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const res = await loadAndAuthorize(id, request.headers);
  if ("error" in res) {
    return NextResponse.json({ error: res.error }, { status: res.status });
  }

  let body: {
    title?: string;
    bosses?: string[];
    partyCount?: number;
    partySize?: number;
  };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "body ไม่ถูกต้อง" }, { status: 400 });
  }

  const title = body.title?.trim();
  if (!title) {
    return NextResponse.json({ error: "ต้องใส่ชื่อกิจกรรม" }, { status: 400 });
  }
  const bosses = Array.isArray(body.bosses)
    ? body.bosses.map((b) => b.trim()).filter(Boolean)
    : [];
  const partyCount = clamp(body.partyCount ?? res.activity.partyCount, 1, 10);
  const partySize = clamp(body.partySize ?? res.activity.partySize, 1, 12);

  await prisma.$transaction([
    prisma.activity.update({
      where: { id },
      data: {
        title,
        boss: bosses.length ? bosses.join(",") : null,
        partyCount,
        partySize,
      },
    }),
    // ถ้าลดจำนวนปาร์ตี้/ที่นั่ง ลบคนที่ตกขอบออก
    prisma.signup.deleteMany({
      where: {
        activityId: id,
        OR: [{ partyNo: { gt: partyCount } }, { slotNo: { gt: partySize } }],
      },
    }),
  ]);

  return NextResponse.json({ ok: true });
}

// DELETE /api/activities/[id] — ลบกิจกรรม (หัวกิลด์/admin, สัปดาห์ปัจจุบัน)
export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const res = await loadAndAuthorize(id, request.headers);
  if ("error" in res) {
    return NextResponse.json({ error: res.error }, { status: res.status });
  }
  await prisma.activity.delete({ where: { id } });
  return NextResponse.json({ ok: true });
}

function clamp(n: number, min: number, max: number) {
  const v = Math.round(Number(n));
  if (!Number.isFinite(v)) return min;
  return Math.min(max, Math.max(min, v));
}
