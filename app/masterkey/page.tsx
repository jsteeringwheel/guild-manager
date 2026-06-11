"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { TopBar } from "@/components/TopBar";
import { useIdentity } from "@/lib/identity";

// หน้า login admin (เข้าได้เฉพาะคนที่รู้ url /masterkey)
export default function MasterKeyPage() {
  const router = useRouter();
  const { setAdmin } = useIdentity();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit() {
    if (!username.trim() || !password) return;
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/admin/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username: username.trim(), password }),
      });
      if (!res.ok) {
        setError("username หรือ password ไม่ถูกต้อง");
        return;
      }
      // เก็บ password ไว้แนบ header ตอนเรียก API จัดการ + ตั้งสถานะ admin
      window.localStorage.setItem("gm.adminCode", password);
      setAdmin(true);
      router.push("/");
    } catch {
      setError("เชื่อมต่อไม่ได้");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <TopBar />
      <main className="mx-auto max-w-6xl px-4 py-6">
        <div className="mx-auto max-w-md">
          <Link
            href="/"
            className="text-onbg mb-4 inline-block no-underline"
            style={{ fontSize: 16 }}
          >
            ← กลับหน้าแรก
          </Link>

          <div className="panel p-6 text-center">
            <div
              className="panel-inset mx-auto mb-4 flex items-center justify-center"
              style={{ width: 72, height: 72, fontSize: 40 }}
            >
              🔑
            </div>
            <h1 className="text-orange">เข้าระบบผู้ดูแล</h1>
            <p className="my-3 text-ink-soft" style={{ fontSize: 16 }}>
              สำหรับ admin เท่านั้น — เข้าจัดการได้ทุกห้อง
            </p>

            <hr className="divider my-4" />

            <input
              className="input-pixel mb-3"
              placeholder="username"
              value={username}
              maxLength={32}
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
              onKeyDown={(e) => e.key === "Enter" && submit()}
            />

            {error && (
              <p className="mb-3 text-red" style={{ fontSize: 16 }}>
                ⚠ {error}
              </p>
            )}

            <button
              className="btn-pixel btn-red w-full justify-center"
              disabled={busy}
              onClick={submit}
            >
              {busy ? "กำลังเข้าระบบ..." : "เข้าระบบ"}
            </button>
          </div>
        </div>
      </main>
    </>
  );
}
