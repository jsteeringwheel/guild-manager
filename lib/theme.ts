"use client";

import { useCallback, useState } from "react";

// ── สลับธีม light/dark ───────────────────────────────────────────
// ธีมจริงถูกตั้งที่ <html data-theme> โดย inline script ใน layout (กันจอกระพริบ)
// hook อ่านค่าเริ่มจาก DOM แล้วคุมด้วย React state — เขียนกลับทั้ง DOM + localStorage

export type Theme = "light" | "dark";
const KEY = "gm.theme";

function currentTheme(): Theme {
  if (typeof document === "undefined") return "light";
  return document.documentElement.dataset.theme === "dark" ? "dark" : "light";
}

// กัน toggle ยิงซ้ำเร็ว ๆ (double event จาก StrictMode/automation) จน flip สองรอบ
let lastToggleAt = 0;

export function useTheme() {
  // lazy init อ่านจาก DOM (client) — บน server คืน "light"
  const [theme, setTheme] = useState<Theme>(currentTheme);

  const toggle = useCallback(() => {
    const now = Date.now();
    if (now - lastToggleAt < 150) return;
    lastToggleAt = now;

    const next: Theme = currentTheme() === "dark" ? "light" : "dark";
    document.documentElement.dataset.theme = next;
    try {
      window.localStorage.setItem(KEY, next);
    } catch {
      // เซฟไม่ได้ก็ไม่เป็นไร
    }
    setTheme(next);
  }, []);

  return { theme, toggle };
}
