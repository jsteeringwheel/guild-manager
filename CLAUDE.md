@AGENTS.md

# guild-manager — เว็บจัดการรายชื่อกิลด์ Maplestory M (8-bit)

> ⚠️ Stack เป็น **Next.js 16** (App Router) ซึ่งมี breaking changes จาก Next ที่คุ้นเคย
> ก่อนแก้โค้ดเกี่ยวกับ routing/params/cache ให้เปิด docs ใน `node_modules/next/dist/docs/`
> ตามที่ AGENTS.md เตือนไว้ — `params` เป็น `Promise` แล้ว, route handlers ใช้ Web API ปกติ

## วิสัยทัศน์

แก้ pain ของหัวกิลด์ที่ทุกวันนี้บริหารด้วย Discord + Google Sheet + ความจำ
หัวใจคือ **ผู้จัดการจัดคนเข้าปาร์ตี้/ตารางบอสได้ด้วยคลิกเดียว** และ
**ผู้ชมเปิดดูตารางรายชื่อได้ทันทีด้วยรหัสผ่านห้อง** (ไม่ต้องระบุตัวตน)

## 3 Role

| Role | ทำอะไรได้ | ยืนยันตัวด้วย |
|------|-----------|---------------|
| **ผู้จัดการ (หัวกิลด์)** | สร้างห้อง, เพิ่ม/แก้/ลบสมาชิก, สร้างกิจกรรม/ปาร์ตี้/ตารางบอส (หลายปาร์ตี้ หลายเวลา), จัดคนเข้าช่อง | **username + password** (ตั้งตอนสร้างห้อง) → login ได้ `leaderKey` เก็บใน localStorage |
| **ผู้ชม (ลูกกิลด์)** | เข้าดูรายชื่อ/ตารางอย่างเดียว แก้อะไรไม่ได้ (ไม่ต้องระบุตัวตน) | **รหัสผ่านห้อง** (`accessCode` ที่ผู้สร้างตั้งเอง) |
| **admin** | เข้า + จัดการได้ทุกห้อง | login ที่ **`/masterkey`** ด้วย username `ADMIN_USERNAME` + password `ADMIN_MASTER_CODE` (env) — ไม่มีปุ่ม admin ใน UI |

> ตอนเข้าห้อง (`AccessGate`) เลือกโหมด **👁 ผู้ชม** (กรอกรหัสผ่านห้อง) หรือ **👑 หัวกิลด์** (กรอก username/password)
> ผู้สร้างตั้งทั้ง username/password (บัญชีผู้จัดการ) **และ** รหัสผ่านห้องสำหรับผู้ชม เองตอนสร้าง

## สถาปัตยกรรม

```
app/
  page.tsx                หน้าแรก (server) — list ห้องกิลด์จาก Prisma ตรง
  guild/[id]/page.tsx     หน้าห้อง (server) — ส่งแค่ header สาธารณะ
  api/                    route handlers (ดูตาราง endpoint ด้านล่าง)
components/                ทุกตัว interactive เป็น client component
  GuildRoom.tsx           orchestrator: ด่านรหัส → roster + activity board
  AccessGate.tsx          ด่านใส่รหัสเข้าห้อง
  RosterPanel.tsx         รายชื่อสมาชิก + เพิ่ม/เตะ
  ActivityBoard.tsx       ★ หัวใจ: ปาร์ตี้ลงบอสแบบช่อง (slot) จัดคนด้วยคลิก
  GuildGrid.tsx           การ์ดห้องกิลด์หน้าแรก + ปุ่มสร้าง
  CreateGuildModal.tsx    สร้างห้อง + โชว์รหัสที่ได้
  TopBar.tsx              identity bar (ชื่อเล่น/admin)
lib/
  prisma.ts               Prisma singleton (กัน hot-reload)
  game.ts                 ★ ข้อมูลเกม Maplestory M (อาชีพ/บอส/ตรา) — แก้ที่นี่ที่เดียว
  identity.ts             identity ฝั่ง client (localStorage + useSyncExternalStore)
  auth.ts                 authorizeManage() ฝั่งเซิร์ฟเวอร์ (leaderKey/admin)
  api.ts                  client fetch helper (แนบ header สิทธิ์อัตโนมัติ)
  serialize.ts            shape ข้อมูลส่ง client (ตัด leaderKey/accessCode ออกเสมอ)
prisma/
  schema.prisma           Guild / Member / Activity / Signup (SQLite)
  seed.mjs                ข้อมูลตัวอย่าง 3 ห้อง
```

