"use client";
/* eslint-disable @next/next/no-img-element */

import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  createWar,
  deleteWarImage,
  updateWar,
  uploadWarImage,
} from "@/lib/api";
import {
  baseName,
  formatDamage,
  formatWarDate,
  MAX_WAR_IMAGES,
  normalizeName,
  parseDamageText,
  isWarDay,
  lastWarDay,
  resultFromScore,
  seasonOf,
  splitDamageLines,
  todayKey,
  WAR_RESULT,
  WAR_ROOM_SIZE,
  WAR_STAGES,
  WAR_STATUS,
  type ImportedPlayer,
  type ImportedWar,
  type PublicWar,
  type PublicWarEntry,
  type WarResult,
  type WarStatus,
} from "@/lib/guildWar";
import { shrinkForUpload } from "@/lib/image";
import type { GuildDetail } from "@/lib/serialize";
import { saveWarKey } from "@/lib/warKeys";
import { ConfirmModal } from "./ConfirmModal";
import { cropFaces, FaceCropper, type FaceCrop } from "./FaceCropper";
import { LeaveList, type LeavePhoto } from "./LeaveList";
import { WarImport } from "./WarImport";

// คนในฟอร์ม = สมาชิกปัจจุบัน + คนที่เคยอยู่ในวอร์นี้แต่ออกจากกิลด์แล้ว (memberId null)
type Person = { key: string; memberId: string | null; ign: string };
type Tick = Exclude<WarStatus, "absent">; // ติ๊กแค่คนที่มา/ห้องเต็ม/ลา
type Roster = {
  status: Record<string, Tick | null>; // key → ที่ติ๊กไว้ (null = ไม่ได้ติ๊ก = ไม่มา)
  damage: Record<string, string>; // key → ข้อความในช่องดาเมจ
  reason: Record<string, string>; // key → เหตุผลที่ลา
  order: string[]; // คนที่มาวอร์ เรียงตามลำดับที่แตะ (= ลำดับในรูป)
};
type NewImage = { id: string; file: File; url: string };

const isTick = (s: WarStatus): s is Tick => s !== "absent";
const TICKS = WAR_STATUS.flatMap((s) =>
  isTick(s.value) ? [{ ...s, value: s.value }] : [],
);

function listPeople(guild: GuildDetail, war: PublicWar | null): Person[] {
  const ids = new Set(guild.members.map((m) => m.id));
  return [
    ...guild.members.map((m) => ({ key: m.id, memberId: m.id, ign: m.ign })),
    ...(war?.entries ?? [])
      .filter((e) => !e.memberId || !ids.has(e.memberId))
      .map((e) => ({ key: `x:${e.ign}`, memberId: null, ign: e.ign })),
  ];
}

type HasDamage = { damage: number | null };
const byDamage = (a: HasDamage, b: HasDamage) =>
  (b.damage ?? -1) - (a.damage ?? -1);

function initRoster(people: Person[], war: PublicWar | null): Roster {
  const roster: Roster = { status: {}, damage: {}, reason: {}, order: [] };
  for (const p of people) roster.status[p.key] = null;
  for (const e of [...(war?.entries ?? [])].sort(byDamage)) {
    const p = people.find((x) =>
      e.memberId ? x.memberId === e.memberId : x.key === `x:${e.ign}`,
    );
    if (!p || !isTick(e.status)) continue;
    roster.status[p.key] = e.status;
    if (e.reason) roster.reason[p.key] = e.reason;
    if (e.damage !== null) roster.damage[p.key] = String(e.damage);
    if (e.status === "joined") roster.order.push(p.key);
  }
  return roster;
}

// เปลี่ยนสถานะ 1 คน + ดูแลลำดับคนที่มา (ค่าดาเมจที่พิมพ์ไว้ไม่หาย เผื่อแตะพลาด)
function setStatus(r: Roster, key: string, status: Tick | null): Roster {
  const rest = r.order.filter((k) => k !== key);
  return {
    ...r,
    status: { ...r.status, [key]: status },
    order: status === "joined" ? [...rest, key] : rest,
  };
}

