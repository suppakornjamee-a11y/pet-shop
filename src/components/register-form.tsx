"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Loader2, Plus, Trash2, Save, ImagePlus, X, Syringe, Bug, ArrowLeft, ArrowRight } from "lucide-react";
import { createCustomerWithPets, updateCustomerWithPets, type ActionResult } from "@/app/actions/customers";
import { getFleaTickCatalog } from "@/app/actions/liff";
import { compressImageToDataUrl } from "@/lib/file";
import type { FleaTickProductInfo } from "@/lib/flea-tick";
import { MedicineNameField, fitsSpecies } from "@/components/medicine-name-field";
import { toThaiDateStr } from "@/lib/slots";
import { ageFromBirthDate } from "@/lib/format";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ThaiDatePicker } from "@/components/thai-date-picker";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Card,
  CardAction,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useI18n } from "@/components/i18n-provider";
import { SpeciesIcon } from "@/components/species-icon";

type PetForm = {
  id?: string;
  name: string;
  species: "DOG" | "CAT" | "SMALL_PET";
  breed: string;
  gender: "MALE" | "FEMALE" | "UNKNOWN";
  birthDate: string;
  weightKg: string;
  color: string;
  personality: string;
  aggressiveNotes: string;
  allergies: string;
  vaccine5in1Date: string;
  rabiesVaccineDate: string;
  lastFleaTickDate: string;
  fleaTickMedicine: string;
  // ไม่บังคับใน type เพราะบางหน้าที่ส่งข้อมูลเริ่มต้นเข้ามายังไม่มีสองช่องนี้ — เติมค่าว่างให้ตอนตั้ง state
  fleaTickProductId?: string | null;
  fleaTickEvidenceUrls?: string[];
  foodNote: string;
  medicationNote: string;
  neutered: boolean;
  note: string;
  photoUrls: string[];
  vaccinePhotoUrls: string[];
  vaccineComplete: boolean;
};

const emptyPet: PetForm = {
  name: "",
  species: "DOG",
  breed: "",
  gender: "UNKNOWN",
  birthDate: "",
  weightKg: "",
  color: "",
  personality: "",
  aggressiveNotes: "",
  allergies: "",
  vaccine5in1Date: "",
  rabiesVaccineDate: "",
  lastFleaTickDate: "",
  fleaTickMedicine: "",
  fleaTickProductId: null,
  fleaTickEvidenceUrls: [],
  foodNote: "",
  medicationNote: "",
  neutered: false,
  note: "",
  photoUrls: [],
  vaccinePhotoUrls: [],
  vaccineComplete: false,
};

const MAX_PHOTOS = 2;
// รูปสมุดวัคซีน: แนบได้สูงสุด 4 รูป และต้องแนบอย่างน้อย 2 รูป
const MAX_VACCINE_PHOTOS = 4;
const MIN_VACCINE_PHOTOS = 2;

/** ตัวช่วยอัปโหลด/ลบรูปแบบหลายรูป — ใช้ร่วมกันระหว่างช่องรูปสมุดวัคซีนและรูปสัตว์เลี้ยง */
function usePhotoUploader(values: string[], onChange: (dataUrls: string[]) => void, max: number) {
  const { t, locale } = useI18n();
  const [loading, setLoading] = useState(false);
  const remaining = max - values.length;

  async function handleFiles(files: FileList | null) {
    if (!files || files.length === 0 || remaining <= 0) return;
    setLoading(true);
    try {
      const uploaded = await Promise.all(
        Array.from(files).slice(0, remaining).map((f) => compressImageToDataUrl(f, { locale }))
      );
      onChange([...values, ...uploaded]);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : t.register.uploadFailed);
    } finally {
      setLoading(false);
    }
  }

  function removeAt(idx: number) {
    onChange(values.filter((_, i) => i !== idx));
  }

  return { loading, remaining, handleFiles, removeAt };
}

function RemovePhotoButton({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="absolute -top-2 -right-2 flex h-6 w-6 items-center justify-center rounded-full border bg-background text-muted-foreground shadow-sm hover:text-destructive"
    >
      <X className="h-3.5 w-3.5" />
    </button>
  );
}

// มุมเอียงประจำแต่ละรูปในกอง (องศา) — รูปเดิมเอียงมุมเดิมเสมอไม่ว่าจะอยู่บนสุดหรือหลังกอง
const PHOTO_STACK_TILTS = [-3, 4, -6, 7];

