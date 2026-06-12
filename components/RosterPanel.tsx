"use client";

import { useState } from "react";
import { addMembers, removeMember, renameMembers } from "@/lib/api";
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

  // ── โหมดแก้ชื่อสมาชิก (draft หลายคน บันทึกทีเดียว) ──
  const [editMode, setEditMode] = useState(false);
  const [nameDraft, setNameDraft] = useState<Record<string, string>>({});
  const [savingNames, setSavingNames] = useState(false);
  const [nameError, setNameError] = useState("");

  function enterEdit() {
    setNameError("");
    setAdding(false);
    setNameDraft(Object.fromEntries(guild.members.map((m) => [m.id, m.ign])));
    setEditMode(true);
  }
  // สมาชิกที่ชื่อถูกแก้ (ไม่ว่าง และต่างจากเดิม)
  const nameUpdates = guild.members
    .filter((m) => {
      const v = (nameDraft[m.id] ?? "").trim();
      return v && v !== m.ign;
    })
    .map((m) => ({ id: m.id, ign: nameDraft[m.id].trim() }));

  async function saveNames() {
    if (nameUpdates.length === 0) {
      setEditMode(false);
      return;
    }
    setSavingNames(true);
    setNameError("");
    try {
      await renameMembers(guild.id, nameUpdates);
      setEditMode(false);
      onChanged();
    } catch (e) {
      setNameError(e instanceof Error ? e.message : "บันทึกไม่สำเร็จ");
    } finally {
      setSavingNames(false);
    }
  }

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
          <span className="flex gap-2">
            {guild.members.length > 0 && (
              <button
                className="btn-pixel btn-ghost"
                onClick={() => (editMode ? setEditMode(false) : enterEdit())}
              >
                {editMode ? "ยกเลิก" : "✏️ แก้ชื่อ"}
              </button>
            )}
            {!editMode && (
              <button
                className="btn-pixel btn-green"
                onClick={() => (adding ? setAdding(false) : openAdd())}
              >
                {adding ? "ปิด" : "+ เพิ่ม"}
              </button>
            )}
          </span>
        )}
      </div>

      {/* แถบบันทึกตอนแก้ชื่อ */}
      {editMode && (
        <div
          className="panel-inset mb-3 flex flex-wrap items-center gap-2 p-2"
          style={{ borderColor: "var(--orange)" }}
        >
          <span className="text-ink" style={{ fontSize: 15 }}>
            ✏️ แก้ชื่อสมาชิก — กดบันทึกเมื่อเสร็จ
          </span>
          {nameError && (
            <span className="text-red" style={{ fontSize: 14 }}>
              ⚠ {nameError}
            </span>
          )}
          <button
            className="btn-pixel btn-green ml-auto"
            style={{ padding: "6px 12px", fontSize: "0.9rem" }}
            disabled={savingNames}
            onClick={saveNames}
          >
            {savingNames
              ? "กำลังบันทึก..."
              : nameUpdates.length > 0
                ? `💾 บันทึก ${nameUpdates.length} ชื่อ`
                : "เสร็จ"}
          </button>
        </div>
      )}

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

      <ul className="grid grid-cols-2 gap-2 lg:grid-cols-4">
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
              {editMode ? (
                <input
                  className="input-pixel"
                  style={{
                    flex: 1,
                    minWidth: 0,
                    fontSize: 17,
                    padding: "3px 8px",
                  }}
                  value={nameDraft[m.id] ?? m.ign}
                  maxLength={20}
                  onChange={(e) =>
                    setNameDraft((d) => ({ ...d, [m.id]: e.target.value }))
                  }
                />
              ) : (
                <span
                  className="min-w-0 flex-1 truncate"
                  style={{ fontSize: 19 }}
                >
                  {m.ign}
                </span>
              )}
              {!editMode && canManage && m.role !== "leader" && (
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
