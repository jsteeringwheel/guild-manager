import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { verifyPassword } from "@/lib/auth";

// POST /api/guilds/login — login หัวกิลด์ด้วย username + password
// คืน { guildId, leaderKey } ให้ client เก็บไว้ใช้สิทธิ์จัดการ
export async function POST(request: Request) {
  let body: { username?: string; password?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "body ไม่ถูกต้อง" }, { status: 400 });
  }

  const username = body.username?.trim();
  const password = body.password ?? "";
  if (!username || !password) {
    return NextResponse.json(
      { error: "ต้องใส่ username และ password" },
      { status: 400 },
    );
  }

  const guild = await prisma.guild.findUnique({
    where: { leaderUsername: username },
    select: { id: true, name: true, leaderPassword: true, leaderKey: true },
  });

  if (
    !guild ||
    !guild.leaderPassword ||
    !verifyPassword(password, guild.leaderPassword)
  ) {
    return NextResponse.json(
      { error: "username หรือ password ไม่ถูกต้อง" },
      { status: 401 },
    );
  }

  return NextResponse.json({
    guildId: guild.id,
    name: guild.name,
    leaderKey: guild.leaderKey,
  });
}
