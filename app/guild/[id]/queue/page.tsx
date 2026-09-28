"use client";

import { useGuild } from "@/components/GuildShell";
import { GuildSubHeader } from "@/components/GuildSubHeader";
import { PartyQueue } from "@/components/PartyQueue";

export default function QueuePage() {
  const { guild, canContribute, refresh } = useGuild();
  return (
    <>
      <GuildSubHeader icon="🧭" title="ลำดับคิวปาร์ตี้บอส" />
      <PartyQueue
        guild={guild}
        canContribute={canContribute}
        onChanged={refresh}
      />
    </>
  );
}
