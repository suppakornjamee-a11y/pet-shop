"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { signIn } from "next-auth/react";
import { toast } from "sonner";
import { AlertCircle, ArrowRight, Eye, EyeOff, Loader2, Lock, User } from "lucide-react";
import { cn } from "@/lib/utils";
import { useI18n } from "@/components/i18n-provider";
import { Input } from "@/components/ui/input";

// สีชุดเดียวกับหน้า login — ตรึงโทนสว่างไว้โทนเดียว ไม่ตามธีมมืดของแอป จึงต้องเขียน dark:
// ทับทุกจุดที่ component พื้นฐานตั้งค่าไว้ ไม่งั้นสีจะเพี้ยนเมื่อผู้ใช้เปิดธีมมืด
const FIELD =
  "h-11 rounded-full border border-white/90 bg-[rgba(255,252,252,0.88)] pr-4 pl-11 text-[14px] text-[#5C4949] lg:h-[11.5cqw] lg:pl-[10.4cqw] lg:text-[3.05cqw] " +
  "shadow-[0_2px_10px_rgba(176,120,136,0.08)] placeholder:text-[#cbb6b6] " +
  "focus-visible:border-[#E58393] focus-visible:ring-[#E58393]/25 " +
  "dark:border-white/90 dark:bg-[rgba(255,252,252,0.9)] dark:text-[#5C4949]";

// ช่องที่กรอกไม่ครบ — ขอบและวงโฟกัสเป็นสีแดงให้เห็นชัดว่าต้องแก้ตรงไหน
const FIELD_ERROR =
  "border-[#d64545] focus-visible:border-[#d64545] focus-visible:ring-[#d64545]/20 " +
  "dark:border-[#d64545]";

const LEADING_ICON =
  "pointer-events-none absolute top-1/2 left-4 h-4 w-4 -translate-y-1/2 lg:left-[3.6cqw] lg:h-[4.2cqw] lg:w-[4.2cqw]";

type Errors = { username?: string; password?: string };

export function LoginForm({ idPrefix = "login" }: { idPrefix?: string }) {
  const router = useRouter();
  const { t } = useI18n();
  const [isPending, startTransition] = useTransition();
  // เว้นว่างไว้เพื่อให้ placeholder โผล่ (เดิมใส่ admin/admin ไว้ให้ตอนมีบรรทัดบัญชีทดลอง)
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [errors, setErrors] = useState<Errors>({});
  const [formError, setFormError] = useState("");

  const usernameRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();

    // ตรวจเองแทน required ของเบราว์เซอร์ — required เด้ง tooltip ของระบบซึ่งหน้าตาไม่เข้ากับหน้านี้
    // และใช้ภาษาตามเครื่องผู้ใช้ ปรับข้อความไม่ได้
    const next: Errors = {};
    if (!username.trim()) next.username = t.login.usernameRequired;
    if (!password) next.password = t.login.passwordRequired;
    setErrors(next);
    setFormError("");
    if (next.username || next.password) {
      (next.username ? usernameRef : passwordRef).current?.focus();
      return;
    }

    startTransition(async () => {
      const res = await signIn("credentials", { username, password, redirect: false });
      if (res?.error) {
        // โชว์ในฟอร์มด้วย ไม่ใช่แค่ toast ที่หายไปเอง — ผู้ใช้จะได้เห็นตอนลองพิมพ์ใหม่
        setFormError(t.login.loginFailedDesc);
        passwordRef.current?.focus();
        return;
      }
      toast.success(t.login.loginSuccess);
      router.replace("/");
      router.refresh();
    });
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-3 text-left lg:space-y-[2.7cqw]">
      {formError && (
        <div className="flex items-start gap-2 rounded-2xl border border-[#f0c9c9] bg-[#fdf0f0] px-4 py-2.5 text-sm text-[#a32f2f]">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{formError}</span>
        </div>
      )}

      <div>
        <div className="relative">
          <User
            aria-hidden
            className={cn(LEADING_ICON, errors.username ? "text-[#d64545]" : "text-[#6E5D5D]")}
          />
          <Input
            id={`${idPrefix}-username`}
            ref={usernameRef}
            type="text"
            name="username"
            value={username}
            onChange={(e) => {
              setUsername(e.target.value);
              if (errors.username) setErrors((p) => ({ ...p, username: undefined }));
            }}
            placeholder={t.login.usernamePlaceholder}
            autoComplete="username"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            aria-invalid={!!errors.username}
            className={cn(FIELD, errors.username && FIELD_ERROR)}
          />
        </div>
        {errors.username && (
          <p className="mt-1.5 pl-4 text-xs text-[#d64545]">{errors.username}</p>
        )}
      </div>

      <div>
        <div className="relative">
          <Lock
            aria-hidden
            className={cn(LEADING_ICON, errors.password ? "text-[#d64545]" : "text-[#6E5D5D]")}
          />
          <Input
            id={`${idPrefix}-password`}
            ref={passwordRef}
            type={showPassword ? "text" : "password"}
            name="password"
            value={password}
            onChange={(e) => {
              setPassword(e.target.value);
              if (errors.password) setErrors((p) => ({ ...p, password: undefined }));
            }}
            placeholder={t.login.passwordPlaceholder}
            autoComplete="current-password"
            aria-invalid={!!errors.password}
            className={cn(FIELD, "pr-12 lg:pr-[11cqw]", errors.password && FIELD_ERROR)}
          />
          <button
            type="button"
            onClick={() => setShowPassword((v) => !v)}
            aria-label={showPassword ? t.login.hidePassword : t.login.showPassword}
            className="absolute top-1/2 right-2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full text-[#6E5D5D] transition-colors hover:bg-[#fde8ef] hover:text-[#5C4949] lg:right-[1.6cqw] lg:h-[7.2cqw] lg:w-[7.2cqw]"
          >
            {showPassword ? <Eye className="h-4 w-4 lg:h-[4cqw] lg:w-[4cqw]" /> : <EyeOff className="h-4 w-4 lg:h-[4cqw] lg:w-[4cqw]" />}
          </button>
        </div>
        {errors.password && (
          <p className="mt-1.5 pl-4 text-xs text-[#d64545]">{errors.password}</p>
        )}
      </div>

      <button
        type="submit"
        disabled={isPending}
        className="relative mt-1 flex h-12 w-full items-center justify-center rounded-full bg-[linear-gradient(180deg,#F2949D_0%,#F18B99_52%,#EE8195_100%)] text-[15px] font-medium text-white shadow-[0_8px_18px_rgba(229,110,136,0.28)] transition-[filter,transform,opacity] hover:brightness-[1.03] active:translate-y-px disabled:pointer-events-none disabled:opacity-70 lg:mt-[4.8cqw] lg:h-[12.2cqw] lg:text-[3.5cqw]"
      >
        {isPending ? (
          <span className="inline-flex items-center gap-2">
            <Loader2 className="h-4 w-4 animate-spin" />
            {t.login.submit}
          </span>
        ) : (
          t.login.submit
        )}
        <span className="absolute top-1/2 right-1.5 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full bg-white text-[#E66F86] shadow-sm lg:right-[1.8cqw] lg:h-[7.6cqw] lg:w-[7.6cqw]">
          {isPending ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <ArrowRight className="h-4 w-4 lg:h-[3.6cqw] lg:w-[3.6cqw]" />
          )}
        </span>
      </button>
    </form>
  );
}
