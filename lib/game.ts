// ข้อมูลเฉพาะเกม Maplestory M — แยกไว้ที่เดียวเพื่อให้เพิ่ม/แก้ง่าย
// (NO MAGIC: ไม่ฮาร์ดโค้ดกระจายตามไฟล์)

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

// เรียงบอสตามลำดับมาตรฐาน (ลำดับใน BOSSES) — ตัวที่ไม่อยู่ในลิสต์ดันไปท้าย
// แหล่งเดียวสำหรับการเรียงบอสทุกจุด (serialize + แสดงผล)
export function sortBosses(bosses: string[]): string[] {
  const order = (b: string) => {
    const i = (BOSSES as readonly string[]).indexOf(b);
    return i === -1 ? BOSSES.length : i;
  };
  return [...bosses].sort((a, b) => order(a) - order(b));
}

// ไอคอนรูปบอส (โชว์หน้าชื่อใน tag) — ใส่เพิ่มได้ที่นี่
export const BOSS_ICON: Record<string, string> = {
  Damien: "/boss/damien.png",
  Lucid: "/boss/lucid.png",
  Gloom: "/boss/gloom.png",
  Archon: "/boss/archon.png",
  Will: "/boss/will.png",
  "Verus Hilla": "/boss/verus-hilla.png",
  Azazelle: "/boss/azazelle.png",
};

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
