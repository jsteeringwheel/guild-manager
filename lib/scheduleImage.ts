// ── วาดรูป "ตารางลงบอส" ของสัปดาห์ เป็น PNG (ฝั่ง client) ────────────
// วาดด้วย Canvas 2D ตรง ๆ (ไม่พึ่ง lib จับภาพ DOM) → ผลเหมือนกันทุกเครื่อง รวม iOS Safari
// ลำดับ/การจัดกลุ่มมาจาก buildPartyQueue() ใน lib/party.ts (กฎเดียวกับหน้า "ลำดับคิว")
// ธีมแฟนตาซีเวทมนตร์ 2 โทน: night (ฟ้าราตรี + ทอง) / day (ฟ้าพาสเทล + ทอง)

import { BOSS_ICON } from "./game";
import { DAY_FULL, type DayGroup, type QueueItem } from "./party";

export type ScheduleTheme = "night" | "day";

export type ScheduleImageInput = {
  guildName: string;
  title: string; // หัวรูปตัวใหญ่ เช่น "วันพฤหัสบดี"
  subtitle: string; // ป้ายใต้หัว เช่น "ตารางลงบอส · 24 ธ.ค. 2569"
  footer: string; // เช่น "อัปเดต พฤ. 18 · 21:05"
  groups: DayGroup[];
  partySizeOf: (item: QueueItem) => number; // ไว้นับช่องว่าง
  theme: ScheduleTheme;
  highlight?: string; // ชื่อที่ค้นหา → ไฮไลต์พื้นทองในรูป
};

// ขนาดเป็น CSS px — ตอนวาดคูณ scale ให้ซูมแล้วยังคม
const W = 1200;
const PAD = 48;
// จำกัดพื้นที่ canvas (iOS Safari วาดไม่ขึ้นถ้าเกิน ~16.7M pixel)
const MAX_PIXELS = 16_000_000;
const MAX_SCALE = 3;

type Palette = {
  bg: (ctx: CanvasRenderingContext2D, h: number) => void;
  circle: string;
  circle2: string;
  guild: string;
  titleGrad: [string, string, string];
  titleGlow: string;
  pillBg: string;
  pillBorder: string;
  pillText: string;
  frameBg: string;
  frameBorder: string;
  headBg: string | null; // null = ไม่มีแถบหัวตาราง (ใช้เส้นใต้)
  headText: string;
  headLine: string;
  rowBg: string | null;
  rowLine: string | null;
  dayBg: [string, string] | null; // pill ไล่สี (night) — null = ตัวหนังสือ + เส้น (day)
  dayText: string;
  dayLine: string;
  noBorder: string;
  noText: string;
  time: string;
  timeGlow: string | null;
  text: string;
  soft: string;
  sep: string;
  absent: string;
  empty: string;
  okBg: string;
  okBorder: string;
  okText: string;
  waitBg: string;
  waitBorder: string;
  waitText: string;
  iconRing: string;
  iconBg: string;
  footer: string;
};

