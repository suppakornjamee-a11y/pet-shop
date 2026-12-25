import type { Role } from "@/generated/prisma/enums";

/** ผู้จัดการภาพรวมทุกสาขา */
export function isManagerRole(role: Role | string | null | undefined): boolean {
  return role === "MANAGER";
}

/** สิทธิ์ระดับแอดมินภายในสาขา หรือผู้จัดการภาพรวม */
export function isAdminLikeRole(role: Role | string | null | undefined): boolean {
  return role === "ADMIN" || role === "MANAGER";
}

/** พนักงานที่ผูกสาขาตายตัว (ไม่ใช่ผู้จัดการภาพรวม) */
export function isBranchLockedRole(role: Role | string | null | undefined): boolean {
  return role !== "MANAGER";
}
