/* ลายตกแต่งโทนชมพู (อุ้งเท้า ประกาย) — ไอคอนสติกเกอร์อยู่ที่ components/sticker.tsx */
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
