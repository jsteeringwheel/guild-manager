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

// มุมของใบ (องศาจากด้านล่างขึ้นไปข้างบน) — วาดข้างเดียวแล้วกลับด้าน
const LEAVES = [18, 33, 48, 63, 78, 93, 108, 122];

// ช่อมะกอกล้อมรูปวงกลม (รูปรัศมี 50 ในกรอบ 140)
export function Laurel() {
  return (
    <svg viewBox="0 0 140 140" className="champ-laurel" aria-hidden>
      {[1, -1].map((side) => (
        <g
          key={side}
          transform={`translate(70 70) scale(${side} 1)`}
          stroke="#8a4f00"
          strokeWidth="1"
        >
          {LEAVES.map((a, i) => (
            <g key={a} transform={`rotate(${-a}) translate(0 58)`}>
              <ellipse
                rx="9"
                ry="3.6"
                fill={i % 2 ? "#ffd65a" : "#f2ad2b"}
                transform="rotate(-28)"
              />
            </g>
          ))}
        </g>
      ))}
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
