"use client";

import { useMemo, useState } from "react";
import { createPortal } from "react-dom";
import {
  createPoll,
  deletePoll,
  updatePoll,
  votePoll,
  votePollMany,
} from "@/lib/api";
import { formatThaiDateTime } from "@/lib/datetime";
import type { GuildDetail, PublicPoll } from "@/lib/serialize";
import { BossTags } from "./BossTags";
import { ConfirmModal } from "./ConfirmModal";
import { Mushroom } from "./Mushroom";

// สีประจำตัวเลือก — วนตาม index เพื่อให้แต่ละคอลัมน์แยกกันชัด (ใช้ร่วมกับ PollTable)
export const OPTION_ACCENTS = [
  "var(--green)",
  "var(--red)",
  "var(--blue)",
  "var(--purple)",
  "var(--teal)",
  "var(--gold)",
  "var(--orange)",
];
const MAX_OPTIONS = 10;
const MAX_VISIBLE_VOTES = 4; // แสดงชื่อในการ์ดสูงสุด 4 คน ที่เหลือกด "ดูทั้งหมด"

// modal เลือกชื่อสมาชิกลงตัวเลือกหนึ่ง
type Picking = { pollId: string; optionId: string };
// ชื่อที่รอยืนยันถอน / modal ดูรายชื่อทั้งหมด (optionId = null คือ "ยังไม่โหวต")
type RemoveTarget = { pollId: string; memberId: string; ign: string };
type ShowAll = { pollId: string; optionId: string | null };

// chip ชื่อผู้โหวต + ปุ่มถอน (ใช้ทั้งในการ์ดและ modal)
function VoteChip({
  ign,
  removable,
  working,
  onRemove,
}: {
  ign: string;
  removable: boolean;
  working: boolean;
  onRemove: () => void;
}) {
  return (
    <span
      className="badge"
      style={{ display: "inline-flex", alignItems: "center", gap: 4 }}
    >
      {ign}
      {removable && (
        <button
          onClick={onRemove}
          disabled={working}
          aria-label={`เอา ${ign} ออก`}
          style={{
            marginLeft: 2,
            lineHeight: 1,
            fontSize: 14,
            opacity: 0.7,
            cursor: "pointer",
          }}
        >
          ✕
        </button>
      )}
    </span>
  );
}

