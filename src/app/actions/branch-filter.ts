"use server";

import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth-helpers";
import { ALL_BRANCHES, BRANCH_FILTER_COOKIE } from "@/lib/branch";
import { isManagerRole } from "@/lib/roles";

export async function setBranchFilter(value: string) {
  const user = await requireUser();
  if (!isManagerRole(user.role)) return;
  const next = value.trim() || ALL_BRANCHES;
  const store = await cookies();
  store.set(BRANCH_FILTER_COOKIE, next, {
    path: "/",
    sameSite: "lax",
    httpOnly: true,
    maxAge: 60 * 60 * 24 * 30,
  });
  revalidatePath("/", "layout");
}
