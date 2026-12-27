import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { z } from "zod";
import {
  normalizeName,
  toDamageB,
  WAR_STAGES,
  type WarImageType,
  type WarReadResult,
} from "./guildWar";

// ── อ่านภาพหน้าจอกิลด์วอด้วย Claude (server-only) ────────────────
// ผลที่ได้เป็นแค่ "ร่าง" ให้คนตรวจในฟอร์มก่อนบันทึกเสมอ

const MODEL = "claude-opus-5-6";
// ต้องสั้นกว่า maxDuration (60 วิ) ของ route — ไม่ retry เองเพราะจะเกินเวลา
const TIMEOUT_MS = 55_000;

export function warReaderReady(): boolean {
  return Boolean(process.env.ANTHROPIC_API_KEY);
}

const score = z.number().int().nullable();

const ReadSchema = z.object({
  screen: z
    .enum(["result", "battle", "lobby", "other"])
    .describe(
      "result = หน้าสรุปผลหลังจบ (ชนะ/พ่ายแพ้), battle = ระหว่างสู้, lobby = หน้าเมนูศึกชิงชัยกิลด์",
    ),
  opponent: z.string().nullable().describe("ชื่อกิลด์คู่แข่ง"),
  ourScore: score.describe("แต้มรวมฝั่งเรา"),
  enemyScore: score.describe("แต้มรวมฝั่งคู่แข่ง"),
  stages: z
    .array(z.object({ our: score, enemy: score }))
    .describe("แต้มด่านที่ 1, 2, 3 ตามลำดับ (เฉพาะหน้า result)"),
  seasonPoints: score.describe("ตัวเลขข้างคำว่า แต้มซีซั่น (หน้า result)"),
  season: score.describe("ฤดูกาลที่ (หน้า lobby)"),
  rows: z
    .array(
      z.object({
        name: z.string().describe("ชื่อตัวละครตามที่เห็นในรูป"),
        rosterNo: z
          .number()
          .int()
          .nullable()
          .describe("เลขในรายชื่อสมาชิกที่ตรงกัน · ไม่มั่นใจ = null"),
        damage: z.number().nullable().describe("ตัวเลขดาเมจไม่รวมหน่วย"),
        unit: z.enum(["K", "M", "B", "T"]).nullable(),
      }),
    )
    .describe("ผู้เล่นฝั่งเราในตารางจัดอันดับดาเมจ"),
});

const SYSTEM = `คุณอ่านภาพหน้าจอ "ศึกชิงชัยกิลด์" (Sharenian Treasure) ของเกม MapleStory M แล้วดึงข้อมูลออกมาตาม schema

- rows มาจากตารางอันดับดาเมจเท่านั้น: แถบ "Lv. ... ชื่อ ... ดาเมจ (%)" ทางซ้ายระหว่างสู้ หรือช่อง "อันดับ DMG กิลด์" ในหน้าสรุปผล (หน้านี้ไม่มีตัวเลขดาเมจ ให้ damage เป็น null)
- ไม่นับชื่อจากที่อื่นในภาพ: รายชื่อ Discord ที่ซ้อนจาง ๆ (รูปแบบ "ชื่อ // ชื่อเล่น // อาชีพ"), แชต, ป้ายชื่อเหนือหัวตัวละคร, ข้อความ "ออกไปแล้ว"
- แถวที่ถูกตัดขอบจนอ่านชื่อหรือตัวเลขไม่ครบ ให้ข้าม
- อ่านตัวเลขตามที่เห็นทุกหลัก รวมทศนิยม ห้ามปัดหรือประมาณ
- rosterNo: จับคู่กับรายชื่อสมาชิกที่ให้มา ชื่อในเกมมักใช้อักษรพิเศษหรือหลายภาษาผสมกัน จับคู่เมื่อหน้าตาชื่อตรงกันชัดเจนเท่านั้น
- ข้อมูลที่ไม่มีในภาพหรืออ่านไม่ออก ให้เป็น null หรือ array ว่าง ห้ามเดา`;

