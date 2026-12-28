"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Loader2, Save, Plus, Pencil, Trash2, ShieldCheck, User as UserIcon, Scissors } from "lucide-react";
import { createUser, updateUser, deleteUser } from "@/app/actions/settings";
import type { Role, GroomerLevel } from "@/generated/prisma/enums";
import { useI18n } from "@/components/i18n-provider";
import { useConfirm } from "@/components/confirm-provider";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { SortableHead, useTableSort } from "@/components/ui/sortable-table";
import { TablePagination, useTablePagination } from "@/components/ui/table-pagination";
import { MULTI_BRANCH_ENABLED } from "@/lib/branch-flag";

type User = {
  id: string;
  username: string;
  name: string;
  email: string | null;
  role: Role;
  active: boolean;
  groomerLevel: GroomerLevel | null;
  branchId: string | null;
  branchName: string | null;
  branchNameEn: string | null;
};

export function UserManager({
  users,
  currentUserId,
  isManager,
  branches,
}: {
  users: User[];
  currentUserId: string;
  isManager: boolean;
  branches: { id: string; code: string; name: string; nameEn: string }[];
}) {
  const { t, locale } = useI18n();
  // คอลัมน์/ช่องเลือกสาขา แสดงเฉพาะตอนเปิดระบบหลายสาขา (ปิดอยู่: ผู้ใช้ใหม่เป็นของสาขาแรกโดยอัตโนมัติ)
  const showBranch = isManager && MULTI_BRANCH_ENABLED;
  const confirm = useConfirm();
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<User | null>(null);
  const sort = useTableSort<User>(users, {
    name: (u) => u.name,
    username: (u) => u.username,
    email: (u) => u.email,
    role: (u) => u.role,
    active: (u) => (u.active ? 1 : 0),
  });
  const pagination = useTablePagination(sort.sorted);
  const [form, setForm] = useState({
    username: "",
    name: "",
    email: "",
    password: "",
    role: "USER" as Role,
    active: true,
    groomerLevel: "JUNIOR" as GroomerLevel,
    branchId: branches[0]?.id ?? "",
  });

  function openNew() {
    setEditing(null);
    setForm({
      username: "",
      name: "",
      email: "",
      password: "",
      role: "USER",
      active: true,
      groomerLevel: "JUNIOR",
      branchId: branches[0]?.id ?? "",
    });
    setOpen(true);
  }
  function openEdit(u: User) {
    setEditing(u);
    setForm({
      username: u.username,
      name: u.name,
      email: u.email ?? "",
      password: "",
      role: u.role,
      active: u.active,
      groomerLevel: u.groomerLevel ?? "JUNIOR",
      branchId: u.branchId ?? branches[0]?.id ?? "",
    });
    setOpen(true);
  }

  function save() {
    startTransition(async () => {
      const res = editing
        ? await updateUser({
            id: editing.id,
            name: form.name,
            email: form.email || undefined,
            role: form.role,
            active: form.active,
            password: form.password || undefined,
            groomerLevel: form.role === "GROOMER" ? form.groomerLevel : undefined,
            branchId: form.role === "MANAGER" ? null : form.branchId,
          })
        : await createUser({
            username: form.username,
            name: form.name,
            email: form.email || undefined,
            password: form.password,
            role: form.role,
            groomerLevel: form.role === "GROOMER" ? form.groomerLevel : undefined,
            branchId: form.role === "MANAGER" ? null : form.branchId,
          });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success(res.message);
      setOpen(false);
      router.refresh();
    });
  }

  async function remove(id: string) {
    if (!(await confirm({ title: t.settings.users.confirmDelete, tone: "danger" }))) return;
    startTransition(async () => {
      const res = await deleteUser(id);
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success(res.message);
      router.refresh();
    });
  }

  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <Button onClick={openNew}>
          <Plus /> {t.settings.users.addUser}
        </Button>
      </div>

      <Card>
        <CardContent className="p-0">
          <Table>
            <TableHeader className="border-b bg-muted/50 text-muted-foreground">
              <TableRow className="hover:bg-transparent">
                <SortableHead sortKey="name" sort={sort}>
                  {t.settings.users.nameLabel}
                </SortableHead>
                <SortableHead sortKey="username" sort={sort}>
                  {t.settings.users.usernameLabel}
                </SortableHead>
                <SortableHead sortKey="email" sort={sort}>
                  {t.settings.users.emailLabel}
                </SortableHead>
                <SortableHead sortKey="role" sort={sort}>
                  {t.settings.users.roleLabel}
                </SortableHead>
                {showBranch && (
                  <TableHead className="px-4 font-medium text-muted-foreground">
                    {t.settings.users.branchLabel}
                  </TableHead>
                )}
                <SortableHead sortKey="active" sort={sort}>
                  {t.settings.users.statusLabel}
                </SortableHead>
                <TableHead className="w-24 px-4 text-center font-medium text-muted-foreground">
                  {t.common.actions}
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {pagination.paged.map((u) => (
                <TableRow key={u.id}>
                  <TableCell className="px-4 py-3">
                    <div className="flex items-center gap-3">
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
                        {u.role === "ADMIN" || u.role === "MANAGER" ? (
                          <ShieldCheck className="h-4.5 w-4.5" />
                        ) : u.role === "GROOMER" ? (
                          <Scissors className="h-4.5 w-4.5" />
                        ) : (
                          <UserIcon className="h-4.5 w-4.5" />
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-medium">{u.name}</span>
                        {u.role === "GROOMER" && u.groomerLevel && (
                          <Badge variant="outline" className="text-[10px]">
                            {u.groomerLevel === "SENIOR"
                              ? t.settings.users.groomerLevelSenior
                              : t.settings.users.groomerLevelJunior}
                          </Badge>
                        )}
                      </div>
                    </div>
                  </TableCell>
                  <TableCell className="px-4 py-3 text-muted-foreground">@{u.username}</TableCell>
                  <TableCell className="px-4 py-3 text-muted-foreground">
                    {u.email || "—"}
                  </TableCell>
                  <TableCell className="px-4 py-3">
                    {u.role === "MANAGER"
                      ? t.settings.users.roleManager
                      : u.role === "ADMIN"
                        ? t.settings.users.roleAdmin
                        : u.role === "GROOMER"
                          ? t.settings.users.roleGroomer
                          : t.settings.users.roleStaff}
                  </TableCell>
                  {showBranch && (
                    <TableCell className="px-4 py-3 text-muted-foreground">
                      {u.role === "MANAGER"
                        ? t.branch.allBranches
                        : locale === "en"
                          ? u.branchNameEn || "—"
                          : u.branchName || "—"}
                    </TableCell>
                  )}
                  <TableCell className="px-4 py-3">
                    {u.active ? (
                      <Badge
                        variant="outline"
                        className="border-emerald-300 bg-emerald-50 text-[10px] font-medium text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-400"
                      >
                        {t.settings.users.activeBadge}
                      </Badge>
                    ) : (
                      <Badge variant="secondary" className="text-[10px]">
                        {t.settings.users.inactiveBadge}
                      </Badge>
                    )}
                  </TableCell>
                  <TableCell className="px-4 py-3 text-right">
                    <div className="flex justify-end gap-1">
                      <Button
                        size="icon"
                        variant="ghost"
                        className="h-8 w-8"
                        aria-label={t.settings.users.editUser}
                        onClick={() => openEdit(u)}
                      >
                        <Pencil className="h-4 w-4" />
                      </Button>
                      {u.id !== currentUserId && (
                        <Button
                          size="icon"
                          variant="ghost"
                          className="h-8 w-8"
                          aria-label={t.common.delete}
                          onClick={() => remove(u.id)}
                        >
                          <Trash2 className="h-4 w-4 text-destructive" />
                        </Button>
                      )}
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {users.length > 0 && <TablePagination state={pagination} />}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editing ? t.settings.users.editUser : t.settings.users.addUser}</DialogTitle>
          </DialogHeader>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label>{t.settings.users.usernameFullLabel}</Label>
              <Input
                value={form.username}
                onChange={(e) => setForm({ ...form, username: e.target.value })}
                disabled={!!editing}
              />
            </div>
            <div className="space-y-2">
              <Label>{t.settings.users.nameFullLabel}</Label>
              <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            </div>
            <div className="space-y-2">
              <Label>{t.settings.users.emailLabel}</Label>
              <Input
                type="email"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
              />
            </div>
            <div className="space-y-2">
              <Label>{t.settings.users.roleLabel}</Label>
              <Select
                value={form.role}
                onValueChange={(v) => setForm({ ...form, role: v as Role })}
                items={{
                  ...(isManager ? { MANAGER: t.settings.users.roleManager } : {}),
                  ADMIN: t.settings.users.roleAdmin,
                  USER: t.settings.users.roleStaff,
                  GROOMER: t.settings.users.roleGroomer,
                }}
              >
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {isManager && <SelectItem value="MANAGER">{t.settings.users.roleManager}</SelectItem>}
                  <SelectItem value="ADMIN">{t.settings.users.roleAdmin}</SelectItem>
                  <SelectItem value="USER">{t.settings.users.roleStaff}</SelectItem>
                  <SelectItem value="GROOMER">{t.settings.users.roleGroomer}</SelectItem>
                </SelectContent>
              </Select>
            </div>
            {showBranch && form.role !== "MANAGER" && (
              <div className="space-y-2">
                <Label>{t.settings.users.branchLabel}</Label>
                <Select
                  value={form.branchId}
                  onValueChange={(v) => setForm({ ...form, branchId: String(v ?? "") })}
                  items={Object.fromEntries(
                    branches.map((b) => [b.id, locale === "en" ? b.nameEn : b.name])
                  )}
                >
                  <SelectTrigger className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {branches.map((b) => (
                      <SelectItem key={b.id} value={b.id}>
                        {locale === "en" ? b.nameEn : b.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}
            {form.role === "GROOMER" && (
              <div className="space-y-2">
                <Label>{t.settings.users.groomerLevelLabel}</Label>
                <Select
                  value={form.groomerLevel}
                  onValueChange={(v) => setForm({ ...form, groomerLevel: v as GroomerLevel })}
                  items={{
                    JUNIOR: t.settings.users.groomerLevelJunior,
                    SENIOR: t.settings.users.groomerLevelSenior,
                  }}
                >
                  <SelectTrigger className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="JUNIOR">{t.settings.users.groomerLevelJunior}</SelectItem>
                    <SelectItem value="SENIOR">{t.settings.users.groomerLevelSenior}</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            )}
            <div className="space-y-2 sm:col-span-2">
              <Label>
                {editing ? t.settings.users.passwordEditLabel : t.settings.users.passwordFullLabel}
              </Label>
              <Input
                type="password"
                value={form.password}
                onChange={(e) => setForm({ ...form, password: e.target.value })}
              />
            </div>
            {editing && (
              <label className="flex items-center gap-2 text-sm sm:col-span-2">
                <input
                  type="checkbox"
                  checked={form.active}
                  onChange={(e) => setForm({ ...form, active: e.target.checked })}
                  className="h-4 w-4 accent-primary"
                />
                {t.settings.users.activeAccountCheckbox}
              </label>
            )}
          </div>
          <DialogFooter>
            <Button onClick={save} disabled={isPending || !form.name}>
              {isPending ? <Loader2 className="animate-spin" /> : <Save />}
              {t.common.save}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
