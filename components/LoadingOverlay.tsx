"use client";

import { useSyncExternalStore } from "react";
import { isLoading, subscribeLoading } from "@/lib/loading";

// ม่านมืด + สปินเนอร์ทั้งจอ ระหว่างมี API ทำงาน
export function LoadingOverlay() {
  const loading = useSyncExternalStore(
    subscribeLoading,
    isLoading,
    () => false, // ฝั่ง server ไม่โหลด
  );

  return (
    <div className={`loading-overlay${loading ? " is-on" : ""}`} aria-hidden={!loading}>
      <div className="loading-box">
        <span className="loading-spinner" />
        <span className="loading-text">กำลังโหลด...</span>
      </div>
    </div>
  );
}
