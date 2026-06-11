// Seed ข้อมูลตัวอย่างให้เดโมมีชีวิต
// รันด้วย: yarn seed
import { PrismaClient } from "@prisma/client";
import { randomBytes, scryptSync } from "node:crypto";

const prisma = new PrismaClient();

// hash password แบบเดียวกับ lib/auth.ts (salt:hash)
function hashPassword(pw) {
  const salt = randomBytes(16).toString("hex");
  return `${salt}:${scryptSync(pw, salt, 64).toString("hex")}`;
}

async function main() {
  // ล้างของเดิม (เรียงตาม FK)
  await prisma.signup.deleteMany();
  await prisma.activity.deleteMany();
  await prisma.member.deleteMany();
  await prisma.guild.deleteMany();

  // ── กิลด์ 1: Mushroom Knights ─────────────────────────────
  const mush = await prisma.guild.create({
    data: {
      name: "Mushroom Knights",
      tag: "JUNE",
      world: "Scania",
      emblem: "🍄",
      accessCode: "MUSH01",
      leaderUsername: "mushroom",
      leaderPassword: hashPassword("mush1234"),
      leaderKey: "lk_seed_mushroom_knights_0001",
      members: {
        create: [
          { ign: "JuneTheStar", job: "Magician", level: 120, role: "leader" },
          { ign: "ArcherX", job: "Bowman", level: 95 },
          { ign: "NightBlade", job: "Thief", level: 110 },
          { ign: "IronFist", job: "Warrior", level: 88 },
          { ign: "GunnerZ", job: "Pirate", level: 76 },
          { ign: "MapleQ", job: "Magician", level: 60 },
          { ign: "RedSlash", job: "Warrior", level: 102 },
          { ign: "SilentBow", job: "Bowman", level: 70 },
        ],
      },
    },
    include: { members: true },
  });

  const byName = Object.fromEntries(mush.members.map((m) => [m.ign, m.id]));

  const zakum = await prisma.activity.create({
    data: {
      guildId: mush.id,
      title: "ลงบอส Zakum รอบ 20:00",
      boss: "Zakum",
      partyCount: 2,
      partySize: 6,
    },
  });

  // จัดสมาชิกเข้าปาร์ตี้
  const assign = [
    ["JuneTheStar", 1, 1],
    ["IronFist", 1, 2],
    ["NightBlade", 1, 3],
    ["ArcherX", 1, 4],
    ["RedSlash", 2, 1],
    ["GunnerZ", 2, 2],
    ["MapleQ", 2, 3],
  ];
  for (const [name, partyNo, slotNo] of assign) {
    await prisma.signup.create({
      data: { activityId: zakum.id, memberId: byName[name], partyNo, slotNo },
    });
  }

  await prisma.activity.create({
    data: {
      guildId: mush.id,
      title: "Horntail สุดสัปดาห์",
      boss: "Horntail",
      partyCount: 1,
      partySize: 6,
    },
  });

  // ── กิลด์ 2: Dragon Slayers ───────────────────────────────
  const dragon = await prisma.guild.create({
    data: {
      name: "Dragon Slayers",
      tag: "DRGN",
      world: "Bera",
      emblem: "🐉",
      accessCode: "DRGN99",
      leaderUsername: "dragon",
      leaderPassword: hashPassword("drgn1234"),
      leaderKey: "lk_seed_dragon_slayers_0002",
      members: {
        create: [
          { ign: "DragonLord", job: "Warrior", level: 150, role: "leader" },
          { ign: "FrostMage", job: "Magician", level: 130 },
          { ign: "ShadowStep", job: "Thief", level: 122 },
        ],
      },
    },
  });

  await prisma.activity.create({
    data: {
      guildId: dragon.id,
      title: "Magnus Hard ค่ำนี้",
      boss: "Magnus",
      partyCount: 1,
      partySize: 6,
    },
  });

  // ── กิลด์ 3: Pixel Pirates ────────────────────────────────
  await prisma.guild.create({
    data: {
      name: "Pixel Pirates",
      tag: "PIRT",
      world: "Windia",
      emblem: "💀",
      accessCode: "PIRT77",
      leaderUsername: "pirate",
      leaderPassword: hashPassword("pirt1234"),
      leaderKey: "lk_seed_pixel_pirates_0003",
      members: {
        create: [
          { ign: "CaptainHook", job: "Pirate", level: 99, role: "leader" },
          { ign: "SeaDog", job: "Pirate", level: 80 },
        ],
      },
    },
  });

  console.log("✓ seed เสร็จ");
  console.log("  Mushroom Knights  → รหัสเข้าห้อง: MUSH01");
  console.log("  Dragon Slayers    → รหัสเข้าห้อง: DRGN99");
  console.log("  Pixel Pirates     → รหัสเข้าห้อง: PIRT77");
}

main()
  .then(() => prisma.$disconnect())
  .catch(async (e) => {
    console.error(e);
    await prisma.$disconnect();
    process.exit(1);
  });
