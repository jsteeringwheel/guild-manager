"use client";

import { useGuild } from "@/components/GuildShell";
import { GuildSubHeader } from "@/components/GuildSubHeader";
import { ActivityBoard } from "@/components/ActivityBoard";

export default function ActivitiesPage() {
  const { guild, canManage, canContribute, refresh } = useGuild();
  return (
    <>
      <GuildSubHeader icon="⚔️" title="ตารางบอส" />
      <ActivityBoard
        guild={guild}
        canManage={canManage}
        canContribute={canContribute}
        onChanged={refresh}
      />
    </>
  );
}
