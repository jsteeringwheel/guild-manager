"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import { deleteGuild, fetchGuild } from "@/lib/api";
import { useIdentity, useMounted } from "@/lib/identity";
import type { GuildDetail } from "@/lib/serialize";
import { AccessGate } from "./AccessGate";
import { Emblem } from "./Emblem";
import { EditGuildModal } from "./EditGuildModal";
import { ConfirmModal } from "./ConfirmModal";
import { ScheduleExportModal } from "./ScheduleExportModal";

type Header = {
  id: string;
  name: string;
  tag: string | null;
  world: string | null;
  emblem: string;
  memberCount: number;
  activityCount: number;
};

// ── Context: แชร์ guild + สิทธิ์ + refresh ให้หน้าย่อยทุกหน้า ──
type GuildContextValue = {
  guild: GuildDetail; // non-null เสมอ (Shell แสดง loading จนกว่าจะโหลดเสร็จ)
  canManage: boolean;
  canContribute: boolean;
  refresh: () => void;
};

const GuildContext = createContext<GuildContextValue | null>(null);

// hook ให้หน้าย่อยดึง guild/สิทธิ์/refresh — ต้องอยู่ใต้ <GuildShell>
export function useGuild(): GuildContextValue {
  const ctx = useContext(GuildContext);
  if (!ctx) throw new Error("useGuild ต้องอยู่ภายใน <GuildShell>");
  return ctx;
}