/**
 * รูปสัตว์เลี้ยง — คอลัมน์ขวาของการ์ด (แนบได้สูงสุด MAX_PHOTOS)
 * มีรูปเดียว = กรอบใหญ่ + ปุ่มเพิ่มรูปกรอบเล็กด้านล่าง
 * มีหลายรูป = ซ้อนเป็นกองรูปถ่ายเอียง ๆ กดลูกศรใต้รูปเพื่อสลับ: ถัดไป = รูปบนสุดเลื่อนออกขวาแล้วมุดไปหลังกอง,
 * ก่อนหน้า = รูปหลังสุดเลื่อนออกซ้ายแล้วขึ้นมาบนสุด (keyframes .photo-stack-* ใน globals.css)
 */
function PetPhotoUpload({
  label,
  values,
  onChange,
  readOnly,
  max = MAX_PHOTOS,
}: {
  label: string;
  values: string[];
  onChange: (dataUrls: string[]) => void;
  readOnly?: boolean;
  max?: number;
}) {
  const { t } = useI18n();
  const { loading, remaining, handleFiles, removeAt } = usePhotoUploader(values, onChange, max);
  const count = values.length;
  const [activeIdx, setActiveIdx] = useState(0);
  // รูปที่กำลังเล่นแอนิเมชันสลับ — ระหว่างนี้กดลูกศรซ้ำไม่ได้ จนกว่าแอนิเมชันจบ
  const [shuffling, setShuffling] = useState<{ idx: number; dir: "next" | "prev" } | null>(null);
  const current = count ? Math.min(activeIdx, count - 1) : 0;

  // กันลูกศรค้าง: ถ้าแอนิเมชันถูกยกเลิกกลางทาง (เช่น สลับไปแท็บสัตว์ตัวอื่นแล้วการ์ดถูกซ่อน) animationend จะไม่มา
  useEffect(() => {
    if (!shuffling) return;
    const id = setTimeout(() => setShuffling(null), 800);
    return () => clearTimeout(id);
  }, [shuffling]);

  function go(dir: "next" | "prev") {
    if (count < 2 || shuffling) return;
    if (dir === "next") {
      setShuffling({ idx: current, dir });
      setActiveIdx((current + 1) % count);
    } else {
      const to = (current - 1 + count) % count;
      setShuffling({ idx: to, dir });
      setActiveIdx(to);
    }
  }

  function removeCurrent() {
    setShuffling(null);
    removeAt(current);
  }

  const fileInput = (
    <input
      type="file"
      accept="image/*"
      multiple
      className="hidden"
      disabled={loading}
      onChange={(e) => handleFiles(e.target.files)}
    />
  );

  return (
    <div className="space-y-2">
      <Label>{label}</Label>
      <div className="mx-auto w-44 space-y-3">
        {count > 0 ? (
          <div className="relative h-44 w-44">
            {values.map((v, i) => {
              const depth = (i - current + count) % count;
              const anim = shuffling?.idx === i ? `photo-stack-${shuffling.dir}` : undefined;
              return (
                <div
                  key={i}
                  className={`absolute inset-0 ${anim ?? ""}`}
                  style={{
                    zIndex: count - depth,
                    rotate: count > 1 ? `${PHOTO_STACK_TILTS[i % PHOTO_STACK_TILTS.length]}deg` : undefined,
                  }}
                  onAnimationEnd={() => setShuffling(null)}
                  aria-hidden={depth !== 0 || undefined}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={v}
                    alt={`${label} ${i + 1}`}
                    className="h-full w-full rounded-xl border-4 border-white object-cover shadow-[0_4px_14px_rgba(0,0,0,0.18)] ring-1 ring-black/5"
                  />
                  {!readOnly && depth === 0 && <RemovePhotoButton onClick={removeCurrent} />}
                </div>
              );
            })}
          </div>
        ) : readOnly ? (
          <div className="flex h-44 w-44 items-center justify-center rounded-xl border border-dashed text-xs text-muted-foreground">
            {t.register.noPhotos}
          </div>
        ) : (
          <label className="flex h-44 w-44 cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border border-dashed text-base text-muted-foreground transition-colors hover:bg-accent/50">
            {loading ? (
              <Loader2 className="h-7 w-7 animate-spin" />
            ) : (
              <>
                <ImagePlus className="h-7 w-7" />
                {t.register.uploadPhoto}
              </>
            )}
            {fileInput}
          </label>
        )}
        {count > 1 && (
          <div className="flex justify-center gap-2 pt-1">
            {(["prev", "next"] as const).map((dir) => (
              <button
                key={dir}
                type="button"
                onClick={() => go(dir)}
                aria-label={dir === "prev" ? t.register.prevPhoto : t.register.nextPhoto}
                className="flex h-8 w-8 items-center justify-center rounded-full border border-foreground/60 text-foreground/80 transition-colors hover:bg-accent hover:text-foreground"
              >
                {dir === "prev" ? <ArrowLeft className="h-4 w-4" /> : <ArrowRight className="h-4 w-4" />}
              </button>
            ))}
          </div>
        )}
        {count > 0 && !readOnly && remaining > 0 && (
          <label
            title={t.register.uploadPhoto}
            className="flex h-16 w-16 cursor-pointer items-center justify-center rounded-lg border border-dashed text-muted-foreground transition-colors hover:bg-accent/50"
          >
            {loading ? <Loader2 className="h-5 w-5 animate-spin" /> : <ImagePlus className="h-5 w-5" />}
            {fileInput}
          </label>
        )}
      </div>
    </div>
  );
}

