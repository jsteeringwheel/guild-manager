"use client";
/* eslint-disable @next/next/no-img-element */

import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import {
  DAY_FULL,
  DAY_LABELS,
  buildPartyQueue,
  type DayGroup,
} from "@/lib/party";
import {
  canvasToPng,
  renderScheduleImage,
  type ScheduleTheme,
} from "@/lib/scheduleImage";
import type { GuildDetail } from "@/lib/serialize";
import { formatThaiDateTime } from "@/lib/datetime";
import { formatWeekLabel } from "@/lib/week";
import { useWeekKeys } from "./WeekPicker";

type Result = { blob: Blob; url: string };

// สิ่งที่จะวาดเป็นรูปหนึ่งรูป (รายวัน หรือ ผลค้นหาชื่อ)
type Job = {
  key: string;
  label: string; // ข้อความบนปุ่มดาวน์โหลด
  title: string;
  subtitle: string;
  groups: DayGroup[];
  highlight?: string;
  fileName: string;
};

const DAY_MS = 24 * 60 * 60 * 1000;
const NO_TIME = "none"; // key ของกลุ่ม "ยังไม่กำหนดเวลา"
const SEARCH = "search"; // key ของแท็บค้นหาชื่อ

const groupKey = (g: DayGroup) => (g.day === null ? NO_TIME : String(g.day));

