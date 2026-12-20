"use client";

import { useState } from "react";
import { ImageDown, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/components/i18n-provider";
import type { Locale } from "@/i18n/config";

/** ข้อมูลใบงานที่เตรียมไว้แล้ว (จัดรูปแบบวันที่/เงินฝั่งเซิร์ฟเวอร์) — ส่งมาเป็นข้อความล้วน */
export type OrderExportData = {
  code: string;
  createdAt: string;
  statusLabel: string;
  /** บรรทัดข้อมูลการจอง/คิว (ห้องพัก, เช็คอิน, พี่เลี้ยง ฯลฯ หรือคิวอาบน้ำ) */
  booking: { label: string; value: string }[];
  owner: { label: string; value: string }[] | null;
  pet: { label: string; value: string; alert?: boolean }[] | null;
  flea: { label: string; value: string; alert?: boolean }[] | null;
  styleNote: string | null;
  items: { name: string; quantity: number; price: string; subtotal: string }[];
  /** แถวสรุปเพิ่มเติมก่อนยอดรวม (ส่วนลด / ค่าธรรมเนียมวันหยุด) */
  adjustments: { label: string; value: string; alert?: boolean }[];
  grandTotal: string;
  payment: { label: string; value: string }[];
  note: string | null;
  /** ภาษาที่ใช้วาดหัวข้อ/ป้ายในภาพ (ไม่ส่ง = ไทย) */
  locale?: Locale;
};

const W = 800;
const PAD = 36;
const PINK = "#E93E8A";
const PINK_SOFT = "#FFF0F6";
const PINK_LINE = "#F6D3E2";
const TEXT = "#111827";
const MUTED = "#6B7280";
const RED = "#DC2626";
const BORDER = "#E5E7EB";
const HEADER_HEIGHT = 68;

type Fonts = { sans: string; brand: string };
type Row = { label: string; value: string; alert?: boolean };

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  if (typeof ctx.roundRect === "function") ctx.roundRect(x, y, w, h, r);
  else ctx.rect(x, y, w, h);
}

type SegmenterCtor = new (
  locale: string,
  opts: { granularity: string }
) => { segment(s: string): Iterable<{ segment: string }> };

/** ตัดข้อความเป็นบรรทัดตามความกว้าง (รองรับภาษาไทยที่ไม่มีช่องว่าง โดยตัดเป็นคำ/ทีละตัวอักษร) */
function wrap(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const out: string[] = [];
  const Seg = (Intl as unknown as { Segmenter?: SegmenterCtor }).Segmenter;
  for (const para of String(text).split(/\r?\n/)) {
    if (para === "") {
      out.push("");
      continue;
    }
    const units = Seg
      ? Array.from(new Seg("th", { granularity: "word" }).segment(para), (s) => s.segment)
      : Array.from(para);
    let line = "";
    for (const u of units) {
      const test = line + u;
      if (line === "" || ctx.measureText(test).width <= maxWidth) {
        if (line === "" && ctx.measureText(u).width > maxWidth) {
          // หน่วยเดียวยาวเกินความกว้าง — ตัดทีละตัวอักษร
          let part = "";
          for (const ch of Array.from(u)) {
            if (part && ctx.measureText(part + ch).width > maxWidth) {
              out.push(part);
              part = ch;
            } else part += ch;
          }
          line = part;
        } else line = test;
      } else {
        out.push(line.trimEnd());
        line = u.trimStart();
      }
    }
    out.push(line.trimEnd());
  }
  return out;
}

const LH = 22;

/**
 * วาดใบงานลง canvas — ใช้ทั้งรอบวัดความสูง (paint=false) และรอบวาดจริง
 * คืนค่าความสูงทั้งหมดที่ต้องใช้
 */
const SHEET_LABELS = {
  th: {
    title: "รายละเอียดออเดอร์",
    createdAt: "สร้างเมื่อ ",
    booking: "ข้อมูลการจอง",
    owner: "เจ้าของ",
    pet: "สัตว์เลี้ยง",
    flea: "ยาเห็บหมัด",
    style: "ทรงที่ต้องการ",
    items: "รายการ",
    qty: "จำนวน",
    price: "ราคา",
    sum: "รวม",
    grandTotal: "ยอดรวมทั้งสิ้น",
    payment: "การชำระเงิน",
    note: "หมายเหตุ",
  },
  en: {
    title: "Order Details",
    createdAt: "Created ",
    booking: "Booking Information",
    owner: "Owner",
    pet: "Pet",
    flea: "Flea & Tick Medicine",
    style: "Requested Style",
    items: "Item",
    qty: "Qty",
    price: "Price",
    sum: "Total",
    grandTotal: "Grand Total",
    payment: "Payment",
    note: "Note",
  },
} as const;