function MultiPhotoUpload({
  label,
  values,
  onChange,
  readOnly,
  max = MAX_PHOTOS,
}: {
  label: string;
  values: string[];
  onChange: (dataUrls: string[]) => void;
  readOnly?: boolean;
  /** จำนวนรูปสูงสุดที่แนบได้ (ค่าเริ่มต้น = MAX_PHOTOS) */
  max?: number;
}) {
  const { t } = useI18n();
  const { loading, remaining, handleFiles, removeAt } = usePhotoUploader(values, onChange, max);

  return (
    <div className="space-y-2">
      <Label>{label}</Label>
      <div className="flex flex-wrap gap-3">
        {values.map((v, idx) => (
          <div key={idx} className="relative w-fit">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={v}
              alt={`${label} ${idx + 1}`}
              className="h-28 w-28 rounded-lg border object-cover"
            />
            {!readOnly && <RemovePhotoButton onClick={() => removeAt(idx)} />}
          </div>
        ))}
        {!readOnly && remaining > 0 && (
          <label className="flex h-28 w-28 cursor-pointer flex-col items-center justify-center gap-1.5 rounded-lg border border-dashed text-xs text-muted-foreground transition-colors hover:bg-accent/50">
            {loading ? (
              <Loader2 className="h-5 w-5 animate-spin" />
            ) : (
              <>
                <ImagePlus className="h-5 w-5" />
                {t.register.uploadPhoto}
              </>
            )}
            <input
              type="file"
              accept="image/*"
              multiple
              className="hidden"
              disabled={loading}
              onChange={(e) => handleFiles(e.target.files)}
            />
          </label>
        )}
        {readOnly && values.length === 0 && (
          <p className="text-xs text-muted-foreground">{t.register.noPhotos}</p>
        )}
      </div>
    </div>
  );
}

type CustomerForm = {
  name: string;
  nickname: string;
  phone: string;
  email: string;
  lineId: string;
  address: string;
  petInstagram: string;
  preferredLanguage: "TH" | "EN";
  note: string;
};

const emptyCustomer: CustomerForm = {
  name: "",
  nickname: "",
  phone: "",
  email: "",
  lineId: "",
  address: "",
  petInstagram: "",
  preferredLanguage: "TH",
  note: "",
};

function AgeDisplay({ birthDate }: { birthDate: string }) {
  const { t } = useI18n();
  if (!birthDate) {
    return <p className="text-xs text-muted-foreground">{t.register.ageUnknown}</p>;
  }
  const parsed = new Date(`${birthDate}T00:00:00`);
  if (isNaN(parsed.getTime())) return null;
  const { years, months } = ageFromBirthDate(parsed);
  return (
    <p className="text-[11px] font-medium text-foreground">
      {t.register.ageLabel}
      {years > 0 ? `${t.register.ageYears(years)} ` : ""}
      {t.register.ageMonths(months)}
    </p>
  );
}

/**
 * ช่องข้อมูลยาเห็บหมัดของสัตว์เลี้ยง — ลูกค้าพิมพ์ชื่อเอง ระบบช่วยจับคู่กับฐานข้อมูลยา (ไม่ใช้ AI)
 * - ข้อความที่พิมพ์เก็บไว้เสมอ
 * - เจอชื่อใกล้เคียง: แสดงชื่อเต็ม + สูตรให้ลูกค้ากดเลือกยืนยันเอง (ไม่เลือกให้อัตโนมัติ แม้ตรงเป๊ะ)
 * - เจอหลายสูตร: ให้เลือกสูตร หรือแนบรูปกล่องยา / หลักฐานจากคลินิก
 * - ไม่เจอ: บันทึกได้ แต่ไม่มีระยะคุ้มครอง จนกว่าแอดมินตรวจสอบ
 * การกรอกเองไม่ใช่การยืนยันว่าให้ยาจริง — สถานะแหล่งข้อมูลเริ่มที่ "ลูกค้าแจ้ง" เสมอ
 */
