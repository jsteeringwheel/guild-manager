"use client";
/* eslint-disable @next/next/no-img-element */

import { useCallback, useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { deleteWar, fetchWars } from "@/lib/api";
import {
  ABSENT_LIMIT,
  buildMemberStats,
  formatDamage,
  countStatus,
  formatWarDate,
  latestFaces,
  LEAVE_LIMIT,
  totalDamage,
  WAR_RESULT,
  WAR_STATUS,
  type MemberWarStat,
  type PublicWar,
  type PublicWarEntry,
  type WarResult,
  type WarStatus,
} from "@/lib/guildWar";
import type { GuildDetail } from "@/lib/serialize";
import { readWarKey } from "@/lib/warKeys";
import { ConfirmModal } from "./ConfirmModal";
import { GuildWarForm } from "./GuildWarForm";
import { RegionTable } from "./RegionTable";
import { AirportAlert, AirportSections } from "./WarAirport";
import { SeasonCalendar } from "./SeasonCalendar";
import { SeasonCharts, StageChart, WarTrendCharts } from "./WarCharts";

const STAT_PREVIEW = 10; // จำนวนแถวสรุปสมาชิกก่อนกด "ดูทั้งหมด"

const SORTS: {
  value: string;
  label: string;
  by: (s: MemberWarStat) => number;
}[] = [
  { value: "rate", label: "% มา", by: (s) => s.rate ?? -1 },
  { value: "total", label: "ดาเมจรวม", by: (s) => s.totalDamage ?? -1 },
  { value: "avg", label: "ดาเมจเฉลี่ย", by: (s) => s.avgDamage ?? -1 },
  { value: "absent", label: "ขาดบ่อย", by: (s) => s.absent },
  { value: "leave", label: "ลาบ่อย", by: (s) => s.leave },
];

// ตัวแดง = ขาด/ลาถึงเกณฑ์แจ้งเตือน
const OVER = { color: "var(--alert)", fontWeight: 700 };

const byStatus = (w: PublicWar, s: WarStatus) =>
  w.entries.filter((e) => e.status === s);

// หน้ากิลด์วอร์: สรุปแพ้ชนะ + สรุปรายคน + รายการทุกวอร์
export function GuildWarBoard({
  guild,
  canManage,
  onChanged,
}: {
  guild: GuildDetail;
  canManage: boolean;
  onChanged: () => void; // refresh ห้อง (จำนวนวอร์บนการ์ดเมนู)
}) {
  const [wars, setWars] = useState<PublicWar[] | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  // undefined = ยังไม่เลือก (ใช้ฤดูกาลล่าสุด) · null = ทุกฤดูกาล
  const [season, setSeason] = useState<number | null | undefined>(undefined);
  const [openId, setOpenId] = useState<string | null>(null);
  const [form, setForm] = useState<{ war: PublicWar | null } | null>(null);
  const [deleting, setDeleting] = useState<PublicWar | null>(null);
  const [working, setWorking] = useState(false);
  const [deleteError, setDeleteError] = useState("");

  const load = useCallback(
    () =>
      fetchWars(guild.id)
        .then((d) => {
          setWars(d.wars);
          setError("");
        })
        .catch((e) => setError(e instanceof Error ? e.message : "โหลดสถิติไม่ได้")),
    [guild.id],
  );

  useEffect(() => {
    load();
  }, [load]);

  async function doDelete(war: PublicWar) {
    setWorking(true);
    setDeleteError("");
    try {
      await deleteWar(guild.id, war.id);
      setDeleting(null);
      setOpenId(null);
      await load();
      onChanged();
    } catch (e) {
      setDeleteError(e instanceof Error ? e.message : "ลบไม่สำเร็จ");
    } finally {
      setWorking(false);
    }
  }

  if (!wars) {
    return (
      <div className="panel p-8 text-center text-ink-soft">
        {error ? `⚠ ${error}` : <span className="blink">โหลดสถิติ...</span>}
      </div>
    );
  }

  const seasons = [...new Set(wars.flatMap((w) => w.season ?? []))].sort(
    (a, b) => b - a,
  );
  // ฤดูกาลที่เลือกอาจหายไปหลังลบ/แก้วอร์ → กลับเป็นทั้งหมด
  const wanted = season === undefined ? seasons[0] : season;
  const activeSeason =
    wanted != null && seasons.includes(wanted) ? wanted : null;
  const shown =
    activeSeason === null
      ? wars
      : wars.filter((w) => w.season === activeSeason);
  const faces = latestFaces(wars);
  const opened = wars.find((w) => w.id === openId) ?? null;

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center gap-2">
        <button
          className="btn-pixel btn-green"
          onClick={() => setForm({ war: null })}
        >
          ➕ ลงสถิติวอร์ใหม่
        </button>
        {seasons.length > 0 && (
          <select
            className="input-pixel"
            style={{ width: "auto" }}
            aria-label="ฤดูกาล"
            value={activeSeason ?? ""}
            onChange={(e) =>
              setSeason(e.target.value ? Number(e.target.value) : null)
            }
          >
            <option value="">ทุกฤดูกาล</option>
            {seasons.map((s) => (
              <option key={s} value={s}>
                ฤดูกาล {s}
              </option>
            ))}
          </select>
        )}
      </div>

      {error && <div className="panel p-3 text-red">⚠ {error}</div>}
      {notice && <div className="panel p-3">⚠ {notice}</div>}

      {shown.length > 0 && (
        <AirportAlert members={guild.members} wars={shown} />
      )}
      {wars.length > 0 && (
        <SeasonCalendar season={activeSeason} wars={wars} onOpen={setOpenId} />
      )}

      {shown.length === 0 ? (
        <div className="panel p-8 text-center text-ink-soft">
          ยังไม่มีสถิติกิลด์วอร์ — กด “ลงสถิติวอร์ใหม่” เพื่อเริ่มเก็บข้อมูล
        </div>
      ) : (
        <>
          <WarSummary wars={shown} />
          {activeSeason === null && seasons.length > 1 ? (
            <SeasonCharts wars={shown} seasons={seasons} onSelect={setSeason} />
          ) : (
            <WarTrendCharts wars={shown} onOpen={setOpenId} />
          )}
          <RegionSection wars={shown} faces={faces} />
          <AirportSections members={guild.members} wars={shown} />
          <WarList wars={shown} onOpen={setOpenId} />
          <MemberStats members={guild.members} wars={shown} />
        </>
      )}

      {opened && !form && (
        <WarDetail
          war={opened}
          faces={faces}
          canEdit={canManage || Boolean(readWarKey(opened.id))}
          onEdit={() => setForm({ war: opened })}
          onDelete={() => {
            setDeleteError("");
            setDeleting(opened);
          }}
          onClose={() => setOpenId(null)}
        />
      )}

      {form && (
        <GuildWarForm
          guild={guild}
          war={form.war}
          wars={wars}
          onClose={() => setForm(null)}
          onSaved={(n, savedSeason) => {
            setSeason(savedSeason); // พาไปฤดูกาลของวอร์ที่เพิ่งลง จะได้เห็นทันที
            setForm(null);
            setNotice(n);
            load();
            onChanged();
          }}
        />
      )}

      <ConfirmModal
        open={!!deleting}
        title="ลบสถิติวอร์นี้?"
        message={
          deleting
            ? `${formatWarDate(deleting.warDate)} เจอ ${deleting.opponent}\nรายชื่อ ดาเมจ และรูปของวอร์นี้จะหายไป เลิกทำไม่ได้`
            : ""
        }
        confirmLabel="ลบ"
        busy={working}
        error={deleteError}
        onConfirm={() => deleting && doDelete(deleting)}
        onCancel={() => setDeleting(null)}
      />
    </div>
  );
}

