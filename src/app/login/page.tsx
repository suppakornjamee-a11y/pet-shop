import { redirect } from "next/navigation";
import Image from "next/image";
import { getSessionUser } from "@/lib/auth-helpers";
import { LoginForm } from "@/components/login-form";
import { LanguageToggle } from "@/components/language-toggle";

function PawPrint({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 64 64"
      aria-hidden
      className={className}
      fill="currentColor"
    >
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
    <main className="relative flex min-h-dvh w-full items-center justify-center overflow-hidden px-4 py-10 lg:items-start lg:justify-end lg:px-10 lg:pt-[198px] xl:px-14 xl:pt-[214px]">
      {/* มือถือ/แท็บเล็ต: ครอปฉากแผนกต้อนรับด้านซ้าย ไม่ให้การ์ดตัวอย่างในมอคอัพโผล่ */}
      <Image
        src="/images/login-scene-left.webp"
        alt=""
        fill
        sizes="100vw"
        fetchPriority="high"
        className="object-cover object-[center_32%] lg:hidden"
      />
      {/* เดสก์ท็อป: ฉากเต็มจากมอคอัพ แล้ววางการ์ดจริงทับการ์ดตัวอย่างให้มิด */}
      <Image
        src="/images/login-scene-desktop.webp"
        alt=""
        fill
        sizes="100vw"
        fetchPriority="high"
        className="hidden object-cover object-right lg:block"
      />

      <div
        aria-hidden
        className="absolute inset-0 bg-[linear-gradient(180deg,rgba(255,241,246,0.16)_0%,rgba(255,214,226,0.34)_100%)] lg:hidden"
      />

      <div className="absolute top-4 right-4 z-20 rounded-full border border-white/70 bg-white/75 shadow-sm backdrop-blur-md">
        <LanguageToggle />
      </div>

      <section className="relative z-10 w-full max-w-[400px] lg:w-[572px] lg:max-w-[572px] xl:w-[592px] xl:max-w-[592px]">
        <div className="relative overflow-hidden rounded-[32px] border border-white/85 bg-[rgba(255,249,251,0.97)] px-6 py-8 text-center shadow-[0_24px_70px_rgba(186,92,128,0.22)] backdrop-blur-2xl sm:px-9 sm:py-10 lg:flex lg:min-h-[628px] lg:flex-col lg:justify-center lg:px-10 lg:py-11">
          <PawPrint className="pointer-events-none absolute -top-1 -left-1 h-16 w-16 text-[#f4b6c8]/35" />
          <PawPrint className="pointer-events-none absolute top-8 -right-2 h-12 w-12 rotate-12 text-[#f4b6c8]/30" />
          <PawPrint className="pointer-events-none absolute -bottom-2 -left-1 h-20 w-20 -rotate-12 text-[#f4b6c8]/40" />
          <PawPrint className="pointer-events-none absolute right-6 bottom-5 h-10 w-10 rotate-6 text-[#f4b6c8]/25" />

          <div className="relative">
            <PawPrint className="mx-auto h-11 w-11 text-[#f08aaa]" />
            <h1 className="mt-3 font-brand text-[2rem] leading-none font-semibold tracking-tight text-[#3a2c32] sm:text-[2.15rem]">
              Pawsome Space
            </h1>
            <div className="mt-3 flex items-center justify-center gap-3">
              <span aria-hidden className="h-px w-10 bg-[#e7c3cf] sm:w-14" />
              <p className="text-[13px] font-medium tracking-[0.04em] text-[#8d7380]">
                Hotel &amp; Grooming
              </p>
              <span aria-hidden className="h-px w-10 bg-[#e7c3cf] sm:w-14" />
            </div>

            <div className="mt-8">
              <LoginForm />
            </div>
          </div>
        </div>
      </section>
    </main>
  );
}
