@AGENTS.md

# guild-manager — เว็บจัดการกิลด์ Maplestory M

> ⚠️ Stack เป็น **Next.js 16.2.9** (App Router) + React 19.2 + Prisma 6 + Tailwind 4
> ก่อนแก้โค้ดเกี่ยวกับ routing/params/cache ให้เปิด docs ใน `node_modules/next/dist/docs/`
> ตามที่ AGENTS.md เตือนไว้ — `params` เป็น `Promise` แล้ว, route handlers ใช้ Web API ปกติ

## วิสัยทัศน์

แก้ pain ของหัวกิลด์ที่ทุกวันนี้บริหารด้วย Discord + Google Sheet + ความจำ
หัวใจคือ **ผู้จัดการจัดคนเข้าปาร์ตี้/ตารางบอสได้ด้วยคลิกเดียว** และ
**ผู้ชมเปิดดูตารางรายชื่อได้ทันทีด้วยรหัสผ่านห้อง** (ไม่ต้องระบุตัวตน)

## 3 Role

| Role | ทำอะไรได้ | ยืนยันตัวด้วย |
|------|-----------|---------------|
| **ผู้จัดการ (หัวกิลด์)** | สร้าง/แก้ห้อง, เพิ่ม/แก้/เตะสมาชิก, สร้าง/แก้/ลบตารางบอส, จัดคนเข้าช่อง, ตั้ง/ปิด/ลบโพล, ดูประวัติการเตะ | **username + password** (ตั้งตอนสร้างห้อง) → login ได้ `leaderKey` เก็บใน localStorage |
| **ผู้ชม (ลูกกิลด์)** | ดูรายชื่อ/ตาราง/โพล + **ทำได้บางอย่าง**: ยืนยัน/ยกเลิกเคลียร์ปาร์ตี้, มาร์ค "ไม่มา", ดู/แนบ/ลบรูปสถิติ, โหวตโพล (แก้สมาชิก/จัดคน/สร้างตาราง/ตั้งโพลไม่ได้) | **รหัสผ่านห้อง** (`accessCode`) — เก็บใน localStorage จึงคงเซสชั่นข้าม reload · ถ้าหัวกิลด์เปลี่ยนรหัสห้อง action แรกที่โดน 403 จะล็อกห้องกลับให้กรอกรหัสใหม่ (`lockGuild`) |
| **admin** | เข้า + จัดการได้ทุกห้อง + **ลบกิลด์** + **จัดลำดับรายชื่อกิลด์หน้าแรก** | login ที่ **`/masterkey`** ด้วย username `ADMIN_USERNAME` + password `ADMIN_MASTER_CODE` (env) — ไม่มีปุ่ม admin ใน UI |

> "กิจกรรม" ในโค้ด/โมเดล (`Activity`) = "ตารางบอส" ใน UI (เปลี่ยนเฉพาะข้อความที่ผู้ใช้เห็น)

> ตอนเข้าห้อง (`AccessGate`) เลือกโหมด **👁 ผู้ชม** (กรอกรหัสผ่านห้อง) หรือ **👑 หัวกิลด์** (กรอก username/password)
> ผู้สร้างตั้งทั้ง username/password (บัญชีผู้จัดการ) **และ** รหัสผ่านห้องสำหรับผู้ชม เองตอนสร้าง

## สถาปัตยกรรม

