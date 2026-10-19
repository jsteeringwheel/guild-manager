"use client";

import type { ReactNode } from "react";
import { createPortal } from "react-dom";

// modal ยืนยัน (แทน confirm()/alert() ของ browser) — ธีม Maple
// portal ออก document.body เสมอ: ถ้าวางใน element ที่มี filter (เช่น การ์ดตารางที่เคลียร์หมด
// = grayscale) position:fixed จะอิงกล่องนั้นแทน viewport → modal เพี้ยน/โดนทำเทาไปด้วย
export function ConfirmModal({
  open,
  title,
  message,
  confirmLabel = "ยืนยัน",
  confirmClass = "btn-red",
  busy = false,
  confirmDisabled = false,
  error = "",
  onConfirm,
  onCancel,
}: {
  open: boolean;
  title: string;
  message: ReactNode;
  confirmLabel?: string;
  confirmClass?: string;
  busy?: boolean;
  confirmDisabled?: boolean;
  error?: string;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  if (!open || typeof document === "undefined") return null;
  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ background: "rgba(0,0,0,0.6)" }}
      onClick={busy ? undefined : onCancel}
    >
      <div
        className="panel w-full max-w-sm p-5"
        onClick={(e) => e.stopPropagation()}
      >
        <h3 className="mb-2 text-orange">{title}</h3>
        <div
          className="mb-4 text-ink-soft"
          style={{ fontSize: 17, whiteSpace: "pre-line" }}
        >
          {message}
        </div>
        {error && (
          <p className="mb-3 text-red" style={{ fontSize: 16 }}>
            ⚠ {error}
          </p>
        )}
        <div className="flex justify-end gap-2">
          <button
            className="btn-pixel btn-ghost"
            onClick={onCancel}
            disabled={busy}
          >
            ยกเลิก
          </button>
          <button
            className={`btn-pixel ${confirmClass}`}
            onClick={onConfirm}
            disabled={busy || confirmDisabled}
          >
            {busy ? "..." : confirmLabel}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
