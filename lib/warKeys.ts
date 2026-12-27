"use client";

// กุญแจแก้ไขนัดกิลด์วอที่เครื่องนี้เป็นคนลง — { [warId]: editKey } ใน localStorage
// (ผู้ชมไม่มีบัญชี จึงใช้กุญแจต่อรายการแทน · เปลี่ยนเครื่อง/ล้าง browser = ต้องให้หัวกิลด์แก้)
const KEY = "gm.warKeys";

function read(): Record<string, string> {
  try {
    const o = JSON.parse(window.localStorage.getItem(KEY) ?? "{}");
    return o && typeof o === "object" ? o : {};
  } catch {
    return {};
  }
}

export function readWarKey(warId: string): string | undefined {
  return read()[warId];
}

export function saveWarKey(warId: string, key: string) {
  window.localStorage.setItem(KEY, JSON.stringify({ ...read(), [warId]: key }));
}
