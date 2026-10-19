"use client";
/* eslint-disable @next/next/no-img-element */

import { useMemo, useState } from "react";
import { setSignups } from "@/lib/api";
import { BOSS_ICON } from "@/lib/game";
import {
  DAY_FULL,
  buildPartyQueue,
  splitQueueByCleared,
  type DayGroup,
  type QueueItem,
} from "@/lib/party";
import type { GuildDetail } from "@/lib/serialize";
import { ConfirmModal } from "./ConfirmModal";
import { Mushroom } from "./Mushroom";
import { PartyImages } from "./PartyImages";
import { WeekPicker, useWeekKeys } from "./WeekPicker";

// ── หน้า "ลำดับคิวปาร์ตี้บอส" (route /queue) ─────────────────────
// เอาปาร์ตี้ทุกตารางในสัปดาห์มาต่อคิวเดียว เรียงตามวันแล้วเวลา
// (ตรรกะรวมคิว/เรียง/จัดกลุ่ม อยู่ที่ lib/party.ts) · อ่านอย่างเดียว ไม่มีการแก้ไข
export function PartyQueue({
  guild,
  canContribute,
  onChanged,
}: {
  guild: GuildDetail;
  // ผู้ชมก็กดยืนยัน/ยกเลิกเคลียร์ได้ (เหมือนหน้าตารางบอส)
  canContribute: boolean;
  onChanged: () => void;
}) {
  const { thisKey, weekKeys } = useWeekKeys();
  const [selectedWeek, setSelectedWeek] = useState(thisKey);
  const activeWeek = weekKeys.includes(selectedWeek) ? selectedWeek : thisKey;

  const groups = useMemo(
    () => buildPartyQueue(guild.activities, activeWeek),
    [guild.activities, activeWeek],
  );
  const totalQueues = groups.reduce((n, g) => n + g.items.length, 0);
  // ตี้ที่เคลียร์แล้วลงไปอยู่ท้ายหน้า — ที่ยังไม่เคลียร์ (ยังต้องลง) อยู่บนสุดเสมอ
  const { pending, cleared, clearedCount } = useMemo(
    () => splitQueueByCleared(groups),
    [groups],
  );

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
  // ── ยืนยัน/ยกเลิกเคลียร์ — บันทึกทันที (ไม่มี draft เหมือนหน้าตารางบอส) ──
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [error, setError] = useState("");

  // PUT /signups แทนที่ทั้งตาราง — ส่งค่าเดิมกลับไปครบ เปลี่ยนแค่ cleared/absent
  // (ฝั่ง server ถ้าเป็นผู้ชมจะเขียนแค่ cleared/absent ให้อยู่แล้ว)
  async function saveActivity(
    item: QueueItem,
    patch: (act: GuildDetail["activities"][number]) => {
      cleared: number[];
      absent: string[];
    },
  ) {
    const act = guild.activities.find((a) => a.id === item.activityId);
    if (!act || busyKey) return;
    setBusyKey(item.key);
    setError("");
    try {
      const { cleared: nextCleared, absent: nextAbsent } = patch(act);
      await setSignups(
        guild.id,
        act.id,
        act.signups.map((sg) => ({
          partyNo: sg.partyNo,
          slotNo: sg.slotNo,
          memberId: sg.memberId,
        })),
        act.partyNotes,
        nextCleared,
        act.partyTimes,
        nextAbsent,
        act.updatedAt, // ข้อมูลเปลี่ยนไปหลังโหลดหน้า → 409 แทนการเขียนทับของคนอื่น
      );
      onChanged();
    } catch (e) {
      setError(e instanceof Error ? e.message : "บันทึกไม่สำเร็จ");
    } finally {
      setBusyKey(null);
    }
  }

  function toggleCleared(item: QueueItem) {
    return saveActivity(item, (act) => ({
      cleared: act.clearedParties.includes(item.partyNo)
        ? act.clearedParties.filter((n) => n !== item.partyNo)
        : [...act.clearedParties, item.partyNo],
      absent: act.absentSlots,
    }));
  }

  // กดปุ่มเคลียร์/ยกเลิกเคลียร์ → ถามยืนยันก่อน (กันกดพลาด — บันทึกทันทีไม่มี draft)
  const [confirmItem, setConfirmItem] = useState<QueueItem | null>(null);
  function requestToggleCleared(item: QueueItem) {
    if (busyKey) return;
    setConfirmItem(item);
  }

  // สลับสถานะ "ไม่มา" ของช่องหนึ่ง (เหมือนเมนู ⋯ ในหน้าตารางบอส)
  function toggleAbsent(item: QueueItem, slotNo: number) {
    const key = `${item.partyNo}:${slotNo}`;
    return saveActivity(item, (act) => ({
      cleared: act.clearedParties,
      absent: act.absentSlots.includes(key)
        ? act.absentSlots.filter((k) => k !== key)
        : [...act.absentSlots, key],
    }));
  }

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

      {error && <div className="panel p-3 text-red">⚠ {error}</div>}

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
        <>
          {/* ยังไม่เคลียร์ — เรียงตามวัน/เวลา */}
          {pending.map((g) => (
            <DaySection
              key={`todo-${g.day ?? "no-time"}`}
              group={g}
              highlightName={highlightName}
              canContribute={canContribute}
              busyKey={busyKey}
              onToggleCleared={requestToggleCleared}
              onToggleAbsent={toggleAbsent}
              guildId={guild.id}
              onChanged={onChanged}
            />
          ))}

          {pending.length === 0 && (
            <div className="panel p-6 text-center text-ink-soft">
              🎉 เคลียร์ครบทุกตี้ของสัปดาห์นี้แล้ว
            </div>
          )}

          {/* เคลียร์แล้ว — ยุบไว้ท้ายหน้า (กดเปิดดูได้) */}
          {clearedCount > 0 && (
            <details className="flex flex-col gap-2" open>
              <summary className="text-onbg cursor-pointer" style={{ fontSize: "1.05rem" }}>
                ✓ เคลียร์แล้ว ({clearedCount} ตี้)
              </summary>
              <div className="mt-2 flex flex-col gap-2">
                {cleared.map((g) => (
                  <DaySection
                    key={`done-${g.day ?? "no-time"}`}
                    group={g}
                    highlightName={highlightName}
                    small
                    canContribute={canContribute}
                    busyKey={busyKey}
                    onToggleCleared={requestToggleCleared}
                    onToggleAbsent={toggleAbsent}
                    guildId={guild.id}
                    onChanged={onChanged}
                  />
                ))}
              </div>
            </details>
          )}
        </>
      )}
      <ConfirmModal
        open={!!confirmItem}
        title={confirmItem?.cleared ? "ยกเลิกเคลียร์" : "ยืนยันเคลียร์"}
        message={
          confirmItem && (
            <>
              {confirmItem.bosses.length
                ? confirmItem.bosses.join(", ")
                : confirmItem.title}{" "}
              ปาร์ตี้ {confirmItem.partyLabel}
              <br />
              {confirmItem.cleared
                ? "ยกเลิกสถานะเคลียร์ของปาร์ตี้นี้?"
                : "ยืนยันว่าปาร์ตี้นี้เคลียร์บอสแล้ว?"}
            </>
          )
        }
        confirmLabel={confirmItem?.cleared ? "ยกเลิกเคลียร์" : "✓ เคลียร์แล้ว"}
        confirmClass={confirmItem?.cleared ? "btn-red" : "btn-green"}
        onConfirm={() => {
          const item = confirmItem;
          setConfirmItem(null);
          if (item) toggleCleared(item);
        }}
        onCancel={() => setConfirmItem(null)}
      />
    </section>
  );
}

