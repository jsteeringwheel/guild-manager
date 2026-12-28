// ของตกแต่งแชมป์ (อันดับ 1) — ใช้ร่วมแท่นหน้าเมนูและตารางแดนเหนือ
// เป็นของประดับล้วน ๆ → aria-hidden · สไตล์/แอนิเมชันอยู่ที่ .champ-* ใน globals.css

export function Crown({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 46" className={`champ-crown ${className}`} aria-hidden>
      <path
        d="M7 38 3 13l15 11L32 4l14 20 15-11-4 25z"
        fill="#ffcf3f"
        stroke="#8a4f00"
        strokeWidth="2.5"
        strokeLinejoin="round"
      />
      <path d="M32 9 20.5 26 10 18.5 12 31h20z" fill="#fff3b0" opacity=".75" />
      <rect
        x="6"
        y="34"
        width="52"
        height="9"
        rx="3"
        fill="#f2a51d"
        stroke="#8a4f00"
        strokeWidth="2.5"
      />
      <g stroke="#8a4f00" strokeWidth="1.5">
        <circle cx="3.5" cy="12" r="3" fill="#ffe27a" />
        <circle cx="60.5" cy="12" r="3" fill="#ffe27a" />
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

// ประกายวิบวับ — ตำแหน่งเป็น % ของกล่องแม่ (ต้องเป็น position: relative)
export function Sparkles({ at }: { at: [left: number, top: number][] }) {
  return at.map(([left, top], i) => (
    <svg
      key={i}
      viewBox="0 0 20 20"
      className="champ-sparkle"
      style={{
        left: `${left}%`,
        top: `${top}%`,
        animationDelay: `${i * 0.5}s`,
      }}
      aria-hidden
    >
      <path
        d="M10 0 12.2 7.8 20 10l-7.8 2.2L10 20l-2.2-7.8L0 10l7.8-2.2z"
        fill="#fff4bd"
      />
    </svg>
  ));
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
