"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useIdentity, useMounted } from "@/lib/identity";
import { useTheme } from "@/lib/theme";
import { ConfirmModal } from "./ConfirmModal";
import { Mushroom } from "./Mushroom";

// แถบบนสุด: โลโก้ + สถานะ admin + สลับธีม + logout
// (admin login ย้ายไปหน้า /masterkey แล้ว — ไม่มีปุ่ม admin ที่นี่)
export function TopBar() {
  const { identity, reset } = useIdentity();
  const { theme, toggle } = useTheme();
  const router = useRouter();
  const mounted = useMounted();
  const [confirmOpen, setConfirmOpen] = useState(false);

  // มี session อยู่ไหม (admin / หัวกิลด์ / ผู้ชมที่ปลดล็อก)
  const hasSession =
    mounted &&
    (identity.isAdmin ||
      Object.keys(identity.leaderKeys).length > 0 ||
      identity.unlocked.length > 0);

  // logout ทุก role — ไปหน้าแรกทันที แล้วค่อยล้าง session (ไม่รอเช็คเซสชั่น)
  function logout() {
    setConfirmOpen(false);
    router.push("/");
    window.localStorage.removeItem("gm.adminCode");
    reset();
  }

  return (
    <header className="border-b-[3px] border-wood bg-paper">
      <div className="mx-auto flex max-w-6xl items-center gap-2 px-4 py-3 sm:gap-3">
        <Link href="/" className="flex items-center gap-2 no-underline">
          <Mushroom size={30} />
          <span
            className="hidden font-display text-orange sm:inline"
            style={{ fontSize: 18 }}
          >
            GUILD MANAGER
          </span>
        </Link>

        <span
          className="badge hidden sm:inline-block"
          style={{ background: "#5fcde4" }}
        >
          Maplestory M
        </span>

        <div className="ml-auto flex shrink-0 items-center justify-end gap-2">
          {mounted && identity.isAdmin && (
            <span className="badge" style={{ background: "#ef476f" }}>
              ★<span className="hidden sm:inline"> ADMIN</span>
            </span>
          )}

          <button
            className="btn-pixel btn-ghost"
            style={{ padding: "8px 12px" }}
            onClick={toggle}
            title={mounted && theme === "dark" ? "โหมดสว่าง" : "โหมดมืด"}
            aria-label="สลับธีม"
          >
            {mounted && theme === "dark" ? "☀️" : "🌙"}
          </button>

          {hasSession && (
            <button
              className="btn-pixel btn-red"
              onClick={() => setConfirmOpen(true)}
              title="ออกจากระบบ"
            >
              🚪<span className="hidden sm:inline"> ออกจากระบบ</span>
            </button>
          )}
        </div>
      </div>

      <ConfirmModal
        open={confirmOpen}
        title="ออกจากระบบ"
        message="ต้องการออกจากระบบใช่ไหม?"
        confirmLabel="ออกจากระบบ"
        confirmClass="btn-red"
        onConfirm={logout}
        onCancel={() => setConfirmOpen(false)}
      />
    </header>
  );
}
