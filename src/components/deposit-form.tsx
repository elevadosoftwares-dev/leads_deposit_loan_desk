import { useState } from "react";
import { useNavigate, Link } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { AiAssistance } from "@/components/ai-assistance";
import { saveDeposit } from "@/lib/deposits.functions";
import { fmtDate, fmtDateTime, fmtMoney, parseDate, toISODate, type Deposit } from "@/lib/deposits";

export function DepositForm({ existing }: { existing?: Deposit }) {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const today = toISODate(new Date());
  const [f, setF] = useState({
    recipient: existing?.recipient ?? "",
    amount: existing ? String(existing.amount) : "",
    return_by: existing?.return_by ?? "",
    purpose: existing?.purpose ?? "",
    requested_by: existing?.requested_by ?? "",
    paid_on: existing?.paid_on ?? today,
    reminder_email: existing?.reminder_email ?? "",
    remind_before_days: existing?.remind_before_days ?? 3,
  });
  const [busy, setBusy] = useState(false);
  const set =
    (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
      setF({ ...f, [k]: e.target.value });

  const amt = Number(f.amount) || 0;
  let firstReminder: string | null = null;
  if (f.return_by && f.reminder_email) {
    const d = parseDate(f.return_by);
    d.setDate(d.getDate() - Number(f.remind_before_days));
    d.setHours(9, 0);
    firstReminder = fmtDateTime(d);
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (amt <= 0) {
      toast.error("Enter an amount greater than zero");
      return;
    }
    setBusy(true);
    try {
      const { id } = await saveDeposit({
        data: {
          id: existing?.id ?? null,
          recipient: f.recipient.trim(),
          amount: amt,
          return_by: f.return_by,
          purpose: f.purpose.trim(),
          requested_by: f.requested_by.trim(),
          paid_on: f.paid_on || null,
          reminder_email: f.reminder_email.trim() || null,
          remind_before_days: Number(f.remind_before_days),
        },
      });
      await qc.invalidateQueries({ queryKey: ["deposits"] });
      toast.success(existing ? "Deposit updated" : "Deposit registered");
      navigate({ to: "/deposits/$id", params: { id } });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not save deposit");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={save} className="grid gap-6 lg:grid-cols-[1fr_380px]">
      <div className="rounded-xl border bg-card p-6 shadow-card">
        <h2 className="flex items-center gap-3 text-lg font-bold">
          <span className="grid h-7 w-7 place-items-center rounded-full bg-primary text-sm text-primary-foreground">
            1
          </span>
          Deposit information
        </h2>
        <div className="mt-6 grid gap-5 sm:grid-cols-2">
          <Field label="To whom *">
            <Input
              required
              value={f.recipient}
              onChange={set("recipient")}
              placeholder="Recipient name"
            />
          </Field>
          <Field label="How much (SGD) *">
            <Input
              required
              type="number"
              step="0.01"
              min="0.01"
              value={f.amount}
              onChange={set("amount")}
              placeholder="0.00"
            />
          </Field>
          <Field label="When return *">
            <Input required type="date" value={f.return_by} onChange={set("return_by")} />
          </Field>
          <Field label="Deposit paid on">
            <Input type="date" value={f.paid_on ?? ""} onChange={set("paid_on")} />
          </Field>
          <div className="sm:col-span-2">
            <Field label="Purpose of deposit *">
              <Textarea required value={f.purpose} onChange={set("purpose")} rows={3} />
            </Field>
          </div>
          <Field label="Who requested *">
            <Input required value={f.requested_by} onChange={set("requested_by")} />
          </Field>
          <Field label="Reminder email">
            <Input
              type="email"
              value={f.reminder_email}
              onChange={set("reminder_email")}
              placeholder="name@company.com"
            />
          </Field>
          <Field label="Remind days before return">
            <Input
              type="number"
              min="0"
              max="60"
              value={f.remind_before_days}
              onChange={(e) => setF({ ...f, remind_before_days: Number(e.target.value) })}
            />
          </Field>
        </div>
      </div>
      <div className="space-y-4">
        <AiAssistance
          area="deposits"
          recordId={existing?.id}
          draft={Object.fromEntries(
            Object.entries(f).map(([key, value]) => [key, String(value ?? "")]),
          )}
          label="AI form review"
        />
        <div className="rounded-xl border bg-card p-6 shadow-card">
          <dl className="space-y-4 text-sm">
            <Row k="Recipient" v={f.recipient || "—"} />
            <Row k="Deposit amount" v={fmtMoney(amt, true)} />
            <Row k="Expected return" v={f.return_by ? fmtDate(f.return_by) : "—"} />
            <Row k="First reminder" v={firstReminder ?? "No reminder"} />
            <p className="text-xs text-muted-foreground">Asia/Singapore</p>
          </dl>
        </div>
        <div className="rounded-xl bg-primary-soft p-6">
          <h3 className="font-bold">{existing ? "Update record" : "Ready to track"}</h3>
          <p className="mt-1 text-sm text-muted-foreground">
            {existing
              ? `Changes apply to ${existing.code}.`
              : "Saving creates a deposit ID and adds this record to your register."}
          </p>
        </div>
        <div className="flex gap-3">
          <Button type="button" variant="outline" className="flex-1" asChild>
            <Link to="/deposits">Cancel</Link>
          </Button>
          <Button type="submit" className="flex-1" disabled={busy}>
            {busy ? "Saving…" : "Save deposit"}
          </Button>
        </div>
      </div>
    </form>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1.5">
      <Label className="font-semibold">{label}</Label>
      {children}
    </div>
  );
}
function Row({ k, v }: { k: string; v: string }) {
  return (
    <div>
      <dt className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{k}</dt>
      <dd className="mt-0.5 font-bold">{v}</dd>
    </div>
  );
}
