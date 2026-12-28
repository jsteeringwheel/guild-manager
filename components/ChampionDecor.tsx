// มงกุฎ/ใบเมเปิ้ล/เหรียญ ของแท่น Top 3 (Podium + SeasonPodium)

// สีมงกุฎตามอันดับ: ทอง / เงิน / ทองแดง
const CROWNS = [
  { body: "#ffcf3f", shine: "#fff3b0", band: "#f2a51d", line: "#8a4f00" },
  { body: "#d3dbe6", shine: "#ffffff", band: "#a7b3c4", line: "#4a5567" },
  { body: "#e59a5c", shine: "#ffd9b8", band: "#c4733a", line: "#6b3411" },
];

export function Crown({
  rank,
  className = "",
}: {
  rank: number;
  className?: string;
}) {
  const c = CROWNS[rank - 1];
  return (
    <svg viewBox="0 0 64 46" className={`champ-crown ${className}`} aria-hidden>
      <path
        d="M7 38 3 13l15 11L32 4l14 20 15-11-4 25z"
        fill={c.body}
        stroke={c.line}
        strokeWidth="2.5"
        strokeLinejoin="round"
      />
      <path d="M32 9 20.5 26 10 18.5 12 31h20z" fill={c.shine} opacity=".75" />
      <rect
        x="6"
        y="34"
        width="52"
        height="9"
        rx="3"
        fill={c.band}
        stroke={c.line}
        strokeWidth="2.5"
      />
      <g stroke={c.line} strokeWidth="1.5">
        <circle cx="3.5" cy="12" r="3" fill={c.shine} />
        <circle cx="60.5" cy="12" r="3" fill={c.shine} />
        <circle cx="32" cy="4.5" r="3.5" fill="#ff5a5a" />
        <circle cx="18" cy="38.5" r="2.6" fill="#4fb8ff" />
        <circle cx="32" cy="38.5" r="3" fill="#ff5a5a" />
        <circle cx="46" cy="38.5" r="2.6" fill="#4fb8ff" />
      </g>
    </svg>
  );
}

const LEAF =
  "M32 2l5 12 9-4-2 14 16-4-5 10 7 6-16 8 2 6-14-3v15h-4V47l-14 3 2-6-16-8 7-6-5-10 16 4-2-14 9 4z";
export function MapleLeaf({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden>
      <path
        d={LEAF}
        fill="currentColor"
        stroke="#7a2c0c"
        strokeWidth="3"
        strokeLinejoin="round"
      />
      <path
        d="M32 12v35M32 45 14 32M32 45l18-13"
        fill="none"
        stroke="#7a2c0c"
        strokeOpacity=".45"
        strokeWidth="2.5"
      />
    </svg>
  );
}

const FLAME =
  "M100 190C58 190 30 162 30 124 30 108 20 100 17 84c11 6 18 5 21-2 5-14 0-26 7-42 7 13 14 13 21 5 9-10 22-14 34-27 12 13 25 17 34 27 7 8 14 8 21-5 7 16 2 28 7 42 3 7 10 8 21 2-3 16-13 24-13 40 0 38-28 66-70 66z";

// ออร่าพลังหลังรูปอันดับ 1 (วงรูปอยู่กลาง 100,115 รัศมี 62)
export function Aura() {
  return (
    <svg viewBox="0 0 200 200" className="champ-aura" aria-hidden>
      <path d={FLAME} fill="#ff7a00" className="champ-aura__outer" />
      <g transform="translate(9 11) scale(.91)">
        <path d={FLAME} fill="#ffd21f" className="champ-aura__inner" />
      </g>
    </svg>
  );
}

// เหรียญห้อยริบบิ้นแบบหน้าอันดับในเกม (อันดับ 1 ริบบิ้นแดง · 2-3 ริบบิ้นเขียวน้ำทะเล)
export function Medal({
  rank,
  className = "",
}: {
  rank: number;
  className?: string;
}) {
  return (
    <svg
      viewBox="0 0 40 56"
      role="img"
      aria-label={`อันดับ ${rank}`}
      className={`medal ${className}`}
    >
      <path
        d="M6 2h28v15L20 27 6 17z"
        fill={rank === 1 ? "#d93a26" : "#17809a"}
        stroke="#3a2412"
        strokeWidth="2"
      />
      <path d="M15 3h10v19l-5 3.5-5-3.5z" fill="#fff" opacity=".35" />
      <circle
        cx="20"
        cy="38"
        r="16"
        fill={`var(--medal-${rank})`}
        stroke="#3a2412"
        strokeWidth="2"
      />
      <circle
        cx="20"
        cy="38"
        r="11.5"
        fill="none"
        stroke="#fff"
        strokeOpacity=".7"
        strokeWidth="1.5"
      />
      <text
        x="20"
        y="44"
        textAnchor="middle"
        fontSize="17"
        fill="#3a2412"
        className="font-display"
      >
        {rank}
      </text>
    </svg>
  );
}