```
app/
  page.tsx                     หน้าแรก (server, force-dynamic) — list ห้องจาก Prisma ตรง (เรียง sortOrder)
  masterkey/page.tsx           login admin (ไม่มีลิงก์จากที่ไหน — ต้องรู้ URL)
  layout.tsx                   ฟอนต์ Mitr/Itim + inline theme script + <LoadingOverlay/>
  guild/[id]/
    layout.tsx                 (server) โหลด header สาธารณะ → ครอบด้วย <GuildShell> (อยู่ข้าม navigation ภายใน)
    page.tsx                   หน้าเมนูห้อง — 5 การ์ด (ลำดับคิวปาร์ตี้บอส/ตารางบอส/กิลด์วอร์/โพล/สมาชิก) + แท่น Top 3 กิลด์วอร์ + โพลที่เปิดอยู่
    polls/page.tsx             โพลเต็มรูปแบบ (PollBoard + PollTable ย้อนหลัง)
    activities/page.tsx        ตารางบอส (ActivityBoard)
    queue/page.tsx             "ลำดับคิวปาร์ตี้บอส" (PartyQueue) — คิวรวมทุกบอส
    wars/page.tsx              กิลด์วอร์ (GuildWarBoard)
    members/page.tsx           สมาชิก (RosterPanel)
    loading.tsx                Suspense fallback ตอนเข้าห้อง
  api/                         route handlers (ดูตาราง endpoint ด้านล่าง)
components/                     ทุกตัว interactive เป็น client component
  GuildShell.tsx              ★ orchestrator: ด่านรหัส → โหลด GuildDetail → sticky header → Context
                                 `useGuild()` แจก { guild, canManage, canContribute, refresh } ให้หน้าย่อย
  AccessGate.tsx              ด่านเข้าห้อง 2 โหมด (ผู้ชม: รหัสห้อง / หัวกิลด์: username+password)
  ActivityBoard.tsx           ★ หัวใจ (~1.7k บรรทัด) — ในไฟล์เดียวมี ActivityCard, CreateActivityForm,
                                 PartyTime, PartyNote, WeekSummary
  RosterPanel.tsx             รายชื่อสมาชิก + เพิ่มหลายชื่อ + โหมดแก้ (ชื่อ/บอส/ลำดับ) + เตะ + ประวัติการเตะ
  PartyQueue.tsx              คิวลงบอสรวมทุกตาราง เรียงตามวัน/เวลา + เคลียร์/ไม่มา/รูปสถิติ
  PartyImages.tsx             รูปสถิติใต้ปาร์ตี้ (dialog ดู/แนบ/ลบ) — ใช้ร่วม ActivityBoard + PartyQueue
  WeekPicker.tsx              ตัวเลือกสัปดาห์ 3 ปุ่ม + hook useWeekKeys() — ใช้ทั้งตารางบอสและคิว
  PollBoard.tsx               โพลแบบการ์ด (คอลัมน์ตัวเลือก + ยังไม่โหวต + เลือกหลายชื่อ)
  PollTable.tsx               ตารางรวมทุกโพล (เปิด+ปิด) คลิกแถวดูรายละเอียดย้อนหลัง
  GuildWarBoard.tsx           สถิติกิลด์วอร์: สรุปแพ้ชนะ + ทุกวอร์ (คลิกดูรายละเอียด) + สรุปรายสมาชิก + กรองฤดูกาล
  GuildWarForm.tsx            ฟอร์มลง/แก้ 1 วอร์: วางรูปไว้ข้างฟอร์ม → แตะชื่อคนที่มา → ไล่พิมพ์ดาเมจ → บันทึก
  SeasonPodium.tsx            แท่น Top 3 ดาเมจรวมของฤดูกาลล่าสุด (หน้าเมนูห้อง)
  Podium.tsx                  แท่น Top 3 กลาง (หญ้า = หน้าเมนู · หิมะ = ตารางแดนเหนือ ฉากหลัง `public/snow-bg.svg`)
  ChampionDecor.tsx           มงกุฎ/ออร่า/เหรียญ/ใบเมเปิ้ล ของแท่น Top 3
  RegionTable.tsx             ตารางแดนเหนือ (1-10) & ใต้ (11-20) ของ 1 วอร์ + รูปตัวละคร Top 3
  FaceCropper.tsx             ตัดรูปตัวละคร Top 3 จากแคปหน้าสรุปผล (อยู่ใน GuildWarForm)
  SeasonCalendar.tsx          ปฏิทินวอร์ของซีซั่น (ส.-อา. 4 สัปดาห์) + ป้าย "หนีสงครามไป Chilling"
  WarAirport.tsx              แถบแจ้งเตือน + "วางโต๊ะกุนิ แอร์ไลน์" (ขาดครบ 2) + "อาคารรอรับผู้โดยสารขาออก" (ลาเกิน 2) + โลโก้
  LeaveList.tsx               เหตุผล + รูปหลักฐานของคนที่ลา (อยู่ใน GuildWarForm)
  WarImport.tsx               ช่องวางข้อมูลทั้งวอร์ + จับคู่ชื่อที่หาไม่เจอ (อยู่ใน GuildWarForm)
  WarCharts.tsx               กราฟกิลด์วอร์: รายวอร์ / เทียบฤดูกาล / รายด่าน (ใช้ ColumnChart)
  ColumnChart.tsx             กราฟแท่งกลาง (คู่กัน/ซ้อน) + tooltip + ตารางตัวเลข — ไม่พึ่ง lib กราฟ
  GuildGrid.tsx               การ์ดห้องหน้าแรก + ปุ่มสร้าง + admin จัดลำดับ (◀▶)
  CreateGuildModal.tsx        สร้างห้อง (ชื่อ/เซิฟ/ตรา/username/password/รหัสห้อง) + โชว์รหัสที่ได้
  EditGuildModal.tsx          แก้ไขกิลด์ (prefill จาก /settings) + ปุ่มลบ (เฉพาะ admin)
  EditActivityModal.tsx       แก้ตารางบอส (ชื่อ/บอส/จำนวนปาร์ตี้/ที่นั่ง/เก็บสถิติ)
  ScheduleExportModal.tsx    ปุ่ม 🖼️ Output ใน sticky header → รูป PNG "ตารางลงบอส" สัปดาห์นี้ แยกรายวัน (ดีฟอลต์วันนี้) + แท็บ 🔎 ค้นหาชื่อ = ทุกตี้ของคนนั้นทั้งสัปดาห์ ไฮไลต์พื้นทอง (ธีมกลางคืน/กลางวัน, ซูม/ดาวน์โหลดวันเดียว·ทุกวัน/แชร์) — ทุกคนในห้องใช้ได้
  GuildSubHeader.tsx          หัวหน้าย่อย (← เมนู + ไอคอน + ชื่อส่วน)
  TopBar.tsx                  โลโก้ + badge admin + สลับธีม + ออกจากระบบ (มี ConfirmModal)
  BossTags.tsx · Emblem.tsx · Mushroom.tsx · ConfirmModal.tsx · LoadingOverlay.tsx
lib/
  prisma.ts    Prisma singleton (กัน hot-reload)
  game.ts      ★ ข้อมูลเกม: BOSSES, BOSS_ICON, EMBLEMS, ROLES, sortBosses(), makeAccessCode(), makeLeaderKey()
               (ไม่มีลิสต์อาชีพแล้ว — UI เลิกใช้ job/level)
  party.ts     ★ ตรรกะปาร์ตี้ร่วม: DAY_LABELS/DAY_FULL, timeRank(), orderedPartyNos(), buildPartyQueue()
               — กฎ "เรียงตามวันแล้วเวลา" อยู่ที่นี่ที่เดียว (ActivityBoard + PartyQueue ใช้ร่วม)
  week.ts      สัปดาห์/รอบบอส (เริ่มพฤหัส 00:00 เวลาไทย) — getWeekStart/isCurrentWeek/currentWeekKey/formatWeekLabel
  datetime.ts  formatThaiDateTime() — fix locale+timeZone กัน hydration mismatch
  identity.ts  identity ฝั่ง client — persist isAdmin/leaderKeys/unlocked/codes ใน localStorage (`gm.identity.v2`)
               + useMounted() กัน hydrate ไม่ตรง
  auth.ts      ฝั่งเซิร์ฟเวอร์: hashPassword/verifyPassword (scrypt), isAdminCode,
               authorizeManage (leaderKey/admin) + authorizeContribute (+ ผู้ชมที่มีรหัสห้อง)
  api.ts       client fetch helper — แนบ header สิทธิ์อัตโนมัติ + นับ loading ให้ overlay
  loading.ts   ตัวนับ fetch ที่กำลังทำงาน (pub/sub) → LoadingOverlay ทั้งจอ
  serialize.ts shape ข้อมูลส่ง client (ตัด leaderKey/accessCode เสมอ, parse JSON field, เรียงบอสด้วย sortBosses)
  storage.ts   Supabase Storage REST (bucket `party-stats`) — ไม่ใช้ @supabase/supabase-js
  image.ts     resizeToDataUrl() ย่อ/crop รูปตรากิลด์เป็นจัตุรัส · shrinkForUpload() บีบอัดรูปสถิติทุกรูปก่อนส่ง (ด้านยาว ≤2400px, JPEG เป้า ~1MB; รูป ≤500KB ส่งเดิม) (client)
  scheduleImage.ts  วาดรูปตารางลงบอสด้วย Canvas 2D (ไม่พึ่ง lib จับภาพ DOM) จาก buildPartyQueue() · scale สูงสุด 3x แต่จำกัด ≤16M pixel (iOS) · ฟอนต์อ่านจาก CSS var --font-mitr/--font-itim
  guildWar.ts  ค่าคงที่/type/ตรรกะกิลด์วอร์ที่ใช้ร่วม client+server (หน่วยดาเมจ, เทียบชื่อ, สรุปรายคน)
  warServer.ts validate + serialize + authorizeWarEdit (server) · warKeys.ts กุญแจแก้ไขใน localStorage (`gm.warKeys`)
  theme.ts     useTheme() สลับ light/dark (มี guard กัน double-fire)
prisma/
  schema.prisma  Guild / Member / Activity / Signup / PartyImage / Poll / PollOption / PollVote / KickLog
                 GuildWar / GuildWarEntry / GuildWarImage
  seed.mjs       ข้อมูลตัวอย่าง 3 ห้อง
```