function FleaTickFields({
  pet,
  catalog,
  readOnly,
  onChange,
}: {
  pet: PetForm;
  catalog: FleaTickProductInfo[];
  readOnly?: boolean;
  onChange: (patch: Partial<PetForm>) => void;
}) {
  const { t } = useI18n();
  const typed = pet.fleaTickMedicine.trim().length >= 2;

  return (
    <>
      <div className="space-y-2">
        <Label className="flex items-center gap-1">
          <Bug className="h-3.5 w-3.5" /> {t.orders.form.lastFleaTickDateLabel}
        </Label>
        <ThaiDatePicker
          max={toThaiDateStr(new Date())}
          value={pet.lastFleaTickDate}
          onChange={(v) => onChange({ lastFleaTickDate: v })}
          disabled={readOnly}
        />
      </div>
      <div className="space-y-2">
        <Label>{t.orders.form.fleaTickMedicineNameLabel}</Label>
        <MedicineNameField
          value={pet.fleaTickMedicine}
          productId={pet.fleaTickProductId ?? null}
          species={pet.species}
          catalog={catalog}
          onChange={(patch) => onChange(patch)}
          readOnly={readOnly}
          showNoMatchHint
          inputClassName=""
        />
      </div>
      {(typed || (pet.fleaTickEvidenceUrls?.length ?? 0) > 0) && (
        <div className="sm:col-span-2">
          <MultiPhotoUpload
            label={t.fleaTick.evidenceLabel}
            values={pet.fleaTickEvidenceUrls ?? []}
            onChange={(urls) => onChange({ fleaTickEvidenceUrls: urls })}
            readOnly={readOnly}
          />
        </div>
      )}
    </>
  );
}

