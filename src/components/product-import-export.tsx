"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { ChevronDown, Download, FileSpreadsheet, Loader2, Upload } from "lucide-react";
import { exportProducts, exportProductTemplate, importProducts } from "@/app/actions/settings";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useI18n } from "@/components/i18n-provider";

export function ProductImportExport() {
  const { t } = useI18n();
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [downloading, setDownloading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  function download(generate: typeof exportProducts) {
    setDownloading(true);
    startTransition(async () => {
      const res = await generate();
      if (!res.ok) {
        toast.error(res.error);
        setDownloading(false);
        return;
      }
      const byteChars = atob(res.base64);
      const bytes = new Uint8Array(byteChars.length);
      for (let i = 0; i < byteChars.length; i++) bytes[i] = byteChars.charCodeAt(i);
      const blob = new Blob([bytes], {
        type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = res.filename;
      a.click();
      URL.revokeObjectURL(url);
      setDownloading(false);
    });
  }

  function handleFile(file: File) {
    const formData = new FormData();
    formData.append("file", file);
    startTransition(async () => {
      const res = await importProducts(formData);
      if (!res.ok) toast.error(res.error);
      else {
        toast.success(res.message);
        router.refresh();
      }
      if (fileInputRef.current) fileInputRef.current.value = "";
    });
  }

  const busy = downloading || isPending;
  const itemClass = "h-11 cursor-pointer gap-2.5 rounded-xl px-3";

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger
          disabled={busy}
          className="inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-full border border-pink-200/80 bg-white px-4 text-sm font-medium transition-colors hover:bg-pink-50 disabled:opacity-60 dark:border-border dark:bg-background dark:hover:bg-muted"
        >
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileSpreadsheet className="h-4 w-4" aria-hidden />}
          {t.shop.excelMenu}
          <ChevronDown className="h-4 w-4 opacity-60" aria-hidden />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-auto min-w-64 rounded-2xl p-2">
          <DropdownMenuItem className={itemClass} onClick={() => fileInputRef.current?.click()}>
            <Upload />
            {t.shop.importFile}
          </DropdownMenuItem>
          <DropdownMenuItem className={itemClass} onClick={() => download(exportProductTemplate)}>
            <Download />
            {t.shop.downloadTemplate}
          </DropdownMenuItem>
          <DropdownMenuItem className={itemClass} onClick={() => download(exportProducts)}>
            <Download />
            {t.shop.exportAll}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <input
        ref={fileInputRef}
        type="file"
        accept=".xlsx"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) handleFile(file);
        }}
      />
    </>
  );
}