### Data model (prisma/schema.prisma)
- **Guild** → `accessCode` (รหัสผ่านห้องสำหรับผู้ชม), `leaderUsername`(@unique, nullable) + `leaderPassword`(hash salt:hash, nullable) สำหรับ login ผู้จัดการ, `leaderKey`(token ภายในได้หลัง login), `emblem` (emoji **หรือ** data URL รูปย่อ 56×56 — render ผ่าน `components/Emblem.tsx`), `tag` เลิกใช้แล้ว (คงคอลัมน์ nullable ไว้เฉย ๆ)
- **Member** → `ign`, `job`, `level`, `role` (member) ผูกกับ Guild — สร้างห้องไม่สร้าง leader member แล้ว roster เริ่มว่าง
- **Activity** → กิจกรรม/ปาร์ตี้ลงบอส: `partyCount` × `partySize` = จำนวนช่อง, `weekStart` (วันพฤหัส 00:00 เวลาไทย) = รอบบอสที่สังกัด, `partyNotes` (JSON map `{partyNo: note}` หมายเหตุต่อปาร์ตี้), `partyTimes` (JSON map `{partyNo: {day,start}}` เวลานัดต่อปาร์ตี้ — day 0-6 จากพฤหัส, start "HH:mm") — ตอนจัดคนถ้าสมาชิกมีปาร์ตี้อื่นในสัปดาห์เดียวกันที่ **วันเดียวกัน + เวลาเริ่มห่างกัน ≤ 15 นาที** (`PARTY_GAP_MIN`) จะเตือน (ConfirmModal) แต่ยืนยันลงได้
- **Signup** → จับคู่ member ↔ ช่อง (`partyNo`,`slotNo`) — unique แค่ที่ช่อง (1 ช่อง=1 คน) แต่ **คนซ้ำหลายช่องได้**
  - assign action `move` = ลากวางสลับ/ย้ายช่อง (drag-and-drop ที่ slot), picker โชว์สมาชิกทุกคน
- **DB = Supabase Postgres** (ย้ายจาก SQLite แล้ว) — `provider = "postgresql"` + `directUrl` (DIRECT_URL session pooler สำหรับ migration, DATABASE_URL transaction pooler `?pgbouncer=true` สำหรับ runtime)
  - region **ap-southeast-2**, ref `elorvployvcjfxeowokq` — env อยู่ใน `.env` (gitignored)
  - `dev.db` เดิมยังอยู่บนดิสก์แต่ไม่ใช้แล้ว
- เดิมใช้ String แทน enum (เพราะ SQLite) — คงไว้เหมือนเดิม
- password hash: `lib/auth.ts` `hashPassword`/`verifyPassword` (node:crypto scrypt)

### API endpoints (app/api)
| Method | Path | สิทธิ์ |
|--------|------|--------|
| GET/POST | `/api/guilds` | GET สาธารณะ / POST สร้างห้อง (ตั้ง username+password+รหัสผ่านห้อง) |
| POST | `/api/guilds/login` | login ผู้จัดการ (username+password) → คืน leaderKey |
| GET/PATCH | `/api/guilds/[id]/settings` | อ่าน/แก้ไขกิลด์ (ชื่อ/เซิฟ/username/password/รหัสห้อง) — manage |
| GET | `/api/guilds/[id]` | สาธารณะ (ดูหมายเหตุ security) |
| DELETE | `/api/guilds/[id]` | **admin เท่านั้น** — ลบกิลด์ (cascade) |
| POST | `/api/guilds/[id]/verify` | ตรวจรหัสผ่านห้อง (ผู้ชม) |
| POST/DELETE | `/api/guilds/[id]/members[/memberId]` | manage |
| POST | `/api/guilds/[id]/activities` | manage |
| PATCH/DELETE | `/api/activities/[id]` | manage + สัปดาห์ปัจจุบัน — แก้/ลบกิจกรรม (PATCH ลด party/slot ลบ signup ที่ตกขอบ) |
| POST | `/api/activities/[id]/assign` | manage (assign/clear ช่อง) |
| POST | `/api/admin/verify` | ตรวจรหัสมาสเตอร์ |

