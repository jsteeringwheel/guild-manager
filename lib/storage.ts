// Supabase Storage (server-only) — เก็บรูปสถิติปาร์ตี้ใน bucket "party-stats"
// เรียก Storage REST API ตรงด้วย fetch (เลี่ยง @supabase/supabase-js ที่ต้องใช้
// WebSocket ของ realtime — Node 20 ไม่มี native WebSocket)
const url = (process.env.SUPABASE_URL ?? "").replace(/\/$/, "");
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY ?? "";
export const PARTY_BUCKET = "party-stats";

// ตั้งค่า env ครบหรือยัง (กัน 500 เงียบ ๆ)
export function storageReady(): boolean {
  return !!(url && serviceKey);
}

function authHeaders(): Record<string, string> {
  return { Authorization: `Bearer ${serviceKey}`, apikey: serviceKey };
}

// อัปโหลดรูป → คืน { path, url } (path ไว้ลบ, url สาธารณะไว้แสดง)
export async function uploadPartyImage(
  path: string,
  body: Buffer | Uint8Array,
  contentType: string,
): Promise<{ path: string; url: string }> {
  if (!storageReady()) throw new Error("ยังไม่ได้ตั้งค่า Supabase Storage");
  const res = await fetch(
    `${url}/storage/v1/object/${PARTY_BUCKET}/${path}`,
    {
      method: "POST",
      headers: {
        ...authHeaders(),
        "Content-Type": contentType,
        "x-upsert": "false",
      },
      body: body as BodyInit,
    },
  );
  if (!res.ok) {
    const detail = await res.text().catch(() => "");
    throw new Error(`อัปโหลดไม่สำเร็จ (${res.status}) ${detail}`.trim());
  }
  return {
    path,
    url: `${url}/storage/v1/object/public/${PARTY_BUCKET}/${path}`,
  };
}

// ลบรูปจาก storage (เงียบถ้าไม่มี/ยังไม่ตั้งค่า)
export async function deletePartyImages(paths: string[]): Promise<void> {
  if (!storageReady() || paths.length === 0) return;
  await Promise.all(
    paths.map((p) =>
      fetch(`${url}/storage/v1/object/${PARTY_BUCKET}/${p}`, {
        method: "DELETE",
        headers: authHeaders(),
      }).catch(() => undefined),
    ),
  );
}
