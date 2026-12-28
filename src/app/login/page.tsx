import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth-helpers";
import { LoginForm } from "@/components/login-form";
import { LanguageToggle } from "@/components/language-toggle";

// หน้านี้ตรึงเป็นโทนชมพูสว่างโทนเดียว ไม่ตามธีมมืดของแอป จึงระบุสีตรงๆ ทุกจุด
// ขนาดเขียนเป็นพิกเซลทั้งหมด เพราะ html ตั้ง font-size 19.2px บนจอใหญ่ หน่วย rem จะพองเกินภาพต้นแบบ
function PawPrint({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" aria-hidden className={className} fill="currentColor">
      <ellipse cx="32" cy="40" rx="13" ry="11" />
      <ellipse cx="16" cy="28" rx="6.2" ry="8" transform="rotate(-18 16 28)" />
      <ellipse cx="26" cy="18" rx="6" ry="8.2" />
      <ellipse cx="38" cy="18" rx="6" ry="8.2" />
      <ellipse cx="48" cy="28" rx="6.2" ry="8" transform="rotate(18 48 28)" />
    </svg>
  );
}

export default async function LoginPage() {
  const user = await getSessionUser();
  if (user) redirect("/");

  return (
    <main className="relative flex min-h-dvh w-full items-center justify-center overflow-hidden bg-[#fbe4ea] px-3 py-10 text-[#3d2433] lg:justify-end lg:px-0 lg:pr-[4.7%]">
      {/* รูปล็อบบี้ขยายและดันไปทางซ้าย ให้เคาน์เตอร์อยู่ฝั่งซ้ายของการ์ด */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/images/login-lobby.png"
        alt=""
        aria-hidden
        className="absolute inset-0 h-full w-full origin-[100%_49%] scale-[1.235] object-cover object-center"
      />

      <div className="absolute top-5 right-5 z-20 rounded-full bg-white/90 shadow-sm">
        <LanguageToggle />
      </div>

      {/* กล่องนอกกำหนดขนาดและตำแหน่ง ส่วนการ์ดข้างในตัดมุมด้วย overflow-hidden
          น้องหมาจึงต้องอยู่นอกการ์ด ไม่งั้นหัวและอุ้งเท้าจะโดนตัด */}
      <div className="relative z-10 mt-[130px] w-full max-w-[591px] lg:mt-[156px] lg:h-[628px]">
        <div className="relative h-full overflow-hidden rounded-[40px] bg-[#fff6f9] px-6 py-[56px] text-center shadow-[0_20px_60px_rgba(180,83,122,0.15)] sm:px-[48px] lg:py-0 lg:pt-[116px]">
          <PawPrint className="pointer-events-none absolute top-[-4px] left-[-2px] h-[76px] w-[76px] -rotate-12 text-[#f8c8d8]" />
          <PawPrint className="pointer-events-none absolute top-[42px] -right-4 h-[52px] w-[52px] rotate-12 text-[#f8c8d8]" />
          <PawPrint className="pointer-events-none absolute bottom-[-4px] left-[-2px] h-[92px] w-[92px] -rotate-12 text-[#f8c8d8]" />
          <PawPrint className="pointer-events-none absolute right-[28px] bottom-[22px] h-[46px] w-[46px] -rotate-12 text-[#f8c8d8]" />

          <div className="relative">
            <PawPrint className="mx-auto h-[55px] w-[55px] text-[#f08aaa]" />
            <h1 className="mt-[9px] font-brand text-[41px] leading-none font-semibold tracking-tight text-[#3d2433]">
              Pawsome Space
            </h1>
            <div className="mx-auto mt-4 mb-[42px] flex max-w-[286px] items-center gap-3.5">
              <span aria-hidden className="h-px flex-1 bg-[#efc3d2]" />
              <p className="text-[13px] leading-[14px] font-medium tracking-wide text-[#8d6f7d]">
                Hotel &amp; Grooming
              </p>
              <span aria-hidden className="h-px flex-1 bg-[#efc3d2]" />
            </div>

            <LoginForm />
          </div>
        </div>

        {/* คอร์กี้เกาะขอบการ์ด — จุดอ้างอิง (0,0) คือกึ่งกลางขอบบนของการ์ด
            รูปวางให้ขอบการ์ดตรงเส้น y=122px ของรูป ส่วนอุ้งเท้าและลิ้นจึงห้อยลงมาทับหน้าการ์ด */}
        <div aria-hidden className="pointer-events-none absolute top-0 left-1/2 z-20 h-0 w-0 scale-[1.12]">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/images/login-corgi.webp"
            alt=""
            width={197}
            height={148}
            className="absolute top-[-122px] left-[-98.5px] h-[148px] w-[197px] max-w-none"
          />
          <svg
            viewBox="0 0 1 1"
            className="absolute top-0 left-0 hidden h-px w-px overflow-visible sm:block"
          >
            {/* ฟองหัวใจ */}
            <path d="M133 -44 L119 -34 L139 -28 Z" fill="#fff4f7" />
            <circle cx="158" cy="-53" r="31" fill="#fff4f7" />
            <path
              d="M158 -43 C141 -53 144 -67 152 -67 C155.5 -67 157.4 -64.6 158 -63 C158.6 -64.6 160.5 -67 164 -67 C172 -67 175 -53 158 -43 Z"
              fill="#ec6a93"
            />
            {/* ประกายซ้ายหัว */}
            <g stroke="#ffffff" strokeWidth="4.5" strokeLinecap="round">
              <line x1="-106" y1="-79" x2="-90" y2="-62" />
              <line x1="-125" y1="-64" x2="-98" y2="-50" />
              <line x1="-124" y1="-38" x2="-99" y2="-38" />
            </g>
          </svg>
        </div>
      </div>
    </main>
  );
}
