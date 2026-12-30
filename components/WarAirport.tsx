"use client";
/* eslint-disable @next/next/no-img-element */

import { useState } from "react";
import { createPortal } from "react-dom";
import {
  ABSENT_LIMIT,
  buildPassengers,
  formatShortDate,
  LEAVE_LIMIT,
  type Passenger,
  type PublicWar,
} from "@/lib/guildWar";
import type { GuildDetail } from "@/lib/serialize";

const PREVIEW = 6; // จำนวนคนก่อนกด "ดูทั้งหมด"

type Props = { members: GuildDetail["members"]; wars: PublicWar[] };

const absentees = ({ members, wars }: Props) =>
  buildPassengers(members, wars, "absent", ABSENT_LIMIT);
const leavers = ({ members, wars }: Props) =>
  buildPassengers(members, wars, "leave", LEAVE_LIMIT);

// แถบแดงบนสุดของหน้า กดแล้วเลื่อนไปดูรายชื่อ
export function AirportAlert(props: Props) {
  const absent = absentees(props).length;
  const leave = leavers(props).length;
  if (absent + leave === 0) return null;
  return (
    <div className="panel war-alert" role="status">
      <span className="font-display">🚨 แจ้งเตือน</span>
      {absent > 0 && (
        <a href="#ticket-queue">
          ขาดวอร์ครบ {ABSENT_LIMIT} ครั้ง {absent} คน ↓
        </a>
      )}
      {leave > 0 && (
        <a href="#departure-hall">
          ลาเกิน {LEAVE_LIMIT - 1} ครั้ง {leave} คน ↓
        </a>
      )}
    </div>
  );
}

export function AirportSections(props: Props) {
  return (
    <>
      <TicketQueue list={absentees(props)} />
      <DepartureHall list={leavers(props)} />
    </>
  );
}

// ขาดครบเกณฑ์ → ตั๋วคนละใบ
function TicketQueue({ list }: { list: Passenger[] }) {
  const [all, setAll] = useState(false);
  return (
    <section
      id="ticket-queue"
      aria-label="เข้าคิวจองตั๋ว"
      className="panel airport airport--ticket"
    >
      <header className="airport__sign">
        <AirlineLogo />
        <div className="min-w-0">
          <div className="airport__small">เข้าคิวจองตั๋ว</div>
          <h2>วางโต๊ะกุนิ แอร์ไลน์</h2>
        </div>
        <span className="airport__count">{list.length} คน</span>
      </header>
      <div className="p-3 sm:p-4">
        {list.length === 0 ? (
          <Empty>ยังไม่มีใครขาดวอร์ครบ {ABSENT_LIMIT} ครั้ง เคาน์เตอร์ว่าง</Empty>
        ) : (
          <ol className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {(all ? list : list.slice(0, PREVIEW)).map((p, i) => (
              <li key={p.memberId} className="ticket">
                <div className="ticket__stub">
                  <span>คิวที่</span>
                  <b>{i + 1}</b>
                </div>
                <div className="ticket__main">
                  <span className="ticket__name">{p.ign}</span>
                  <span className="ticket__alert">
                    ขาดวอร์ {p.trips.length} ครั้ง
                  </span>
                  <span className="text-ink-soft" style={{ fontSize: 13 }}>
                    {p.trips.map((t) => formatShortDate(t.date)).join(" · ")}
                  </span>
                </div>
              </li>
            ))}
          </ol>
        )}
        <More total={list.length} all={all} onToggle={() => setAll(!all)} />
      </div>
    </section>
  );
}

// ลาเกินเกณฑ์ → กระดานไฟลต์ขาออก พร้อมเหตุผลและรูป
function DepartureHall({ list }: { list: Passenger[] }) {
  const [all, setAll] = useState(false);
  const [photo, setPhoto] = useState<string | null>(null);
  return (
    <section
      id="departure-hall"
      aria-label="อาคารรอรับผู้โดยสารขาออก"
      className="panel airport airport--hall"
    >
      <header className="airport__sign">
        <TerminalLogo />
        <div className="min-w-0">
          <div className="airport__small">ลาเกิน {LEAVE_LIMIT - 1} ครั้ง</div>
          <h2>อาคารรอรับผู้โดยสารขาออก</h2>
        </div>
        <span className="airport__count">{list.length} คน</span>
      </header>
      <div className="p-3 sm:p-4">
        {list.length === 0 ? (
          <Empty>ยังไม่มีใครลาเกิน {LEAVE_LIMIT - 1} ครั้ง อาคารเงียบสงบ</Empty>
        ) : (
          <ol className="flight-board">
            {(all ? list : list.slice(0, PREVIEW)).map((p) => (
              <li key={p.memberId}>
                <div className="flight-board__head">
                  <span className="min-w-0 truncate">{p.ign}</span>
                  <span className="flight-board__alert">
                    ลา {p.trips.length} ครั้ง
                  </span>
                </div>
                <ul>
                  {p.trips.map((t) => (
                    <li key={t.date} className="flex gap-2">
                      <span className="flight-board__date">
                        {formatShortDate(t.date)}
                      </span>
                      <span className="min-w-0 flex-1 break-words">
                        {t.reason || "ไม่ได้ใส่เหตุผล"}
                        {t.photo && (
                          <button
                            className="ml-2"
                            style={{ cursor: "pointer" }}
                            aria-label={`ดูรูปการลาของ ${p.ign} ${formatShortDate(t.date)}`}
                            onClick={() => setPhoto(t.photo!)}
                          >
                            📷 ดูรูป
                          </button>
                        )}
                      </span>
                    </li>
                  ))}
                </ul>
              </li>
            ))}
          </ol>
        )}
        <More total={list.length} all={all} onToggle={() => setAll(!all)} />
      </div>
      {photo &&
        createPortal(
          <button
            className="fixed inset-0 z-50 flex items-center justify-center p-4"
            style={{ background: "rgba(0,0,0,0.88)" }}
            aria-label="ปิดรูป"
            autoFocus
            onKeyDown={(e) => e.key === "Escape" && setPhoto(null)}
            onClick={() => setPhoto(null)}
          >
            <img
              src={photo}
              alt="หลักฐานการลา"
              style={{ maxWidth: "100%", maxHeight: "92vh", borderRadius: 8 }}
            />
          </button>,
          document.body,
        )}
    </section>
  );
}