สิทธิ์ manage ส่งผ่าน header: `x-leader-key` หรือ `x-admin-code` (lib/api.ts แนบให้เอง)
หมายเหตุ: static `/api/guilds/login` มาก่อน dynamic `/api/guilds/[id]` (ไม่ชนเพราะ method/precedence)

## ⚠️ EXPLICIT ASSUMPTIONS (iteration 1) — อย่าเข้าใจผิดว่าเป็น production

1. **Auth เบา**: หลัง login เก็บ `leaderKey` ฝั่ง client (localStorage) ไม่มี session/JWT จริง
2. **GET /api/guilds/[id] เปิดสาธารณะ**: ด่านรหัสกั้นที่ "การแสดงผล" ไม่ใช่ที่ API
   (คนรู้ guildId + ยิง API ตรงยังเห็น roster ได้) — write endpoint ป้องกันด้วย key จริง
3. **ไม่มีระบบชื่อเล่น/ระบุตัวตนของผู้ชม** — ผู้ชมดูอย่างเดียว ระบบไม่รู้ว่าใครเป็นใคร

### Roadmap iteration 2 (ถ้าจะทำต่อ)
- เปลี่ยนเป็น session cookie/JWT จริง (ตอนนี้ leaderKey เป็น bearer ใน localStorage)
- ปิด GET detail ให้ต้องมีสิทธิ์ + ย้าย authorize ไป middleware
- ฟีเจอร์แก้ username/password ของผู้จัดการ, reset รหัสผ่านห้อง
- ตารางเวลา/แจ้งเตือน, ประวัติ attendance, export

## คำสั่ง

```bash
yarn dev            # dev server (ตั้ง PORT=3030 ตอนเทสต์เพื่อไม่ชน 3000)
yarn build          # production build
yarn seed           # ใส่ข้อมูลตัวอย่าง (3 ห้อง: MUSH01 / DRGN99 / PIRT77)
yarn db:push        # sync schema → SQLite
yarn db:reset       # ล้าง + push + seed ใหม่
```

รหัสตัวอย่างหลัง seed: ห้อง Mushroom Knights = `MUSH01`, admin master = `GHOST-ADMIN` (.env)

## หลักการเขียนโค้ดในโปรเจคนี้
- **NO MAGIC**: ค่าคงที่เกม (อาชีพ/บอส/ตรา) อยู่ที่ `lib/game.ts` ที่เดียว
- **ดีไซน์ Maplestory M**: โทนสว่าง พื้นฟ้า พาเนลกระดาษครีมขอบไม้มุมโค้ง เน้นอ่านง่าย
  - palette + component classes อยู่ที่ `app/globals.css` (`.panel` `.btn-pixel` `.slot` `.badge` `.input-pixel`)
  - ข้อความที่ลอยบน wallpaper (ไม่ได้อยู่บนพาเนล) ใช้ `.text-onbg` = ขาว+ขอบดำ อ่านง่ายทุกพื้น
    — ชื่อ class ยังลงท้าย `-pixel` ด้วยเหตุผลทางประวัติศาสตร์ แต่สไตล์เป็น Maple แล้ว (มน/นูน ไม่ใช่ pixel)
  - ฟอนต์: **Mitr** (หัวเรื่อง/ปุ่ม/badge) + **Itim** (เนื้อหา) — ทั้งคู่รองรับไทย กลม อ่านง่าย
  - สี: ส้ม Maple = primary, ฟ้า/เขียว/แดง = ปุ่มรอง, ตัวหนังสือสีน้ำตาลเข้ม (`--ink`) บนครีม
  - heading ปล่อยให้ CSS `h1/h2/h3` คุมขนาด อย่าใส่ inline `fontSize` เล็ก ๆ (อ่านยาก)
  - token สี: `--ink/--ink-soft/--paper/--paper-2/--paper-3/--wood/--wood-soft/--orange/--blue/--green/--gold/--red/--purple/--teal`