function drawSheet(ctx: CanvasRenderingContext2D, d: OrderExportData, fonts: Fonts, paint: boolean): number {
  const L = SHEET_LABELS[d.locale === "en" ? "en" : "th"];
  const sans = (weight: number, size: number) => `${weight} ${size}px ${fonts.sans}`;
  const contentW = W - PAD * 2;
  let y = 0;

  const fill = (color: string) => {
    if (paint) ctx.fillStyle = color;
  };
  const text = (s: string, x: number, yy: number, align: CanvasTextAlign = "left") => {
    if (!paint) return;
    ctx.textAlign = align;
    ctx.textBaseline = "top";
    ctx.fillText(s, x, yy);
  };

  // ---------- หัวใบงาน ----------
  if (paint) {
    ctx.fillStyle = PINK;
    ctx.fillRect(0, 0, W, HEADER_HEIGHT);
  }
  // จัดกึ่งกลางแนวตั้งทั้งสองฝั่งให้อยู่แถวเดียวกันกลางแถบสีชมพู
  if (paint) {
    ctx.fillStyle = "#FFFFFF";
    ctx.textBaseline = "middle";
    ctx.textAlign = "left";
    ctx.font = `700 30px ${fonts.brand}`;
    ctx.fillText("Pawsome Space", PAD, HEADER_HEIGHT / 2);
    ctx.textAlign = "right";
    ctx.font = sans(500, 18);
    ctx.fillText(L.title, W - PAD, HEADER_HEIGHT / 2);
    ctx.textBaseline = "top";
    ctx.textAlign = "left";
  }
  y = HEADER_HEIGHT + 26;

  // เลขออเดอร์ + ป้ายสถานะ
  fill(TEXT);
  ctx.font = sans(700, 26);
  text(d.code, PAD, y);
  ctx.font = sans(600, 14);
  const stW = ctx.measureText(d.statusLabel).width + 28;
  if (paint) {
    ctx.fillStyle = PINK_SOFT;
    roundRect(ctx, W - PAD - stW, y + 3, stW, 28, 14);
    ctx.fill();
    ctx.strokeStyle = PINK_LINE;
    ctx.lineWidth = 1;
    ctx.stroke();
  }
  fill(PINK);
  text(d.statusLabel, W - PAD - stW / 2, y + 8, "center");
  y += 38;
  fill(MUTED);
  ctx.font = sans(400, 14);
  text(`${L.createdAt}${d.createdAt}`, PAD, y);
  y += 34;

  const sectionTitle = (title: string, x: number, yy: number) => {
    fill(PINK);
    ctx.font = sans(700, 16);
    text(title, x, yy);
  };

  const labelWidth = (r: Row) => {
    if (!r.label) return 0;
    ctx.font = sans(400, 14);
    return ctx.measureText(`${r.label}  `).width;
  };

  const kvHeight = (rows: Row[], width: number) => {
    let h = 0;
    for (const r of rows) {
      ctx.font = sans(600, 14);
      const lines = wrap(ctx, r.value, Math.max(60, width - labelWidth(r)));
      h += Math.max(1, lines.length) * LH;
    }
    return h;
  };

  const drawKv = (rows: Row[], x: number, yy: number, width: number) => {
    let cy = yy;
    for (const r of rows) {
      const lw = labelWidth(r);
      fill(MUTED);
      if (r.label) text(r.label, x, cy);
      ctx.font = sans(600, 14);
      const lines = wrap(ctx, r.value, Math.max(60, width - lw));
      fill(r.alert ? RED : TEXT);
      lines.forEach((ln, i) => text(ln, x + lw, cy + i * LH));
      cy += Math.max(1, lines.length) * LH;
    }
  };

  const card = (x: number, yy: number, w: number, h: number, bg = "#FFFFFF") => {
    if (!paint) return;
    ctx.fillStyle = bg;
    roundRect(ctx, x, yy, w, h, 14);
    ctx.fill();
    ctx.strokeStyle = PINK_LINE;
    ctx.lineWidth = 1;
    ctx.stroke();
  };

  const block = (title: string, rows: Row[], bg?: string) => {
    const inner = contentW - 32;
    const h = 42 + kvHeight(rows, inner) + 10;
    card(PAD, y, contentW, h, bg);
    sectionTitle(title, PAD + 16, y + 14);
    drawKv(rows, PAD + 16, y + 42, inner);
    y += h + 16;
  };

  // ---------- การจอง / คิว ----------
  if (d.booking.length > 0) block(L.booking, d.booking, "#FFF8FB");

  // ---------- เจ้าของ + สัตว์เลี้ยง (2 คอลัมน์) ----------
  if (d.owner || d.pet) {
    const gap = 16;
    const two = Boolean(d.owner && d.pet);
    const colW = two ? (contentW - gap) / 2 : contentW;
    const inner = colW - 32;
    const ownerH = d.owner ? kvHeight(d.owner, inner) : 0;
    const petH = d.pet ? kvHeight(d.pet, inner) : 0;
    const h = 42 + Math.max(ownerH, petH) + 10;
    if (d.owner) {
      card(PAD, y, colW, h);
      sectionTitle(L.owner, PAD + 16, y + 14);
      drawKv(d.owner, PAD + 16, y + 42, inner);
    }
    if (d.pet) {
      const x = d.owner ? PAD + colW + gap : PAD;
      card(x, y, colW, h);
      sectionTitle(L.pet, x + 16, y + 14);
      drawKv(d.pet, x + 16, y + 42, inner);
    }
    y += h + 16;
  }

  // ---------- ยาเห็บหมัด / ทรงที่ต้องการ ----------
  if (d.flea && d.flea.length > 0) block(L.flea, d.flea);
  if (d.styleNote) block(L.style, [{ label: "", value: d.styleNote }]);

  // ---------- ตารางรายการ ----------
  {
    sectionTitle(L.items, PAD, y);
    y += 30;
    const x0 = PAD;
    const tw = contentW;
    const cQty = x0 + tw - 300;
    const cPrice = x0 + tw - 180;
    const cSum = x0 + tw - 16;
    const nameW = cQty - 60 - (x0 + 16);
    const headH = 38;

    const rows = d.items.map((it) => {
      ctx.font = sans(400, 14);
      const name = wrap(ctx, it.name, nameW);
      return {
        name,
        qty: String(it.quantity),
        price: it.price,
        sum: it.subtotal,
        h: Math.max(1, name.length) * 20 + 18,
      };
    });
    const bodyH = rows.length > 0 ? rows.reduce((s, r) => s + r.h, 0) : 38;

    const adjRows = d.adjustments.map((a) => {
      ctx.font = sans(600, 14);
      return { ...a, lines: wrap(ctx, a.label, tw - 220) };
    });
    const adjH = adjRows.reduce((s, a) => s + Math.max(1, a.lines.length) * 20 + 14, 0);
    const footH = adjH + 46;
    const tableH = headH + bodyH + footH;

    if (paint) {
      ctx.save();
      roundRect(ctx, x0, y, tw, tableH, 12);
      ctx.clip();
      ctx.fillStyle = "#FFFFFF";
      ctx.fillRect(x0, y, tw, tableH);
      ctx.fillStyle = PINK_SOFT;
      ctx.fillRect(x0, y, tw, headH);
      ctx.restore();
    }
    fill("#374151");
    ctx.font = sans(600, 14);
    text(L.items, x0 + 16, y + 10);
    text(L.qty, cQty, y + 10, "center");
    text(L.price, cPrice, y + 10, "right");
    text(L.sum, cSum, y + 10, "right");

    let ry = y + headH;
    if (rows.length === 0) {
      fill(MUTED);
      ctx.font = sans(400, 14);
      text("-", x0 + 16, ry + 10);
      ry += 38;
    }
    for (const r of rows) {
      fill(TEXT);
      ctx.font = sans(400, 14);
      r.name.forEach((ln, i) => text(ln, x0 + 16, ry + 9 + i * 20));
      text(r.qty, cQty, ry + 9, "center");
      text(r.price, cPrice, ry + 9, "right");
      ctx.font = sans(600, 14);
      text(r.sum, cSum, ry + 9, "right");
      ry += r.h;
      if (paint) {
        ctx.strokeStyle = "#F3F4F6";
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(x0, ry);
        ctx.lineTo(x0 + tw, ry);
        ctx.stroke();
      }
    }

    if (paint) {
      ctx.save();
      roundRect(ctx, x0, y, tw, tableH, 12);
      ctx.clip();
      ctx.fillStyle = PINK_SOFT;
      ctx.fillRect(x0, ry, tw, footH);
      ctx.restore();
      ctx.strokeStyle = PINK_LINE;
      ctx.lineWidth = 1;
      roundRect(ctx, x0, y, tw, tableH, 12);
      ctx.stroke();
    }
    let ay = ry;
    for (const a of adjRows) {
      ctx.font = sans(600, 14);
      fill(a.alert ? RED : TEXT);
      a.lines.forEach((ln, i) => text(ln, cPrice, ay + 8 + i * 20, "right"));
      text(a.value, cSum, ay + 8, "right");
      ay += Math.max(1, a.lines.length) * 20 + 14;
    }
    fill(TEXT);
    ctx.font = sans(700, 16);
    text(L.grandTotal, cPrice, ay + 12, "right");
    fill(PINK);
    ctx.font = sans(700, 20);
    text(d.grandTotal, cSum, ay + 9, "right");
    y += tableH + 16;
  }

  // ---------- การชำระเงิน / หมายเหตุ ----------
  if (d.payment.length > 0) block(L.payment, d.payment);
  if (d.note) block(L.note, [{ label: "", value: d.note }], "#FFFBEB");

  // ---------- ท้ายใบงาน ----------
  if (paint) {
    ctx.strokeStyle = BORDER;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(PAD, y + 4);
    ctx.lineTo(W - PAD, y + 4);
    ctx.stroke();
  }
  fill(MUTED);
  ctx.font = sans(400, 12);
  text("Pawsome Space", PAD, y + 14);
  text(d.code, W - PAD, y + 14, "right");
  y += 42;

  return y;
}

