"use client";

import { useGuild } from "@/components/GuildShell";
import { GuildSubHeader } from "@/components/GuildSubHeader";
import { PartyQueue } from "@/components/PartyQueue";

export default function QueuePage() {
  const { guild } = useGuild();
  return (
    <>
      <GuildSubHeader icon="🧭" title="ลำดับปาร์ตี้บอส" />
      <PartyQueue guild={guild} />
    </>
  );
}
