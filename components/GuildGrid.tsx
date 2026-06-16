"use client";

import Link from "next/link";
import { useState } from "react";
import type { GuildCard } from "@/lib/serialize";
import { useIdentity, useMounted } from "@/lib/identity";
import { CreateGuildModal } from "./CreateGuildModal";
import { Emblem } from "./Emblem";

export function GuildGrid({ guilds }: { guilds: GuildCard[] }) {
  const [creating, setCreating] = useState(false);
  const { identity, canView } = useIdentity();
  const mounted = useMounted();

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

      {guilds.length === 0 ? (
        <div className="panel p-8 text-center">
          <p className="text-ink-soft" style={{ fontSize: 18 }}>
            ยังไม่มีห้องกิลด์ — เป็นคนแรกที่สร้างเลย!
          </p>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {guilds.map((g) => {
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
