import { cn } from "@/lib/utils";

function Paw({ x, y, scale, rotate = 0 }: { x: number; y: number; scale: number; rotate?: number }) {
  return (
    <g transform={`translate(${x} ${y}) rotate(${rotate}) scale(${scale})`}>
      <ellipse cx="0" cy="3" rx="4.2" ry="3.6" />
      <ellipse cx="-4.6" cy="-2.2" rx="1.6" ry="2" />
      <ellipse cx="-1.6" cy="-4.8" rx="1.5" ry="1.9" />
      <ellipse cx="1.6" cy="-4.8" rx="1.5" ry="1.9" />
      <ellipse cx="4.6" cy="-2.2" rx="1.6" ry="2" />
    </g>
  );
}

/**
 * โลโก้ Pawsome Space ตามมอค — บ้านมีหลังคาเส้นหนาแยกจากตัวบ้าน หัวใจขาวตรงกลาง อุ้งเท้าเล็กด้านซ้าย
 * viewBox จัดให้กลุ่ม (อุ้งเท้า+บ้าน) อยู่กึ่งกลาง ไอคอนจึงตรงกลางเหนือชื่อร้านพอดี
 */
export function BrandLogo({ tagline, className }: { tagline?: string; className?: string }) {
  return (
    <div className={cn("flex flex-col items-center text-center", className)}>
      <svg viewBox="8 6 100 68" className="h-[3.7rem] w-auto text-primary" aria-hidden>
        <g fill="currentColor" opacity="0.8">
          <Paw x={30} y={51} scale={1.15} rotate={-22} />
          <Paw x={37} y={30} scale={0.8} rotate={-12} />
        </g>
        <path
          d="M40 36 L65 12 L90 36"
          fill="none"
          stroke="currentColor"
          strokeWidth="7"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M46 38 L65 21 L84 38 V66 a5 5 0 0 1 -5 5 H51 a5 5 0 0 1 -5 -5 Z"
          fill="currentColor"
          opacity="0.9"
        />
        <path
          d="M65 59 C54 51.5 55.5 42 61.5 42.5 C63.2 42.7 64.4 44 65 45.5 C65.6 44 66.8 42.7 68.5 42.5 C74.5 42 76 51.5 65 59 Z"
          fill="white"
        />
      </svg>
      <div className="mt-0.5 font-brand text-[2.2rem] leading-[0.92] font-bold tracking-tight text-primary [text-shadow:0_2px_8px_rgb(255_255_255/0.9)] dark:[text-shadow:none]">
        Pawsome
        <br />
        Space
      </div>
      {tagline && (
        <p className="mt-1.5 text-[0.75rem] leading-tight whitespace-pre-line text-[#5e2346] dark:text-sidebar-foreground/80">
          {tagline}
        </p>
      )}
    </div>
  );
}
