import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { makeLeaderKey } from "@/lib/game";
import { hashPassword } from "@/lib/auth";
import type { GuildCard } from "@/lib/serialize";

// GET /api/guilds — รายการห้องกิลด์ทั้งหมด (สาธารณะ สำหรับหน้าแรก)
export async function GET() {
  const guilds = await prisma.guild.findMany({
    orderBy: { createdAt: "desc" },
    include: { _count: { select: { members: true, activities: true } } },
  });

  const cards: GuildCard[] = guilds.map((g) => ({
    id: g.id,
    name: g.name,
    tag: g.tag,
    world: g.world,
    emblem: g.emblem,
    memberCount: g._count.members,
    activityCount: g._count.activities,
  }));

  return NextResponse.json({ guilds: cards });
}

// POST /api/guilds — สร้างห้องกิลด์ใหม่ (ผู้สร้าง = หัวกิลด์)
export async function POST(request: Request) {
  let body: {
    name?: string;
    world?: string;
    emblem?: string;
    username?: string;
    password?: string;
    viewerPassword?: string;
  };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "body ไม่ถูกต้อง" }, { status: 400 });
  }

  const name = body.name?.trim();
  const username = body.username?.trim();
  const password = body.password ?? "";
  const viewerPassword = body.viewerPassword?.trim() ?? "";
  const emblem = body.emblem || "⚔️";
  if (!name) {
    return NextResponse.json({ error: "ต้องใส่ชื่อกิลด์" }, { status: 400 });
  }
  // กันรูปตราใหญ่เกิน (data URL ของ 56×56 PNG เล็กมากอยู่แล้ว)
  if (emblem.length > 100000) {
    return NextResponse.json({ error: "รูปตราใหญ่เกินไป" }, { status: 400 });
  }
  if (!username || username.length < 3) {
    return NextResponse.json(
      { error: "username ต้องยาวอย่างน้อย 3 ตัว" },
      { status: 400 },
    );
  }
  if (password.length < 4) {
    return NextResponse.json(
      { error: "password ต้องยาวอย่างน้อย 4 ตัว" },
      { status: 400 },
    );
  }
  if (viewerPassword.length < 4) {
    return NextResponse.json(
      { error: "รหัสผ่านเข้าชมต้องยาวอย่างน้อย 4 ตัว" },
      { status: 400 },
    );
  }

  // username ห้ามซ้ำ
  const exists = await prisma.guild.findUnique({
    where: { leaderUsername: username },
    select: { id: true },
  });
  if (exists) {
    return NextResponse.json(
      { error: "username นี้ถูกใช้แล้ว" },
      { status: 409 },
    );
  }

  // รหัสผ่านเข้าชม ตั้งโดยผู้สร้าง
  const accessCode = viewerPassword;
  const leaderKey = makeLeaderKey();

  const guild = await prisma.guild.create({
    data: {
      name,
      world: body.world?.trim() || null,
      emblem,
      accessCode,
      leaderUsername: username,
      leaderPassword: hashPassword(password),
      leaderKey,
    },
  });

  // คืน accessCode + leaderKey ครั้งเดียวให้ผู้สร้างเก็บ (login อัตโนมัติ)
  return NextResponse.json(
    {
      guild: {
        id: guild.id,
        name: guild.name,
        emblem: guild.emblem,
      },
      accessCode,
      leaderKey,
    },
    { status: 201 },
  );
}
