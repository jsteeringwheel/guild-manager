"use client";

import { useMemo } from "react";
import { currentWeekKey } from "@/lib/week";

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

/** คีย์สัปดาห์ 3 อันที่เลือกได้ (ISO ของวันพฤหัสต้นสัปดาห์) */
export function useWeekKeys() {
  const thisKey = currentWeekKey();
  const prevKey = useMemo(
    () => new Date(new Date(thisKey).getTime() - WEEK_MS).toISOString(),
    [thisKey],
  );
  const nextKey = useMemo(
    () => new Date(new Date(thisKey).getTime() + WEEK_MS).toISOString(),
    [thisKey],
  );
  return { prevKey, thisKey, nextKey, weekKeys: [prevKey, thisKey, nextKey] };
}

// ตัวเลือกสัปดาห์ (รอบบอส รีเซ็ตทุกพฤหัส) — 3 ปุ่มตายตัว ไม่โชว์วันที่/เดือน
// ใช้ทั้งหน้าตารางบอสและหน้า "ลำดับคิวปาร์ตี้บอส" ให้เห็นสัปดาห์เดียวกันแบบเดียวกัน
export function WeekPicker({
  active,
  onSelect,
}: {
  active: string;
  onSelect: (weekKey: string) => void;
}) {
  const { prevKey, thisKey, nextKey } = useWeekKeys();
  const buttons = [
    { key: nextKey, label: "สัปดาห์หน้า" },
    { key: thisKey, label: "สัปดาห์นี้" },
    { key: prevKey, label: "สัปดาห์ก่อน" },
  ];

  return (
    <div className="panel p-3">
      <div className="grid grid-cols-3 gap-2">
        {buttons.map((w) => {
          const on = w.key === active;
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
              onClick={() => onSelect(w.key)}
            >
              {w.label}
            </button>
          );
        })}
      </div>
      <p className="mt-2 text-center text-ink-soft" style={{ fontSize: 13 }}>
        🔄 สลับสัปดาห์อัตโนมัติทุกวันพฤหัส เวลา 00:00 น.
      </p>
    </div>
  );
}
