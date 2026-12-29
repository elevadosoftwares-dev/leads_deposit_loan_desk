import { useState } from "react";
import { useNavigate, useRouter } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  AlertDialog,
  AlertDialogTrigger,
  AlertDialogContent,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogCancel,
} from "@/components/ui/alert-dialog";
import { AppShell } from "@/components/app-shell";
import { fmtMoney } from "@/lib/deposits";
import type { Loan } from "@/lib/loans";
import { deleteLoan } from "@/lib/loans.functions";
import { cn } from "@/lib/utils";

export function LoanStatus({ status }: { status: string }) {
  return (
    <span
      className={cn(
        "inline-flex whitespace-nowrap rounded-md px-2.5 py-1 text-xs font-semibold",
        status === "Overdue"
          ? "bg-destructive-soft text-destructive"
          : status === "Paid" || status === "Completed"
            ? "bg-success-soft text-success"
            : status === "Due today"
              ? "bg-warning-soft text-warning"
              : "bg-primary-soft text-primary",
      )}
    >
      {status}
    </span>
  );
}
export function LoanStat({
  label,
  value,
  note,
  danger = false,
}: {
  label: string;
  value: string;
  note: string;
  danger?: boolean;
}) {
  return (
    <div className="min-w-0 rounded-lg border bg-card p-5 shadow-card">
      <p className="text-xs font-semibold uppercase text-muted-foreground">{label}</p>
      <p className={cn("mt-2 break-words text-xl font-bold", danger && "text-destructive")}>
        {value}
      </p>
      <p className="mt-2 text-xs text-muted-foreground">{note}</p>
    </div>
  );
}
export function DeleteLoan({ loan, iconOnly = false }: { loan: Loan; iconOnly?: boolean }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const qc = useQueryClient();
  const navigate = useNavigate();
  async function remove() {
    setBusy(true);
    try {
      await deleteLoan({ data: { id: loan.id } });
      setOpen(false);
      toast.success("Loan deleted");
      // Leave the deleted loan's page before refreshing, so it is not fetched again.
      await navigate({ to: "/loans" });
      qc.removeQueries({ queryKey: ["loans", loan.id] });
      await qc.invalidateQueries({ queryKey: ["loans"] });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not delete loan");
    } finally {
      setBusy(false);
    }
  }
  return (
    <AlertDialog open={open} onOpenChange={setOpen}>
      <AlertDialogTrigger asChild>
        <Button
          variant={iconOnly ? "ghost" : "outline"}
          size={iconOnly ? "icon" : "default"}
          className="text-destructive"
          aria-label={`Delete ${loan.code}`}
          title="Delete loan"
        >
          <Trash2 className="h-4 w-4" />
          {!iconOnly && "Delete loan"}
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Delete this loan?</AlertDialogTitle>
          <AlertDialogDescription>
            This removes {loan.code} and all {loan.payments.length} recorded payments. This action
            cannot be undone.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <dl className="space-y-3 border-y py-4 text-sm">
          <dt className="font-bold">{loan.borrowing_entity}</dt>
          <dd className="text-muted-foreground">
            {loan.code} / {loan.lending_bank}
          </dd>
          <dd className="flex justify-between gap-4">
            <span>Original borrowing</span>
            <strong>{fmtMoney(Number(loan.amount), true, loan.currency)}</strong>
          </dd>
          <dd className="flex justify-between">
            <span>Repayment history</span>
            <strong>{loan.payments.length} payments</strong>
          </dd>
        </dl>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={busy}>Cancel</AlertDialogCancel>
          <Button variant="destructive" disabled={busy} onClick={remove}>
            <Trash2 className="h-4 w-4" />
            {busy ? "Deleting…" : "Delete loan"}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
export function LoanError() {
  const router = useRouter();
  return (
    <AppShell crumb="Loans">
      <div role="alert" className="space-y-4">
        <h1 className="text-2xl font-bold">Unable to load loan records</h1>
        <Button onClick={() => router.invalidate()}>Try again</Button>
      </div>
    </AppShell>
  );
}
export function LoanNotFound() {
  return (
    <AppShell crumb="Loans">
      <h1 className="text-2xl font-bold">Loan not found</h1>
    </AppShell>
  );
}
