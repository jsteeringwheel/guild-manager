"use client";

import { useGuild } from "@/components/GuildShell";
import { GuildSubHeader } from "@/components/GuildSubHeader";
import { GuildWarBoard } from "@/components/GuildWarBoard";

export default function WarsPage() {
  const { guild, canManage, refresh } = useGuild();
  return (
    <>
      <GuildSubHeader icon="⚔️" title="กิลด์วอ" />
      <GuildWarBoard guild={guild} canManage={canManage} onChanged={refresh} />
    </>
  );
}
