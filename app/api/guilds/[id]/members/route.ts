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

  let body: { ign?: string; job?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "body ไม่ถูกต้อง" }, { status: 400 });
  }

  const ign = body.ign?.trim();
  if (!ign) {
    return NextResponse.json({ error: "ต้องใส่ชื่อตัวละคร" }, { status: 400 });
  }

  const member = await prisma.member.create({
    data: {
      guildId: id,
      ign,
      job: body.job?.trim() || null,
      role: ROLES.MEMBER,
    },
  });

  return NextResponse.json(
    {
      member: {
        id: member.id,
        ign: member.ign,
        job: member.job,
        role: member.role,
      },
    },
    { status: 201 },
  );
}
