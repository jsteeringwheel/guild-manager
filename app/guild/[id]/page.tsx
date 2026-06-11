import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { TopBar } from "@/components/TopBar";
import { GuildRoom } from "@/components/GuildRoom";

export const dynamic = "force-dynamic";

export default async function GuildPage({
  params,
}: {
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
        <GuildRoom
          header={{
            id: guild.id,
            name: guild.name,
            tag: guild.tag,
            world: guild.world,
            emblem: guild.emblem,
            memberCount: guild._count.members,
            activityCount: guild._count.activities,
          }}
        />
      </main>
    </>
  );
}
