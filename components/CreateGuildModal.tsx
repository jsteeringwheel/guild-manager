"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { createGuild } from "@/lib/api";
import { useIdentity } from "@/lib/identity";
import { EMBLEMS } from "@/lib/game";
import { Emblem } from "./Emblem";

type Step = "form" | "done";

// ย่อ/ครอบรูปให้เป็นจัตุรัส size×size แล้วคืน data URL (PNG)
function resizeToDataUrl(file: File, size: number): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      URL.revokeObjectURL(url);
      const canvas = document.createElement("canvas");
      canvas.width = size;
      canvas.height = size;
      const ctx = canvas.getContext("2d");
      if (!ctx) return reject(new Error("no canvas"));
      // crop แบบ cover (เต็มกรอบ ไม่บีบรูป)
      const scale = Math.max(size / img.width, size / img.height);
      const w = img.width * scale;
      const h = img.height * scale;
      ctx.drawImage(img, (size - w) / 2, (size - h) / 2, w, h);
      resolve(canvas.toDataURL("image/png"));
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("โหลดรูปไม่ได้"));
    };
    img.src = url;
  });
}

export function CreateGuildModal({ onClose }: { onClose: () => void }) {
  const router = useRouter();
  const { addLeaderKey } = useIdentity();
  const fileInput = useRef<HTMLInputElement>(null);

  const [step, setStep] = useState<Step>("form");
  const [name, setGuildName] = useState("");
  const [world, setWorld] = useState("");
  const [emblem, setEmblem] = useState<string>(EMBLEMS[0]);
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [viewerPassword, setViewerPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function onPickImage(file: File | undefined) {
    if (!file) return;
    if (!file.type.startsWith("image/")) return setError("ต้องเป็นไฟล์รูป");
    try {
      const dataUrl = await resizeToDataUrl(file, 56);
      setEmblem(dataUrl);
      setError("");
    } catch {
      setError("อัปโหลดรูปไม่สำเร็จ");
    }
  }

  const [result, setResult] = useState<{
    id: string;
    accessCode: string;
  } | null>(null);

  async function submit() {
    setError("");
    if (!name.trim()) return setError("ต้องใส่ชื่อกิลด์");
    if (username.trim().length < 3)
      return setError("username ต้องยาวอย่างน้อย 3 ตัว");
    if (password.length < 4) return setError("password ต้องยาวอย่างน้อย 4 ตัว");
    if (viewerPassword.trim().length < 4)
      return setError("รหัสผ่านเข้าชมต้องยาวอย่างน้อย 4 ตัว");
    setBusy(true);
    try {
      const res = await createGuild({
        name,
        world,
        emblem,
        username: username.trim(),
        password,
        viewerPassword: viewerPassword.trim(),
      });
      addLeaderKey(res.guild.id, res.leaderKey);
      setResult({ id: res.guild.id, accessCode: res.accessCode });
      setStep("done");
    } catch (e) {
      setError(e instanceof Error ? e.message : "สร้างไม่สำเร็จ");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center p-4"
      style={{ background: "rgba(0,0,0,0.6)" }}
      onClick={onClose}
    >
      <div
        className="panel max-h-[88vh] w-full max-w-lg overflow-y-auto p-5"
        onClick={(e) => e.stopPropagation()}
      >
        {step === "form" ? (
          <>
            <h2 className="text-orange">ตั้งกิลด์ใหม่</h2>
            <hr className="divider my-4" />

            <label className="mb-1 block text-ink-soft">ชื่อกิลด์ *</label>
            <input
              className="input-pixel mb-3"
              value={name}
              maxLength={40}
              placeholder="เช่น วางโต๊ะกุนิ"
              onChange={(e) => setGuildName(e.target.value)}
            />

            <label className="mb-1 block text-ink-soft">เวิลด์</label>
            <input
              className="input-pixel mb-3"
              value={world}
              maxLength={20}
              placeholder="Scania"
              onChange={(e) => setWorld(e.target.value)}
            />

            <label className="mb-1 block text-ink-soft">ตรากิลด์</label>
            <div className="mb-3 flex items-start gap-3">
              {/* พรีวิวตราที่เลือก */}
              <div
                className="panel-inset flex shrink-0 items-center justify-center overflow-hidden"
                style={{ width: 56, height: 56 }}
              >
                <Emblem value={emblem} size={56} />
              </div>

              <div className="flex-1">
                <div className="mb-2 flex flex-wrap gap-2">
                  {EMBLEMS.map((e) => (
                    <button
                      key={e}
                      type="button"
                      onClick={() => setEmblem(e)}
                      className="slot slot--clickable"
                      style={{
                        width: 40,
                        minHeight: 40,
                        justifyContent: "center",
                        borderColor:
                          emblem === e ? "var(--orange)" : undefined,
                        background:
                          emblem === e ? "var(--paper-2)" : "var(--paper-3)",
                      }}
                    >
                      <span style={{ fontSize: 20 }}>{e}</span>
                    </button>
                  ))}
                </div>
                <input
                  ref={fileInput}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => onPickImage(e.target.files?.[0])}
                />
                <button
                  type="button"
                  className="btn-pixel btn-blue"
                  onClick={() => fileInput.current?.click()}
                >
                  ⬆ อัปโหลดรูป
                </button>
                <p className="mt-1 text-ink-soft" style={{ fontSize: 14 }}>
                  รูปจะถูกย่อเป็น 56×56 อัตโนมัติ
                </p>
              </div>
            </div>

            <hr className="divider my-4" />
            <p className="mb-3 text-ink-soft">
              บัญชีหัวกิลด์ (ใช้ login เข้าจัดการห้อง)
            </p>

            <label className="mb-1 block text-ink-soft">username *</label>
            <input
              className="input-pixel mb-3"
              value={username}
              maxLength={24}
              autoComplete="off"
              placeholder="อย่างน้อย 3 ตัว"
              onChange={(e) => setUsername(e.target.value)}
            />

            <label className="mb-1 block text-ink-soft">password *</label>
            <input
              className="input-pixel mb-3"
              type="password"
              value={password}
              maxLength={64}
              autoComplete="new-password"
              placeholder="อย่างน้อย 4 ตัว"
              onChange={(e) => setPassword(e.target.value)}
            />

            <hr className="divider my-4" />
            <label className="mb-1 block text-ink-soft">
              รหัสผ่านเข้าชม * (แชร์ให้ลูกกิลด์ไว้เข้ามาดู)
            </label>
            <input
              className="input-pixel mb-3"
              value={viewerPassword}
              maxLength={32}
              autoComplete="off"
              placeholder="ตั้งรหัสผ่านห้อง อย่างน้อย 4 ตัว"
              onChange={(e) => setViewerPassword(e.target.value)}
            />

            {error && <p className="mb-3 text-red">⚠ {error}</p>}

            <div className="flex justify-end gap-2">
              <button className="btn-pixel btn-ghost" onClick={onClose}>
                ยกเลิก
              </button>
              <button
                className="btn-pixel btn-green"
                disabled={busy}
                onClick={submit}
              >
                {busy ? "กำลังสร้าง..." : "สร้างกิลด์"}
              </button>
            </div>
          </>
        ) : (
          result && (
            <>
              <h2 className="text-green">สร้างกิลด์สำเร็จ! 🎉</h2>
              <hr className="divider my-4" />
              <p className="mb-2 text-ink-soft">
                แชร์ <b className="text-orange">รหัสผ่านเข้าห้อง</b>{" "}
                นี้ให้ลูกกิลด์ไว้เข้ามาดูรายชื่อ:
              </p>
              <div className="panel-inset mb-4 flex items-center justify-center p-4">
                <span
                  className="font-display text-orange"
                  style={{ fontSize: 30, letterSpacing: 4 }}
                >
                  {result.accessCode}
                </span>
              </div>
              <p className="mb-4 text-ink-soft" style={{ fontSize: 16 }}>
                * คุณ login เป็นหัวกิลด์ในเครื่องนี้แล้ว — ครั้งหน้าเข้าจัดการด้วย
                username/password ที่ตั้งไว้
              </p>
              <div className="flex justify-end gap-2">
                <button
                  className="btn-pixel btn-green"
                  onClick={() => router.push(`/guild/${result.id}`)}
                >
                  เข้าห้องกิลด์ →
                </button>
              </div>
            </>
          )
        )}
      </div>
    </div>
  );
}