// หนึ่งวัน = หัวข้อวัน + คิวของวันนั้น
function DaySection({
  group,
  highlightName,
  small = false,
  canContribute,
  busyKey,
  onToggleCleared,
  onToggleAbsent,
  guildId,
  onChanged,
}: {
  group: DayGroup;
  highlightName: string;
  small?: boolean;
  canContribute: boolean;
  busyKey: string | null;
  onToggleCleared: (item: QueueItem) => void;
  onToggleAbsent: (item: QueueItem, slotNo: number) => void;
  guildId: string;
  onChanged: () => void;
}) {
  const title =
    group.day === null ? "⏳ ยังไม่กำหนดเวลา" : `📅 ${DAY_FULL[group.day] ?? "?"}`;
  return (
    <div className="flex flex-col gap-2">
      {small ? (
        <span className="text-onbg" style={{ fontSize: 15 }}>
          {title}
        </span>
      ) : (
        <h3 className="text-onbg">{title}</h3>
      )}
      <div className="panel flex flex-col p-0">
        {group.items.map((it, i) => (
          <QueueRow
            key={it.key}
            item={it}
            first={i === 0}
            highlightName={highlightName}
            canContribute={canContribute}
            busy={busyKey === it.key}
            onToggleCleared={() => onToggleCleared(it)}
            onToggleAbsent={(slotNo) => onToggleAbsent(it, slotNo)}
            guildId={guildId}
            onChanged={onChanged}
          />
        ))}
      </div>
    </div>
  );
}