function ResultBadge({ result }: { result: WarResult }) {
  const r = WAR_RESULT.find((x) => x.value === result)!;
  return (
    <span
      className="badge shrink-0"
      style={{
        background: r.color,
        color: result === "draw" ? "#4a3526" : "#fff",
      }}
    >
      {r.label}
    </span>
  );
}

function WarSummary({ wars }: { wars: PublicWar[] }) {
  const n = (r: WarResult) => wars.filter((w) => w.result === r).length;
  const joined = wars.reduce((s, w) => s + countStatus(w, "joined"), 0);
  const points = wars.reduce((s, w) => s + (w.seasonPoints ?? 0), 0);
  const items = [
    {
      label: "ชนะ · เสมอ · แพ้",
      value: `${n("win")} · ${n("draw")} · ${n("lose")}`,
    },
    {
      label: "อัตราชนะ",
      value: `${Math.round((n("win") / wars.length) * 100)}%`,
    },
    { label: "มาวอร์เฉลี่ย", value: `${(joined / wars.length).toFixed(1)} คน` },
    { label: "แต้มซีซั่นที่ลงไว้", value: points.toLocaleString("en-US") },
  ];
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
      {items.map((it) => (
        <div key={it.label} className="panel p-3 text-center">
          <div className="text-ink-soft" style={{ fontSize: 14 }}>
            {it.label}
          </div>
          <div className="font-display" style={{ fontSize: "1.3rem" }}>
            {it.value}
          </div>
        </div>
      ))}
    </div>
  );
}