export class WarReadError extends Error {}

export async function readWarImage(input: {
  data: string; // base64
  mediaType: WarImageType;
  guildName: string;
  members: { id: string; ign: string }[];
}): Promise<WarReadResult> {
  const { data, mediaType, guildName, members } = input;
  const roster = members.map((m, i) => `${i + 1}. ${m.ign}`).join("\n");

  const client = new Anthropic({ timeout: TIMEOUT_MS, maxRetries: 0 });
  let parsed: z.infer<typeof ReadSchema> | null;
  try {
    const res = await client.beta.messages.parse({
      model: MODEL,
      max_tokens: 16000,
      system: SYSTEM,
      output_config: {
        effort: "medium",
        format: betaZodOutputFormat(ReadSchema),
      },
      // ถ้าตัวกรองความปลอดภัยปฏิเสธภาพ ให้รุ่นสำรองอ่านต่อในคำขอเดียวกัน
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      messages: [
        {
          role: "user",
          content: [
            {
              type: "image",
              source: { type: "base64", media_type: mediaType, data },
            },
            {
              type: "text",
              text: `กิลด์ของเราชื่อ "${guildName}" (ถ้าไม่มีชื่อไหนในภาพตรง ให้ถือว่าฝั่งซ้ายคือเรา)\n\nรายชื่อสมาชิก:\n${roster}`,
            },
          ],
        },
      ],
    });
    if (res.stop_reason !== "end_turn") {
      throw new WarReadError(`อ่านรูปไม่สำเร็จ (${res.stop_reason})`);
    }
    parsed = res.parsed_output;
  } catch (e) {
    if (e instanceof WarReadError) throw e;
    console.error("readWarImage", e);
    if (e instanceof Anthropic.AuthenticationError) {
      throw new WarReadError("ANTHROPIC_API_KEY ไม่ถูกต้อง");
    }
    if (e instanceof Anthropic.RateLimitError) {
      throw new WarReadError("ระบบอ่านรูปถูกใช้งานถี่เกินไป รอสักครู่แล้วลองใหม่");
    }
    if (e instanceof Anthropic.APIConnectionTimeoutError) {
      throw new WarReadError("อ่านรูปนานเกินไป ลองใหม่อีกครั้ง");
    }
    if (e instanceof Anthropic.BadRequestError) {
      throw new WarReadError("ระบบอ่านรูปไม่รับคำขอนี้ (ตรวจเครดิต/รูปแบบรูป)");
    }
    throw new WarReadError("อ่านรูปไม่สำเร็จ ลองใหม่หรือกรอกเอง");
  }
  if (!parsed) throw new WarReadError("อ่านรูปไม่สำเร็จ ลองใหม่หรือกรอกเอง");

  const byName = new Map(members.map((m) => [normalizeName(m.ign), m.id]));
  // แต้มระหว่างสู้ยังไม่ใช่ผลจริง → ใช้แต้มจากหน้าสรุปผลเท่านั้น
  const final = parsed.screen === "result";
  return {
    opponent: parsed.opponent?.trim() || null,
    ourScore: final ? parsed.ourScore : null,
    enemyScore: final ? parsed.enemyScore : null,
    stages: final ? parsed.stages.slice(0, WAR_STAGES) : [],
    seasonPoints: final ? parsed.seasonPoints : null,
    season: parsed.season,
    rows: parsed.rows
      .filter((r) => r.name.trim())
      .map((r) => ({
        name: r.name.trim(),
        // ชื่อตรงเป๊ะมาก่อน แล้วค่อยใช้เลขที่ AI จับคู่ให้
        memberId:
          byName.get(normalizeName(r.name)) ??
          (r.rosterNo ? (members[r.rosterNo - 1]?.id ?? null) : null),
        damage:
          r.damage !== null && r.unit ? toDamageB(r.damage, r.unit) : null,
      })),
  };
}
