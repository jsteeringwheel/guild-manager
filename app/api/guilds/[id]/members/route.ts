import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { authorizeManage } from "@/lib/auth";
import { ROLES } from "@/lib/game";

// POST /api/guilds/[id]/members — เพิ่มสมาชิก (หัวกิลด์/admin)
export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;

  const auth = await authorizeManage(id, request.headers);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.reason }, { status: 403 });
  }

  let body: { ign?: string; igns?: string[] };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "body ไม่ถูกต้อง" }, { status: 400 });
  }

  // รับได้ทั้งชื่อเดียว (ign) หรือหลายชื่อ (igns) — clean + ตัดซ้ำในชุด + cap ความยาว
  const raw = body.igns ?? (body.ign ? [body.ign] : []);
  const names = [
    ...new Set(
      raw
        .map((s) => String(s).trim().slice(0, 20))
        .filter(Boolean),
    ),
  ].slice(0, 200); // กันเพิ่มทีเดียวเยอะเกิน

  if (names.length === 0) {
    return NextResponse.json({ error: "ต้องใส่ชื่อตัวละคร" }, { status: 400 });
  }

  await prisma.member.createMany({
    data: names.map((ign) => ({ guildId: id, ign, role: ROLES.MEMBER })),
  });

  return NextResponse.json({ ok: true, count: names.length }, { status: 201 });
}