// ตารางแดนเหนือ & ใต้ ของวอร์ที่เลือก (ดีฟอลต์ = วอร์ล่าสุด)
function RegionSection({
  wars,
  faces,
}: {
  wars: PublicWar[];
  faces: Map<string, string>;
}) {
  const [warId, setWarId] = useState("");
  const war = wars.find((w) => w.id === warId) ?? wars[0];
  return (
    <section className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="text-onbg">🏔️ ตารางแดนเหนือ & ใต้</h2>
        <select
          className="input-pixel ml-auto"
          style={{ width: "auto", maxWidth: "100%" }}
          aria-label="เลือกวอร์"
          value={war.id}
          onChange={(e) => setWarId(e.target.value)}
        >
          {wars.map((w) => (
            <option key={w.id} value={w.id}>
              {formatWarDate(w.warDate)} · VS {w.opponent}
            </option>
          ))}
        </select>
      </div>
      <div className="panel p-3 sm:p-4">
        <RegionTable war={war} faces={faces} />
      </div>
    </section>
  );
}

function WarList({
  wars,
  onOpen,
}: {
  wars: PublicWar[];
  onOpen: (id: string) => void;
}) {
  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-onbg">📜 ทุกวอร์</h2>
      {wars.map((w) => (
        <button
          key={w.id}
          className="panel flex w-full flex-wrap items-center gap-x-3 gap-y-1 p-3 text-left"
          style={{ cursor: "pointer" }}
          onClick={() => onOpen(w.id)}
        >
          <ResultBadge result={w.result} />
          <span className="min-w-0 flex-1 truncate font-display">
            VS {w.opponent}
          </span>
          {w.ourScore !== null && w.enemyScore !== null && (
            <span className="font-display">
              {w.ourScore.toLocaleString("en-US")} :{" "}
              {w.enemyScore.toLocaleString("en-US")}
            </span>
          )}
          <span
            className="flex w-full flex-wrap gap-x-3 text-ink-soft"
            style={{ fontSize: 14 }}
          >
            <span>📅 {formatWarDate(w.warDate)}</span>
            {WAR_STATUS.map((s) => (
              <span key={s.value}>
                {s.icon} {s.label} {countStatus(w, s.value)}
              </span>
            ))}
            {totalDamage(w) > 0 && (
              <span>💥 {formatDamage(totalDamage(w))}</span>
            )}
            {w.recordedBy && <span>✍️ {w.recordedBy}</span>}
          </span>
        </button>
      ))}
    </section>
  );
}

