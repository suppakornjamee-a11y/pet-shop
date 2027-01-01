import { cookies } from "next/headers";
import { prisma } from "@/lib/prisma";
import { getSessionUser } from "@/lib/auth-helpers";
import { isManagerRole } from "@/lib/roles";
import type { Role } from "@/generated/prisma/enums";
import { MULTI_BRANCH_ENABLED } from "@/lib/branch-flag";

export const DEFAULT_BRANCH_CODE = "BKK";
export const BRANCH_FILTER_COOKIE = "branchFilter";
export const ALL_BRANCHES = "all";

export type BranchInfo = {
  id: string;
  code: string;
  name: string;
  nameEn: string;
  address: string | null;
  phone: string | null;
  isActive: boolean;
};

export type BranchScopeUser = {
  id: string;
  role: Role;
  branchId: string | null;
};

export type BranchScope = {
  user: BranchScopeUser;
  isManager: boolean;
  branches: BranchInfo[];
  /** สาขาที่ใช้กรองรายการ — null = ทุกสาขา (ผู้จัดการเท่านั้น) */
  filterBranchId: string | null;
  /** รหัสสาขาที่เลือก หรือ "all" */
  filterValue: string;
  /** สาขาที่ใช้ตอนสร้าง/แก้ไขรายการที่ผูกสาขา — ผู้จัดการที่ดูทุกสาขาจะเป็น null */
  writeBranchId: string | null;
  writeBranch: BranchInfo | null;
};

const branchSelect = {
  id: true,
  code: true,
  name: true,
  nameEn: true,
  address: true,
  phone: true,
  isActive: true,
} as const;

export function branchDisplayName(
  branch: { name: string; nameEn: string } | null | undefined,
  locale: string
): string {
  if (!branch) return "";
  return locale === "en" ? branch.nameEn : branch.name;
}

export async function listActiveBranches(): Promise<BranchInfo[]> {
  return prisma.branch.findMany({
    where: { isActive: true },
    orderBy: { code: "asc" },
    select: branchSelect,
  });
}

export async function getDefaultBranch(): Promise<BranchInfo> {
  const bkk = await prisma.branch.findUnique({
    where: { code: DEFAULT_BRANCH_CODE },
    select: branchSelect,
  });
  if (bkk) return bkk;
  const first = await prisma.branch.findFirst({
    where: { isActive: true },
    orderBy: { code: "asc" },
    select: branchSelect,
  });
  if (!first) throw new Error("ยังไม่มีสาขาในระบบ");
  return first;
}

/** LIFF / public booking ใน Phase 1 — ไม่ส่ง branchId มาให้ใช้สาขากรุงเทพ */
export async function resolvePublicBranchId(requested?: string | null): Promise<string> {
  if (requested) {
    const found = await prisma.branch.findFirst({
      where: {
        isActive: true,
        OR: [{ id: requested }, { code: requested.toUpperCase() }],
      },
      select: { id: true },
    });
    if (found) return found.id;
  }
  return (await getDefaultBranch()).id;
}

function normalizeRequested(value: string | null | undefined): string | null {
  if (!value) return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  if (trimmed.toLowerCase() === ALL_BRANCHES) return ALL_BRANCHES;
  return trimmed;
}

/**
 * ขอบเขตสาขาฝั่งเซิร์ฟเวอร์ — ใช้ร่วมกันทุก API / หน้าหลังบ้าน
 * พนักงานที่ผูกสาขาถูกบังคับใช้ session.branchId เสมอ ไม่สน query/body
 * ผู้จัดการเลือกดูทุกสาขา หรือกรอง BKK / CHO ได้
 */
