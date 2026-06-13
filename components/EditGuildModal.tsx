"use client";

import { useEffect, useState } from "react";
import { getGuildSettings, updateGuildSettings } from "@/lib/api";
import { EMBLEMS } from "@/lib/game";
import { resizeToDataUrl } from "@/lib/image";
import { Emblem } from "./Emblem";

// modal แก้ไขข้อมูลกิลด์ (หัวกิลด์/admin)
export function EditGuildModal({
  guildId,
  canDelete = false,
  onDelete,
  onClose,
  onSaved,
}: {
  guildId: string;
  canDelete?: boolean;
  onDelete?: () => void;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [loaded, setLoaded] = useState(false);
  const [name, setName] = useState("");
  const [world, setWorld] = useState("");
  const [emblem, setEmblem] = useState("⚔️");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [accessCode, setAccessCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function onPickImage(file: File | undefined) {
    if (!file) return;
    if (!file.type.startsWith("image/")) return setError("ต้องเป็นไฟล์รูป");
    try {
      setEmblem(await resizeToDataUrl(file, 56));
      setError("");
    } catch {
      setError("อัปโหลดรูปไม่สำเร็จ");
    }
  }

  useEffect(() => {
    let active = true;
    getGuildSettings(guildId)
      .then((s) => {
        if (!active) return;
        setName(s.name);
        setWorld(s.world);
        setEmblem(s.emblem);
        setUsername(s.username);
        setAccessCode(s.accessCode);
        setLoaded(true);
      })
      .catch(
        (e) =>
          active &&
          setError(e instanceof Error ? e.message : "โหลดข้อมูลไม่ได้"),
      );
    return () => {
      active = false;
    };
  }, [guildId]);

  async function save() {
    setError("");
    if (!name.trim()) return setError("ต้องใส่ชื่อกิลด์");
    if (username.trim().length < 3)
      return setError("username ต้องยาวอย่างน้อย 3 ตัว");
    if (password && password.length < 4)
      return setError("password ต้องยาวอย่างน้อย 4 ตัว");
    if (accessCode.trim().length < 4)
      return setError("รหัสผ่านห้องต้องยาวอย่างน้อย 4 ตัว");
    setBusy(true);
    try {
      await updateGuildSettings(guildId, {
        name: name.trim(),
        world: world.trim(),
        emblem,
        username: username.trim(),
        password: password || undefined,
        accessCode: accessCode.trim(),
      });
      onSaved();
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : "บันทึกไม่สำเร็จ");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ background: "rgba(0,0,0,0.6)" }}
      onClick={busy ? undefined : onClose}
    >
      <div
        className="panel max-h-[88vh] w-full max-w-lg overflow-y-auto p-5"
        onClick={(e) => e.stopPropagation()}
      >
        <h2 className="text-orange">แก้ไขกิลด์</h2>
        <hr className="divider my-4" />

        {!loaded ? (
          <p className="text-ink-soft">
            {error ? `⚠ ${error}` : "กำลังโหลด..."}
          </p>
        ) : (
          <>
            <label className="mb-1 block text-ink-soft">ชื่อกิลด์ *</label>
            <input
              className="input-pixel mb-3"
              value={name}
              maxLength={40}
              onChange={(e) => setName(e.target.value)}
            />

            <label className="mb-1 block text-ink-soft">เซิฟเวอร์</label>
            <input
              className="input-pixel mb-3"
              value={world}
              maxLength={20}
              placeholder="เช่น Scania"
              onChange={(e) => setWorld(e.target.value)}
            />

            <label className="mb-1 block text-ink-soft">ตรากิลด์</label>
            <div className="mb-3 flex items-start gap-3">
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
                <label
                  className="btn-pixel btn-blue"
                  style={{ cursor: "pointer" }}
                >
                  ⬆ อัปโหลดรูป
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => onPickImage(e.target.files?.[0])}
                  />
                </label>
              </div>
            </div>

            <hr className="divider my-4" />
            <p className="mb-3 text-ink-soft">บัญชีหัวกิลด์</p>

            <label className="mb-1 block text-ink-soft">username *</label>
            <input
              className="input-pixel mb-3"
              value={username}
              maxLength={24}
              autoComplete="off"
              onChange={(e) => setUsername(e.target.value)}
            />

            <label className="mb-1 block text-ink-soft">
              password ใหม่ (เว้นว่าง = ไม่เปลี่ยน)
            </label>
            <input
              className="input-pixel mb-3"
              type="password"
              value={password}
              maxLength={64}
              autoComplete="new-password"
              placeholder="••••"
              onChange={(e) => setPassword(e.target.value)}
            />

            <hr className="divider my-4" />
            <label className="mb-1 block text-ink-soft">
              รหัสผ่านเข้าชม (สำหรับลูกกิลด์) *
            </label>
            <input
              className="input-pixel mb-3"
              value={accessCode}
              maxLength={32}
              autoComplete="off"
              onChange={(e) => setAccessCode(e.target.value)}
            />

            {error && <p className="mb-3 text-red">⚠ {error}</p>}

            <div className="flex justify-end gap-2">
              <button
                className="btn-pixel btn-ghost"
                onClick={onClose}
                disabled={busy}
              >
                ยกเลิก
              </button>
              <button
                className="btn-pixel btn-green"
                onClick={save}
                disabled={busy}
              >
                {busy ? "กำลังบันทึก..." : "บันทึก"}
              </button>
            </div>

            {canDelete && onDelete && (
              <>
                <hr className="divider my-4" />
                <p className="mb-2 text-ink-soft" style={{ fontSize: 14 }}>
                  โซนอันตราย
                </p>
                <button
                  className="btn-pixel btn-red w-full"
                  onClick={onDelete}
                  disabled={busy}
                >
                  🗑 ลบกิลด์นี้ถาวร
                </button>
              </>
            )}
          </>
        )}
      </div>
    </div>
  );
}
