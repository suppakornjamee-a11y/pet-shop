"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Loader2, Pencil, Plus } from "lucide-react";
import { upsertBranch } from "@/app/actions/branches";
import { useI18n } from "@/components/i18n-provider";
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
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

type BranchRow = {
  id: string;
  code: string;
  name: string;
  nameEn: string;
  address: string | null;
  phone: string | null;
  isActive: boolean;
};

const emptyForm = {
  code: "",
  name: "",
  nameEn: "",
  address: "",
  phone: "",
  isActive: true,
};

export function BranchManager({ branches }: { branches: BranchRow[] }) {
  const { t } = useI18n();
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<BranchRow | null>(null);
  const [form, setForm] = useState(emptyForm);

  function openCreate() {
    setEditing(null);
    setForm(emptyForm);
    setOpen(true);
  }

  function openEdit(row: BranchRow) {
    setEditing(row);
    setForm({
      code: row.code,
      name: row.name,
      nameEn: row.nameEn,
      address: row.address ?? "",
      phone: row.phone ?? "",
      isActive: row.isActive,
    });
    setOpen(true);
  }

  function save() {
    startTransition(async () => {
      const result = await upsertBranch({ ...form, id: editing?.id });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success(result.message);
      setOpen(false);
      router.refresh();
    });
  }

  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <Button onClick={openCreate}>
          <Plus /> {t.branch.addBranch}
        </Button>
      </div>
      <Card>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="px-4">{t.branch.code}</TableHead>
                <TableHead className="px-4">{t.branch.nameTh}</TableHead>
                <TableHead className="px-4">{t.branch.nameEn}</TableHead>
                <TableHead className="px-4">{t.branch.phone}</TableHead>
                <TableHead className="px-4">{t.common.status}</TableHead>
                <TableHead className="px-4 text-right">{t.common.actions}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {branches.map((b) => (
                <TableRow key={b.id}>
                  <TableCell className="px-4 font-medium">{b.code}</TableCell>
                  <TableCell className="px-4">{b.name}</TableCell>
                  <TableCell className="px-4 text-muted-foreground">{b.nameEn}</TableCell>
                  <TableCell className="px-4 text-muted-foreground">{b.phone || "—"}</TableCell>
                  <TableCell className="px-4">
                    {b.isActive ? (
                      <Badge variant="outline">{t.common.active}</Badge>
                    ) : (
                      <Badge variant="secondary">{t.common.inactive}</Badge>
                    )}
                  </TableCell>
                  <TableCell className="px-4 text-right">
                    <Button size="icon" variant="ghost" onClick={() => openEdit(b)} aria-label={t.common.edit}>
                      <Pencil className="h-4 w-4" />
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editing ? t.branch.editBranch : t.branch.addBranch}</DialogTitle>
          </DialogHeader>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label>{t.branch.code}</Label>
              <Input value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value.toUpperCase() })} />
            </div>
            <div className="space-y-2">
              <Label>{t.branch.nameTh}</Label>
              <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            </div>
            <div className="space-y-2">
              <Label>{t.branch.nameEn}</Label>
              <Input value={form.nameEn} onChange={(e) => setForm({ ...form, nameEn: e.target.value })} />
            </div>
            <div className="space-y-2">
              <Label>{t.branch.phone}</Label>
              <Input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
            </div>
            <div className="space-y-2 sm:col-span-2">
              <Label>{t.branch.address}</Label>
              <Input value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>
              {t.common.cancel}
            </Button>
            <Button onClick={save} disabled={isPending}>
              {isPending && <Loader2 className="animate-spin" />}
              {t.common.save}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
