"use client";

import { useState } from "react";
import { addMembers, removeMember } from "@/lib/api";
import type { GuildDetail } from "@/lib/serialize";
import { ConfirmModal } from "./ConfirmModal";
import { Mushroom } from "./Mushroom";

const MAX_ADD = 40; // เพิ่มได้สูงสุดกี่ช่องต่อครั้ง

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
  const [names, setNames] = useState<string[]>([""]); // ช่องละชื่อ
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const [kickTarget, setKickTarget] = useState<{ id: string; ign: string } | null>(
    null,
  );
  const [kicking, setKicking] = useState(false);
  const [kickError, setKickError] = useState("");

  // ตัดช่องว่าง/ชื่อซ้ำ
  const parsedNames = [...new Set(names.map((s) => s.trim()).filter(Boolean))];

  function openAdd() {
    setNames([""]);
    setError("");
    setAdding(true);
  }
  function setNameAt(i: number, v: string) {
    setNames((a) => a.map((x, idx) => (idx === i ? v : x)));
  }
  function addField() {
    setNames((a) => (a.length >= MAX_ADD ? a : [...a, ""]));
  }
  function removeField(i: number) {
    setNames((a) => (a.length <= 1 ? [""] : a.filter((_, idx) => idx !== i)));
  }

  async function submitAdd() {
    if (parsedNames.length === 0) return setError("ใส่ชื่อตัวละคร");
    setBusy(true);
    setError("");
    try {
      await addMembers(guild.id, parsedNames);
      setNames([""]);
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
            onClick={() => (adding ? setAdding(false) : openAdd())}
          >
            {adding ? "ปิด" : "+ เพิ่ม"}
          </button>
        )}
      </div>

      {canManage && adding && (
        <div className="panel-inset mb-3 p-3">
          <div className="mb-2 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
            {names.map((n, i) => (
              <div key={i} className="flex items-center gap-1">
                <span
                  className="text-ink-soft"
                  style={{ fontSize: 14, width: 22, textAlign: "right" }}
                >
                  {i + 1}
                </span>
                <input
                  className="input-pixel"
                  style={{ flex: 1, minWidth: 0 }}
                  placeholder="ชื่อตัวละคร"
                  value={n}
                  maxLength={20}
                  autoFocus={i === names.length - 1}
                  onChange={(e) => setNameAt(i, e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      if (names.length < MAX_ADD) addField();
                      else submitAdd();
                    }
                  }}
                />
                {names.length > 1 && (
                  <button
                    className="badge"
                    style={{
                      cursor: "pointer",
                      background: "var(--red)",
                      color: "#fff",
                    }}
                    title="ลบช่องนี้"
                    onClick={() => removeField(i)}
                  >
                    ✕
                  </button>
                )}
              </div>
            ))}
          </div>
          <div className="mb-2 flex items-center gap-2">
            <button
              className="btn-pixel btn-ghost"
              disabled={names.length >= MAX_ADD}
              onClick={addField}
            >
              + เพิ่มช่อง
            </button>
            <span className="text-ink-soft" style={{ fontSize: 14 }}>
              {names.length}/{MAX_ADD}
            </span>
          </div>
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
