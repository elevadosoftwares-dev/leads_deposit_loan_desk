import { useState, type ReactNode } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ArrowRight, CreditCard } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
} from "@/components/ui/select";
import { Progress } from "@/components/ui/progress";
import { fmtMoney } from "@/lib/deposits";
import { loanSummary, singaporeToday, type Loan } from "@/lib/loans";
import { AiAssistance } from "@/components/ai-assistance";
import { LoanDocumentField } from "@/components/loan-documents";
import { saveLoan, type LoanInput } from "@/lib/loans.functions";

export function LoanForm({ existing }: { existing?: Loan }) {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [busy, setBusy] = useState(false);
  const [letterFile, setLetterFile] = useState<File | null>(null);
  const [paymentFile, setPaymentFile] = useState<File | null>(null);
  const [keepLetter, setKeepLetter] = useState(existing?.has_letter_from_bank ?? false);
  const [keepPlan, setKeepPlan] = useState(existing?.has_payment_plan ?? false);
  const [f, setF] = useState({
    borrowing_entity: existing?.borrowing_entity ?? "",
    lending_bank: existing?.lending_bank ?? "",
    bank_contact_name: existing?.bank_contact_name ?? "",
    bank_contact_details: existing?.bank_contact_details ?? "",
    amount: existing ? String(existing.amount) : "",
    issue_date: existing?.issue_date ?? singaporeToday(),
    tenure_months: existing ? String(existing.tenure_months) : "",
    monthly_instalment: existing ? String(existing.monthly_instalment) : "",
    first_due: existing?.first_due ?? "",
    repayment_method: existing?.repayment_method ?? ("automatic" as Loan["repayment_method"]),
    repayment_account: existing?.repayment_account ?? "",
    notes: existing?.notes ?? "",
  });
  const set = (key: keyof typeof f, value: string) => setF((prev) => ({ ...prev, [key]: value }));
  const summary = existing ? loanSummary(existing) : null;
  const changed =
    existing &&
    (existing.repayment_method !== f.repayment_method ||
      existing.repayment_account !== f.repayment_account);
  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (f.first_due < f.issue_date) {
      toast.error("First instalment cannot be before the issue date");
      return;
    }
    setBusy(true);
    try {
      const loan: LoanInput = {
        ...f,
        id: existing?.id ?? null,
        amount: Number(f.amount),
        tenure_months: Number(f.tenure_months),
        monthly_instalment: Number(f.monthly_instalment),
        remove_documents: [
          ...(keepLetter ? [] : ["letter-from-bank" as const]),
          ...(keepPlan ? [] : ["payment-plan" as const]),
        ],
      };
      const form = new FormData();
      form.set("loan", JSON.stringify(loan));
      if (letterFile) form.set("letter-from-bank", letterFile);
      if (paymentFile) form.set("payment-plan", paymentFile);
      const { id } = await saveLoan({ data: form });
      await qc.invalidateQueries({ queryKey: ["loans"] });
      toast.success(existing ? "Loan updated" : "Loan registered");
      navigate({ to: "/loans/$id", params: { id } });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not save loan");
    } finally {
      setBusy(false);
    }
  }
  return (
    <form onSubmit={save} className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
      <section className="min-w-0 border-t pt-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-bold">Loan details</h2>
          <AiAssistance area="loans" recordId={existing?.id} draft={f} label="AI form review" />
        </div>
        <div className="mt-5 grid gap-5 sm:grid-cols-2">
          <Field id="entity" label="Borrowing entity *">
            <Input
              id="entity"
              required
              value={f.borrowing_entity}
              onChange={(e) => set("borrowing_entity", e.target.value)}
            />
          </Field>
          <Field id="bank" label="Lending bank *">
            <Input
              id="bank"
              required
              list="loan-banks"
              value={f.lending_bank}
              onChange={(e) => set("lending_bank", e.target.value)}
            />
            <datalist id="loan-banks">
              <option>DBS Bank</option>
              <option>OCBC Bank</option>
              <option>UOB</option>
            </datalist>
          </Field>
          <Field id="bank-contact" label="Name of Contact person in Bank">
            <Input
              id="bank-contact"
              value={f.bank_contact_name}
              onChange={(e) => set("bank_contact_name", e.target.value)}
              placeholder="Person you deal with at the bank"
            />
          </Field>
          <Field id="bank-contact-details" label="Contact Number or email">
            <Input
              id="bank-contact-details"
              value={f.bank_contact_details}
              onChange={(e) => set("bank_contact_details", e.target.value)}
              placeholder="Phone number or email address"
            />
          </Field>
          <Field id="principal" label="Loan amount (SGD) *">
            <Input
              id="principal"
              required
              type="number"
              min="0.01"
              step="0.01"
              value={f.amount}
              onChange={(e) => set("amount", e.target.value)}
            />
          </Field>
          <Field id="issue" label="Issue date *">
            <Input
              id="issue"
              required
              type="date"
              value={f.issue_date}
              onChange={(e) => set("issue_date", e.target.value)}
            />
          </Field>
          <Field id="tenure" label="Tenure (months) *">
            <Input
              id="tenure"
              required
              type="number"
              min={existing ? Math.max(1, ...existing.payments.map((p) => p.instalment_no)) : 1}
              max="600"
              step="1"
              value={f.tenure_months}
              onChange={(e) => set("tenure_months", e.target.value)}
            />
          </Field>
          <Field id="monthly" label="Monthly instalment (SGD) *">
            <Input
              id="monthly"
              required
              type="number"
              min="0.01"
              step="0.01"
              value={f.monthly_instalment}
              onChange={(e) => set("monthly_instalment", e.target.value)}
            />
          </Field>
          <Field id="first" label="First instalment due *">
            <Input
              id="first"
              required
              type="date"
              min={f.issue_date}
              value={f.first_due}
              onChange={(e) => set("first_due", e.target.value)}
            />
          </Field>
          <Field id="method" label="Repayment method *">
            <Select
              value={f.repayment_method}
              onValueChange={(value) => set("repayment_method", value)}
            >
              <SelectTrigger id="method">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="automatic">Automatic deduction</SelectItem>
                <SelectItem value="transfer">Bank transfer</SelectItem>
              </SelectContent>
            </Select>
          </Field>
          <div className="sm:col-span-2">
            <Field
              id="account"
              label={
                f.repayment_method === "automatic" ? "Deduct from account *" : "Pay to account *"
              }
            >
              <Input
                id="account"
                required
                value={f.repayment_account}
                onChange={(e) => set("repayment_account", e.target.value)}
                placeholder="Bank / Account holder / Account number"
              />
            </Field>
          </div>
          <div className="grid gap-5 sm:col-span-2 sm:grid-cols-2">
            <LoanDocumentField
              kind="letter-from-bank"
              label="Letter from Bank"
              loanId={keepLetter && existing ? existing.id : null}
              file={letterFile}
              onFile={setLetterFile}
              onRemove={() => setKeepLetter(false)}
            />
            <LoanDocumentField
              kind="payment-plan"
              label="Payment plan"
              loanId={keepPlan && existing ? existing.id : null}
              file={paymentFile}
              onFile={setPaymentFile}
              onRemove={() => setKeepPlan(false)}
            />
          </div>
          <div className="sm:col-span-2">
            <Field id="notes" label="Notes">
              <Textarea
                id="notes"
                rows={4}
                value={f.notes}
                onChange={(e) => set("notes", e.target.value)}
                placeholder="Anything worth remembering about this loan"
              />
            </Field>
          </div>
        </div>
        <div className="mt-7 flex justify-end gap-3 border-t pt-5">
          <Button variant="outline" asChild>
            <Link to="/loans">Cancel</Link>
          </Button>
          <Button type="submit" disabled={busy}>
            {busy ? "Saving…" : existing ? "Save changes" : "Save loan"}
          </Button>
        </div>
      </section>
      <aside className="space-y-6">
        <div className="rounded-lg border bg-card p-5">
          <h2 className="font-bold">Loan summary</h2>
          <p className="mt-4 text-sm text-muted-foreground">{f.lending_bank || "—"}</p>
          <p className="mt-1 break-words text-2xl font-bold">
            {fmtMoney(Number(f.amount) || 0, true)}
          </p>
          <dl className="mt-4 space-y-4 border-t pt-4 text-sm">
            <Summary
              label="Monthly instalment"
              value={fmtMoney(Number(f.monthly_instalment) || 0, true)}
            />
            <Summary label="Number of months" value={f.tenure_months || "—"} />
            <Summary
              label="Scheduled total"
              value={fmtMoney(
                (Number(f.tenure_months) || 0) * (Number(f.monthly_instalment) || 0),
                true,
              )}
            />
          </dl>
        </div>
        {changed && (
          <section className="border-t pt-5">
            <h2 className="font-bold">Unsaved changes</h2>
            <p className="mt-3 text-sm text-muted-foreground">
              {existing.repayment_method === "automatic" ? "Automatic deduction" : "Bank transfer"}
            </p>
            <p className="mt-2 flex items-center gap-2 font-semibold text-primary">
              <ArrowRight className="h-4 w-4" />
              {f.repayment_method === "automatic" ? "Automatic deduction" : "Bank transfer"}
            </p>
            <p className="mt-3 break-words text-sm">{f.repayment_account || "—"}</p>
          </section>
        )}
        {summary && existing ? (
          <section className="border-t pt-5">
            <h2 className="font-bold">Repayment history</h2>
            <p className="my-3 text-sm">
              {summary.paidCount} paid / {summary.unpaidCount} unpaid
            </p>
            <Progress value={(summary.paidCount / existing.tenure_months) * 100} />
          </section>
        ) : (
          <section className="border-t pt-5">
            <h2 className="flex items-center gap-2 font-bold">
              <CreditCard className="h-4 w-4" />
              Repayment account
            </h2>
            <p className="mt-3 break-words text-sm text-muted-foreground">
              {f.repayment_method === "automatic" ? "Automatic deduction" : "Bank transfer"}
            </p>
            <p className="mt-1 break-words text-sm">{f.repayment_account || "—"}</p>
          </section>
        )}
      </aside>
    </form>
  );
}
function Field({ id, label, children }: { id: string; label: string; children: ReactNode }) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id} className="font-semibold">
        {label}
      </Label>
      {children}
    </div>
  );
}
function Summary({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-wrap justify-between gap-2">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="font-semibold">{value}</dd>
    </div>
  );
}
