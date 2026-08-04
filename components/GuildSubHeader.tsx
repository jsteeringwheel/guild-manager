"use client";

import Link from "next/link";
import { useGuild } from "./GuildShell";

// แถบหัวของหน้าย่อย — ปุ่มกลับเมนู + ไอคอน + ชื่อส่วน
export function GuildSubHeader({
  icon,
  title,
}: {
  icon: string;
  title: string;
}) {
  const { guild } = useGuild();
  return (
    <div className="mb-4 flex items-center gap-3">
      <Link
        href={`/guild/${guild.id}`}
        className="btn-pixel btn-ghost no-underline"
        title="กลับเมนูห้อง"
      >
        ← เมนู
      </Link>
      <h2 className="min-w-0 flex-1 truncate text-orange">
        <span aria-hidden>{icon} </span>
        {title}
      </h2>
    </div>
  );
}
