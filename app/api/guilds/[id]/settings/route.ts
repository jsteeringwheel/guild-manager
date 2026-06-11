import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { authorizeManage, hashPassword } from "@/lib/auth";
import type { Prisma } from "@prisma/client";

// GET /api/guilds/[id]/settings — ค่าปัจจุบันสำหรับ prefill (หัวกิลด์/admin)
export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const auth = await authorizeManage(id, request.headers);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.reason }, { status: 403 });
  }
  const guild = await prisma.guild.findUnique({
    where: { id },
    select: {
      name: true,
      world: true,
      emblem: true,
      leaderUsername: true,
      accessCode: true,
    },
  });
  if (!guild) {
    return NextResponse.json({ error: "ไม่พบห้องกิลด์" }, { status: 404 });
  }
  return NextResponse.json({
    name: guild.name,
    world: guild.world ?? "",
    emblem: guild.emblem,
    username: guild.leaderUsername ?? "",
    accessCode: guild.accessCode,
  });
}

// PATCH /api/guilds/[id]/settings — แก้ไขข้อมูลกิลด์ (หัวกิลด์/admin)
// password เว้นว่าง = ไม่เปลี่ยน
export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const auth = await authorizeManage(id, request.headers);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.reason }, { status: 403 });
  }

  let body: {
    name?: string;
    world?: string;
    emblem?: string;
    username?: string;
    password?: string;
    accessCode?: string;
  };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "body ไม่ถูกต้อง" }, { status: 400 });
  }

  const data: Prisma.GuildUpdateInput = {};

  if (body.name !== undefined) {
    const name = body.name.trim();
    if (!name) {
      return NextResponse.json({ error: "ต้องใส่ชื่อกิลด์" }, { status: 400 });
    }
    data.name = name;
  }

  if (body.world !== undefined) {
    data.world = body.world.trim() || null;
  }

  if (body.emblem !== undefined) {
    const emblem = body.emblem || "⚔️";
    if (emblem.length > 100000) {
      return NextResponse.json({ error: "รูปตราใหญ่เกินไป" }, { status: 400 });
    }
    data.emblem = emblem;
  }

  if (body.username !== undefined) {
    const username = body.username.trim();
    if (username.length < 3) {
      return NextResponse.json(
        { error: "username ต้องยาวอย่างน้อย 3 ตัว" },
        { status: 400 },
      );
    }
    // ห้ามซ้ำกับกิลด์อื่น
    const exists = await prisma.guild.findUnique({
      where: { leaderUsername: username },
      select: { id: true },
    });
    if (exists && exists.id !== id) {
      return NextResponse.json(
        { error: "username นี้ถูกใช้แล้ว" },
        { status: 409 },
      );
    }
    data.leaderUsername = username;
  }

  // password: อัปเดตเฉพาะเมื่อกรอกมา (ไม่ว่าง)
  if (body.password) {
    if (body.password.length < 4) {
      return NextResponse.json(
        { error: "password ต้องยาวอย่างน้อย 4 ตัว" },
        { status: 400 },
      );
    }
    data.leaderPassword = hashPassword(body.password);
  }

  if (body.accessCode !== undefined) {
    const code = body.accessCode.trim();
    if (code.length < 4) {
      return NextResponse.json(
        { error: "รหัสผ่านห้องต้องยาวอย่างน้อย 4 ตัว" },
        { status: 400 },
      );
    }
    data.accessCode = code;
  }

  await prisma.guild.update({ where: { id }, data });
  return NextResponse.json({ ok: true });
}
