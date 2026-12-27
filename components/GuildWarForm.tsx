"use client";
/* eslint-disable @next/next/no-img-element */

import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  createWar,
  deleteWarImage,
  readWarScreenshot,
  updateWar,
  uploadWarImage,
} from "@/lib/api";
import {
  formatWarDate,
  MAX_WAR_IMAGES,
  normalizeName,
  parseDamageText,
  resultFromScore,
  todayKey,
  WAR_RESULT,
  WAR_ROOM_SIZE,
  WAR_STAGES,
  WAR_STATUS,
  type PublicWar,
  type PublicWarEntry,
  type WarReadResult,
  type WarResult,
  type WarStatus,
} from "@/lib/guildWar";
import { shrinkForUpload } from "@/lib/image";
import type { GuildDetail } from "@/lib/serialize";
import { saveWarKey } from "@/lib/warKeys";
import { ConfirmModal } from "./ConfirmModal";

type Row = { status: WarStatus | null; damage: string };
type Extra = Row & { ign: string }; // ชื่อที่ไม่อยู่ในรายชื่อสมาชิก
type Roster = {
  rows: Record<string, Row>; // memberId → สถานะ
  extras: Extra[];
  aliases: Record<string, string>; // ชื่อที่ AI อ่านได้ → memberId ที่คนจับคู่ให้เอง
};
type NewImage = {
  id: string;
  file: File;
  url: string;
  state: "new" | "done" | "error";
  msg: string;
};

const NO_ROW: Row = { status: null, damage: "" };

function initRoster(guild: GuildDetail, war: PublicWar | null): Roster {
  const rows: Record<string, Row> = {};
  // นัดใหม่: ทุกคน "ไม่มา" ไว้ก่อน แล้วติ๊กคนที่มา
  // แก้นัดเก่า: คนที่เข้ากิลด์ทีหลังไม่มีข้อมูล = ไม่นับ
  for (const m of guild.members) {
    rows[m.id] = war ? NO_ROW : { status: "absent", damage: "" };
  }
  const extras: Extra[] = [];
  for (const e of war?.entries ?? []) {
    const row = { status: e.status, damage: e.damage?.toString() ?? "" };
    if (e.memberId && rows[e.memberId]) rows[e.memberId] = row;
    else extras.push({ ...row, ign: e.ign });
  }
  return { rows, extras, aliases: {} };
}

// ดาเมจในแมตช์มีแต่เพิ่ม → หลายรูปอ่านได้ไม่เท่ากันให้ใช้ค่ามากสุด
function maxDamage(current: string, read: number | null): string {
  if (read === null) return current;
  const cur = parseDamageText(current);
  return typeof cur === "number" && cur >= read ? current : String(read);
}

function mergeRead(prev: Roster, read: WarReadResult["rows"]): Roster {
  const rows = { ...prev.rows };
  const extras = [...prev.extras];
  for (const r of read) {
    const key = normalizeName(r.name);
    const memberId = r.memberId ?? prev.aliases[key];
    if (memberId && rows[memberId]) {
      const damage = maxDamage(rows[memberId].damage, r.damage);
      rows[memberId] = { status: "joined", damage };
      continue;
    }
    const i = extras.findIndex((e) => normalizeName(e.ign) === key);
    const damage = maxDamage(i >= 0 ? extras[i].damage : "", r.damage);
    const extra: Extra = { ign: r.name, status: "joined", damage };
    if (i >= 0) extras[i] = extra;
    else extras.push(extra);
  }
  return { ...prev, rows, extras };
}

const intText = (v: number | null | undefined) => (v == null ? "" : String(v));
const toInt = (s: string) => (/^-?\d+$/.test(s) ? Number(s) : null);
const digits = (s: string) => s.replace(/\D/g, "").slice(0, 9);
const signed = (s: string) => (s.trim().startsWith("-") ? "-" : "") + digits(s);

