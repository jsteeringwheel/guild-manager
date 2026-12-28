/* eslint-disable @next/next/no-img-element */
import {
  formatDamage,
  REGION_SIZE,
  splitRegions,
  TOP_N,
  type PublicWar,
  type PublicWarEntry,
} from "@/lib/guildWar";
import { Crown, Sparkles } from "./ChampionDecor";

const MEDAL = ["var(--medal-1)", "var(--medal-2)", "var(--medal-3)"];

const REGIONS = [
  {
    key: "north",
    title: "❄️ แดนเหนือ",
    leader: "ผู้นำแดนเหนือ",
    color: "var(--north)",
    from: 1,
  },
  {
    key: "south",
    title: "🌋 แดนใต้",
    leader: "จ่าฝูงแดนใต้",
    color: "var(--south)",
    from: REGION_SIZE + 1,
  },
] as const;

const nameKey = (e: PublicWarEntry) => e.memberId ?? e.ign;
const dmg = (e: PublicWarEntry) => formatDamage(e.damage ?? 0);

// อันดับดาเมจของ 1 วอร์: เหนือ = 1-10 (3 อันดับแรกขึ้นรูปตัวละคร) · ใต้ = 11-20
export function RegionTable({
  war,
  faces,
}: {
  war: PublicWar;
  faces: Map<string, string>; // รูปล่าสุดของแต่ละคน ใช้เมื่อวอร์นี้ไม่มีรูป
}) {
  const split = splitRegions(war);
  const top = split.north[0]?.damage || 1;
  const own = new Map(war.faces.map((f) => [f.memberId, f.url]));
  const face = (e: PublicWarEntry) =>
    e.memberId ? (own.get(e.memberId) ?? faces.get(e.memberId)) : undefined;

  if (split.north.length === 0) {
    return (
      <p className="p-3 text-center text-ink-soft">ยังไม่ได้กรอกดาเมจของวอร์นี้</p>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="grid items-start gap-3 md:grid-cols-2">
        {REGIONS.map((r) => {
          const list = split[r.key];
          const podium = r.key === "north" ? list.slice(0, TOP_N) : [];
          return (
            <section
              key={r.key}
              aria-label={r.title}
              className="overflow-hidden rounded-xl"
              style={{
                border: `2px solid ${r.color}`,
                background: "var(--paper-3)",
              }}
            >
              <div
                className="flex items-baseline justify-between px-3 py-2 font-display"
                style={{ background: r.color, color: "#fff" }}
              >
                <span>{r.title}</span>
                <span style={{ fontSize: 14 }}>
                  อันดับ {r.from}-{r.from + REGION_SIZE - 1}
                </span>
              </div>
              {podium.length > 0 && (
                <ol className="grid grid-cols-2 gap-2 p-2">
                  {podium.map((e, i) =>
                    i === 0 ? (
                      <li key={nameKey(e)} className="champ-card col-span-2">
                        <div className="champ-rays" aria-hidden />
                        <div className="champ-card__face">
                          <Face url={face(e)} ign={e.ign} rank={1} />
                          <Crown className="champ-card__crown" />
                        </div>
                        <div className="champ-card__text">
                          <div className="champ-ribbon font-display">
                            {r.leader}
                          </div>
                          <div className="champ-card__name font-display">
                            {e.ign}
                          </div>
                          <div className="champ-card__damage font-display">
                            {dmg(e)}
                          </div>
                        </div>
                        <Sparkles
                          at={[
                            [47, 10],
                            [92, 16],
                            [88, 76],
                          ]}
                        />
                      </li>
                    ) : (
                      <li
                        key={nameKey(e)}
                        className="flex min-w-0 items-center overflow-hidden rounded-lg"
                        style={{
                          border: `2px solid ${MEDAL[i]}`,
                          background: `linear-gradient(100deg, color-mix(in srgb, ${MEDAL[i]} 45%, var(--paper-2)), var(--paper-2))`,
                        }}
                      >
                        <div className="w-[36%] shrink-0 sm:w-[42%]">
                          <Face url={face(e)} ign={e.ign} rank={i + 1} />
                        </div>
                        <div className="min-w-0 flex-1 px-1 py-1 sm:px-2">
                          <div
                            className="font-display"
                            style={{
                              fontSize: "clamp(12px, 3.2vw, 15px)",
                              lineHeight: 1.25,
                              overflowWrap: "anywhere",
                            }}
                          >
                            {e.ign}
                          </div>
                          <div style={{ fontSize: "clamp(12px, 3.2vw, 15px)" }}>
                            {dmg(e)}
                          </div>
                        </div>
                      </li>
                    ),
                  )}
                </ol>
              )}
              <ol className="flex flex-col gap-1 p-2">
                {list.slice(podium.length).map((e, i) => {
                  const rank = r.from + podium.length + i;
                  return (
                    <li
                      key={nameKey(e)}
                      className="flex items-center gap-2 rounded-lg px-2 py-1"
                      style={{
                        // แถบยาวตามสัดส่วนดาเมจเทียบกับอันดับ 1
                        background: `linear-gradient(90deg, color-mix(in srgb, ${r.color} 24%, transparent) ${
                          ((e.damage ?? 0) / top) * 100
                        }%, transparent 0)`,
                      }}
                    >
                      <span className="w-6 shrink-0 text-right text-ink-soft">
                        {rank}
                      </span>
                      <span className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2">
                        <span className="min-w-0 truncate">{e.ign}</span>
                        {rank === r.from && (
                          <Leader color={r.color}>{r.leader}</Leader>
                        )}
                      </span>
                      <span style={{ fontVariantNumeric: "tabular-nums" }}>
                        {dmg(e)}
                      </span>
                    </li>
                  );
                })}
                {list.length === 0 && (
                  <li className="p-2 text-center text-ink-soft">
                    วอร์นี้มีดาเมจไม่ถึงอันดับ {r.from}
                  </li>
                )}
              </ol>
            </section>
          );
        })}
      </div>
      {split.rest.length > 0 && (
        <p className="text-ink-soft" style={{ fontSize: 14 }}>
          มาวอร์แต่ไม่อยู่ในตาราง (ไม่ได้กรอกดาเมจ หรือเกินอันดับ {REGION_SIZE * 2}):{" "}
          {split.rest.map((e) => e.ign).join(", ")}
        </p>
      )}
    </div>
  );
}

function Leader({
  color,
  children,
}: {
  color: string;
  children: React.ReactNode;
}) {
  return (
    <span
      className="inline-block rounded-full px-2 font-display"
      style={{ background: color, color: "#fff", fontSize: 13 }}
    >
      👑 {children}
    </span>
  );
}

// รูปตัวละคร + เหรียญอันดับ · ไม่มีรูป = ตัวอักษรแรกของชื่อ
export function Face({
  url,
  ign,
  rank,
}: {
  url: string | undefined;
  ign: string;
  rank: number;
}) {
  return (
    <div
      className="relative flex aspect-square w-full items-center justify-center"
      style={{ background: "#151c26" }}
    >
      {url ? (
        <img
          src={url}
          alt={`ตัวละคร ${ign}`}
          className="h-full w-full object-cover"
        />
      ) : (
        <span
          aria-hidden
          className="font-display"
          style={{ fontSize: "2.4rem", color: MEDAL[rank - 1] }}
        >
          {[...ign][0]}
        </span>
      )}
      <span
        aria-label={`อันดับ ${rank}`}
        className="absolute left-1 top-1 flex h-5 w-5 items-center justify-center rounded-full font-display text-[12px] sm:h-7 sm:w-7 sm:text-[15px]"
        style={{
          background: MEDAL[rank - 1],
          color: "#3a2a12",
          boxShadow: "0 0 0 2px #fff, 0 2px 4px rgba(0,0,0,.5)",
        }}
      >
        {rank}
      </span>
    </div>
  );
}
