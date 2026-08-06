"use client";
/* eslint-disable @next/next/no-img-element */

import { useState } from "react";
import {
  addMembers,
  deleteKick,
  fetchKicks,
  removeMember,
  renameMembers,
} from "@/lib/api";
import { formatThaiDateTime } from "@/lib/datetime";
import { BOSSES, BOSS_ICON } from "@/lib/game";
import type { GuildDetail, PublicKickLog } from "@/lib/serialize";
import { BossTags } from "./BossTags";
import { ConfirmModal } from "./ConfirmModal";
import { Mushroom } from "./Mushroom";

const MAX_ADD = 40; // เพิ่มได้สูงสุดกี่ช่องต่อครั้ง
const MEMBER_PREVIEW = 10; // แสดงกี่รายชื่อก่อนกด "ดูทั้งหมด"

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
  const [kickReason, setKickReason] = useState("");

  // ── ประวัติการเตะ (เฉพาะหัวกิลด์) ──
  const [showKicks, setShowKicks] = useState(false);
  const [kicks, setKicks] = useState<PublicKickLog[] | null>(null);
  const [loadingKicks, setLoadingKicks] = useState(false);
  const [kickHistError, setKickHistError] = useState("");

  // ── โหมดแก้ชื่อ/บอส + จัดลำดับสมาชิก (draft หลายคน บันทึกทีเดียว) ──
  const [editMode, setEditMode] = useState(false);
  const [nameDraft, setNameDraft] = useState<Record<string, string>>({});
  const [bossDraft, setBossDraft] = useState<Record<string, string[]>>({});
  const [orderDraft, setOrderDraft] = useState<string[]>([]); // ลำดับ id
  const [dragIdx, setDragIdx] = useState<number | null>(null);
  const [savingNames, setSavingNames] = useState(false);
  const [nameError, setNameError] = useState("");

  // ค้นหา/ไฮไลต์สมาชิก
  const [search, setSearch] = useState("");
  const searchQ = search.trim().toLowerCase();

  // แสดงรายชื่อแค่ MEMBER_PREVIEW คนก่อน จนกว่าจะกดดูทั้งหมด
  const [showAll, setShowAll] = useState(false);

  const byId = new Map(guild.members.map((m) => [m.id, m]));

  function enterEdit() {
    setNameError("");
    setAdding(false);
    setNameDraft(Object.fromEntries(guild.members.map((m) => [m.id, m.ign])));
    setBossDraft(
      Object.fromEntries(guild.members.map((m) => [m.id, [...m.bosses]])),
    );
    setOrderDraft(guild.members.map((m) => m.id));
    setEditMode(true);
  }

  // ลากสลับตำแหน่งใน orderDraft
  function swapOrder(i: number, j: number) {
    if (i === j) return;
    setOrderDraft((a) => {
      const n = [...a];
      [n[i], n[j]] = [n[j], n[i]];
      return n;
    });
  }

  // toggle บอสของสมาชิกใน draft
  function toggleBoss(memberId: string, boss: string) {
    setBossDraft((d) => {
      const cur = d[memberId] ?? [];
      const next = cur.includes(boss)
        ? cur.filter((b) => b !== boss)
        : [...cur, boss];
      return { ...d, [memberId]: next };
    });
  }

  // สมาชิกที่ชื่อ หรือ บอส ถูกแก้ → ส่งทั้ง ign + bosses
  const memberUpdates = guild.members
    .filter((m) => {
      const name = (nameDraft[m.id] ?? "").trim();
      const nameChanged = name !== "" && name !== m.ign;
      const bossChanged =
        (bossDraft[m.id] ?? []).slice().sort().join(",") !==
        [...m.bosses].sort().join(",");
      return nameChanged || bossChanged;
    })
    .map((m) => ({
      id: m.id,
      ign: (nameDraft[m.id] ?? "").trim() || m.ign,
      bosses: bossDraft[m.id] ?? [],
    }));
  const orderChanged =
    orderDraft.join(",") !== guild.members.map((m) => m.id).join(",");

  // รายชื่อที่แสดง — โหมดแก้ไขใช้ลำดับ draft, ปกติใช้ลำดับจาก server
  const displayMembers = editMode
    ? orderDraft
        .map((id) => byId.get(id))
        .filter((m): m is (typeof guild.members)[number] => !!m)
    : guild.members;

  // จำกัดพรีวิวเฉพาะมุมมองปกติ — โหมดแก้ไข/ค้นหา ต้องเห็นครบทุกคน
  const limited = !editMode && !searchQ && !showAll;
  const shownMembers = limited
    ? displayMembers.slice(0, MEMBER_PREVIEW)
    : displayMembers;

  async function saveNames() {
    if (memberUpdates.length === 0 && !orderChanged) {
      setEditMode(false);
      return;
    }
    setSavingNames(true);
    setNameError("");
    try {
      await renameMembers(
        guild.id,
        memberUpdates,
        orderChanged ? orderDraft : [],
      );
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
    if (!kickTarget || !kickReason.trim()) return;
    setKicking(true);
    setKickError("");
    try {
      await removeMember(guild.id, kickTarget.id, kickReason.trim());
      setKickTarget(null);
      setKickReason("");
      if (showKicks) loadKicks(); // รีเฟรชประวัติถ้ากำลังเปิดดู
      onChanged();
    } catch (e) {
      setKickError(e instanceof Error ? e.message : "ลบไม่สำเร็จ");
    } finally {
      setKicking(false);
    }
  }

  // โหลดประวัติการเตะ (lazy)
  async function loadKicks() {
    setLoadingKicks(true);
    setKickHistError("");
    try {
      setKicks(await fetchKicks(guild.id));
    } catch (e) {
      setKickHistError(e instanceof Error ? e.message : "โหลดประวัติไม่สำเร็จ");
    } finally {
      setLoadingKicks(false);
    }
  }

  function toggleKicks() {
    const next = !showKicks;
    setShowKicks(next);
    if (next && kicks === null) loadKicks();
  }

  async function removeKickLog(kickId: string) {
    try {
      await deleteKick(guild.id, kickId);
      setKicks((cur) => (cur ? cur.filter((k) => k.id !== kickId) : cur));
    } catch (e) {
      setKickHistError(e instanceof Error ? e.message : "ลบไม่สำเร็จ");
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
            ✏️ แก้ชื่อ · 🖐 ลากสลับตำแหน่งได้ — กดบันทึกเมื่อเสร็จ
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
              : memberUpdates.length > 0 || orderChanged
                ? "💾 บันทึก"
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

      {!editMode && guild.members.length > 0 && (
        <div className="mb-3 flex items-center gap-2">
          <span style={{ fontSize: 18 }}>🔍</span>
          <input
            className="input-pixel"
            style={{ flex: 1, minWidth: 0 }}
            placeholder="ค้นหาชื่อสมาชิก — ไฮไลต์ให้เห็น"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          {search && (
            <button
              className="btn-pixel btn-ghost"
              onClick={() => setSearch("")}
            >
              ✕ ล้าง
            </button>
          )}
        </div>
      )}

      <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
        {shownMembers.map((m, i) => {
          const hl = !editMode && !!searchQ && m.ign.toLowerCase().includes(searchQ);
          return (
            <li
              key={m.id}
              className="slot"
              style={{
                flexDirection: "column",
                alignItems: "stretch",
                gap: 5,
                borderStyle: "solid",
                ...(editMode && dragIdx === i
                  ? { borderColor: "var(--orange)" }
                  : null),
                ...(hl
                  ? {
                      background: "var(--gold)",
                      borderColor: "var(--orange)",
                      boxShadow: "0 0 0 2px var(--orange)",
                    }
                  : null),
              }}
              onDragOver={(e) => editMode && e.preventDefault()}
              onDrop={(e) => {
                if (!editMode || dragIdx === null) return;
                e.preventDefault();
                swapOrder(dragIdx, i);
                setDragIdx(null);
              }}
            >
              {/* แถวบน: handle + ไอคอน + ชื่อ + เตะ */}
              <div className="flex min-w-0 items-center gap-2">
                {editMode && (
                  <span
                    className="text-ink-soft"
                    style={{ fontSize: 16, cursor: "grab" }}
                    title="ลากเพื่อสลับตำแหน่ง"
                    draggable
                    onDragStart={() => setDragIdx(i)}
                    onDragEnd={() => setDragIdx(null)}
                  >
                    ⠿
                  </span>
                )}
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
                    style={{
                      fontSize: 19,
                      color: hl ? "var(--wood)" : undefined,
                      fontWeight: hl ? 700 : undefined,
                    }}
                  >
                    {hl ? "⭐ " : ""}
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
              </div>

              {/* แถวล่าง: บอสของสมาชิก (โหมดแก้ไข = กดเลือกบอส) */}
              {editMode ? (
                <div className="flex flex-wrap gap-1 pl-1">
                  {BOSSES.map((b) => {
                    const on = (bossDraft[m.id] ?? []).includes(b);
                    return (
                      <button
                        key={b}
                        type="button"
                        title={b}
                        onClick={() => toggleBoss(m.id, b)}
                        style={{
                          padding: 0,
                          border: "none",
                          background: "none",
                          cursor: "pointer",
                          lineHeight: 0,
                          opacity: on ? 1 : 0.3,
                        }}
                      >
                        {BOSS_ICON[b] ? (
                          <img
                            src={BOSS_ICON[b]}
                            alt={b}
                            style={{
                              width: 26,
                              height: 26,
                              borderRadius: 6,
                              objectFit: "cover",
                              objectPosition: "top",
                              outline: on ? "2px solid var(--orange)" : "none",
                            }}
                          />
                        ) : (
                          <span className="badge" style={{ fontSize: 11 }}>
                            {b}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              ) : (
                m.bosses.length > 0 && (
                  <div className="pl-1">
                    <BossTags bosses={m.bosses} size={18} />
                  </div>
                )
              )}
            </li>
          );
        })}
      </ul>

      {/* ปุ่มดูทั้งหมด / ย่อ — เฉพาะมุมมองปกติที่มีคนเกินพรีวิว */}
      {!editMode && !searchQ && displayMembers.length > MEMBER_PREVIEW && (
        <button
          className="btn-pixel btn-ghost mt-3 w-full"
          onClick={() => setShowAll((v) => !v)}
        >
          {showAll
            ? "▲ ย่อรายชื่อ"
            : `▼ ดูทั้งหมด (${displayMembers.length} คน)`}
        </button>
      )}

      {/* ประวัติการเตะ — เฉพาะหัวกิลด์/admin */}
      {canManage && (
        <div className="mt-4 border-t-2 border-dashed border-wood-soft pt-3">
          <button className="btn-pixel btn-ghost" onClick={toggleKicks}>
            {showKicks ? "▲ ซ่อนประวัติการเตะ" : "📋 ประวัติการเตะ"}
          </button>
          {showKicks && (
            <div className="mt-3">
              {kickHistError && (
                <div className="panel mb-2 p-3 text-red">⚠ {kickHistError}</div>
              )}
              {loadingKicks ? (
                <p className="text-ink-soft">
                  <span className="blink">โหลด...</span>
                </p>
              ) : !kicks || kicks.length === 0 ? (
                <p className="text-ink-soft">ยังไม่มีประวัติการเตะ</p>
              ) : (
                <div
                  className="panel"
                  style={{ overflowX: "auto", padding: 4 }}
                >
                  <table className="poll-table">
                    <thead>
                      <tr>
                        <th style={{ textAlign: "left" }}>ชื่อ</th>
                        <th style={{ textAlign: "left" }}>เหตุผล</th>
                        <th>ถูกเตะเมื่อ</th>
                        <th>ลบ</th>
                      </tr>
                    </thead>
                    <tbody>
                      {kicks.map((k) => (
                        <tr key={k.id}>
                          <td style={{ textAlign: "left", fontWeight: 600 }}>
                            {k.ign}
                          </td>
                          <td
                            style={{
                              textAlign: "left",
                              whiteSpace: "normal",
                            }}
                          >
                            {k.reason}
                          </td>
                          <td style={{ whiteSpace: "nowrap" }}>
                            {formatThaiDateTime(k.kickedAt)}
                          </td>
                          <td>
                            <button
                              className="badge"
                              style={{
                                cursor: "pointer",
                                background: "var(--red)",
                                color: "#fff",
                              }}
                              onClick={() => removeKickLog(k.id)}
                              title="ลบรายการ"
                            >
                              ✕
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      <ConfirmModal
        open={!!kickTarget}
        title="เตะสมาชิก"
        message={
          <div className="flex flex-col gap-2">
            <span>เตะ {kickTarget?.ign ?? ""} ออกจากกิลด์?</span>
            <input
              className="input-pixel"
              style={{ width: "100%" }}
              placeholder="เหตุผลไล่ออก (บังคับ)"
              value={kickReason}
              maxLength={300}
              autoFocus
              onChange={(e) => setKickReason(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && kickReason.trim()) doKick();
              }}
            />
          </div>
        }
        confirmLabel="เตะออก"
        confirmClass="btn-red"
        busy={kicking}
        confirmDisabled={!kickReason.trim()}
        error={kickError}
        onConfirm={doKick}
        onCancel={() => {
          setKickTarget(null);
          setKickReason("");
        }}
      />
    </section>
  );
}
