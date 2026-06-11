"use client";

import { useState } from "react";
import { addMember, removeMember } from "@/lib/api";
import { JOBS } from "@/lib/game";
import type { GuildDetail } from "@/lib/serialize";
import { JobBadge } from "./JobBadge";
import { ConfirmModal } from "./ConfirmModal";
import { Mushroom } from "./Mushroom";

export function RosterPanel({
  guild,
  canManage,
  onChanged,
}: {
  guild: GuildDetail;
  canManage: boolean;
  onChanged: () => void;
}) {
  const [adding, setAdding] = useState(false);
  const [ign, setIgn] = useState("");
  const [job, setJob] = useState<string>("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const [kickTarget, setKickTarget] = useState<{ id: string; ign: string } | null>(
    null,
  );
  const [kicking, setKicking] = useState(false);
  const [kickError, setKickError] = useState("");

  async function submitAdd() {
    if (!ign.trim()) return setError("ใส่ชื่อตัวละคร");
    setBusy(true);
    setError("");
    try {
      await addMember(guild.id, {
        ign: ign.trim(),
        job: job || undefined,
      });
      setIgn("");
      setJob("");
      setAdding(false);
      onChanged();
    } catch (e) {
      setError(e instanceof Error ? e.message : "เพิ่มไม่สำเร็จ");
    } finally {
      setBusy(false);
    }
  }

  async function doKick() {
    if (!kickTarget) return;
    setKicking(true);
    setKickError("");
    try {
      await removeMember(guild.id, kickTarget.id);
      setKickTarget(null);
      onChanged();
    } catch (e) {
      setKickError(e instanceof Error ? e.message : "ลบไม่สำเร็จ");
    } finally {
      setKicking(false);
    }
  }

  return (
    <section className="panel p-4">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="text-orange">
          สมาชิก ({guild.members.length})
        </h2>
        {canManage && (
          <button
            className="btn-pixel btn-green"
            onClick={() => setAdding((v) => !v)}
          >
            {adding ? "ปิด" : "+ เพิ่ม"}
          </button>
        )}
      </div>

      {canManage && adding && (
        <div className="panel-inset mb-3 p-3">
          <div className="mb-2">
            <input
              className="input-pixel"
              placeholder="ชื่อตัวละคร"
              value={ign}
              maxLength={20}
              onChange={(e) => setIgn(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && submitAdd()}
            />
          </div>
          <div className="mb-2 flex flex-wrap gap-1">
            {JOBS.map((j) => (
              <button
                key={j}
                className="badge"
                style={{
                  cursor: "pointer",
                  background: job === j ? "var(--gold)" : "var(--paper-2)",
                  color: job === j ? "var(--wood)" : "var(--ink)",
                }}
                onClick={() => setJob(job === j ? "" : j)}
              >
                {j}
              </button>
            ))}
          </div>
          {error && (
            <p className="mb-2 text-red" style={{ fontSize: 15 }}>
              ⚠ {error}
            </p>
          )}
          <button
            className="btn-pixel btn-green"
            disabled={busy}
            onClick={submitAdd}
          >
            {busy ? "..." : "บันทึก"}
          </button>
        </div>
      )}

      <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
        {guild.members.map((m) => {
          return (
            <li
              key={m.id}
              className="slot"
              style={{ borderStyle: "solid" }}
            >
              {m.role === "leader" ? (
                <span style={{ fontSize: 18 }}>👑</span>
              ) : (
                <Mushroom size={22} />
              )}
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <span className="truncate" style={{ fontSize: 19 }}>
                    {m.ign}
                  </span>
                </div>
                <div
                  className="flex items-center gap-2 text-ink-soft"
                  style={{ fontSize: 14 }}
                >
                  <JobBadge job={m.job} />
                </div>
              </div>
              {canManage && m.role !== "leader" && (
                <button
                  className="badge"
                  style={{
                    cursor: "pointer",
                    background: "var(--red)",
                    color: "#fff",
                  }}
                  onClick={() => {
                    setKickError("");
                    setKickTarget({ id: m.id, ign: m.ign });
                  }}
                  title="เตะออก"
                >
                  ✕
                </button>
              )}
            </li>
          );
        })}
      </ul>

      <ConfirmModal
        open={!!kickTarget}
        title="เตะสมาชิก"
        message={`เตะ ${kickTarget?.ign ?? ""} ออกจากกิลด์?`}
        confirmLabel="เตะออก"
        confirmClass="btn-red"
        busy={kicking}
        error={kickError}
        onConfirm={doKick}
        onCancel={() => setKickTarget(null)}
      />
    </section>
  );
}
