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
const LEAF_COLORS = ["#ff9a2e", "#f0562d", "#ffc53a"]; // ส้ม แดง ทอง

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

// มุมของใบ (องศาจากด้านล่างขึ้นไปข้างบน) — วาดข้างเดียวแล้วกลับด้าน
const LEAVES = [22, 44, 66, 88, 110, 130];

// ช่อใบเมเปิ้ลล้อมรูปวงกลม (รูปรัศมี 50 ในกรอบ 140)
export function MapleWreath() {
  return (
    <svg viewBox="0 0 140 140" className="champ-wreath" aria-hidden>
      {[1, -1].map((side) => (
        <g key={side} transform={`translate(70 70) scale(${side} 1)`}>
          {LEAVES.map((a, i) => (
            <path
              key={a}
              d={LEAF}
              transform={`rotate(${-a}) translate(0 57) rotate(${i % 2 ? 150 : 205}) scale(.36) translate(-32 -32)`}
              fill={LEAF_COLORS[i % LEAF_COLORS.length]}
              stroke="#7a2c0c"
              strokeWidth="3"
              strokeLinejoin="round"
            />
          ))}
        </g>
      ))}
    </svg>
  );
}

// ใบเมเปิ้ลร่วง: [ซ้าย %, ขนาด px, วินาทีต่อรอบ, เริ่มที่วินาทีไหนของรอบ]
const FALLING: [number, number, number, number][] = [
  [6, 22, 11, 2],
  [21, 16, 14, 9],
  [36, 20, 12, 6],
  [62, 17, 13, 1],
  [78, 24, 11, 7],
  [92, 18, 15, 12],
];

export function FallingLeaves() {
  return (
    <div className="maple-fall" aria-hidden>
      {FALLING.map(([left, size, seconds, at], i) => (
        <span
          key={left}
          style={{
            left: `${left}%`,
            width: size,
            color: LEAF_COLORS[i % LEAF_COLORS.length],
            animationDuration: `${seconds}s`,
            animationDelay: `${-at}s`,
          }}
        >
          <MapleLeaf />
        </span>
      ))}
    </div>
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

const FLOWERS = [
  [24, 44],
  [58, 30],
  [84, 50],
  [44, 62],
];

// พุ่มไม้ + ดอกไม้ข้างแท่น
export function Bush({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 110 76" className={className} aria-hidden>
      <path
        d="M4 76C-4 56 10 46 18 46 16 28 34 20 44 26 52 10 76 12 78 30c16-4 26 10 20 22 10 4 10 18 6 24z"
        fill="#4d9a27"
        stroke="#28551a"
        strokeWidth="3"
      />
      <path
        d="M22 50c-2-14 12-20 22-15 8-13 26-10 27 3M66 50c4-12 20-12 25-1M34 66c4-10 18-10 23-1"
        fill="none"
        stroke="#9ddb4c"
        strokeWidth="6"
        strokeLinecap="round"
      />
      {FLOWERS.map(([x, y]) => (
        <g key={x} transform={`translate(${x} ${y})`} fill="#ffd23e">
          <circle cx="-4" cy="-2" r="4" />
          <circle cx="4" cy="-2" r="4" />
          <circle cx="0" cy="4" r="4" />
          <circle cy="-5" r="4" />
          <circle r="3" fill="#e8622a" />
        </g>
      ))}
    </svg>
  );
}
