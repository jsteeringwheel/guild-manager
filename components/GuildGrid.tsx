"use client";

import Link from "next/link";
import { useState } from "react";
import type { GuildCard } from "@/lib/serialize";
import { useIdentity, useMounted } from "@/lib/identity";
import { reorderGuilds } from "@/lib/api";
import { CreateGuildModal } from "./CreateGuildModal";
import { Emblem } from "./Emblem";

export function GuildGrid({ guilds }: { guilds: GuildCard[] }) {
  const [creating, setCreating] = useState(false);
  const { identity, canView } = useIdentity();
  const mounted = useMounted();

  // สำเนาลำดับฝั่ง client เพื่อให้ admin จัดแล้วเห็นทันที (re-sync เมื่อ list จากเซิร์ฟเวอร์เปลี่ยน)
  const [items, setItems] = useState(guilds);
  const [sig, setSig] = useState(guilds.map((g) => g.id).join(","));
  const nextSig = guilds.map((g) => g.id).join(",");
  if (nextSig !== sig) {
    setSig(nextSig);
    setItems(guilds);
  }

  const canReorder = mounted && identity.isAdmin && items.length > 1;

  function moveGuild(index: number, dir: -1 | 1) {
    const j = index + dir;
    if (j < 0 || j >= items.length) return;
    const next = [...items];
    [next[index], next[j]] = [next[j], next[index]];
    setItems(next);
    // persist (optimistic) — ถ้าพลาดจะ re-sync ตอนโหลดหน้าใหม่
    reorderGuilds(next.map((g) => g.id)).catch(() => {});
  }

  return (
    <div>
      <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-onbg">เลือกห้องกิลด์</h1>
          <p className="text-onbg mt-2" style={{ fontSize: 17 }}>
            เลือกห้องเพื่อดูรายชื่อ &amp; ปาร์ตี้ลงบอส — หรือสร้างห้องของคุณเอง
          </p>
        </div>
        <button className="btn-pixel btn-green" onClick={() => setCreating(true)}>
          + สร้างกิลด์
        </button>
      </div>

      {canReorder && (
        <p className="text-onbg mb-3" style={{ fontSize: 15 }}>
          ★ โหมด admin — ใช้ปุ่ม ◀ ▶ บนการ์ดเพื่อจัดลำดับรายชื่อกิลด์
        </p>
      )}

      {items.length === 0 ? (
        <div className="panel p-8 text-center">
          <p className="text-ink-soft" style={{ fontSize: 18 }}>
            ยังไม่มีห้องกิลด์ — เป็นคนแรกที่สร้างเลย!
          </p>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {items.map((g, index) => {
            const mine = mounted && Boolean(identity.leaderKeys[g.id]);
            const unlocked = mounted && canView(g.id);
            return (
              <Link
                key={g.id}
                href={`/guild/${g.id}`}
                className="panel block p-4 no-underline transition-transform hover:-translate-y-1"
                style={{ color: "var(--ink)" }}
              >
                <div className="flex items-start gap-3">
                  <div
                    className="panel-inset flex items-center justify-center overflow-hidden"
                    style={{ width: 56, height: 56 }}
                  >
                    <Emblem value={g.emblem} size={56} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <h3 className="truncate text-ink">
                        {g.name}
                      </h3>
                    </div>
                    <div className="mt-2 flex flex-wrap gap-1">
                      {g.world && (
                        <span
                          className="badge"
                          style={{ background: "var(--purple)", color: "#fff" }}
                        >
                          {g.world}
                        </span>
                      )}
                      {mine && (
                        <span
                          className="badge"
                          style={{ background: "var(--gold)" }}
                        >
                          ★ ของฉัน
                        </span>
                      )}
                    </div>
                  </div>
                  {canReorder && (
                    <div className="flex shrink-0 flex-col gap-1">
                      <button
                        className="btn-pixel btn-ghost"
                        style={{ padding: "2px 8px", fontSize: 14 }}
                        title="เลื่อนขึ้นก่อน"
                        disabled={index === 0}
                        onClick={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          moveGuild(index, -1);
                        }}
                      >
                        ◀
                      </button>
                      <button
                        className="btn-pixel btn-ghost"
                        style={{ padding: "2px 8px", fontSize: 14 }}
                        title="เลื่อนลงถัดไป"
                        disabled={index === items.length - 1}
                        onClick={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          moveGuild(index, 1);
                        }}
                      >
                        ▶
                      </button>
                    </div>
                  )}
                </div>

                <hr className="divider my-3" />

                <div
                  className="flex items-center justify-between text-ink-soft"
                  style={{ fontSize: 16 }}
                >
                  <span>👥 {g.memberCount} คน</span>
                  <span>⚔️ {g.activityCount} ตารางบอส</span>
                  <span style={{ color: unlocked ? "var(--green)" : "var(--orange-deep)" }}>
                    {unlocked ? "เข้าได้" : "🔒 ใส่รหัส"}
                  </span>
                </div>
              </Link>
            );
          })}
        </div>
      )}

      {creating && <CreateGuildModal onClose={() => setCreating(false)} />}
    </div>
  );
}