function Empty({ children }: { children: React.ReactNode }) {
  return <p className="p-2 text-center text-ink-soft">✅ {children}</p>;
}

function More({
  total,
  all,
  onToggle,
}: {
  total: number;
  all: boolean;
  onToggle: () => void;
}) {
  if (total <= PREVIEW) return null;
  return (
    <div className="mt-3 text-center">
      <button className="btn-pixel btn-ghost" onClick={onToggle}>
        {all ? "ย่อ" : `ดูทั้งหมด (${total})`}
      </button>
    </div>
  );
}

// โลโก้สายการบิน: เครื่องบินแบกโต๊ะญี่ปุ่น
function AirlineLogo() {
  return (
    <svg viewBox="0 0 96 96" className="airport__logo" aria-hidden>
      <circle
        cx="48"
        cy="48"
        r="45"
        fill="#ffe9b8"
        stroke="#5b2413"
        strokeWidth="4"
      />
      <path
        d="M8 62a42 42 0 0 0 80 0c-9-5-15 3-24-1s-15 4-24 0-20 5-32 1z"
        fill="#fff"
      />
      <g
        stroke="#5b2413"
        strokeWidth="3"
        strokeLinejoin="round"
        strokeLinecap="round"
      >
        <g transform="rotate(-10 48 50)">
          {/* โต๊ะ + ถ้วยชา */}
          <path d="M36 38v-9M61 38v-9" fill="none" strokeWidth="5" />
          <path d="M28 23h41v7H28z" fill="#c9793a" />
          <path d="M43 15h11v5q0 3-5.5 3T43 20z" fill="#7cc36a" />
          {/* หาง */}
          <path d="M22 45 13 27h10l12 13z" fill="#ff922e" />
          {/* ลำตัว */}
          <path
            d="M16 45q2-8 14-8h36q19 0 19 11 0 10-19 10H34q-15 0-18-13z"
            fill="#fff"
          />
          <path d="M70 39q14 1 15 8H71z" fill="#8fd6ff" />
          <path d="M18 51q24 3 66-1-3 8-18 8H34q-11 0-16-7z" fill="#e0483c" />
          {/* ปีก */}
          <path d="M42 52h17L44 73h-9z" fill="#ff922e" />
          <path
            d="M36 45h.1M45 45h.1M54 45h.1M63 45h.1"
            fill="none"
            strokeWidth="5"
          />
        </g>
      </g>
    </svg>
  );
}

// โลโก้อาคารผู้โดยสาร: หอบังคับการ + อาคาร + เครื่องกำลังขึ้น
function TerminalLogo() {
  return (
    <svg viewBox="0 0 96 96" className="airport__logo" aria-hidden>
      <circle
        cx="48"
        cy="48"
        r="45"
        fill="#cdbcf2"
        stroke="#2c2150"
        strokeWidth="4"
      />
      <g
        stroke="#2c2150"
        strokeWidth="3"
        strokeLinejoin="round"
        strokeLinecap="round"
      >
        <path d="M24 74V40h10v34z" fill="#fff8ea" />
        <path d="M16 26h26l-5 15H21z" fill="#8fd6ff" />
        <path d="M17 26q12-9 24 0z" fill="#ff922e" />
        <path d="M29 20v-7" fill="none" />
        <path d="M34 74V58q22-14 46 0v16z" fill="#fff8ea" />
        <path
          d="M32 59q24-17 50 0"
          fill="none"
          stroke="#ff922e"
          strokeWidth="5"
        />
        <path d="M43 74V63h8v11M57 74V63h8v11" fill="#8fd6ff" />
        <path d="M12 74h72" fill="none" />
        <path d="m52 40 22-13q6-3 8 0t-3 6L57 45l-7 1-6-6 4-2z" fill="#fff" />
        <path d="m62 34-9-7 5-2 13 5z" fill="#ffc94d" />
      </g>
    </svg>
  );
}
