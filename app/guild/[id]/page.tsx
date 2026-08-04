"use client";

import Link from "next/link";
import { useGuild } from "@/components/GuildShell";
import { PollBoard } from "@/components/PollBoard";

// หน้าเมนูห้อง — โพลที่เปิดอยู่ (ถ้ามี) + 3 การ์ดใหญ่ พาไปแต่ละส่วน
export default function GuildMenuPage() {
  const { guild, canManage, canContribute, refresh } = useGuild();

  const cards: {
    href: string;
    icon: string;
    title: string;
    desc: string;
    count: number;
    unit: string;
    accent: string;
    bg?: string;
  }[] = [
    {
      href: `/guild/${guild.id}/polls`,
      icon: "📊",
      title: "โพลนัดหมาย",
      desc: "ตั้งโพลถามสมาชิกว่าใครสะดวกรอบไหน",
      count: guild.polls.length,
      unit: "โพล",
      accent: "var(--blue)",
      bg: "/poll-bg.jpg",
    },
    {
      href: `/guild/${guild.id}/activities`,
      icon: "⚔️",
      title: "ตารางบอส",
      desc: "จัดปาร์ตี้ลงบอส หลายรอบหลายเวลา",
      count: guild.activities.length,
      unit: "ตาราง",
      accent: "var(--orange)",
      bg: "/boss-bg.jpg",
    },
    {
      href: `/guild/${guild.id}/members`,
      icon: "👥",
      title: "สมาชิก",
      desc: "รายชื่อสมาชิกในกิลด์ + บอสที่ลง",
      count: guild.members.length,
      unit: "คน",
      accent: "var(--green)",
      bg: "/members-bg.jpg",
    },
  ];

  return (
    <div className="flex flex-col gap-5">
      {/* โพลที่ยังเปิดอยู่ — เห็นแล้วโหวตได้เลยจากหน้าเมนู */}
      <PollBoard
        guild={guild}
        canManage={canManage}
        canContribute={canContribute}
        onChanged={refresh}
        activeOnly
      />

      <div
        className="grid gap-4"
        style={{
          gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 240px), 1fr))",
        }}
      >
        {cards.map((c) => (
          <Link
            key={c.href}
            href={c.href}
            className={`panel menu-card block p-6 text-center no-underline${
              c.bg ? " menu-card--bg" : ""
            }`}
            style={{
              borderTop: `4px solid ${c.accent}`,
              ...(c.bg ? { backgroundImage: `url(${c.bg})` } : {}),
            }}
          >
            {c.bg && <div className="menu-card__scrim" />}
            <div className="menu-card__body flex flex-col items-center gap-2">
              <span style={{ fontSize: 56, lineHeight: 1 }}>{c.icon}</span>
              <h2 className={c.bg ? "text-onbg" : "text-orange"}>{c.title}</h2>
              <span
                className="badge"
                style={{ background: c.accent, color: "#fff" }}
              >
                {c.count} {c.unit}
              </span>
              <p
                className={c.bg ? "text-onbg" : "text-ink-soft"}
                style={{ fontSize: 15 }}
              >
                {c.desc}
              </p>
            </div>
          </Link>
        ))}
      </div>
    </div>
  );
}
