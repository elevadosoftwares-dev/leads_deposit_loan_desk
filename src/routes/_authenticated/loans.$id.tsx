import { useState } from "react";
import { createFileRoute, Link, type SearchSchemaInput } from "@tanstack/react-router";
import { useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { CreditCard, Check, ChevronLeft, ChevronRight } from "lucide-react";
import { toast } from "sonner";
import { AppShell } from "@/components/app-shell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
} from "@/components/ui/select";
import { LoanStat, LoanStatus, DeleteLoan, LoanError, LoanNotFound } from "@/components/loan-ui";
import { LoanDocumentCard } from "@/components/loan-documents";
import { useAuth } from "@/hooks/use-auth";
import { recordPayment } from "@/lib/loans.functions";
import {
  loanQuery,
  loanSummary,
  loanHead,
  singaporeToday,
  type Loan,
  type Instalment,
} from "@/lib/loans";
import { fmtDate, fmtMoney } from "@/lib/deposits";

export const Route = createFileRoute("/_authenticated/loans/$id")({
  head: () =>
    loanHead(
      "Loan repayment tracker",
      "Monthly instalment history, overdue balances and repayment account details.",
    ),
  validateSearch: (s: { start?: number } & SearchSchemaInput) => ({
    start: Math.max(0, Math.floor(Number(s.start) || 0)),
  }),
  loader: ({ context, params }) => context.queryClient.ensureQueryData(loanQuery(params.id)),
  errorComponent: LoanError,
  notFoundComponent: LoanNotFound,
  component: LoanDetail,
});
function LoanDetail() {
  const { id } = Route.useParams();
  const { data: loan } = useSuspenseQuery(loanQuery(id));
  const { isAdmin } = useAuth();
  const s = loanSummary(loan);
  const { start: requestedStart } = Route.useSearch();
  const navigate = Route.useNavigate();
  const start = Math.min(requestedStart, Math.max(0, loan.tenure_months - 1));
  return (
    <AppShell crumb={`Loans / ${loan.code}`}>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="min-w-0">
          <h1 className="break-words text-3xl font-extrabold">{loan.borrowing_entity}</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            {loan.code} / {loan.lending_bank} / Issued {fmtDate(loan.issue_date)}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" asChild>
            <Link to="/loans">Back to loans</Link>
          </Button>
          {isAdmin && (
            <>
              <Button variant="outline" asChild>
                <Link to="/loans/$id/edit" params={{ id }}>
                  Edit loan
                </Link>
              </Button>
              <DeleteLoan loan={loan} />
            </>
          )}
        </div>
      </div>
      <div className="my-7 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <LoanStat
          label="Original borrowing"
          value={fmtMoney(Number(loan.amount), true)}
          note="Loan amount at issue"
        />
        <LoanStat
          label="Monthly instalment"
          value={fmtMoney(Number(loan.monthly_instalment), true)}
          note={`${loan.tenure_months} months, paid monthly`}
        />
        <LoanStat
          label="Instalments paid"
          value={`${s.paidCount} of ${loan.tenure_months}`}
          note={`${s.unpaidCount} instalments still unpaid`}
        />
        <LoanStat
          label="Remaining scheduled"
          value={fmtMoney(s.remaining, true)}
          note="Includes overdue and part-paid instalments"
        />
      </div>
      <section className="mb-7 grid gap-5 border-y py-5 sm:grid-cols-2 xl:grid-cols-4">
        <div className="flex items-start gap-3">
          <CreditCard className="mt-1 h-5 w-5 shrink-0 text-primary" />
          <div className="min-w-0">
            <p className="font-semibold">
              {loan.repayment_method === "automatic" ? "Automatic deduction" : "Bank transfer"}
            </p>
            <p className="mt-1 break-words text-sm text-muted-foreground">
              {loan.repayment_account}
            </p>
          </div>
        </div>
        <div className="min-w-0">
          <p className="text-xs text-muted-foreground">Contact person in Bank</p>
          <p className="mt-1 font-semibold">{loan.bank_contact_name || "—"}</p>
          <p className="mt-1 break-words text-sm text-muted-foreground">
            {loan.bank_contact_details || "—"}
          </p>
        </div>
        <div>
          <p className="text-xs text-muted-foreground">First instalment</p>
          <p className="mt-1 font-semibold">{fmtDate(loan.first_due)}</p>
        </div>
        <div>
          <p className="text-xs text-muted-foreground">Next unpaid instalment</p>
          <div className="mt-1 flex flex-wrap items-center gap-3">
            <p className="font-semibold">{fmtDate(s.next?.due)}</p>
            <LoanStatus status={s.status} />
          </div>
        </div>
      </section>
      <section className="mb-7 border-y py-5">
        <h2 className="font-bold">Loan documents</h2>
        {loan.has_letter_from_bank || loan.has_payment_plan ? (
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            {loan.has_letter_from_bank && (
              <LoanDocumentCard loanId={loan.id} kind="letter-from-bank" label="Letter from Bank" />
            )}
            {loan.has_payment_plan && (
              <LoanDocumentCard loanId={loan.id} kind="payment-plan" label="Payment plan" />
            )}
          </div>
        ) : (
          <p className="mt-3 text-sm text-muted-foreground">No PDF documents attached.</p>
        )}
      </section>
      <section className="mb-7 pb-5">
        <h2 className="font-bold">Notes</h2>
        <p className="mt-3 whitespace-pre-line break-words text-sm">
          {loan.notes || "No notes yet."}
        </p>
      </section>
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_300px]">
        <section className="min-w-0 border-y bg-card">
          <header className="flex flex-wrap justify-between gap-2 p-4">
            <h2 className="font-bold">Repayment tracker</h2>
            <span className="text-sm text-muted-foreground">
              {s.paidCount} paid / {s.unpaidCount} unpaid
            </span>
          </header>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[570px] text-left text-sm">
              <thead className="bg-muted text-xs text-muted-foreground">
                <tr>
                  {["No.", "Due date", "Amount (SGD)", "Status", "Paid on"].map((h) => (
                    <th className="px-4 py-3" key={h}>
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {s.schedule.slice(start, start + 8).map((i) => (
                  <tr key={i.no} className="border-t">
                    <td className="px-4 py-4">{String(i.no).padStart(2, "0")}</td>
                    <td className="px-4 py-4">{fmtDate(i.due)}</td>
                    <td className="px-4 py-4">
                      <p className="font-semibold">{fmtMoney(i.amount)}</p>
                      {i.paid > 0 && i.remaining > 0 && (
                        <p className="mt-1 text-xs text-muted-foreground">
                          {fmtMoney(i.paid)} paid
                        </p>
                      )}
                    </td>
                    <td className="px-4 py-4">
                      <LoanStatus status={i.status} />
                    </td>
                    <td className="px-4 py-4">{fmtDate(i.paidOn)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <footer className="flex flex-wrap items-center justify-between gap-2 border-t p-3 text-xs text-muted-foreground">
            <span>
              Showing instalments {start + 1}–{Math.min(start + 8, loan.tenure_months)} of{" "}
              {loan.tenure_months}
            </span>
            <div className="flex gap-1">
              <Button
                variant="ghost"
                size="sm"
                disabled={start === 0}
                onClick={() => navigate({ search: { start: Math.max(0, start - 8) } })}
              >
                <ChevronLeft className="h-4 w-4" />
                Earlier
              </Button>
              <Button
                variant="ghost"
                size="sm"
                disabled={start + 8 >= loan.tenure_months}
                onClick={() => navigate({ search: { start: start + 8 } })}
              >
                Later
                <ChevronRight className="h-4 w-4" />
              </Button>
            </div>
          </footer>
        </section>
        {isAdmin && s.next && (
          <PaymentForm
            key={`${loan.id}-${loan.payments.length}`}
            loan={loan}
            unpaid={s.schedule.filter((i) => i.remaining > 0)}
          />
        )}
      </div>
      {loan.payments.length > 0 && (
        <section className="mt-8 border-t pt-5">
          <h2 className="font-bold">Recorded payments</h2>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full min-w-[450px] text-left text-sm">
              <thead className="text-xs text-muted-foreground">
                <tr>
                  <th className="py-3">Instalment</th>
                  <th>Paid on</th>
                  <th>Amount paid (SGD)</th>
                </tr>
              </thead>
              <tbody>
                {[...loan.payments]
                  .sort((a, b) => b.created_at.localeCompare(a.created_at))
                  .map((p) => (
                    <tr className="border-t" key={p.id}>
                      <td className="py-3">{p.instalment_no}</td>
                      <td>{fmtDate(p.paid_on)}</td>
                      <td>{fmtMoney(Number(p.amount))}</td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </AppShell>
  );
}
function PaymentForm({ loan, unpaid }: { loan: Loan; unpaid: Instalment[] }) {
  const [no, setNo] = useState(unpaid[0]?.no ?? 1);
  const target = unpaid.find((i) => i.no === no) ?? unpaid[0];
  const [amount, setAmount] = useState(String(target?.remaining ?? 0));
  const [date, setDate] = useState(singaporeToday());
  const [busy, setBusy] = useState(false);
  const qc = useQueryClient();
  if (!target) return null;
  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!target || Number(amount) <= 0 || Number(amount) > target.remaining) {
      toast.error("Payment must not exceed the unpaid instalment balance");
      return;
    }
    setBusy(true);
    try {
      await recordPayment({
        data: { loan_id: loan.id, instalment_no: target.no, amount: Number(amount), paid_on: date },
      });
      await qc.invalidateQueries({ queryKey: ["loans"] });
      toast.success("Payment recorded");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not record payment");
    } finally {
      setBusy(false);
    }
  }
  return (
    <form onSubmit={save} className="rounded-lg border bg-card p-5">
      <h2 className="font-bold">Record payment</h2>
      <p className="mt-2 text-xs text-muted-foreground">
        Instalment {target.no} / Due {fmtDate(target.due)}
      </p>
      <div className="mt-5 space-y-4">
        <div className="space-y-1.5">
          <Label htmlFor="instalment">Instalment</Label>
          <Select
            value={String(no)}
            onValueChange={(v) => {
              const item = unpaid.find((i) => i.no === Number(v));
              setNo(Number(v));
              setAmount(String(item?.remaining ?? 0));
            }}
          >
            <SelectTrigger id="instalment">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {unpaid.map((i) => (
                <SelectItem key={i.no} value={String(i.no)}>
                  {i.no} / {fmtDate(i.due)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="paid-on">Paid on *</Label>
          <Input
            id="paid-on"
            required
            type="date"
            min={loan.issue_date}
            max={singaporeToday()}
            value={date}
            onChange={(e) => setDate(e.target.value)}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="paid-amount">Amount paid (SGD) *</Label>
          <Input
            id="paid-amount"
            required
            type="number"
            min="0.01"
            step="0.01"
            max={target.remaining}
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
          />
          <p className="text-xs text-muted-foreground">
            Unpaid balance: {fmtMoney(target.remaining, true)}
          </p>
        </div>
        <Button className="w-full" type="submit" disabled={busy}>
          <Check className="h-4 w-4" />
          {busy ? "Saving…" : "Save payment"}
        </Button>
      </div>
    </form>
  );
}
