"use client";

import { useState } from "react";

export type ChartSeries = { name: string; color: string };
export type ChartPoint = {
  key: string;
  label: string; // ป้ายใต้แกน
  title: string; // หัว tooltip / ชื่อแถวในตาราง
  values: (number | null)[]; // เรียงตาม series · null = ไม่มีข้อมูล
};

const PLOT_H = 150;

// เพดานแกน Y เป็นเลขกลม (1/2/4/5 × 10^n) ที่แบ่งครึ่งได้
function niceMax(v: number, integer: boolean): number {
  if (v <= 0) return integer ? 2 : 1;
  const p = 10 ** Math.floor(Math.log10(v));
  const m = [1, 2, 4, 5, 10].find((k) => k * p >= v)! * p;
  return integer ? Math.max(2, m) : m;
}

// กราฟแท่ง: stacked = ซ้อนในแท่งเดียว · ไม่ stacked = วางคู่กัน
// ชี้/แตะ/โฟกัสที่แท่งเห็นค่าครบทุกชุด และมีตารางตัวเลขให้กางดูใต้กราฟ
export function ColumnChart({
  title,
  series,
  points,
  stacked = false,
  format = (v) => v.toLocaleString("en-US", { maximumFractionDigits: 1 }),
  onSelect,
}: {
  title: string;
  series: ChartSeries[];
  points: ChartPoint[];
  stacked?: boolean;
  format?: (v: number) => string;
  onSelect?: (key: string) => void;
}) {
  const [active, setActive] = useState<string | null>(null);
  const sum = (p: ChartPoint) =>
    p.values.reduce<number>((n, v) => n + (v ?? 0), 0);
  const top = Math.max(
    0,
    ...points.map((p) =>
      stacked ? sum(p) : Math.max(0, ...p.values.map((v) => v ?? 0)),
    ),
  );
  const max = niceMax(top, top > 1);
  const text = (v: number | null) => (v === null ? "—" : format(v));
  const h = (v: number) => (v / max) * PLOT_H;

  return (
    <figure className="panel m-0 min-w-0 p-3">
      <figcaption className="font-display">{title}</figcaption>
      {/* ชุดเดียวไม่ต้องมีคำอธิบายสี แต่จองที่ไว้ให้กราฟข้าง ๆ เสมอกัน */}
      <div
        className="mt-1 flex flex-wrap gap-x-3 text-ink-soft"
        style={{ fontSize: 13, minHeight: 20 }}
      >
        {series.length > 1 &&
          series.map((s) => (
            <span key={s.name} className="inline-flex items-center gap-1">
              <span
                aria-hidden
                style={{
                  width: 10,
                  height: 10,
                  borderRadius: 3,
                  background: s.color,
                }}
              />
              {s.name}
            </span>
          ))}
      </div>

      <div className="mt-6 flex">
        {/* แกน Y */}
        <div
          aria-hidden
          className="relative shrink-0 text-ink-soft"
          style={{
            width: 52,
            height: PLOT_H,
            fontSize: 12,
            fontVariantNumeric: "tabular-nums",
          }}
        >
          {[1, 0.5, 0].map((f) => (
            <span
              key={f}
              style={{
                position: "absolute",
                right: 8,
                bottom: `${f * 100}%`,
                transform: "translateY(50%)",
              }}
            >
              {(max * f).toLocaleString("en-US")}
            </span>
          ))}
        </div>

        <div className="relative min-w-0 flex-1">
          {[1, 0.5, 0].map((f) => (
            <div
              key={f}
              aria-hidden
              style={{
                position: "absolute",
                left: 0,
                right: 0,
                top: PLOT_H * (1 - f),
                height: 1,
                background: "var(--wood-soft)",
                opacity: f === 0 ? 0.8 : 0.25,
              }}
            />
          ))}
          <div className="relative flex">
            {points.map((p, pi) => {
              const on = active === p.key;
              const shown = p.values
                .map((v, i) => ({ v, color: series[i].color, i }))
                .filter((b) => b.v !== null && b.v > 0);
              const label = `${p.title}: ${series
                .map((s, i) => `${s.name} ${text(p.values[i])}`)
                .join(", ")}`;
              return (
                <button
                  key={p.key}
                  type="button"
                  aria-label={label}
                  className="relative min-w-0 flex-1"
                  style={{ cursor: onSelect ? "pointer" : "default" }}
                  onPointerEnter={() => setActive(p.key)}
                  onPointerLeave={() => setActive(null)}
                  onFocus={() => setActive(p.key)}
                  onBlur={() => setActive(null)}
                  onClick={() =>
                    onSelect ? onSelect(p.key) : setActive(p.key)
                  }
                >
                  <div
                    className="flex justify-center"
                    style={{
                      height: PLOT_H,
                      gap: 2,
                      flexDirection: stacked ? "column-reverse" : "row",
                      alignItems: stacked ? "center" : "flex-end",
                      justifyContent: stacked ? "flex-start" : "center",
                      filter: on ? "brightness(1.15)" : undefined,
                    }}
                  >
                    {shown.map((b, bi) => {
                      const last = bi === shown.length - 1;
                      const round = !stacked || last;
                      return (
                        <div
                          key={b.i}
                          style={{
                            // stacked: หักช่องว่าง 2px ออกจากความสูง ไม่ให้แท่งรวมสูงเกินค่าจริง
                            height: Math.max(
                              1,
                              h(b.v!) - (stacked && !last ? 2 : 0),
                            ),
                            width:
                              stacked || series.length === 1 ? "60%" : "36%",
                            maxWidth: 24,
                            background: b.color,
                            borderRadius: round ? "4px 4px 0 0" : 0,
                          }}
                        />
                      );
                    })}
                  </div>
                  <div
                    className="truncate px-0.5 pt-1 text-center text-ink-soft"
                    style={{ fontSize: 12 }}
                  >
                    {p.label}
                  </div>
                  {on && (
                    <div
                      role="presentation"
                      className="panel-inset text-left"
                      style={{
                        position: "absolute",
                        zIndex: 5,
                        bottom: PLOT_H * 0.55,
                        // ครึ่งซ้ายกางไปขวา ครึ่งขวากางไปซ้าย กันล้นขอบ
                        ...(pi < points.length / 2
                          ? { left: "50%" }
                          : { right: "50%" }),
                        padding: "6px 10px",
                        fontSize: 13,
                        whiteSpace: "nowrap",
                        pointerEvents: "none",
                        boxShadow: "0 4px 14px rgba(0,0,0,0.3)",
                      }}
                    >
                      <div className="text-ink-soft">{p.title}</div>
                      {series.map((s, i) => (
                        <div key={s.name} className="flex items-center gap-2">
                          <span
                            aria-hidden
                            style={{
                              width: 12,
                              height: 3,
                              borderRadius: 2,
                              background: s.color,
                            }}
                          />
                          <b>{text(p.values[i])}</b>
                          {series.length > 1 && (
                            <span className="text-ink-soft">{s.name}</span>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      <details className="mt-2 text-ink-soft" style={{ fontSize: 13 }}>
        <summary style={{ cursor: "pointer" }}>ดูตัวเลข</summary>
        <div style={{ overflowX: "auto" }}>
          <table className="poll-table" style={{ fontSize: 13 }}>
            <thead>
              <tr>
                <th />
                {series.map((s) => (
                  <th key={s.name}>{s.name}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {points.map((p) => (
                <tr key={p.key}>
                  <td style={{ textAlign: "left" }}>{p.title}</td>
                  {p.values.map((v, i) => (
                    <td key={i}>{text(v)}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </figure>
  );
}
