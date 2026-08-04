import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { prisma } from "@/lib/prisma";
import { TopBar } from "@/components/TopBar";
import { GuildShell } from "@/components/GuildShell";

export const dynamic = "force-dynamic";

// layout ห้อง — ครอบทั้งหน้าเมนูและหน้าย่อย (โพล/ตารางบอส/สมาชิก)
// gate รหัส + โหลด guild + sticky header อยู่ใน GuildShell (คงอยู่ข้าม navigation ภายใน)
export default async function GuildLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  // ส่งเฉพาะ header สาธารณะ — roster โหลดฝั่ง client หลังผ่านด่านรหัส
  const guild = await prisma.guild.findUnique({
    where: { id },
    select: {
      id: true,
      name: true,
      tag: true,
      world: true,
      emblem: true,
      _count: { select: { members: true, activities: true } },
    },
  });

  if (!guild) notFound();

  return (
    <>
      <TopBar />
      <main className="mx-auto max-w-6xl px-4 py-6">
        <GuildShell
          header={{
            id: guild.id,
            name: guild.name,
            tag: guild.tag,
            world: guild.world,
            emblem: guild.emblem,
            memberCount: guild._count.members,
            activityCount: guild._count.activities,
          }}
        >
          {children}
        </GuildShell>
      </main>
    </>
  );
}