### Data model (prisma/schema.prisma)
- **Guild** → `accessCode` (รหัสผ่านห้องสำหรับผู้ชม), `leaderUsername`(@unique, nullable) + `leaderPassword`(hash `salt:hash`, nullable), `leaderKey`(token ภายในได้หลัง login), `emblem` (emoji **หรือ** data URL รูป 56×56 — render ผ่าน `components/Emblem.tsx`), `sortOrder` (ลำดับหน้าแรก — admin จัดได้), `tag` เลิกใช้แล้ว (คงคอลัมน์ nullable ไว้เฉย ๆ)
- **Member** → `ign`, `bosses` (บอสที่ลง — comma-separated, แสดงเป็นไอคอนด้วย `BossTags`), `sortOrder`, `role` (member) · `job`/`level` เป็น legacy: ยังอยู่ใน schema + seed แต่ UI/API ไม่เขียนแล้ว (`job` ถูกใช้แค่ snapshot ตอนเตะ)
- **Activity** (ตารางบอส) → `partyCount` × `partySize` = จำนวนช่อง, `boss` (หลายบอส comma-separated), `weekStart` (พฤหัส 00:00 เวลาไทย = รอบบอสที่สังกัด), `partyNotes` (JSON `{partyNo: note}`), `partyTimes` (JSON `{partyNo: {day,start}}` — day 0-6 จากพฤหัส, start "HH:mm"), `clearedParties` (JSON array เลขปาร์ตี้ที่เคลียร์), `absentSlots` (JSON array `"partyNo:slotNo"` ของคนที่ "ไม่มา"), `collectStats` (false = ซ่อนส่วนรูปสถิติ), `sortOrder`, `updatedAt` (โชว์ "แก้ไขล่าสุด")
- **Signup** → member ↔ ช่อง (`partyNo`,`slotNo`) — unique ที่ช่อง (1 ช่อง = 1 คน)
  - ⚠️ ข้อจำกัดจริงมาจาก API: `PUT /signups` (path ที่ UI ใช้) บังคับ **1 คน/1 ตาราง** (`usedMembers`) และ picker ตัดคนที่อยู่ใน draft ออกอยู่แล้ว
- **PartyImage** → รูปสถิติใต้ปาร์ตี้ (`activityId`,`partyNo`,`boss`,`path`,`url`) — ไฟล์จริงอยู่ Supabase Storage, ≤4 รูป/บอส/ปาร์ตี้ (`MAX_PER_BOSS` ฝั่ง API = `MAX_IMG_PER_BOSS` ฝั่ง UI, ไฟล์ ≤4MB — `MAX_BYTES` ฝั่ง API = `UPLOAD_MAX_BYTES` ใน `lib/image.ts` เพราะ Vercel ตัด body เกิน 4.5MB เป็น 413 · client บีบอัดทุกรูปเป็น JPEG ~1MB ก่อนส่งอัตโนมัติ). **DELETE ลบแค่ระเบียน DB — ไฟล์จริงคงไว้**
- **Poll / PollOption / PollVote** → โพลนัดหมาย: หัวกิลด์ตั้งคำถาม + ตัวเลือกเอง (2–10 ตัว), unique `(pollId, memberId)` = หนึ่งสมาชิกอยู่ได้ตัวเลือกเดียว (ย้ายด้วย upsert), `closed`/`closedAt` = ปิดรับโหวตแต่ยังดูได้
- **KickLog** → ประวัติการเตะ: snapshot `ign`/`job` + `reason` (บังคับ) — เห็นเฉพาะหัวกิลด์/admin, ไม่อยู่ใน `GuildDetail`
- **GuildWar** (1 วอร์) → unique `(guildId, warDate, opponentKey)` = วอร์เดียวกันลงซ้ำไม่ได้ · `editKey` = กุญแจแก้ไขของคนที่ลง (**ห้าม serialize**) · **GuildWarEntry** → `status` (`joined`/`full`/`leave:เหตุผล`/`absent`) + `damage` (หน่วย B) + snapshot `ign`; เตะสมาชิก = `memberId` เป็น null แต่สถิติเก่ายังอยู่ · **GuildWarImage** ≤6 รูป/วอร์
- **DB = Supabase Postgres** — `provider = "postgresql"` + `directUrl` (DIRECT_URL session pooler สำหรับ migration, DATABASE_URL transaction pooler `?pgbouncer=true` สำหรับ runtime)
  - region **ap-southeast-2**, env อยู่ใน `.env` (gitignored) · deploy Vercel region `syd1` (vercel.json)
  - `prisma/dev.db` (SQLite เดิม) ยังอยู่บนดิสก์แต่ไม่ใช้แล้ว · เดิมใช้ String แทน enum เพราะ SQLite — คงไว้เหมือนเดิม
  - ไม่มีโฟลเดอร์ migrations — ใช้ `prisma db push` อย่างเดียว

