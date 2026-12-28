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
import {
  Bush,
  Crown,
  FallingLeaves,
  MapleLeaf,
  MapleWreath,
  Medal,
  Sparkles,
} from "./ChampionDecor";
import { Mushroom } from "./Mushroom";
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
    <section className="podium-stage">
      <FallingLeaves />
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
        <div className="podium-wrap">
          <ol className="podium">
            {top.map((s, i) => {
              const url = faces.get(s.memberId);
              const champion = i === 0;
              return (
                <li key={s.memberId} className={`podium__place--${i + 1}`}>
                  <div className="podium__portrait">
                    {champion && <div className="champ-rays" aria-hidden />}
                    {champion && <MapleWreath />}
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
                    <Medal rank={i + 1} className="podium__medal" />
                    {champion && <Crown className="podium__crown" />}
                    {champion && (
                      <Sparkles
                        at={[
                          [-14, 14],
                          [104, 4],
                          [112, 58],
                          [-20, 64],
                        ]}
                      />
                    )}
                  </div>
                  <div className="podium__step">
                    {champion && (
                      <div className="champ-ribbon font-display">แชมป์ฤดูกาล</div>
                    )}
                    <div className="podium__plate">
                      <div className="podium__name font-display">{s.ign}</div>
                      <div className="podium__damage">
                        {formatDamage(s.totalDamage!)}
                      </div>
                    </div>
                    {!champion && (
                      <span className="podium__mushroom" aria-hidden>
                        <Mushroom size={44} />
                      </span>
                    )}
                  </div>
                </li>
              );
            })}
          </ol>
          <Bush className="podium__bush podium__bush--left" />
          <Bush className="podium__bush podium__bush--right" />
        </div>
      </Link>
    </section>
  );
}
