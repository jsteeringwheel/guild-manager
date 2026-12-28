import {
  formatDamage,
  REGION_SIZE,
  splitRegions,
  TOP_N,
  type PublicWar,
  type PublicWarEntry,
} from "@/lib/guildWar";
import { Podium } from "./Podium";

const REGIONS = [
  {
    key: "north",
    title: "❄️ แดนเหนือ",
    leader: "ผู้นำแดนเหนือ",
    color: "var(--north)",
    paper: "var(--ice)", // ฟ้าอ่อน ให้เห็นหิมะขาวหลังรายชื่อ
    from: 1,
  },
  {
    key: "south",
    title: "🌋 แดนใต้",
    leader: "จ่าฝูงแดนใต้",
    color: "var(--south)",
    paper: "var(--paper-3)",
    from: REGION_SIZE + 1,
  },
] as const;

// อีโมจิแซวแดนใต้อันดับ 12-20 (อันดับ 11 มี 😭 ในป้ายแล้ว) — ต้องมี ≥ 9 ตัวและห้ามซ้ำ
const NOOB_EMOJI = [
  "🐌",
  "🥔",
  "🗑️",
  "🐔",
  "🤡",
  "💩",
  "🧻",
  "🐢",
  "🥬",
  "🦥",
  "👶",
];

// สุ่มลำดับจาก id ของวอร์: วอร์เดิมได้ชุดเดิมเสมอ วอร์ใหม่ได้ชุดใหม่ ไม่ซ้ำในตาราง
function shuffledNoobs(warId: string) {
  let seed = 0;
  for (const c of warId) seed = (seed * 31 + c.charCodeAt(0)) >>> 0;
  const list = [...NOOB_EMOJI];
  for (let i = list.length - 1; i > 0; i--) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const j = Math.floor((seed / 2 ** 32) * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
}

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
  const noobs = shuffledNoobs(war.id);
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
              className="relative isolate overflow-hidden rounded-xl"
              style={{
                border: `2px solid ${r.color}`,
                background: r.paper,
              }}
            >
              <div
                className="relative z-1 flex items-baseline justify-between px-3 py-2 font-display"
                style={{ background: r.color, color: "#fff" }}
              >
                <span>{r.title}</span>
                <span style={{ fontSize: 14 }}>
                  อันดับ {r.from}-{r.from + REGION_SIZE - 1}
                </span>
              </div>
              {r.key === "north" && <div className="snowfall" aria-hidden />}
              {podium.length > 0 && (
                <Podium
                  theme="snow"
                  title={r.leader}
                  places={podium.map((e) => ({
                    key: nameKey(e),
                    ign: e.ign,
                    damage: e.damage ?? 0,
                    url: face(e),
                  }))}
                />
              )}
              <ol className="flex flex-col gap-1 p-2">
                {list.slice(podium.length).map((e, i) => {
                  const rank = r.from + podium.length + i;
                  return (
                    <li
                      key={nameKey(e)}
                      className="relative z-1 flex items-center gap-2 rounded-lg px-2 py-1"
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
                        {r.key === "south" && i > 0 && (
                          <span aria-hidden>{noobs[i - 1]}</span>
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
      😭 {children}
    </span>
  );
}