export function PollBoard({
  guild,
  canManage,
  canContribute,
  onChanged,
  activeOnly = false,
  canCreate = false,
}: {
  guild: GuildDetail;
  canManage: boolean;
  canContribute: boolean;
  onChanged: () => void | Promise<void>;
  // activeOnly = แสดงเฉพาะโพลที่ยังเปิดอยู่ (โหวต/ปิด/ลบยังทำได้)
  activeOnly?: boolean;
  // canCreate = แสดงปุ่ม "+ ตั้งโพล" (เฉพาะหน้าโพลเต็ม · หน้าเมนูไม่ต้อง)
  canCreate?: boolean;
}) {
  const [working, setWorking] = useState(false);
  const [error, setError] = useState("");

  // ตั้งโพลใหม่ — คำถาม + ตัวเลือก (เริ่ม 2 ช่องว่าง)
  const [creating, setCreating] = useState(false);
  const [question, setQuestion] = useState("");
  const [options, setOptions] = useState<string[]>(["", ""]);

  // เลือกชื่อลงตัวเลือก + ค้นหา
  const [picking, setPicking] = useState<Picking | null>(null);
  const [pickQuery, setPickQuery] = useState("");

  // เมนู ⋯ ต่อโพล + ยืนยันลบ
  const [menuFor, setMenuFor] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<PublicPoll | null>(null);
  // ยืนยันถอนชื่อ + modal ดูรายชื่อทั้งหมด
  const [confirmRemove, setConfirmRemove] = useState<RemoveTarget | null>(null);
  const [showAll, setShowAll] = useState<ShowAll | null>(null);

  // โหมดเมนูแสดงเฉพาะโพลที่ยังไม่ปิด
  const polls = activeOnly
    ? guild.polls.filter((p) => !p.closed)
    : guild.polls;

  // action wrapper — จับ error โชว์ในพาเนล + refresh หลังเสร็จ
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

  function resetCreate() {
    setCreating(false);
    setQuestion("");
    setOptions(["", ""]);
  }

  const cleanOptions = options.map((o) => o.trim()).filter(Boolean);
  const canSubmit = question.trim() !== "" && cleanOptions.length >= 2;

  async function submitCreate() {
    if (!canSubmit) return;
    await run(() => createPoll(guild.id, question.trim(), cleanOptions));
    resetCreate();
  }

  // ── ไม่มีโพลให้แสดง → ซ่อนทั้งบล็อก (ยกเว้นหัวกิลด์ที่ตั้งโพลได้) ──
  if (polls.length === 0 && !(canManage && canCreate)) return null;

  return (
    <section className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-orange">
          {activeOnly ? "📊 โพลที่เปิดอยู่" : "📊 โพลนัดหมาย"}
        </h2>
        {canManage && !creating && canCreate && (
          <button
            className="btn-pixel btn-green"
            onClick={() => {
              setCreating(true);
              setError("");
            }}
          >
            + ตั้งโพล
          </button>
        )}
      </div>

      {error && <div className="panel p-3 text-red">⚠ {error}</div>}

      {/* กล่องตั้งโพลใหม่ — คำถาม + ตัวเลือกกำหนดเอง */}
      {canManage && creating && (
        <div className="panel flex flex-col gap-3 p-4">
          <input
            className="input-pixel"
            style={{ width: "100%" }}
            placeholder="พิมพ์คำถาม เช่น ลงบอส VHilla รอบพิเศษ 22:00 ใครสะดวกบ้าง"
            value={question}
            autoFocus
            maxLength={200}
            onChange={(e) => setQuestion(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Escape") resetCreate();
            }}
          />

          <div className="flex flex-col gap-2">
            <span className="text-ink-soft" style={{ fontSize: 15 }}>
              ตัวเลือก (อย่างน้อย 2)
            </span>
            {options.map((opt, i) => (
              <div key={i} className="flex items-center gap-2">
                <span
                  aria-hidden
                  style={{
                    width: 12,
                    height: 12,
                    borderRadius: 999,
                    background: OPTION_ACCENTS[i % OPTION_ACCENTS.length],
                    flexShrink: 0,
                  }}
                />
                <input
                  className="input-pixel"
                  style={{ width: "100%" }}
                  placeholder={`ตัวเลือกที่ ${i + 1}`}
                  value={opt}
                  maxLength={60}
                  onChange={(e) => {
                    const next = [...options];
                    next[i] = e.target.value;
                    setOptions(next);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Escape") resetCreate();
                  }}
                />
                {options.length > 2 && (
                  <button
                    className="btn-pixel btn-ghost"
                    style={{ padding: "4px 10px" }}
                    aria-label={`ลบตัวเลือกที่ ${i + 1}`}
                    onClick={() =>
                      setOptions(options.filter((_, j) => j !== i))
                    }
                  >
                    ✕
                  </button>
                )}
              </div>
            ))}
            {options.length < MAX_OPTIONS && (
              <button
                className="btn-pixel btn-ghost"
                style={{ alignSelf: "flex-start", fontSize: 15, padding: "4px 12px" }}
                onClick={() => setOptions([...options, ""])}
              >
                + เพิ่มตัวเลือก
              </button>
            )}
          </div>

          <div className="flex justify-end gap-2">
            <button
              className="btn-pixel btn-ghost"
              onClick={resetCreate}
              disabled={working}
            >
              ยกเลิก
            </button>
            <button
              className="btn-pixel btn-green"
              onClick={submitCreate}
              disabled={working || !canSubmit}
            >
              ตั้งโพล
            </button>
          </div>
        </div>
      )}

      {polls.length === 0 && canManage && !creating && (
        <div className="panel p-6 text-center text-ink-soft">
          ยังไม่มีโพล — กด “+ ตั้งโพล” เพื่อสอบถามสมาชิก
        </div>
      )}

      {polls.map((poll) => (
        <PollCard
          key={poll.id}
          poll={poll}
          members={guild.members}
          canManage={canManage}
          canContribute={canContribute}
          working={working}
          menuOpen={menuFor === poll.id}
          onToggleMenu={() =>
            setMenuFor((cur) => (cur === poll.id ? null : poll.id))
          }
          onCloseMenu={() => setMenuFor(null)}
          onToggleClosed={() => {
            setMenuFor(null);
            run(() => updatePoll(guild.id, poll.id, { closed: !poll.closed }));
          }}
          onAskDelete={() => {
            setMenuFor(null);
            setConfirmDelete(poll);
          }}
          onAdd={(optionId) => {
            setPicking({ pollId: poll.id, optionId });
            setPickQuery("");
          }}
          onRemove={(memberId, ign) =>
            setConfirmRemove({ pollId: poll.id, memberId, ign })
          }
          onShowAll={(optionId) => setShowAll({ pollId: poll.id, optionId })}
          onShowNotVoted={() =>
            setShowAll({ pollId: poll.id, optionId: null })
          }
        />
      ))}

      {/* เลือกชื่อลงตัวเลือก (portal — เปิดจากการคลิกเท่านั้น จึงปลอดภัยกับ SSR) */}
      {picking &&
        typeof document !== "undefined" &&
        createPortal(
          <MemberPicker
            guild={guild}
            picking={picking}
            query={pickQuery}
            setQuery={setPickQuery}
            working={working}
            onConfirm={(memberIds) =>
              run(() =>
                votePollMany(
                  guild.id,
                  picking.pollId,
                  memberIds,
                  picking.optionId,
                ),
              ).then(() => setPicking(null))
            }
            onClose={() => setPicking(null)}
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
              run(() => deletePoll(guild.id, confirmDelete.id)).then(() =>
                setConfirmDelete(null),
              )
            }
            onCancel={() => setConfirmDelete(null)}
          />,
          document.body,
        )}

      {/* ดูรายชื่อทั้งหมด — ตัวเลือก หรือ "ยังไม่โหวต" (popup) */}
      {showAll &&
        typeof document !== "undefined" &&
        (() => {
          const p = guild.polls.find((x) => x.id === showAll.pollId);
          if (!p) return null;

          // "ยังไม่โหวต" — read-only
          if (showAll.optionId === null) {
            const votedIds = new Set(p.votes.map((v) => v.memberId));
            const notVoted = guild.members
              .filter((m) => !votedIds.has(m.id))
              .map((m) => ({ memberId: m.id, ign: m.ign, optionId: "" }));
            return createPortal(
              <VotesModal
                label="ยังไม่โหวต"
                votes={notVoted}
                editable={false}
                working={working}
                onRemove={() => {}}
                onClose={() => setShowAll(null)}
              />,
              document.body,
            );
          }

          const opt = p.options.find((o) => o.id === showAll.optionId);
          if (!opt) return null;
          return createPortal(
            <VotesModal
              label={opt.label}
              votes={p.votes.filter((v) => v.optionId === showAll.optionId)}
              editable={canContribute && !p.closed}
              working={working}
              onRemove={(memberId, ign) =>
                setConfirmRemove({ pollId: p.id, memberId, ign })
              }
              onClose={() => setShowAll(null)}
            />,
            document.body,
          );
        })()}

      {/* ยืนยันถอนชื่อ (ซ้อนบน modal ดูทั้งหมดได้) */}
      {confirmRemove &&
        typeof document !== "undefined" &&
        createPortal(
          <ConfirmModal
            open
            title="เอาชื่อออก?"
            message={`เอา “${confirmRemove.ign}” ออกจากโพล?`}
            confirmLabel="เอาออก"
            busy={working}
            onConfirm={() =>
              run(() =>
                votePoll(
                  guild.id,
                  confirmRemove.pollId,
                  confirmRemove.memberId,
                  "none",
                ),
              ).then(() => setConfirmRemove(null))
            }
            onCancel={() => setConfirmRemove(null)}
          />,
          document.body,
        )}
    </section>
  );
}

