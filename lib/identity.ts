"use client";

import { useCallback, useSyncExternalStore } from "react";

// ── identity แบบเบา (iteration 1) ────────────────────────────────
// EXPLICIT ASSUMPTION: เก็บฝั่ง client เพื่อโชว์ flow ก่อน
// รอบหน้าค่อยอัปเป็น session/JWT จริง ดูหมายเหตุใน CLAUDE.md
//
// โครงสร้างที่เก็บใน localStorage:
//   isAdmin    — ผ่านรหัสมาสเตอร์แล้วหรือยัง
//   leaderKeys — { [guildId]: leaderKey } ห้องที่เราเป็นหัวกิลด์
//   unlocked   — string[] ห้องที่ปลดล็อกด้วยรหัสแล้ว

export type Identity = {
  isAdmin: boolean;
  leaderKeys: Record<string, string>;
  unlocked: string[];
};

// v2: เก็บแค่ isAdmin + leaderKeys (สถานะ login จริง) — bump เพื่อล้างของเก่าค้าง
const KEY = "gm.identity.v2";
const EMPTY: Identity = {
  isAdmin: false,
  leaderKeys: {},
  unlocked: [],
};

// รหัสผ่านห้องที่ผู้ชมกรอก — ใช้เป็น credential ส่ง header เวลาผู้ชมเขียน
// (เคลียร์ปาร์ตี้ / แนบ-ลบรูปสถิติ) — persist ไว้ใน localStorage เช่นกัน เพื่อให้
// reload แล้วยังอยู่ในเซสชั่นเดิมไม่ต้องกรอกรหัสใหม่
let codes: Record<string, string> = {};

// ข้อความแจ้งเหตุที่ห้องถูกล็อกกลับ (ไม่ persist) — ดู lockGuild()
const lockNotices: Record<string, string> = {};

function read(): Identity {
  if (typeof window === "undefined") return EMPTY;
  try {
    const raw = window.localStorage.getItem(KEY);
    if (raw) {
      const o = JSON.parse(raw) as Partial<Identity> & {
        codes?: Record<string, string>;
      };
      codes = o.codes ?? {}; // hydrate รหัสห้องจาก storage
      return {
        isAdmin: Boolean(o.isAdmin),
        leaderKeys: o.leaderKeys ?? {},
        unlocked: Array.isArray(o.unlocked) ? o.unlocked : [],
      };
    }
  } catch {
    // ใช้ค่าเริ่มต้น
  }
  return EMPTY;
}

// ── pub/sub ให้ทุก component ที่ใช้ hook อัปเดตพร้อมกัน ──
const listeners = new Set<() => void>();
let cache: Identity | null = null;

function emit() {
  cache = null;
  listeners.forEach((l) => l());
}

function write(next: Identity) {
  if (typeof window === "undefined") return;
  // persist ทั้งหมด: login จริง (admin/หัวกิลด์) + การปลดล็อกของผู้ชม (unlocked + รหัสห้อง)
  // → reload แล้วยังอยู่ในเซสชั่นเดิม
  window.localStorage.setItem(
    KEY,
    JSON.stringify({
      isAdmin: next.isAdmin,
      leaderKeys: next.leaderKeys,
      unlocked: next.unlocked,
      codes,
    }),
  );
  emit();
}

function getSnapshot(): Identity {
  if (cache) return cache;
  cache = read();
  return cache;
}

function subscribe(cb: () => void) {
  listeners.add(cb);
  const onStorage = (e: StorageEvent) => {
    if (e.key === KEY) emit();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(cb);
    window.removeEventListener("storage", onStorage);
  };
}

export function useIdentity() {
  const identity = useSyncExternalStore(subscribe, getSnapshot, () => EMPTY);

  const update = useCallback((patch: Partial<Identity>) => {
    write({ ...read(), ...patch });
  }, []);

  const setAdmin = useCallback(
    (isAdmin: boolean) => update({ isAdmin }),
    [update],
  );

  const addLeaderKey = useCallback((guildId: string, leaderKey: string) => {
    const cur = read();
    write({ ...cur, leaderKeys: { ...cur.leaderKeys, [guildId]: leaderKey } });
  }, []);

  const unlock = useCallback((guildId: string, code?: string) => {
    // อ่าน state ปัจจุบันก่อน (read() จะ hydrate codes จาก storage) แล้วค่อยตั้ง code ใหม่
    // — ลำดับนี้สำคัญ: ถ้าตั้ง code ก่อน read() จะถูกเขียนทับด้วยค่าจาก storage (รหัสหาย)
    const cur = read();
    delete lockNotices[guildId];
    if (code) codes[guildId] = code; // เก็บรหัสห้อง (persist) เป็น credential ผู้ชม + คงเซสชั่น
    const unlocked = cur.unlocked.includes(guildId)
      ? cur.unlocked
      : [...cur.unlocked, guildId];
    write({ ...cur, unlocked });
  }, []);

  const reset = useCallback(() => {
    codes = {};
    write(EMPTY);
  }, []);

  const isLeaderOf = useCallback(
    (guildId: string) => Boolean(identity.leaderKeys[guildId]),
    [identity],
  );

  const canView = useCallback(
    (guildId: string) =>
      identity.isAdmin ||
      Boolean(identity.leaderKeys[guildId]) ||
      identity.unlocked.includes(guildId),
    [identity],
  );

  return {
    identity,
    setAdmin,
    addLeaderKey,
    unlock,
    reset,
    isLeaderOf,
    canView,
  };
}

// อ่านครั้งเดียวแบบไม่ใช้ hook (สำหรับ event handler)
export function readIdentity(): Identity {
  return read();
}

// รหัสผ่านห้องของผู้ชม — ใช้แนบ header เวลาเรียก API ที่ผู้ชมเขียนได้
export function readAccessCode(guildId: string): string | undefined {
  read(); // hydrate codes จาก storage ก่อน (กรณีเรียกนอก React)
  return codes[guildId];
}

// ล็อกห้องกลับ (ผู้ชมเท่านั้น): ลบรหัสห้องที่จำไว้ + เอาออกจาก unlocked → GuildShell เด้งกลับ AccessGate
// ใช้ตอน API ปฏิเสธรหัสห้องที่จำไว้ (เช่น หัวกิลด์เปลี่ยนรหัสห้องหลังผู้ชมเข้ามาแล้ว)
export function lockGuild(guildId: string, notice: string) {
  const cur = read(); // hydrate codes ก่อนแก้ — กันเขียนทับห้องอื่น
  delete codes[guildId];
  lockNotices[guildId] = notice;
  write({ ...cur, unlocked: cur.unlocked.filter((g) => g !== guildId) });
}

// AccessGate อ่านไปโชว์เป็น error เริ่มต้น (อ่านอย่างเดียว — เคลียร์ตอน unlock สำเร็จ)
export function readLockNotice(guildId: string): string {
  return lockNotices[guildId] ?? "";
}

// hook กันค่า hydrate ไม่ตรง: คืน true หลัง mount เท่านั้น
export function useMounted() {
  const subscribe = useCallback(() => () => {}, []);
  return useSyncExternalStore(
    subscribe,
    () => true,
    () => false,
  );
}
