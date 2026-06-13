"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { deleteGuild, fetchGuild } from "@/lib/api";
import { useIdentity, useMounted } from "@/lib/identity";
import type { GuildDetail } from "@/lib/serialize";
import { AccessGate } from "./AccessGate";
import { RosterPanel } from "./RosterPanel";
import { ActivityBoard } from "./ActivityBoard";
import { Emblem } from "./Emblem";
import { EditGuildModal } from "./EditGuildModal";
import { ConfirmModal } from "./ConfirmModal";

type Header = {
  id: string;
  name: string;
  tag: string | null;
  world: string | null;
  emblem: string;
  memberCount: number;
  activityCount: number;
};

export function GuildRoom({ header }: { header: Header }) {
  const mounted = useMounted();
  const router = useRouter();
  const { identity, canView, isLeaderOf } = useIdentity();
  const [guild, setGuild] = useState<GuildDetail | null>(null);
  const [error, setError] = useState("");
  const [editOpen, setEditOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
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
      {/* แถบชื่อกิลด์ — ล็อคไว้บนสุดตลอด (sticky) */}
      <div
        className="sticky top-0 z-30 mb-5 flex flex-wrap items-center gap-2 rounded-xl border-2 border-wood px-3 py-2 sm:gap-3"
        style={{
          background: "var(--paper)",
          boxShadow: "0 3px 14px rgba(0,0,0,0.28)",
        }}
      >
        <Link
          href="/"
          className="text-ink no-underline"
          title="กิลด์ทั้งหมด"
          style={{ fontSize: 22, lineHeight: 1 }}
        >
          ←
        </Link>
        <div
          className="panel-inset flex shrink-0 items-center justify-center overflow-hidden"
          style={{ width: 40, height: 40 }}
        >
          <Emblem value={guild?.emblem ?? header.emblem} size={40} />
        </div>
        <h1
          className="min-w-0 truncate text-orange"
          style={{ fontSize: "1.4rem" }}
        >
          {guild?.name ?? header.name}
        </h1>
        {(guild?.world ?? header.world) && (
          <span
            className="badge hidden shrink-0 sm:inline-block"
            style={{ background: "var(--purple)", color: "#fff" }}
          >
            {guild?.world ?? header.world}
          </span>
        )}
        <span
          className="badge shrink-0"
          style={{ background: "var(--green)", color: "#fff" }}
        >
          👥 {guild?.members.length ?? header.memberCount}
        </span>

        <div className="ml-auto flex shrink-0 items-center gap-2">
          {canManage && (
            <button
              className="btn-pixel btn-ghost"
              style={{ padding: "6px 10px", fontSize: "0.85rem" }}
              onClick={() => setEditOpen(true)}
              title="แก้ไขกิลด์"
            >
              ⚙<span className="hidden sm:inline"> แก้ไขกิลด์</span>
            </button>
          )}
          {canManage ? (
            <span
              className="badge hidden shrink-0 sm:inline-block"
              style={{ background: "var(--gold)" }}
            >
              {identity.isAdmin && !isLeaderOf(header.id) ? "★ ADMIN" : "👑 หัวกิลด์"}
            </span>
          ) : (
            <span
              className="badge hidden shrink-0 sm:inline-block"
              style={{ background: "var(--teal)" }}
            >
              ลูกกิลด์
            </span>
          )}
        </div>
      </div>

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
        message={`ลบกิลด์ "${guild?.name ?? header.name}" ถาวร? สมาชิก กิจกรรม และปาร์ตี้ทั้งหมดจะหายไปด้วย`}
        confirmLabel="ลบกิลด์"
        confirmClass="btn-red"
        busy={deleting}
        error={deleteError}
        onConfirm={doDelete}
        onCancel={() => setDeleteOpen(false)}
      />

      {error && (
        <div className="panel mb-4 p-4 text-red">⚠ {error}</div>
      )}

      {!guild ? (
        <div className="panel p-8 text-center text-ink-soft">
          <span className="blink">โหลดรายชื่อ...</span>
        </div>
      ) : (
        <div className="flex flex-col gap-5">
          <ActivityBoard
            guild={guild}
            canManage={canManage}
            onChanged={refresh}
          />
          <RosterPanel
            guild={guild}
            canManage={canManage}
            onChanged={refresh}
          />
        </div>
      )}
    </div>
  );
}
