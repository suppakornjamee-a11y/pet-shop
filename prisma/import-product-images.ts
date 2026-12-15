/**
 * ใส่รูปสินค้าจากโฟลเดอร์รูป (ตั้งชื่อไฟล์ตามชื่อเมนู) ลงฐานข้อมูลที่ DATABASE_URL ชี้อยู่
 *
 * ใช้:
 *   npx tsx prisma/import-product-images.ts <โฟลเดอร์รูป>            # ทดลองรัน แสดงผลจับคู่เฉยๆ ไม่เขียนอะไร
 *   npx tsx prisma/import-product-images.ts <โฟลเดอร์รูป> --apply    # เขียนลงฐานข้อมูลจริง
 *
 * - ชื่อไฟล์ (ไม่รวมนามสกุล) ต้องตรงกับ "ชื่อสินค้า" หรือ "ชื่ออังกฤษ" (ไม่สนตัวพิมพ์เล็กใหญ่/ช่องว่างหัวท้าย)
 * - ถ้าได้ไฟล์ zip มา ให้แตกเป็นโฟลเดอร์ก่อน (Expand-Archive) — อ่านโฟลเดอร์ย่อยด้วย
 * - รูปถูกย่อไม่เกิน 480px แล้วเก็บเป็น JPEG data URL เหมือนที่หน้าเว็บนำเข้า
 * - ถ้าจะลงฐานข้อมูล production ให้ตั้ง DATABASE_URL เป็นของ production ในเทอร์มินัลนั้น
 *   (ไม่ต้องแก้ .env) และรันทดลองดูผลก่อนทุกครั้ง
 */
import "dotenv/config";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { extname, join, basename } from "node:path";
import sharp from "sharp";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";

const EXTS = new Set([".jpg", ".jpeg", ".png", ".webp", ".gif", ".avif", ".heic"]);
const MAX_PX = 480;

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }),
});

const norm = (s: string) => s.normalize("NFC").trim().replace(/\s+/g, " ").toLowerCase();

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? walk(p) : [p];
  });
}

async function main() {
  const dir = process.argv[2];
  const apply = process.argv.includes("--apply");
  if (!dir) {
    console.error("ต้องระบุโฟลเดอร์รูป เช่น: npx tsx prisma/import-product-images.ts C:/รูปเมนู");
    process.exit(1);
  }

  const files = walk(dir).filter((f) => EXTS.has(extname(f).toLowerCase()));
  const products = await prisma.product.findMany({ select: { id: true, name: true, nameEn: true } });

  const byName = new Map<string, string[]>();
  for (const p of products) {
    for (const key of [p.name, p.nameEn]) {
      if (!key) continue;
      const k = norm(key);
      byName.set(k, [...(byName.get(k) ?? []), p.id]);
    }
  }

  const matched: { file: string; id: string }[] = [];
  const unmatched: string[] = [];
  const ambiguous: string[] = [];
  for (const f of files) {
    const ids = [...new Set(byName.get(norm(basename(f, extname(f)))) ?? [])];
    if (ids.length === 1) matched.push({ file: f, id: ids[0] });
    else if (ids.length === 0) unmatched.push(f);
    else ambiguous.push(f);
  }

  console.log(`ไฟล์รูป ${files.length} | จับคู่ได้ ${matched.length} | ไม่เจอชื่อ ${unmatched.length} | ชื่อซ้ำหลายสินค้า ${ambiguous.length}`);
  if (unmatched.length) console.log("\nไม่เจอสินค้าชื่อตรงกับไฟล์:\n" + unmatched.map((f) => "  - " + basename(f)).join("\n"));
  if (ambiguous.length) console.log("\nชื่อตรงกับสินค้ามากกว่า 1 รายการ (ข้าม):\n" + ambiguous.map((f) => "  - " + basename(f)).join("\n"));

  if (!apply) {
    console.log("\n(ทดลองรัน — ยังไม่ได้เขียนฐานข้อมูล ใส่ --apply เพื่อบันทึกจริง)");
    await prisma.$disconnect();
    return;
  }

  let done = 0;
  for (const { file, id } of matched) {
    try {
      const out = await sharp(readFileSync(file))
        .rotate()
        .resize(MAX_PX, MAX_PX, { fit: "inside", withoutEnlargement: true })
        .flatten({ background: "#ffffff" })
        .jpeg({ quality: 82 })
        .toBuffer();
      await prisma.product.update({
        where: { id },
        data: { imageUrl: `data:image/jpeg;base64,${out.toString("base64")}` },
      });
      done++;
    } catch (e) {
      console.error(`ข้าม ${basename(file)}:`, (e as Error).message);
    }
  }
  console.log(`\nบันทึกรูปแล้ว ${done}/${matched.length} รายการ`);
  await prisma.$disconnect();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
