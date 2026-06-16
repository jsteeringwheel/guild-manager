import { prisma } from "@/lib/prisma";
import { TopBar } from "@/components/TopBar";
import { GuildGrid } from "@/components/GuildGrid";
import type { GuildCard } from "@/lib/serialize";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const guilds = await prisma.guild.findMany({
    // ลำดับที่ admin จัดไว้มาก่อน (sortOrder) แล้วค่อยใหม่สุดขึ้นก่อน
    orderBy: [{ sortOrder: "asc" }, { createdAt: "desc" }],
    include: { _count: { select: { members: true, activities: true } } },
  });

  const cards: GuildCard[] = guilds.map((g) => ({
    id: g.id,
    name: g.name,
    tag: g.tag,
    world: g.world,
    emblem: g.emblem,
    memberCount: g._count.members,
    activityCount: g._count.activities,
  }));

  return (
    <>
      <TopBar />
      <main className="mx-auto max-w-6xl px-4 py-6">
        <GuildGrid guilds={cards} />
        <footer
          className="text-onbg mt-10 text-center"
          style={{ fontSize: 15 }}
        >
          GUILD MANAGER · Maplestory M · จัดการตารางบอสตามใจ
        </footer>
      </main>
    </>
  );
}
