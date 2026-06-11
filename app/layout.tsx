import type { Metadata } from "next";
import { Mitr, Itim } from "next/font/google";
import "./globals.css";
import { LoadingOverlay } from "@/components/LoadingOverlay";

// ฟอนต์หัวเรื่อง/ปุ่ม — กลม หนา สไตล์ Maple, รองรับไทย
const mitr = Mitr({
  variable: "--font-mitr",
  weight: ["400", "500", "600", "700"],
  subsets: ["thai", "latin"],
});

// ฟอนต์เนื้อหา — กลมน่ารัก อ่านง่าย รองรับไทย
const itim = Itim({
  variable: "--font-itim",
  weight: "400",
  subsets: ["thai", "latin"],
});

export const metadata: Metadata = {
  title: "GUILD MANAGER — Maplestory M",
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
      className={`${mitr.variable} ${itim.variable}`}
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
