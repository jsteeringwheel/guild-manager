"use client";
/* eslint-disable @next/next/no-img-element */

import { useCallback, useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { deletePartyImage, uploadPartyImage } from "@/lib/api";
import { BOSS_ICON } from "@/lib/game";
import { shrinkForUpload } from "@/lib/image";
import { ConfirmModal } from "./ConfirmModal";

export type PartyImg = { id: string; partyNo: number; boss: string; url: string };

const MAX_IMG_PER_BOSS = 4; // แนบรูปสถิติได้ไม่เกิน 4 รูปต่อบอส/ปาร์ตี้ (sync กับ backend)

// รูปสถิติแนบใต้ปาร์ตี้ — หัวข้อ + ไอคอนบอสตามกิจกรรม → คลิกเปิด dialog ดู/แนบ/ลบ
// canManage ที่นี่ = "สิทธิ์แก้รูป" รับค่า canContribute (หัวกิลด์/admin/ผู้ชม) — ผู้ชมแนบ/ลบได้
export function PartyImages({
  guildId,
  activityId,
  partyNo,
  partyLabel,
  bosses,
  images,
  canManage,
  onUploaded,
  onDeleted,
}: {
  guildId: string;
  activityId: string;
  partyNo: number; // partyNo จริงใน DB (ใช้ยิง API)
  partyLabel: number; // เลขที่ผู้ใช้เห็น (ลำดับตามเวลา)
  bosses: string[];
  images: PartyImg[];
  canManage: boolean;
  onUploaded: (im: PartyImg) => void;
  onDeleted: (imgId: string) => void;
}) {
  const [busyBoss, setBusyBoss] = useState<string | null>(null);
  const [err, setErr] = useState("");
  const [lightbox, setLightbox] = useState<string | null>(null);
  const [confirmDelId, setConfirmDelId] = useState<string | null>(null);
  const [openBoss, setOpenBoss] = useState<string | null>(null); // dialog ดูสถิติของบอส

  // ESC ปิด overlay ทีละชั้น (บนสุดก่อน): ยืนยันลบ → ดูรูปเต็ม → dialog สถิติ
  useEffect(() => {
    if (!openBoss && !lightbox && !confirmDelId) return;
    function onKey(e: KeyboardEvent) {
      if (e.key !== "Escape") return;
      if (confirmDelId) setConfirmDelId(null);
      else if (lightbox) setLightbox(null);
      else if (openBoss) setOpenBoss(null);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [openBoss, lightbox, confirmDelId]);

  const handleFile = useCallback(
    async (boss: string, file: File | undefined) => {
      if (!file) return;
      setBusyBoss(boss);
      setErr("");
      try {
        // ย่อก่อนส่ง — Vercel ตัด body เกิน 4.5MB (รูปจากกล้องมือถือมักเกิน)
        const small = await shrinkForUpload(file);
        const { image } = await uploadPartyImage(
          guildId,
          activityId,
          small,
          partyNo,
          boss,
        );
        onUploaded(image);
      } catch (e) {
        setErr(e instanceof Error ? e.message : "อัปโหลดไม่สำเร็จ");
      } finally {
        setBusyBoss(null);
      }
    },
    [guildId, activityId, partyNo, onUploaded],
  );

  // วางรูปจาก clipboard (Ctrl+V) ตอนเปิด dialog สถิติ → อัปโหลดเข้าบอสนั้นทันที
  // (ครบเพดานแล้วไม่ส่ง — backend ตอบเกินเพดานได้เฉพาะตอนมีคนอื่นแนบก่อน = ข้อมูลเปลี่ยน)
  useEffect(() => {
    if (!openBoss || !canManage) return;
    const boss = openBoss;
    function onPaste(e: ClipboardEvent) {
      const items = e.clipboardData?.items;
      if (!items) return;
      const imgItem = Array.from(items).find((it) =>
        it.type.startsWith("image/"),
      );
      const file = imgItem?.getAsFile();
      if (!file) return;
      e.preventDefault();
      if (images.filter((im) => im.boss === boss).length >= MAX_IMG_PER_BOSS) {
        setErr(`แนบได้ไม่เกิน ${MAX_IMG_PER_BOSS} รูปต่อบอส`);
        return;
      }
      handleFile(boss, file);
    }
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  }, [openBoss, canManage, handleFile, images]);

  if (bosses.length === 0) return null; // ไม่มีบอสให้ tag

  async function handleDelete(imgId: string) {
    setErr("");
    try {
      await deletePartyImage(guildId, activityId, imgId);
      onDeleted(imgId);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "ลบไม่สำเร็จ");
    }
  }

  // ผู้ชม: โชว์เฉพาะบอสที่มีรูป · ผู้จัดการ: โชว์ทุกบอสเพื่อให้แนบได้
  const shownBosses = canManage
    ? bosses
    : bosses.filter((b) => images.some((im) => im.boss === b));
  if (shownBosses.length === 0) return null;

  const dialogImgs = openBoss
    ? images.filter((im) => im.boss === openBoss)
    : [];

  return (
    <div className="mt-2">
      {/* หัวข้อ + แถวไอคอนบอสตามกิจกรรม */}
      <div
        className="mb-1 flex items-center gap-1 text-ink-soft"
        style={{ fontSize: 13 }}
      >
        📊 {canManage ? "อัปโหลดสถิติ" : "สถิติบอส"}
      </div>
      <div className="flex flex-wrap gap-1">
        {shownBosses.map((boss) => {
          const count = images.filter((im) => im.boss === boss).length;
          return (
            <button
              key={boss}
              className="flex items-center gap-1"
              style={{
                background: "var(--paper-2)",
                border: "2px solid var(--wood-soft)",
                borderRadius: 10,
                padding: "3px 8px",
                cursor: "pointer",
              }}
              title={`ดูสถิติ ${boss}`}
              onClick={(e) => {
                e.stopPropagation();
                setErr("");
                setOpenBoss(boss);
              }}
            >
              {BOSS_ICON[boss] && (
                <img
                  src={BOSS_ICON[boss]}
                  alt=""
                  style={{ width: 22, height: 22, borderRadius: 5 }}
                />
              )}
              <span style={{ fontSize: 13, color: "var(--ink)" }}>{boss}</span>
              <span
                className="badge"
                style={{
                  background: count ? "var(--orange)" : "var(--paper-3)",
                  color: count ? "#fff" : "var(--ink-soft)",
                  padding: "0 6px",
                }}
              >
                {count}
              </span>
            </button>
          );
        })}
      </div>

      {/* overlay ทั้งหมด portal ออก document.body — กัน party ที่ "เคลียร์แล้ว"
          (filter: grayscale) ดึง position:fixed มาอิง box ตัวเองแทน viewport */}
      {(openBoss || lightbox || confirmDelId) &&
        createPortal(
          <>
            {/* dialog ดูภาพสถิติของบอสที่เลือก */}
            {openBoss && (
              <div
                className="fixed inset-0 z-50 flex items-center justify-center p-4"
                style={{ background: "rgba(0,0,0,0.6)" }}
                onClick={() => setOpenBoss(null)}
              >
                <div
                  className="panel max-h-[88vh] w-full max-w-md overflow-y-auto p-5"
                  onClick={(e) => e.stopPropagation()}
                >
                  <div className="flex items-center justify-between gap-2">
                    <h3
                      className="flex items-center gap-2 text-orange"
                      style={{ margin: 0 }}
                    >
                      {BOSS_ICON[openBoss] && (
                        <img
                          src={BOSS_ICON[openBoss]}
                          alt=""
                          style={{ width: 28, height: 28, borderRadius: 6 }}
                        />
                      )}
                      {openBoss}
                    </h3>
                    <button
                      className="btn-pixel btn-ghost"
                      style={{ padding: "2px 10px" }}
                      onClick={() => setOpenBoss(null)}
                    >
                      ✕
                    </button>
                  </div>
                  <p className="mt-1 text-ink-soft" style={{ fontSize: 14 }}>
                    ปาร์ตี้ {partyLabel} · {dialogImgs.length}/{MAX_IMG_PER_BOSS}{" "}
                    รูป
                  </p>
                  {canManage && dialogImgs.length < MAX_IMG_PER_BOSS && (
                    <p className="text-ink-soft" style={{ fontSize: 13 }}>
                      💡 แคปรูปแล้วกด Ctrl+V วางได้เลย
                    </p>
                  )}
                  <hr className="divider my-3" />

                  {err && (
                    <p className="mb-2 text-red" style={{ fontSize: 14 }}>
                      ⚠ {err}
                    </p>
                  )}

                  <div className="flex flex-wrap gap-2">
                    {dialogImgs.map((im) => (
                      <div
                        key={im.id}
                        style={{ position: "relative", width: 90, height: 90 }}
                      >
                        <img
                          src={im.url}
                          alt={openBoss}
                          onClick={() => setLightbox(im.url)}
                          style={{
                            width: 90,
                            height: 90,
                            objectFit: "cover",
                            borderRadius: 8,
                            cursor: "pointer",
                            border: "1px solid var(--wood-soft)",
                          }}
                        />
                        {canManage && (
                          <button
                            className="badge"
                            style={{
                              position: "absolute",
                              top: -6,
                              right: -6,
                              cursor: "pointer",
                              background: "var(--red)",
                              color: "#fff",
                              padding: "0 6px",
                            }}
                            title="ลบรูป"
                            onClick={() => setConfirmDelId(im.id)}
                          >
                            ✕
                          </button>
                        )}
                      </div>
                    ))}
                    {canManage && dialogImgs.length < MAX_IMG_PER_BOSS && (
                      <label
                        className="slot slot--clickable"
                        style={{
                          width: 90,
                          height: 90,
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                          fontSize: 26,
                          cursor: "pointer",
                        }}
                        title="แนบรูปสถิติ"
                      >
                        {busyBoss === openBoss ? "…" : "＋"}
                        <input
                          type="file"
                          accept="image/*"
                          hidden
                          disabled={busyBoss === openBoss}
                          onChange={(e) => {
                            handleFile(openBoss, e.target.files?.[0]);
                            e.target.value = "";
                          }}
                        />
                      </label>
                    )}
                    {dialogImgs.length === 0 && !canManage && (
                      <p className="text-ink-soft" style={{ fontSize: 14 }}>
                        ยังไม่มีรูปสถิติ
                      </p>
                    )}
                  </div>
                </div>
              </div>
            )}

            {lightbox && (
              <div
                className="fixed inset-0 z-50 flex items-center justify-center p-4"
                style={{ background: "rgba(0,0,0,0.85)" }}
                onClick={() => setLightbox(null)}
              >
                <img
                  src={lightbox}
                  alt=""
                  style={{
                    maxWidth: "100%",
                    maxHeight: "90vh",
                    borderRadius: 8,
                  }}
                />
              </div>
            )}
            <ConfirmModal
              open={!!confirmDelId}
              title="ลบรูป"
              message="เอารูปนี้ออกจากการแสดงผล?"
              confirmLabel="ลบ"
              onConfirm={() => {
                if (confirmDelId) handleDelete(confirmDelId);
                setConfirmDelId(null);
              }}
              onCancel={() => setConfirmDelId(null)}
            />
          </>,
          document.body,
        )}
    </div>
  );
}
