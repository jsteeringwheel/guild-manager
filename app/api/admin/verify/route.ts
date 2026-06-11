import { NextResponse } from "next/server";
import { isAdminCode } from "@/lib/auth";

// POST /api/admin/verify — login admin ด้วย username + password (หน้า /masterkey)
export async function POST(request: Request) {
  let body: { username?: string; password?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ ok: false }, { status: 400 });
  }

  const username = body.username?.trim();
  const expectedUser = process.env.ADMIN_USERNAME || "admin";

  // username ต้องตรง + password ต้องตรงรหัสมาสเตอร์
  if (username === expectedUser && isAdminCode(body.password)) {
    return NextResponse.json({ ok: true });
  }
  return NextResponse.json(
    { ok: false, error: "username หรือ password ไม่ถูกต้อง" },
    { status: 401 },
  );
}
