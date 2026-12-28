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

// 💩 ประจำอันดับ 12-20 คนละสี (อันดับ 11 มี 😭 ในป้ายแล้ว)
const POOP_COLORS = [
  "#9a5b32", // น้ำตาล
  "#ff7eb6", // ชมพู
  "#5aa9ff", // ฟ้า
  "#ffcf33", // เหลือง
  "#5cc24a", // เขียว
  "#a56bea", // ม่วง
  "#ff8a2b", // ส้ม
  "#e8483f", // แดง
  "#a9b0ba", // เทา
];

// วาดเองแทนอีโมจิ เพราะอีโมจิเปลี่ยนสีไม่ได้และหน้าตาต่างกันทุกเครื่อง
function Poop({ color }: { color: string }) {
  return (
    <svg viewBox="0 0 40 38" width="26" className="shrink-0" aria-hidden>
      <path
        d="M19 2c6 2 9 6 7 10 5 1 7 6 4 10 6 1 9 13-1 14H11C1 35 4 23 10 22 7 17 9 13 14 12c4-1 6-5 5-10z"
        fill={color}
        stroke="#3a2412"
        strokeWidth="2.2"
        strokeLinejoin="round"
      />
      <path
        d="M14 12.5c3 1.5 7 1.5 11 0M10.5 22.5c5 2 13 2 18.5 0"
        fill="none"
        stroke="#3a2412"
        strokeOpacity=".35"
        strokeWidth="2"
        strokeLinecap="round"
      />
      <g fill="#fff" stroke="#3a2412" strokeWidth="1.2">
        <circle cx="15" cy="20" r="3.6" />
        <circle cx="25" cy="20" r="3.6" />
      </g>
      <g fill="#3a2412">
        <circle cx="15.5" cy="20.5" r="1.6" />
        <circle cx="24.5" cy="20.5" r="1.6" />
      </g>
      <path
        d="M14 27.5h12c-1 5-11 5-12 0z"
        fill="#fff"
        stroke="#3a2412"
        strokeWidth="1.4"
        strokeLinejoin="round"
      />
    </svg>
  );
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
                          <Poop color={POOP_COLORS[i - 1]} />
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
