"use client";

import { useState } from "react";
import { createPortal } from "react-dom";
import { deletePoll, updatePoll } from "@/lib/api";
import { formatThaiDateTime } from "@/lib/datetime";
import type { GuildDetail, PublicPoll } from "@/lib/serialize";
import { OPTION_ACCENTS } from "./PollBoard";
import { ConfirmModal } from "./ConfirmModal";

// ตารางรวมทุกโพล (เปิด+ปิด) — คลิกแถวเปิด modal ดูรายละเอียดย้อนหลัง
export function PollTable({
  guild,
  canManage,
  onChanged,
}: {
  guild: GuildDetail;
  canManage: boolean;
  onChanged: () => void | Promise<void>;
}) {
  const [selected, setSelected] = useState<PublicPoll | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<PublicPoll | null>(null);
  const [working, setWorking] = useState(false);
  const [error, setError] = useState("");

  const polls = guild.polls; // เรียงใหม่→เก่าแล้วจาก serialize

  async function run(fn: () => Promise<unknown>) {
    if (working) return;
    setWorking(true);
    setError("");
    try {
      await fn();
      await onChanged();
    } catch (e) {
      setError(e instanceof Error ? e.message : "เกิดข้อผิดพลาด");
    } finally {
      setWorking(false);
    }
  }

  // อ่านสถานะล่าสุดของโพลที่เลือกจาก guild (หลัง refresh) — ถ้าถูกลบก็ปิด modal
  const selectedPoll = selected
    ? (guild.polls.find((p) => p.id === selected.id) ?? null)
    : null;

  if (polls.length === 0) return null;

  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-orange">🗂 ประวัติโพลทั้งหมด</h2>

      {error && <div className="panel p-3 text-red">⚠ {error}</div>}

      <div className="panel" style={{ overflowX: "auto", padding: 4 }}>
        <table className="poll-table">
          <thead>
            <tr>
              <th style={{ textAlign: "left" }}>คำถาม</th>
              <th>สถานะ</th>
              <th>ผลโหวต</th>
              <th>สร้าง</th>
              <th>ปิดเมื่อ</th>
            </tr>
          </thead>
          <tbody>
            {polls.map((p) => (
              <tr
                key={p.id}
                className="poll-row"
                onClick={() => setSelected(p)}
              >
                <td style={{ textAlign: "left", fontWeight: 600 }}>
                  {p.question}
                </td>
                <td style={{ whiteSpace: "nowrap" }}>
                  {p.closed ? (
                    <span className="badge">🔒 ปิด</span>
                  ) : (
                    <span
                      className="badge"
                      style={{ background: "var(--green)", color: "#fff" }}
                    >
                      เปิดอยู่
                    </span>
                  )}
                </td>
                <td style={{ minWidth: 150 }}>
                  <div className="votebar-track" style={{ minWidth: 120 }}>
                    {p.options.map((opt, i) => {
                      const c = p.votes.filter(
                        (v) => v.optionId === opt.id,
                      ).length;
                      const pct =
                        p.votes.length > 0 ? (c / p.votes.length) * 100 : 0;
                      if (pct === 0) return null;
                      return (
                        <div
                          key={opt.id}
                          style={{
                            width: `${pct}%`,
                            background: OPTION_ACCENTS[i % OPTION_ACCENTS.length],
                          }}
                          title={`${opt.label} ${Math.round(pct)}% (${c})`}
                        />
                      );
                    })}
                  </div>
                  <div
                    className="text-ink-soft"
                    style={{ fontSize: 12, marginTop: 4 }}
                  >
                    {p.votes.length} โหวต
                  </div>
                </td>
                <td style={{ whiteSpace: "nowrap" }}>
                  {formatThaiDateTime(p.createdAt)}
                </td>
                <td style={{ whiteSpace: "nowrap" }}>
                  {p.closedAt ? formatThaiDateTime(p.closedAt) : "—"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* รายละเอียดโพล (read-only + จัดการสำหรับหัวกิลด์) */}
      {selectedPoll &&
        typeof document !== "undefined" &&
        createPortal(
          <PollDetailModal
            poll={selectedPoll}
            canManage={canManage}
            working={working}
            onToggleClosed={() =>
              run(() =>
                updatePoll(guild.id, selectedPoll.id, {
                  closed: !selectedPoll.closed,
                }),
              )
            }
            onAskDelete={() => setConfirmDelete(selectedPoll)}
            onClose={() => setSelected(null)}
          />,
          document.body,
        )}

      {confirmDelete &&
        typeof document !== "undefined" &&
        createPortal(
          <ConfirmModal
            open
            title="ลบโพล?"
            message={`ลบโพล “${confirmDelete.question}” และผลโหวตทั้งหมด — เลิกทำไม่ได้`}
            confirmLabel="ลบโพล"
            busy={working}
            onConfirm={() =>
              run(() => deletePoll(guild.id, confirmDelete.id)).then(() => {
                setConfirmDelete(null);
                setSelected(null);
              })
            }
            onCancel={() => setConfirmDelete(null)}
          />,
          document.body,
        )}
    </section>
  );
}

// ── modal รายละเอียดโพล (อ่านอย่างเดียว + ปุ่มจัดการของหัวกิลด์) ──
function PollDetailModal({
  poll,
  canManage,
  working,
  onToggleClosed,
  onAskDelete,
  onClose,
}: {
  poll: PublicPoll;
  canManage: boolean;
  working: boolean;
  onToggleClosed: () => void;
  onAskDelete: () => void;
  onClose: () => void;
}) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ background: "rgba(0,0,0,0.7)" }}
      onClick={onClose}
    >
      <div
        className="panel max-h-[85vh] w-full max-w-lg overflow-auto p-5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-2 flex items-start justify-between gap-2">
          <h3 className="min-w-0 flex-1 break-words text-orange">
            {poll.question}
          </h3>
          {poll.closed ? (
            <span className="badge shrink-0">🔒 ปิดแล้ว</span>
          ) : (
            <span
              className="badge shrink-0"
              style={{ background: "var(--green)", color: "#fff" }}
            >
              เปิดอยู่
            </span>
          )}
        </div>

        <div
          className="mb-4 flex flex-wrap gap-x-4 gap-y-1 text-ink-soft"
          style={{ fontSize: 13 }}
        >
          <span>🕐 สร้าง {formatThaiDateTime(poll.createdAt)}</span>
          {poll.closedAt && (
            <span>🔒 ปิด {formatThaiDateTime(poll.closedAt)}</span>
          )}
        </div>

        <div className="flex flex-col gap-3">
          {poll.options.map((opt, i) => {
            const votes = poll.votes.filter((v) => v.optionId === opt.id);
            const accent = OPTION_ACCENTS[i % OPTION_ACCENTS.length];
            const pct =
              poll.votes.length > 0
                ? Math.round((votes.length / poll.votes.length) * 100)
                : 0;
            return (
              <div
                key={opt.id}
                className="panel-inset p-3"
                style={{ borderTop: `3px solid ${accent}` }}
              >
                <div className="mb-2 flex items-center justify-between gap-2">
                  <span
                    className="min-w-0 break-words"
                    style={{ color: accent, fontWeight: 600 }}
                  >
                    {opt.label}
                  </span>
                  <span className="badge shrink-0">
                    {votes.length} คน · {pct}%
                  </span>
                </div>
                <div className="votebar-track mb-2">
                  <div
                    className="votebar-fill"
                    style={{ width: `${pct}%`, background: accent }}
                  />
                </div>
                {votes.length === 0 ? (
                  <p className="text-ink-soft" style={{ fontSize: 15 }}>
                    ยังไม่มีใคร
                  </p>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    {votes.map((v) => (
                      <span key={v.memberId} className="badge">
                        {v.ign}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-end gap-2">
          {canManage && (
            <>
              <button
                className="btn-pixel btn-ghost"
                onClick={onToggleClosed}
                disabled={working}
              >
                {poll.closed ? "🔓 เปิดรับโหวตใหม่" : "🔒 ปิดรับโหวต"}
              </button>
              <button
                className="btn-pixel btn-red"
                onClick={onAskDelete}
                disabled={working}
              >
                ✕ ลบโพล
              </button>
            </>
          )}
          <button className="btn-pixel btn-ghost" onClick={onClose}>
            ปิด
          </button>
        </div>
      </div>
    </div>
  );
}