export function RegisterForm({
  mode = "create",
  customerId,
  initialCustomer,
  initialPets,
  footer,
  onSubmit,
  onSuccess,
}: {
  mode?: "create" | "edit" | "view";
  customerId?: string;
  initialCustomer?: CustomerForm;
  initialPets?: PetForm[];
  /** เนื้อหาเสริมต่อท้าย (เช่น สรุปยอดใช้จ่าย/ประวัติการใช้บริการ) — ใช้กับหน้าประวัติลูกค้าเท่านั้น */
  footer?: React.ReactNode;
  /** ปลายทางบันทึกข้อมูลแบบอื่นนอกจากพนักงาน (เช่น ลูกค้าลงทะเบียนเองผ่าน LINE) — ไม่ระบุ = ใช้ createCustomerWithPets/updateCustomerWithPets ตามเดิม
   * รับ/คืนค่าแบบเดียวกับ createCustomerWithPets (unknown เข้า ActionResult ออก) เพราะฝั่งรับไป Zod-parse เองอยู่แล้ว */
  onSubmit?: (args: { customer: unknown; pets: unknown }) => Promise<ActionResult>;
  /** พาไปหน้าอื่นหลังบันทึกสำเร็จ นอกเหนือจากค่าเริ่มต้น (ไปหน้ารายละเอียดลูกค้าฝั่งพนักงาน) */
  onSuccess?: (id: string | undefined, message: string | undefined) => void;
}) {
  const { t } = useI18n();
  const router = useRouter();
  const isEdit = mode === "edit";
  const readOnly = mode === "view";
  // โหมดดูอย่างเดียว (หน้าประวัติลูกค้า): แยกข้อมูลเจ้าของและสัตว์เลี้ยงแต่ละตัวเป็นแท็บ
  // แท็บ 0 = ข้อมูลเจ้าของ, แท็บ 1..n = สัตว์เลี้ยงตัวที่ 1..n
  const tabbed = readOnly;
  const [activeTab, setActiveTab] = useState(0);
  const formRef = useRef<HTMLFormElement>(null);
  const [isPending, startTransition] = useTransition();

  const [customer, setCustomer] = useState<CustomerForm>(initialCustomer ?? emptyCustomer);
  const [pets, setPets] = useState<PetForm[]>(
    initialPets && initialPets.length > 0 ? initialPets.map((p) => ({ ...emptyPet, ...p })) : [{ ...emptyPet }]
  );

  // ฐานข้อมูลยาเห็บหมัด — โหลดครั้งเดียวไว้ช่วยจับคู่ชื่อที่พิมพ์ (ข้อมูลสาธารณะ ใช้ได้ทั้งหน้าลูกค้าและพนักงาน)
  const [fleaCatalog, setFleaCatalog] = useState<FleaTickProductInfo[]>([]);
  useEffect(() => {
    let active = true;
    getFleaTickCatalog()
      .then((rows) => {
        if (active) setFleaCatalog(rows);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  // โหมดกรอก/แก้ไข: สัตว์เลี้ยงหลายตัวแสดงเป็นแท็บ เห็นทีละตัว (ไม่ต้องเลื่อนลงไปหา)
  const [activePet, setActivePet] = useState(0);

  function updatePet(i: number, patch: Partial<PetForm>) {
    setPets((prev) => prev.map((p, idx) => (idx === i ? { ...p, ...patch } : p)));
  }

  function addPet() {
    setPets((prev) => [...prev, { ...emptyPet }]);
    setActivePet(pets.length);
  }

  function removePet(i: number) {
    setPets((prev) => prev.filter((_, idx) => idx !== i));
    setActivePet(Math.max(0, Math.min(i, pets.length - 2)));
  }

  // ช่องบังคับที่อยู่ในแท็บสัตว์เลี้ยงซึ่งถูกซ่อน เบราว์เซอร์จะบล็อกการส่งฟอร์มโดยไม่แจ้งเตือน
  // — ตรวจก่อนที่เบราว์เซอร์จะ validate (ตอนกดปุ่มบันทึก/กด Enter) แล้วสลับไปแท็บนั้นให้
  function revealInvalidPetTab(e: React.MouseEvent) {
    const invalid = formRef.current?.querySelector<HTMLInputElement>(":invalid");
    const panel = invalid?.closest<HTMLElement>("[data-pet-tab]");
    if (!invalid || !panel) return;
    const idx = Number(panel.dataset.petTab);
    if (idx === activePet) return;
    e.preventDefault();
    setActivePet(idx);
    setTimeout(() => {
      invalid.focus?.();
      invalid.reportValidity?.();
    }, 0);
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    // ช่องบังคับที่อยู่ในแท็บซึ่งถูกซ่อนอยู่ เบราว์เซอร์จะไม่แจ้งเตือนให้ — สลับไปแท็บนั้นก่อนตรวจ
    if (tabbed) {
      const invalid = formRef.current?.querySelector<HTMLElement>(":invalid");
      const panel = invalid?.closest<HTMLElement>("[data-detail-tab]");
      if (panel) {
        const idx = Number(panel.dataset.detailTab);
        if (idx !== activeTab) {
          setActiveTab(idx);
          setTimeout(() => {
            const el = invalid as HTMLInputElement;
            el.focus?.();
            el.reportValidity?.();
          }, 0);
          return;
        }
      }
    }
    const missingPhotoIdx = pets.findIndex((p) => p.photoUrls.length === 0);
    if (missingPhotoIdx !== -1) {
      if (tabbed) setActiveTab(missingPhotoIdx + 1);
      else setActivePet(missingPhotoIdx);
      toast.error(t.register.saveErrorTitle, { description: t.register.petPhotoRequired });
      return;
    }
    const missingVaccineIdx = pets.findIndex((p) => p.vaccinePhotoUrls.length < MIN_VACCINE_PHOTOS);
    if (missingVaccineIdx !== -1) {
      if (tabbed) setActiveTab(missingVaccineIdx + 1);
      else setActivePet(missingVaccineIdx);
      toast.error(t.register.saveErrorTitle, { description: t.register.vaccinePhotoRequired });
      return;
    }
    startTransition(async () => {
      const petsPayload = pets.map((p) => ({
        ...p,
        weightKg: p.weightKg ? Number(p.weightKg) : undefined,
      }));
      const res = onSubmit
        ? await onSubmit({ customer, pets: petsPayload })
        : isEdit && customerId
          ? await updateCustomerWithPets({ customerId, customer, pets: petsPayload })
          : await createCustomerWithPets({ customer, pets: petsPayload });
      if (!res.ok) {
        toast.error(t.register.saveErrorTitle, { description: res.error });
        return;
      }
      toast.success(t.register.saveSuccessTitle, { description: res.message ?? t.register.saveSuccess });
      if (onSuccess) onSuccess(res.id ?? customerId, res.message);
      else router.push(`/customers/${res.id ?? customerId}`);
    });
  }

  return (
    <form ref={formRef} onSubmit={handleSubmit} className="space-y-6">
      {tabbed && (
        <div className="max-w-full overflow-x-auto pb-1">
          <div
            role="tablist"
            className="inline-flex w-max max-w-full flex-wrap items-center gap-1 rounded-3xl bg-white p-1 shadow-sm ring-1 ring-pink-100 sm:rounded-full dark:bg-card dark:ring-border"
          >
            {[
              { key: "owner", label: t.register.ownerInfoTitle },
              ...pets.map((p, i) => ({
                key: p.id ?? `pet-${i}`,
                label: p.name.trim() || t.register.petNumberTitle(i + 1),
              })),
            ].map((tab, idx) => (
              <button
                key={tab.key}
                type="button"
                role="tab"
                aria-selected={activeTab === idx}
                onClick={() => setActiveTab(idx)}
                className={
                  "rounded-full px-5 py-2 text-sm whitespace-nowrap transition-all " +
                  (activeTab === idx
                    ? "bg-[#E0457B] font-semibold text-white shadow-sm"
                    : "font-medium text-neutral-600 hover:bg-pink-50 hover:text-neutral-900 dark:text-neutral-300 dark:hover:bg-accent dark:hover:text-white")
                }
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Section 1: ข้อมูลเจ้าของ */}
      <div data-detail-tab={0} className={tabbed && activeTab !== 0 ? "hidden" : undefined}>
      <Card>
        <CardHeader>
          <CardTitle className="text-base">{t.register.ownerInfoTitle}</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-2">
            <Label>{t.register.ownerNameLabel}</Label>
            <Input
              value={customer.name}
              onChange={(e) => setCustomer({ ...customer, name: e.target.value })}
              required
              disabled={readOnly}
            />
          </div>
          <div className="space-y-2">
            <Label>{t.register.nicknameLabel}</Label>
            <Input
              value={customer.nickname}
              onChange={(e) => setCustomer({ ...customer, nickname: e.target.value })}
              disabled={readOnly}
            />
          </div>
          <div className="space-y-2">
            <Label>{t.register.phoneLabel}</Label>
            <Input
              value={customer.phone}
              onChange={(e) => setCustomer({ ...customer, phone: e.target.value })}
              required
              disabled={readOnly}
            />
          </div>
          <div className="space-y-2">
            <Label>{t.register.lineIdLabel}</Label>
            <Input
              value={customer.lineId}
              onChange={(e) => setCustomer({ ...customer, lineId: e.target.value })}
              disabled={readOnly}
            />
          </div>
          <div className="space-y-2 sm:col-span-2">
            <Label>{t.register.addressLabel}</Label>
            <Textarea
              value={customer.address}
              onChange={(e) => setCustomer({ ...customer, address: e.target.value })}
              rows={2}
              disabled={readOnly}
            />
          </div>
          <div className="space-y-2">
            <Label>{t.register.petInstagramLabel}</Label>
            <Input
              value={customer.petInstagram}
              onChange={(e) => setCustomer({ ...customer, petInstagram: e.target.value })}
              disabled={readOnly}
            />
          </div>
        </CardContent>
      </Card>
      </div>

      {/* Section 2: ข้อมูลสัตว์เลี้ยงรายตัว */}
      {pets.map((pet, i) => (
        <div
          key={i}
          data-detail-tab={i + 1}
          data-pet-tab={readOnly ? undefined : i}
          className={(tabbed ? activeTab !== i + 1 : activePet !== i) ? "hidden" : undefined}
        >
        <Card>
          <CardHeader>
            {!readOnly && pets.length > 1 ? (
              // จอมือถือ: แท็บลงไปเป็นแถวที่ 2 เต็มความกว้าง (ไม่ชนกับปุ่มเพิ่ม/ลบ)
              <div
                role="tablist"
                className="col-span-2 row-start-2 flex min-w-0 flex-wrap items-center gap-1.5 pt-1 sm:col-span-1 sm:row-start-1 sm:pt-0"
              >
                {pets.map((p, idx) => (
                  <button
                    key={idx}
                    type="button"
                    role="tab"
                    aria-selected={activePet === idx}
                    onClick={() => setActivePet(idx)}
                    className={
                      "flex items-center gap-1.5 rounded-full px-4 py-1.5 text-sm whitespace-nowrap transition-all " +
                      (activePet === idx
                        ? "bg-[#E0457B] font-semibold text-white shadow-sm"
                        : "font-medium text-neutral-600 ring-1 ring-pink-100 hover:bg-pink-50 hover:text-neutral-900 dark:text-neutral-300 dark:ring-border dark:hover:bg-accent dark:hover:text-white")
                    }
                  >
                    <SpeciesIcon species={p.species} className="h-4 w-4" />
                    {p.name.trim() || t.register.petTabLabel(idx + 1)}
                  </button>
                ))}
              </div>
            ) : (
              <CardTitle className="flex items-center gap-2 text-base">
                <SpeciesIcon species={pet.species} className="h-5 w-5" />
                {t.register.petNumberTitle(i + 1)}
              </CardTitle>
            )}
            {!readOnly && (
              <CardAction className={"flex items-center gap-1" + (pets.length > 1 ? " row-span-1 sm:row-span-2" : "")}>
                {pets.length > 1 && !pet.id && (
                  <Button type="button" variant="ghost" size="icon" onClick={() => removePet(i)}>
                    <Trash2 className="text-destructive" />
                  </Button>
                )}
                <Button type="button" variant="outline" onClick={addPet}>
                  <Plus /> {t.register.addAnotherPet}
                </Button>
              </CardAction>
            )}
          </CardHeader>
          <CardContent className="space-y-4">
            {/* ข้อมูลหลัก 2 คอลัมน์ทางซ้าย + รูปสัตว์เลี้ยงคอลัมน์ขวา (จอเล็ก: รูปอยู่บนสุด) */}
            <div className="grid gap-4 md:grid-cols-3">
            <div className="grid content-start gap-4 sm:grid-cols-2 md:col-span-2">
            <div className="space-y-2">
              <Label>{t.register.petNameLabel}</Label>
              <Input
                value={pet.name}
                onChange={(e) => updatePet(i, { name: e.target.value })}
                required
                disabled={readOnly}
              />
            </div>
            <div className="space-y-2">
              <Label>{t.register.speciesLabel}</Label>
              <Select
                value={pet.species}
                onValueChange={(v) => {
                  const species = v as "DOG" | "CAT" | "SMALL_PET";
                  const chosen = fleaCatalog.find((p) => p.id === pet.fleaTickProductId);
                  if (!chosen || fitsSpecies(chosen, species)) {
                    updatePet(i, { species });
                  } else {
                    updatePet(i, {
                      species,
                      fleaTickProductId: null,
                      fleaTickMedicine: pet.fleaTickMedicine === chosen.name ? "" : pet.fleaTickMedicine,
                    });
                  }
                }}
                items={{
                  DOG: t.labels.species.DOG,
                  CAT: t.labels.species.CAT,
                  SMALL_PET: t.labels.species.SMALL_PET,
                }}
                disabled={readOnly}
              >
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="DOG">{t.labels.species.DOG}</SelectItem>
                  <SelectItem value="CAT">{t.labels.species.CAT}</SelectItem>
                  <SelectItem value="SMALL_PET">{t.labels.species.SMALL_PET}</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>{t.register.breedLabel}</Label>
              <Input
                value={pet.breed}
                onChange={(e) => updatePet(i, { breed: e.target.value })}
                required
                disabled={readOnly}
              />
            </div>
            <div className="space-y-2">
              <Label>{t.register.genderLabel}</Label>
              <Select
                value={pet.gender}
                onValueChange={(v) =>
                  updatePet(i, { gender: v as PetForm["gender"] })
                }
                items={{
                  MALE: t.customers.petDialog.male,
                  FEMALE: t.customers.petDialog.female,
                  UNKNOWN: t.customers.petDialog.unknown,
                }}
                disabled={readOnly}
              >
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="MALE">{t.customers.petDialog.male}</SelectItem>
                  <SelectItem value="FEMALE">{t.customers.petDialog.female}</SelectItem>
                  <SelectItem value="UNKNOWN">{t.customers.petDialog.unknown}</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>{t.register.birthDateLabel}</Label>
              <ThaiDatePicker
                value={pet.birthDate}
                max={toThaiDateStr(new Date())}
                onChange={(v) => updatePet(i, { birthDate: v })}
                required
                disabled={readOnly}
              />
              <AgeDisplay birthDate={pet.birthDate} />
            </div>
            <div className="space-y-2">
              <Label>{t.register.weightLabel}</Label>
              <Input
                type="number"
                step="0.01"
                min={0}
                value={pet.weightKg}
                onChange={(e) => updatePet(i, { weightKg: e.target.value })}
                onKeyDown={(e) => {
                  if (["e", "E", "+", "-"].includes(e.key)) e.preventDefault();
                }}
                required
                disabled={readOnly}
              />
            </div>
            <div className="space-y-2">
              <Label>{t.register.colorLabel}</Label>
              <Input
                value={pet.color}
                onChange={(e) => updatePet(i, { color: e.target.value })}
                required
                disabled={readOnly}
              />
            </div>
            <div className="space-y-2">
              <Label>{t.register.neuteredLabel}</Label>
              <Select
                value={pet.neutered ? "yes" : "no"}
                onValueChange={(v) => updatePet(i, { neutered: v === "yes" })}
                items={{ yes: t.register.neuteredYes, no: t.register.neuteredNo }}
                disabled={readOnly}
              >
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="yes">{t.register.neuteredYes}</SelectItem>
                  <SelectItem value="no">{t.register.neuteredNo}</SelectItem>
                </SelectContent>
              </Select>
            </div>
            </div>
            <div className="order-first md:order-none">
              <PetPhotoUpload
                label={t.register.petPhotoLabel}
                values={pet.photoUrls}
                onChange={(v) => updatePet(i, { photoUrls: v })}
                readOnly={readOnly}
              />
            </div>
            </div>
            <MultiPhotoUpload
              label={t.register.vaccinePhotoLabel(MIN_VACCINE_PHOTOS, MAX_VACCINE_PHOTOS)}
              values={pet.vaccinePhotoUrls}
              onChange={(v) => updatePet(i, { vaccinePhotoUrls: v })}
              max={MAX_VACCINE_PHOTOS}
              readOnly={readOnly}
            />
            <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label className="flex items-center gap-1">
                <Syringe className="h-3.5 w-3.5" /> {t.register.vaccine5in1Label}
              </Label>
              <ThaiDatePicker
                value={pet.vaccine5in1Date}
                onChange={(v) => updatePet(i, { vaccine5in1Date: v })}
                disabled={readOnly}
              />
            </div>
            <div className="space-y-2">
              <Label className="flex items-center gap-1">
                <Syringe className="h-3.5 w-3.5" /> {t.register.rabiesVaccineLabel}
              </Label>
              <ThaiDatePicker
                value={pet.rabiesVaccineDate}
                onChange={(v) => updatePet(i, { rabiesVaccineDate: v })}
                disabled={readOnly}
              />
            </div>
            <FleaTickFields
              pet={pet}
              catalog={fleaCatalog}
              readOnly={readOnly}
              onChange={(patch) => updatePet(i, patch)}
            />
            </div>
            <div className="space-y-2">
              <Label>{t.register.personalityLabel}</Label>
              <Textarea
                value={pet.personality}
                onChange={(e) => updatePet(i, { personality: e.target.value })}
                rows={2}
                required
                disabled={readOnly}
              />
            </div>
            <div className="space-y-2">
              <Label className="text-destructive">{t.register.aggressiveNotesLabel}</Label>
              <Textarea
                value={pet.aggressiveNotes}
                onChange={(e) => updatePet(i, { aggressiveNotes: e.target.value })}
                rows={2}
                required
                disabled={readOnly}
              />
            </div>
            <div className="space-y-2">
              <Label>{t.register.allergiesLabel}</Label>
              <Textarea
                value={pet.allergies}
                onChange={(e) => updatePet(i, { allergies: e.target.value })}
                rows={2}
                required
                disabled={readOnly}
              />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label>{t.register.foodNoteLabel}</Label>
              <Textarea
                value={pet.foodNote}
                onChange={(e) => updatePet(i, { foodNote: e.target.value })}
                rows={2}
                required
                disabled={readOnly}
              />
            </div>
            <div className="space-y-2">
              <Label>{t.register.medicationNoteLabel}</Label>
              <Textarea
                value={pet.medicationNote}
                onChange={(e) => updatePet(i, { medicationNote: e.target.value })}
                rows={2}
                required
                disabled={readOnly}
              />
            </div>
            </div>
            <div className="space-y-2">
              <Label>{t.register.noteLabel}</Label>
              <Textarea
                value={pet.note}
                onChange={(e) => updatePet(i, { note: e.target.value })}
                rows={2}
                disabled={readOnly}
              />
            </div>
          </CardContent>
        </Card>
        </div>
      ))}

      {/* Section ล่างสุด: ภาษาที่เลือก — ไม่แสดงในโหมดดูอย่างเดียว (หน้าประวัติลูกค้า) */}
      {!readOnly && (
        <Card>
          <CardContent className="max-w-xs space-y-2">
            <Label>{t.register.preferredLanguageLabel}</Label>
            <Select
              value={customer.preferredLanguage}
              onValueChange={(v) =>
                setCustomer({ ...customer, preferredLanguage: (v as "TH" | "EN") ?? "TH" })
              }
              items={{ TH: t.language.th, EN: t.language.en }}
            >
              <SelectTrigger className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="TH">{t.language.th}</SelectItem>
                <SelectItem value="EN">{t.language.en}</SelectItem>
              </SelectContent>
            </Select>
          </CardContent>
        </Card>
      )}

      {footer}

      {!readOnly && (
        <div className="flex justify-end">
          <Button type="submit" disabled={isPending} onClick={revealInvalidPetTab}>
            {isPending ? <Loader2 className="animate-spin" /> : <Save />}
            {t.register.saveData}
          </Button>
        </div>
      )}
    </form>
  );
}