export function GuildShell({
  header,
  children,
}: {
  header: Header;
  children: ReactNode;
}) {
  const mounted = useMounted();
  const router = useRouter();
  const pathname = usePathname();
  const { identity, canView, isLeaderOf } = useIdentity();
  const [guild, setGuild] = useState<GuildDetail | null>(null);
  const [error, setError] = useState("");
  const [editOpen, setEditOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState("");

  async function doDelete() {
    setDeleting(true);
    setDeleteError("");
    try {
      await deleteGuild(header.id);
      router.push("/");
    } catch (e) {
      setDeleteError(e instanceof Error ? e.message : "ลบไม่สำเร็จ");
      setDeleting(false);
    }
  }

  const allowed = mounted && canView(header.id);
  const canManage = mounted && (isLeaderOf(header.id) || identity.isAdmin);
  // ผู้ชม (ปลดล็อกด้วยรหัสห้อง) ก็ทำได้บางอย่าง — = ใครก็ตามที่เข้าห้องได้
  const canContribute = allowed;

  // อยู่ในหน้าย่อยหรือไม่ (ไม่ใช่หน้าเมนู) → โชว์ปุ่ม "เมนู"
  const inSubPage = pathname !== `/guild/${header.id}`;

  const refresh = useCallback(async () => {
    try {
      const data = await fetchGuild(header.id);
      setGuild(data);
    } catch (e) {
      setError(e instanceof Error ? e.message : "โหลดข้อมูลไม่ได้");
    }
  }, [header.id]);

  useEffect(() => {
    if (!allowed) return;
    let active = true;
    fetchGuild(header.id)
      .then((data) => active && setGuild(data))
      .catch(
        (e) =>
          active &&
          setError(e instanceof Error ? e.message : "โหลดข้อมูลไม่ได้"),
      );
    return () => {
      active = false;
    };
  }, [allowed, header.id]);

  if (!mounted) {
    return (
      <div className="panel p-8 text-center text-ink-soft">
        <span className="blink">โหลด...</span>
      </div>
    );
  }

  if (!allowed) {
    return <AccessGate header={header} onUnlocked={refresh} />;
  }

  return (
    <div>
      {/* แถบชื่อกิลด์ — ล็อคไว้บนสุดตลอด (sticky) · มือถือแถวเดียวพอดี */}
      <div
        className="sticky top-0 z-30 mb-5 flex items-center gap-2 rounded-xl border-2 border-wood px-2 py-2 sm:gap-3 sm:px-3"
        style={{
          background: "var(--paper)",
          boxShadow: "0 3px 14px rgba(0,0,0,0.28)",
        }}
      >
        <Link
          href="/"
          className="shrink-0 text-ink no-underline"
          title="กิลด์ทั้งหมด"
          style={{ fontSize: 22, lineHeight: 1 }}
        >
          ←
        </Link>

        {/* ปุ่มกลับเมนู — โชว์เฉพาะเมื่ออยู่ในหน้าย่อย */}
        {inSubPage && (
          <Link
            href={`/guild/${header.id}`}
            className="btn-pixel btn-ghost shrink-0 no-underline"
            style={{ padding: "6px 10px", fontSize: "0.85rem" }}
            title="กลับเมนูห้อง"
          >
            🏠<span className="hidden sm:inline"> เมนู</span>
          </Link>
        )}

        <div
          className="panel-inset flex shrink-0 items-center justify-center overflow-hidden"
          style={{ width: 38, height: 38 }}
        >
          <Emblem value={guild?.emblem ?? header.emblem} size={38} />
        </div>
        <h1
          className="min-w-0 flex-1 truncate text-orange"
          style={{ fontSize: "1.25rem" }}
        >
          {guild?.name ?? header.name}
        </h1>

        {/* ส่งออกตารางลงบอสสัปดาห์นี้เป็นรูป — ทุกคนที่เข้าห้องได้ใช้ได้ */}
        <button
          className="btn-pixel btn-blue shrink-0"
          style={{ padding: "6px 10px", fontSize: "0.85rem" }}
          onClick={() => setExportOpen(true)}
          disabled={!guild}
          title="ส่งออกตารางลงบอสสัปดาห์นี้เป็นรูปภาพ"
        >
          🖼️<span className="hidden sm:inline"> Output</span>
        </button>

        <span
          className="badge shrink-0"
          style={{ background: "var(--green)", color: "#fff" }}
        >
          👥 {guild?.members.length ?? header.memberCount}
        </span>

        {/* มือถือ: ปุ่มรีเฟรชอยู่ขวาของจำนวนคน */}
        <button
          className="shrink-0 sm:hidden"
          style={{
            background: "transparent",
            border: "none",
            cursor: "pointer",
            fontSize: "1.6rem",
            lineHeight: 1,
            padding: 2,
          }}
          onClick={() => refresh()}
          title="รีเฟรชข้อมูลทั้งหมด"
        >
          🔄
        </button>

        {/* world + role — ซ่อนบนมือถือ */}
        {(guild?.world ?? header.world) && (
          <span className="hidden shrink-0 sm:inline-flex">
            <span
              className="badge"
              style={{ background: "var(--purple)", color: "#fff" }}
            >
              {guild?.world ?? header.world}
            </span>
          </span>
        )}

        {canManage && (
          <button
            className="btn-pixel btn-ghost shrink-0"
            style={{ padding: "6px 10px", fontSize: "0.85rem" }}
            onClick={() => setEditOpen(true)}
            title="แก้ไขกิลด์"
          >
            ⚙<span className="hidden sm:inline"> แก้ไขกิลด์</span>
          </button>
        )}

        <span className="hidden shrink-0 sm:inline-flex">
          {canManage ? (
            <span className="badge" style={{ background: "var(--gold)" }}>
              {identity.isAdmin && !isLeaderOf(header.id)
                ? "★ ADMIN"
                : "👑 หัวกิลด์"}
            </span>
          ) : (
            <span className="badge" style={{ background: "var(--teal)" }}>
              ลูกกิลด์
            </span>
          )}
        </span>

        {/* desktop: ปุ่มรีเฟรชอยู่ขวาสุด */}
        <button
          className="hidden shrink-0 sm:inline-flex sm:items-center"
          style={{
            background: "transparent",
            border: "none",
            cursor: "pointer",
            fontSize: "1.6rem",
            lineHeight: 1,
            padding: 2,
          }}
          onClick={() => refresh()}
          title="รีเฟรชข้อมูลทั้งหมด"
        >
          🔄
        </button>
      </div>

      {exportOpen && guild && (
        <ScheduleExportModal
          guild={guild}
          onClose={() => setExportOpen(false)}
        />
      )}

      {editOpen && (
        <EditGuildModal
          guildId={header.id}
          canDelete={mounted && identity.isAdmin}
          onDelete={() => {
            setEditOpen(false);
            setDeleteError("");
            setDeleteOpen(true);
          }}
          onClose={() => setEditOpen(false)}
          onSaved={refresh}
        />
      )}

      <ConfirmModal
        open={deleteOpen}
        title="ลบกิลด์"
        message={`ลบกิลด์ "${guild?.name ?? header.name}" ถาวร? สมาชิก ตารางบอส และปาร์ตี้ทั้งหมดจะหายไปด้วย`}
        confirmLabel="ลบกิลด์"
        confirmClass="btn-red"
        busy={deleting}
        error={deleteError}
        onConfirm={doDelete}
        onCancel={() => setDeleteOpen(false)}
      />

      {error && <div className="panel mb-4 p-4 text-red">⚠ {error}</div>}

      {!guild ? (
        <div className="panel p-8 text-center text-ink-soft">
          <span className="blink">โหลดรายชื่อ...</span>
        </div>
      ) : (
        <GuildContext.Provider
          value={{ guild, canManage, canContribute, refresh }}
        >
          {children}
        </GuildContext.Provider>
      )}
    </div>
  );
}