### API endpoints (app/api)
| Method | Path | สิทธิ์ |
|--------|------|--------|
| GET/POST | `/api/guilds` | GET สาธารณะ / POST สร้างห้อง (name + username + password + viewerPassword) |
| POST | `/api/guilds/login` | login ผู้จัดการ (username+password) → `{guildId, leaderKey}` |
| PUT | `/api/guilds/order` | **admin เท่านั้น** — จัดลำดับกิลด์หน้าแรก (`{ids}`) |
| GET | `/api/guilds/[id]` | สาธารณะ (ดูหมายเหตุ security) — คืน members + activities + polls |
| DELETE | `/api/guilds/[id]` | **admin เท่านั้น** — ลบกิลด์ (cascade) |
| GET/PATCH | `/api/guilds/[id]/settings` | manage — อ่าน/แก้ ชื่อ/เซิฟ/ตรา/username/password/รหัสห้อง (password ว่าง = ไม่เปลี่ยน) |
| POST | `/api/guilds/[id]/verify` | ตรวจรหัสผ่านห้อง (ผู้ชม) — **ปฏิเสธรหัส admin** (ต้องเข้าทาง `/masterkey`) · leaderKey ผ่าน (`AccessGate` เก็บเป็นสิทธิ์หัวกิลด์ ไม่ใช่รหัสห้อง) |
| POST/PATCH | `/api/guilds/[id]/members` | manage — POST เพิ่มได้ทีละหลายชื่อ (`igns`) · PATCH แก้ชื่อ/บอส + จัดลำดับ (`updates`,`order`) |
| DELETE | `/api/guilds/[id]/members/[memberId]` | manage — **ต้องส่ง `reason`** → เขียน KickLog แล้วลบ (atomic) |
| GET | `/api/guilds/[id]/kicks` · DELETE `/[kickId]` | manage — ประวัติการเตะ (ผู้ชมห้ามเห็น) |
| POST | `/api/guilds/[id]/activities` | manage (สร้างตารางบอส — `weekStart` จาก body, default สัปดาห์ปัจจุบัน) |
| PUT | `/api/guilds/[id]/activities/order` | manage (จัดลำดับตารางในสัปดาห์) |
| POST | `/api/guilds/[id]/copy-week` | manage (`{fromWeek,toWeek}` — **แทนที่** ปลายทางทั้งสัปดาห์) |
| POST | `/api/guilds/[id]/polls` | manage (ตั้งโพล — ต้องมีตัวเลือก ≥2) |
| PATCH/DELETE | `/api/polls/[id]` | manage (แก้คำถาม / ปิด-เปิดรับโหวต / ลบ) |
| POST | `/api/polls/[id]/vote` | **contribute** — `{memberId|memberIds, optionId}` · `optionId:"none"` = ถอนชื่อ |
| PATCH/DELETE | `/api/activities/[id]` | manage — แก้/ลบตารางบอส (PATCH ลด party/slot ลบ signup ที่ตกขอบ) |
| PUT | `/api/activities/[id]/signups` | **contribute** — บันทึก draft ทั้งการ์ด; **ผู้ชมแก้ได้แค่ `clearedParties` + `absentSlots`** · ส่ง `baseUpdatedAt` → ถ้ามีคนบันทึกก่อนได้ **409** (`PARTY_CONFLICT_MESSAGE`) ไม่เขียนทับ |
| POST | `/api/activities/[id]/images` · DELETE `/[imageId]` | **contribute** (หัวกิลด์/admin/ผู้ชมที่มีรหัสห้อง) |
| GET/POST | `/api/guilds/[id]/wars` | **contribute** — GET ทุกวอร์ / POST ลงวอร์ใหม่ (คืน `editKey`; วอร์ซ้ำ = 409) |
| PATCH/DELETE | `/api/wars/[id]` | manage **หรือคนที่ลงวอร์นั้น** (`x-war-key`) — PATCH ต้องส่ง `baseUpdatedAt` (ชนกัน = 409) |
| POST | `/api/wars/[id]/images` · DELETE `/[imageId]` | เหมือน PATCH |
| POST | `/api/admin/verify` | ตรวจ username + รหัสมาสเตอร์ |

สิทธิ์ส่งผ่าน header (lib/api.ts แนบให้เอง): `x-leader-key`/`x-admin-code` = manage · `x-access-code` (รหัสห้อง) = ผู้ชม contribute
- `authorizeManage` = หัวกิลด์/admin · `authorizeContribute` = + ผู้ชมที่ส่งรหัสห้องถูก (คืน `role: "viewer"`)
หมายเหตุ: static `/api/guilds/login` + `/api/guilds/order` มาก่อน dynamic `/api/guilds/[id]` (ไม่ชนเพราะ method/precedence)

## ⚠️ EXPLICIT ASSUMPTIONS (iteration 1) — อย่าเข้าใจผิดว่าเป็น production

1. **Auth เบา**: หลัง login เก็บ `leaderKey` ฝั่ง client (localStorage) ไม่มี session/JWT จริง
2. **GET /api/guilds/[id] เปิดสาธารณะ**: ด่านรหัสกั้นที่ "การแสดงผล" ไม่ใช่ที่ API
   (คนรู้ guildId + ยิง API ตรงยังเห็น roster/โพลได้) — write endpoint ป้องกันด้วย key จริง
3. **ไม่มีระบบชื่อเล่น/ระบุตัวตนของผู้ชม** — credential ของผู้ชม = รหัสห้องระดับห้อง (ไม่ผูกตัวบุคคล) เก็บใน localStorage. ใครรู้รหัสห้องก็ทำ action ของผู้ชมได้ (เคลียร์/ไม่มา/รูปสถิติ/โหวต) — รับได้ตาม threat model เบาของรุ่นนี้
4. **โหวตแทนกันได้**: โพลเลือก "ชื่อสมาชิก" ลงตัวเลือก ไม่ได้ผูกกับผู้โหวตจริง (ตั้งใจ — ให้หัวกิลด์/เพื่อนกรอกแทนได้)
5. **copy-week คัดลอกโครงตาราง ไม่คัดลอกสถานะ** — ได้ title/บอส/จำนวนช่อง/หมายเหตุ/เวลานัด/คนในช่อง แต่ `clearedParties`/`absentSlots`/รูปสถิติ เริ่มใหม่เสมอ (สัปดาห์ใหม่ยังไม่ได้ลงบอส) — `app/api/guilds/[id]/copy-week/route.ts`

### Roadmap iteration 2 (ถ้าจะทำต่อ)
- เปลี่ยนเป็น session cookie/JWT จริง (ตอนนี้ leaderKey เป็น bearer ใน localStorage)
- ปิด GET detail ให้ต้องมีสิทธิ์ + ย้าย authorize ไป middleware
- reset รหัสผ่านห้อง / กู้บัญชีหัวกิลด์
- ประวัติ attendance (มีข้อมูล `absentSlots` แล้ว), export, แจ้งเตือน

## คำสั่ง

```bash
yarn dev            # dev server (ตั้ง PORT=3030 ตอนเทสต์เพื่อไม่ชน 3000)
yarn build          # production build
yarn lint           # eslint (flat config)
npx tsc --noEmit    # typecheck
yarn seed           # ใส่ข้อมูลตัวอย่าง (3 ห้อง: MUSH01 / DRGN99 / PIRT77)
yarn db:push        # sync schema → Supabase Postgres (แล้ว restart dev เพื่อโหลด Prisma client ใหม่)
yarn db:reset       # ล้าง + push + seed ใหม่
```
> ⚠️ **PR ที่แก้ schema: ต้อง `yarn db:push` ขึ้น DB จริงก่อน merge** — merge main = Vercel deploy production ทันที ถ้าโค้ดอ้างตาราง/field ที่ DB ยังไม่มีจะ 500 ทั้งเว็บ
> เช็คก่อน push ว่าเพิ่มอย่างเดียว ไม่มี DROP: `npx prisma migrate diff --from-url "$DIRECT_URL" --to-schema-datamodel prisma/schema.prisma --script` (โหลด `.env` ก่อน) · schema เพิ่มตาราง/field ใหม่ push ก่อนโค้ดได้เลย โค้ดเดิมไม่กระทบ
>
> ⚠️ เพิ่ม/แก้ field ใน schema → `yarn db:push` แล้ว **restart dev server** (ตัวที่รันอยู่ถือ Prisma client เก่า field ใหม่จะ undefined). ถ้า migration กระทบข้อมูลเดิม (เช่นเปลี่ยน weekStart) ต้องอัปเดตข้อมูลใน DB ให้ตรงด้วย

