"use client";

import { useGuild } from "@/components/GuildShell";
import { GuildSubHeader } from "@/components/GuildSubHeader";
import { PollBoard } from "@/components/PollBoard";
import { PollTable } from "@/components/PollTable";

export default function PollsPage() {
  const { guild, canManage, canContribute, refresh } = useGuild();
  return (
    <>
      <GuildSubHeader icon="📊" title="โพลนัดหมาย" />
      <div className="flex flex-col gap-6">
        {/* โพลที่ยังเปิดอยู่ — เต็มรูปแบบ โหวตได้ + ตั้งโพลใหม่ */}
        <PollBoard
          guild={guild}
          canManage={canManage}
          canContribute={canContribute}
          onChanged={refresh}
          activeOnly
          canCreate
        />
        {/* ตารางทุกโพล — ดูย้อนหลัง (คลิกแถวเปิดรายละเอียด) */}
        <PollTable guild={guild} canManage={canManage} onChanged={refresh} />

        {/* ผู้ชม + ยังไม่มีโพล → แจ้งให้รู้ (หัวกิลด์เห็น empty state พร้อมปุ่มตั้งโพลใน PollBoard อยู่แล้ว) */}
        {guild.polls.length === 0 && !canManage && (
          <div className="panel p-8 text-center text-ink-soft">
            ยังไม่มีโพล
          </div>
        )}
      </div>
    </>
  );
}
