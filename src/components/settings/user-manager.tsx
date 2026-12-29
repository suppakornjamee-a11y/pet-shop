"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Scissors, ShieldCheck, User as UserIcon, Users } from "lucide-react";
import { createUser, updateUser, deleteUser } from "@/app/actions/settings";
import type { Role, GroomerLevel } from "@/generated/prisma/enums";
import { cn } from "@/lib/utils";
import { useI18n } from "@/components/i18n-provider";
import { useConfirm } from "@/components/confirm-provider";
import { DataTableFooter } from "@/components/data-table-footer";
import {
  AddButton,
  ChoiceButtons,
  EditPanel,
  FilterPills,
  ManagerCard,
  RowEditButton,
  SearchBox,
  StatusPill,
  StatusSelect,
  SwitchGroup,
  SwitchRow,
  cellClass,
  fieldClass,
  headClass,
  rowClass,
  stickyHeaderClass,
  type StatusFilter,
} from "@/components/settings/manager-parts";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { SortableHead, useTableSort } from "@/components/ui/sortable-table";
import { useTablePagination } from "@/components/ui/table-pagination";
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

const ROLES: Role[] = ["MANAGER", "ADMIN", "USER", "GROOMER"];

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
  const s = t.settings.users;
  // คอลัมน์/ช่องเลือกสาขา แสดงเฉพาะตอนเปิดระบบหลายสาขา (ปิดอยู่: ผู้ใช้ใหม่เป็นของสาขาแรกโดยอัตโนมัติ)
  const showBranch = isManager && MULTI_BRANCH_ENABLED;
  const confirm = useConfirm();
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  const [role, setRole] = useState<Role | "all">("all");
  const [status, setStatus] = useState<StatusFilter>("all");
  const [query, setQuery] = useState("");

  const emptyForm = {
    username: "",
    name: "",
    email: "",
    password: "",
    role: "USER" as Role,
    active: true,
    groomerLevel: "JUNIOR" as GroomerLevel,
    branchId: branches[0]?.id ?? "",
  };
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<User | null>(null);
  const [form, setForm] = useState(emptyForm);
  const patch = (change: Partial<typeof emptyForm>) => setForm((f) => ({ ...f, ...change }));

  const roleLabels: Record<Role, string> = {
    MANAGER: s.roleManager,
    ADMIN: s.roleAdmin,
    USER: s.roleStaff,
    GROOMER: s.roleGroomer,
  };
  const levelLabels: Record<GroomerLevel, string> = {
    JUNIOR: s.groomerLevelJunior,
    SENIOR: s.groomerLevelSenior,
  };

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return users.filter(
      (u) =>
        (role === "all" || u.role === role) &&
        (status === "all" || u.active === (status === "active")) &&
        (!q || [u.name, u.username, u.email ?? ""].some((x) => x.toLowerCase().includes(q)))
    );
  }, [users, role, status, query]);

  const sort = useTableSort<User>(filtered, {
    name: (u) => u.name,
    username: (u) => u.username,
    email: (u) => u.email,
    role: (u) => u.role,
    active: (u) => (u.active ? 1 : 0),
  });
  const { paged, ...pagination } = useTablePagination(sort.sorted, 10);
  const { setPage } = pagination;

  const pills = [
    { key: "all" as const, label: t.orders.filterAll, count: users.length },
    ...ROLES.map((key) => ({ key, label: roleLabels[key], count: users.filter((u) => u.role === key).length })).filter(
      (x) => x.count > 0
    ),
  ];
  const roleOptions = ROLES.filter((r) => isManager || r !== "MANAGER");

  function openNew() {
    setEditing(null);
    setForm(emptyForm);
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
      const shared = {
        name: form.name.trim(),
        email: form.email.trim() || undefined,
        role: form.role,
        groomerLevel: form.role === "GROOMER" ? form.groomerLevel : undefined,
        branchId: form.role === "MANAGER" ? null : form.branchId,
      };
      const res = editing
        ? await updateUser({
            ...shared,
            id: editing.id,
            active: form.active,
            password: form.password || undefined,
          })
        : await createUser({ ...shared, username: form.username.trim(), password: form.password });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success(res.message);
      setOpen(false);
      router.refresh();
    });
  }

  async function remove(user: User) {
    if (!(await confirm({ title: s.confirmDelete, description: user.name, tone: "danger" }))) return;
    startTransition(async () => {
      const res = await deleteUser(user.id);
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success(res.message);
      setOpen(false);
      router.refresh();
    });
  }

  const isSelf = editing?.id === currentUserId;
  const sortHead = cn(headClass, "text-foreground");

  return (
    <>
      <FilterPills
        items={pills}
        value={role}
        onChange={(key) => {
          setRole(key);
          setPage(1);
        }}
      />

      <ManagerCard
        title={s.title}
        tools={
          <>
            <SearchBox
              value={query}
              label={s.searchPlaceholder}
              onChange={(v) => {
                setQuery(v);
                setPage(1);
              }}
            />
            <StatusSelect
              value={status}
              onChange={(v) => {
                setStatus(v);
                setPage(1);
              }}
            />
            <AddButton label={s.addUser} onClick={openNew} />
          </>
        }
        footer={<DataTableFooter state={pagination} />}
      >
        <Table containerClassName="max-h-[65vh] overflow-y-auto">
          <TableHeader className={stickyHeaderClass}>
            <TableRow className="hover:bg-transparent">
              <SortableHead sortKey="name" sort={sort} className={sortHead}>
                {s.nameLabel}
              </SortableHead>
              <SortableHead sortKey="username" sort={sort} className={sortHead}>
                {s.usernameLabel}
              </SortableHead>
              <SortableHead sortKey="email" sort={sort} className={sortHead}>
                {s.emailLabel}
              </SortableHead>
              <SortableHead sortKey="role" sort={sort} className={sortHead}>
                {s.roleLabel}
              </SortableHead>
              {showBranch && <TableHead className={headClass}>{s.branchLabel}</TableHead>}
              <SortableHead sortKey="active" sort={sort} className={cn(sortHead, "text-center")}>
                {s.statusLabel}
              </SortableHead>
              <TableHead className={cn(headClass, "text-center")}>{t.common.actions}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filtered.length === 0 ? (
              <TableRow className="hover:bg-transparent">
                <TableCell colSpan={showBranch ? 7 : 6} className="py-16 text-center text-muted-foreground">
                  <div className="flex flex-col items-center gap-2">
                    <Users className="h-10 w-10 opacity-40" />
                    {s.noMatches}
                  </div>
                </TableCell>
              </TableRow>
            ) : (
              paged.map((u) => {
                const Icon =
                  u.role === "ADMIN" || u.role === "MANAGER" ? ShieldCheck : u.role === "GROOMER" ? Scissors : UserIcon;
                return (
                  <TableRow key={u.id} className={rowClass}>
                    <TableCell className={cn(cellClass, "min-w-[11rem] whitespace-normal")}>
                      <div className="flex items-center gap-3">
                        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
                          <Icon className="h-4.5 w-4.5" aria-hidden />
                        </div>
                        <div className="min-w-0">
                          <div className="font-medium">{u.name}</div>
                          {u.role === "GROOMER" && u.groomerLevel && (
                            <div className="text-xs text-muted-foreground">{levelLabels[u.groomerLevel]}</div>
                          )}
                        </div>
                      </div>
                    </TableCell>
                    <TableCell className={cellClass}>@{u.username}</TableCell>
                    <TableCell className={cellClass}>{u.email || "-"}</TableCell>
                    <TableCell className={cn(cellClass, "whitespace-nowrap")}>{roleLabels[u.role]}</TableCell>
                    {showBranch && (
                      <TableCell className={cellClass}>
                        {u.role === "MANAGER"
                          ? t.branch.allBranches
                          : (locale === "en" ? u.branchNameEn : u.branchName) || "-"}
                      </TableCell>
                    )}
                    <TableCell className={cn(cellClass, "text-center")}>
                      <StatusPill active={u.active} />
                    </TableCell>
                    <TableCell className={cn(cellClass, "text-center")}>
                      <RowEditButton name={u.name} onClick={() => openEdit(u)} />
                    </TableCell>
                  </TableRow>
                );
              })
            )}
          </TableBody>
        </Table>
      </ManagerCard>

      <EditPanel
        open={open}
        onOpenChange={setOpen}
        title={editing ? s.editUser : s.addUser}
        pending={isPending}
        canSave={!!form.name.trim() && (!!editing || (!!form.username.trim() && !!form.password))}
        onSave={save}
        deleteLabel={s.deleteThis}
        // ลบบัญชีที่กำลังใช้อยู่ไม่ได้ (เซิร์ฟเวอร์ก็กันไว้) จึงไม่ต้องมีปุ่ม
        onDelete={editing && !isSelf ? () => remove(editing) : undefined}
      >
        <div className="space-y-1.5">
          <Label htmlFor="user-name">{s.nameFullLabel}</Label>
          <Input
            id="user-name"
            required
            value={form.name}
            onChange={(e) => patch({ name: e.target.value })}
            className={fieldClass}
          />
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="user-username">{s.usernameFullLabel}</Label>
          <Input
            id="user-username"
            required
            disabled={!!editing}
            autoComplete="off"
            value={form.username}
            onChange={(e) => patch({ username: e.target.value })}
            className={fieldClass}
          />
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="user-email">{s.emailLabel}</Label>
          <Input
            id="user-email"
            type="email"
            autoComplete="off"
            value={form.email}
            onChange={(e) => patch({ email: e.target.value })}
            className={fieldClass}
          />
        </div>

        <div className="space-y-1.5">
          <Label>{s.roleLabel}</Label>
          <Select
            value={form.role}
            onValueChange={(v) => patch({ role: (v as Role) ?? "USER" })}
            items={Object.fromEntries(roleOptions.map((r) => [r, roleLabels[r]]))}
          >
            <SelectTrigger aria-label={s.roleLabel} className={cn(fieldClass, "h-11! w-full")}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {roleOptions.map((r) => (
                <SelectItem key={r} value={r}>
                  {roleLabels[r]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {form.role === "GROOMER" && (
          <ChoiceButtons<GroomerLevel>
            label={s.groomerLevelLabel}
            value={form.groomerLevel}
            options={[
              { value: "JUNIOR", label: levelLabels.JUNIOR },
              { value: "SENIOR", label: levelLabels.SENIOR },
            ]}
            onChange={(groomerLevel) => patch({ groomerLevel })}
          />
        )}

        {showBranch && form.role !== "MANAGER" && (
          <div className="space-y-1.5">
            <Label>{s.branchLabel}</Label>
            <Select
              value={form.branchId}
              onValueChange={(v) => patch({ branchId: String(v ?? "") })}
              items={Object.fromEntries(branches.map((b) => [b.id, locale === "en" ? b.nameEn : b.name]))}
            >
              <SelectTrigger aria-label={s.branchLabel} className={cn(fieldClass, "h-11! w-full")}>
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

        <div className="space-y-1.5">
          <Label htmlFor="user-password">{editing ? s.passwordEditLabel : s.passwordFullLabel}</Label>
          <Input
            id="user-password"
            type="password"
            autoComplete="new-password"
            required={!editing}
            value={form.password}
            onChange={(e) => patch({ password: e.target.value })}
            className={fieldClass}
          />
        </div>

        {/* ปิดบัญชีตัวเองแล้วจะเข้าระบบมาเปิดกลับไม่ได้ จึงไม่แสดงสวิตช์ */}
        {editing && !isSelf && (
          <SwitchGroup>
            <SwitchRow
              title={t.settings.shared.active}
              hint={s.activeHint}
              checked={form.active}
              onChange={(active) => patch({ active })}
            />
          </SwitchGroup>
        )}
      </EditPanel>
    </>
  );
}
