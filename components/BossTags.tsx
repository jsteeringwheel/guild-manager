/* eslint-disable @next/next/no-img-element */
import { BOSS_ICON, sortBosses } from "@/lib/game";

// แสดงไอคอนบอสของสมาชิก (ใช้ในรายชื่อ + ตอนเลือกลงตาราง)
export function BossTags({
  bosses,
  size = 18,
}: {
  bosses: string[];
  size?: number;
}) {
  if (!bosses.length) return null;
  return (
    <span className="flex flex-wrap items-center gap-1">
      {sortBosses(bosses).map((b) =>
        BOSS_ICON[b] ? (
          <img
            key={b}
            src={BOSS_ICON[b]}
            alt={b}
            title={b}
            style={{
              width: size,
              height: size,
              borderRadius: 4,
              objectFit: "cover",
              objectPosition: "top",
            }}
          />
        ) : (
          <span
            key={b}
            className="badge"
            style={{ background: "var(--red)", color: "#fff", fontSize: 11 }}
          >
            {b}
          </span>
        ),
      )}
    </span>
  );
}
