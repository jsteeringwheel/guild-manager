"use client";
/* eslint-disable @next/next/no-img-element */

import { useMemo, useState } from "react";
import { BOSS_ICON } from "@/lib/game";
import { DAY_FULL, buildPartyQueue, type QueueItem } from "@/lib/party";
import type { GuildDetail } from "@/lib/serialize";
import { Mushroom } from "./Mushroom";
import { WeekPicker, useWeekKeys } from "./WeekPicker";

// ── หน้าลำดับปาร์ตี้บอส ──────────────────────────────────────────
// เอาปาร์ตี้ทุกตารางในสัปดาห์มาต่อคิวเดียว เรียงตามวันแล้วเวลา
// (ตรรกะรวมคิว/เรียง/จัดกลุ่ม อยู่ที่ lib/party.ts) · อ่านอย่างเดียว ไม่มีการแก้ไข
export function PartyQueue({ guild }: { guild: GuildDetail }) {
  const { thisKey, weekKeys } = useWeekKeys();
  const [selectedWeek, setSelectedWeek] = useState(thisKey);
  const activeWeek = weekKeys.includes(selectedWeek) ? selectedWeek : thisKey;

  const groups = useMemo(
    () => buildPartyQueue(guild.activities, activeWeek),
    [guild.activities, activeWeek],
  );
  const totalQueues = groups.reduce((n, g) => n + g.items.length, 0);

  // ── ค้นหาชื่อ → ไฮไลต์อย่างเดียว ไม่กรอง (ทุกคิวยังแสดงครบ) ──
  const [highlightName, setHighlightName] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  const memberNames = useMemo(
    () =>
      [
        ...new Set(
          groups.flatMap((g) => g.items.flatMap((i) => i.members.map((m) => m.ign))),
        ),
      ].sort(),
    [groups],
  );
  const q = highlightName.trim().toLowerCase();
  const filteredNames = (
    q ? memberNames.filter((n) => n.toLowerCase().includes(q)) : memberNames
  ).slice(0, 50);
  // จำนวนคิวที่มีชื่อนี้ (บอกให้รู้ว่าเจอกี่ตี้ โดยไม่ต้องซ่อนตี้อื่น)
  const hitCount = highlightName
    ? groups.reduce(
        (n, g) =>
          n + g.items.filter((i) => i.members.some((m) => m.ign === highlightName)).length,
        0,
      )
    : 0;

  return (
    <section className="flex flex-col gap-4">
      <WeekPicker active={activeWeek} onSelect={setSelectedWeek} />

      {/* ค้นหาชื่อ → ไฮไลต์ในคิว (ไม่กรอง — ยังเห็นทุกปาร์ตี้เหมือนเดิม) */}
      {memberNames.length > 0 && (
        <div className="panel flex flex-wrap items-center gap-2 p-3">
          <span style={{ fontSize: 18 }}>🔍</span>
          <div className="relative" style={{ flex: 1, minWidth: 150 }}>
            <input
              className="input-pixel"
              style={{ width: "100%" }}
              placeholder="กรอกชื่อ ไฮไลต์ในคิว"
              value={highlightName}
              onChange={(e) => {
                setHighlightName(e.target.value);
                setSearchOpen(true);
              }}
              onFocus={() => setSearchOpen(true)}
              onBlur={() => setTimeout(() => setSearchOpen(false), 150)}
            />
            {searchOpen && filteredNames.length > 0 && (
              <ul
                className="panel"
                style={{
                  position: "absolute",
                  top: "calc(100% + 4px)",
                  left: 0,
                  right: 0,
                  zIndex: 20,
                  maxHeight: 260,
                  overflowY: "auto",
                  padding: 6,
                }}
              >
                {filteredNames.map((n) => (
                  <li
                    key={n}
                    className="slot slot--clickable"
                    onMouseDown={(e) => {
                      e.preventDefault(); // กัน blur ปิดก่อนคลิกติด
                      setHighlightName(n);
                      setSearchOpen(false);
                    }}
                  >
                    <Mushroom size={18} />
                    <span style={{ fontSize: 17 }}>{n}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
          {highlightName && (
            <>
              <span className="badge" style={{ background: "var(--gold)" }}>
                ⭐ {hitCount} ตี้
              </span>
              <button
                className="btn-pixel btn-ghost"
                onClick={() => {
                  setHighlightName("");
                  setSearchOpen(false);
                }}
              >
                ✕ ล้าง
              </button>
            </>
          )}
        </div>
      )}

      {totalQueues === 0 ? (
        <div className="panel p-6 text-center text-ink-soft">
          ยังไม่มีปาร์ตี้ในสัปดาห์นี้ — จัดได้ที่เมนู &quot;ตารางบอส&quot;
        </div>
      ) : (
        groups.map((g) => (
          <div key={g.day ?? "no-time"} className="flex flex-col gap-2">
            <h3 className="text-onbg">
              {g.day === null
                ? "⏳ ยังไม่กำหนดเวลา"
                : `📅 ${DAY_FULL[g.day] ?? "?"}`}
            </h3>
            <div className="panel flex flex-col p-0">
              {g.items.map((it, i) => (
                <QueueRow
                  key={it.key}
                  item={it}
                  first={i === 0}
                  highlightName={highlightName}
                />
              ))}
            </div>
          </div>
        ))
      )}
    </section>
  );
}

// แถวหนึ่งคิว: เวลา + บอส + เลขปาร์ตี้ แล้วกางรายชื่อไว้ข้างใต้
function QueueRow({
  item,
  first,
  highlightName,
}: {
  item: QueueItem;
  first: boolean;
  highlightName: string;
}) {
  const label = item.bosses.length ? item.bosses.join(" + ") : item.title;
  // คิวนี้มีชื่อที่ค้นหาอยู่ไหม — ทำแถบทองซ้ายให้กวาดตาเจอง่าย (ไม่ซ่อนคิวอื่น)
  const hit =
    !!highlightName && item.members.some((m) => m.ign === highlightName);
  return (
    <div
      className="p-3"
      style={{
        borderTop: first ? undefined : "2px solid var(--wood-soft)",
        ...(hit
          ? {
              borderLeft: "5px solid var(--gold)",
              background: "rgba(245, 190, 60, 0.12)",
            }
          : {}),
        // เคลียร์แล้ว = โทนเทา · แต่ถ้าเป็นคิวที่มีชื่อที่ค้นหา ให้เทาน้อยลง
        // (หาตัวเองเจอง่ายแม้ตี้นั้นจบไปแล้ว — แนวเดียวกับช่อง "ไม่มา" ในหน้าตารางบอส)
        ...(item.cleared
          ? hit
            ? { filter: "grayscale(0.45)", opacity: 0.92 }
            : { filter: "grayscale(0.92)", opacity: 0.7 }
          : {}),
      }}
    >
      <div className="flex flex-wrap items-center gap-2">
        <span
          className="font-display shrink-0 text-ink"
          style={{ fontSize: 20, fontWeight: 700, minWidth: 62 }}
        >
          {item.time ? item.time.start : "—:—"}
        </span>

        {item.bosses.map((b) =>
          BOSS_ICON[b] ? (
            <img
              key={b}
              src={BOSS_ICON[b]}
              alt={b}
              title={b}
              className="shrink-0"
              style={{
                width: 26,
                height: 26,
                borderRadius: 5,
                objectFit: "cover",
                objectPosition: "top",
              }}
            />
          ) : null,
        )}

        <span className="min-w-0 flex-1 truncate text-ink" style={{ fontSize: 18 }}>
          {label}
        </span>

        <span
          className="badge shrink-0"
          style={{ background: "var(--orange)", color: "#fff" }}
        >
          ปาร์ตี้ {item.partyLabel}
        </span>

        {item.cleared && (
          <span
            className="badge shrink-0"
            style={{ background: "var(--green)", color: "#fff" }}
          >
            ✓ เคลียร์แล้ว
          </span>
        )}

        <span className="badge shrink-0" style={{ background: "var(--paper-3)" }}>
          {item.members.length} คน
        </span>
      </div>

      {item.members.length === 0 ? (
        <p className="mt-1 text-ink-soft" style={{ fontSize: 15 }}>
          ยังไม่มีใครในปาร์ตี้นี้
        </p>
      ) : (
        <div
          className="mt-1 flex flex-wrap items-center gap-x-1 gap-y-1"
          style={{ fontSize: 16 }}
        >
          {item.members.map((m, i) => {
            const hl = !!highlightName && m.ign === highlightName;
            return (
              <span key={`${m.slotNo}`} className="flex items-center gap-1">
                {i > 0 && <span className="text-ink-soft">·</span>}
                {m.slotNo === 1 && <span title="หัวหน้าปาร์ตี้">👑</span>}
                <span
                  className={m.absent ? "text-orange" : "text-ink"}
                  style={{
                    ...(m.absent
                      ? { textDecoration: "line-through", fontWeight: 600 }
                      : {}),
                    ...(hl
                      ? {
                          background: "var(--gold)",
                          color: "var(--wood)",
                          fontWeight: 700,
                          borderRadius: 6,
                          padding: "1px 6px",
                        }
                      : {}),
                  }}
                  title={m.absent ? "ไม่มา" : undefined}
                >
                  {m.absent ? "🚫 " : hl ? "⭐ " : ""}
                  {m.ign}
                </span>
              </span>
            );
          })}
        </div>
      )}
    </div>
  );
}
