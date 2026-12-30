"use client";

import { useEffect, useState } from "react";
import {
  buildSeasonDays,
  CHILL_LABEL,
  CHILL_TIME,
  FIRST_SEASON,
  formatShortDate,
  seasonOf,
  todayKey,
  WAR_RESULT,
  WAR_TIME,
  type PublicWar,
  type SeasonDay,
} from "@/lib/guildWar";

// ปฏิทินวันวอร์ของซีซั่น (เสาร์-อาทิตย์ 4 สัปดาห์) · เลย 3 ทุ่มไม่มีผล = Chilling
export function SeasonCalendar({
  season,
  wars,
  onOpen,
}: {
  season: number | null; // ฤดูกาลที่เลือกดู · ก่อนมีปฏิทิน/ทุกฤดูกาล = ใช้ซีซั่นปัจจุบัน
  wars: PublicWar[];
  onOpen: (id: string) => void;
}) {
  // เดินเวลาเอง: เปิดหน้าค้างไว้จนเลย 3 ทุ่มก็เปลี่ยนให้
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(t);
  }, []);

  const current = seasonOf(todayKey(new Date(now)));
  const shown =
    season !== null && season >= FIRST_SEASON
      ? season
      : Math.max(current, FIRST_SEASON);
  const days = buildSeasonDays(shown, wars, now);
  const chills = days.filter((d) => d.state === "chill").length;

  return (
    <section className="flex flex-col gap-3" aria-label="ปฏิทินซีซั่น">
      <h2 className="text-onbg">🗓️ ปฏิทินวอร์ ฤดูกาล {shown}</h2>
      <div className="panel p-3 sm:p-4">
        <ol className="grid grid-cols-2 gap-2 lg:grid-cols-4">
          {[1, 2, 3, 4].map((week) => (
            <li key={week} className="panel-inset p-2">
              <div
                className="mb-1 text-center text-ink-soft"
                style={{ fontSize: 14 }}
              >
                สัปดาห์ที่ {week}
              </div>
              <div className="grid grid-cols-2 gap-1">
                {days
                  .filter((d) => d.week === week)
                  .map((d, i) => (
                    <Day
                      key={d.date}
                      day={d}
                      name={i === 0 ? "ส." : "อา."}
                      onOpen={onOpen}
                    />
                  ))}
              </div>
            </li>
          ))}
        </ol>
        <p className="mt-2 text-ink-soft" style={{ fontSize: 14 }}>
          วอร์ {WAR_TIME} น. · เลย {CHILL_TIME} น. ยังไม่มีผล ขึ้น 🏖️ {CHILL_LABEL}
          {chills > 0 && ` (${chills} วัน)`} ไม่นับว่าใครขาด · ลงผลย้อนหลังได้
          ป้ายจะเปลี่ยนให้เอง
        </p>
      </div>
    </section>
  );
}

function Day({
  day,
  name,
  onOpen,
}: {
  day: SeasonDay;
  name: string;
  onOpen: (id: string) => void;
}) {
  return (
    <div className={`war-day war-day--${day.state}`}>
      <span className="war-day__date">
        {name} {formatShortDate(day.date)}
      </span>
      {day.state === "chill" && (
        <>
          <span className="war-day__icon" aria-hidden>
            🏖️
          </span>
          <span className="war-day__text">{CHILL_LABEL}</span>
        </>
      )}
      {day.state === "today" && (
        <>
          <span className="war-day__icon" aria-hidden>
            ⚔️
          </span>
          <span className="war-day__text">วันนี้! รอลงผล</span>
        </>
      )}
      {day.state === "upcoming" && (
        <span className="war-day__text my-auto">รอวอร์</span>
      )}
      {day.wars.map((w) => {
        const r = WAR_RESULT.find((x) => x.value === w.result)!;
        return (
          <button
            key={w.id}
            className="flex w-full min-w-0 flex-col items-center"
            style={{ cursor: "pointer" }}
            onClick={() => onOpen(w.id)}
          >
            <span
              className="badge"
              style={{
                background: r.color,
                color: w.result === "draw" ? "#4a3526" : "#fff",
              }}
            >
              {r.label}
            </span>
            <span className="war-day__text w-full truncate">{w.opponent}</span>
          </button>
        );
      })}
    </div>
  );
}
