// ตัวนับ API ที่กำลังทำงาน — ไว้โชว์ overlay โหลดทั้งจอ
// (NO MAGIC: ที่เดียว ใครยิง fetch ผ่าน apiFetch ก็ถูกนับอัตโนมัติ)
let active = 0;
const listeners = new Set<() => void>();

function emit() {
  for (const l of listeners) l();
}

export function beginLoading() {
  active += 1;
  emit();
}

export function endLoading() {
  active = Math.max(0, active - 1);
  emit();
}

export function subscribeLoading(cb: () => void) {
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
  };
}

export function isLoading() {
  return active > 0;
}