function MemberStats({
  members,
  wars,
}: {
  members: GuildDetail["members"];
  wars: PublicWar[];
}) {
  const [sort, setSort] = useState("rate");
  const [all, setAll] = useState(false);
  const by = SORTS.find((s) => s.value === sort)!.by;
  const stats = buildMemberStats(members, wars).sort((a, b) => by(b) - by(a));
  const rows = all ? stats : stats.slice(0, STAT_PREVIEW);
  const dmg = (v: number | null) => (v === null ? "—" : formatDamage(v));

  return (
    <section className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="text-onbg">👥 สรุปรายสมาชิก</h2>
        <select
          className="input-pixel ml-auto"
          style={{ width: "auto" }}
          aria-label="เรียงตาม"
          value={sort}
          onChange={(e) => setSort(e.target.value)}
        >
          {SORTS.map((s) => (
            <option key={s.value} value={s.value}>
              เรียงตาม {s.label}
            </option>
          ))}
        </select>
      </div>
      <div className="panel" style={{ overflowX: "auto", padding: 4 }}>
        <table className="poll-table">
          <thead>
            <tr>
              <th style={{ textAlign: "left" }}>ชื่อ</th>
              {WAR_STATUS.map((s) => (
                <th key={s.value}>{s.label}</th>
              ))}
              <th>% มา</th>
              <th style={{ textAlign: "right" }}>ดาเมจรวม</th>
              <th style={{ textAlign: "right" }}>ดาเมจเฉลี่ย</th>
              <th style={{ textAlign: "right" }}>ดาเมจสูงสุด</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((s) => (
              <tr key={s.memberId}>
                <td style={{ textAlign: "left", fontWeight: 600 }}>{s.ign}</td>
                <td>{s.joined}</td>
                <td>{s.full}</td>
                <td style={s.leave >= LEAVE_LIMIT ? OVER : undefined}>
                  {s.leave}
                </td>
                <td style={s.absent >= ABSENT_LIMIT ? OVER : undefined}>
                  {s.absent}
                </td>
                <td>{s.rate === null ? "—" : `${s.rate}%`}</td>
                <td style={{ textAlign: "right" }}>{dmg(s.totalDamage)}</td>
                <td style={{ textAlign: "right" }}>{dmg(s.avgDamage)}</td>
                <td style={{ textAlign: "right" }}>{dmg(s.bestDamage)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="p-2 text-ink-soft" style={{ fontSize: 13 }}>
          % มา นับรวมคนที่มาแต่ห้องเต็ม และไม่นับวันที่ลา · ตัวแดง = ขาดครบ{" "}
          {ABSENT_LIMIT} ครั้ง หรือลาตั้งแต่ {LEAVE_LIMIT} ครั้ง
        </p>
      </div>
      {stats.length > STAT_PREVIEW && (
        <button
          className="btn-pixel btn-ghost self-center"
          onClick={() => setAll((v) => !v)}
        >
          {all ? "ย่อ" : `ดูทั้งหมด (${stats.length})`}
        </button>
      )}
    </section>
  );
}

function WarDetail({
  war,
  faces,
  canEdit,
  onEdit,
  onDelete,
  onClose,
}: {
  war: PublicWar;
  faces: Map<string, string>;
  canEdit: boolean;
  onEdit: () => void;
  onDelete: () => void;
  onClose: () => void;
}) {
  const [lightbox, setLightbox] = useState<string | null>(null);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key !== "Escape") return;
      if (lightbox) setLightbox(null);
      else onClose();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [lightbox, onClose]);

  const joined = byStatus(war, "joined");
  const total = totalDamage(war);
  const stages = war.stages.filter((s) => s.our !== null || s.enemy !== null);
  const num = (v: number | null) =>
    v === null ? "—" : v.toLocaleString("en-US");

  return createPortal(
    <div
      className="fixed inset-0 z-40 flex items-center justify-center p-2 sm:p-4"
      style={{ background: "rgba(0,0,0,0.7)" }}
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`สถิติเจอ ${war.opponent}`}
        className="panel max-h-[92vh] w-full max-w-2xl overflow-y-auto p-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-2">
          <ResultBadge result={war.result} />
          <h3
            className="min-w-0 flex-1 truncate text-orange"
            style={{ margin: 0 }}
          >
            VS {war.opponent}
          </h3>
          <button
            className="btn-pixel btn-ghost"
            style={{ padding: "2px 10px" }}
            onClick={onClose}
            aria-label="ปิด"
          >
            ✕
          </button>
        </div>
        <div
          className="mt-1 flex flex-wrap gap-x-3 text-ink-soft"
          style={{ fontSize: 14 }}
        >
          <span>📅 {formatWarDate(war.warDate)}</span>
          {war.season !== null && <span>🏆 ฤดูกาล {war.season}</span>}
          {war.seasonPoints !== null && (
            <span>แต้มซีซั่น {num(war.seasonPoints)}</span>
          )}
          {war.recordedBy && <span>✍️ {war.recordedBy}</span>}
        </div>

        {(war.ourScore !== null || stages.length > 0) && (
          <div className="mt-3" style={{ overflowX: "auto" }}>
            <table className="poll-table">
              <thead>
                <tr>
                  <th />
                  {stages.length > 0 &&
                    war.stages.map((_, i) => <th key={i}>ด่าน {i + 1}</th>)}
                  <th>รวม</th>
                </tr>
              </thead>
              <tbody>
                {(["our", "enemy"] as const).map((side) => (
                  <tr key={side}>
                    <td style={{ textAlign: "left" }}>
                      {side === "our" ? "เรา" : war.opponent}
                    </td>
                    {stages.length > 0 &&
                      war.stages.map((s, i) => <td key={i}>{num(s[side])}</td>)}
                    <td style={{ fontWeight: 600 }}>
                      {num(side === "our" ? war.ourScore : war.enemyScore)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {stages.length > 0 && (
          <div className="mt-3">
            <StageChart war={war} />
          </div>
        )}

        <h4 className="mb-2 mt-4 font-display">
          ⚔️ มาวอร์ {joined.length} คน
          {total > 0 && ` · ดาเมจรวม ${formatDamage(total)}`}
        </h4>
        <RegionTable war={war} faces={faces} />

        {WAR_STATUS.filter((s) => s.value !== "joined").map((s) => (
          <NameList
            key={s.value}
            title={`${s.icon} ${s.label}`}
            entries={byStatus(war, s.value)}
            photos={s.value === "leave" ? war.leavePhotos : []}
            onPhoto={setLightbox}
          />
        ))}

        {war.note && (
          <p
            className="panel-inset mt-4 p-3"
            style={{ whiteSpace: "pre-line" }}
          >
            📝 {war.note}
          </p>
        )}

        {war.images.length > 0 && (
          <div className="mt-4 flex flex-wrap gap-2">
            {war.images.map((im, i) => (
              <button
                key={im.id}
                onClick={() => setLightbox(im.url)}
                style={{ cursor: "pointer" }}
              >
                <img
                  src={im.url}
                  alt={`รูปที่ ${i + 1}`}
                  style={{
                    width: 128,
                    height: 76,
                    objectFit: "cover",
                    borderRadius: 8,
                    border: "1px solid var(--wood-soft)",
                  }}
                />
              </button>
            ))}
          </div>
        )}

        {canEdit && (
          <div className="mt-4 flex justify-end gap-2">
            <button className="btn-pixel btn-red" onClick={onDelete}>
              ลบ
            </button>
            <button className="btn-pixel btn-blue" onClick={onEdit}>
              ✏️ แก้ไข
            </button>
          </div>
        )}
      </div>

      {lightbox && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          style={{ background: "rgba(0,0,0,0.88)" }}
          onClick={(e) => {
            e.stopPropagation();
            setLightbox(null);
          }}
        >
          <img
            src={lightbox}
            alt="รูปจากเกม"
            style={{ maxWidth: "100%", maxHeight: "92vh", borderRadius: 8 }}
          />
        </div>
      )}
    </div>,
    document.body,
  );
}

function NameList({
  title,
  entries,
  photos,
  onPhoto,
}: {
  title: string;
  entries: PublicWarEntry[];
  photos: PublicWar["leavePhotos"];
  onPhoto: (url: string) => void;
}) {
  if (entries.length === 0) return null;
  return (
    <>
      <h4 className="mb-2 mt-4 font-display">
        {title} {entries.length} คน
      </h4>
      <div className="flex flex-wrap gap-2">
        {entries.map((e) => {
          const photo = photos.find((f) => f.memberId === e.memberId);
          return (
            <span key={e.memberId ?? e.ign} className="badge">
              {e.ign}
              {e.reason && ` · ${e.reason}`}
              {photo && (
                <button
                  className="ml-1"
                  style={{ cursor: "pointer" }}
                  aria-label={`ดูรูปการลาของ ${e.ign}`}
                  onClick={() => onPhoto(photo.url)}
                >
                  📷
                </button>
              )}
            </span>
          );
        })}
      </div>
    </>
  );
}