// ── การ์ดโพลหนึ่งใบ ──────────────────────────────────────────
function PollCard({
  poll,
  members,
  canManage,
  canContribute,
  working,
  menuOpen,
  onToggleMenu,
  onCloseMenu,
  onToggleClosed,
  onAskDelete,
  onAdd,
  onRemove,
  onShowAll,
  onShowNotVoted,
}: {
  poll: PublicPoll;
  members: GuildDetail["members"];
  canManage: boolean;
  canContribute: boolean;
  working: boolean;
  menuOpen: boolean;
  onToggleMenu: () => void;
  onCloseMenu: () => void;
  onToggleClosed: () => void;
  onAskDelete: () => void;
  onAdd: (optionId: string) => void;
  onRemove: (memberId: string, ign: string) => void;
  onShowAll: (optionId: string) => void;
  onShowNotVoted: () => void;
}) {
  // ถอน/เพิ่มชื่อได้เมื่อมีสิทธิ์ร่วม + โพลยังเปิดรับ
  const editable = canContribute && !poll.closed;
  // สมาชิกที่ยังไม่โหวต (ไม่มีชื่อในตัวเลือกใดเลย)
  const votedIds = new Set(poll.votes.map((v) => v.memberId));
  const notVoted = members.filter((m) => !votedIds.has(m.id));
  const notVotedShown = notVoted.slice(0, MAX_VISIBLE_VOTES);
  const notVotedHidden = notVoted.length - notVotedShown.length;

  return (
    <div className="panel p-4" style={poll.closed ? { opacity: 0.75 } : undefined}>
      <div className="mb-3 flex items-start justify-between gap-2">
        <h3 className="min-w-0 flex-1 break-words">{poll.question}</h3>
        <div className="flex shrink-0 items-center gap-2">
          {poll.closed && <span className="badge">🔒 ปิดรับโหวต</span>}
          {canManage && (
            <div style={{ position: "relative" }}>
              <button
                className="btn-pixel btn-ghost"
                style={{ padding: "2px 10px" }}
                onClick={onToggleMenu}
                aria-label="เมนูโพล"
              >
                ⋯
              </button>
              {menuOpen && (
                <>
                  {/* ชั้นจับคลิกนอกเมนูเพื่อปิด */}
                  <div className="fixed inset-0 z-40" onClick={onCloseMenu} />
                  <div
                    className="panel z-50 p-1"
                    style={{
                      position: "absolute",
                      top: "calc(100% + 4px)",
                      right: 0,
                      minWidth: 160,
                    }}
                  >
                    <button
                      className="btn-pixel btn-ghost"
                      style={{ width: "100%", justifyContent: "flex-start" }}
                      onClick={onToggleClosed}
                      disabled={working}
                    >
                      {poll.closed ? "🔓 เปิดรับโหวตใหม่" : "🔒 ปิดรับโหวต"}
                    </button>
                    <button
                      className="btn-pixel btn-ghost text-red"
                      style={{ width: "100%", justifyContent: "flex-start" }}
                      onClick={onAskDelete}
                      disabled={working}
                    >
                      ✕ ลบโพล
                    </button>
                  </div>
                </>
              )}
            </div>
          )}
        </div>
      </div>

      {/* เวลาสร้าง + เวลาที่กดปิด */}
      <div
        className="mb-3 flex flex-wrap gap-x-4 gap-y-1 text-ink-soft"
        style={{ fontSize: 13 }}
      >
        <span>🕐 สร้าง {formatThaiDateTime(poll.createdAt)}</span>
        {poll.closed && poll.closedAt && (
          <span>🔒 ปิด {formatThaiDateTime(poll.closedAt)}</span>
        )}
      </div>

      <div
        className="grid gap-3"
        style={{
          gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 220px), 1fr))",
        }}
      >
        {poll.options.map((opt, i) => (
          <OptionColumn
            key={opt.id}
            label={opt.label}
            accent={OPTION_ACCENTS[i % OPTION_ACCENTS.length]}
            votes={poll.votes.filter((v) => v.optionId === opt.id)}
            total={poll.votes.length}
            editable={editable}
            working={working}
            onAdd={() => onAdd(opt.id)}
            onRemove={onRemove}
            onShowAll={() => onShowAll(opt.id)}
          />
        ))}
      </div>

      {/* สมาชิกที่ยังไม่โหวต */}
      {notVoted.length > 0 && (
        <div className="mt-3 border-t-2 border-dashed border-wood-soft pt-3">
          <div className="mb-2 flex items-center gap-2 text-ink-soft">
            <span style={{ fontWeight: 600 }}>⬜ ยังไม่โหวต</span>
            <span className="badge">{notVoted.length} คน</span>
          </div>
          <div className="flex flex-wrap gap-2">
            {notVotedShown.map((m) => (
              <VoteChip
                key={m.id}
                ign={m.ign}
                removable={false}
                working={working}
                onRemove={() => {}}
              />
            ))}
            {notVotedHidden > 0 && (
              <button
                className="badge"
                style={{ cursor: "pointer" }}
                onClick={onShowNotVoted}
              >
                +{notVotedHidden} ดูทั้งหมด
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

// ── คอลัมน์หนึ่งตัวเลือก ──────────────────────────────────────
function OptionColumn({
  label,
  accent,
  votes,
  total,
  editable,
  working,
  onAdd,
  onRemove,
  onShowAll,
}: {
  label: string;
  accent: string;
  votes: PublicPoll["votes"];
  total: number;
  editable: boolean;
  working: boolean;
  onAdd: () => void;
  onRemove: (memberId: string, ign: string) => void;
  onShowAll: () => void;
}) {
  const pct = total > 0 ? Math.round((votes.length / total) * 100) : 0;
  const shown = votes.slice(0, MAX_VISIBLE_VOTES);
  const hidden = votes.length - shown.length;
  return (
    <div className="panel-inset p-3" style={{ borderTop: `3px solid ${accent}` }}>
      <div className="mb-2 flex items-center justify-between gap-2">
        <span
          className="min-w-0 break-words"
          style={{ color: accent, fontWeight: 600 }}
        >
          {label}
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
          {shown.map((v) => (
            <VoteChip
              key={v.memberId}
              ign={v.ign}
              removable={editable}
              working={working}
              onRemove={() => onRemove(v.memberId, v.ign)}
            />
          ))}
          {hidden > 0 && (
            <button
              className="badge"
              style={{ cursor: "pointer" }}
              onClick={onShowAll}
            >
              +{hidden} ดูทั้งหมด
            </button>
          )}
        </div>
      )}
      {editable && (
        <button
          className="btn-pixel btn-ghost mt-3"
          style={{ fontSize: 15, padding: "4px 12px" }}
          onClick={onAdd}
          disabled={working}
        >
          + เพิ่มโหวตชื่อ
        </button>
      )}
    </div>
  );
}

// ── modal ดูรายชื่อผู้โหวตทั้งหมดของตัวเลือก ────────────────────
function VotesModal({
  label,
  votes,
  editable,
  working,
  onRemove,
  onClose,
}: {
  label: string;
  votes: PublicPoll["votes"];
  editable: boolean;
  working: boolean;
  onRemove: (memberId: string, ign: string) => void;
  onClose: () => void;
}) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ background: "rgba(0,0,0,0.7)" }}
      onClick={onClose}
    >
      <div
        className="panel max-h-[80vh] w-full max-w-sm overflow-auto p-4"
        onClick={(e) => e.stopPropagation()}
      >
        <h3 className="mb-3 text-orange break-words">
          {label} · {votes.length} คน
        </h3>
        {votes.length === 0 ? (
          <p className="text-ink-soft">ยังไม่มีใคร</p>
        ) : (
          <div className="flex flex-wrap gap-2">
            {votes.map((v) => (
              <VoteChip
                key={v.memberId}
                ign={v.ign}
                removable={editable}
                working={working}
                onRemove={() => onRemove(v.memberId, v.ign)}
              />
            ))}
          </div>
        )}
        <button className="btn-pixel btn-ghost mt-4" onClick={onClose}>
          ปิด
        </button>
      </div>
    </div>
  );
}

