"use client";

import { useState } from "react";
import { addMembers, removeMember } from "@/lib/api";
import type { GuildDetail } from "@/lib/serialize";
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
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const [kickTarget, setKickTarget] = useState<{ id: string; ign: string } | null>(
    null,
  );
  const [kicking, setKicking] = useState(false);
  const [kickError, setKickError] = useState("");

  // แยกชื่อด้วยขึ้นบรรทัดใหม่หรือคอมมา → ตัดช่องว่าง/ซ้ำ
  const parsedNames = [
    ...new Set(
      ign
        .split(/[\n,]/)
        .map((s) => s.trim())
        .filter(Boolean),
    ),
  ];

  async function submitAdd() {
    if (parsedNames.length === 0) return setError("ใส่ชื่อตัวละคร");
    setBusy(true);
    setError("");
    try {
      await addMembers(guild.id, parsedNames);
      setIgn("");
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
          <div className="mb-1">
            <textarea
              className="input-pixel"
              style={{ minHeight: 120, resize: "vertical", lineHeight: 1.5 }}
              placeholder={"ใส่ชื่อตัวละคร — หลายคนได้ บรรทัดละชื่อ\nเช่น\nอัศวิน\nนักธนู\nจอมเวท"}
              value={ign}
              autoFocus
              onChange={(e) => setIgn(e.target.value)}
              onKeyDown={(e) => {
                // Ctrl/Cmd+Enter = บันทึก
                if ((e.metaKey || e.ctrlKey) && e.key === "Enter") submitAdd();
              }}
            />
          </div>
          <p className="mb-2 text-ink-soft" style={{ fontSize: 14 }}>
            บรรทัดละชื่อ (หรือคั่นด้วย comma) · กด Ctrl/⌘+Enter เพื่อบันทึก
          </p>
          {error && (
            <p className="mb-2 text-red" style={{ fontSize: 15 }}>
              ⚠ {error}
            </p>
          )}
          <button
            className="btn-pixel btn-green"
            disabled={busy || parsedNames.length === 0}
            onClick={submitAdd}
          >
            {busy
              ? "..."
              : parsedNames.length > 1
                ? `บันทึก ${parsedNames.length} คน`
                : "บันทึก"}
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
              <span className="min-w-0 flex-1 truncate" style={{ fontSize: 19 }}>
                {m.ign}
              </span>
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