รหัสตัวอย่างหลัง seed: ห้อง Mushroom Knights = รหัสห้อง `MUSH01`, หัวกิลด์ `mushroom` / `mush1234` · admin ดูใน `.env`

## หลักการเขียนโค้ดในโปรเจคนี้
- **NO MAGIC**: ค่าคงที่เกม (บอส/ไอคอนบอส/ตรา) อยู่ที่ `lib/game.ts` ที่เดียว · ค่าคงที่ที่ต้อง sync สองฝั่ง (จำนวนรูปต่อบอส) มีคอมเมนต์กำกับไว้
- **ดีไซน์ Maplestory M**: โทนสว่าง พื้นฟ้า พาเนลกระดาษครีมขอบไม้มุมโค้ง เน้นอ่านง่าย
  - palette + component classes อยู่ที่ `app/globals.css` (`.panel` `.panel-inset` `.btn-pixel` `.slot` `.badge` `.input-pixel` `.menu-card` `.poll-table` `.votebar-*` `.loading-*`)
  - ข้อความที่ลอยบน wallpaper (ไม่ได้อยู่บนพาเนล) ใช้ `.text-onbg` = ขาว+ขอบดำ อ่านง่ายทุกพื้น
    — ชื่อ class ยังลงท้าย `-pixel` ด้วยเหตุผลทางประวัติศาสตร์ แต่สไตล์เป็น Maple แล้ว (มน/นูน ไม่ใช่ pixel)
  - ฟอนต์: **Mitr** (หัวเรื่อง/ปุ่ม/badge) + **Itim** (เนื้อหา) — ทั้งคู่รองรับไทย · `html { font-size: 18px }` (มือถือ 15.5px)
  - สี: ส้ม Maple = primary, ฟ้า/เขียว/แดง = ปุ่มรอง, ตัวหนังสือสีน้ำตาลเข้ม (`--ink`) บนครีม
  - heading ปล่อยให้ CSS `h1/h2/h3` คุมขนาด อย่าใส่ inline `fontSize` เล็ก ๆ (อ่านยาก)
  - token สี: `--ink/--ink-soft/--paper/--paper-2/--paper-3/--wood/--wood-soft/--orange/--blue/--green/--gold/--red/--purple/--teal`
- **ธีม light/dark**: ตั้งที่ `<html data-theme>` โดย inline script ใน `layout.tsx` (กันจอกระพริบ)
  - ค่าสี light อยู่ใน `:root`, dark override ใน `:root[data-theme="dark"]` — ทุกสีอ้าง CSS var จึงสลับทั้งหน้าอัตโนมัติ
  - พื้นหลัง: ทั้ง light/dark ใช้ `public/bg.png` ต่างกันที่ scrim (light สว่าง / dark เข้ม) · การ์ดเมนูใช้ `queue-bg.jpg`/`boss-bg.jpg`/`poll-bg.jpg`/`members-bg.jpg`
  - ⚠️ แก้ background ใน globals.css แล้ว Turbopack อาจ cache CSS เก่า — ถ้าไม่อัปเดตให้ `rm -rf .next` แล้ว restart
- **Mobile**: TopBar/controls wrap, sticky header ห้องย่อขนาดให้แถวเดียวพอดี, ปาร์ตี้ grid ใช้ `minmax(min(100%,220px),1fr)` กันล้น
- **Loading**: ทุก fetch ผ่าน `lib/api.ts` ถูกนับอัตโนมัติ → `LoadingOverlay` ขึ้นเอง (ไม่ต้องทำ spinner รายจุด)
- **ห้ามใช้ `confirm()`/`alert()`/`prompt()` ของ browser** — ใช้ `components/ConfirmModal.tsx` (ธีม Maple) แทน · ConfirmModal portal ออก `document.body` เองเสมอ (วางใน element ที่มี `filter` ได้ไม่เพี้ยน)
- **VERIFY BEFORE DONE**: typecheck (`npx tsc --noEmit`) + `yarn lint` ต้องผ่านก่อนบอกว่าเสร็จ
  React 19 lint จับ setState ใน effect — fetch ต้องอยู่ใน `.then()`/IIFE ไม่ใช่ body ตรง ๆ

## รายละเอียดที่ต้องรู้ก่อนแก้แต่ละส่วน

### ระบบสัปดาห์ (รอบบอส) — `lib/week.ts`
- สัปดาห์เริ่มวันพฤหัส 00:00 เวลาไทย — `getWeekStart`/`currentWeekKey`/`isCurrentWeek`
- ActivityBoard มีตัวเลือกสัปดาห์ **3 ปุ่มตายตัว** (grid-cols-3): สัปดาห์หน้า | สัปดาห์นี้ (กลาง, ดีฟอลต์) | สัปดาห์ก่อน — ไม่แสดงวันที่/เดือน + ข้อความ "สลับสัปดาห์อัตโนมัติทุกวันพฤหัส เวลา 00:00 น."
- **แก้ไขข้อมูลได้ทุกสัปดาห์** — ไม่มี endpoint ไหนบล็อกตามสัปดาห์แล้ว (create / PATCH-DELETE activity / PUT signups / copy-week)
- ปุ่มคัดลอก (`POST /copy-week`, **แทนที่** ปลายทางทั้งสัปดาห์, ทำซ้ำได้ · คัดลอกโครงตาราง+คน+เวลานัด แต่สถานะเคลียร์/ไม่มาเริ่มใหม่) ขึ้นเฉพาะเมื่อสัปดาห์นั้นมีกิจกรรม:
  สัปดาห์ก่อน → 2 ปุ่ม (ไปสัปดาห์นี้/สัปดาห์หน้า) · สัปดาห์นี้ → 1 ปุ่ม (ไปสัปดาห์หน้า) · สัปดาห์หน้า → ไม่มี
  ปลายทางมีข้อมูลอยู่แล้วจะเตือนก่อนทับ, สำเร็จแล้วสลับไปสัปดาห์ปลายทางอัตโนมัติ

