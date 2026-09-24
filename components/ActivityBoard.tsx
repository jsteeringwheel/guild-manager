"use client";
/* eslint-disable @next/next/no-img-element */

import { useCallback, useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import {
  copyWeek,
  createActivity,
  deletePartyImage,
  deleteActivity,
  reorderActivities,
  reorderPartyImages,
  setSignups,
  uploadPartyImage,
} from "@/lib/api";
import { BOSSES, BOSS_ICON } from "@/lib/game";
import type { GuildDetail, PartyTime, PublicActivity } from "@/lib/serialize";
import { currentWeekKey } from "@/lib/week";
import { formatThaiDateTime } from "@/lib/datetime";
import { BossTags } from "./BossTags";
import { ConfirmModal } from "./ConfirmModal";
import { Mushroom } from "./Mushroom";
import { EditActivityModal } from "./EditActivityModal";

type SlotRef = { activityId: string; partyNo: number; slotNo: number };

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

// ชื่อวันในรอบบอส (เริ่มพฤหัส 00:00 เวลาไทย) — index 0-6 จากต้นสัปดาห์
const DAY_LABELS = ["พฤ", "ศ", "ส", "อา", "จ", "อ", "พ"] as const;
const DEFAULT_PARTY_TIME = { day: 0, start: "20:00" };
// ค่าตั้งต้นของฟอร์มสร้างตารางบอส — ใช้ทั้งตอนเปิดฟอร์มและตอนรีเซ็ตหลังสร้าง
const DEFAULT_PARTY_COUNT = 1;
const DEFAULT_PARTY_SIZE = 10;

// ระยะเวลาขั้นต่ำที่ต้องเว้นระหว่างปาร์ตี้ (นาที) — ห่างกันน้อยกว่านี้ถือว่าชน
const PARTY_GAP_MIN = 30;
// แปลง "HH:mm" → นาทีจากเที่ยงคืน
function toMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
}
// เวลานัดชนกันไหม — วันเดียวกัน + เวลาเริ่มห่างกัน ≤ 30 นาที (เว้นช่องไม่พอ)
function timesOverlap(a: PartyTime, b: PartyTime): boolean {
  if (a.day !== b.day) return false;
  return Math.abs(toMinutes(a.start) - toMinutes(b.start)) <= PARTY_GAP_MIN;
}
// ป้ายเวลาแบบอ่านง่าย เช่น "พฤ 20:00"
function fmtPartyTime(t: PartyTime): string {
  return `${DAY_LABELS[t.day] ?? "?"} ${t.start}`;
}

// จัดกลุ่มรายการเวลาชน ตามปาร์ตี้ (หัวปาร์ตี้ + รายชื่อคนที่ชน)
function groupConflicts(
  items: { ign: string; title: string; partyNo: number; time: PartyTime }[],
) {
  const map = new Map<
    string,
    { title: string; partyNo: number; time: PartyTime; igns: string[] }
  >();
  for (const it of items) {
    const key = `${it.title}|${it.partyNo}|${it.time.day}|${it.time.start}`;
    const g = map.get(key);
    if (g) g.igns.push(it.ign);
    else
      map.set(key, {
        title: it.title,
        partyNo: it.partyNo,
        time: it.time,
        igns: [it.ign],
      });
  }
  return [...map.values()];
}

