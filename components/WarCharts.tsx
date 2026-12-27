"use client";

import {
  countStatus,
  formatDamage,
  formatShortDate,
  formatWarDate,
  totalDamage,
  WAR_STATUS,
  type PublicWar,
  type WarStatus,
} from "@/lib/guildWar";
import { ColumnChart, type ChartSeries } from "./ColumnChart";

const MAX_WARS = 12; // กราฟรายนัดโชว์กี่นัดล่าสุด (มากกว่านี้แท่งเล็กเกินอ่าน)

const US: ChartSeries = { name: "เรา", color: "var(--chart-blue)" };
const THEM: ChartSeries = { name: "คู่แข่ง", color: "var(--chart-red)" };
const STATUS_COLOR: Record<WarStatus, string> = {
  joined: "var(--chart-blue)",
  full: "var(--chart-orange)",
  absent: "var(--chart-muted)",
};
const ATTENDANCE: ChartSeries[] = WAR_STATUS.map((s) => ({
  name: s.label,
  color: STATUS_COLOR[s.value],
}));
const DAMAGE: ChartSeries[] = [{ name: "ดาเมจ", color: "var(--chart-blue)" }];
const OUTCOME: ChartSeries[] = [
  { name: "ชนะ", color: "var(--chart-blue)" },
  { name: "เสมอ", color: "var(--chart-muted)" },
  { name: "แพ้", color: "var(--chart-red)" },
];

const Grid = ({ children }: { children: React.ReactNode }) => (
  <div
    className="grid gap-3"
    style={{
      gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 300px), 1fr))",
    }}
  >
    {children}
  </div>
);

const avg = (list: number[]) =>
  list.length ? list.reduce((a, b) => a + b, 0) / list.length : null;
// นัดที่ไม่ได้กรอกดาเมจเลย = ไม่มีข้อมูล (ไม่ใช่ 0)
const damageOf = (w: PublicWar) => totalDamage(w) || null;

// กราฟเทียบรายนัด (เก่า → ใหม่) คลิกแท่งเพื่อเปิดรายละเอียดนัดนั้น
export function WarTrendCharts({
  wars,
  onOpen,
}: {
  wars: PublicWar[]; // ใหม่ → เก่า
  onOpen: (id: string) => void;
}) {
  const list = wars.slice(0, MAX_WARS).reverse();
  const point = (w: PublicWar, values: (number | null)[]) => ({
    key: w.id,
    label: formatShortDate(w.warDate),
    title: `${formatWarDate(w.warDate)} VS ${w.opponent}`,
    values,
  });
  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-onbg">
        📊 กราฟรายนัด{wars.length > MAX_WARS && ` (${MAX_WARS} นัดล่าสุด)`}
      </h2>
      <Grid>
        <ColumnChart
          title="แต้มเรา เทียบ คู่แข่ง"
          series={[US, THEM]}
          points={list.map((w) => point(w, [w.ourScore, w.enemyScore]))}
          onSelect={onOpen}
        />
        <ColumnChart
          title="คนมาวอ (คน)"
          stacked
          series={ATTENDANCE}
          points={list.map((w) =>
            point(
              w,
              WAR_STATUS.map((s) => countStatus(w, s.value)),
            ),
          )}
          onSelect={onOpen}
        />
        <ColumnChart
          title="ดาเมจรวมทั้งกิลด์ (B)"
          series={DAMAGE}
          points={list.map((w) => point(w, [damageOf(w)]))}
          format={formatDamage}
          onSelect={onOpen}
        />
      </Grid>
    </section>
  );
}

// กราฟเทียบฤดูกาล (คลิกแท่งเพื่อเจาะดูฤดูกาลนั้น)
export function SeasonCharts({
  wars,
  seasons,
  onSelect,
}: {
  wars: PublicWar[];
  seasons: number[]; // ใหม่ → เก่า
  onSelect: (season: number) => void;
}) {
  const groups = [...seasons]
    .reverse()
    .map((s) => ({ season: s, wars: wars.filter((w) => w.season === s) }));
  const point = (g: (typeof groups)[number], values: (number | null)[]) => ({
    key: String(g.season),
    label: `S${g.season}`,
    title: `ฤดูกาล ${g.season} (${g.wars.length} นัด)`,
    values,
  });
  const select = (key: string) => onSelect(Number(key));
  const noSeason = wars.filter((w) => w.season === null).length;
  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-onbg">
        🏆 กราฟเทียบฤดูกาล
        {noSeason > 0 && ` (ไม่รวม ${noSeason} นัดที่ไม่ได้ใส่ฤดูกาล)`}
      </h2>
      <Grid>
        <ColumnChart
          title="ผลแพ้ชนะ (นัด)"
          stacked
          series={OUTCOME}
          points={groups.map((g) =>
            point(
              g,
              (["win", "draw", "lose"] as const).map(
                (r) => g.wars.filter((w) => w.result === r).length,
              ),
            ),
          )}
          onSelect={select}
        />
        <ColumnChart
          title="คนมาวอเฉลี่ยต่อนัด (คน)"
          stacked
          series={ATTENDANCE}
          points={groups.map((g) =>
            point(
              g,
              WAR_STATUS.map((s) =>
                avg(g.wars.map((w) => countStatus(w, s.value))),
              ),
            ),
          )}
          onSelect={select}
        />
        <ColumnChart
          title="ดาเมจรวมเฉลี่ยต่อนัด (B)"
          series={DAMAGE}
          points={groups.map((g) =>
            point(g, [avg(g.wars.flatMap((w) => damageOf(w) ?? []))]),
          )}
          format={formatDamage}
          onSelect={select}
        />
      </Grid>
    </section>
  );
}

// แต้มรายด่านของนัดเดียว
export function StageChart({ war }: { war: PublicWar }) {
  return (
    <ColumnChart
      title="แต้มรายด่าน"
      series={[US, { ...THEM, name: war.opponent }]}
      points={war.stages.map((s, i) => ({
        key: String(i),
        label: `ด่าน ${i + 1}`,
        title: `ด่าน ${i + 1}`,
        values: [s.our, s.enemy],
      }))}
    />
  );
}