### ActivityBoard (ตารางบอส)
- **draft ทั้งการ์ด**: ช่อง/หมายเหตุ/เวลานัด/เคลียร์/ไม่มา แก้ในเครื่องก่อน แล้วกด "บันทึก" ทีเดียว → `PUT /signups`
  - บันทึกแล้ว **ไม่ refetch ทั้งกิลด์** (ตั้ง baseline เอง — DB อยู่ไกล ช้า) และอัปเดต "แก้ไขล่าสุด" ฝั่ง client ทันที
  - **กันบันทึกชนกัน (optimistic lock)**: ส่ง `baseVersion` (= `activity.updatedAt` ที่การ์ดรู้ล่าสุด) ไปกับ `PUT /signups` → server ทำ `updateMany where updatedAt = base` ใน transaction ก่อนแทนที่ signup · ไม่ตรง = 409 "ข้อมูลปาร์ตี้มีการเปลี่ยนแปลงให้รีเฟรชแล้วดูอีกที" (ข้อความอยู่ที่ `PARTY_CONFLICT_MESSAGE` ใน `lib/party.ts`) · บันทึกสำเร็จได้ `updatedAt` ใหม่กลับมาเป็นฐานครั้งถัดไป
    - ใช้กับ PartyQueue ด้วย (ส่ง `act.updatedAt`) · รูปสถิติ: ลบรูปที่ถูกลบไปแล้ว / แนบเกินเพดานเพราะคนอื่นแนบก่อน = 409 ข้อความเดียวกัน · เพดานรูปนับใน transaction ที่ล็อกแถว Activity (`FOR UPDATE`) — แนบพร้อมกันก็ไม่เกิน 4 (ตัวที่เกินโดน 409 + ลบไฟล์ที่อัปไปแล้วทิ้ง)
    - ⚠️ อะไรก็ตามที่แตะแถว Activity จะเลื่อน `updatedAt` (แก้ตาราง, จัดลำดับตาราง) → draft ที่ค้างของคนอื่นจะได้ 409 ด้วย
  - การ์ดยึด server เป็นหลัก **เฉพาะเมื่อ prop เปลี่ยน** (เทียบ signature) จึงไม่ทับงานที่กำลังแก้
  - การ์ดที่มี draft ค้างรายงาน `dirty` ขึ้น board → เปลี่ยนสัปดาห์ต้องยืนยันก่อน + งด auto-refresh
- **auto-refresh ทุก 60 วิ** ขณะค้างหน้าตาราง (งดถ้ามี draft ค้างหรือ `document.hidden`) + ปุ่ม 🔄 ใน sticky header ของ GuildShell
- **ไม่มีการเตือนเวลาปาร์ตี้ชนกันแล้ว** (เอาออกโดยตั้งใจ) — จัดคนลงกี่ปาร์ตี้ เวลาไหนก็ได้ ไม่มีกรอบแดง/ConfirmModal ขวาง
- **picker สมาชิก**: ตัดคนที่อยู่ใน draft ของตารางนี้ + **โชว์เฉพาะคนที่มี boss tag ตรงกับบอสของตาราง** (ตารางที่ไม่เลือกบอส = โชว์ทุกคน)
- **ลากวาง**: ลากช่อง = สลับ/ย้ายคน (แก้ draft) — ลากสลับลำดับปาร์ตี้เอาออกแล้ว (ลำดับมาจากเวลาอัตโนมัติ)
- **ลำดับปาร์ตี้มาจากเวลานัด** (`orderedPartyNos` + `timeRank` ใน `lib/party.ts`): เรียงตาม **วัน** ก่อน แล้ว **เวลาเริ่ม** · ปาร์ตี้ที่ยังไม่ตั้งเวลาไปท้ายสุด (เรียงตาม partyNo จริง)
  - ป้ายหัวปาร์ตี้ที่ผู้ใช้เห็น (`partyLabel`) = ลำดับที่แสดง 1,2,3 เสมอ · `partyNo` จริงใน DB ไม่ขยับ (signup/หมายเหตุ/เคลียร์/ไม่มา/รูป ผูกกับ partyNo เดิม)
  - ที่ไหนก็ตามที่โชว์เลขปาร์ตี้ให้ผู้ใช้ (หัวปาร์ตี้ · dialog รูปสถิติ · หัวข้อ picker) ต้องใช้ `partyLabel` ไม่ใช่ `partyNo`
- **ช่อง 1 = หัวหน้าปาร์ตี้, ช่อง 2 = รองหัวหน้า** (แค่การแสดงผล ไม่มีใน DB)
- **"ไม่มา"** (`absentSlots`): เมนู ⋯ ต่อช่อง — ผู้ชมกดได้, ผู้จัดการมี ✕ ลบคนเพิ่ม · ปาร์ตี้ที่เคลียร์แล้วซ่อนเมนูแต่ยังโชว์ป้าย "ไม่มา" สีส้ม
- **เคลียร์**: ปุ่มยืนยัน/ยกเลิกเคลียร์ถาม `ConfirmModal` ก่อน (แล้วแก้ draft — ยังต้องกดบันทึก) · ปาร์ตี้เคลียร์แล้ว = เทา (`grayscale(0.92)`+`opacity .7`) + badge เขียว (ช่อง "ไม่มา" ยังคงสีส้มเด่น) · ตารางที่ทุกปาร์ตี้เคลียร์ = ทั้งการ์ดโทนเทา + badge "✓ เคลียร์หมดแล้ว" (อิง baseline ที่บันทึกแล้ว ไม่ใช่ draft)
- **ค้นหาชื่อ**: เลือกชื่อจากรายการ → กรองเฉพาะตารางที่มีคนนั้น + ไฮไลต์ + กางการ์ดอัตโนมัติ
- **WeekSummary**: สรุปจำนวนตาราง/ปาร์ตี้ที่เคลียร์/ตารางที่จบ/สมาชิก + progress bar + รายชื่อคนที่ยังไม่ถูกจัดเข้าตาราง
- **รูปสถิติใต้ปาร์ตี้** (`PartyImages`): หัวข้อ + ไอคอนบอส → คลิกเปิด dialog ดู/แนบ/ลบ (อัปได้ทั้ง file picker และ **Ctrl+V** วางจาก clipboard, ESC ปิดทีละชั้น). overlay (dialog/lightbox/confirm) ต้อง `createPortal` ออก `document.body` เพราะปาร์ตี้ที่เคลียร์แล้วมี `filter:grayscale` ทำให้ `position:fixed` อิง box ตัวเอง. โชว์เฉพาะตารางที่ `collectStats=true`

