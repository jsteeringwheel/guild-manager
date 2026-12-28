"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { fetchWars } from "@/lib/api";
import {
  buildMemberStats,
  latestFaces,
  TOP_N,
  type PublicWar,
} from "@/lib/guildWar";
import { MapleLeaf } from "./ChampionDecor";
import { Podium } from "./Podium";
import type { GuildDetail } from "@/lib/serialize";

// แท่น Top 3 ดาเมจรวมของฤดูกาลล่าสุด (หน้าเมนูห้อง) · ยังไม่มีข้อมูล = ไม่แสดง
export function SeasonPodium({ guild }: { guild: GuildDetail }) {
  const [wars, setWars] = useState<PublicWar[]>([]);

  // guild เป็น object ใหม่ทุกครั้งที่กด 🔄 → โหลดอันดับใหม่ด้วย
  useEffect(() => {
    if (guild.warCount === 0) return;
    let stale = false;
    fetchWars(guild.id)
      .then((d) => !stale && setWars(d.wars))
      .catch(() => {}); // ส่วนเสริมของหน้าเมนู โหลดไม่ได้ก็แค่ไม่โชว์
    return () => {
      stale = true;
    };
  }, [guild]);

  const seasons = wars.flatMap((w) => w.season ?? []);
  const season = seasons.length ? Math.max(...seasons) : null;
  const top = buildMemberStats(
    guild.members,
    wars.filter((w) => w.season === season),
  )
    .filter((s) => s.totalDamage)
    .sort((a, b) => b.totalDamage! - a.totalDamage!)
    .slice(0, TOP_N);
  if (guild.warCount === 0 || top.length === 0) return null;
  const faces = latestFaces(wars);

  return (
    <section>
      <h2 className="maple-sign">
        <MapleLeaf />
        <span>
          Top {TOP_N} ดาเมจ{season !== null && ` ฤดูกาล ${season}`}
        </span>
        <MapleLeaf />
      </h2>
      <Link
        href={`/guild/${guild.id}/wars`}
        className="block no-underline"
        aria-label="ดูสถิติกิลด์วอร์"
      >
        <Podium
          theme="grass"
          places={top.map((s) => ({
            key: s.memberId,
            ign: s.ign,
            damage: s.totalDamage!,
            url: faces.get(s.memberId),
          }))}
        />
      </Link>
    </section>
  );
}