export function ActivityBoard({
  guild,
  canManage,
  canContribute,
  onChanged,
}: {
  guild: GuildDetail;
  canManage: boolean;
  // ผู้ชมก็ทำได้: ยืนยัน/ยกเลิกเคลียร์ + ดู/แนบ/ลบรูปสถิติ (ส่วนอื่นยังเป็นหัวกิลด์)
  canContribute: boolean;
  onChanged: () => void;
}) {
  const [picking, setPicking] = useState<SlotRef | null>(null);
  const thisKey = currentWeekKey();
  const prevKey = useMemo(
    () => new Date(new Date(thisKey).getTime() - WEEK_MS).toISOString(),
    [thisKey],
  );
  const nextKey = useMemo(
    () => new Date(new Date(thisKey).getTime() + WEEK_MS).toISOString(),
    [thisKey],
  );
  // 3 ปุ่มคงที่: หน้า · นี้ · ก่อน
  const weekButtons = [
    { key: nextKey, label: "สัปดาห์หน้า" },
    { key: thisKey, label: "สัปดาห์นี้" },
    { key: prevKey, label: "สัปดาห์ก่อน" },
  ];
  const weekKeys = [prevKey, thisKey, nextKey];

  const [selectedWeek, setSelectedWeek] = useState(thisKey);
  // ค้นหา/เลือกชื่อ → ไฮไลต์ในตาราง (มีประโยชน์กับผู้ชมหาตัวเองง่าย)
  const [highlightName, setHighlightName] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  const memberNames = useMemo(
    () => [...new Set(guild.members.map((m) => m.ign))].sort(),
    [guild.members],
  );
  const q = highlightName.trim().toLowerCase();
  const filteredNames = (
    q ? memberNames.filter((n) => n.toLowerCase().includes(q)) : memberNames
  ).slice(0, 50);
  const activeWeek = weekKeys.includes(selectedWeek) ? selectedWeek : thisKey;
  const canEdit = canManage; // แก้ได้ทุกสัปดาห์

  const weekActivities = guild.activities.filter(
    (a) => a.weekStart === activeWeek,
  );

  // กำลังค้นหาชื่อจริง (เลือกชื่อที่มีอยู่) → กรองเฉพาะกิจกรรมที่มีคนนั้น
  const searchActive =
    highlightName.trim() !== "" && memberNames.includes(highlightName);
  const shownActivities = searchActive
    ? weekActivities.filter((a) =>
        a.signups.some((s) => s.ign === highlightName),
      )
    : weekActivities;

  // สลับลำดับกิจกรรมในสัปดาห์ (ขึ้น/ลง)
  async function moveActivity(index: number, dir: -1 | 1) {
    const ids = weekActivities.map((a) => a.id);
    const j = index + dir;
    if (j < 0 || j >= ids.length) return;
    [ids[index], ids[j]] = [ids[j], ids[index]];
    await reorderActivities(guild.id, ids);
    onChanged();
  }

  // ── ติดตามกิจกรรมที่มีการแก้ไขค้าง (dirty) เพื่อกันเปลี่ยนสัปดาห์แล้วหาย ──
  const [dirtyIds, setDirtyIds] = useState<Set<string>>(new Set());
  const reportDirty = useCallback((id: string, dirty: boolean) => {
    setDirtyIds((prev) => {
      if (dirty === prev.has(id)) return prev;
      const n = new Set(prev);
      if (dirty) n.add(id);
      else n.delete(id);
      return n;
    });
  }, []);

  // รีเฟรชตารางอัตโนมัติทุก 1 นาที ขณะค้างหน้าจอนี้ —
  // งดถ้ามีแก้ไขค้าง (กันทับ draft) หรือแท็บไม่ได้เปิดอยู่
  useEffect(() => {
    if (dirtyIds.size > 0) return;
    const t = setInterval(() => {
      if (!document.hidden) onChanged();
    }, 60_000);
    return () => clearInterval(t);
  }, [onChanged, dirtyIds]);

  // เปลี่ยนสัปดาห์ — ถ้ามีแก้ไขค้างให้เตือนก่อน
  const [pendingWeek, setPendingWeek] = useState<string | null>(null);
  function requestWeek(key: string) {
    if (key === activeWeek) return;
    if (dirtyIds.size > 0) setPendingWeek(key);
    else setSelectedWeek(key);
  }
  function confirmWeekChange() {
    if (!pendingWeek) return;
    setSelectedWeek(pendingWeek); // การ์ดเก่า unmount → draft ที่ค้างถูกทิ้ง
    setDirtyIds(new Set());
    setPendingWeek(null);
  }

  const [copyTarget, setCopyTarget] = useState<{
    from: string;
    to: string;
    label: string;
  } | null>(null);
  const [copying, setCopying] = useState(false);
  const [copyError, setCopyError] = useState("");
  async function performCopy(from: string, to: string) {
    setCopying(true);
    setCopyError("");
    try {
      await copyWeek(guild.id, from, to);
      setCopyTarget(null);
      setSelectedWeek(to);
      onChanged();
    } catch (e) {
      setCopyError(e instanceof Error ? e.message : "คัดลอกไม่สำเร็จ");
    } finally {
      setCopying(false);
    }
  }
  // ปลายทางมีข้อมูล → เตือนทับก่อน; ปลายทางว่าง → คัดลอกเลย
  function requestCopy(from: string, to: string, label: string) {
    setCopyError("");
    const destHasData = guild.activities.some((a) => a.weekStart === to);
    if (destHasData) setCopyTarget({ from, to, label });
    else performCopy(from, to);
  }
  async function doCopy() {
    if (copyTarget) await performCopy(copyTarget.from, copyTarget.to);
  }

  return (
    <section className="flex flex-col gap-4">
      <h2 className="text-onbg">ตารางบอส &amp; ปาร์ตี้ลงบอส</h2>

      {/* ── ตัวเลือกสัปดาห์ (รอบบอส รีเซ็ตทุกพฤหัส) ── */}
      <div className="panel p-3">
        <div className="grid grid-cols-3 gap-2">
          {weekButtons.map((w) => {
            const on = w.key === activeWeek;
            const isThis = w.key === thisKey;
            return (
              <button
                key={w.key}
                className={`btn-pixel w-full justify-center ${on ? "" : "btn-ghost"}`}
                style={
                  on
                    ? isThis
                      ? { background: "var(--green)" }
                      : { background: "var(--purple)", color: "#fff" }
                    : undefined
                }
                onClick={() => requestWeek(w.key)}
              >
                {w.label}
              </button>
            );
          })}
        </div>
        <p
          className="mt-2 text-center text-ink-soft"
          style={{ fontSize: 13 }}
        >
          🔄 สลับสัปดาห์อัตโนมัติทุกวันพฤหัส เวลา 00:00 น.
        </p>
      </div>

      {/* สรุปภาพรวมสัปดาห์ที่เลือก */}
      {weekActivities.length > 0 && (
        <WeekSummary members={guild.members} activities={weekActivities} />
      )}

      {/* ปุ่มสร้าง + คัดลอก แถวเดียวกัน
          (คัดลอก: หน้าสัปดาห์ก่อน → นี้/หน้า · หน้าสัปดาห์นี้ → หน้า) */}
      {(canEdit || (canManage && weekActivities.length > 0)) && (
        <div className="flex flex-wrap items-center gap-2">
          {canEdit && (
            <CreateActivityForm
              guildId={guild.id}
              weekStart={activeWeek}
              onCreated={onChanged}
            />
          )}
          {canManage && weekActivities.length > 0 && activeWeek === prevKey && (
            <>
              <button
                className="btn-pixel"
                onClick={() => requestCopy(prevKey, thisKey, "สัปดาห์นี้")}
              >
                📋 คัดลอกไปสัปดาห์นี้
              </button>
              <button
                className="btn-pixel"
                onClick={() => requestCopy(prevKey, nextKey, "สัปดาห์หน้า")}
              >
                📋 คัดลอกไปสัปดาห์หน้า
              </button>
            </>
          )}
          {canManage && weekActivities.length > 0 && activeWeek === thisKey && (
            <button
              className="btn-pixel"
              onClick={() => requestCopy(thisKey, nextKey, "สัปดาห์หน้า")}
            >
              📋 คัดลอกไปสัปดาห์หน้า
            </button>
          )}
        </div>
      )}

      {/* ── ค้นหา/เลือกชื่อ → ไฮไลต์ในตาราง ── */}
      {memberNames.length > 0 && (
        <div className="panel flex flex-wrap items-center gap-2 p-3">
          <span style={{ fontSize: 18 }}>🔍</span>
          <div className="relative" style={{ flex: 1, minWidth: 150 }}>
            <input
              className="input-pixel"
              style={{ width: "100%" }}
              placeholder="กรอกชื่อ ค้นหาปาร์ตี้"
              value={highlightName}
              onChange={(e) => {
                setHighlightName(e.target.value);
                setSearchOpen(true);
              }}
              onFocus={() => setSearchOpen(true)}
              onBlur={() => setTimeout(() => setSearchOpen(false), 150)}
            />
            {searchOpen && filteredNames.length > 0 && (
              <ul
                className="panel"
                style={{
                  position: "absolute",
                  top: "calc(100% + 4px)",
                  left: 0,
                  right: 0,
                  zIndex: 20,
                  maxHeight: 260,
                  overflowY: "auto",
                  padding: 6,
                }}
              >
                {filteredNames.map((n) => (
                  <li
                    key={n}
                    className="slot slot--clickable"
                    onMouseDown={(e) => {
                      e.preventDefault(); // กัน blur ปิดก่อนคลิกติด
                      setHighlightName(n);
                      setSearchOpen(false);
                    }}
                  >
                    <Mushroom size={18} />
                    <span style={{ fontSize: 17 }}>{n}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
          {highlightName && (
            <button
              className="btn-pixel btn-ghost"
              onClick={() => {
                setHighlightName("");
                setSearchOpen(false);
              }}
            >
              ✕ ล้าง
            </button>
          )}
        </div>
      )}

      {weekActivities.length === 0 ? (
        <div className="panel p-6 text-center text-ink-soft">
          ยังไม่มีตารางบอสในสัปดาห์นี้
          {canManage ? " — สร้างปาร์ตี้ลงบอสได้เลย" : ""}
        </div>
      ) : searchActive && shownActivities.length === 0 ? (
        <div className="panel p-6 text-center text-ink-soft">
          ไม่พบ &quot;{highlightName}&quot; ในตารางบอสสัปดาห์นี้
        </div>
      ) : (
        shownActivities.map((a) => {
          const i = weekActivities.indexOf(a);
          return (
            <ActivityCard
              key={a.id}
              activity={a}
              guild={guild}
              canManage={canEdit}
              canContribute={canContribute}
              index={i}
              total={weekActivities.length}
              onMove={(dir) => moveActivity(i, dir)}
              highlightName={highlightName}
              searchActive={searchActive}
              picking={picking}
              setPicking={setPicking}
              onChanged={onChanged}
              onDirtyChange={reportDirty}
            />
          );
        })
      )}

      <ConfirmModal
        open={!!copyTarget}
        title="คัดลอกตารางบอส"
        message={`"${copyTarget?.label ?? ""}" มีตารางบอสอยู่แล้ว — คัดลอกทับของเดิมทั้งหมด?`}
        confirmLabel="ทับเลย"
        confirmClass=""
        busy={copying}
        error={copyError}
        onConfirm={doCopy}
        onCancel={() => setCopyTarget(null)}
      />

      <ConfirmModal
        open={!!pendingWeek}
        title="มีการแก้ไขที่ยังไม่บันทึก"
        message="ถ้าเปลี่ยนสัปดาห์ตอนนี้ การจัดสมาชิกที่ยังไม่บันทึกจะหายไป ยืนยันเปลี่ยนสัปดาห์?"
        confirmLabel="เปลี่ยนสัปดาห์"
        confirmClass="btn-red"
        onConfirm={confirmWeekChange}
        onCancel={() => setPendingWeek(null)}
      />
    </section>
  );
}

function ActivityCard({
  activity,
  guild,
  canManage,
  canContribute,
  index,
  total,
  onMove,
  highlightName,
  searchActive,
  picking,
  setPicking,
  onChanged,
  onDirtyChange,
}: {
  activity: PublicActivity;
  guild: GuildDetail;
  canManage: boolean;
  canContribute: boolean;
  index: number;
  total: number;
  onMove: (dir: -1 | 1) => void;
  highlightName: string;
  searchActive: boolean;
  picking: SlotRef | null;
  setPicking: (s: SlotRef | null) => void;
  onChanged: () => void;
  onDirtyChange: (id: string, dirty: boolean) => void;
}) {
  // id สมาชิก -> ข้อมูล (ไว้โชว์ชื่อในช่อง)
  const memberById = useMemo(
    () => new Map(guild.members.map((m) => [m.id, m])),
    [guild.members],
  );

  // ── draft การจัดช่อง: "party:slot" -> memberId ──
  // แก้ในเครื่องก่อน ค่อยกด "บันทึก" ทีเดียวจึงเขียน DB จริง
  function mapFromSignups() {
    const m = new Map<string, string>();
    for (const s of activity.signups)
      m.set(`${s.partyNo}:${s.slotNo}`, s.memberId);
    return m;
  }
  function notesFromActivity() {
    return new Map<string, string>(Object.entries(activity.partyNotes));
  }
  function clearedFromActivity() {
    return new Set<number>(activity.clearedParties);
  }
  function absentFromActivity() {
    return new Set<string>(activity.absentSlots);
  }
  function timesFromActivity() {
    return new Map<string, PartyTime>(Object.entries(activity.partyTimes));
  }

  // ลายเซ็นของ prop (signups + notes + cleared) — ตรวจว่ามี refetch จากภายนอกไหม
  const serverSig =
    activity.signups
      .map((s) => `${s.partyNo}:${s.slotNo}=${s.memberId}`)
      .sort()
      .join("|") +
    "||" +
    JSON.stringify(activity.partyNotes) +
    "||" +
    JSON.stringify(activity.partyTimes) +
    "||" +
    JSON.stringify([...activity.clearedParties].sort()) +
    "||" +
    JSON.stringify([...activity.absentSlots].sort());

  const [draft, setDraft] = useState<Map<string, string>>(mapFromSignups);
  const [baseline, setBaseline] = useState<Map<string, string>>(mapFromSignups); // ช่องที่บันทึกล่าสุด
  const [noteDraft, setNoteDraft] =
    useState<Map<string, string>>(notesFromActivity);
  const [noteBaseline, setNoteBaseline] =
    useState<Map<string, string>>(notesFromActivity);
  const [clearedDraft, setClearedDraft] =
    useState<Set<number>>(clearedFromActivity);
  const [clearedBaseline, setClearedBaseline] =
    useState<Set<number>>(clearedFromActivity);
  const [absentDraft, setAbsentDraft] = useState<Set<string>>(absentFromActivity);
  const [absentBaseline, setAbsentBaseline] =
    useState<Set<string>>(absentFromActivity);
  const [timeDraft, setTimeDraft] =
    useState<Map<string, PartyTime>>(timesFromActivity);
  const [timeBaseline, setTimeBaseline] =
    useState<Map<string, PartyTime>>(timesFromActivity);
  const [lastPropSig, setLastPropSig] = useState(serverSig);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");

  // ยึด server เป็นหลัก "เฉพาะเมื่อ prop เปลี่ยน" (refetch จากภายนอก) — ไม่ชนกับการแก้ในเครื่อง
  if (serverSig !== lastPropSig) {
    setLastPropSig(serverSig);
    const m = mapFromSignups();
    setBaseline(m);
    setDraft(m);
    const nm = notesFromActivity();
    setNoteBaseline(nm);
    setNoteDraft(nm);
    const cl = clearedFromActivity();
    setClearedBaseline(cl);
    setClearedDraft(cl);
    const ab = absentFromActivity();
    setAbsentBaseline(ab);
    setAbsentDraft(ab);
    const tm = timesFromActivity();
    setTimeBaseline(tm);
    setTimeDraft(tm);
  }

  // เวลาแก้ไขล่าสุด — โชว์เวลา local ทันทีหลังบันทึก (ไม่ต้องรอ refetch)
  const [editedAt, setEditedAt] = useState(activity.updatedAt);
  const [prevUpdatedAt, setPrevUpdatedAt] = useState(activity.updatedAt);
  if (activity.updatedAt !== prevUpdatedAt) {
    setPrevUpdatedAt(activity.updatedAt);
    setEditedAt(activity.updatedAt);
  }

  // รูปสถิติแนบใต้ปาร์ตี้ — เก็บ local อัปเดตทันทีหลัง upload/delete (ไม่ refetch)
  // baseline คู่กัน เพื่อรู้ว่าลำดับปาร์ตี้ของรูปเปลี่ยน (ตอนลากสลับปาร์ตี้)
  const [images, setImages] = useState(activity.images);
  const [imagesBaseline, setImagesBaseline] = useState(activity.images);
  const imgSig = JSON.stringify(activity.images);
  const [prevImgSig, setPrevImgSig] = useState(imgSig);
  if (imgSig !== prevImgSig) {
    setPrevImgSig(imgSig);
    setImages(activity.images);
    setImagesBaseline(activity.images);
  }
  // ลำดับปาร์ตี้ของรูปเปลี่ยนไหม (id→partyNo)
  const imgOrderSig = (list: typeof images) =>
    list
      .map((im) => `${im.id}:${im.partyNo}`)
      .sort()
      .join("|");
  const imagesDirty = imgOrderSig(images) !== imgOrderSig(imagesBaseline);

  // แก้หมายเหตุปาร์ตี้ใน draft (ว่าง = ลบ)
  function setNoteAt(partyNo: number, text: string) {
    setNoteDraft((d) => {
      const n = new Map(d);
      if (text.trim()) n.set(String(partyNo), text);
      else n.delete(String(partyNo));
      return n;
    });
  }

  // ตั้ง/ลบ เวลานัดของปาร์ตี้ (null = ลบ)
  function setTimeAt(partyNo: number, time: PartyTime | null) {
    setTimeDraft((d) => {
      const n = new Map(d);
      if (time) n.set(String(partyNo), time);
      else n.delete(String(partyNo));
      return n;
    });
  }

  // toggle เคลียร์แล้วของปาร์ตี้ (draft)
  function toggleCleared(partyNo: number) {
    setClearedDraft((s) => {
      const n = new Set(s);
      if (n.has(partyNo)) n.delete(partyNo);
      else n.add(partyNo);
      return n;
    });
  }

  // toggle "ไม่มา" ของช่อง (key "partyNo:slotNo")
  function toggleAbsent(partyNo: number, slotNo: number) {
    const key = `${partyNo}:${slotNo}`;
    setAbsentDraft((s) => {
      const n = new Set(s);
      if (n.has(key)) n.delete(key);
      else n.add(key);
      return n;
    });
  }

  // มีการเปลี่ยนแปลงที่ยังไม่บันทึก? (ช่อง / หมายเหตุ / เคลียร์)
  const sigOf = (m: Map<string, string>) =>
    [...m.entries()]
      .map(([k, v]) => `${k}=${v.trim()}`)
      .sort()
      .join("|");
  const setSig = (s: Set<number> | Set<string>) =>
    [...s].map(String).sort().join(",");
  const timeSig = (m: Map<string, PartyTime>) =>
    [...m.entries()]
      .map(([k, t]) => `${k}=${t.day}:${t.start}`)
      .sort()
      .join("|");
  const dirty =
    sigOf(draft) !== sigOf(baseline) ||
    sigOf(noteDraft) !== sigOf(noteBaseline) ||
    setSig(clearedDraft) !== setSig(clearedBaseline) ||
    setSig(absentDraft) !== setSig(absentBaseline) ||
    timeSig(timeDraft) !== timeSig(timeBaseline) ||
    imagesDirty;

  // รายงานสถานะ dirty ขึ้น board (กันเปลี่ยนสัปดาห์แล้วแก้ไขหาย) + เคลียร์ตอน unmount
  const activityId = activity.id;
  useEffect(() => {
    onDirtyChange(activityId, dirty);
    return () => onDirtyChange(activityId, false);
  }, [dirty, activityId, onDirtyChange]);

  // คลิกที่ช่อง = เปิดตัวเลือกสมาชิก (ช่องว่าง=ใส่คน, ช่องมีคน=เปลี่ยนคน)
  function handleSlot(partyNo: number, slotNo: number) {
    if (!canManage) return;
    setPickQuery("");
    setPicking({ activityId: activity.id, partyNo, slotNo });
  }

  // เอาคนออกจากช่อง (แก้ draft อย่างเดียว)
  function clearSlot(partyNo: number, slotNo: number) {
    setDraft((d) => {
      const n = new Map(d);
      n.delete(`${partyNo}:${slotNo}`);
      return n;
    });
  }

  // รวบรวมปาร์ตี้ที่สมาชิกคนนี้อยู่ "ในสัปดาห์เดียวกัน" ที่มีเวลานัด
  // กิจกรรมนี้ใช้ draft+timeDraft, กิจกรรมอื่นใช้ข้อมูลที่บันทึกแล้ว
  function memberSchedule(memberId: string) {
    const out: {
      actId: string;
      partyNo: number;
      title: string;
      bosses: string[];
      time: PartyTime;
    }[] = [];
    const seenThis = new Set<number>();
    for (const [k, v] of draft) {
      if (v !== memberId) continue;
      const p = Number(k.split(":")[0]);
      if (seenThis.has(p)) continue;
      seenThis.add(p);
      const t = timeDraft.get(String(p));
      if (t)
        out.push({
          actId: activity.id,
          partyNo: p,
          title: activity.title,
          bosses: activity.bosses,
          time: t,
        });
    }
    for (const a of guild.activities) {
      if (a.id === activity.id || a.weekStart !== activity.weekStart) continue;
      const seen = new Set<number>();
      for (const s of a.signups) {
        if (s.memberId !== memberId || seen.has(s.partyNo)) continue;
        seen.add(s.partyNo);
        const t = a.partyTimes[String(s.partyNo)];
        if (t)
          out.push({
            actId: a.id,
            partyNo: s.partyNo,
            title: a.title,
            bosses: a.bosses,
            time: t,
          });
      }
    }
    return out;
  }

  function applyPick(memberId: string, partyNo: number, slotNo: number) {
    setDraft((d) => new Map(d).set(`${partyNo}:${slotNo}`, memberId));
    setPicking(null);
    setPendingPick(null);
  }

  function pick(memberId: string) {
    if (!picking) return;
    const { partyNo, slotNo } = picking;
    const targetTime = timeDraft.get(String(partyNo));
    if (targetTime) {
      const conflicts = memberSchedule(memberId).filter(
        (e) =>
          !(e.actId === activity.id && e.partyNo === partyNo) &&
          timesOverlap(e.time, targetTime),
      );
      if (conflicts.length) {
        const ign = memberById.get(memberId)?.ign ?? "สมาชิก";
        setPendingPick({ memberId, partyNo, slotNo, ign, conflicts });
        setPicking(null);
        return;
      }
    }
    applyPick(memberId, partyNo, slotNo);
  }

  // หลังเปลี่ยนเวลานัด (กดเสร็จ) — เช็คว่าสมาชิกในปาร์ตี้นี้เวลาชนกับตารางอื่นไหม
  function checkPartyTimeConflicts(partyNo: number) {
    const t = timeDraft.get(String(partyNo));
    if (!t) return; // ปาร์ตี้นี้ไม่มีเวลา ไม่ต้องเช็ค
    const membersHere = new Set<string>();
    for (const [k, v] of draft) {
      if (Number(k.split(":")[0]) === partyNo) membersHere.add(v);
    }
    const items: {
      ign: string;
      title: string;
      partyNo: number;
      time: PartyTime;
    }[] = [];
    for (const mid of membersHere) {
      const conflicts = memberSchedule(mid).filter(
        (e) =>
          !(e.actId === activity.id && e.partyNo === partyNo) &&
          timesOverlap(e.time, t),
      );
      for (const c of conflicts) {
        items.push({
          ign: memberById.get(mid)?.ign ?? "สมาชิก",
          title: c.title,
          partyNo: c.partyNo,
          time: c.time,
        });
      }
    }
    if (items.length) setTimeConflictWarn({ items });
  }

  // ช่องนี้ (สมาชิก) เวลาชนกับปาร์ตี้อื่นไหม — ใช้ทำกรอบเตือนในตาราง
  function slotHasTimeConflict(memberId: string, partyNo: number): boolean {
    const t = timeDraft.get(String(partyNo));
    if (!t) return false;
    return memberSchedule(memberId).some(
      (e) =>
        !(e.actId === activity.id && e.partyNo === partyNo) &&
        timesOverlap(e.time, t),
    );
  }

  async function saveDraft() {
    setSaving(true);
    setSaveError("");
    try {
      const slots = [...draft.entries()].map(([k, memberId]) => {
        const [p, s] = k.split(":");
        return { partyNo: Number(p), slotNo: Number(s), memberId };
      });
      const notesObj = Object.fromEntries(noteDraft);
      const timesObj = Object.fromEntries(timeDraft);
      await setSignups(
        guild.id,
        activity.id,
        slots,
        notesObj,
        [...clearedDraft],
        timesObj,
        [...absentDraft],
      );
      // ลำดับปาร์ตี้ของรูปเปลี่ยน (จากการลากสลับปาร์ตี้) → ย้ายรูปไปปาร์ตี้ใหม่
      if (imagesDirty) {
        await reorderPartyImages(
          guild.id,
          activity.id,
          images.map((im) => ({ id: im.id, partyNo: im.partyNo })),
        );
      }
      // บันทึกแล้ว = baseline ใหม่ — ไม่ refetch ทั้งกิลด์ (ช้าเพราะ DB อยู่ไกล)
      setBaseline(new Map(draft));
      setNoteBaseline(new Map(noteDraft));
      setClearedBaseline(new Set(clearedDraft));
      setAbsentBaseline(new Set(absentDraft));
      setTimeBaseline(new Map(timeDraft));
      setImagesBaseline(images);
      setEditedAt(new Date().toISOString()); // อัปเดตเวลาแก้ไขล่าสุดทันที
    } catch (e) {
      setSaveError(e instanceof Error ? e.message : "บันทึกไม่สำเร็จ");
    } finally {
      setSaving(false);
    }
  }

  const [resetConfirmOpen, setResetConfirmOpen] = useState(false);
  function resetDraft() {
    setSaveError("");
    setDraft(new Map(baseline));
    setNoteDraft(new Map(noteBaseline));
    setClearedDraft(new Set(clearedBaseline));
    setAbsentDraft(new Set(absentBaseline));
    setTimeDraft(new Map(timeBaseline));
    setResetConfirmOpen(false);
  }

  const [editOpen, setEditOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState("");
  const [collapsed, setCollapsed] = useState(!searchActive); // ค้นหาอยู่=เปิด, ปกติ=พับ
  const [menuOpen, setMenuOpen] = useState(false); // เมนู action บนมือถือ
  const [slotMenu, setSlotMenu] = useState<string | null>(null); // เมนู ⋯ ต่อช่อง (key "p:s")
  const [prevSearch, setPrevSearch] = useState(searchActive);
  // เริ่ม/เลิกค้นหา → เปิด/พับให้อัตโนมัติ แต่ผู้ใช้ยังกดสลับเองได้
  if (searchActive !== prevSearch) {
    setPrevSearch(searchActive);
    setCollapsed(!searchActive);
  }
  const effectiveCollapsed = collapsed;

  async function doDelete() {
    setDeleting(true);
    setDeleteError("");
    try {
      await deleteActivity(guild.id, activity.id);
      setDeleteOpen(false);
      onChanged();
    } catch (e) {
      setDeleteError(e instanceof Error ? e.message : "ลบไม่สำเร็จ");
    } finally {
      setDeleting(false);
    }
  }

  // ตัวเลือกสมาชิก: ตัดคนที่อยู่ใน draft (กันซ้ำ) + ต้องมี boss tag ตรงกับกิจกรรม
  const assignedInDraft = new Set(draft.values());
  const pickList = guild.members.filter(
    (m) =>
      !assignedInDraft.has(m.id) &&
      (activity.bosses.length === 0 ||
        m.bosses.some((b) => activity.bosses.includes(b))),
  );
  const [pickQuery, setPickQuery] = useState("");
  // จัดคนแล้วเจอเวลาทับซ้อน — เก็บไว้รอยืนยัน
  const [pendingPick, setPendingPick] = useState<{
    memberId: string;
    partyNo: number;
    slotNo: number;
    ign: string;
    conflicts: { title: string; partyNo: number; time: PartyTime }[];
  } | null>(null);
  // แจ้งเตือนหลังเปลี่ยนเวลานัด — รายชื่อสมาชิกที่เวลาชนกับตารางอื่น
  const [timeConflictWarn, setTimeConflictWarn] = useState<{
    items: { ign: string; title: string; partyNo: number; time: PartyTime }[];
  } | null>(null);
  const pickQ = pickQuery.trim().toLowerCase();
  const shownPick = pickQ
    ? pickList.filter((m) => m.ign.toLowerCase().includes(pickQ))
    : pickList;

  // ลากวางสลับ/ย้ายช่อง (แก้ draft อย่างเดียว)
  const [dragFrom, setDragFrom] = useState<{
    partyNo: number;
    slotNo: number;
  } | null>(null);
  function moveSlot(
    from: { partyNo: number; slotNo: number },
    to: { partyNo: number; slotNo: number },
  ) {
    if (from.partyNo === to.partyNo && from.slotNo === to.slotNo) return;
    const fk = `${from.partyNo}:${from.slotNo}`;
    const tk = `${to.partyNo}:${to.slotNo}`;
    setDraft((d) => {
      const src = d.get(fk);
      if (!src) return d;
      const n = new Map(d);
      const dst = n.get(tk);
      n.set(tk, src);
      if (dst !== undefined) n.set(fk, dst);
      else n.delete(fk);
      return n;
    });
  }

  // ── ลากวางสลับลำดับปาร์ตี้ (แก้ draft ทั้งหมด + รูป — บันทึกทีหลัง) ──
  const [dragFromParty, setDragFromParty] = useState<number | null>(null);
  function reorderParty(from: number, to: number) {
    if (from === to) return;
    // ลำดับใหม่: ย้าย from ไปตำแหน่งของ to
    const order = Array.from({ length: activity.partyCount }, (_, i) => i + 1);
    order.splice(order.indexOf(from), 1);
    order.splice(order.indexOf(to), 0, from);
    const map = new Map<number, number>(); // partyNo เดิม → partyNo ใหม่
    order.forEach((oldP, i) => map.set(oldP, i + 1));
    const mp = (p: number) => map.get(p) ?? p;
    const remapPS = (key: string) => {
      const [p, s] = key.split(":");
      return `${mp(Number(p))}:${s}`;
    };
    // remap ทุก draft (สร้างใหม่)
    setDraft((d) => new Map([...d].map(([k, v]) => [remapPS(k), v])));
    setNoteDraft((d) => new Map([...d].map(([k, v]) => [String(mp(Number(k))), v])));
    setTimeDraft((d) => new Map([...d].map(([k, v]) => [String(mp(Number(k))), v])));
    setClearedDraft((s) => new Set([...s].map((p) => mp(p))));
    setAbsentDraft((s) => new Set([...s].map((k) => remapPS(k))));
    setImages((list) => list.map((im) => ({ ...im, partyNo: mp(im.partyNo) })));
  }

  // ทุกปาร์ตี้ในตารางนี้เคลียร์หมดแล้ว → ทำโทนเทามืดทั้งการ์ด
  // อิง baseline (สถานะที่บันทึกแล้ว) ไม่ใช่ draft — กดยืนยันตี้สุดท้ายจะยังไม่เทา ต้องกดบันทึกก่อน
  const allCleared =
    activity.partyCount > 0 && clearedBaseline.size === activity.partyCount;

  return (
    <article
      className="panel p-4"
      style={
        allCleared
          ? { filter: "grayscale(0.92)", opacity: 0.7 }
          : undefined
      }
    >
      <div className="flex flex-wrap items-center gap-2">
        <div
          className="act-head flex min-w-0 flex-1 cursor-pointer items-center gap-2"
          onClick={() => setCollapsed((c) => !c)}
          title={effectiveCollapsed ? "กดเพื่อเปิดดูรายชื่อ" : "กดเพื่อพับเก็บ"}
        >
          <span className="text-ink-soft" style={{ fontSize: 14 }}>
            {effectiveCollapsed ? "▶" : "▼"}
          </span>
          <span style={{ fontSize: 20 }}>⚔️</span>
          <h3 className="truncate text-ink">{activity.title}</h3>
          {allCleared && (
            <span
              className="badge shrink-0"
              style={{ background: "var(--wood)", color: "#fff" }}
            >
              ✓ เคลียร์หมดแล้ว
            </span>
          )}
          <span className="shrink-0 text-ink-soft" style={{ fontSize: 13 }}>
            แก้ไขล่าสุด: {formatThaiDateTime(editedAt)}
          </span>
        </div>
        {canManage && (
          // เมนู 3 จุด (ทุกขนาดจอ)
          <div className="relative shrink-0">
            <button
              className="btn-pixel btn-ghost"
              style={{ padding: "6px 12px", fontSize: "1.1rem", lineHeight: 1 }}
              title="เมนู"
              onClick={() => setMenuOpen((o) => !o)}
            >
              ⋯
            </button>
            {menuOpen && (
              <>
                <div
                  className="fixed inset-0 z-20"
                  onClick={() => setMenuOpen(false)}
                />
                <div
                  className="panel"
                  style={{
                    position: "absolute",
                    right: 0,
                    top: "calc(100% + 4px)",
                    zIndex: 25,
                    padding: 6,
                    minWidth: 150,
                  }}
                >
                  <ul className="flex flex-col gap-1">
                    {total > 1 && (
                      <>
                        <li>
                          <button
                            className="slot slot--clickable w-full"
                            disabled={index === 0}
                            style={{ opacity: index === 0 ? 0.45 : 1 }}
                            onClick={() => {
                              onMove(-1);
                              setMenuOpen(false);
                            }}
                          >
                            ▲ เลื่อนขึ้น
                          </button>
                        </li>
                        <li>
                          <button
                            className="slot slot--clickable w-full"
                            disabled={index === total - 1}
                            style={{ opacity: index === total - 1 ? 0.45 : 1 }}
                            onClick={() => {
                              onMove(1);
                              setMenuOpen(false);
                            }}
                          >
                            ▼ เลื่อนลง
                          </button>
                        </li>
                      </>
                    )}
                    <li>
                      <button
                        className="slot slot--clickable w-full"
                        onClick={() => {
                          setEditOpen(true);
                          setMenuOpen(false);
                        }}
                      >
                        ✏️ แก้ไข
                      </button>
                    </li>
                    <li>
                      <button
                        className="slot slot--clickable w-full"
                        style={{ color: "var(--red)" }}
                        onClick={() => {
                          setDeleteError("");
                          setDeleteOpen(true);
                          setMenuOpen(false);
                        }}
                      >
                        🗑 ลบ
                      </button>
                    </li>
                  </ul>
                </div>
              </>
            )}
          </div>
        )}
      </div>
      <div
        className="mb-3 mt-1 pl-0 text-center text-ink-soft sm:pl-6 sm:text-left"
        style={{ fontSize: 14 }}
      >
        {activity.bosses.length > 0 && (
          <div className="mb-1 flex flex-wrap items-center justify-center gap-2 sm:justify-start">
            <BossTags bosses={activity.bosses} size={56} />
          </div>
        )}
        {effectiveCollapsed && (
          <div className="flex flex-wrap items-center justify-center gap-2 sm:justify-start">
            <span>
              จัดแล้ว {draft.size}/{activity.partyCount * activity.partySize}
              {clearedDraft.size > 0 ? ` · เคลียร์ ${clearedDraft.size}` : ""}
            </span>
          </div>
        )}
      </div>

      {/* เนื้อหา (รายชื่อ) — พับได้ */}
      {!effectiveCollapsed && (
        <>
          {/* แถบบันทึก: โผล่เมื่อมีการจัดช่องที่ยังไม่บันทึก */}
          {canContribute && dirty && (
            <div
              className="panel-inset mb-3 flex flex-wrap items-center gap-2 p-2"
              style={{ borderColor: "var(--orange)" }}
            >
              <span className="text-ink" style={{ fontSize: 15 }}>
                ● มีการจัดสมาชิกที่ยังไม่บันทึก
              </span>
              <span className="ml-auto flex gap-2">
                <button
                  className="btn-pixel btn-ghost"
                  style={{ padding: "6px 12px", fontSize: "0.9rem" }}
                  disabled={saving}
                  onClick={() => setResetConfirmOpen(true)}
                >
                  ↩ รีเซ็ต
                </button>
                <button
                  className="btn-pixel btn-green"
                  style={{ padding: "6px 12px", fontSize: "0.9rem" }}
                  disabled={saving}
                  onClick={saveDraft}
                >
                  {saving ? "กำลังบันทึก..." : "💾 บันทึก"}
                </button>
              </span>
              {saveError && (
                <p className="w-full text-red" style={{ fontSize: 14 }}>
                  ⚠ {saveError}
                </p>
              )}
            </div>
          )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {Array.from({ length: activity.partyCount }, (_, p) => {
              const partyNo = p + 1;
              const isCleared = clearedDraft.has(partyNo);
              // เคลียร์แล้ว = โทนเทา — ใส่รายส่วน (ไม่ใส่ที่ block) เพื่อให้ช่อง "ไม่มา"
              // ยังเป็นสีส้มเด่นได้แม้ปาร์ตี้เคลียร์ (filter ที่ parent ลูกหนีไม่ได้)
              const dimStyle = isCleared
                ? { filter: "grayscale(0.92)", opacity: 0.7 }
                : undefined;
              // ตอนค้นหา: ซ่อนปาร์ตี้ที่ไม่มีชื่อที่ค้นหา
              if (searchActive) {
                const hasName = Array.from(
                  { length: activity.partySize },
                  (_, s) => draft.get(`${partyNo}:${s + 1}`),
                ).some(
                  (mid) => mid && memberById.get(mid)?.ign === highlightName,
                );
                if (!hasName) return null;
              }
              return (
                <div
                  key={partyNo}
                  className="panel-inset p-2"
                  onDragOver={(e) => {
                    if (dragFromParty !== null) e.preventDefault();
                  }}
                  onDrop={(e) => {
                    if (dragFromParty !== null) {
                      e.preventDefault();
                      reorderParty(dragFromParty, partyNo);
                      setDragFromParty(null);
                    }
                  }}
                  style={
                    dragFromParty !== null && dragFromParty !== partyNo
                      ? { outline: "2px dashed var(--orange)" }
                      : undefined
                  }
                >
                  <div style={dimStyle}>
                  <div
                    className="mb-2 text-center font-display text-ink-soft"
                    style={{ fontSize: 15, fontWeight: 600 }}
                  >
                    {canManage && (
                      <span
                        draggable
                        onDragStart={() => setDragFromParty(partyNo)}
                        onDragEnd={() => setDragFromParty(null)}
                        title="ลากเพื่อสลับลำดับปาร์ตี้"
                        style={{ cursor: "grab", marginRight: 6 }}
                      >
                        ⠿
                      </span>
                    )}
                    ปาร์ตี้ {partyNo}
                    {isCleared && (
                      <span
                        className="badge ml-2"
                        style={{ background: "var(--green)", color: "#fff" }}
                      >
                        ✓ เคลียร์แล้ว
                      </span>
                    )}
                  </div>
                  <PartyTime
                    value={timeDraft.get(String(partyNo)) ?? null}
                    canManage={canManage}
                    onChange={(t) => setTimeAt(partyNo, t)}
                    onDone={() => checkPartyTimeConflicts(partyNo)}
                  />
                  <PartyNote
                    value={noteDraft.get(String(partyNo)) ?? ""}
                    canManage={canManage}
                    onChange={(t) => setNoteAt(partyNo, t)}
                  />
                  {activity.bosses.length > 0 && (
                    <div className="mb-2 flex flex-wrap justify-center gap-1">
                      {activity.bosses.map((b) => (
                        <span
                          key={b}
                          className="badge"
                          style={{
                            background: "var(--red)",
                            color: "#fff",
                            display: "inline-flex",
                            alignItems: "center",
                            gap: 4,
                          }}
                        >
                          {BOSS_ICON[b] && (
                            <img
                              src={BOSS_ICON[b]}
                              alt=""
                              style={{
                                width: 20,
                                height: 20,
                                borderRadius: 5,
                                objectFit: "cover",
                                objectPosition: "top",
                              }}
                            />
                          )}
                          {b}
                        </span>
                      ))}
                    </div>
                  )}
                  {canContribute && (
                    <button
                      className={`btn-pixel mb-2 w-full ${isCleared ? "btn-ghost" : "btn-green"}`}
                      style={{ padding: "5px 10px", fontSize: "0.85rem" }}
                      onClick={() => toggleCleared(partyNo)}
                    >
                      {isCleared ? "↺ ยกเลิกเคลียร์" : "✓ ยืนยันเคลียร์"}
                    </button>
                  )}
                  </div>
                  <div className="flex flex-col gap-1">
                    {Array.from({ length: activity.partySize }, (_, s) => {
                      const slotNo = s + 1;
                      const memberId = draft.get(`${partyNo}:${slotNo}`);
                      const filled = memberId
                        ? memberById.get(memberId)
                        : undefined;
                      const hl =
                        !!highlightName && filled?.ign === highlightName;
                      const isAbsent = !!filled && absentDraft.has(`${partyNo}:${slotNo}`);
                      const isLeader = !!filled && slotNo === 1; // ช่องแรก = หัวหน้าปาร์ตี้
                      const isVice = !!filled && slotNo === 2; // ช่องสอง = รองหัวหน้าปาร์ตี้
                      const conflict =
                        canManage &&
                        !!memberId &&
                        slotHasTimeConflict(memberId, partyNo);
                      return (
                        <div
                          key={slotNo}
                          className={`slot ${filled ? "slot--filled" : ""} ${
                            canManage ? "slot--clickable" : ""
                          }`}
                          style={{
                            minHeight: 34,
                            padding: "3px 10px",
                            // "ไม่มา" = กรอบส้มเด่นสุด (อยู่เหนือทุกสถานะ) — ไม่โดน dim ตอนเคลียร์
                            ...(isAbsent
                              ? {
                                  background: "rgba(232,146,12,0.18)",
                                  borderColor: "var(--orange)",
                                  boxShadow: "0 0 0 2px var(--orange)",
                                }
                              : conflict
                              ? {
                                  // เวลาชนกับปาร์ตี้อื่น = กรอบแดงเตือน
                                  background: "rgba(220,70,70,0.14)",
                                  borderColor: "var(--red)",
                                  boxShadow: "0 0 0 2px var(--red)",
                                }
                              : hl
                                ? {
                                    background: "var(--gold)",
                                    borderColor: "var(--orange)",
                                    boxShadow: "0 0 0 2px var(--orange)",
                                  }
                                : isLeader
                                  ? {
                                      borderColor: "var(--gold)",
                                      boxShadow: "inset 4px 0 0 var(--gold)",
                                    }
                                  : isVice
                                    ? {
                                        borderColor: "#c8ccd2",
                                        boxShadow: "inset 4px 0 0 #c8ccd2",
                                      }
                                    : null),
                            // เคลียร์แล้ว → ทำเทาเฉพาะช่องที่ "มา" (ช่องไม่มาคงสีส้มไว้)
                            ...(isCleared && !isAbsent
                              ? { filter: "grayscale(0.92)", opacity: 0.7 }
                              : null),
                          }}
                          onClick={() => handleSlot(partyNo, slotNo)}
                          draggable={canManage && !!filled}
                          onDragStart={() =>
                            canManage &&
                            filled &&
                            setDragFrom({ partyNo, slotNo })
                          }
                          onDragOver={(e) => canManage && e.preventDefault()}
                          onDrop={(e) => {
                            if (!canManage || !dragFrom) return;
                            e.preventDefault();
                            moveSlot(dragFrom, { partyNo, slotNo });
                            setDragFrom(null);
                          }}
                          onDragEnd={() => setDragFrom(null)}
                          title={
                            canManage
                              ? filled
                                ? "ลากเพื่อสลับ · คลิกเพื่อเปลี่ยนคน"
                                : "คลิกเพื่อใส่คน · ลากคนมาวาง"
                              : undefined
                          }
                        >
                          <span
                            className="font-display text-ink-soft"
                            style={{ fontSize: 14, width: 18, fontWeight: 600 }}
                            title={
                              isLeader
                                ? "หัวหน้าปาร์ตี้"
                                : isVice
                                  ? "รองหัวหน้าปาร์ตี้"
                                  : undefined
                            }
                          >
                            {isLeader ? (
                              "👑"
                            ) : isVice ? (
                              <span
                                style={{
                                  filter: "grayscale(1) brightness(1.35)",
                                }}
                              >
                                👑
                              </span>
                            ) : (
                              slotNo
                            )}
                          </span>
                          {filled ? (
                            <>
                              <span
                                className="truncate flex-1"
                                style={{
                                  fontSize: 18,
                                  color: hl ? "var(--wood)" : "var(--ink)",
                                  fontWeight: hl ? 700 : undefined,
                                }}
                                title={
                                  conflict
                                    ? "เวลานัดชนกับปาร์ตี้อื่น"
                                    : undefined
                                }
                              >
                                {isAbsent ? "🚫 " : conflict ? "⚠️ " : hl ? "⭐ " : ""}
                                {filled.ign}
                              </span>
                              {/* เคลียร์แล้ว: ไม่มีปุ่มแก้ — ช่องที่มาร์คไว้โชว์ป้าย "ไม่มา" (กดไม่ได้) */}
                              {isCleared && isAbsent && (
                                <span
                                  className="badge shrink-0"
                                  style={{ background: "var(--orange)", color: "#fff" }}
                                >
                                  ไม่มา
                                </span>
                              )}
                              {/* ทุกคนในห้อง: เมนู ⋯ → ไม่มา (ผู้จัดการมี ✕ ลบเพิ่ม) · ซ่อนเมื่อเคลียร์แล้ว */}
                              {canContribute && !isCleared && (
                                <div className="relative shrink-0">
                                  <button
                                    className="badge"
                                    style={{
                                      cursor: "pointer",
                                      background: isAbsent
                                        ? "var(--orange)"
                                        : "var(--paper-3)",
                                      color: isAbsent ? "#fff" : "var(--ink-soft)",
                                    }}
                                    title="ตัวเลือก"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setSlotMenu((cur) =>
                                        cur === `${partyNo}:${slotNo}`
                                          ? null
                                          : `${partyNo}:${slotNo}`,
                                      );
                                    }}
                                  >
                                    {isAbsent ? "🚫" : "⋯"}
                                  </button>
                                  {slotMenu === `${partyNo}:${slotNo}` && (
                                    <>
                                      <div
                                        className="fixed inset-0 z-20"
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          setSlotMenu(null);
                                        }}
                                      />
                                      <div
                                        className="panel"
                                        style={{
                                          position: "absolute",
                                          right: 0,
                                          top: "calc(100% + 4px)",
                                          zIndex: 25,
                                          padding: 6,
                                          minWidth: 130,
                                        }}
                                        onClick={(e) => e.stopPropagation()}
                                      >
                                        <ul className="flex flex-col gap-1">
                                          <li>
                                            <button
                                              className="slot slot--clickable w-full"
                                              onClick={() => {
                                                toggleAbsent(partyNo, slotNo);
                                                setSlotMenu(null);
                                              }}
                                            >
                                              {isAbsent ? "↺ ยกเลิกไม่มา" : "🚫 ไม่มา"}
                                            </button>
                                          </li>
                                          {canManage && (
                                            <li>
                                              <button
                                                className="slot slot--clickable w-full"
                                                style={{ color: "var(--red)" }}
                                                onClick={() => {
                                                  clearSlot(partyNo, slotNo);
                                                  setSlotMenu(null);
                                                }}
                                              >
                                                ✕
                                              </button>
                                            </li>
                                          )}
                                        </ul>
                                      </div>
                                    </>
                                  )}
                                </div>
                              )}
                            </>
                          ) : (
                            <span
                              className="text-ink-soft"
                              style={{ fontSize: 16 }}
                            >
                              {canManage ? "+ ว่าง" : "ว่าง"}
                            </span>
                          )}
                        </div>
                      );
                    })}
                  </div>

                  {/* รูปสถิติแนบใต้ปาร์ตี้ — แสดงเฉพาะกิจกรรมที่ตั้งให้เก็บภาพสถิติ */}
                  {activity.collectStats && (
                    <div style={dimStyle}>
                      <PartyImages
                        guildId={guild.id}
                        activityId={activity.id}
                        partyNo={partyNo}
                        bosses={activity.bosses}
                        images={images.filter((im) => im.partyNo === partyNo)}
                        canManage={canContribute}
                        onUploaded={(im) => setImages((p) => [...p, im])}
                        onDeleted={(imgId) =>
                          setImages((p) => p.filter((x) => x.id !== imgId))
                        }
                      />
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* คนที่ยังไม่ถูกจัดเข้าปาร์ตี้ (มี boss ตรง) */}
          {pickList.length > 0 && (
            <div className="panel-inset mt-3 p-2">
              <p className="mb-1 text-ink-soft" style={{ fontSize: 14 }}>
                รอจัดวางเข้าปาร์ตี้ ({pickList.length})
              </p>
              <div className="flex flex-wrap gap-1">
                {pickList.map((m) => (
                  <span
                    key={m.id}
                    className="badge"
                    style={{
                      background: "var(--paper-2)",
                      color: "var(--ink)",
                      fontSize: 13,
                    }}
                  >
                    {m.ign}
                  </span>
                ))}
              </div>
            </div>
          )}
        </>
      )}

      {/* ตัวเลือกสมาชิกตอนจัดเข้า slot */}
      {canManage &&
        picking &&
        picking.activityId === activity.id &&
        (() => {
          return (
            <div
              className="fixed inset-0 z-40 flex items-center justify-center p-4"
              style={{ background: "rgba(0,0,0,0.7)" }}
              onClick={() => setPicking(null)}
            >
              <div
                className="panel max-h-[80vh] w-full max-w-sm overflow-auto p-4"
                onClick={(e) => e.stopPropagation()}
              >
                <h3 className="mb-1 text-orange">เลือกคนลง</h3>
                <p className="mb-2 text-ink-soft" style={{ fontSize: 15 }}>
                  ปาร์ตี้ {picking.partyNo} · ช่อง {picking.slotNo}
                </p>
                <input
                  className="input-pixel mb-3"
                  style={{ width: "100%" }}
                  placeholder="🔍 ค้นหาชื่อ..."
                  value={pickQuery}
                  autoFocus
                  onChange={(e) => setPickQuery(e.target.value)}
                />
                {pickList.length === 0 ? (
                  <p className="text-ink-soft">ทุกคนถูกจัดลงตารางบอสนี้แล้ว</p>
                ) : shownPick.length === 0 ? (
                  <p className="text-ink-soft">ไม่พบชื่อที่ค้นหา</p>
                ) : (
                  <ul className="flex flex-col gap-2">
                    {shownPick.map((m) => (
                      <li
                        key={m.id}
                        className="slot slot--clickable"
                        onClick={() => pick(m.id)}
                      >
                        {m.role === "leader" ? (
                          <span style={{ fontSize: 16 }}>👑</span>
                        ) : (
                          <Mushroom size={20} />
                        )}
                        <span
                          className="min-w-0 flex-1"
                          style={{ fontSize: 18 }}
                        >
                          {m.ign}
                        </span>
                        <BossTags bosses={m.bosses} size={18} />
                      </li>
                    ))}
                  </ul>
                )}
                <button
                  className="btn-pixel btn-ghost mt-3"
                  onClick={() => setPicking(null)}
                >
                  ปิด
                </button>
              </div>
            </div>
          );
        })()}

      {editOpen && (
        <EditActivityModal
          guildId={guild.id}
          activity={activity}
          onClose={() => setEditOpen(false)}
          onSaved={() => {
            setEditedAt(new Date().toISOString()); // อัปเดตเวลาแก้ไขล่าสุดทันที (ไม่รอ refetch)
            onChanged();
          }}
        />
      )}

      <ConfirmModal
        open={!!timeConflictWarn}
        title="⚠️ มีสมาชิกเวลาชนกับตารางอื่น"
        message={
          timeConflictWarn ? (
            <>
              <div className="mb-2">
                หลังเปลี่ยนเวลานัด สมาชิกเหล่านี้มีเวลาชนกับปาร์ตี้อื่น:
              </div>
              {groupConflicts(timeConflictWarn.items).map((g, i) => (
                <div key={i} className="mb-2">
                  <div style={{ color: "var(--ink)", fontWeight: 600 }}>
                    {g.title} ปาร์ตี้ {g.partyNo} ({fmtPartyTime(g.time)})
                  </div>
                  {g.igns.map((ign, j) => (
                    <div key={j} style={{ fontSize: 15 }}>
                      {ign}
                    </div>
                  ))}
                </div>
              ))}
            </>
          ) : (
            ""
          )
        }
        confirmLabel="เข้าใจแล้ว"
        confirmClass=""
        onConfirm={() => setTimeConflictWarn(null)}
        onCancel={() => setTimeConflictWarn(null)}
      />

      <ConfirmModal
        open={!!pendingPick}
        title="⚠️ เวลานัดทับซ้อน"
        message={
          pendingPick ? (
            <>
              <div className="mb-2">
                {pendingPick.ign} มีปาร์ตี้เวลาทับกันอยู่แล้ว —
                ยืนยันจัดลงเวลาซ้ำ?
              </div>
              {groupConflicts(
                pendingPick.conflicts.map((c) => ({
                  ign: pendingPick.ign,
                  title: c.title,
                  partyNo: c.partyNo,
                  time: c.time,
                })),
              ).map((g, i) => (
                <div key={i} className="mb-2">
                  <div style={{ color: "var(--ink)", fontWeight: 600 }}>
                    {g.title} ปาร์ตี้ {g.partyNo} ({fmtPartyTime(g.time)})
                  </div>
                  {g.igns.map((ign, j) => (
                    <div key={j} style={{ fontSize: 15 }}>
                      {ign}
                    </div>
                  ))}
                </div>
              ))}
            </>
          ) : (
            ""
          )
        }
        confirmLabel="ยืนยันลง"
        confirmClass=""
        onConfirm={() =>
          pendingPick &&
          applyPick(
            pendingPick.memberId,
            pendingPick.partyNo,
            pendingPick.slotNo,
          )
        }
        onCancel={() => setPendingPick(null)}
      />

      <ConfirmModal
        open={resetConfirmOpen}
        title="รีเซ็ตการแก้ไข"
        message="ยกเลิกการจัดสมาชิกที่ยังไม่บันทึก กลับไปเป็นค่าเดิม?"
        confirmLabel="รีเซ็ต"
        onConfirm={resetDraft}
        onCancel={() => setResetConfirmOpen(false)}
      />

      <ConfirmModal
        open={deleteOpen}
        title="ลบตารางบอส"
        message={`ลบตารางบอส "${activity.title}" และการจัดปาร์ตี้ทั้งหมด?`}
        confirmLabel="ลบ"
        confirmClass="btn-red"
        busy={deleting}
        error={deleteError}
        onConfirm={doDelete}
        onCancel={() => setDeleteOpen(false)}
      />
    </article>
  );
}

function CreateActivityForm({
  guildId,
  weekStart,
  onCreated,
}: {
  guildId: string;
  weekStart: string;
  onCreated: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [bosses, setBosses] = useState<string[]>([]);
  const [partyCount, setPartyCount] = useState(DEFAULT_PARTY_COUNT);
  const [partySize, setPartySize] = useState(DEFAULT_PARTY_SIZE);
  const [collectStats, setCollectStats] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  function toggleBoss(b: string) {
    setBosses((cur) =>
      cur.includes(b) ? cur.filter((x) => x !== b) : [...cur, b],
    );
  }

  async function submit() {
    if (!title.trim()) return setError("ใส่ชื่อตารางบอส");
    setBusy(true);
    setError("");
    try {
      await createActivity(guildId, {
        title: title.trim(),
        bosses,
        partyCount,
        partySize,
        collectStats,
        weekStart,
      });
      setTitle("");
      setBosses([]);
      setPartyCount(DEFAULT_PARTY_COUNT);
      setPartySize(DEFAULT_PARTY_SIZE);
      setCollectStats(true);
      setOpen(false);
      onCreated();
    } catch (e) {
      setError(e instanceof Error ? e.message : "สร้างไม่สำเร็จ");
    } finally {
      setBusy(false);
    }
  }

  if (!open) {
    return (
      <button className="btn-pixel btn-blue" onClick={() => setOpen(true)}>
        + สร้างตารางบอส
      </button>
    );
  }

  return (
    <div className="panel w-full basis-full p-4">
      <h3 className="mb-3 text-orange">สร้างตารางบอสใหม่</h3>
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

      {error && (
        <p className="mb-3 text-red" style={{ fontSize: 15 }}>
          ⚠ {error}
        </p>
      )}

      <div className="flex gap-2">
        <button className="btn-pixel btn-ghost" onClick={() => setOpen(false)}>
          ยกเลิก
        </button>
        <button className="btn-pixel" disabled={busy} onClick={submit}>
          {busy ? "..." : "สร้าง"}
        </button>
      </div>
    </div>
  );
}

function clampInt(raw: string, min: number, max: number): number {
  const n = parseInt(raw.replace(/[^0-9]/g, ""), 10);
  if (!Number.isFinite(n)) return min;
  return Math.min(max, Math.max(min, n));
}

// หมายเหตุต่อปาร์ตี้ — controlled (แก้ใน draft เฉยๆ บันทึกพร้อมปุ่ม "บันทึก" ของการ์ด)
function PartyTime({
  value,
  canManage,
  onChange,
  onDone,
}: {
  value: PartyTime | null;
  canManage: boolean;
  onChange: (t: PartyTime | null) => void;
  onDone?: () => void;
}) {
  const [editing, setEditing] = useState(false);

  if (editing && canManage) {
    const v = value ?? DEFAULT_PARTY_TIME;
    return (
      <div
        className="mb-2 flex flex-col items-center gap-2"
        style={{
          background: "var(--paper-2)",
          border: "2px solid var(--wood-soft)",
          borderRadius: 8,
          padding: "6px",
        }}
      >
        <div className="flex flex-wrap items-center justify-center gap-1">
          <select
            className="input-pixel"
            style={{ padding: "3px 6px", fontSize: 14, width: "auto" }}
            value={v.day}
            onChange={(e) => onChange({ ...v, day: Number(e.target.value) })}
          >
            {DAY_LABELS.map((d, i) => (
              <option key={i} value={i}>
                {d}
              </option>
            ))}
          </select>
          <input
            type="time"
            className="input-pixel"
            style={{ padding: "3px 6px", fontSize: 14, width: "auto" }}
            value={v.start}
            onChange={(e) =>
              onChange({ ...v, start: e.target.value || "20:00" })
            }
          />
        </div>
        <div className="flex items-center justify-center gap-2">
          <button
            className="btn-pixel btn-green"
            style={{ padding: "3px 12px", fontSize: "0.8rem" }}
            onClick={() => {
              setEditing(false);
              onDone?.();
            }}
          >
            เสร็จ
          </button>
          <button
            className="btn-pixel btn-ghost"
            style={{ padding: "3px 12px", fontSize: "0.8rem" }}
            onClick={() => {
              onChange(null);
              setEditing(false);
            }}
          >
            ลบเวลา
          </button>
        </div>
      </div>
    );
  }

  if (!canManage) {
    return value ? (
      <p className="mb-2 text-center text-ink-soft" style={{ fontSize: 14 }}>
        🕒 {fmtPartyTime(value)}
      </p>
    ) : null;
  }

  // ผู้จัดการ: มีเวลา = ป้ายกดแก้ได้, ไม่มี = ปุ่มเพิ่มเวลา
  return value ? (
    <button
      className="mb-2 flex w-full items-center justify-center gap-1"
      style={{
        fontSize: 14,
        color: "var(--ink)",
        background: "var(--paper-2)",
        border: "2px dashed var(--wood-soft)",
        borderRadius: 8,
        padding: "3px 8px",
      }}
      title="คลิกเพื่อแก้เวลานัด"
      onClick={() => setEditing(true)}
    >
      🕒 {fmtPartyTime(value)} ✏️
    </button>
  ) : (
    <button
      className="btn-pixel btn-ghost mb-2 w-full"
      style={{ padding: "3px 8px", fontSize: "0.8rem" }}
      onClick={() => {
        onChange(DEFAULT_PARTY_TIME);
        setEditing(true);
      }}
    >
      🕒 + เพิ่มเวลานัด
    </button>
  );
}

// สรุปภาพรวมสัปดาห์ที่เลือก — คำนวณจากข้อมูลที่มี (ไม่แตะ API)
function WeekSummary({
  members,
  activities,
}: {
  members: GuildDetail["members"];
  activities: PublicActivity[];
}) {
  // ปาร์ตี้รวม + ที่เคลียร์แล้ว (clearedParties นับเฉพาะที่อยู่ในขอบเขต partyCount)
  const totalParties = activities.reduce((s, a) => s + a.partyCount, 0);
  const clearedParties = activities.reduce(
    (s, a) => s + a.clearedParties.filter((n) => n >= 1 && n <= a.partyCount).length,
    0,
  );
  const pct = totalParties ? Math.round((clearedParties / totalParties) * 100) : 0;
  const fullyClearedTables = activities.filter(
    (a) => a.partyCount > 0 && a.clearedParties.length >= a.partyCount,
  ).length;

  // สมาชิกที่ยังไม่ถูกจัดเข้าตารางใดเลยในสัปดาห์นี้
  const assigned = new Set<string>();
  for (const a of activities) for (const s of a.signups) assigned.add(s.memberId);
  const unassigned = members.filter((m) => !assigned.has(m.id));

  const stat = (label: string, value: string) => (
    <div className="flex flex-col items-center" style={{ minWidth: 64 }}>
      <span className="text-ink" style={{ fontSize: 22, fontWeight: 700 }}>
        {value}
      </span>
      <span className="text-ink-soft" style={{ fontSize: 13 }}>
        {label}
      </span>
    </div>
  );

  return (
    <div className="panel-inset p-3">
      <div className="mb-2 flex items-center gap-2 text-ink-soft" style={{ fontSize: 14 }}>
        📊 ภาพรวมสัปดาห์นี้
      </div>

      <div className="mb-3 flex flex-wrap items-center justify-around gap-3">
        {stat("ตารางบอส", String(activities.length))}
        {stat("ปาร์ตี้เคลียร์", `${clearedParties}/${totalParties}`)}
        {stat("ตารางจบ", String(fullyClearedTables))}
        {stat("สมาชิก", String(members.length))}
      </div>

      {/* progress bar เคลียร์ */}
      <div
        style={{
          height: 14,
          borderRadius: 8,
          background: "var(--paper-2)",
          border: "1px solid var(--wood-soft)",
          overflow: "hidden",
        }}
      >
        <div
          style={{
            width: `${pct}%`,
            height: "100%",
            background: pct === 100 ? "var(--green)" : "var(--orange)",
            transition: "width 0.3s",
          }}
        />
      </div>
      <p className="mt-1 text-center text-ink-soft" style={{ fontSize: 13 }}>
        เคลียร์แล้ว {pct}%
      </p>

      {unassigned.length > 0 && (
        <details className="mt-2">
          <summary
            className="cursor-pointer text-ink-soft"
            style={{ fontSize: 14 }}
          >
            🪑 ยังไม่ถูกจัดเข้าตาราง ({unassigned.length})
          </summary>
          <div className="mt-1 flex flex-wrap gap-1">
            {unassigned.map((m) => (
              <span
                key={m.id}
                className="badge"
                style={{ background: "var(--paper-2)", color: "var(--ink)", fontSize: 13 }}
              >
                {m.ign}
              </span>
            ))}
          </div>
        </details>
      )}
    </div>
  );
}

type PartyImg = { id: string; partyNo: number; boss: string; url: string };

const MAX_IMG_PER_BOSS = 4; // แนบรูปสถิติได้ไม่เกิน 4 รูปต่อบอส/ปาร์ตี้ (sync กับ backend)

// รูปสถิติแนบใต้ปาร์ตี้ — หัวข้อ + ไอคอนบอสตามกิจกรรม → คลิกเปิด dialog ดู/แนบ/ลบ
// canManage ที่นี่ = "สิทธิ์แก้รูป" รับค่า canContribute (หัวกิลด์/admin/ผู้ชม) — ผู้ชมแนบ/ลบได้
function PartyImages({
  guildId,
  activityId,
  partyNo,
  bosses,
  images,
  canManage,
  onUploaded,
  onDeleted,
}: {
  guildId: string;
  activityId: string;
  partyNo: number;
  bosses: string[];
  images: PartyImg[];
  canManage: boolean;
  onUploaded: (im: PartyImg) => void;
  onDeleted: (imgId: string) => void;
}) {
  const [busyBoss, setBusyBoss] = useState<string | null>(null);
  const [err, setErr] = useState("");
  const [lightbox, setLightbox] = useState<string | null>(null);
  const [confirmDelId, setConfirmDelId] = useState<string | null>(null);
  const [openBoss, setOpenBoss] = useState<string | null>(null); // dialog ดูสถิติของบอส

  // ESC ปิด overlay ทีละชั้น (บนสุดก่อน): ยืนยันลบ → ดูรูปเต็ม → dialog สถิติ
  useEffect(() => {
    if (!openBoss && !lightbox && !confirmDelId) return;
    function onKey(e: KeyboardEvent) {
      if (e.key !== "Escape") return;
      if (confirmDelId) setConfirmDelId(null);
      else if (lightbox) setLightbox(null);
      else if (openBoss) setOpenBoss(null);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [openBoss, lightbox, confirmDelId]);

  const handleFile = useCallback(
    async (boss: string, file: File | undefined) => {
      if (!file) return;
      setBusyBoss(boss);
      setErr("");
      try {
        const { image } = await uploadPartyImage(
          guildId,
          activityId,
          file,
          partyNo,
          boss,
        );
        onUploaded(image);
      } catch (e) {
        setErr(e instanceof Error ? e.message : "อัปโหลดไม่สำเร็จ");
      } finally {
        setBusyBoss(null);
      }
    },
    [guildId, activityId, partyNo, onUploaded],
  );

  // วางรูปจาก clipboard (Ctrl+V) ตอนเปิด dialog สถิติ → อัปโหลดเข้าบอสนั้นทันที
  // (เพดานจำนวนรูปให้ backend คุม ถ้าเกินจะโชว์ error ที่ catch ของ handleFile)
  useEffect(() => {
    if (!openBoss || !canManage) return;
    const boss = openBoss;
    function onPaste(e: ClipboardEvent) {
      const items = e.clipboardData?.items;
      if (!items) return;
      const imgItem = Array.from(items).find((it) =>
        it.type.startsWith("image/"),
      );
      const file = imgItem?.getAsFile();
      if (!file) return;
      e.preventDefault();
      handleFile(boss, file);
    }
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  }, [openBoss, canManage, handleFile]);

  if (bosses.length === 0) return null; // ไม่มีบอสให้ tag

  async function handleDelete(imgId: string) {
    setErr("");
    try {
      await deletePartyImage(guildId, activityId, imgId);
      onDeleted(imgId);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "ลบไม่สำเร็จ");
    }
  }

  // ผู้ชม: โชว์เฉพาะบอสที่มีรูป · ผู้จัดการ: โชว์ทุกบอสเพื่อให้แนบได้
  const shownBosses = canManage
    ? bosses
    : bosses.filter((b) => images.some((im) => im.boss === b));
  if (shownBosses.length === 0) return null;

  const dialogImgs = openBoss
    ? images.filter((im) => im.boss === openBoss)
    : [];

  return (
    <div className="mt-2">
      {/* หัวข้อ + แถวไอคอนบอสตามกิจกรรม */}
      <div
        className="mb-1 flex items-center gap-1 text-ink-soft"
        style={{ fontSize: 13 }}
      >
        📊 {canManage ? "อัปโหลดสถิติ" : "สถิติบอส"}
      </div>
      <div className="flex flex-wrap gap-1">
        {shownBosses.map((boss) => {
          const count = images.filter((im) => im.boss === boss).length;
          return (
            <button
              key={boss}
              className="flex items-center gap-1"
              style={{
                background: "var(--paper-2)",
                border: "2px solid var(--wood-soft)",
                borderRadius: 10,
                padding: "3px 8px",
                cursor: "pointer",
              }}
              title={`ดูสถิติ ${boss}`}
              onClick={(e) => {
                e.stopPropagation();
                setErr("");
                setOpenBoss(boss);
              }}
            >
              {BOSS_ICON[boss] && (
                <img
                  src={BOSS_ICON[boss]}
                  alt=""
                  style={{ width: 22, height: 22, borderRadius: 5 }}
                />
              )}
              <span style={{ fontSize: 13, color: "var(--ink)" }}>{boss}</span>
              <span
                className="badge"
                style={{
                  background: count ? "var(--orange)" : "var(--paper-3)",
                  color: count ? "#fff" : "var(--ink-soft)",
                  padding: "0 6px",
                }}
              >
                {count}
              </span>
            </button>
          );
        })}
      </div>

      {/* overlay ทั้งหมด portal ออก document.body — กัน party ที่ "เคลียร์แล้ว"
          (filter: grayscale) ดึง position:fixed มาอิง box ตัวเองแทน viewport */}
      {(openBoss || lightbox || confirmDelId) &&
        createPortal(
          <>
            {/* dialog ดูภาพสถิติของบอสที่เลือก */}
            {openBoss && (
              <div
                className="fixed inset-0 z-50 flex items-center justify-center p-4"
                style={{ background: "rgba(0,0,0,0.6)" }}
                onClick={() => setOpenBoss(null)}
              >
                <div
                  className="panel max-h-[88vh] w-full max-w-md overflow-y-auto p-5"
                  onClick={(e) => e.stopPropagation()}
                >
                  <div className="flex items-center justify-between gap-2">
                    <h3
                      className="flex items-center gap-2 text-orange"
                      style={{ margin: 0 }}
                    >
                      {BOSS_ICON[openBoss] && (
                        <img
                          src={BOSS_ICON[openBoss]}
                          alt=""
                          style={{ width: 28, height: 28, borderRadius: 6 }}
                        />
                      )}
                      {openBoss}
                    </h3>
                    <button
                      className="btn-pixel btn-ghost"
                      style={{ padding: "2px 10px" }}
                      onClick={() => setOpenBoss(null)}
                    >
                      ✕
                    </button>
                  </div>
                  <p className="mt-1 text-ink-soft" style={{ fontSize: 14 }}>
                    ปาร์ตี้ {partyNo} · {dialogImgs.length}/{MAX_IMG_PER_BOSS}{" "}
                    รูป
                  </p>
                  {canManage && dialogImgs.length < MAX_IMG_PER_BOSS && (
                    <p className="text-ink-soft" style={{ fontSize: 13 }}>
                      💡 แคปรูปแล้วกด Ctrl+V วางได้เลย
                    </p>
                  )}
                  <hr className="divider my-3" />

                  {err && (
                    <p className="mb-2 text-red" style={{ fontSize: 14 }}>
                      ⚠ {err}
                    </p>
                  )}

                  <div className="flex flex-wrap gap-2">
                    {dialogImgs.map((im) => (
                      <div
                        key={im.id}
                        style={{ position: "relative", width: 90, height: 90 }}
                      >
                        <img
                          src={im.url}
                          alt={openBoss}
                          onClick={() => setLightbox(im.url)}
                          style={{
                            width: 90,
                            height: 90,
                            objectFit: "cover",
                            borderRadius: 8,
                            cursor: "pointer",
                            border: "1px solid var(--wood-soft)",
                          }}
                        />
                        {canManage && (
                          <button
                            className="badge"
                            style={{
                              position: "absolute",
                              top: -6,
                              right: -6,
                              cursor: "pointer",
                              background: "var(--red)",
                              color: "#fff",
                              padding: "0 6px",
                            }}
                            title="ลบรูป"
                            onClick={() => setConfirmDelId(im.id)}
                          >
                            ✕
                          </button>
                        )}
                      </div>
                    ))}
                    {canManage && dialogImgs.length < MAX_IMG_PER_BOSS && (
                      <label
                        className="slot slot--clickable"
                        style={{
                          width: 90,
                          height: 90,
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                          fontSize: 26,
                          cursor: "pointer",
                        }}
                        title="แนบรูปสถิติ"
                      >
                        {busyBoss === openBoss ? "…" : "＋"}
                        <input
                          type="file"
                          accept="image/*"
                          hidden
                          disabled={busyBoss === openBoss}
                          onChange={(e) => {
                            handleFile(openBoss, e.target.files?.[0]);
                            e.target.value = "";
                          }}
                        />
                      </label>
                    )}
                    {dialogImgs.length === 0 && !canManage && (
                      <p className="text-ink-soft" style={{ fontSize: 14 }}>
                        ยังไม่มีรูปสถิติ
                      </p>
                    )}
                  </div>
                </div>
              </div>
            )}

            {lightbox && (
              <div
                className="fixed inset-0 z-50 flex items-center justify-center p-4"
                style={{ background: "rgba(0,0,0,0.85)" }}
                onClick={() => setLightbox(null)}
              >
                <img
                  src={lightbox}
                  alt=""
                  style={{
                    maxWidth: "100%",
                    maxHeight: "90vh",
                    borderRadius: 8,
                  }}
                />
              </div>
            )}
            <ConfirmModal
              open={!!confirmDelId}
              title="ลบรูป"
              message="เอารูปนี้ออกจากการแสดงผล?"
              confirmLabel="ลบ"
              onConfirm={() => {
                if (confirmDelId) handleDelete(confirmDelId);
                setConfirmDelId(null);
              }}
              onCancel={() => setConfirmDelId(null)}
            />
          </>,
          document.body,
        )}
    </div>
  );
}

function PartyNote({
  value,
  canManage,
  onChange,
}: {
  value: string;
  canManage: boolean;
  onChange: (text: string) => void;
}) {
  const [editing, setEditing] = useState(false);

  if (editing && canManage) {
    return (
      <input
        className="input-pixel mb-2"
        style={{ fontSize: 15, padding: "4px 8px" }}
        value={value}
        maxLength={300}
        autoFocus
        placeholder="หมายเหตุปาร์ตี้..."
        onChange={(e) => onChange(e.target.value)}
        onBlur={() => setEditing(false)}
        onKeyDown={(e) => {
          if (e.key === "Enter") e.currentTarget.blur();
        }}
      />
    );
  }

  if (!canManage) {
    return value ? (
      <p
        className="mb-2 text-center text-ink-soft"
        style={{ fontSize: 15, lineHeight: 1.3 }}
      >
        {value}
      </p>
    ) : null;
  }

  // ทำให้ดูออกว่ากดแก้ได้: ขอบประ + ไอคอนดินสอ
  return value ? (
    <button
      className="mb-2 flex w-full cursor-pointer items-center gap-1"
      style={{
        fontSize: 15,
        lineHeight: 1.3,
        color: "var(--ink)",
        background: "var(--paper-2)",
        border: "2px dashed var(--wood-soft)",
        borderRadius: 8,
        padding: "3px 8px",
      }}
      title="คลิกเพื่อแก้หมายเหตุ"
      onClick={() => setEditing(true)}
    >
      <span className="min-w-0 flex-1 truncate text-center">{value}</span>
      <span style={{ fontSize: 13, opacity: 0.75 }}>✏️</span>
    </button>
  ) : (
    <button
      className="mb-2 block w-full cursor-pointer text-center text-ink-soft"
      style={{
        fontSize: 14,
        background: "transparent",
        border: "2px dashed var(--wood-soft)",
        borderRadius: 8,
        padding: "4px 8px",
      }}
      onClick={() => setEditing(true)}
    >
      + เพิ่มหมายเหตุ
    </button>
  );
}