const PALETTES: Record<ScheduleTheme, Palette> = {
  night: {
    bg: (ctx, h) => {
      const g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, "#0d1330");
      g.addColorStop(1, "#161b45");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, h);
      glow(ctx, W * 0.82, 0, 620, "rgba(59,79,168,0.75)");
      glow(ctx, 0, h, 560, "rgba(90,47,143,0.7)");
      stars(ctx, h, ["rgba(255,255,255,0.5)", "rgba(255,233,168,0.45)"]);
    },
    circle: "rgba(255,217,121,0.22)",
    circle2: "rgba(159,180,255,0.18)",
    guild: "#ffd979",
    titleGrad: ["#fff6d6", "#ffc94d", "#e89a2a"],
    titleGlow: "rgba(255,201,77,0.55)",
    pillBg: "rgba(255,255,255,0.06)",
    pillBorder: "rgba(255,217,121,0.55)",
    pillText: "#e9dfff",
    frameBg: "rgba(11,16,48,0.66)",
    frameBorder: "rgba(255,217,121,0.6)",
    headBg: null,
    headText: "#ffd979",
    headLine: "rgba(255,217,121,0.33)",
    rowBg: "rgba(255,255,255,0.05)",
    rowLine: null,
    dayBg: ["#7b5cff", "#3fa9ff"],
    dayText: "#ffffff",
    dayLine: "",
    noBorder: "#ffd979",
    noText: "#ffd979",
    time: "#ffffff",
    timeGlow: "rgba(143,176,255,0.9)",
    text: "#f4ecd8",
    soft: "#b7b0e0",
    sep: "rgba(255,217,121,0.55)",
    absent: "#ff9e7a",
    empty: "#7d78a8",
    okBg: "rgba(255,217,121,0.13)",
    okBorder: "rgba(255,217,121,0.6)",
    okText: "#ffd979",
    waitBg: "rgba(0,0,0,0)",
    waitBorder: "rgba(125,163,255,0.45)",
    waitText: "#b7d3ff",
    iconRing: "rgba(255,217,121,0.55)",
    iconBg: "rgba(255,255,255,0.1)",
    footer: "#a9a3d6",
  },
  day: {
    bg: (ctx, h) => {
      const g = ctx.createLinearGradient(0, 0, W * 0.3, h);
      g.addColorStop(0, "#bfe6ff");
      g.addColorStop(0.4, "#eaf6ff");
      g.addColorStop(1, "#fff6e3");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, h);
      stars(ctx, h, ["rgba(255,255,255,0.9)", "rgba(143,208,255,0.5)"], 0.35);
    },
    circle: "rgba(232,184,74,0.35)",
    circle2: "rgba(127,156,255,0.25)",
    guild: "#6a7fd0",
    titleGrad: ["#3b4aa8", "#2f3a8a", "#2f3a8a"],
    titleGlow: "rgba(255,255,255,0.95)",
    pillBg: "#ffffff",
    pillBorder: "#e8c46a",
    pillText: "#7a5a12",
    frameBg: "rgba(255,255,255,0.88)",
    frameBorder: "#e8c46a",
    headBg: "grad",
    headText: "#ffffff",
    headLine: "",
    rowBg: null,
    rowLine: "#d9def5",
    dayBg: null,
    dayText: "#b07a10",
    dayLine: "#e8c46a",
    noBorder: "#8fa3f0",
    noText: "#4b5bc4",
    time: "#2f3a8a",
    timeGlow: null,
    text: "#3b3560",
    soft: "#8a86b0",
    sep: "#e8c46a",
    absent: "#e0603a",
    empty: "#b5b3cc",
    okBg: "#fff3cf",
    okBorder: "#e8c46a",
    okText: "#a87406",
    waitBg: "#e8efff",
    waitBorder: "#e8efff",
    waitText: "#4b5bc4",
    iconRing: "#c9d4ff",
    iconBg: "#eef3ff",
    footer: "#6a7fd0",
  },
};

// คอลัมน์ (x ภายในกรอบ นับจากขอบใน)
const FRAME_X = PAD;
const FRAME_W = W - PAD * 2;
const IN_X = FRAME_X + 20;
const IN_W = FRAME_W - 40;
const COL = {
  no: { x: 0, w: 54 },
  time: { x: 54, w: 100 },
  boss: { x: 154, w: 290 },
  lead: { x: 444, w: 180 },
  mem: { x: 624, w: 310 },
  st: { x: 934, w: IN_W - 934 },
};
const CELL_PAD = 12;
const HIT_BG = "#ffc94d";
const HIT_TEXT = "#3a2600";
const ROW_MIN = 66;
const ROW_GAP = 6;
const LINE_H = 27;
const DAY_H = 52;
const ICON = 36;

// ── ฟอนต์: next/font ตั้งชื่อ family แบบ hash ไว้ใน CSS var ──
function fontVar(name: string, fallback: string): string {
  if (typeof document === "undefined") return fallback;
  const v = getComputedStyle(document.documentElement)
    .getPropertyValue(name)
    .trim();
  return v || fallback;
}

type Fonts = { head: string; body: string };