async function resolveFonts(): Promise<Fonts> {
  const root = getComputedStyle(document.documentElement);
  const sans = root.getPropertyValue("--font-sans").trim() || getComputedStyle(document.body).fontFamily || "sans-serif";
  const brand = root.getPropertyValue("--font-fredoka").trim() || sans;
  try {
    await Promise.all([
      document.fonts.load(`400 14px ${sans}`),
      document.fonts.load(`600 14px ${sans}`),
      document.fonts.load(`700 26px ${sans}`),
      document.fonts.load(`700 30px ${brand}`),
    ]);
    await document.fonts.ready;
  } catch {
    // ใช้ฟอนต์สำรองของระบบได้
  }
  return { sans: `${sans}, sans-serif`, brand: `${brand}, ${sans}, sans-serif` };
}

/** สร้างภาพใบงาน PNG พื้นขาว ความละเอียด 2x (กว้าง 1600px) ความสูงพอดีกับเนื้อหาทั้งหมด */
export async function renderOrderSheetPng(data: OrderExportData): Promise<Blob> {
  const fonts = await resolveFonts();
  const measure = document.createElement("canvas").getContext("2d");
  if (!measure) throw new Error("canvas unsupported");
  const height = Math.ceil(drawSheet(measure, data, fonts, false));

  const scale = 2;
  const canvas = document.createElement("canvas");
  canvas.width = W * scale;
  canvas.height = height * scale;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("canvas unsupported");
  ctx.scale(scale, scale);
  ctx.fillStyle = "#FFFFFF";
  ctx.fillRect(0, 0, W, height);
  drawSheet(ctx, data, fonts, true);

  return new Promise<Blob>((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("toBlob failed"))), "image/png")
  );
}

export function OrderExportImageButton({ data }: { data: OrderExportData }) {
  const { t } = useI18n();
  const [busy, setBusy] = useState(false);

  async function onClick() {
    if (busy) return;
    setBusy(true);
    try {
      const blob = await renderOrderSheetPng(data);
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${data.code}.png`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
      toast.success(t.orders.exportImageSaved(data.code + ".png"));
    } catch (e) {
      console.error(e);
      toast.error(t.orders.exportImageError);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Button
      type="button"
      variant="outline"
      onClick={onClick}
      disabled={busy}
      className="rounded-full border-pink-100 bg-white shadow-xs hover:bg-pink-50 dark:border-pink-900/50 dark:bg-card"
    >
      {busy ? <Loader2 className="animate-spin" /> : <ImageDown />}
      {busy ? t.orders.exportImageBusy : t.orders.exportImage}
    </Button>
  );
}
