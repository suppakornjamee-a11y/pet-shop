import { redirect } from "next/navigation";
import Image from "next/image";
import { getSessionUser } from "@/lib/auth-helpers";
import { LoginForm } from "@/components/login-form";
import { LanguageToggle } from "@/components/language-toggle";

// หน้านี้ตรึงเป็นโทนชมพูสว่างโทนเดียว ไม่ตามธีมมืดของแอป จึงระบุสีตรงๆ ทุกจุด
// ขนาดบนเดสก์ท็อปอิงความกว้างการ์ด (cqw) เพราะ html ตั้ง font-size 19.2px บนจอใหญ่ หน่วย rem จะพองเกินภาพต้นแบบ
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

function LoginCard({ idPrefix }: { idPrefix: string }) {
  return (
    <section className="@container relative w-full max-w-[400px] lg:h-full lg:max-w-none">
      {/* คอร์กี้ อุ้งเท้า เส้นการ์ตูน และหัวใจ วางทับขอบบนของการ์ด */}
      <Image
        src="/images/login-corgi-peek.png"
        alt=""
        width={384}
        height={172}
        unoptimized
        className="pointer-events-none absolute top-0 left-[21.07%] z-20 h-auto w-[73.56%] -translate-y-[76.74%]"
        fetchPriority="high"
      />

      <div className="relative z-10 flex h-full flex-col overflow-hidden rounded-[36px] border-[1.5px] border-[rgba(255,255,255,0.88)] bg-[rgba(255,246,248,0.62)] px-7 pt-8 pb-7 text-center shadow-[0_18px_48px_rgba(176,110,128,0.16),inset_0_1px_0_rgba(255,255,255,0.92)] backdrop-blur-[16px] sm:px-9 sm:pt-9 lg:rounded-[8.2cqw] lg:bg-[rgba(255,244,247,0.78)] lg:px-[9.4%] lg:pt-[6.2%] lg:pb-[14%] lg:backdrop-blur-[18px]">
        <PawPrint className="pointer-events-none absolute top-5 right-5 h-6 w-6 rotate-[18deg] text-[#e8b4be]/80 lg:top-[4.4%] lg:right-[5.2%] lg:h-[6.4cqw] lg:w-[6.4cqw]" />

        <div
          aria-hidden
          className="pointer-events-none absolute bottom-0 left-0 h-[140px] w-[168px] overflow-hidden rounded-bl-[36px] lg:h-[24%] lg:w-[46%] lg:rounded-bl-[8.2cqw]"
        >
          <svg viewBox="0 0 200 150" className="absolute inset-0 h-full w-full" preserveAspectRatio="none">
            <path
              d="M0 52C38 34 74 40 108 68C140 94 168 120 200 140V150H0V52Z"
              fill="rgba(248, 210, 218, 0.82)"
            />
          </svg>
          <PawPrint className="absolute bottom-3 left-4 h-11 w-11 text-white lg:bottom-[18%] lg:left-[9%] lg:h-[8.4cqw] lg:w-[8.8cqw]" />
        </div>

        <div className="relative">
          <PawPrint className="mx-auto h-12 w-[52px] text-[#E56B82] lg:h-[13.8cqw] lg:w-[15.2cqw]" />
          <h1 className="mt-2 font-brand text-[30px] leading-none font-medium tracking-[-0.015em] text-[#6A4A50] sm:text-[32px] lg:mt-[0.6cqw] lg:text-[6.7cqw]">
            Pawsome Space
          </h1>
          <div className="mt-2 flex items-center justify-center gap-2.5 lg:mt-[1.9cqw]">
            <span aria-hidden className="h-px w-12 bg-[#E0D0D0] sm:w-14 lg:w-[15.5cqw]" />
            <p className="text-[12px] font-medium tracking-[0.02em] text-[#AB8E90] lg:text-[2.9cqw]">
              Hotel &amp; Grooming
            </p>
            <span aria-hidden className="h-px w-12 bg-[#E0D0D0] sm:w-14 lg:w-[15.5cqw]" />
          </div>

          <div className="mt-5 lg:mt-[4cqw]">
            <LoginForm idPrefix={idPrefix} />
          </div>
        </div>
      </div>
    </section>
  );
}

export default async function LoginPage() {
  const user = await getSessionUser();
  if (user) redirect("/");

  return (
    <main className="relative min-h-dvh w-full overflow-hidden bg-[#f3d5d0]">
      {/* มือถือ/แท็บเล็ต: ฉากแผนกต้อนรับด้านซ้าย ไม่มีการ์ดตัวอย่างจากมอคอัพ */}
      <Image
        src="/images/login-scene-left.webp"
        alt=""
        fill
        sizes="100vw"
        fetchPriority="high"
        unoptimized
        className="object-cover object-[center_28%] lg:hidden"
      />
      <div
        aria-hidden
        className="absolute inset-0 bg-[linear-gradient(180deg,rgba(255,241,246,0.18)_0%,rgba(255,228,234,0.32)_100%)] lg:hidden"
      />

      {/* เดสก์ท็อป: ฉากเต็มสัดส่วนมอคอัพ ให้เห็นแมวเทาบนโซฟาและแมวส้มมุมล่างขวา */}
      <div className="absolute inset-0 hidden lg:block">
        <Image
          src="/images/login-scene-desktop.webp"
          alt=""
          fill
          sizes="100vw"
          fetchPriority="high"
          unoptimized
          className="scale-105 object-cover object-center blur-lg"
        />
        <div
          aria-hidden
          className="absolute inset-x-0 top-0 bg-[length:100%_auto] bg-bottom bg-no-repeat"
          style={{
            height: "max(0px, calc(100dvh - (100vw * 887 / 1774) + 1px))",
            backgroundImage: "url(/images/login-ceiling.webp?v=7)",
          }}
        />
        <div
          className="absolute bottom-0 left-1/2 -translate-x-1/2"
          style={{
            width: "min(100vw, calc(100dvh * 1774 / 887))",
            aspectRatio: "1774 / 887",
          }}
        >
          <Image
            src="/images/login-scene-desktop.webp"
            alt=""
            fill
            sizes="100vw"
            fetchPriority="high"
            unoptimized
            className="object-cover"
          />
          <div
            className="absolute"
            style={{
              left: "66.404%",
              top: "25.705%",
              width: "29.425%",
              height: "58.174%",
            }}
          >
            <LoginCard idPrefix="login-desktop" />
          </div>
        </div>
      </div>

      <div className="absolute top-4 right-4 z-30 rounded-full border border-white/70 bg-white/75 shadow-sm backdrop-blur-md">
        <LanguageToggle />
      </div>

      <div className="relative z-10 flex min-h-dvh items-center justify-center px-4 pt-32 pb-10 lg:hidden">
        <LoginCard idPrefix="login-mobile" />
      </div>
    </main>
  );
}
