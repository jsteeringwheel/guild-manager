import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { authorizeManage } from "@/lib/auth";
import { getWeekStart } from "@/lib/week";

// POST /api/guilds/[id]/activities — สร้างกิจกรรม/ปาร์ตี้ลงบอส (หัวกิลด์/admin)
export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;

  const auth = await authorizeManage(id, request.headers);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.reason }, { status: 403 });
  }

  let body: {
    title?: string;
    bosses?: string[];
    partyCount?: number;
    partySize?: number;
    collectStats?: boolean;
    scheduledAt?: string;
    weekStart?: string;
  };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "body ไม่ถูกต้อง" }, { status: 400 });
  }

  const title = body.title?.trim();
  if (!title) {
    return NextResponse.json({ error: "ต้องใส่ชื่อตารางบอส" }, { status: 400 });
  }

  const partyCount = clamp(body.partyCount ?? 1, 1, 10);
  const partySize = clamp(body.partySize ?? 6, 1, 12);

  // หลายบอสต่อกิจกรรม — เก็บเป็น comma-separated
  const bosses = Array.isArray(body.bosses)
    ? body.bosses.map((b) => b.trim()).filter(Boolean)
    : [];

  const activity = await prisma.activity.create({
    data: {
      guildId: id,
      title,
      boss: bosses.length ? bosses.join(",") : null,
      partyCount,
      partySize,
      collectStats: body.collectStats !== false, // ไม่ส่งมา = เก็บ (true)
      scheduledAt: body.scheduledAt ? new Date(body.scheduledAt) : null,
      // สร้างในสัปดาห์ที่เลือก (ปรับให้เป็นต้นสัปดาห์เสมอ) — ไม่ส่งมา = สัปดาห์ปัจจุบัน
      weekStart: getWeekStart(
        body.weekStart && !isNaN(Date.parse(body.weekStart))
          ? new Date(body.weekStart)
          : new Date(),
      ),
    },
  });

  return NextResponse.json({ activity: { id: activity.id } }, { status: 201 });
}

function clamp(n: number, min: number, max: number) {
  const v = Math.round(Number(n));
  if (!Number.isFinite(v)) return min;
  return Math.min(max, Math.max(min, v));
}
