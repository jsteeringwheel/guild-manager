import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { isAdminCode } from "@/lib/auth";

// POST /api/guilds/[id]/verify — ตรวจรหัสเข้าห้อง
// body: { code } -> { ok, role }
export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  let body: { code?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "body ไม่ถูกต้อง" }, { status: 400 });
  }

  const code = body.code?.trim();
  if (!code) {
    return NextResponse.json({ ok: false, error: "ต้องใส่รหัส" }, { status: 400 });
  }

  // รหัสมาสเตอร์ admin ใช้ในช่องผู้ชมไม่ได้ — admin ต้อง login ที่ /masterkey (username + รหัส)
  // (ถ้ารับไว้ client จะเก็บเป็นรหัสห้อง แล้ว API contribute ตอบ 403 เพราะไม่ตรง accessCode)
  if (isAdminCode(code)) {
    return NextResponse.json(
      { ok: false, error: "รหัส admin ใช้ในช่องผู้ชมไม่ได้ ให้ login ผ่านหน้า admin" },
      { status: 403 },
    );
  }

  const guild = await prisma.guild.findUnique({
    where: { id },
    select: { accessCode: true, leaderKey: true },
  });
  if (!guild) {
    return NextResponse.json({ error: "ไม่พบห้องกิลด์" }, { status: 404 });
  }

  // ใส่รหัสเข้าห้องถูกต้อง = ลูกกิลด์ดูได้
  if (code.toUpperCase() === guild.accessCode.toUpperCase()) {
    return NextResponse.json({ ok: true, role: "member" });
  }

  // เผื่อหัวกิลด์เอา leaderKey มากรอก
  if (code === guild.leaderKey) {
    return NextResponse.json({ ok: true, role: "leader", leaderKey: guild.leaderKey });
  }

  return NextResponse.json({ ok: false, error: "รหัสไม่ถูกต้อง" }, { status: 403 });
}
