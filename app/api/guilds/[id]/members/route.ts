import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { authorizeManage } from "@/lib/auth";
import { BOSSES, ROLES } from "@/lib/game";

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

// PATCH /api/guilds/[id]/members — แก้ชื่อ + บอส + จัดลำดับสมาชิก (หัวกิลด์/admin)
// body: { updates?: { id, ign?, bosses? }[], order?: string[] }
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
    updates?: { id?: string; ign?: string; bosses?: string[] }[];
    order?: string[];
  };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "body ไม่ถูกต้อง" }, { status: 400 });
  }

  // clean แต่ละคน: อัปเดต ign และ/หรือ bosses ตามที่ส่งมา
  const valid: { id: string; data: { ign?: string; bosses?: string | null } }[] =
    [];
  for (const u of Array.isArray(body.updates) ? body.updates : []) {
    const mid = String(u?.id ?? "");
    if (!mid) continue;
    const data: { ign?: string; bosses?: string | null } = {};
    if (typeof u?.ign === "string") {
      const ign = u.ign.trim().slice(0, 20);
      if (ign) data.ign = ign;
    }
    if (Array.isArray(u?.bosses)) {
      const list = u.bosses.filter((b) => (BOSSES as readonly string[]).includes(b));
      data.bosses = list.length ? [...new Set(list)].join(",") : null;
    }
    if (Object.keys(data).length) valid.push({ id: mid, data });
  }

  // ลำดับ: ตั้ง sortOrder = index ตามที่ส่งมา
  const order = (Array.isArray(body.order) ? body.order : []).filter(
    (x) => typeof x === "string",
  );

  const ops = [
    ...valid.map((u) =>
      prisma.member.updateMany({
        where: { id: u.id, guildId: id },
        data: u.data,
      }),
    ),
    ...order.map((mid, index) =>
      prisma.member.updateMany({
        where: { id: mid, guildId: id },
        data: { sortOrder: index },
      }),
    ),
  ];

  if (ops.length > 0) await prisma.$transaction(ops);

  return NextResponse.json({ ok: true, count: valid.length });
}
