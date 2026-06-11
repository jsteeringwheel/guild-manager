// ข้อมูลเฉพาะเกม Maplestory M — แยกไว้ที่เดียวเพื่อให้เพิ่ม/แก้ง่าย
// (NO MAGIC: ไม่ฮาร์ดโค้ดกระจายตามไฟล์)

export const JOBS = [
  "Warrior",
  "Magician",
  "Bowman",
  "Thief",
  "Pirate",
] as const;

export type Job = (typeof JOBS)[number];

// สีประจำอาชีพ สำหรับ badge แบบ 8-bit
export const JOB_COLOR: Record<string, string> = {
  Warrior: "#b13e53",
  Magician: "#41a6f6",
  Bowman: "#38b764",
  Thief: "#a35cc7",
  Pirate: "#ffcd75",
};

// รายชื่อบอส
export const BOSSES = [
  "Damien",
  "Lucid",
  "Gloom",
  "Archon",
  "Will",
  "Verus Hilla",
  "Azazelle",
] as const;

// ไอคอน 8-bit ให้เลือกตอนสร้างห้อง
export const EMBLEMS = [
  "⚔️",
  "🛡️",
  "🏹",
  "🔮",
  "🗡️",
  "👑",
  "🐉",
  "💀",
  "🔥",
  "⭐",
  "🍄",
  "🌙",
] as const;

export const ROLES = {
  LEADER: "leader",
  MEMBER: "member",
  ADMIN: "admin",
} as const;

// สร้างรหัสเข้าห้องแบบอ่านง่าย (ตัดอักขระที่สับสน 0/O/1/I ออก)
export function makeAccessCode(): string {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let code = "";
  for (let i = 0; i < 6; i++) {
    code += alphabet[Math.floor(Math.random() * alphabet.length)];
  }
  return code;
}

// กุญแจหัวกิลด์ — ยาวกว่า เดายาก
export function makeLeaderKey(): string {
  return (
    "lk_" +
    Array.from({ length: 24 }, () =>
      "abcdefghijklmnopqrstuvwxyz0123456789".charAt(
        Math.floor(Math.random() * 36),
      ),
    ).join("")
  );
}
