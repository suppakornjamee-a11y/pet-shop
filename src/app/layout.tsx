import type { Metadata } from "next";
import { Fredoka, Prompt, Sriracha } from "next/font/google";
import "./globals.css";
import { Toaster } from "@/components/ui/sonner";
import { ThemeProvider } from "@/components/theme-provider";
import { I18nProvider } from "@/components/i18n-provider";
import { ConfirmProvider } from "@/components/confirm-provider";
import { getLocale } from "@/i18n/get-locale";

const fontSans = Prompt({
  variable: "--font-sans",
  subsets: ["thai", "latin"],
  weight: ["300", "400", "500", "600", "700"],
});

// ตัวโลโก้ "Pawsome Space" ตัวกลมหนา
const fontBrand = Fredoka({
  variable: "--font-fredoka",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
});

// ลายมือ — ใช้กับคำทักทายบนการ์ดน้องหมา (รองรับภาษาไทย)
const fontScript = Sriracha({
  variable: "--font-sriracha",
  subsets: ["thai", "latin"],
  weight: "400",
});

export async function generateMetadata(): Promise<Metadata> {
  const locale = await getLocale();
  return locale === "en"
    ? {
        title: "PetCare — Pet Grooming & Boarding Management",
        description: "Management system for pet grooming, boarding, and inventory",
      }
    : {
        title: "PetCare — ระบบจัดการร้านอาบน้ำ/ฝากเลี้ยงสัตว์",
        description: "ระบบจัดการร้านอาบน้ำ ตัดขน ฝากเลี้ยงสัตว์เลี้ยง และคลังสินค้า",
      };
}

export default async function RootLayout({ children }: LayoutProps<"/">) {
  const locale = await getLocale();

  return (
    <html
      lang={locale}
      className={`${fontSans.variable} ${fontBrand.variable} ${fontScript.variable} h-full antialiased`}
      suppressHydrationWarning
    >
      <body className="min-h-full flex flex-col bg-muted/40 font-sans">
        <ThemeProvider>
          <I18nProvider locale={locale}>
            <ConfirmProvider>
              {children}
              <Toaster richColors position="top-center" />
            </ConfirmProvider>
          </I18nProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
