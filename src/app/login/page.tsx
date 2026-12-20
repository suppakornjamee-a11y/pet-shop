import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth-helpers";
import { LoginForm } from "@/components/login-form";
import { LanguageToggle } from "@/components/language-toggle";

// หน้านี้ตั้งใจตรึงเป็นโทนสว่างโทนเดียว (ครีมอุ่นให้เข้ากับสีไม้ในรูปล็อบบี้) ไม่ตามธีมมืดของแอป
// จึงระบุสีตรงๆ ทุกจุด เพื่อกันไม่ให้ token ของธีมมืดเล็ดลอดเข้ามาทำสีเพี้ยน
const CREAM = "#f7f1e8"; // พื้นหลังสำรองระหว่างรอรูปโหลด
const INK = "#2f2a24"; // ตัวอักษรหลัก
const TAUPE = "#8c8177"; // ตัวอักษรรอง
const LINE = "#e4d9c9"; // เส้นคั่น

export default async function LoginPage() {
  const user = await getSessionUser();
  if (user) redirect("/");

  return (
    <main
      className="relative flex min-h-dvh w-full items-center justify-center overflow-hidden px-3 py-10 lg:justify-end lg:px-0 lg:pr-14 xl:pr-20"
      style={{ background: CREAM, color: INK }}
    >
      {/* รูปล็อบบี้เต็มจอเป็นพื้นหลัง — ไม่วางเลเยอร์ทับ เพื่อให้รูปสว่างและคมเหมือนต้นฉบับ */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/images/login-lobby.png"
        alt=""
        aria-hidden
        className="absolute inset-0 h-full w-full object-cover object-center"
      />

      <div className="absolute top-5 right-5 z-20 rounded-full bg-white/80 shadow-sm backdrop-blur-sm">
        <LanguageToggle />
      </div>

      {/* การ์ด Login ลอยด้านหน้า — จอใหญ่อยู่ชิดขวา มือถืออยู่กึ่งกลาง */}
      <div className="relative z-10 w-full max-w-[440px] rounded-3xl border border-white/80 bg-white/85 px-4 py-9 text-center shadow-[0_20px_60px_rgba(180,83,122,0.18)] backdrop-blur-md sm:px-9 sm:py-10">
        <h1
          className="text-[2.35rem] leading-[1.08] font-semibold tracking-tight"
          style={{ color: INK }}
        >
          Pawsome Space
        </h1>
        <p
          className="mt-2.5 text-[11px] font-medium tracking-[0.24em] uppercase"
          style={{ color: TAUPE }}
        >
          Hotel &amp; Care
        </p>

        <div aria-hidden className="my-8 h-px" style={{ background: LINE }} />

        <LoginForm />
      </div>
    </main>
  );
}