// ฟอร์มลง/แก้สถิติ 1 นัด
export function GuildWarForm({
  guild,
  war,
  wars,
  canRead,
  onClose,
  onSaved,
}: {
  guild: GuildDetail;
  war: PublicWar | null; // null = ลงนัดใหม่
  wars: PublicWar[];
  canRead: boolean; // เปิดใช้อ่านรูปด้วย AI แล้ว
  onClose: () => void;
  onSaved: (notice: string) => void;
}) {
  const [warDate, setWarDate] = useState(war?.warDate ?? todayKey());
  const [opponent, setOpponent] = useState(war?.opponent ?? "");
  const [result, setResult] = useState<WarResult | null>(war?.result ?? null);
  const [our, setOur] = useState(intText(war?.ourScore));
  const [enemy, setEnemy] = useState(intText(war?.enemyScore));
  const [stages, setStages] = useState(() =>
    Array.from({ length: WAR_STAGES }, (_, i) => ({
      our: intText(war?.stages[i]?.our),
      enemy: intText(war?.stages[i]?.enemy),
    })),
  );
  const [seasonPoints, setSeasonPoints] = useState(intText(war?.seasonPoints));
  // นัดใหม่: ใช้ฤดูกาลเดียวกับนัดล่าสุด
  const [season, setSeason] = useState(
    intText(war ? war.season : wars[0]?.season),
  );
  const [note, setNote] = useState(war?.note ?? "");
  const [recordedBy, setRecordedBy] = useState(war?.recordedBy ?? "");
  const [roster, setRoster] = useState(() => initRoster(guild, war));
  const [images, setImages] = useState<NewImage[]>([]);
  const [removedIds, setRemovedIds] = useState<string[]>([]);
  const [search, setSearch] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [readNote, setReadNote] = useState("");
  const [confirmClose, setConfirmClose] = useState(false);

  // มีอะไรเปลี่ยนจากตอนเปิดฟอร์มไหม (กันปิดทิ้งงานที่กรอก)
  const sig = JSON.stringify([
    warDate, opponent, result, our, enemy, stages, seasonPoints, season,
    note, recordedBy, roster, images.map((im) => im.id), removedIds,
  ]);
  const [initialSig] = useState(sig);
  const dirty = sig !== initialSig;

  const keptImages = (war?.images ?? []).filter(
    (im) => !removedIds.includes(im.id),
  );
  const room = MAX_WAR_IMAGES - keptImages.length - images.length;

  // คืนหน่วยความจำของ preview ตอนปิดฟอร์ม
  const urls = useRef<string[]>([]);
  useEffect(() => {
    const list = urls.current;
    return () => list.forEach((u) => URL.revokeObjectURL(u));
  }, []);

  const addFiles = useCallback(
    async (files: File[]) => {
      const pics = files.filter((f) => f.type.startsWith("image/"));
      if (pics.length === 0) return;
      setError(
        pics.length > room ? `แนบได้ไม่เกิน ${MAX_WAR_IMAGES} รูปต่อนัด` : "",
      );
      for (const f of pics.slice(0, Math.max(0, room))) {
        try {
          const file = await shrinkForUpload(f);
          const url = URL.createObjectURL(file);
          urls.current.push(url);
          setImages((list) => [
            ...list,
            { id: crypto.randomUUID(), file, url, state: "new", msg: "" },
          ]);
        } catch (e) {
          setError(e instanceof Error ? e.message : "เปิดรูปไม่ได้");
        }
      }
    },
    [room],
  );

  // Ctrl+V วางรูปที่แคปได้เลย
  useEffect(() => {
    function onPaste(e: ClipboardEvent) {
      const files = Array.from(e.clipboardData?.files ?? []);
      if (!files.some((f) => f.type.startsWith("image/"))) return;
      e.preventDefault();
      addFiles(files);
    }
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  }, [addFiles]);

  function changeScore(nextOur: string, nextEnemy: string) {
    setOur(nextOur);
    setEnemy(nextEnemy);
    const a = toInt(nextOur);
    const b = toInt(nextEnemy);
    if (a !== null && b !== null) setResult(resultFromScore(a, b));
  }

  function changeStage(i: number, side: "our" | "enemy", value: string) {
    const next = stages.map((s, j) => (j === i ? { ...s, [side]: value } : s));
    setStages(next);
    // กรอกครบทุกด่าน → รวมเป็นแต้มรวมให้เลย
    if (next.every((s) => s.our && s.enemy)) {
      const sum = (k: "our" | "enemy") =>
        String(next.reduce((n, s) => n + Number(s[k]), 0));
      changeScore(sum("our"), sum("enemy"));
    }
  }

  async function readImages() {
    const targets = images.filter((im) => im.state !== "done");
    setBusy(true);
    setError("");
    setReadNote("");
    const settled = await Promise.allSettled(
      targets.map((im) => readWarScreenshot(guild.id, im.file)),
    );
    const names = new Set<string>();
    settled.forEach((r, i) => {
      const id = targets[i].id;
      const failed = r.status === "rejected";
      const msg = failed && r.reason instanceof Error ? r.reason.message : "";
      setImages((list) =>
        list.map((im) =>
          im.id === id ? { ...im, state: failed ? "error" : "done", msg } : im,
        ),
      );
      if (failed) return;
      const v = r.value;
      v.rows.forEach((row) => names.add(row.memberId ?? row.name));
      setRoster((prev) => mergeRead(prev, v.rows));
      if (v.opponent) setOpponent(v.opponent);
      if (v.season !== null) setSeason(String(v.season));
      if (v.seasonPoints !== null) setSeasonPoints(String(v.seasonPoints));
      if (v.stages.length > 0) {
        setStages((prev) =>
          prev.map((s, j) => ({
            our: intText(v.stages[j]?.our) || s.our,
            enemy: intText(v.stages[j]?.enemy) || s.enemy,
          })),
        );
      }
      if (v.ourScore !== null && v.enemyScore !== null) {
        changeScore(String(v.ourScore), String(v.enemyScore));
      }
    });
    const ok = settled.filter((r) => r.status === "fulfilled").length;
    if (ok > 0) {
      setReadNote(
        `อ่านแล้ว ${ok} รูป พบ ${names.size} ชื่อ — ตรวจตัวเลขกับรูปก่อนบันทึก`,
      );
    }
    setBusy(false);
  }

  function setRow(memberId: string, patch: Partial<Row>) {
    setRoster((prev) => ({
      ...prev,
      rows: {
        ...prev.rows,
        [memberId]: { ...(prev.rows[memberId] ?? NO_ROW), ...patch },
      },
    }));
  }

  // จับคู่ชื่อที่ AI หาไม่เจอเข้ากับสมาชิกจริง
  function linkExtra(index: number, memberId: string) {
    setRoster((prev) => {
      const ex = prev.extras[index];
      const cur = prev.rows[memberId] ?? NO_ROW;
      return {
        rows: {
          ...prev.rows,
          [memberId]: {
            status: ex.status,
            damage: maxDamage(cur.damage, parseDamageText(ex.damage) ?? null),
          },
        },
        extras: prev.extras.filter((_, i) => i !== index),
        aliases: { ...prev.aliases, [normalizeName(ex.ign)]: memberId },
      };
    });
  }

  function removeExtra(index: number) {
    setRoster((prev) => ({
      ...prev,
      extras: prev.extras.filter((_, i) => i !== index),
    }));
  }

  const sameDay = wars.filter((w) => w.id !== war?.id && w.warDate === warDate);
  const duplicate = sameDay.find(
    (w) => normalizeName(w.opponent) === normalizeName(opponent),
  );
  const count = (s: WarStatus) =>
    [...Object.values(roster.rows), ...roster.extras].filter(
      (r) => r.status === s,
    ).length;
  const stageSum = (k: "our" | "enemy") =>
    stages.every((s) => s[k])
      ? stages.reduce((n, s) => n + Number(s[k]), 0)
      : null;
  const sumMismatch =
    (stageSum("our") !== null && our !== "" && stageSum("our") !== toInt(our)) ||
    (stageSum("enemy") !== null &&
      enemy !== "" &&
      stageSum("enemy") !== toInt(enemy));

  async function save() {
    setError("");
    if (!opponent.trim()) return setError("กรอกชื่อกิลด์คู่แข่งก่อน");
    if (!result) return setError("เลือกผลแพ้/ชนะก่อน");
    if (duplicate) return setError("นัดนี้มีคนลงไว้แล้ว ลงซ้ำไม่ได้");

    const entries: PublicWarEntry[] = [];
    const all = [
      ...guild.members.map((m) => ({
        memberId: m.id as string | null,
        ign: m.ign,
        ...(roster.rows[m.id] ?? NO_ROW),
      })),
      ...roster.extras.map((e) => ({ memberId: null, ...e })),
    ];
    for (const r of all) {
      if (!r.status) continue;
      const damage = r.status === "joined" ? parseDamageText(r.damage) : null;
      if (damage === undefined) {
        return setError(`ดาเมจของ ${r.ign} ไม่ถูกต้อง (เช่น 17381.95)`);
      }
      entries.push({ memberId: r.memberId, ign: r.ign, status: r.status, damage });
    }

    const input = {
      warDate,
      opponent: opponent.trim(),
      result,
      ourScore: toInt(our),
      enemyScore: toInt(enemy),
      stages: stages.map((s) => ({ our: toInt(s.our), enemy: toInt(s.enemy) })),
      seasonPoints: toInt(seasonPoints),
      season: toInt(season),
      note: note.trim(),
      recordedBy,
      entries,
    };

    setBusy(true);
    let warId = war?.id;
    try {
      if (war) {
        await updateWar(guild.id, war.id, input, war.updatedAt);
      } else {
        const created = await createWar(guild.id, input);
        saveWarKey(created.id, created.editKey);
        warId = created.id;
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "บันทึกไม่สำเร็จ");
      setBusy(false);
      return;
    }

    // ตัวสถิติบันทึกแล้ว — รูปที่พลาดแค่แจ้ง ให้กลับมาแก้ไขแนบใหม่ได้
    const id = warId!;
    let failed = 0;
    let reason = "";
    const attempt = async (fn: () => Promise<unknown>) => {
      try {
        await fn();
      } catch (e) {
        failed++;
        reason = e instanceof Error ? e.message : "";
      }
    };
    for (const imageId of removedIds) {
      await attempt(() => deleteWarImage(guild.id, id, imageId));
    }
    for (const im of images) {
      await attempt(() => uploadWarImage(guild.id, id, im.file));
    }
    onSaved(
      failed
        ? `บันทึกสถิติแล้ว แต่จัดการรูปไม่สำเร็จ ${failed} รูป (${reason}) — กดแก้ไขเพื่อลองใหม่`
        : "",
    );
  }

  const q = normalizeName(search);
  const shownMembers = guild.members.filter((m) =>
    normalizeName(m.ign).includes(q),
  );
  const unread = images.filter((im) => im.state !== "done").length;

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4"
      style={{ background: "rgba(0,0,0,0.7)" }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={war ? "แก้ไขสถิติกิลด์วอ" : "ลงสถิติกิลด์วอ"}
        className="panel flex max-h-[94vh] w-full max-w-3xl flex-col"
      >
        <div className="flex items-center justify-between gap-2 p-4 pb-2">
          <h3 className="text-orange" style={{ margin: 0 }}>
            ⚔️ {war ? "แก้ไขสถิติกิลด์วอ" : "ลงสถิติกิลด์วอ"}
          </h3>
          <button
            className="btn-pixel btn-ghost"
            style={{ padding: "2px 10px" }}
            onClick={() => (dirty ? setConfirmClose(true) : onClose())}
            disabled={busy}
            aria-label="ปิด"
          >
            ✕
          </button>
        </div>

        <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-4 pb-4">
          {/* 1) รูป */}
          <section className="panel-inset p-3">
            <div className="mb-1 font-display">
              📷 รูปจากเกม ({keptImages.length + images.length}/{MAX_WAR_IMAGES})
            </div>
            <p className="mb-2 text-ink-soft" style={{ fontSize: 14 }}>
              แคปตารางดาเมจช่วงท้ายด่าน 3 ให้ครบทุกชื่อ + หน้าสรุปผล · กด
              Ctrl+V วางได้เลย
            </p>
            <div className="flex flex-wrap gap-2">
              {keptImages.map((im) => (
                <Thumb
                  key={im.id}
                  url={im.url}
                  onRemove={() => setRemovedIds((l) => [...l, im.id])}
                />
              ))}
              {images.map((im) => (
                <Thumb
                  key={im.id}
                  url={im.url}
                  tag={
                    im.state === "done" ? "✓" : im.state === "error" ? "⚠" : ""
                  }
                  onRemove={() =>
                    setImages((l) => l.filter((x) => x.id !== im.id))
                  }
                />
              ))}
              {room > 0 && (
                <label
                  className="slot slot--clickable flex items-center justify-center"
                  style={{ width: 96, height: 64, fontSize: 24 }}
                  title="เพิ่มรูป"
                >
                  ＋
                  <input
                    type="file"
                    accept="image/*"
                    multiple
                    hidden
                    onChange={(e) => {
                      addFiles(Array.from(e.target.files ?? []));
                      e.target.value = "";
                    }}
                  />
                </label>
              )}
            </div>
            {canRead ? (
              images.length > 0 && (
                <button
                  className="btn-pixel btn-blue mt-3"
                  onClick={readImages}
                  disabled={busy || unread === 0}
                >
                  🤖{" "}
                  {unread > 0
                    ? `อ่านข้อมูลจากรูป (${unread})`
                    : "อ่านครบทุกรูปแล้ว"}
                </button>
              )
            ) : (
              <p className="mt-2 text-ink-soft" style={{ fontSize: 14 }}>
                🤖 ยังไม่ได้เปิดใช้อ่านรูปอัตโนมัติ — กรอกเองด้านล่างได้เลย
              </p>
            )}
            {readNote && (
              <p className="mt-2" style={{ fontSize: 15 }} role="status">
                ✅ {readNote}
              </p>
            )}
            {images
              .filter((im) => im.state === "error")
              .map((im) => (
                <p key={im.id} className="mt-1 text-red" style={{ fontSize: 14 }}>
                  ⚠ รูปที่ {images.indexOf(im) + 1}: {im.msg}
                </p>
              ))}
          </section>

          {/* 2) เจอใคร แพ้/ชนะ */}
          <section className="flex flex-col gap-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="วันที่วอ">
                <input
                  type="date"
                  className="input-pixel w-full"
                  value={warDate}
                  onChange={(e) => setWarDate(e.target.value)}
                />
              </Field>
              <Field label="เจอกิลด์">
                <input
                  className="input-pixel w-full"
                  value={opponent}
                  maxLength={60}
                  placeholder="ชื่อกิลด์คู่แข่ง"
                  onChange={(e) => setOpponent(e.target.value)}
                />
              </Field>
            </div>
            {sameDay.length > 0 && (
              <p
                className={duplicate ? "text-red" : "text-ink-soft"}
                style={{ fontSize: 15 }}
              >
                ⚠ {formatWarDate(warDate)} มีสถิติเจอ{" "}
                {sameDay.map((w) => w.opponent).join(", ")} อยู่แล้ว
                {duplicate ? " — ลงซ้ำไม่ได้" : " ตรวจว่าไม่ใช่นัดเดียวกัน"}
              </p>
            )}

            <div>
              <table
                className="w-full"
                style={{ fontSize: 15, tableLayout: "fixed" }}
              >
                <thead className="text-ink-soft">
                  <tr>
                    <th style={{ width: 62 }} />
                    {stages.map((_, i) => (
                      <th key={i} className="font-normal">
                        ด่าน {i + 1}
                      </th>
                    ))}
                    <th>แต้มรวม</th>
                  </tr>
                </thead>
                <tbody>
                  {(["our", "enemy"] as const).map((side) => (
                    <tr key={side}>
                      <td className="pr-2" style={{ whiteSpace: "nowrap" }}>
                        {side === "our" ? "เรา" : "คู่แข่ง"}
                      </td>
                      {stages.map((s, i) => (
                        <td key={i} className="p-1">
                          <NumInput
                            label={`ด่าน ${i + 1} ${side === "our" ? "เรา" : "คู่แข่ง"}`}
                            value={s[side]}
                            onChange={(v) => changeStage(i, side, digits(v))}
                          />
                        </td>
                      ))}
                      <td className="p-1">
                        <NumInput
                          label={`แต้มรวม ${side === "our" ? "เรา" : "คู่แข่ง"}`}
                          value={side === "our" ? our : enemy}
                          onChange={(v) =>
                            side === "our"
                              ? changeScore(digits(v), enemy)
                              : changeScore(our, digits(v))
                          }
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {sumMismatch && (
              <p className="text-red" style={{ fontSize: 15 }}>
                ⚠ แต้ม 3 ด่านรวมกันไม่เท่ากับแต้มรวม ตรวจอีกที
              </p>
            )}

            <div className="flex flex-wrap items-center gap-2">
              <span>ผล</span>
              {WAR_RESULT.map((r) => (
                <Toggle
                  key={r.value}
                  on={result === r.value}
                  color={r.color}
                  onClick={() => setResult(r.value)}
                >
                  {r.label}
                </Toggle>
              ))}
            </div>

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              <Field label="แต้มซีซั่นที่ได้">
                <NumInput
                  label="แต้มซีซั่นที่ได้"
                  value={seasonPoints}
                  onChange={(v) => setSeasonPoints(signed(v))}
                />
              </Field>
              <Field label="ฤดูกาล">
                <NumInput
                  label="ฤดูกาล"
                  value={season}
                  onChange={(v) => setSeason(digits(v))}
                />
              </Field>
              <Field label="ผู้ลงสถิติ">
                <select
                  className="input-pixel w-full"
                  value={recordedBy}
                  onChange={(e) => setRecordedBy(e.target.value)}
                >
                  <option value="">ไม่ระบุ</option>
                  {/* ชื่อเดิมที่ไม่อยู่ในกิลด์แล้ว */}
                  {recordedBy &&
                    !guild.members.some((m) => m.ign === recordedBy) && (
                      <option value={recordedBy}>{recordedBy}</option>
                    )}
                  {guild.members.map((m) => (
                    <option key={m.id} value={m.ign}>
                      {m.ign}
                    </option>
                  ))}
                </select>
              </Field>
            </div>
          </section>

          {/* 3) สมาชิก + ดาเมจ */}
          <section>
            <div className="mb-2 flex flex-wrap items-center gap-2">
              <span className="font-display">👥 สมาชิก</span>
              {WAR_STATUS.map((s) => (
                <span key={s.value} className="badge">
                  {s.icon} {s.label} {count(s.value)}
                </span>
              ))}
              <input
                className="input-pixel ml-auto"
                style={{ maxWidth: 180 }}
                placeholder="🔎 ค้นหาชื่อ"
                aria-label="ค้นหาชื่อสมาชิก"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
            {count("joined") > WAR_ROOM_SIZE && (
              <p className="mb-2 text-red" style={{ fontSize: 15 }}>
                ⚠ ติ๊ก &quot;มาวอ&quot; เกิน {WAR_ROOM_SIZE} คน
                (ห้องเข้าได้ฝั่งละ {WAR_ROOM_SIZE})
              </p>
            )}

            {roster.extras.length > 0 && (
              <div className="panel-inset mb-3 p-3">
                <p className="mb-2" style={{ fontSize: 15 }}>
                  ❓ ชื่อที่ไม่ตรงกับสมาชิกคนไหน — เลือกว่าเป็นใคร
                  หรือปล่อยไว้เพื่อบันทึกเป็นชื่อนี้
                </p>
                {roster.extras.map((e, i) => (
                  <div
                    key={e.ign}
                    className="flex flex-wrap items-center gap-2 py-1"
                  >
                    <span className="min-w-0 flex-1 truncate">
                      {e.ign}
                      {e.damage && (
                        <span className="text-ink-soft"> · {e.damage}B</span>
                      )}
                    </span>
                    <select
                      className="input-pixel"
                      style={{ maxWidth: 190 }}
                      value=""
                      aria-label={`${e.ign} คือสมาชิกคนไหน`}
                      onChange={(ev) => linkExtra(i, ev.target.value)}
                    >
                      <option value="" disabled>
                        เลือกสมาชิก
                      </option>
                      {guild.members.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.ign}
                        </option>
                      ))}
                    </select>
                    <button
                      className="btn-pixel btn-ghost"
                      style={{ padding: "2px 10px" }}
                      onClick={() => removeExtra(i)}
                      aria-label={`เอา ${e.ign} ออก`}
                    >
                      ✕
                    </button>
                  </div>
                ))}
              </div>
            )}

            <div className="flex flex-col">
              {shownMembers.map((m) => {
                const row = roster.rows[m.id] ?? NO_ROW;
                const bad =
                  row.status === "joined" &&
                  parseDamageText(row.damage) === undefined;
                return (
                  <div
                    key={m.id}
                    className="flex flex-wrap items-center gap-2 py-2"
                    style={{ borderTop: "1px solid var(--wood-soft)" }}
                  >
                    <span className="min-w-[110px] flex-1 truncate">
                      {m.ign}
                    </span>
                    <div className="flex gap-1">
                      {WAR_STATUS.map((s) => (
                        <Toggle
                          key={s.value}
                          on={row.status === s.value}
                          color={s.color}
                          label={`${m.ign} ${s.label}`}
                          onClick={() =>
                            // กดซ้ำ = ไม่นับคนนี้ในนัดนี้
                            setRow(m.id, {
                              status: row.status === s.value ? null : s.value,
                            })
                          }
                        >
                          {s.label}
                        </Toggle>
                      ))}
                    </div>
                    {/* มือถือ: โชว์ช่องดาเมจเฉพาะคนที่มา จะได้ไม่ต้องเลื่อนยาว */}
                    <div
                      className={`items-center gap-1 ${
                        row.status === "joined" ? "flex" : "hidden sm:flex"
                      }`}
                    >
                      <input
                        className="input-pixel"
                        style={{
                          width: 120,
                          textAlign: "right",
                          opacity: row.status === "joined" ? 1 : 0.45,
                          borderColor: bad ? "var(--red)" : undefined,
                        }}
                        inputMode="decimal"
                        placeholder="ดาเมจ"
                        aria-label={`ดาเมจ ${m.ign} หน่วย B`}
                        aria-invalid={bad}
                        value={row.status === "joined" ? row.damage : ""}
                        onChange={(e) =>
                          setRow(m.id, {
                            status: "joined",
                            damage: e.target.value,
                          })
                        }
                      />
                      <span className="text-ink-soft">B</span>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          <Field label="หมายเหตุ">
            <textarea
              className="input-pixel w-full"
              rows={2}
              maxLength={500}
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />
          </Field>
        </div>

        <div
          className="flex flex-wrap items-center justify-end gap-2 p-4"
          style={{ borderTop: "2px solid var(--wood-soft)" }}
        >
          {error && (
            <p
              className="min-w-0 flex-1 text-red"
              style={{ fontSize: 15 }}
              role="alert"
            >
              ⚠ {error}
            </p>
          )}
          <button className="btn-pixel btn-green" onClick={save} disabled={busy}>
            💾 บันทึก
          </button>
        </div>
      </div>

      <ConfirmModal
        open={confirmClose}
        title="ปิดโดยไม่บันทึก?"
        message="ข้อมูลที่กรอกไว้จะหายไป"
        confirmLabel="ปิดทิ้ง"
        onConfirm={onClose}
        onCancel={() => setConfirmClose(false)}
      />
    </div>,
    document.body,
  );
}

function Field({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <label className="block">
      <span className="mb-1 block text-ink-soft" style={{ fontSize: 15 }}>
        {label}
      </span>
      {children}
    </label>
  );
}

function NumInput({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
}) {
  return (
    <input
      className="input-pixel w-full"
      style={{ textAlign: "center", minWidth: 0, paddingInline: 4 }}
      inputMode="numeric"
      aria-label={label}
      value={value}
      onChange={(e) => onChange(e.target.value)}
    />
  );
}

function Toggle({
  on,
  color,
  label,
  onClick,
  children,
}: {
  on: boolean;
  color: string;
  label?: string;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={on}
      aria-label={label}
      onClick={onClick}
      style={{
        border: `2px solid ${on ? color : "var(--wood-soft)"}`,
        background: on ? color : "var(--paper-3)",
        color: on ? "#fff" : "var(--ink-soft)",
        textShadow: on ? "0 1px 2px rgba(0,0,0,0.45)" : undefined,
        borderRadius: 10,
        padding: "4px 10px",
        fontSize: 14,
        cursor: "pointer",
      }}
    >
      {children}
    </button>
  );
}

function Thumb({
  url,
  tag,
  onRemove,
}: {
  url: string;
  tag?: string;
  onRemove: () => void;
}) {
  return (
    <div style={{ position: "relative" }}>
      <a href={url} target="_blank" rel="noreferrer" title="ดูรูปเต็ม">
        <img
          src={url}
          alt="รูปจากเกม"
          style={{
            width: 96,
            height: 64,
            objectFit: "cover",
            borderRadius: 8,
            border: "1px solid var(--wood-soft)",
          }}
        />
      </a>
      {tag && (
        <span
          className="badge"
          style={{
            position: "absolute",
            left: 4,
            bottom: 4,
            padding: "0 6px",
            background: tag === "✓" ? "var(--green)" : "var(--red)",
            color: "#fff",
          }}
        >
          {tag}
        </span>
      )}
      <button
        type="button"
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
        onClick={onRemove}
        aria-label="เอารูปออก"
      >
        ✕
      </button>
    </div>
  );
}