export async function getBranchScope(requested?: string | null): Promise<BranchScope> {
  const user = await getSessionUser();
  if (!user) {
    throw new Error("UNAUTHENTICATED");
  }

  const branches = await listActiveBranches();
  const cookieStore = await cookies();
  const fromCookie = cookieStore.get(BRANCH_FILTER_COOKIE)?.value ?? null;
  const requestedNorm = normalizeRequested(requested) ?? normalizeRequested(fromCookie);

  if (!isManagerRole(user.role)) {
    const lockedId = user.branchId ?? (await getDefaultBranch()).id;
    const locked = branches.find((b) => b.id === lockedId) ?? (await getDefaultBranch());
    return {
      user: { id: user.id, role: user.role, branchId: locked.id },
      isManager: false,
      branches,
      filterBranchId: locked.id,
      filterValue: locked.code,
      writeBranchId: locked.id,
      writeBranch: locked,
    };
  }

  // ปิดหลายสาขา: ไม่สน cookie/query ใดๆ ผู้จัดการใช้สาขาเริ่มต้นเสมอ (ไม่มีโหมด "ทุกสาขา" ที่เขียนข้อมูลไม่ได้)
  if (!MULTI_BRANCH_ENABLED) {
    const only = await getDefaultBranch();
    return {
      user: { id: user.id, role: user.role, branchId: null },
      isManager: true,
      branches,
      filterBranchId: only.id,
      filterValue: only.code,
      writeBranchId: only.id,
      writeBranch: only,
    };
  }

  if (!requestedNorm || requestedNorm === ALL_BRANCHES) {
    return {
      user: { id: user.id, role: user.role, branchId: null },
      isManager: true,
      branches,
      filterBranchId: null,
      filterValue: ALL_BRANCHES,
      writeBranchId: null,
      writeBranch: null,
    };
  }

  const match =
    branches.find((b) => b.id === requestedNorm) ??
    branches.find((b) => b.code.toUpperCase() === requestedNorm.toUpperCase());
  const selected = match ?? branches[0] ?? (await getDefaultBranch());
  return {
    user: { id: user.id, role: user.role, branchId: null },
    isManager: true,
    branches,
    filterBranchId: selected.id,
    filterValue: selected.code,
    writeBranchId: selected.id,
    writeBranch: selected,
  };
}

/** where clause สำหรับตารางที่ผูกสาขา — ผู้จัดการดูทุกสาขาได้ก้อนว่าง */
export function branchWhere(scope: Pick<BranchScope, "filterBranchId">): { branchId?: string } {
  return scope.filterBranchId ? { branchId: scope.filterBranchId } : {};
}

export function requestedBranchParam(
  searchParams: Record<string, string | string[] | undefined> | { branch?: string | string[] }
): string | undefined {
  return typeof searchParams.branch === "string" ? searchParams.branch : undefined;
}

/** ต่อรหัสสาขาในลิงก์ เมื่อผู้จัดการกำลังกรองสาขาใดสาขาหนึ่ง */
export function withBranchQuery(path: string, filterValue: string | null | undefined): string {
  if (!filterValue || filterValue === ALL_BRANCHES) return path;
  const join = path.includes("?") ? "&" : "?";
  return `${path}${join}branch=${encodeURIComponent(filterValue)}`;
}

export function canAccessBranch(
  user: { role: Role; branchId: string | null },
  branchId: string | null | undefined
): boolean {
  if (isManagerRole(user.role)) return true;
  if (!branchId) return false;
  return user.branchId === branchId;
}

export function canMutateBranchRecord(
  user: { role: Role; branchId: string | null },
  branchId: string | null | undefined
): boolean {
  return canAccessBranch(user, branchId);
}

export async function requireWriteBranch(
  requested?: string | null
): Promise<{ ok: true; scope: BranchScope; branchId: string; branch: BranchInfo } | { ok: false; error: string }> {
  const scope = await getBranchScope(requested);
  if (!scope.writeBranchId || !scope.writeBranch) {
    return { ok: false, error: "กรุณาเลือกสาขาก่อนบันทึกรายการ" };
  }
  return { ok: true, scope, branchId: scope.writeBranchId, branch: scope.writeBranch };
}

export async function assertOrderBranchAccess(
  user: { role: Role; branchId: string | null },
  order: { branchId: string } | null
): Promise<{ ok: true } | { ok: false; error: string }> {
  if (!order) return { ok: false, error: "ไม่พบออเดอร์" };
  if (!canMutateBranchRecord(user, order.branchId)) {
    return { ok: false, error: "ไม่มีสิทธิ์แก้ไขออเดอร์ของสาขาอื่น" };
  }
  return { ok: true };
}
