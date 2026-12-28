"use client";
/* eslint-disable @next/next/no-img-element */

import Link from "next/link";
import { useEffect, useState } from "react";
import { fetchWars } from "@/lib/api";
import {
  buildMemberStats,
  formatDamage,
  latestFaces,
  TOP_N,
  type PublicWar,
} from "@/lib/guildWar";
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
      <h2 className="text-onbg mb-3 text-center">
        🏆 Top {TOP_N} ดาเมจ{season !== null && ` ฤดูกาล ${season}`}
      </h2>
      <Link
        href={`/guild/${guild.id}/wars`}
        className="block no-underline"
        aria-label="ดูสถิติกิลด์วอร์"
      >
        <ol className="podium">
          {top.map((s, i) => {
            const url = faces.get(s.memberId);
            return (
              <li key={s.memberId} className={`podium__place--${i + 1}`}>
                {url ? (
                  <img
                    className="podium__face"
                    src={url}
                    alt={`ตัวละคร ${s.ign}`}
                  />
                ) : (
                  <div className="podium__face font-display" aria-hidden>
                    {[...s.ign][0]}
                  </div>
                )}
                <div className="podium__step">
                  <span className="podium__rank font-display">{i + 1}</span>
                  <div className="podium__name font-display">{s.ign}</div>
                  {formatDamage(s.totalDamage!)}
                </div>
              </li>
            );
          })}
        </ol>
      </Link>
    </section>
  );
}
