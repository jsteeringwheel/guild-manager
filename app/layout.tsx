import type { Metadata } from "next";
import { Kanit } from "next/font/google";
import localFont from "next/font/local";
import "./globals.css";
import { LoadingOverlay } from "@/components/LoadingOverlay";

// ฟอนต์ Maplestory ของ Nexon — ใช้กับอังกฤษ/ตัวเลข (ไม่มีตัวอักษรไทย ไทยจะตกไปใช้ Kanit)
// ใช้ไฟล์ต้นฉบับตามที่ Nexon แจก ห้ามดัดแปลง/ตัด subset
const maple = localFont({
  variable: "--font-maple",
  src: [
    { path: "./fonts/Maplestory_Light.woff2", weight: "300 400" },
    { path: "./fonts/Maplestory_Bold.woff2", weight: "500 900" },
  ],
  // ปิด fallback อัตโนมัติ (Arial) ไม่งั้นบางเครื่องแสดงไทยด้วย Arial ก่อนถึง Kanit
  adjustFontFallback: false,
});

// ฟอนต์ไทย — ตัวเดียวกับเว็บทางการ Maplestory M ไทย
const kanit = Kanit({
  variable: "--font-kanit",
  weight: ["400", "500", "600", "700"],
  subsets: ["thai", "latin"],
});

export const metadata: Metadata = {
  title: "กิลด์บอร์ด — Maplestory M",
  description: "จัดการรายชื่อกิลด์ Maplestory M",
};

// ตั้งธีมก่อน React hydrate เพื่อไม่ให้จอกระพริบ (อ่านจาก localStorage หรือระบบ)
const themeInit = `(function(){try{var t=localStorage.getItem('gm.theme');if(t!=='dark'&&t!=='light'){t=matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light';}document.documentElement.dataset.theme=t;}catch(e){document.documentElement.dataset.theme='light';}})();`;

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="th"
      className={`${maple.variable} ${kanit.variable}`}
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeInit }} />
      </head>
      <body className="min-h-full">
        {children}
        <LoadingOverlay />
      </body>
    </html>
  );
}
