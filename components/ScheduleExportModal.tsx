"use client";
/* eslint-disable @next/next/no-img-element */

import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { buildPartyQueue } from "@/lib/party";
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

// ── ส่งออก "ตารางลงบอส" สัปดาห์นี้เป็นรูป PNG ───────────────────────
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

  // วาดใหม่ทุกครั้งที่เปลี่ยนธีม/ข้อมูล
  useEffect(() => {
    if (isEmpty) return;
    let active = true;
    let made: string | null = null;
    const sizeById = new Map(guild.activities.map((a) => [a.id, a.partySize]));
    renderScheduleImage({
      guildName: guild.name,
      weekLabel: formatWeekLabel(thisKey),
      footer: `Guild Manager · สร้างเมื่อ ${formatThaiDateTime(new Date().toISOString())}`,
      groups,
      partySizeOf: (it) => sizeById.get(it.activityId) ?? it.members.length,
      theme,
    })
      .then(canvasToPng)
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
  }, [guild.activities, guild.name, groups, theme, thisKey, isEmpty]);

  // ESC ปิด
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const fileName = `ตารางลงบอส-${guild.name}-${thisKey.slice(0, 10)}.png`;
  const canShare =
    typeof navigator !== "undefined" &&
    !!result &&
    typeof navigator.canShare === "function" &&
    navigator.canShare({
      files: [new File([result.blob], fileName, { type: "image/png" })],
    });

  function pickTheme(t: ScheduleTheme) {
    if (t === theme) return;
    setResult(null); // รูปเก่าจะถูก revoke → โชว์ "กำลังสร้าง" แทน
    setTheme(t);
  }

  function download() {
    if (!result) return;
    const a = document.createElement("a");
    a.href = result.url;
    a.download = fileName;
    a.click();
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
          <h3 className="mr-auto text-orange">🖼️ ส่งออกตารางลงบอส (สัปดาห์นี้)</h3>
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
            <button className="btn-pixel btn-green" onClick={download}>
              ⬇ ดาวน์โหลด PNG
            </button>
          </div>
        )}
      </div>
    </div>,
    document.body,
  );
}
