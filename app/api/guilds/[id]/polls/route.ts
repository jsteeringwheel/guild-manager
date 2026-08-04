import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { authorizeManage } from "@/lib/auth";

// POST /api/guilds/[id]/polls — ตั้งโพลใหม่ (หัวกิลด์/admin เท่านั้น)
// body: { question: string }
export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;

  const auth = await authorizeManage(id, request.headers);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.reason }, { status: 403 });
  }

  let body: { question?: string; options?: string[] };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "body ไม่ถูกต้อง" }, { status: 400 });
  }

  const question = String(body.question ?? "").trim().slice(0, 200);
  if (!question) {
    return NextResponse.json({ error: "ต้องใส่คำถามของโพล" }, { status: 400 });
  }

  // ตัวเลือก: trim, ตัดที่ว่าง, cap ความยาว/จำนวน — ต้องมีอย่างน้อย 2 ตัว
  const options = (Array.isArray(body.options) ? body.options : [])
    .map((s) => String(s).trim().slice(0, 60))
    .filter(Boolean)
    .slice(0, 10);
  if (options.length < 2) {
    return NextResponse.json(
      { error: "ต้องมีตัวเลือกอย่างน้อย 2 ตัว" },
      { status: 400 },
    );
  }

  const poll = await prisma.poll.create({
    data: {
      guildId: id,
      question,
      options: {
        create: options.map((label, i) => ({ label, sortOrder: i })),
      },
    },
    select: { id: true },
  });

  return NextResponse.json({ poll }, { status: 201 });
}