// แถวหนึ่งคิว: เวลา + บอส + เลขปาร์ตี้ แล้วกางรายชื่อไว้ข้างใต้
function QueueRow({
  item,
  first,
  highlightName,
  canContribute,
  busy,
  onToggleCleared,
  onToggleAbsent,
  guildId,
  onChanged,
}: {
  item: QueueItem;
  first: boolean;
  highlightName: string;
  canContribute: boolean;
  busy: boolean;
  onToggleCleared: () => void;
  onToggleAbsent: (slotNo: number) => void;
  guildId: string;
  onChanged: () => void;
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

        {/* จำนวนคน — ใช้ --ink เพื่อให้อ่านออกทั้งสองธีม (dark: ตัวอักษรสว่างบนพื้นเข้ม) */}
        <span
          className="badge shrink-0"
          style={{
            background: "var(--paper-3)",
            color: "var(--ink)",
            textShadow: "none",
          }}
        >
          {item.members.length} คน
        </span>

        {/* ยืนยัน/ยกเลิกเคลียร์ — บันทึกทันที (ผู้ชมก็กดได้) */}
        {canContribute && (
          <button
            className={`btn-pixel shrink-0 ${item.cleared ? "btn-ghost" : "btn-green"}`}
            style={{ padding: "5px 10px", fontSize: "0.85rem" }}
            disabled={busy}
            onClick={onToggleCleared}
          >
            {busy ? "..." : item.cleared ? "↺ ยกเลิกเคลียร์" : "✓ ยืนยันเคลียร์"}
          </button>
        )}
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
            // ปาร์ตี้ที่เคลียร์แล้วแก้ไม่ได้ (โชว์ป้ายไม่มาไว้เฉย ๆ) — เหมือนหน้าตารางบอส
            const canMark = canContribute && !item.cleared;
            const nameStyle = {
              ...(m.absent
                ? { textDecoration: "line-through" as const, fontWeight: 600 }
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
            };
            const text = `${m.absent ? "🚫 " : hl ? "⭐ " : ""}${m.ign}`;
            return (
              <span key={`${m.slotNo}`} className="flex items-center gap-1">
                {i > 0 && <span className="text-ink-soft">·</span>}
                {/* เลขช่องในปาร์ตี้ — เลขเดียวกับหน้าตารางบอส */}
                <span className="text-ink-soft" style={{ fontSize: 14 }}>
                  {m.slotNo}.
                </span>
                {m.slotNo === 1 && <span title="หัวหน้าปาร์ตี้">👑</span>}
                {canMark ? (
                  <button
                    className={m.absent ? "text-orange" : "text-ink"}
                    style={{
                      ...nameStyle,
                      background: hl ? "var(--gold)" : "transparent",
                      border: "none",
                      cursor: "pointer",
                      font: "inherit",
                      padding: hl ? "1px 6px" : 0,
                    }}
                    disabled={busy}
                    title={m.absent ? "กดเพื่อกลับเป็น 'มา'" : "กดเพื่อทำเครื่องหมาย 'ไม่มา'"}
                    onClick={() => onToggleAbsent(m.slotNo)}
                  >
                    {text}
                  </button>
                ) : (
                  <span
                    className={m.absent ? "text-orange" : "text-ink"}
                    style={nameStyle}
                    title={m.absent ? "ไม่มา" : undefined}
                  >
                    {text}
                  </span>
                )}
              </span>
            );
          })}
        </div>
      )}

      {/* รูปสถิติใต้ปาร์ตี้ — ชุดเดียวกับหน้าตารางบอส (แคปมาแปะ Ctrl+V ได้) */}
      {item.collectStats && item.bosses.length > 0 && (
        <div className="mt-2">
          <PartyImages
            guildId={guildId}
            activityId={item.activityId}
            partyNo={item.partyNo}
            partyLabel={item.partyLabel}
            bosses={item.bosses}
            images={item.images}
            canManage={canContribute}
            onUploaded={onChanged}
            onDeleted={onChanged}
          />
        </div>
      )}
    </div>
  );
}
