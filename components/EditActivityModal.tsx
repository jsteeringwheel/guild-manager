"use client";

import { useState } from "react";
import { updateActivity } from "@/lib/api";
import { BOSSES } from "@/lib/game";
import type { PublicActivity } from "@/lib/serialize";

// modal แก้ไขกิจกรรม (prefill จากของเดิม)
export function EditActivityModal({
  guildId,
  activity,
  onClose,
  onSaved,
}: {
  guildId: string;
  activity: PublicActivity;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [title, setTitle] = useState(activity.title);
  const [bosses, setBosses] = useState<string[]>(activity.bosses);
  const [partyCount, setPartyCount] = useState(activity.partyCount);
  const [partySize, setPartySize] = useState(activity.partySize);
  const [collectStats, setCollectStats] = useState(activity.collectStats);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  function toggleBoss(b: string) {
    setBosses((cur) =>
      cur.includes(b) ? cur.filter((x) => x !== b) : [...cur, b],
    );
  }

  async function save() {
    if (!title.trim()) return setError("ใส่ชื่อตารางบอส");
    setBusy(true);
    setError("");
    try {
      await updateActivity(guildId, activity.id, {
        title: title.trim(),
        bosses,
        partyCount,
        partySize,
        collectStats,
      });
      onSaved();
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : "บันทึกไม่สำเร็จ");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ background: "rgba(0,0,0,0.6)" }}
      onClick={busy ? undefined : onClose}
    >
      <div
        className="panel max-h-[88vh] w-full max-w-lg overflow-y-auto p-5"
        onClick={(e) => e.stopPropagation()}
      >
        <h2 className="text-orange">แก้ไขตารางบอส</h2>
        <hr className="divider my-4" />

        <label className="mb-1 block text-ink-soft">ชื่อตารางบอส</label>
        <input
          className="input-pixel mb-3"
          value={title}
          maxLength={120}
          onChange={(e) => setTitle(e.target.value)}
        />

        <label className="mb-1 block text-ink-soft">บอส (เลือกได้หลายตัว)</label>
        <div className="mb-3 flex flex-wrap gap-1">
          {BOSSES.map((b) => {
            const on = bosses.includes(b);
            return (
              <button
                key={b}
                className="badge"
                style={{
                  cursor: "pointer",
                  background: on ? "var(--red)" : "var(--paper-2)",
                  color: on ? "#fff" : "var(--ink)",
                }}
                onClick={() => toggleBoss(b)}
              >
                {b}
              </button>
            );
          })}
        </div>

        <div className="mb-3 flex gap-4">
          <label className="flex items-center gap-2 text-ink-soft">
            ปาร์ตี้
            <input
              className="input-pixel"
              style={{ width: 64 }}
              inputMode="numeric"
              value={partyCount}
              onChange={(e) => setPartyCount(clampInt(e.target.value, 1, 10))}
            />
          </label>
          <label className="flex items-center gap-2 text-ink-soft">
            ที่นั่ง/ปาร์ตี้
            <input
              className="input-pixel"
              style={{ width: 64 }}
              inputMode="numeric"
              value={partySize}
              onChange={(e) => setPartySize(clampInt(e.target.value, 1, 12))}
            />
          </label>
        </div>

        <label className="mb-3 flex cursor-pointer items-center gap-2 text-ink-soft">
          <input
            type="checkbox"
            checked={collectStats}
            onChange={(e) => setCollectStats(e.target.checked)}
          />
          📊 เก็บภาพสถิติใต้ปาร์ตี้ (เปิดให้แนบรูปสถิติ)
        </label>

        <p className="mb-3 text-ink-soft" style={{ fontSize: 15 }}>
          * ถ้าลดจำนวนปาร์ตี้/ที่นั่ง คนที่อยู่ช่องเกินจะถูกเอาออก
        </p>

        {error && <p className="mb-3 text-red">⚠ {error}</p>}

        <div className="flex justify-end gap-2">
          <button
            className="btn-pixel btn-ghost"
            onClick={onClose}
            disabled={busy}
          >
            ยกเลิก
          </button>
          <button className="btn-pixel" onClick={save} disabled={busy}>
            {busy ? "กำลังบันทึก..." : "บันทึก"}
          </button>
        </div>
      </div>
    </div>
  );
}

function clampInt(raw: string, min: number, max: number): number {
  const n = parseInt(raw.replace(/[^0-9]/g, ""), 10);
  if (!Number.isFinite(n)) return min;
  return Math.min(max, Math.max(min, n));
}
