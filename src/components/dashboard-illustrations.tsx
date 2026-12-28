import { Scissors } from "lucide-react";
import { cn } from "@/lib/utils";

/* ภาพประกอบแบน ๆ โทนชมพูของหน้าแดชบอร์ด — เส้นขอบบานเย็นเข้ม พื้นชมพูหลายระดับ ตามมอค */
const INK = "#A3245C";
const PINK = "#F06A9C";
const PINK_LIGHT = "#F8BBD0";
const PINK_PALE = "#FFE6EF";

type SvgProps = { className?: string };

/** ลายอุ้งเท้า (เติมสีตาม currentColor) */
export function PawPrint({ className }: SvgProps) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden>
      <ellipse cx="12" cy="16.2" rx="6" ry="5" />
      <ellipse cx="4.6" cy="9.6" rx="2.3" ry="3" transform="rotate(-18 4.6 9.6)" />
      <ellipse cx="9.6" cy="5.2" rx="2.1" ry="2.8" transform="rotate(-6 9.6 5.2)" />
      <ellipse cx="14.4" cy="5.2" rx="2.1" ry="2.8" transform="rotate(6 14.4 5.2)" />
      <ellipse cx="19.4" cy="9.6" rx="2.3" ry="3" transform="rotate(18 19.4 9.6)" />
    </svg>
  );
}

/** ดาวประกาย 4 แฉก */
export function Sparkle({ className }: SvgProps) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden>
      <path d="M12 1.5 L14.2 9.8 L22.5 12 L14.2 14.2 L12 22.5 L9.8 14.2 L1.5 12 L9.8 9.8 Z" />
    </svg>
  );
}

/** ขีดเส้นประกายสองขีดตรงมุมการ์ด */
export function AccentStrokes({ className }: SvgProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="3"
      strokeLinecap="round"
      className={className}
      aria-hidden
    >
      <path d="M13 3 L15.5 10" />
      <path d="M3 9.5 L10 12.5" />
    </svg>
  );
}

/** เตียงชมพู — การ์ดเช็คอินวันนี้ */
export function BedIllustration({ className }: SvgProps) {
  return (
    <svg viewBox="0 0 140 92" className={className} aria-hidden>
      <g stroke={INK} strokeWidth="3.2" strokeLinejoin="round">
        <rect x="8" y="10" width="28" height="66" rx="8" fill={PINK} />
        <rect x="8" y="48" width="124" height="22" rx="6" fill={PINK} />
        <rect x="40" y="31" width="30" height="17" rx="7" fill={PINK_PALE} />
        <path d="M72 34 H120 a12 12 0 0 1 12 12 V54 H72 Z" fill={PINK_LIGHT} />
      </g>
      <rect x="12" y="68" width="9" height="16" rx="3" fill={INK} />
      <rect x="119" y="68" width="9" height="16" rx="3" fill={INK} />
    </svg>
  );
}

/** ประตูชมพูมีน้องหมาโผล่หน้า — การ์ดเช็คเอ้าท์วันนี้ */
export function DoorDogIllustration({ className }: SvgProps) {
  return (
    <div className={cn("relative", className)} aria-hidden>
      <svg viewBox="0 0 112 96" className="absolute inset-0 h-full w-full">
        <g stroke={INK} strokeWidth="3.2" strokeLinejoin="round">
          <rect x="16" y="4" width="58" height="86" rx="3" fill={PINK_PALE} />
          <path d="M16 4 L42 10 V94 L16 90 Z" fill={PINK} />
        </g>
        <circle cx="36" cy="52" r="2.6" fill={INK} />
        <path d="M4 92 H108" stroke={INK} strokeWidth="3.2" strokeLinecap="round" />
      </svg>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/images/dashboard-dog-head.webp"
        alt=""
        className="absolute right-0 bottom-[6%] w-[58%]"
      />
    </div>
  );
}

/** เตียง + ป้ายบวก — ทางลัดจองโรงแรม */
export function QuickBedIcon({ className }: SvgProps) {
  return (
    <svg viewBox="0 0 96 64" className={className} aria-hidden>
      <g stroke={INK} strokeWidth="3.2" strokeLinejoin="round">
        <rect x="4" y="8" width="16" height="44" rx="5" fill={PINK} />
        <rect x="4" y="32" width="88" height="16" rx="5" fill={PINK} />
        <rect x="23" y="20" width="22" height="12" rx="5" fill={PINK_PALE} />
        <path d="M47 22 H84 a8 8 0 0 1 8 8 V36 H47 Z" fill={PINK_LIGHT} />
      </g>
      <rect x="7" y="46" width="7" height="12" rx="2.5" fill={INK} />
      <rect x="82" y="46" width="7" height="12" rx="2.5" fill={INK} />
      <circle cx="64" cy="20" r="10" fill="white" stroke={INK} strokeWidth="3" />
      <path d="M64 15 V25 M59 20 H69" stroke={INK} strokeWidth="3" strokeLinecap="round" />
    </svg>
  );
}

