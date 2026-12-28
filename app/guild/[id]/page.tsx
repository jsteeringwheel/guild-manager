"use client";

import Link from "next/link";
import { useGuild } from "@/components/GuildShell";
import { PollBoard } from "@/components/PollBoard";
import { SeasonPodium } from "@/components/SeasonPodium";
import { currentWeekKey } from "@/lib/week";

// หน้าเมนูห้อง — การ์ดใหญ่พาไปแต่ละส่วน + แท่น Top 3 กิลด์วอร์ + โพลที่เปิดอยู่ (ถ้ามี)
export default function GuildMenuPage() {
  const { guild, canManage, canContribute, refresh } = useGuild();

  // จำนวนคิวลงบอสของสัปดาห์ปัจจุบัน (= ทุกปาร์ตี้ในตารางของสัปดาห์นี้)
  const thisWeek = currentWeekKey();
  const queueCount = guild.activities
    .filter((a) => a.weekStart === thisWeek)
    .reduce((n, a) => n + a.partyCount, 0);

  const cards: {
    href: string;
    title: string;
    desc: string;
    count: number;
    unit: string;
    accent: string;
    bg?: string;
  }[] = [
    {
      href: `/guild/${guild.id}/queue`,
      title: "ลำดับคิวปาร์ตี้บอส",
      desc: "รวมปาร์ตี้ทุกบอสมาต่อคิวตามวัน/เวลา",
      count: queueCount,
      unit: "คิว",
      accent: "var(--purple)",
      bg: "/queue-bg.jpg",
    },
    {
      href: `/guild/${guild.id}/activities`,
      title: "ตารางบอส",
      desc: "จัดปาร์ตี้ลงบอส หลายรอบหลายเวลา",
      count: guild.activities.length,
      unit: "ตาราง",
      accent: "var(--orange)",
      bg: "/boss-bg.jpg",
    },
    {
      href: `/guild/${guild.id}/wars`,
      title: "กิลด์วอร์",
      desc: "สถิติคนมาวอร์ ดาเมจ และผลแพ้ชนะ",
      count: guild.warCount,
      unit: "วอร์",
      accent: "var(--red)",
      bg: "/war-bg.jpg",
    },
    {
      href: `/guild/${guild.id}/polls`,
      title: "โพลนัดหมาย",
      desc: "ตั้งโพลถามสมาชิกว่าใครสะดวกรอบไหน",
      count: guild.polls.length,
      unit: "โพล",
      accent: "var(--blue)",
      bg: "/poll-bg.jpg",
    },
    {
      href: `/guild/${guild.id}/members`,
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
      {/* เมนูการ์ด — บนสุด */}
      <div
        className="grid gap-4"
        style={{
          gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 200px), 1fr))",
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
              <h2 className={c.bg ? "menu-card__title" : "text-orange"}>
                {c.title}
              </h2>
              <span
                className="badge"
                style={{ background: c.accent, color: "#fff" }}
              >
                {c.count} {c.unit}
              </span>
              <p
                className={c.bg ? "menu-card__desc" : "text-ink-soft"}
                style={{ fontSize: 15 }}
              >
                {c.desc}
              </p>
            </div>
          </Link>
        ))}
      </div>

      <SeasonPodium guild={guild} />

      {/* โพลที่ยังเปิดอยู่ — เห็นแล้วโหวตได้เลยจากหน้าเมนู */}
      <PollBoard
        guild={guild}
        canManage={canManage}
        canContribute={canContribute}
        onChanged={refresh}
        activeOnly
      />
    </div>
  );
}
