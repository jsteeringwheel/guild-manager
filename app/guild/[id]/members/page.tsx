"use client";

import { useGuild } from "@/components/GuildShell";
import { GuildSubHeader } from "@/components/GuildSubHeader";
import { RosterPanel } from "@/components/RosterPanel";

export default function MembersPage() {
  const { guild, canManage, refresh } = useGuild();
  return (
    <>
      <GuildSubHeader icon="👥" title="สมาชิก" />
      <RosterPanel guild={guild} canManage={canManage} onChanged={refresh} />
    </>
  );
}