async function loadFonts(): Promise<Fonts> {
  // ลำดับเดียวกับ globals.css: อังกฤษ/ตัวเลข = Maplestory · ไทย = Kanit
  const family = `${fontVar("--font-maple", "sans-serif")}, ${fontVar("--font-kanit", "sans-serif")}`;
  const head = family;
  const body = family;
  const sample = "ตารางลงบอส 0123 Will";
  try {
    await Promise.all([
      document.fonts.load(`600 20px ${head}`, sample),
      document.fonts.load(`500 20px ${head}`, sample),
      document.fonts.load(`400 20px ${head}`, sample),
      document.fonts.load(`400 20px ${body}`, sample),
    ]);
  } catch {
    // โหลดไม่ได้ก็ใช้ fallback
  }
  return { head, body };
}

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

// ── helper วาด ──
function glow(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  color: string,
) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, color);
  g.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = g;
  ctx.fillRect(x - r, y - r, r * 2, r * 2);
}

// จุดดาวแบบสุ่มคงที่ (seed ตายตัว — รูปออกมาเหมือนเดิมทุกครั้ง)
function stars(
  ctx: CanvasRenderingContext2D,
  h: number,
  colors: string[],
  density = 1,
) {
  let seed = 7;
  const rnd = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  const n = Math.round(((W * h) / 9000) * density);
  for (let i = 0; i < n; i++) {
    ctx.fillStyle = colors[i % colors.length];
    ctx.beginPath();
    ctx.arc(rnd() * W, rnd() * h, rnd() * 1.3 + 0.4, 0, Math.PI * 2);
    ctx.fill();
  }
}

