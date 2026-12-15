"use client";

import { useEffect } from "react";

/** ตามธีมมืด/สว่างของเครื่อง และเปลี่ยนตามเมื่อผู้ใช้สลับธีมเครื่องระหว่างใช้งาน
 *  ไม่ใช้ <script> เพราะ React 19 เตือน error ทุกครั้งที่เจอแท็ก script ในต้นไม้คอมโพเนนต์ */
export function ThemeSync() {
  useEffect(() => {
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const apply = () => {
      const root = document.documentElement;
      root.classList.toggle("dark", media.matches);
      root.style.colorScheme = media.matches ? "dark" : "light";
    };
    apply();
    media.addEventListener("change", apply);
    return () => media.removeEventListener("change", apply);
  }, []);
  return null;
}