/** กรรไกร + อุ้งเท้า — ทางลัดจองอาบน้ำ/กรุมมิ่ง */
export function QuickScissorsIcon({ className }: SvgProps) {
  return (
    <div className={cn("relative", className)} aria-hidden>
      <Scissors className="absolute top-0 left-0 h-[88%] w-[64%]" color={INK} strokeWidth={2.4} />
      <PawPrint className="absolute top-[4%] right-0 h-[46%] w-[34%] text-[#A3245C]" />
    </div>
  );
}

/** ถุงช้อปปิ้งมีอุ้งเท้า — ทางลัดคาเฟ่สัตว์ */
export function QuickBagIcon({ className }: SvgProps) {
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden>
      <path
        d="M23 23 V17 a9 9 0 0 1 18 0 V23"
        fill="none"
        stroke={INK}
        strokeWidth="3.2"
        strokeLinecap="round"
      />
      <path
        d="M11 23 H53 L50 56 a4 4 0 0 1 -4 3.6 H18 a4 4 0 0 1 -4 -3.6 Z"
        fill={PINK}
        stroke={INK}
        strokeWidth="3.2"
        strokeLinejoin="round"
      />
      <g fill="white" transform="translate(32 41) scale(1.25)">
        <ellipse cx="0" cy="3" rx="4.2" ry="3.6" />
        <ellipse cx="-4.6" cy="-2.2" rx="1.6" ry="2" />
        <ellipse cx="-1.6" cy="-4.8" rx="1.5" ry="1.9" />
        <ellipse cx="1.6" cy="-4.8" rx="1.5" ry="1.9" />
        <ellipse cx="4.6" cy="-2.2" rx="1.6" ry="2" />
      </g>
    </svg>
  );
}

/** รถแท็กซี่มีอุ้งเท้า — ทางลัดจองเพ็ทแท็กซี่ */
export function QuickCarIcon({ className }: SvgProps) {
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden>
      <rect x="25" y="5" width="14" height="7" rx="2.5" fill="white" stroke={INK} strokeWidth="3" />
      <path
        d="M14 29 L19 17 a4 4 0 0 1 3.7 -2.5 H41.3 a4 4 0 0 1 3.7 2.5 L50 29"
        fill={PINK_PALE}
        stroke={INK}
        strokeWidth="3.2"
        strokeLinejoin="round"
      />
      <rect x="10" y="48" width="9" height="10" rx="2.5" fill={INK} />
      <rect x="45" y="48" width="9" height="10" rx="2.5" fill={INK} />
      <rect x="5" y="28" width="54" height="24" rx="7" fill={PINK} stroke={INK} strokeWidth="3.2" strokeLinejoin="round" />
      <circle cx="14.5" cy="38.5" r="4" fill="white" stroke={INK} strokeWidth="2.6" />
      <circle cx="49.5" cy="38.5" r="4" fill="white" stroke={INK} strokeWidth="2.6" />
      <g fill="white" transform="translate(32 40.5) scale(1.05)">
        <ellipse cx="0" cy="3" rx="4.2" ry="3.6" />
        <ellipse cx="-4.6" cy="-2.2" rx="1.6" ry="2" />
        <ellipse cx="-1.6" cy="-4.8" rx="1.5" ry="1.9" />
        <ellipse cx="1.6" cy="-4.8" rx="1.5" ry="1.9" />
        <ellipse cx="4.6" cy="-2.2" rx="1.6" ry="2" />
      </g>
    </svg>
  );
}

/** แก้วกาแฟมีอุ้งเท้า — ทางลัดคาเฟ่และเพ็ทช็อป */
export function QuickCupIcon({ className }: SvgProps) {
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden>
      <g fill="none" stroke={INK} strokeWidth="3" strokeLinecap="round">
        <path d="M24 16 q-4 -4 0 -9" />
        <path d="M33 16 q-4 -4 0 -9" />
      </g>
      <path
        d="M46 28 h4 a7 7 0 0 1 0 14 h-6"
        fill="none"
        stroke={INK}
        strokeWidth="3.2"
        strokeLinecap="round"
      />
      <path
        d="M10 22 H47 V36 a15 15 0 0 1 -15 15 H25 a15 15 0 0 1 -15 -15 Z"
        fill="white"
        stroke={INK}
        strokeWidth="3.2"
        strokeLinejoin="round"
      />
      <path d="M6 56 H52" stroke={INK} strokeWidth="3.2" strokeLinecap="round" />
      <g fill={INK} transform="translate(28.5 36) scale(1.1)">
        <ellipse cx="0" cy="3" rx="4.2" ry="3.6" />
        <ellipse cx="-4.6" cy="-2.2" rx="1.6" ry="2" />
        <ellipse cx="-1.6" cy="-4.8" rx="1.5" ry="1.9" />
        <ellipse cx="1.6" cy="-4.8" rx="1.5" ry="1.9" />
        <ellipse cx="4.6" cy="-2.2" rx="1.6" ry="2" />
      </g>
    </svg>
  );
}