// วงเวทย์ (วาดเอง: วงซ้อน + หกแฉก + ขีดรอบวง)
function magicCircle(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  color: string,
) {
  ctx.save();
  ctx.strokeStyle = color;
  const ring = (rr: number, lw: number) => {
    ctx.lineWidth = lw;
    ctx.beginPath();
    ctx.arc(cx, cy, rr, 0, Math.PI * 2);
    ctx.stroke();
  };
  ring(r, 3);
  ring(r * 0.92, 1.5);
  ring(r * 0.72, 2);
  ring(r * 0.3, 2);
  const pt = (i: number, rr: number) => {
    const a = (i * Math.PI) / 3 - Math.PI / 2;
    return [cx + rr * Math.cos(a), cy + rr * Math.sin(a)] as const;
  };
  ctx.lineWidth = 1.5;
  for (const start of [0, 1]) {
    ctx.beginPath();
    [0, 2, 4].forEach((k, idx) => {
      const [x, y] = pt(k + start, r * 0.72);
      if (idx === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.closePath();
    ctx.stroke();
  }
  ctx.beginPath();
  for (let i = 0; i < 6; i++) {
    const [x, y] = pt(i, r * 0.72);
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.stroke();
  // ขีดเล็ก ๆ ระหว่างวงนอก
  ctx.lineWidth = 1.2;
  for (let i = 0; i < 48; i++) {
    const a = (i / 48) * Math.PI * 2;
    const r1 = r * 0.93;
    const r2 = i % 4 === 0 ? r * 0.99 : r * 0.965;
    ctx.beginPath();
    ctx.moveTo(cx + r1 * Math.cos(a), cy + r1 * Math.sin(a));
    ctx.lineTo(cx + r2 * Math.cos(a), cy + r2 * Math.sin(a));
    ctx.stroke();
  }
  ctx.restore();
}

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

function ellipsize(ctx: CanvasRenderingContext2D, text: string, max: number) {
  if (ctx.measureText(text).width <= max) return text;
  let s = text;
  while (s.length > 1 && ctx.measureText(s + "…").width > max)
    s = s.slice(0, -1);
  return s + "…";
}

// ── โครงข้อมูลต่อแถว (คำนวณก่อน เพื่อรู้ความสูงรวม) ──
type Token = { text: string; absent: boolean; empty: boolean; hit: boolean };

type RowLayout = {
  kind: "row";
  index: number;
  item: QueueItem;
  lead: Token | null;
  memLines: Token[][];
  height: number;
};
type DayLayout = { kind: "day"; label: string; height: number };

function tokensOf(item: QueueItem, partySize: number, highlight: string) {
  const isHit = (ign: string) => !!highlight && ign === highlight;
  const leadM = item.members.find((m) => m.slotNo === 1) ?? null;
  const rest = item.members.filter((m) => m !== leadM);
  const tokens: Token[] = rest.map((m) => ({
    text: m.ign,
    absent: m.absent,
    empty: false,
    hit: isHit(m.ign),
  }));
  const emptyCount = Math.max(0, partySize - item.members.length);
  if (emptyCount > 0)
    tokens.push({
      text: `ว่าง ${emptyCount}`,
      absent: false,
      empty: true,
      hit: false,
    });
  const lead: Token | null = leadM
    ? {
        text: leadM.ign,
        absent: leadM.absent,
        empty: false,
        hit: isHit(leadM.ign),
      }
    : null;
  return { lead, tokens };
}

const SEP = "  ·  ";
const shownText = (t: Token) => (t.absent ? `${t.text} (ไม่มา)` : t.text);

function wrapTokens(
  ctx: CanvasRenderingContext2D,
  tokens: Token[],
  max: number,
): Token[][] {
  const lines: Token[][] = [];
  let line: Token[] = [];
  let w = 0;
  const sepW = ctx.measureText(SEP).width;
  for (const t of tokens) {
    const tw = ctx.measureText(shownText(t)).width;
    const need = line.length ? sepW + tw : tw;
    if (line.length && w + need > max) {
      lines.push(line);
      line = [t];
      w = tw;
    } else {
      line.push(t);
      w += need;
    }
  }
  if (line.length) lines.push(line);
  return lines.length ? lines : [[]];
}

/** วาดรูปตารางลงบอส คืน canvas (ยังไม่แปลงเป็นไฟล์) */
export async function renderScheduleImage(
  input: ScheduleImageInput,
): Promise<HTMLCanvasElement> {
  const P = PALETTES[input.theme];
  const fonts = await loadFonts();
  const bossNames = [
    ...new Set(input.groups.flatMap((g) => g.items.flatMap((i) => i.bosses))),
  ];
  const icons = new Map<string, HTMLImageElement>();
  await Promise.all(
    bossNames.map(async (b) => {
      const src = BOSS_ICON[b];
      if (!src) return;
      const img = await loadImage(src);
      if (img) icons.set(b, img);
    }),
  );

  // วัดเลย์เอาต์บน canvas ชั่วคราว
  const measure = document.createElement("canvas").getContext("2d")!;
  measure.font = `400 19px ${fonts.body}`;
  const layout: (RowLayout | DayLayout)[] = [];
  let idx = 0;
  // รูปรายวัน (กลุ่มเดียว) ไม่ต้องมีแถบหัววันซ้ำกับหัวรูป
  const showDayRows = input.groups.length > 1;
  for (const g of input.groups) {
    if (showDayRows)
      layout.push({
      kind: "day",
      label: g.day === null ? "ยังไม่กำหนดเวลา" : DAY_FULL[g.day],
      height: DAY_H,
    });
    for (const item of g.items) {
      const { lead, tokens } = tokensOf(
        item,
        input.partySizeOf(item),
        input.highlight ?? "",
      );
      const memLines = wrapTokens(measure, tokens, COL.mem.w - CELL_PAD * 2);
      const height = Math.max(ROW_MIN, memLines.length * LINE_H + 26);
      layout.push({ kind: "row", index: ++idx, item, lead, memLines, height });
    }
  }

  const HEADER_H = 220;
  const TABLE_HEAD_H = 54;
  const bodyH = layout.reduce(
    (s, r) => s + r.height + (r.kind === "row" ? ROW_GAP : 0),
    0,
  );
  const frameY = HEADER_H;
  const frameH = TABLE_HEAD_H + bodyH + 36;
  const H = frameY + frameH + 90;

  const scale = Math.min(MAX_SCALE, Math.sqrt(MAX_PIXELS / (W * H)));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(W * scale);
  canvas.height = Math.round(H * scale);
  const ctx = canvas.getContext("2d")!;
  ctx.scale(scale, scale);
  ctx.textBaseline = "middle";

  // ── พื้นหลัง + วงเวทย์ ──
  P.bg(ctx, H);
  magicCircle(ctx, W - 40, 60, 320, P.circle);
  magicCircle(ctx, 30, H - 40, 200, P.circle2);

  // ── หัวรูป ──
  ctx.textAlign = "center";
  ctx.fillStyle = P.guild;
  ctx.font = `500 20px ${fonts.head}`;
  ctx.letterSpacing = "4px";
  ctx.fillText(
    `✦  ${ellipsize(ctx, input.guildName, W - 300)}  ✦`,
    W / 2,
    PAD + 14,
  );
  ctx.letterSpacing = "0px";

  ctx.font = `600 54px ${fonts.head}`;
  const titleY = PAD + 76;
  const tg = ctx.createLinearGradient(0, titleY - 30, 0, titleY + 30);
  tg.addColorStop(0, P.titleGrad[0]);
  tg.addColorStop(0.6, P.titleGrad[1]);
  tg.addColorStop(1, P.titleGrad[2]);
  ctx.save();
  ctx.shadowColor = P.titleGlow;
  ctx.shadowBlur = 18;
  ctx.fillStyle = tg;
  ctx.fillText(ellipsize(ctx, input.title, W - 200), W / 2, titleY);
  ctx.restore();

  ctx.font = `400 19px ${fonts.head}`;
  const pillText = input.subtitle;
  const pw = ctx.measureText(pillText).width + 52;
  const py = PAD + 132;
  roundRect(ctx, W / 2 - pw / 2, py - 19, pw, 38, 19);
  ctx.fillStyle = P.pillBg;
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = P.pillBorder;
  ctx.stroke();
  ctx.fillStyle = P.pillText;
  ctx.fillText(pillText, W / 2, py + 1);

  // ── กรอบตาราง ──
  roundRect(ctx, FRAME_X, frameY, FRAME_W, frameH, 20);
  ctx.fillStyle = P.frameBg;
  ctx.fill();
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = P.frameBorder;
  ctx.stroke();

  // หัวคอลัมน์
  const headY = frameY + 16;
  if (P.headBg) {
    const hg = ctx.createLinearGradient(IN_X, 0, IN_X + IN_W, 0);
    hg.addColorStop(0, "#5b6fe0");
    hg.addColorStop(1, "#7fb8ff");
    roundRect(ctx, IN_X, headY, IN_W, TABLE_HEAD_H - 10, 12);
    ctx.fillStyle = hg;
    ctx.fill();
  } else {
    ctx.strokeStyle = P.headLine;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(IN_X, headY + TABLE_HEAD_H - 8);
    ctx.lineTo(IN_X + IN_W, headY + TABLE_HEAD_H - 8);
    ctx.stroke();
  }
  ctx.textAlign = "left";
  ctx.font = `500 17px ${fonts.head}`;
  ctx.fillStyle = P.headText;
  const headMid = headY + (TABLE_HEAD_H - 10) / 2;
  (
    [
      ["#", COL.no],
      ["เวลา", COL.time],
      ["บอส", COL.boss],
      ["หัวตี้", COL.lead],
      ["สมาชิก", COL.mem],
      ["สถานะ", COL.st],
    ] as const
  ).forEach(([label, c]) =>
    ctx.fillText(label, IN_X + c.x + CELL_PAD, headMid + 1),
  );

  // ── แถว ──
  let y = frameY + 16 + TABLE_HEAD_H + 4;
  for (const r of layout) {
    if (r.kind === "day") {
      drawDay(ctx, P, fonts, r.label, y, r.height);
      y += r.height;
      continue;
    }
    drawRow(ctx, P, fonts, icons, r, y);
    y += r.height + ROW_GAP;
  }

  // ── ท้ายรูป ──
  ctx.textAlign = "center";
  ctx.font = `400 16px ${fonts.head}`;
  ctx.fillStyle = P.footer;
  ctx.fillText(`✦  ขอให้ทุกตี้เคลียร์ราบรื่น  ✦`, W / 2, frameY + frameH + 36);
  ctx.font = `400 14px ${fonts.head}`;
  ctx.fillText(input.footer, W / 2, frameY + frameH + 62);

  return canvas;
}

function drawDay(
  ctx: CanvasRenderingContext2D,
  P: Palette,
  fonts: Fonts,
  label: string,
  y: number,
  h: number,
) {
  const mid = y + h / 2 + 4;
  ctx.font = `500 20px ${fonts.head}`;
  ctx.textAlign = "left";
  const text = `✦  ${label}  ✦`;
  const tw = ctx.measureText(text).width;
  if (P.dayBg) {
    const g = ctx.createLinearGradient(IN_X, 0, IN_X + tw + 44, 0);
    g.addColorStop(0, P.dayBg[0]);
    g.addColorStop(1, P.dayBg[1]);
    ctx.save();
    ctx.shadowColor = P.dayBg[0];
    ctx.shadowBlur = 14;
    roundRect(ctx, IN_X, mid - 18, tw + 44, 36, 18);
    ctx.fillStyle = g;
    ctx.fill();
    ctx.restore();
    ctx.fillStyle = P.dayText;
    ctx.fillText(text, IN_X + 22, mid + 1);
  } else {
    ctx.fillStyle = P.dayText;
    ctx.fillText(text, IN_X + 4, mid + 1);
    const lg = ctx.createLinearGradient(IN_X + tw + 20, 0, IN_X + IN_W, 0);
    lg.addColorStop(0, P.dayLine);
    lg.addColorStop(1, "rgba(232,196,106,0)");
    ctx.fillStyle = lg;
    ctx.fillRect(IN_X + tw + 20, mid, IN_W - tw - 20, 2);
  }
}

function drawRow(
  ctx: CanvasRenderingContext2D,
  P: Palette,
  fonts: Fonts,
  icons: Map<string, HTMLImageElement>,
  r: RowLayout,
  y: number,
) {
  const { item } = r;
  const h = r.height;
  const mid = y + h / 2;

  if (P.rowBg) {
    roundRect(ctx, IN_X, y, IN_W, h, 12);
    ctx.fillStyle = P.rowBg;
    ctx.fill();
  }
  if (P.rowLine) {
    ctx.strokeStyle = P.rowLine;
    ctx.lineWidth = 1;
    ctx.setLineDash([5, 4]);
    ctx.beginPath();
    ctx.moveTo(IN_X, y + h + ROW_GAP / 2);
    ctx.lineTo(IN_X + IN_W, y + h + ROW_GAP / 2);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  ctx.save();
  if (item.cleared) ctx.globalAlpha = 0.42;

  // # — night: ข้าวหลามตัด · day: วงกลม
  const nx = IN_X + COL.no.x + COL.no.w / 2;
  ctx.strokeStyle = P.noBorder;
  ctx.lineWidth = 1.8;
  if (P.rowBg) {
    ctx.save();
    ctx.translate(nx, mid);
    ctx.rotate(Math.PI / 4);
    roundRect(ctx, -12, -12, 24, 24, 5);
    ctx.stroke();
    ctx.restore();
  } else {
    ctx.beginPath();
    ctx.arc(nx, mid, 16, 0, Math.PI * 2);
    ctx.fillStyle = "#f3f6ff";
    ctx.fill();
    ctx.stroke();
  }
  ctx.textAlign = "center";
  ctx.font = `600 16px ${fonts.head}`;
  ctx.fillStyle = P.noText;
  ctx.fillText(String(r.index), nx, mid + 1);

  // เวลา
  ctx.textAlign = "left";
  ctx.font = `600 25px ${fonts.head}`;
  ctx.fillStyle = P.time;
  if (P.timeGlow) {
    ctx.save();
    ctx.shadowColor = P.timeGlow;
    ctx.shadowBlur = 10;
    ctx.fillText(item.time?.start ?? "—", IN_X + COL.time.x + CELL_PAD, mid + 1);
    ctx.restore();
  } else {
    ctx.fillText(item.time?.start ?? "—", IN_X + COL.time.x + CELL_PAD, mid + 1);
  }

  // บอส — ไอคอน (สูงสุด 3) + ชื่อ + เลขปาร์ตี้
  let bx = IN_X + COL.boss.x + CELL_PAD;
  const shown = item.bosses.slice(0, 3);
  for (const b of shown) {
    const img = icons.get(b);
    ctx.save();
    ctx.beginPath();
    ctx.arc(bx + ICON / 2, mid, ICON / 2, 0, Math.PI * 2);
    ctx.fillStyle = P.iconBg;
    ctx.fill();
    if (img) {
      ctx.clip();
      ctx.drawImage(img, bx, mid - ICON / 2, ICON, ICON);
    }
    ctx.restore();
    ctx.beginPath();
    ctx.arc(bx + ICON / 2, mid, ICON / 2, 0, Math.PI * 2);
    ctx.strokeStyle = P.iconRing;
    ctx.lineWidth = 2;
    ctx.stroke();
    bx += ICON + 4;
  }
  if (shown.length) bx += 6;
  const textMax = IN_X + COL.boss.x + COL.boss.w - CELL_PAD - bx;
  ctx.font = `500 19px ${fonts.head}`;
  ctx.fillStyle = P.text;
  const name = item.bosses.length ? item.bosses.join(" + ") : item.title;
  ctx.fillText(ellipsize(ctx, name, textMax), bx, mid - 10);
  ctx.font = `400 15px ${fonts.head}`;
  ctx.fillStyle = P.soft;
  ctx.fillText(`ปาร์ตี้ ${item.partyLabel}`, bx, mid + 14);

  // หัวตี้
  ctx.font = `400 19px ${fonts.body}`;
  const lx = IN_X + COL.lead.x + CELL_PAD;
  const lmax = COL.lead.w - CELL_PAD * 2;
  if (r.lead) {
    const crown = "👑 ";
    ctx.fillStyle = P.text;
    ctx.fillText(crown, lx, mid + 1);
    const cw = ctx.measureText(crown).width;
    drawToken(ctx, P, r.lead, lx + cw, mid + 1, lmax - cw);
  } else {
    ctx.fillStyle = P.empty;
    ctx.fillText("—", lx, mid + 1);
  }

  // สมาชิก (ตัดบรรทัดแล้ว)
  const mx = IN_X + COL.mem.x + CELL_PAD;
  const top = mid - ((r.memLines.length - 1) * LINE_H) / 2;
  r.memLines.forEach((line, li) => {
    let x = mx;
    const ly = top + li * LINE_H + 1;
    if (!line.length) {
      ctx.fillStyle = P.empty;
      ctx.fillText("—", x, ly);
      return;
    }
    line.forEach((t, ti) => {
      if (ti > 0) {
        ctx.fillStyle = P.sep;
        ctx.fillText(SEP, x, ly);
        x += ctx.measureText(SEP).width;
      }
      x += drawToken(ctx, P, t, x, ly, COL.mem.w - CELL_PAD * 2);
    });
  });

  // สถานะ
  ctx.font = `500 15px ${fonts.head}`;
  const st = item.cleared ? "✦ เคลียร์" : "รอลง";
  const sw = ctx.measureText(st).width + 26;
  const sx = IN_X + COL.st.x + CELL_PAD;
  roundRect(ctx, sx, mid - 15, sw, 30, 15);
  ctx.fillStyle = item.cleared ? P.okBg : P.waitBg;
  ctx.fill();
  ctx.lineWidth = 1.2;
  ctx.strokeStyle = item.cleared ? P.okBorder : P.waitBorder;
  ctx.stroke();
  ctx.fillStyle = item.cleared ? P.okText : P.waitText;
  ctx.fillText(st, sx + 13, mid + 1);

  ctx.restore();
}

/** วาดชื่อหนึ่งคน (ไม่มา = ขีดฆ่า + สีส้ม) คืนความกว้างที่ใช้ */
function drawToken(
  ctx: CanvasRenderingContext2D,
  P: Palette,
  t: Token,
  x: number,
  y: number,
  max: number,
): number {
  const text = ellipsize(ctx, shownText(t), max);
  const w = ctx.measureText(text).width;
  if (t.hit) {
    // ชื่อที่ค้นหา: พื้นทอง ตัวเข้ม เด่นทั้งสองธีม
    roundRect(ctx, x - 5, y - 14, w + 10, 28, 8);
    ctx.fillStyle = HIT_BG;
    ctx.fill();
  }
  ctx.fillStyle = t.hit
    ? HIT_TEXT
    : t.empty
      ? P.empty
      : t.absent
        ? P.absent
        : P.text;
  ctx.fillText(text, x, y);
  if (t.absent) {
    const nameW = Math.min(w, ctx.measureText(t.text).width);
    ctx.strokeStyle = P.absent;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(x, y + 1);
    ctx.lineTo(x + nameW, y + 1);
    ctx.stroke();
  }
  return w;
}

/** canvas → Blob PNG */
export function canvasToPng(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) =>
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error("สร้างไฟล์รูปไม่สำเร็จ"))),
      "image/png",
    ),
  );
}
