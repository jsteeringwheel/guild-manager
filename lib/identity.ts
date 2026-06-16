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

// การปลดล็อกของ "ผู้ชม" เก็บในหน่วยความจำเท่านั้น — ไม่ persist
// reload/เปิดใหม่ = ต้องใส่รหัสผ่านห้องอีกครั้ง (ตามที่ออกแบบ)
let memUnlocked: string[] = [];
// รหัสผ่านห้องที่ผู้ชมกรอก (memory-only) — ใช้เป็น credential ส่ง header เวลาผู้ชมเขียน
// (เคลียร์ปาร์ตี้ / แนบ-ลบรูปสถิติ) ไม่ persist เช่นเดียวกับ memUnlocked
let memCodes: Record<string, string> = {};

function read(): Identity {
  if (typeof window === "undefined") return EMPTY;
  let persisted: Pick<Identity, "isAdmin" | "leaderKeys"> = {
    isAdmin: false,
    leaderKeys: {},
  };
  try {
    const raw = window.localStorage.getItem(KEY);
    if (raw) {
      const o = JSON.parse(raw) as Partial<Identity>;
      persisted = {
        isAdmin: Boolean(o.isAdmin),
        leaderKeys: o.leaderKeys ?? {},
      };
    }
  } catch {
    // ใช้ค่าเริ่มต้น
  }
  return { ...persisted, unlocked: memUnlocked };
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
  // persist เฉพาะ login จริง (admin/หัวกิลด์) — unlocked ของผู้ชมอยู่ในหน่วยความจำ
  memUnlocked = next.unlocked;
  window.localStorage.setItem(
    KEY,
    JSON.stringify({ isAdmin: next.isAdmin, leaderKeys: next.leaderKeys }),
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
    // เก็บรหัสห้องไว้ใน memory เพื่อใช้เป็น credential เวลาผู้ชมเขียน
    if (code) memCodes[guildId] = code;
    const cur = read();
    if (cur.unlocked.includes(guildId)) return;
    write({ ...cur, unlocked: [...cur.unlocked, guildId] });
  }, []);

  const reset = useCallback(() => {
    memCodes = {};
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

// รหัสผ่านห้องของผู้ชม (memory-only) — ใช้แนบ header เวลาเรียก API ที่ผู้ชมเขียนได้
export function readAccessCode(guildId: string): string | undefined {
  return memCodes[guildId];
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
