"use client";

import { useState } from "react";
import {
  nameDistance,
  parseWarText,
  type ImportedPlayer,
  type ImportedWar,
} from "@/lib/guildWar";

const MAYBE = 0.5; // ชื่อต่างกันไม่เกินครึ่ง = ขึ้นปุ่ม "ใช่คนนี้ไหม"

// ช่องวางข้อมูลทั้งนัดที่แปลงมาจากรูป (นอกเว็บ) + จับคู่ชื่อที่เว็บหาไม่เจอ
export function WarImport({
  roster,
  unmatched,
  candidates,
  onImport,
  onMatch,
}: {
  roster: string[];
  unmatched: ImportedPlayer[];
  candidates: { key: string; ign: string }[]; // คนที่ยังไม่ถูกติ๊ก
  onImport: (data: ImportedWar) => void;
  onMatch: (player: ImportedPlayer, key: string | null) => void; // null = ข้าม
}) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [note, setNote] = useState("");

  function apply(value: string) {
    const data = parseWarText(value);
    if (!data) {
      setNote("อ่านข้อความนี้ไม่ออก ตรวจว่าก๊อปมาครบ");
      return;
    }
    onImport(data);
    setText("");
    setNote("");
    setOpen(false);
  }

  async function copyRoster() {
    try {
      await navigator.clipboard.writeText(roster.join("\n"));
      setNote(`ก๊อปรายชื่อ ${roster.length} คนแล้ว`);
    } catch {
      setNote("ก๊อปไม่ได้ เบราว์เซอร์ไม่อนุญาต");
    }
  }

  const small = { padding: "4px 10px", fontSize: 14 };
  return (
    <section className="flex flex-col gap-2">
      <button
        type="button"
        className="btn-pixel btn-ghost self-start"
        style={small}
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        📋 วางข้อมูลทั้งนัด
      </button>
      {open && (
        <div className="panel-inset flex flex-col gap-2 p-3">
          <textarea
            className="input-pixel w-full"
            rows={5}
            aria-label="ข้อมูลทั้งนัด"
            placeholder={
              "คู่แข่ง: SoFarAway\nแต้มเรา: 1790\nแต้มคู่แข่ง: 2710\nมาวอ:\nHiyosaka = 10,348.26B"
            }
            value={text}
            onChange={(e) => setText(e.target.value)}
          />
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              className="btn-pixel btn-green"
              style={small}
              disabled={!text.trim()}
              onClick={() => apply(text)}
            >
              เติมลงฟอร์ม
            </button>
            <button
              type="button"
              className="btn-pixel btn-ghost"
              style={small}
              onClick={copyRoster}
            >
              ก๊อปรายชื่อสมาชิก
            </button>
          </div>
          <p className="text-ink-soft" style={{ fontSize: 14 }}>
            แทนที่คนที่ติ๊กมาวอไว้ · ยังไม่บันทึกจนกว่าจะกดบันทึก
          </p>
        </div>
      )}
      {note && (
        <p role="status" style={{ fontSize: 14 }}>
          {note}
        </p>
      )}
      {unmatched.length > 0 && (
        <div className="panel-inset p-3">
          <div className="font-display">
            ❓ หาชื่อไม่เจอ {unmatched.length} คน — เลือกว่าเป็นใคร
          </div>
          {unmatched.map((p, i) => {
            const ranked = candidates
              .map((c) => ({ ...c, d: nameDistance(p.name, c.ign) }))
              .sort((a, b) => a.d - b.d);
            const guess = ranked[0]?.d <= MAYBE ? ranked[0] : null;
            return (
              <div
                key={`${p.name}:${i}`}
                className="mt-2 flex flex-wrap items-center gap-2"
              >
                <span className="min-w-0 break-words">
                  {p.name}
                  <span className="text-ink-soft"> {p.damage}</span>
                </span>
                {guess && (
                  <button
                    type="button"
                    className="btn-pixel btn-green"
                    style={small}
                    onClick={() => onMatch(p, guess.key)}
                  >
                    ใช่ {guess.ign}
                  </button>
                )}
                <select
                  className="input-pixel"
                  style={{ width: 170 }}
                  aria-label={`${p.name} คือใคร`}
                  value=""
                  onChange={(e) =>
                    onMatch(
                      p,
                      e.target.value === "skip" ? null : e.target.value,
                    )
                  }
                >
                  <option value="" disabled>
                    เลือกชื่อ
                  </option>
                  <option value="skip">ข้ามคนนี้</option>
                  {ranked.map((c) => (
                    <option key={c.key} value={c.key}>
                      {c.ign}
                    </option>
                  ))}
                </select>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