function placePlayer(r: Roster, key: string, pl: ImportedPlayer): Roster {
  const next = setStatus(r, key, pl.status);
  return pl.damage
    ? { ...next, damage: { ...next.damage, [key]: pl.damage } }
    : next;
}

const intText = (v: number | null | undefined) => (v == null ? "" : String(v));
const toInt = (s: string) => (/^-?\d+$/.test(s) ? Number(s) : null);
const digits = (s: string) => s.replace(/\D/g, "").slice(0, 9);
const signed = (s: string) => (s.trim().startsWith("-") ? "-" : "") + digits(s);

// ฟอร์มลง/แก้สถิติ 1 วอร์ — วางรูปไว้ข้าง ๆ แล้วแตะชื่อ + ไล่พิมพ์ดาเมจ
export function GuildWarForm({
  guild,
  war,
  wars,
  onClose,
  onSaved,
}: {
  guild: GuildDetail;
  war: PublicWar | null; // null = ลงวอร์ใหม่
  wars: PublicWar[]; // ใหม่ → เก่า
  onClose: () => void;
  onSaved: (notice: string, season: number | null) => void;
}) {
  const [people] = useState(() => listPeople(guild, war));
  const [warDate, setWarDate] = useState(
    war?.warDate ?? lastWarDay(todayKey()),
  );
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
  // วอร์ใหม่: ฤดูกาลมาจากวันที่
  const [season, setSeason] = useState(
    intText(war ? war.season : seasonOf(warDate)),
  );
  const [note, setNote] = useState(war?.note ?? "");
  const [recordedBy, setRecordedBy] = useState(war?.recordedBy ?? "");
  const [roster, setRoster] = useState(() => initRoster(people, war));
  const [pen, setPen] = useState<Tick>("joined"); // แตะชื่อแล้วได้สถานะไหน
  const [faceCrop, setFaceCrop] = useState<FaceCrop | null>(null);
  const [images, setImages] = useState<NewImage[]>([]);
  const [removedIds, setRemovedIds] = useState<string[]>([]);
  const [leavePhotos, setLeavePhotos] = useState<Record<string, LeavePhoto>>({});
  const [search, setSearch] = useState("");
  const [unmatched, setUnmatched] = useState<ImportedPlayer[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [confirmClose, setConfirmClose] = useState(false);

  // มีอะไรเปลี่ยนจากตอนเปิดฟอร์มไหม (กันปิดทิ้งงานที่กรอก)
  const sig = JSON.stringify([
    warDate,
    opponent,
    result,
    our,
    enemy,
    stages,
    seasonPoints,
    season,
    note,
    recordedBy,
    roster,
    images.map((im) => im.id),
    Object.values(leavePhotos).map((im) => im.url),
    faceCrop,
    removedIds,
  ]);
  const [initialSig] = useState(sig);
  const dirty = sig !== initialSig;

  const pictures = [
    ...(war?.images ?? []).filter((im) => !removedIds.includes(im.id)),
    ...images,
  ];
  const room = MAX_WAR_IMAGES - pictures.length;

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
        pics.length > room ? `แนบได้ไม่เกิน ${MAX_WAR_IMAGES} รูปต่อวอร์` : "",
      );
      for (const f of pics.slice(0, Math.max(0, room))) {
        try {
          const file = await shrinkForUpload(f);
          const url = URL.createObjectURL(file);
          urls.current.push(url);
          setImages((list) => [
            ...list,
            { id: crypto.randomUUID(), file, url },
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

  function changeDate(value: string) {
    setWarDate(value);
    if (!war && value) setSeason(String(seasonOf(value)));
  }

  // รูปหลักฐานการลาที่บันทึกไว้แล้ว (memberId → รูป)
  const savedLeave = new Map(
    (war?.leavePhotos ?? [])
      .filter((f) => !removedIds.includes(f.id))
      .map((f) => [f.memberId, f]),
  );
  async function addLeavePhoto(key: string, f: File) {
    if (!f.type.startsWith("image/")) return;
    setError("");
    try {
      const file = await shrinkForUpload(f);
      const url = URL.createObjectURL(file);
      urls.current.push(url);
      setLeavePhotos((m) => ({ ...m, [key]: { file, url } }));
    } catch (e) {
      setError(e instanceof Error ? e.message : "เปิดรูปไม่ได้");
    }
  }
  function removeLeavePhoto(key: string) {
    const saved = savedLeave.get(key);
    if (saved) setRemovedIds((l) => [...l, saved.id]);
    setLeavePhotos((m) =>
      Object.fromEntries(Object.entries(m).filter(([k]) => k !== key)),
    );
  }

  function removePicture(id: string) {
    if (images.some((im) => im.id === id)) {
      setImages((l) => l.filter((im) => im.id !== id));
    } else {
      setRemovedIds((l) => [...l, id]);
    }
  }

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

  // เติมทั้งวอร์จากข้อความที่วาง · ชื่อที่จับคู่ไม่ได้ให้คนเลือกเอง
  function importWar(data: ImportedWar) {
    if (data.warDate) changeDate(data.warDate);
    if (data.opponent) setOpponent(data.opponent);
    setStages(stages.map((s, i) => data.stages[i] ?? s));
    if (data.seasonPoints) setSeasonPoints(data.seasonPoints);
    if (data.season) setSeason(data.season);
    if (data.our || data.enemy)
      changeScore(data.our ?? our, data.enemy ?? enemy);
    if (data.result) setResult(data.result);
    if (data.players.length === 0) return;

    // คนที่ติ๊กมาวอร์ไว้ถูกแทนที่ · ห้องเต็ม/ลาที่ติ๊กเองยังอยู่ (ในรูปไม่มีข้อมูลนี้)
    let next: Roster = {
      ...roster,
      status: { ...roster.status },
      damage: {},
      order: [],
    };
    for (const k of roster.order) next.status[k] = null;
    const used = new Set<string>();
    const missing: ImportedPlayer[] = [];
    for (const pl of data.players) {
      const same = people.filter(
        (p) =>
          normalizeName(p.ign) === normalizeName(pl.name) ||
          baseName(p.ign) === baseName(pl.name),
      );
      // เจอหลายคน (ชื่อซ้ำ ต่างแค่ชื่อเล่น) = ไม่เดา
      if (same.length !== 1 || used.has(same[0].key)) {
        missing.push(pl);
        continue;
      }
      used.add(same[0].key);
      next = placePlayer(next, same[0].key, pl);
    }
    setRoster(next);
    setUnmatched(missing);
  }

  function matchPlayer(pl: ImportedPlayer, key: string | null) {
    if (key) setRoster(placePlayer(roster, key, pl));
    setUnmatched(unmatched.filter((x) => x !== pl));
  }

  // แตะชื่อ = ใส่สถานะที่เลือกไว้ · แตะซ้ำ = เอาติ๊กออก (ไม่มา)
  function tap(key: string) {
    setRoster(setStatus(roster, key, roster.status[key] === pen ? null : pen));
  }

  // วอร์ก่อนหน้า (ไว้ก๊อปรายชื่อคนที่มา)
  const previous = war ? undefined : wars[0];
  function copyPrevious() {
    let next = roster;
    for (const e of [...(previous?.entries ?? [])].sort(byDamage)) {
      if (e.status !== "joined" || !e.memberId) continue;
      // เติมเฉพาะคนที่ยังไม่ได้ติ๊ก (undefined = ออกจากกิลด์แล้ว)
      if (roster.status[e.memberId] !== null) continue;
      next = setStatus(next, e.memberId, "joined");
    }
    setRoster(next);
  }

  // ช่องดาเมจ: Enter = ช่องถัดไป · วางหลายบรรทัด = ไล่เติมลงล่าง
  const damageInputs = useRef(new Map<string, HTMLInputElement>());
  function focusDamage(index: number) {
    const el = damageInputs.current.get(roster.order[index]);
    el?.focus();
    el?.select();
  }
  function pasteDamage(index: number, text: string) {
    const lines = splitDamageLines(text);
    const damage = { ...roster.damage };
    lines.forEach((line, i) => {
      const key = roster.order[index + i];
      if (key) damage[key] = line;
    });
    setRoster({ ...roster, damage });
  }

  const sameDay = wars.filter((w) => w.id !== war?.id && w.warDate === warDate);
  const duplicate = sameDay.find(
    (w) => normalizeName(w.opponent) === normalizeName(opponent),
  );
  const count = (s: Tick | null) =>
    people.filter((p) => roster.status[p.key] === s).length;
  const onLeave = people.filter((p) => roster.status[p.key] === "leave");
  const joined = roster.order.map((k) => people.find((p) => p.key === k)!);
  const parsed = joined.map((p) => parseDamageText(roster.damage[p.key] ?? ""));
  const filled = parsed.filter((d) => typeof d === "number").length;
  const total = parsed.reduce<number>((n, d) => n + (d ?? 0), 0);
  const stageSum = (k: "our" | "enemy") =>
    stages.every((s) => s[k])
      ? stages.reduce((n, s) => n + Number(s[k]), 0)
      : null;
  const mismatch = (k: "our" | "enemy", v: string) =>
    stageSum(k) !== null && v !== "" && stageSum(k) !== toInt(v);

  // รูปตัวละครที่ i เป็นของใคร: ที่เลือกเอง หรือคนดาเมจอันดับ i
  const ranked = joined
    .map((p, i) => ({ ...p, damage: parsed[i] ?? null }))
    .filter((p) => p.memberId && p.damage !== null)
    .sort(byDamage);
  function faceKeys(crop: FaceCrop) {
    return crop.memberIds.map((id, i) => id ?? ranked[i]?.memberId ?? null);
  }

  async function save() {
    setError("");
    if (!opponent.trim()) return setError("กรอกชื่อกิลด์คู่แข่งก่อน");
    if (!result) return setError("เลือกผลแพ้/ชนะก่อน");
    if (duplicate) return setError("วอร์นี้มีคนลงไว้แล้ว ลงซ้ำไม่ได้");
    if (unmatched.length > 0) {
      return setError(
        `ยังมี ${unmatched.length} ชื่อที่หาไม่เจอ เลือกว่าเป็นใครหรือกดข้ามก่อน`,
      );
    }
    const bad = parsed.indexOf(undefined);
    if (bad >= 0) {
      focusDamage(bad);
      return setError(`ดาเมจของ ${joined[bad].ign} ไม่ถูกต้อง (เช่น 17381.95)`);
    }

    const recorded = new Set(war?.entries.map((e) => e.memberId));
    const entries: PublicWarEntry[] = people.flatMap((p) => {
      const status = roster.status[p.key] ?? "absent";
      // แก้วอร์เก่า: คนที่ไม่เคยมีข้อมูลในวอร์นี้และไม่ได้ติ๊ก ให้ server ตัดสิน
      // (อยู่ในกิลด์ตอนลงวอร์ = ไม่มา · เข้ากิลด์ทีหลัง = ไม่นับ)
      const known = !war || !p.memberId || recorded.has(p.memberId);
      if (status === "absent" && !known) return [];
      const damage =
        status === "joined"
          ? (parseDamageText(roster.damage[p.key] ?? "") ?? null)
          : null;
      const reason =
        status === "leave" ? (roster.reason[p.key] ?? "").trim() : "";
      return [{ memberId: p.memberId, ign: p.ign, status, damage, reason }];
    });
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
    // คนที่เอาติ๊กลาออก รูปหลักฐานการลาก็ไม่ใช้แล้ว
    const unused = [...savedLeave]
      .filter(([key]) => roster.status[key] !== "leave")
      .map(([, f]) => f.id);
    for (const imageId of [...removedIds, ...unused]) {
      await attempt(() => deleteWarImage(guild.id, id, imageId));
    }
    for (const im of images) {
      await attempt(() => uploadWarImage(guild.id, id, im.file));
    }
    for (const p of onLeave) {
      const photo = leavePhotos[p.key];
      if (!photo || !p.memberId) continue;
      const memberId = p.memberId;
      await attempt(() =>
        uploadWarImage(guild.id, id, photo.file, memberId, "leave"),
      );
    }
    if (faceCrop) {
      const people3 = faceKeys(faceCrop);
      await attempt(async () => {
        const files = await cropFaces(faceCrop);
        for (const [i, file] of files.entries()) {
          const memberId = people3[i];
          if (memberId) await uploadWarImage(guild.id, id, file, memberId);
        }
      });
    }
    onSaved(
      failed
        ? `บันทึกสถิติแล้ว แต่จัดการรูปไม่สำเร็จ ${failed} รูป (${reason}) — กดแก้ไขเพื่อลองใหม่`
        : "",
      input.season,
    );
  }

  const q = normalizeName(search);
  const shown = people.filter((p) => normalizeName(p.ign).includes(q));

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4"
      style={{ background: "rgba(0,0,0,0.7)" }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={war ? "แก้ไขสถิติกิลด์วอร์" : "ลงสถิติกิลด์วอร์"}
        className={`panel flex max-h-[96dvh] w-full flex-col ${
          pictures.length > 0 ? "max-w-3xl lg:max-w-[1400px]" : "max-w-3xl"
        }`}
      >
        <div className="flex items-center justify-between gap-2 p-4 pb-2">
          <h3 className="text-orange" style={{ margin: 0 }}>
            ⚔️ {war ? "แก้ไขสถิติกิลด์วอร์" : "ลงสถิติกิลด์วอร์"}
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

        {/* มีรูป: จอใหญ่วางรูปซ้าย-ฟอร์มขวา · มือถือรูปค้างด้านบน เลื่อนกรอกข้างล่าง */}
        <div className="flex min-h-0 flex-1 flex-col gap-3 px-4 lg:flex-row">
          {pictures.length > 0 && (
            <ImageViewer
              pictures={pictures}
              room={room}
              onAdd={addFiles}
              onRemove={removePicture}
            />
          )}
          <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-4 overflow-y-auto pb-4 pr-1">
            {pictures.length === 0 && (
              <label
                className="slot slot--clickable block p-3 text-center"
                style={{ height: "auto" }}
              >
                📷 เพิ่มรูปจากเกม หรือกด Ctrl+V วาง
                <span className="block text-ink-soft" style={{ fontSize: 14 }}>
                  รูปจะอยู่ข้างฟอร์มให้ดูไปกรอกไป (ไม่ใส่ก็ได้)
                </span>
                <FileInput onAdd={addFiles} />
              </label>
            )}

            <WarImport
              roster={guild.members.map((m) => m.ign)}
              unmatched={unmatched}
              candidates={people.filter((p) => !roster.status[p.key])}
              onImport={importWar}
              onMatch={matchPlayer}
            />

            {/* 2) เจอใคร แพ้/ชนะ */}
            <section className="flex flex-col gap-3">
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="วันที่วอร์">
                  <input
                    type="date"
                    className="input-pixel w-full"
                    value={warDate}
                    onChange={(e) => changeDate(e.target.value)}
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
              {warDate && !isWarDay(warDate) && (
                <p className="text-red" style={{ fontSize: 15 }}>
                  ⚠ {formatWarDate(warDate)} ไม่ใช่เสาร์/อาทิตย์
                  จะไม่ขึ้นในปฏิทินซีซั่น
                </p>
              )}
              {sameDay.length > 0 && (
                <p
                  className={duplicate ? "text-red" : "text-ink-soft"}
                  style={{ fontSize: 15 }}
                >
                  ⚠ {formatWarDate(warDate)} มีสถิติเจอ{" "}
                  {sameDay.map((w) => w.opponent).join(", ")} อยู่แล้ว
                  {duplicate ? " — ลงซ้ำไม่ได้" : " ตรวจว่าไม่ใช่วอร์เดียวกัน"}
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
              {(mismatch("our", our) || mismatch("enemy", enemy)) && (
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

            {/* 3) ใครมาบ้าง — แตะชื่อ */}
            <section>
              <div className="font-display">👥 ใครมาบ้าง</div>
              <p className="mb-2 text-ink-soft" style={{ fontSize: 14 }}>
                ติ๊กคนที่มาวอร์ ห้องเต็ม และแจ้งลา · <b>ไม่ติ๊ก = ไม่มา</b>
                {!war && ` (ตอนนี้ ${count(null)} คน)`} ·
                แตะไล่ตามอันดับในรูปจะกรอกดาเมจต่อได้ง่าย
              </p>
              <div className="mb-2 flex flex-wrap items-center gap-2">
                {TICKS.map((s) => (
                  <Toggle
                    key={s.value}
                    on={pen === s.value}
                    color={s.color}
                    onClick={() => setPen(s.value)}
                  >
                    {s.icon} {s.label} {count(s.value)}
                  </Toggle>
                ))}
                {previous && (
                  <button
                    className="btn-pixel btn-ghost"
                    style={{ padding: "4px 10px", fontSize: 14 }}
                    onClick={copyPrevious}
                    title={`คนที่มาวอร์ตอนเจอ ${previous.opponent}`}
                  >
                    📋 ใช้รายชื่อวอร์ก่อน
                  </button>
                )}
                <input
                  className="input-pixel"
                  style={{ width: 170 }}
                  placeholder="🔎 พิมพ์ชื่อ + Enter"
                  aria-label="ค้นหาชื่อสมาชิก"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key !== "Enter" || !q || !shown[0]) return;
                    e.preventDefault();
                    // Enter = ใส่สถานะให้คนแรกที่เจอ (ไม่สลับออกถ้าใส่ไว้แล้ว)
                    if (roster.status[shown[0].key] !== pen) tap(shown[0].key);
                    setSearch("");
                  }}
                />
              </div>
              <div
                className="grid gap-1"
                style={{
                  gridTemplateColumns: "repeat(auto-fill, minmax(128px, 1fr))",
                }}
              >
                {shown.map((p) => {
                  const st = roster.status[p.key];
                  const s = TICKS.find((t) => t.value === st);
                  return (
                    <button
                      key={p.key}
                      type="button"
                      aria-pressed={!!s}
                      aria-label={`${p.ign} ${s?.label ?? "ไม่มา"}`}
                      onClick={() => tap(p.key)}
                      className="flex items-center gap-1 text-left"
                      style={{
                        minHeight: 38,
                        padding: "4px 8px",
                        borderRadius: 10,
                        fontSize: 15,
                        cursor: "pointer",
                        border: `2px solid ${s?.color ?? "var(--wood-soft)"}`,
                        background: s
                          ? `color-mix(in srgb, ${s.color} 28%, var(--paper-3))`
                          : "var(--paper-3)",
                        color: s ? "var(--ink)" : "var(--ink-soft)",
                      }}
                    >
                      <span aria-hidden style={{ fontSize: 13 }}>
                        {s?.icon ?? "☐"}
                      </span>
                      <span className="min-w-0 flex-1 truncate">{p.ign}</span>
                    </button>
                  );
                })}
              </div>
              {count("joined") > WAR_ROOM_SIZE && (
                <p className="mt-2 text-red" style={{ fontSize: 15 }}>
                  ⚠ มาวอร์เกิน {WAR_ROOM_SIZE} คน (ห้องเข้าได้ฝั่งละ {WAR_ROOM_SIZE})
                </p>
              )}
            </section>

            {onLeave.length > 0 && (
              <LeaveList
                people={onLeave}
                reasons={roster.reason}
                photo={(key) =>
                  leavePhotos[key]?.url ?? savedLeave.get(key)?.url
                }
                onReason={(key, v) =>
                  setRoster({
                    ...roster,
                    reason: { ...roster.reason, [key]: v },
                  })
                }
                onPhoto={addLeavePhoto}
                onRemovePhoto={removeLeavePhoto}
              />
            )}

            {/* 4) ดาเมจ — เฉพาะคนที่มา */}
            <section>
              <div className="flex flex-wrap items-baseline gap-x-3">
                <span className="font-display">💥 ดาเมจ (หน่วย B)</span>
                <span className="text-ink-soft" style={{ fontSize: 14 }}>
                  กรอกแล้ว {filled}/{joined.length}
                  {total > 0 && ` · รวม ${formatDamage(total)}`}
                </span>
              </div>
              {joined.length === 0 ? (
                <p className="text-ink-soft" style={{ fontSize: 15 }}>
                  แตะชื่อคนที่มาวอร์ก่อน ช่องกรอกจะขึ้นตรงนี้
                </p>
              ) : (
                <>
                  <p className="mb-2 text-ink-soft" style={{ fontSize: 14 }}>
                    พิมพ์แล้วกด Enter ไปคนถัดไป · ก๊อปตัวเลขหลายบรรทัดมาวางช่องแรก
                    จะเติมลงล่างให้
                  </p>
                  <ol
                    className="grid gap-x-4 gap-y-1"
                    style={{
                      gridTemplateColumns:
                        "repeat(auto-fill, minmax(min(100%, 270px), 1fr))",
                    }}
                  >
                    {joined.map((p, i) => (
                      <li key={p.key} className="flex items-center gap-2">
                        <span
                          className="w-6 shrink-0 text-right text-ink-soft"
                          style={{ fontSize: 14 }}
                        >
                          {i + 1}.
                        </span>
                        <span className="min-w-0 flex-1 truncate">{p.ign}</span>
                        <input
                          ref={(el) => {
                            if (el) damageInputs.current.set(p.key, el);
                            else damageInputs.current.delete(p.key);
                          }}
                          className="input-pixel"
                          style={{
                            width: 118,
                            padding: "6px 10px",
                            textAlign: "right",
                            borderColor:
                              parsed[i] === undefined
                                ? "var(--red)"
                                : undefined,
                          }}
                          inputMode="decimal"
                          enterKeyHint={i < joined.length - 1 ? "next" : "done"}
                          placeholder="0.00"
                          aria-label={`ดาเมจ ${p.ign} หน่วย B`}
                          aria-invalid={parsed[i] === undefined}
                          value={roster.damage[p.key] ?? ""}
                          onChange={(e) =>
                            setRoster({
                              ...roster,
                              damage: {
                                ...roster.damage,
                                [p.key]: e.target.value,
                              },
                            })
                          }
                          onKeyDown={(e) => {
                            if (e.key !== "Enter") return;
                            e.preventDefault();
                            focusDamage(i + 1);
                          }}
                          onPaste={(e) => {
                            const text = e.clipboardData.getData("text");
                            if (!/\n/.test(text.trim())) return;
                            e.preventDefault();
                            pasteDamage(i, text);
                          }}
                        />
                      </li>
                    ))}
                  </ol>
                </>
              )}
            </section>

            <FaceCropper
              pictures={pictures}
              crop={faceCrop}
              memberIds={faceCrop ? faceKeys(faceCrop) : []}
              people={joined.flatMap((p) =>
                p.memberId ? [{ memberId: p.memberId, ign: p.ign }] : [],
              )}
              saved={(war?.faces ?? []).filter(
                (f) => !removedIds.includes(f.id),
              )}
              onChange={setFaceCrop}
              onRemoveSaved={(id) => setRemovedIds((l) => [...l, id])}
            />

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
          <button
            className="btn-pixel btn-green"
            onClick={save}
            disabled={busy}
          >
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

function FileInput({ onAdd }: { onAdd: (files: File[]) => void }) {
  return (
    <input
      type="file"
      accept="image/*"
      multiple
      hidden
      onChange={(e) => {
        onAdd(Array.from(e.target.files ?? []));
        e.target.value = "";
      }}
    />
  );
}

const ZOOMS = [1, 1.5, 2, 2.5, 3, 4];

// รูปอ้างอิงข้างฟอร์ม — ซูมแล้วเลื่อนดูได้ จะได้ไม่ต้องสลับหน้าจอ
function ImageViewer({
  pictures,
  room,
  onAdd,
  onRemove,
}: {
  pictures: { id: string; url: string }[];
  room: number;
  onAdd: (files: File[]) => void;
  onRemove: (id: string) => void;
}) {
  const [currentId, setCurrentId] = useState("");
  const [zoom, setZoom] = useState(1);
  const [hidden, setHidden] = useState(false);
  const current = pictures.find((p) => p.id === currentId) ?? pictures[0];
  const step = (d: number) => setZoom((z) => ZOOMS[ZOOMS.indexOf(z) + d] ?? z);
  const small = { padding: "2px 10px", fontSize: 15 };

  return (
    <section className="flex min-w-0 shrink-0 flex-col gap-2 lg:w-[52%] lg:pb-4">
      <div className="flex flex-wrap items-center gap-1">
        {pictures.map((p, i) => (
          <button
            key={p.id}
            type="button"
            className="badge"
            aria-pressed={p.id === current.id}
            style={{
              cursor: "pointer",
              background: p.id === current.id ? "var(--orange)" : undefined,
              color: p.id === current.id ? "#fff" : undefined,
            }}
            onClick={() => setCurrentId(p.id)}
          >
            รูป {i + 1}
          </button>
        ))}
        {room > 0 && (
          <label className="badge" style={{ cursor: "pointer" }} title="เพิ่มรูป">
            ＋ เพิ่ม
            <FileInput onAdd={onAdd} />
          </label>
        )}
        <span className="ml-auto flex gap-1">
          <button
            className="btn-pixel btn-ghost"
            style={small}
            onClick={() => step(-1)}
            disabled={zoom === ZOOMS[0]}
            aria-label="ซูมออก"
          >
            −
          </button>
          <button
            className="btn-pixel btn-ghost"
            style={small}
            onClick={() => step(1)}
            disabled={zoom === ZOOMS[ZOOMS.length - 1]}
            aria-label="ซูมเข้า"
          >
            ＋
          </button>
          {/* ครอบด้วย span เพราะ .btn-pixel ตั้ง display เอง ทับ lg:hidden */}
          <span className="lg:hidden">
            <button
              className="btn-pixel btn-ghost"
              style={small}
              onClick={() => setHidden((v) => !v)}
            >
              {hidden ? "โชว์รูป" : "ซ่อน"}
            </button>
          </span>
          <button
            className="btn-pixel btn-red"
            style={small}
            onClick={() => onRemove(current.id)}
            aria-label="เอารูปออก"
          >
            🗑
          </button>
        </span>
      </div>
      <div
        className={`panel-inset overflow-auto lg:block lg:max-h-none lg:min-h-0 lg:flex-1 ${
          hidden ? "hidden" : "max-h-[30dvh]"
        }`}
      >
        <img
          src={current.url}
          alt="รูปจากเกม"
          draggable={false}
          style={{
            width: `${zoom * 100}%`,
            maxWidth: "none",
            display: "block",
          }}
        />
      </div>
    </section>
  );
}