### PartyQueue — เมนู "ลำดับคิวปาร์ตี้บอส" (route `/queue`)
- รวมทุกปาร์ตี้ของ **ทุกตารางในสัปดาห์นั้น** เป็นคิวเดียว — ผสมบอสข้ามตารางได้ (Will ป.1 20:00 → Will ป.2 20:10 → Azazelle ป.1 20:10 → …)
- ตรรกะอยู่ที่ `buildPartyQueue()` ใน `lib/party.ts` (pure function เทสต์ได้): เรียง **เวลา → ลำดับตารางที่หัวกิลด์จัดไว้ → เลขปาร์ตี้** แล้วจัดกลุ่มตามวัน (`DAY_FULL` เป็นหัวกลุ่ม) · ปาร์ตี้ที่ยังไม่ตั้งเวลาไปกลุ่ม "⏳ ยังไม่กำหนดเวลา" ท้ายสุด
- **ตี้ที่ยังไม่เคลียร์อยู่บน · ตี้ที่เคลียร์แล้วยุบไว้ท้ายหน้า** (`splitQueueByCleared`) — ส่วนท้ายเป็น `<details open>` "✓ เคลียร์แล้ว (n ตี้)" พับเก็บได้ · ถ้าเคลียร์ครบทั้งสัปดาห์จะขึ้น "🎉 เคลียร์ครบทุกตี้"
- แต่ละคิวกางรายชื่อไว้เลย (ไม่ต้องกด): 👑 = ช่อง 1 (หัวหน้าปาร์ตี้) · คนที่ "ไม่มา" ขีดฆ่า + 🚫 · ปาร์ตี้ที่เคลียร์แล้วเป็นโทนเทา + badge
- **ค้นหาชื่อ = ไฮไลต์อย่างเดียว ไม่กรอง** (ต่างจากหน้าตารางบอสที่ซ่อนตารางที่ไม่มีชื่อนั้น) — ทุกคิวยังแสดงครบ, ชื่อที่ตรงเป็นพื้นทอง + ⭐, คิวที่มีชื่อนั้นได้แถบทองซ้าย, badge บอกว่าเจอกี่ตี้ · คิวที่เคลียร์แล้วแต่มีชื่อที่ค้นหา จะเทาน้อยลงเพื่อให้ยังเห็นชัด
- เลขปาร์ตี้ใช้ `partyLabel` เดียวกับหน้าตารางบอส (ลำดับตามเวลาในตารางนั้น) — เลขจึงตรงกันทั้งสองหน้า
- **สิ่งที่ทำได้ในหน้านี้ (contribute — ผู้ชมก็ทำได้)**: ยืนยัน/ยกเลิกเคลียร์ · กดชื่อสมาชิกเพื่อสลับ "ไม่มา" · แนบ/ลบรูปสถิติ (ชุดเดียวกับหน้าตารางบอส รองรับ Ctrl+V)
  - ปุ่มยืนยัน/ยกเลิกเคลียร์ **ถาม `ConfirmModal` ก่อน** (บอส + เลขปาร์ตี้) · กดชื่อ "ไม่มา" ไม่ถาม
  - **บันทึกทันทีทุกครั้งที่กด** (ไม่มี draft แบบหน้าตารางบอส) → `PUT /signups` ส่งข้อมูลเดิมกลับไปครบ เปลี่ยนแค่ `cleared`/`absent` แล้ว `refresh()`
  - ปาร์ตี้ที่เคลียร์แล้วกดแก้ "ไม่มา" ไม่ได้ (โชว์ป้ายเฉย ๆ) เหมือนหน้าตารางบอส
- **ยังทำไม่ได้ที่นี่**: จัดคนเข้าช่อง/แก้เวลา/แก้ตาราง (ทำที่หน้าตารางบอส) · ไม่มีหัวข้อชื่อตาราง/สรุปสัปดาห์

### RosterPanel (สมาชิก)
- เพิ่มได้ทีละหลายชื่อ (ช่องละชื่อ) · แสดง 10 คนแรก (`MEMBER_PREVIEW`) + ปุ่ม "ดูทั้งหมด"
- โหมดแก้ไข = draft รวม: แก้ชื่อ + ติ๊กบอสที่ลง + ลากจัดลำดับ แล้วบันทึกครั้งเดียว (`PATCH /members`)
- **เตะต้องกรอกเหตุผล** → เขียน `KickLog` (snapshot ชื่อ/อาชีพ) แล้วลบสมาชิก · ตารางประวัติการเตะโหลดแบบ lazy เฉพาะหัวกิลด์
- ⚠️ ลบสมาชิก = signup/vote ในอดีตหายตาม (cascade) — ประวัติปาร์ตี้เก่าจะกระทบถ้าเตะคน

### PollBoard / PollTable (โพลนัดหมาย)
- หัวกิลด์ตั้งคำถาม + ตัวเลือกเอง (2–10) · ทุกคนในห้อง (รวมผู้ชม) จัดชื่อสมาชิกลงตัวเลือกได้ เลือกหลายชื่อพร้อมกันแล้วยืนยันทีเดียว
- หนึ่งสมาชิก = หนึ่งตัวเลือกต่อโพล (ย้ายตัวเลือกได้) · ถอนชื่อ = `optionId:"none"` (มี ConfirmModal)
- มีส่วน "ยังไม่โหวต" ให้เห็นว่าใครยังไม่มีชื่อในตัวเลือกใดเลย · แต่ละคอลัมน์ย่อ 4 ชื่อ + ปุ่มดูทั้งหมด
- ปิดโพล = ยังดูได้แต่โหวตไม่ได้ (`closed`/`closedAt`) · `PollTable` = ตารางรวมทุกโพลย้อนหลัง คลิกแถวดูรายละเอียด
- หน้าเมนูห้องโชว์เฉพาะโพลที่ยังเปิด (`activeOnly`) และไม่มีปุ่มตั้งโพล (`canCreate` เฉพาะหน้าโพล)