// ── modal เลือกชื่อสมาชิกลงตัวเลือก ────────────────────────────
function MemberPicker({
  guild,
  picking,
  query,
  setQuery,
  working,
  onConfirm,
  onClose,
}: {
  guild: GuildDetail;
  picking: Picking;
  query: string;
  setQuery: (q: string) => void;
  working: boolean;
  onConfirm: (memberIds: string[]) => void;
  onClose: () => void;
}) {
  // เลือกได้หลายชื่อก่อน แล้วค่อยกดยืนยันโหวตทีเดียว
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const toggle = (id: string) => {
    if (working) return;
    setPicked((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };
  const poll = guild.polls.find((p) => p.id === picking.pollId);
  const optionLabel =
    poll?.options.find((o) => o.id === picking.optionId)?.label ?? "";

  // คนที่อยู่ตัวเลือกนี้แล้ว = ซ้ำไม่ต้องโชว์, คนที่อยู่ตัวเลือกอื่น = เลือกแล้ว "ย้าย"
  const { sameOption, otherOption } = useMemo(() => {
    const same = new Set<string>();
    const other = new Set<string>();
    for (const v of poll?.votes ?? []) {
      if (v.optionId === picking.optionId) same.add(v.memberId);
      else other.add(v.memberId);
    }
    return { sameOption: same, otherOption: other };
  }, [poll, picking.optionId]);

  const list = useMemo(() => {
    const q = query.trim().toLowerCase();
    return guild.members
      .filter((m) => !sameOption.has(m.id)) // คนที่อยู่ตัวเลือกนี้แล้ว ไม่ต้องโชว์
      .filter((m) => (q ? m.ign.toLowerCase().includes(q) : true));
  }, [guild.members, sameOption, query]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ background: "rgba(0,0,0,0.7)" }}
      onClick={onClose}
    >
      <div
        className="panel max-h-[80vh] w-full max-w-sm overflow-auto p-4"
        onClick={(e) => e.stopPropagation()}
      >
        <h3 className="mb-1 text-orange">เพิ่มโหวตชื่อลง “{optionLabel}”</h3>
        <p className="mb-2 text-ink-soft" style={{ fontSize: 15 }}>
          เลือกได้หลายชื่อ แล้วกดยืนยันโหวต — คนที่อยู่ตัวเลือกอื่นจะย้ายมาที่นี่
        </p>
        <input
          className="input-pixel mb-3"
          style={{ width: "100%" }}
          placeholder="🔍 ค้นหาชื่อ..."
          value={query}
          autoFocus
          onChange={(e) => setQuery(e.target.value)}
        />
        {guild.members.length === 0 ? (
          <p className="text-ink-soft">ยังไม่มีสมาชิกในกิลด์</p>
        ) : list.length === 0 ? (
          <p className="text-ink-soft">ไม่พบชื่อที่เลือกได้</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {list.map((m) => (
              <li
                key={m.id}
                className={`slot slot--clickable${
                  picked.has(m.id) ? " slot--filled" : ""
                }`}
                style={
                  picked.has(m.id)
                    ? { borderColor: "var(--orange)" }
                    : undefined
                }
                onClick={() => toggle(m.id)}
              >
                <span style={{ fontSize: 18 }}>
                  {picked.has(m.id) ? "☑️" : "⬜"}
                </span>
                {m.role === "leader" ? (
                  <span style={{ fontSize: 16 }}>👑</span>
                ) : (
                  <Mushroom size={20} />
                )}
                <span className="min-w-0 flex-1" style={{ fontSize: 18 }}>
                  {m.ign}
                </span>
                {otherOption.has(m.id) && (
                  <span className="badge shrink-0" style={{ fontSize: 13 }}>
                    ↔ ย้าย
                  </span>
                )}
                <BossTags bosses={m.bosses} size={18} />
              </li>
            ))}
          </ul>
        )}
        <div className="mt-3 flex justify-end gap-2">
          <button className="btn-pixel btn-ghost" onClick={onClose}>
            ปิด
          </button>
          <button
            className="btn-pixel btn-green"
            onClick={() => onConfirm([...picked])}
            disabled={working || picked.size === 0}
          >
            ยืนยันโหวต{picked.size > 0 ? ` (${picked.size})` : ""}
          </button>
        </div>
      </div>
    </div>
  );
}