// วันที่จริงของวันในรอบบอส เช่น "24 ธ.ค. 2569"
function dayDate(weekKey: string, day: number): string {
  return new Date(new Date(weekKey).getTime() + day * DAY_MS).toLocaleDateString(
    "th-TH",
    { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Bangkok" },
  );
}

// วันนี้เป็นวันที่เท่าไหร่ของรอบบอส (0 = พฤหัส)
function todayIndex(weekKey: string): number {
  return Math.floor((Date.now() - new Date(weekKey).getTime()) / DAY_MS);
}

function dayJob(guild: GuildDetail, weekKey: string, g: DayGroup): Job {
  const title = g.day === null ? "ยังไม่กำหนดเวลา" : `วัน${DAY_FULL[g.day]}`;
  const when =
    g.day === null
      ? "ยังไม่กำหนดเวลา"
      : `${DAY_FULL[g.day]}-${new Date(new Date(weekKey).getTime() + g.day * DAY_MS + 7 * 3600 * 1000).toISOString().slice(0, 10)}`;
  return {
    key: groupKey(g),
    label: title,
    title,
    subtitle:
      g.day === null
        ? `ตารางลงบอส · รอบบอส ${formatWeekLabel(weekKey)}`
        : `ตารางลงบอส · ${dayDate(weekKey, g.day)}`,
    groups: [g],
    fileName: `ตารางลงบอส-${guild.name}-${when}.png`,
  };
}

/** กรองเฉพาะปาร์ตี้ที่มีชื่อนี้ (ทั้งสัปดาห์) — ลำดับ/กลุ่มวันคงเดิม */
function groupsWith(groups: DayGroup[], ign: string): DayGroup[] {
  return groups
    .map((g) => ({
      day: g.day,
      items: g.items.filter((it) => it.members.some((m) => m.ign === ign)),
    }))
    .filter((g) => g.items.length > 0);
}

function searchJob(
  guild: GuildDetail,
  weekKey: string,
  groups: DayGroup[],
  ign: string,
): Job {
  const found = groupsWith(groups, ign);
  const count = found.reduce((s, g) => s + g.items.length, 0);
  return {
    key: `${SEARCH}:${ign}`,
    label: ign,
    title: ign,
    subtitle: `ตารางลงบอส · รอบบอส ${formatWeekLabel(weekKey)} · ${count} ตี้`,
    groups: found,
    highlight: ign,
    fileName: `ตารางลงบอส-${guild.name}-${ign}-${weekKey.slice(0, 10)}.png`,
  };
}

/** วาดรูปตาม job → PNG */
async function renderJob(
  guild: GuildDetail,
  job: Job,
  theme: ScheduleTheme,
): Promise<Blob> {
  const sizeById = new Map(guild.activities.map((a) => [a.id, a.partySize]));
  const canvas = await renderScheduleImage({
    guildName: guild.name,
    title: job.title,
    subtitle: job.subtitle,
    footer: `Guild Manager · สร้างเมื่อ ${formatThaiDateTime(new Date().toISOString())}`,
    groups: job.groups,
    partySizeOf: (it) => sizeById.get(it.activityId) ?? it.members.length,
    theme,
    highlight: job.highlight,
  });
  return canvasToPng(canvas);
}

function saveBlob(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

const chip = { padding: "6px 12px", fontSize: "0.85rem" } as const;

// ── ส่งออก "ตารางลงบอส" สัปดาห์นี้เป็นรูป PNG ────────────────────────
// แท็บรายวัน (ดีฟอลต์ = วันนี้ ถ้าวันนี้มีตี้) + แท็บ "ค้นหาชื่อ" = รวมทุกตี้ของคนนั้นทั้งสัปดาห์
// วาดฝั่ง client (lib/scheduleImage.ts) · พรีวิวซูมได้ · ดาวน์โหลด/แชร์/เปิดรูปเต็ม
// portal ออก document.body เหมือน ConfirmModal
export function ScheduleExportModal({
  guild,
  onClose,
}: {
  guild: GuildDetail;
  onClose: () => void;
}) {
  const { thisKey } = useWeekKeys();
  const [theme, setTheme] = useState<ScheduleTheme>(() =>
    typeof document !== "undefined" &&
    document.documentElement.dataset.theme === "dark"
      ? "night"
      : "day",
  );
  const [result, setResult] = useState<Result | null>(null);
  const [error, setError] = useState("");
  const [zoom, setZoom] = useState(false);
  const [savingAll, setSavingAll] = useState(false);

  const groups = useMemo(
    () => buildPartyQueue(guild.activities, thisKey),
    [guild.activities, thisKey],
  );
  const isEmpty = groups.length === 0;

  // รายชื่อทุกคนที่อยู่ในตี้สัปดาห์นี้ (ไว้เลือกตอนค้นหา)
  const names = useMemo(
    () =>
      [
        ...new Set(
          groups.flatMap((g) =>
            g.items.flatMap((it) => it.members.map((m) => m.ign)),
          ),
        ),
      ].sort((a, b) => a.localeCompare(b, "th")),
    [groups],
  );

  // แท็บที่เลือก — วัน (key ของกลุ่ม) หรือ "search"
  const [picked, setPicked] = useState(() => String(todayIndex(thisKey)));
  const [query, setQuery] = useState("");
  const inSearch = picked === SEARCH;

  // ชื่อที่ค้นหา: ตรงเป๊ะก่อน ไม่งั้นถ้าพิมพ์บางส่วนแล้วเหลือคนเดียวก็ใช้คนนั้น
  const q = query.trim().toLowerCase();
  const { suggestions, matchedName } = useMemo(() => {
    const list = q ? names.filter((n) => n.toLowerCase().includes(q)) : [];
    const exact = names.find((n) => n.toLowerCase() === q);
    return {
      suggestions: list,
      matchedName: exact ?? (list.length === 1 ? list[0] : null),
    };
  }, [names, q]);

  const selectedDay = inSearch
    ? null
    : (groups.find((g) => groupKey(g) === picked) ?? groups[0] ?? null);

  const job = useMemo<Job | null>(() => {
    if (inSearch)
      return matchedName
        ? searchJob(guild, thisKey, groups, matchedName)
        : null;
    return selectedDay ? dayJob(guild, thisKey, selectedDay) : null;
  }, [inSearch, matchedName, selectedDay, guild, thisKey, groups]);

  // วาดใหม่ทุกครั้งที่เปลี่ยนแท็บ/ชื่อ/ธีม/ข้อมูล
  useEffect(() => {
    if (!job) return;
    let active = true;
    let made: string | null = null;
    renderJob(guild, job, theme)
      .then((blob) => {
        if (!active) return;
        made = URL.createObjectURL(blob);
        setResult({ blob, url: made });
        setError("");
      })
      .catch((e) => {
        if (active)
          setError(e instanceof Error ? e.message : "สร้างรูปไม่สำเร็จ");
      });
    return () => {
      active = false;
      if (made) URL.revokeObjectURL(made);
    };
  }, [guild, job, theme]);

  // ESC ปิด
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const fileName = job?.fileName ?? "";
  const canShare =
    typeof navigator !== "undefined" &&
    !!result &&
    typeof navigator.canShare === "function" &&
    navigator.canShare({
      files: [new File([result.blob], fileName, { type: "image/png" })],
    });

  // เปลี่ยนแท็บ/ธีม/ชื่อ → ล้างรูปเก่า (จะถูก revoke) แล้วโชว์ "กำลังสร้าง"
  function reset() {
    setResult(null);
    setZoom(false);
  }

  function pickTheme(t: ScheduleTheme) {
    if (t === theme) return;
    reset();
    setTheme(t);
  }

  function pickTab(key: string) {
    const current = inSearch ? SEARCH : selectedDay && groupKey(selectedDay);
    if (key === current) return;
    reset();
    setPicked(key);
  }

  function typeQuery(v: string) {
    reset();
    setQuery(v);
  }

  function download() {
    if (result) saveBlob(result.blob, fileName);
  }

  // ดาวน์โหลดทุกวัน — วาดทีละวันแล้วบันทึกเป็นไฟล์แยก
  async function downloadAll() {
    setSavingAll(true);
    setError("");
    try {
      for (const g of groups) {
        const j = dayJob(guild, thisKey, g);
        saveBlob(await renderJob(guild, j, theme), j.fileName);
        await new Promise((r) => setTimeout(r, 400)); // กันเบราว์เซอร์บล็อกไฟล์ถี่ ๆ
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "สร้างรูปไม่สำเร็จ");
    } finally {
      setSavingAll(false);
    }
  }

  async function share() {
    if (!result) return;
    try {
      await navigator.share({
        files: [new File([result.blob], fileName, { type: "image/png" })],
        title: `ตารางลงบอส ${guild.name}`,
      });
    } catch {
      // ผู้ใช้กดยกเลิกแชร์ — ไม่ต้องทำอะไร
    }
  }

  // ข้อความในช่องพรีวิวตอนยังไม่มีรูป
  let placeholder: string | null = null;
  if (isEmpty) placeholder = "สัปดาห์นี้ยังไม่มีตารางบอส";
  else if (inSearch && !q) placeholder = "พิมพ์หรือเลือกชื่อสมาชิกด้านบน";
  else if (inSearch && !matchedName)
    placeholder = suggestions.length
      ? "เลือกชื่อจากรายการด้านบน"
      : "ไม่พบชื่อนี้ในตารางสัปดาห์นี้";

  if (typeof document === "undefined") return null;
  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4"
      style={{ background: "rgba(0,0,0,0.65)" }}
      onClick={onClose}
    >
      <div
        className="panel flex w-full max-w-4xl flex-col p-3 sm:p-4"
        style={{ maxHeight: "94vh" }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <h3 className="mr-auto text-orange">🖼️ ตารางลงบอส (สัปดาห์นี้)</h3>
          <div className="flex gap-1">
            <button
              className={`btn-pixel ${theme === "night" ? "btn-blue" : "btn-ghost"}`}
              style={chip}
              onClick={() => pickTheme("night")}
            >
              🌙 กลางคืน
            </button>
            <button
              className={`btn-pixel ${theme === "day" ? "btn-blue" : "btn-ghost"}`}
              style={chip}
              onClick={() => pickTheme("day")}
            >
              ☀️ กลางวัน
            </button>
          </div>
          <button
            className="btn-pixel btn-ghost"
            style={chip}
            onClick={onClose}
            title="ปิด (ESC)"
          >
            ✕
          </button>
        </div>

        {!isEmpty && (
          <div className="mb-3 flex flex-wrap gap-1">
            {groups.map((g) => {
              const key = groupKey(g);
              const on = !!selectedDay && key === groupKey(selectedDay);
              return (
                <button
                  key={key}
                  className={`btn-pixel ${on ? "btn-green" : "btn-ghost"}`}
                  style={chip}
                  onClick={() => pickTab(key)}
                >
                  {g.day === null ? "⏳ ยังไม่กำหนด" : DAY_LABELS[g.day]}
                  <span style={{ opacity: 0.75 }}> · {g.items.length} ตี้</span>
                </button>
              );
            })}
            <button
              className={`btn-pixel ${inSearch ? "btn-green" : "btn-ghost"}`}
              style={chip}
              onClick={() => pickTab(SEARCH)}
            >
              🔎 ค้นหาชื่อ
            </button>
          </div>
        )}

        {inSearch && !isEmpty && (
          <div className="mb-3">
            <input
              className="input-pixel w-full"
              placeholder="พิมพ์ชื่อสมาชิก เช่น ข้าวปั้น"
              value={query}
              onChange={(e) => typeQuery(e.target.value)}
              autoFocus
            />
            {/* ชื่อที่ตรงบางส่วน — กดเลือกได้ (ซ่อนเมื่อเลือกได้คนเดียวแล้ว) */}
            {q && suggestions.length > 1 && !matchedName && (
              <div className="mt-2 flex flex-wrap gap-1">
                {suggestions.slice(0, 20).map((n) => (
                  <button
                    key={n}
                    className="btn-pixel btn-ghost"
                    style={{ padding: "4px 10px", fontSize: "0.8rem" }}
                    onClick={() => typeQuery(n)}
                  >
                    {n}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        <div
          className="panel-inset min-h-0 flex-1 overflow-auto"
          style={{ minHeight: 200 }}
        >
          {placeholder ? (
            <p className="p-8 text-center text-ink-soft">{placeholder}</p>
          ) : error ? (
            <p className="p-8 text-center text-red">⚠ {error}</p>
          ) : !result ? (
            <p className="p-8 text-center text-ink-soft">
              <span className="blink">กำลังสร้างรูป...</span>
            </p>
          ) : (
            <img
              src={result.url}
              alt="ตารางลงบอส"
              onClick={() => setZoom((z) => !z)}
              title={zoom ? "คลิกเพื่อย่อให้พอดี" : "คลิกเพื่อซูม"}
              style={{
                display: "block",
                width: zoom ? "auto" : "100%",
                maxWidth: zoom ? "none" : "100%",
                cursor: zoom ? "zoom-out" : "zoom-in",
              }}
            />
          )}
        </div>

        {result && !placeholder && job && (
          <div className="mt-3 flex flex-wrap items-center justify-end gap-2">
            <span
              className="mr-auto text-ink-soft"
              style={{ fontSize: "0.85rem" }}
            >
              คลิกที่รูปเพื่อซูม
            </span>
            <a
              className="btn-pixel btn-ghost no-underline"
              href={result.url}
              target="_blank"
              rel="noreferrer"
            >
              🔍 เปิดรูปเต็ม
            </a>
            {canShare && (
              <button className="btn-pixel btn-blue" onClick={share}>
                📤 แชร์
              </button>
            )}
            {!inSearch && groups.length > 1 && (
              <button
                className="btn-pixel btn-ghost"
                onClick={downloadAll}
                disabled={savingAll}
              >
                {savingAll ? "กำลังบันทึก..." : `⬇ ทุกวัน (${groups.length} รูป)`}
              </button>
            )}
            <button className="btn-pixel btn-green" onClick={download}>
              ⬇ ดาวน์โหลด {job.label}
            </button>
          </div>
        )}
      </div>
    </div>,
    document.body,
  );
}
