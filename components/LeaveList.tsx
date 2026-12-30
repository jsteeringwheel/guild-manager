"use client";
/* eslint-disable @next/next/no-img-element */

export type LeavePhoto = { file: File; url: string };

// คนที่ติ๊กว่าลา: เหตุผล + แคปหลักฐานคนละ 1 รูป (อยู่ใน GuildWarForm)
export function LeaveList({
  people,
  reasons,
  photo,
  onReason,
  onPhoto,
  onRemovePhoto,
}: {
  people: { key: string; memberId: string | null; ign: string }[];
  reasons: Record<string, string>;
  photo: (key: string) => string | undefined;
  onReason: (key: string, value: string) => void;
  onPhoto: (key: string, file: File) => void;
  onRemovePhoto: (key: string) => void;
}) {
  return (
    <section>
      <div className="font-display">📝 ลาเพราะอะไร</div>
      <p className="mb-2 text-ink-soft" style={{ fontSize: 14 }}>
        ใส่เหตุผลหรือแคปแชทก็ได้ ไม่บังคับ · กด Ctrl+V ในช่องเหตุผลเพื่อวางรูปของคนนั้น ·
        ทุกคนในห้องเห็นเหตุผลและรูป
      </p>
      <ul className="flex flex-col gap-2">
        {people.map((p) => {
          const url = photo(p.key);
          return (
            <li key={p.key} className="flex flex-wrap items-center gap-2">
              <span className="w-32 truncate">{p.ign}</span>
              <input
                className="input-pixel min-w-0 flex-1"
                style={{ flexBasis: 160 }}
                maxLength={200}
                placeholder="เช่น ติดงาน"
                aria-label={`เหตุผลที่ลาของ ${p.ign}`}
                value={reasons[p.key] ?? ""}
                onChange={(e) => onReason(p.key, e.target.value)}
                onPaste={(e) => {
                  const file = Array.from(e.clipboardData.files).find((f) =>
                    f.type.startsWith("image/"),
                  );
                  if (!file || !p.memberId) return;
                  // กันรูปไปเข้ากองรูปของวอร์ (ฟอร์มฟัง paste ที่ window)
                  e.preventDefault();
                  e.stopPropagation();
                  onPhoto(p.key, file);
                }}
              />
              {url && (
                <span className="flex items-center gap-1">
                  <img
                    src={url}
                    alt={`หลักฐานการลาของ ${p.ign}`}
                    style={{
                      width: 56,
                      height: 38,
                      objectFit: "cover",
                      borderRadius: 6,
                      border: "1px solid var(--wood-soft)",
                    }}
                  />
                  <button
                    type="button"
                    className="btn-pixel btn-ghost"
                    style={{ padding: "2px 8px", fontSize: 14 }}
                    aria-label={`ลบรูปการลาของ ${p.ign}`}
                    onClick={() => onRemovePhoto(p.key)}
                  >
                    ✕
                  </button>
                </span>
              )}
              {!url && p.memberId && (
                <label
                  className="btn-pixel btn-ghost"
                  style={{ padding: "4px 10px", fontSize: 14 }}
                >
                  📷 แนบรูป
                  <input
                    type="file"
                    accept="image/*"
                    hidden
                    aria-label={`แนบรูปการลาของ ${p.ign}`}
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) onPhoto(p.key, file);
                      e.target.value = "";
                    }}
                  />
                </label>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
