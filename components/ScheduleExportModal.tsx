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

const DAY_MS = 24 * 60 * 60 * 1000;
const NO_TIME = "none"; // key ของกลุ่ม "ยังไม่กำหนดเวลา"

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

function dayTitle(g: DayGroup): string {
  return g.day === null ? "ยังไม่กำหนดเวลา" : `วัน${DAY_FULL[g.day]}`;
}

/** วาดรูปของ "หนึ่งวัน" → PNG */
async function renderDay(
  guild: GuildDetail,
  weekKey: string,
  g: DayGroup,
  theme: ScheduleTheme,
): Promise<Blob> {
  const sizeById = new Map(guild.activities.map((a) => [a.id, a.partySize]));
  const canvas = await renderScheduleImage({
    guildName: guild.name,
    title: dayTitle(g),
    subtitle:
      g.day === null
        ? `ตารางลงบอส · รอบบอส ${formatWeekLabel(weekKey)}`
        : `ตารางลงบอส · ${dayDate(weekKey, g.day)}`,
    footer: `Guild Manager · สร้างเมื่อ ${formatThaiDateTime(new Date().toISOString())}`,
    groups: [g],
    partySizeOf: (it) => sizeById.get(it.activityId) ?? it.members.length,
    theme,
  });
  return canvasToPng(canvas);
}

function fileNameOf(guild: GuildDetail, weekKey: string, g: DayGroup) {
  const when =
    g.day === null
      ? "ยังไม่กำหนดเวลา"
      : `${DAY_FULL[g.day]}-${new Date(new Date(weekKey).getTime() + g.day * DAY_MS + 7 * 3600 * 1000).toISOString().slice(0, 10)}`;
  return `ตารางลงบอส-${guild.name}-${when}.png`;
}

function saveBlob(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

// ── ส่งออก "ตารางลงบอส" สัปดาห์นี้เป็นรูป PNG แยกรายวัน ─────────────────
// เลือกวันจากแถบด้านบน (ดีฟอลต์ = วันนี้ ถ้าวันนี้มีตี้) · ดาวน์โหลดทีละวันหรือทุกวัน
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

  const groups = useMemo(
    () => buildPartyQueue(guild.activities, thisKey),
    [guild.activities, thisKey],
  );
  const isEmpty = groups.length === 0;

  // วันที่เลือก — ดีฟอลต์วันนี้ (ถ้าวันนี้มีตี้) ไม่งั้นวันแรกที่มีตี้
  const [picked, setPicked] = useState(() => String(todayIndex(thisKey)));
  const selected =
    groups.find((g) => groupKey(g) === picked) ?? groups[0] ?? null;
  const [savingAll, setSavingAll] = useState(false);

  // วาดใหม่ทุกครั้งที่เปลี่ยนวัน/ธีม/ข้อมูล
  useEffect(() => {
    if (!selected) return;
    let active = true;
    let made: string | null = null;
    renderDay(guild, thisKey, selected, theme)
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
  }, [guild, selected, theme, thisKey]);

  // ESC ปิด
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const fileName = selected ? fileNameOf(guild, thisKey, selected) : "";
  const canShare =
    typeof navigator !== "undefined" &&
    !!result &&
    typeof navigator.canShare === "function" &&
    navigator.canShare({
      files: [new File([result.blob], fileName, { type: "image/png" })],
    });

  // เปลี่ยนวัน/ธีม → ล้างรูปเก่า (จะถูก revoke) แล้วโชว์ "กำลังสร้าง"
  function pickTheme(t: ScheduleTheme) {
    if (t === theme) return;
    setResult(null);
    setTheme(t);
  }

  function pickDay(key: string) {
    if (selected && key === groupKey(selected)) return;
    setResult(null);
    setZoom(false);
    setPicked(key);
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
        const blob = await renderDay(guild, thisKey, g, theme);
        saveBlob(blob, fileNameOf(guild, thisKey, g));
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
          <h3 className="mr-auto text-orange">🖼️ ตารางลงบอสรายวัน (สัปดาห์นี้)</h3>
          <div className="flex gap-1">
            <button
              className={`btn-pixel ${theme === "night" ? "btn-blue" : "btn-ghost"}`}
              style={{ padding: "6px 12px", fontSize: "0.85rem" }}
              onClick={() => pickTheme("night")}
            >
              🌙 กลางคืน
            </button>
            <button
              className={`btn-pixel ${theme === "day" ? "btn-blue" : "btn-ghost"}`}
              style={{ padding: "6px 12px", fontSize: "0.85rem" }}
              onClick={() => pickTheme("day")}
            >
              ☀️ กลางวัน
            </button>
          </div>
          <button
            className="btn-pixel btn-ghost"
            style={{ padding: "6px 12px", fontSize: "0.85rem" }}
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
              const on = selected !== null && key === groupKey(selected);
              return (
                <button
                  key={key}
                  className={`btn-pixel ${on ? "btn-green" : "btn-ghost"}`}
                  style={{ padding: "6px 12px", fontSize: "0.85rem" }}
                  onClick={() => pickDay(key)}
                >
                  {g.day === null ? "⏳ ยังไม่กำหนด" : DAY_LABELS[g.day]}
                  <span style={{ opacity: 0.75 }}> · {g.items.length} ตี้</span>
                </button>
              );
            })}
          </div>
        )}

        <div
          className="panel-inset min-h-0 flex-1 overflow-auto"
          style={{ minHeight: 200 }}
        >
          {isEmpty ? (
            <p className="p-8 text-center text-ink-soft">
              สัปดาห์นี้ยังไม่มีตารางบอส
            </p>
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

        {result && !isEmpty && (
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
            {groups.length > 1 && (
              <button
                className="btn-pixel btn-ghost"
                onClick={downloadAll}
                disabled={savingAll}
              >
                {savingAll ? "กำลังบันทึก..." : `⬇ ทุกวัน (${groups.length} รูป)`}
              </button>
            )}
            <button className="btn-pixel btn-green" onClick={download}>
              ⬇ ดาวน์โหลด{selected ? ` ${dayTitle(selected)}` : ""}
            </button>
          </div>
        )}
      </div>
    </div>,
    document.body,
  );
}
