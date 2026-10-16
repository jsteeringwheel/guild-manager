"use client";

import Link from "next/link";
import { useState } from "react";
import { loginLeader, verifyGuildCode } from "@/lib/api";
import { readLockNotice, useIdentity } from "@/lib/identity";
import { Emblem } from "./Emblem";

type Header = {
  id: string;
  name: string;
  emblem: string;
  tag: string | null;
  world: string | null;
};

type Mode = "viewer" | "leader";

// ด่านเข้าห้อง — ผู้ชม: รหัสผ่านห้อง (ดูอย่างเดียว) / หัวกิลด์: username + password
export function AccessGate({
  header,
  onUnlocked,
}: {
  header: Header;
  onUnlocked: () => void;
}) {
  const { unlock, addLeaderKey, setAdmin } = useIdentity();
  const [mode, setMode] = useState<Mode>("viewer");
  const [code, setCode] = useState("");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  // ถูกล็อกกลับเพราะรหัสห้องที่จำไว้ใช้ไม่ได้แล้ว → บอกเหตุผลตั้งแต่แรก
  const [error, setError] = useState(() => readLockNotice(header.id));

  // ผู้ชม: ตรวจรหัสผ่านห้อง
  async function submitViewer() {
    const value = code.trim();
    if (!value) return;
    setBusy(true);
    setError("");
    try {
      const res = await verifyGuildCode(header.id, value);
      if (!res.ok) {
        setError(res.error || "รหัสผ่านไม่ถูกต้อง");
        return;
      }
      if (res.role === "admin") {
        // กรอกรหัสมาสเตอร์ในช่องผู้ชม → ถือเป็น login admin (เหมือน /masterkey)
        // ถ้าเก็บเป็นรหัสห้อง API ฝั่ง contribute จะไม่รับ (เทียบกับ accessCode) แล้วโดนล็อกห้องกลับ
        window.localStorage.setItem("gm.adminCode", value);
        setAdmin(true);
        unlock(header.id);
      } else if (res.role === "leader" && res.leaderKey) {
        // กรอก leaderKey ในช่องผู้ชม → ถือเป็นหัวกิลด์ (เหตุผลเดียวกับข้างบน)
        addLeaderKey(header.id, res.leaderKey);
        unlock(header.id);
      } else {
        // เก็บรหัสห้องไว้ (persist) ให้ผู้ชมใช้เป็น credential เวลาเขียน
        unlock(header.id, value);
      }
      onUnlocked();
    } catch (e) {
      setError(e instanceof Error ? e.message : "รหัสผ่านไม่ถูกต้อง");
    } finally {
      setBusy(false);
    }
  }

  // หัวกิลด์: login ด้วย username + password
  async function submitLeader() {
    if (!username.trim() || !password) return;
    setBusy(true);
    setError("");
    try {
      const res = await loginLeader(username.trim(), password);
      if (res.guildId !== header.id) {
        setError("บัญชีนี้เป็นหัวกิลด์ของห้องอื่น");
        return;
      }
      addLeaderKey(header.id, res.leaderKey);
      unlock(header.id);
      onUnlocked();
    } catch (e) {
      setError(e instanceof Error ? e.message : "login ไม่สำเร็จ");
    } finally {
      setBusy(false);
    }
  }

  function switchMode(next: Mode) {
    setMode(next);
    setError("");
  }

  return (
    <div className="mx-auto max-w-md">
      <Link
        href="/"
        className="text-onbg mb-4 inline-block no-underline"
        style={{ fontSize: 16 }}
      >
        ← กลับหน้าเลือกกิลด์
      </Link>

      <div className="panel p-6 text-center">
        <div
          className="panel-inset mx-auto mb-4 flex items-center justify-center overflow-hidden"
          style={{ width: 72, height: 72 }}
        >
          <Emblem value={header.emblem} size={72} />
        </div>
        <h1 className="text-orange">{header.name}</h1>
        <div className="my-3 flex justify-center gap-2">
          {header.world && (
            <span
              className="badge"
              style={{ background: "var(--purple)", color: "#fff" }}
            >
              {header.world}
            </span>
          )}
        </div>

        {/* สลับโหมด ผู้ชม / หัวกิลด์ */}
        <div className="mb-4 mt-2 flex gap-2">
          <button
            className={`btn-pixel ${mode === "viewer" ? "btn-blue" : "btn-ghost"} flex-1 justify-center`}
            onClick={() => switchMode("viewer")}
          >
            👁 ผู้ชม
          </button>
          <button
            className={`btn-pixel ${mode === "leader" ? "" : "btn-ghost"} flex-1 justify-center`}
            style={
              mode === "leader"
                ? { background: "var(--orange)", color: "#fff" }
                : undefined
            }
            onClick={() => switchMode("leader")}
          >
            👑 หัวกิลด์
          </button>
        </div>

        {mode === "viewer" ? (
          <>
            <p className="mb-3 text-ink-soft" style={{ fontSize: 16 }}>
              ใส่รหัสผ่านห้องเพื่อดูรายชื่อ (ขอจากหัวกิลด์) — ดูได้อย่างเดียว
            </p>
            <input
              className="input-pixel mb-3 text-center"
              style={{ letterSpacing: 4, fontSize: 22 }}
              placeholder="รหัสผ่านห้อง"
              value={code}
              maxLength={32}
              autoFocus
              onChange={(e) => setCode(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && submitViewer()}
            />
            {error && (
              <p className="mb-3 text-red" style={{ fontSize: 16 }}>
                ⚠ {error}
              </p>
            )}
            <button
              className="btn-pixel btn-green w-full justify-center"
              disabled={busy}
              onClick={submitViewer}
            >
              {busy ? "กำลังตรวจ..." : "เข้าดู"}
            </button>
          </>
        ) : (
          <>
            <p className="mb-3 text-ink-soft" style={{ fontSize: 16 }}>
              login ด้วยบัญชีหัวกิลด์เพื่อจัดการห้อง
            </p>
            <input
              className="input-pixel mb-3"
              placeholder="username"
              value={username}
              maxLength={24}
              autoComplete="off"
              onChange={(e) => setUsername(e.target.value)}
            />
            <input
              className="input-pixel mb-3"
              type="password"
              placeholder="password"
              value={password}
              maxLength={64}
              autoComplete="current-password"
              onChange={(e) => setPassword(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && submitLeader()}
            />
            {error && (
              <p className="mb-3 text-red" style={{ fontSize: 16 }}>
                ⚠ {error}
              </p>
            )}
            <button
              className="btn-pixel w-full justify-center"
              style={{ background: "var(--orange)", color: "#fff" }}
              disabled={busy}
              onClick={submitLeader}
            >
              {busy ? "กำลังเข้าระบบ..." : "เข้าจัดการ"}
            </button>
          </>
        )}
      </div>
    </div>
  );
}