### กิลด์วอร์ (`/wars`)
- **โหลดข้อมูลแยก**: `GuildDetail` มีแค่ `warCount` (`_count.wars` ใน `GET /api/guilds/[id]`) · รายละเอียดทุกวอร์โหลดจาก `GET /api/guilds/[id]/wars` ตอนเข้าหน้า `/wars` และหน้าเมนูห้อง (แท่น Top 3 — ข้ามถ้า `warCount` = 0)
  - ⚠️ เพราะ `GET /api/guilds/[id]` นับ `wars` ด้วย → ถ้า DB ไม่มีตาราง `GuildWar` **ทุกห้องขึ้น 500** (เคยเกิดตอน merge PR #4 ก่อน `db:push` → ต้อง revert เป็น PR #5 แล้วเอากลับเป็น PR #6)
- รูปหลักฐาน ≤6 รูป/วอร์ (`MAX_WAR_IMAGES` ใน `lib/guildWar.ts` ใช้ทั้ง API และ UI) · ลบรูป = ลบแค่ระเบียน DB เหมือนรูปสถิติปาร์ตี้
- **รูปตัวละคร Top 3** อยู่ในตาราง `GuildWarImage` เดียวกัน แยกด้วยชื่อไฟล์ `/face-{memberId}-` (ไม่ต้องแก้ schema) → API ส่งแยกเป็น `faces` ไม่ปนใน `images` · คนละ 1 รูปต่อวอร์ ใส่ใหม่ = แทนที่ · ไม่นับเพดาน 6 รูป · วอร์ที่ไม่มีรูปใช้รูปล่าสุดของคนนั้นแทน (`latestFaces`)
  - ตำแหน่งกรอบเริ่มต้นอยู่ที่ `guessBoxes()` ใน `FaceCropper` (วัดจากแคป 1920×1080 ทั้งจอ หรือแคปเฉพาะแถบอันดับ) ลากปรับได้
- **ตารางแดนเหนือ & ใต้** (`splitRegions`): เรียงดาเมจ 1-10 / 11-20 · อันดับ 1 = ผู้นำแดนเหนือ, อันดับ 11 = จ่าฝูงแดนใต้ · คนที่ไม่กรอกดาเมจไม่ติดอันดับ
- กุญแจแก้ไข (`editKey`) คืนครั้งเดียวตอน POST → เก็บใน localStorage `gm.warKeys` (`lib/warKeys.ts`) → ส่งกลับทาง header `x-war-key` · `authorizeWarEdit` ยังบังคับว่าต้องมีสิทธิ์ contribute ในห้องอยู่ด้วย
- PATCH ใช้ optimistic lock แบบเดียวกับปาร์ตี้ (`baseUpdatedAt` → 409 `WAR_CONFLICT_MESSAGE`)
- ใครในห้องก็ลงวอร์ใหม่ได้ แต่ **ทับของคนอื่นไม่ได้**: วอร์เดิม (วัน + ชื่อคู่แข่งแบบ normalize) ลงซ้ำไม่ได้ และแก้/ลบได้เฉพาะเครื่องที่ลง (`editKey`) กับหัวกิลด์/admin — ล้าง browser/เปลี่ยนเครื่องแล้วต้องให้หัวกิลด์แก้
- **ปฏิทินซีซั่น** (`buildSeasonDays`): ฤดูกาล 22 เริ่ม 28 ธ.ค. 2026 ซีซั่นละ 28 วันต่อกัน (`FIRST_SEASON_START` — เกมเลื่อนรอบแก้ที่เดียว) · วันวอร์ = เสาร์/อาทิตย์
  - เลย 21:00 เวลาไทยไม่มีวอร์ของวันนั้น = "หนีสงครามไป Chilling" · **คำนวณตอนเปิดดู ไม่มี cron ไม่เขียน DB** → ลงผลย้อนหลังแล้วป้ายหายเอง และไม่นับว่าใครขาด
  - ฟอร์มวอร์ใหม่ตั้งวันที่เป็นวันวอร์ล่าสุด และฤดูกาลตามวันที่
- **แจ้งเตือน** (`buildPassengers`): ขาดครบ `ABSENT_LIMIT` (2) / ลาตั้งแต่ `LEAVE_LIMIT` (3 = เกิน 2) · นับเฉพาะฤดูกาลที่เลือกดู
- **แจ้งลา**: เหตุผลเก็บต่อท้าย status ใน DB (`leave:ติดงาน` — `readStatus` แยกให้) · รูปหลักฐานอยู่ใน `GuildWarImage` แยกด้วย `/leave-{memberId}-` ส่งเป็น `leavePhotos` คนละ 1 รูปต่อวอร์ ไม่นับเพดาน 6 รูป · ทุกคนที่มีรหัสห้องเห็น
- สถานะ 4 แบบ: มาวอร์ / ห้องเต็ม (มาแต่เข้าไม่ได้) / แจ้งลา / ไม่มา · **ติ๊กแค่ 3 แบบแรก ไม่ติ๊ก = ไม่มา** (server เติมให้ใน `cleanWarInput`; แก้วอร์เก่า: คนที่เข้ากิลด์หลังลงวอร์ไม่นับว่าขาด) · "% มา" นับห้องเต็มด้วย ไม่นับวันที่ลา
- **วางข้อมูลวอร์** (`WarImport` + `parseWarText`): รับข้อความที่แปลงจากรูปนอกเว็บ (`คู่แข่ง: X` · `ด่าน 1: 410 - 590` · `มาวอร์:` ตามด้วย `ชื่อ = 17,381.95B` · `ห้องเต็ม:` ตามด้วยชื่อ) แล้วเติมฟอร์มให้ตรวจก่อนบันทึก
  - เทียบชื่อโดยตัดชื่อเล่นในวงเล็บท้ายชื่อ (`baseName`) · ไม่เจอหรือซ้ำ = ให้เลือกเอง ไม่เดา · ยังเลือกไม่ครบบันทึกไม่ได้
- **กรอกเอง ไม่มี AI อ่านรูป** (เอาออกโดยตั้งใจ): เลือก มาวอร์/ห้องเต็ม/แจ้งลา แล้วแตะชื่อ (แตะซ้ำ = เอาติ๊กออก) · พิมพ์ชื่อ + Enter · "ใช้รายชื่อวอร์ก่อน" เติมเฉพาะคนที่ยังไม่ได้ติ๊ก
  - ช่องดาเมจขึ้นเฉพาะคนที่มาวอร์ เรียงตามลำดับที่แตะ · Enter = คนถัดไป · วางหลายบรรทัด = เติมลงล่าง (`splitDamageLines`) · รับ `17,381.95` / `17.38T` (`parseDamageText`)
  - กรอกแต้มครบ 3 ด่าน = รวมแต้ม + เลือกผลแพ้ชนะให้เอง
- **กราฟ**: เลือกฤดูกาล = กราฟรายวอร์ (12 วอร์ล่าสุด, คลิกแท่ง = เปิดวอร์นั้น) · "ทุกฤดูกาล" ที่มี ≥2 ฤดูกาล = กราฟเทียบฤดูกาล (คลิก = เจาะฤดูกาลนั้น) · ดีฟอลต์ = ฤดูกาลล่าสุด · วอร์ที่ไม่กรอกดาเมจเลย = ไม่มีข้อมูล ไม่ใช่ 0
  - สีใช้ `--chart-*` ใน globals.css (ตรวจตาบอดสี/contrast แล้วทั้ง light/dark)