- **ธีม light/dark**: ตั้งที่ `<html data-theme>` โดย inline script ใน `layout.tsx` (กันจอกระพริบ)
  - ค่าสี light อยู่ใน `:root`, dark override ใน `:root[data-theme="dark"]` — ทุกสีอ้าง CSS var จึงสลับทั้งหน้าอัตโนมัติ
  - toggle: `lib/theme.ts` (`useTheme`) + ปุ่มใน `TopBar` มี guard กัน double-fire
  - พื้นหลัง: ทั้ง light/dark ใช้ `public/bg.png` (ภาพ MapleStory ในเกม) ต่างกันที่ scrim (light สว่าง / dark เข้ม)
  - ⚠️ แก้ background ใน globals.css แล้ว Turbopack อาจ cache CSS เก่า — ถ้าไม่อัปเดตให้ `rm -rf .next` แล้ว restart
- **Mobile**: TopBar wrap + controls wrap, ปาร์ตี้ grid ใช้ `minmax(min(100%,220px),1fr)` กันล้น
- **ระบบสัปดาห์ (รอบบอส)**: `lib/week.ts` คำนวณสัปดาห์ (เริ่มพฤหัส 00:00 เวลาไทย) — `getWeekStart`/`currentWeekKey`/`isCurrentWeek`
  - ActivityBoard มีตัวเลือกสัปดาห์ **3 ปุ่มตายตัว** (grid-cols-3): สัปดาห์หน้า | สัปดาห์นี้ (กลาง, ดีฟอลต์) | สัปดาห์ก่อน — ไม่แสดงวันที่/เดือน
  - **แก้ไขข้อมูลได้ทุกสัปดาห์** (สร้าง/แก้/จัดคน ไม่ผูกกับสัปดาห์ปัจจุบัน) — server ไม่บล็อก 403 ตามสัปดาห์อีกแล้ว, create ตั้ง weekStart จาก body ที่ส่งมา (default = สัปดาห์ปัจจุบัน)
  - ปุ่มคัดลอก (`POST /api/guilds/[id]/copy-week` body `{fromWeek, toWeek}`, **แทนที่** ปลายทางทั้งสัปดาห์, ทำซ้ำได้) ขึ้นเฉพาะเมื่อสัปดาห์นั้นมีกิจกรรม:
    - สัปดาห์ก่อน → 2 ปุ่ม: "คัดลอกไปสัปดาห์นี้" + "คัดลอกไปสัปดาห์หน้า"
    - สัปดาห์นี้ → 1 ปุ่ม: "คัดลอกไปสัปดาห์หน้า"
    - สัปดาห์หน้า → ไม่มีปุ่มคัดลอก
    - หลังคัดลอกสำเร็จจะสลับ selectedWeek ไปสัปดาห์ปลายทางอัตโนมัติ
- **ห้ามใช้ `confirm()`/`alert()`/`prompt()` ของ browser** — ใช้ `components/ConfirmModal.tsx` (ธีม Maple) แทน
  - ⚠️ ลบสมาชิก = signup ในอดีตหายตาม (cascade) — ประวัติปาร์ตี้เก่าจะกระทบถ้าเตะคน
- **VERIFY BEFORE DONE**: typecheck (`npx tsc --noEmit`) + `yarn lint` ต้องผ่านก่อนบอกว่าเสร็จ
  React 19 lint จับ setState ใน effect — fetch ต้องอยู่ใน `.then()`/IIFE ไม่ใช่ body ตรง ๆ
