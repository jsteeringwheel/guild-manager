/* eslint-disable @next/next/no-img-element */
import { formatDamage } from "@/lib/guildWar";
import { Aura, Crown, Medal } from "./ChampionDecor";

export type PodiumPlace = {
  key: string;
  ign: string;
  damage: number;
  url: string | undefined; // รูปตัวละคร · ไม่มี = ตัวอักษรแรกของชื่อ
};

// แท่น Top 3 (places เรียงอันดับ 1 → 3) — ใช้ร่วมหน้าเมนูห้อง (หญ้า) และตารางแดนเหนือ (หิมะ)
export function Podium({
  places,
  theme,
  title,
}: {
  places: PodiumPlace[];
  theme: "grass" | "snow";
  title?: string; // ตำแหน่งของอันดับ 1
}) {
  return (
    <ol className={`podium podium--${theme}`}>
      {places.map((p, i) => (
        <li key={p.key} className={`podium__place--${i + 1}`}>
          <div className="podium__portrait">
            {i === 0 && <Aura />}
            {p.url ? (
              <img
                className="podium__face"
                src={p.url}
                alt={`ตัวละคร ${p.ign}`}
              />
            ) : (
              <div className="podium__face font-display" aria-hidden>
                {[...p.ign][0]}
              </div>
            )}
            <Medal rank={i + 1} className="podium__medal" />
            <Crown rank={i + 1} className="podium__crown" />
          </div>
          <div className="podium__step">
            <div className="podium__plate">
              {i === 0 && title && (
                <div className="podium__title font-display">{title}</div>
              )}
              <div className="podium__name font-display">{p.ign}</div>
              <div className="podium__damage">{formatDamage(p.damage)}</div>
            </div>
          </div>
        </li>
      ))}
    </ol>
  );
}
