import { randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import { prisma } from "./prisma";

// ── authorize ฝั่งเซิร์ฟเวอร์ (iteration 1) ──────────────────────
// สิทธิ์จัดการห้อง = หัวกิลด์ (ส่ง leaderKey ที่ได้หลัง login) หรือ admin (รหัสมาสเตอร์)
// client ส่งมาทาง header: x-leader-key / x-admin-code

// ── password hash ของหัวกิลด์ (scrypt + salt) เก็บรูป "salt:hash" ──
export function hashPassword(password: string): string {
  const salt = randomBytes(16).toString("hex");
  const hash = scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${hash}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  const [salt, hash] = stored.split(":");
  if (!salt || !hash) return false;
  const test = scryptSync(password, salt, 64);
  const known = Buffer.from(hash, "hex");
  return known.length === test.length && timingSafeEqual(known, test);
}

export function isAdminCode(code: string | null | undefined): boolean {
  const master = process.env.ADMIN_MASTER_CODE;
  return Boolean(master && code && code === master);
}

export type ManageAuth =
  | { ok: true; role: "leader" | "admin" }
  | { ok: false; reason: string };

export async function authorizeManage(
  guildId: string,
  headers: Headers,
): Promise<ManageAuth> {
  if (isAdminCode(headers.get("x-admin-code"))) {
    return { ok: true, role: "admin" };
  }

  const leaderKey = headers.get("x-leader-key");
  if (leaderKey) {
    const guild = await prisma.guild.findUnique({
      where: { id: guildId },
      select: { leaderKey: true },
    });
    if (guild && guild.leaderKey === leaderKey) {
      return { ok: true, role: "leader" };
    }
  }

  return { ok: false, reason: "ไม่มีสิทธิ์จัดการห้องนี้" };
}
