import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { AppShell, StatusBadge } from "@/components/app-shell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { useAuth } from "@/hooks/use-auth";
import { deleteDeposit, recordReturn as recordReturnFn } from "@/lib/deposits.functions";
import {
  depositQuery,
  fmtDate,
  fmtDateTime,
  fmtMoney,
  nextReminder,
  toISODate,
} from "@/lib/deposits";

export const Route = createFileRoute("/_authenticated/deposits/$id")({
  head: () => ({
    meta: [
      { title: "Deposit details — DepositDesk" },
      {
        name: "description",
        content: "Deposit details, recorded returns and outstanding balance.",
      },
      { property: "og:title", content: "Deposit details — DepositDesk" },
      {
        property: "og:description",
        content: "Deposit details, recorded returns and outstanding balance.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  loader: ({ context, params }) => context.queryClient.ensureQueryData(depositQuery(params.id)),
  component: DepositDetail,
});

function DepositDetail() {
  const { id } = Route.useParams();
  const { data: d } = useSuspenseQuery(depositQuery(id));
  const { isAdmin } = useAuth();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const [amount, setAmount] = useState(String(d.outstanding));
  const [date, setDate] = useState(toISODate(new Date()));
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);
  const amt = Number(amount) || 0;
  const after = Math.max(0, d.outstanding - amt);
  const next = nextReminder(d);

  async function recordReturn(e: React.FormEvent) {
    e.preventDefault();
    if (amt <= 0 || amt > d.outstanding) {
      toast.error(`Enter an amount up to ${fmtMoney(d.outstanding, true)}`);
      return;
    }
    setBusy(true);
    try {
      await recordReturnFn({
        data: { deposit_id: d.id, amount: amt, returned_on: date, notes: notes || null },
      });
      toast.success("Return recorded");
      setNotes("");
      await qc.invalidateQueries({ queryKey: ["deposits"] });
      setAmount(String(after));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not record return");
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    try {
      await deleteDeposit({ data: { id: d.id } });
      toast.success("Deposit deleted");
      // Leave the deleted deposit's page before refreshing, so it is not fetched again.
      await navigate({ to: "/deposits" });
      qc.removeQueries({ queryKey: ["deposits", d.id] });
      await qc.invalidateQueries({ queryKey: ["deposits"] });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not delete deposit");
    }
  }

  const activity = [
    {
      title: "Deposit registered",
      when: fmtDateTime(new Date(d.created_at)),
      who: d.created_by_name,
      t: d.created_at,
    },
    ...d.returns.map((r) => ({
      title: `Return recorded — ${fmtMoney(Number(r.amount), true)}`,
      when: fmtDate(r.returned_on) + (r.notes ? ` · ${r.notes}` : ""),
      who: r.created_by_name,
      t: r.created_at,
    })),
  ].sort((a, b) => a.t.localeCompare(b.t));

  return (
    <AppShell crumb="Deposits">
      <p className="text-sm text-muted-foreground">
        <Link to="/deposits" className="hover:text-primary">
          Deposits
        </Link>{" "}
        / {d.code}
      </p>
      <div className="mt-2 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <h1 className="text-3xl font-extrabold">{d.recipient}</h1>
          <StatusBadge status={d.status} />
        </div>
        {isAdmin && (
          <div className="flex gap-2">
            <Button variant="outline" asChild>
              <Link to="/deposits/$id/edit" params={{ id: d.id }}>
                Edit deposit
              </Link>
            </Button>
            <AlertDialog>
              <AlertDialogTrigger asChild>
                <Button variant="outline" className="text-destructive">
                  Delete
                </Button>
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>Delete {d.code}?</AlertDialogTitle>
                  <AlertDialogDescription>
                    This removes the deposit and all its recorded returns. It can't be undone.
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>Cancel</AlertDialogCancel>
                  <AlertDialogAction onClick={remove}>Delete</AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          </div>
        )}
      </div>
      <p className="mt-1 text-sm text-muted-foreground">
        {d.code} | Created {fmtDate(d.created_at)}
        {d.created_by_name ? ` by ${d.created_by_name}` : ""}
      </p>

      <div className="mt-8 grid gap-6 lg:grid-cols-[1fr_380px]">
        <div className="space-y-6">
          <div className="grid gap-4 rounded-xl border bg-card p-6 shadow-card sm:grid-cols-3">
            <Amt k="Original deposit" v={fmtMoney(Number(d.amount), true)} />
            <Amt k="Returned" v={fmtMoney(d.returned, true)} />
            <Amt k="Outstanding" v={fmtMoney(d.outstanding, true)} tone="text-primary" />
            <p className="text-sm text-muted-foreground sm:col-span-3">
              Expected return: {fmtDate(d.return_by)}
            </p>
          </div>

          {isAdmin && d.outstanding > 0 && (
            <form onSubmit={recordReturn} className="rounded-xl border bg-card p-6 shadow-card">
              <h2 className="text-lg font-bold">Record a return</h2>
              <p className="text-sm text-muted-foreground">
                Record funds received for this deposit.
              </p>
              <div className="mt-5 grid gap-5 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label className="font-semibold">Amount returned (SGD) *</Label>
                  <Input
                    type="number"
                    step="0.01"
                    min="0.01"
                    max={d.outstanding}
                    required
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                  />
                  <p className="text-xs text-muted-foreground">
                    Maximum: {fmtMoney(d.outstanding, true)} outstanding
                  </p>
                </div>
                <div className="space-y-1.5">
                  <Label className="font-semibold">Date returned *</Label>
                  <Input
                    type="date"
                    required
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5 sm:col-span-2">
                  <Label className="font-semibold">Notes / reference</Label>
                  <Textarea
                    rows={2}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Bank transfer - REF..."
                  />
                </div>
              </div>
              <div className="mt-5 flex flex-wrap items-center justify-between gap-4 rounded-lg bg-primary-soft p-4">
                <div>
                  <p className="text-xs text-muted-foreground">Balance after this return</p>
                  <p className="font-bold">
                    {fmtMoney(after, true)}
                    {after === 0 ? " / Fully returned" : ""}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    Scheduled reminders stop when fully returned.
                  </p>
                </div>
                <Button type="submit" disabled={busy}>
                  {busy ? "Saving…" : "Confirm return"}
                </Button>
              </div>
            </form>
          )}
        </div>

        <div className="space-y-6">
          <div className="rounded-xl border bg-card p-6 shadow-card">
            <h2 className="font-bold">Deposit information</h2>
            <dl className="mt-4 space-y-4 text-sm">
              <Info k="Who requested" v={d.requested_by} />
              <Info k="Deposit paid on" v={fmtDate(d.paid_on)} />
              <Info k="Purpose of deposit" v={d.purpose} />
            </dl>
            <div className="mt-4 rounded-lg bg-muted p-3 text-sm">
              {next
                ? `Next reminder: ${fmtDateTime(next)} to ${d.reminder_email}`
                : "No upcoming reminder"}
              <Link
                to="/reminders/$id"
                params={{ id: d.id }}
                className="mt-1 block font-semibold text-primary"
              >
                Reminder settings →
              </Link>
            </div>
          </div>
          <div className="rounded-xl border bg-card p-6 shadow-card">
            <h2 className="font-bold">Activity</h2>
            <ul className="mt-4 space-y-4 border-l pl-4 text-sm">
              {activity.map((a, i) => (
                <li key={i}>
                  <p className="font-semibold">{a.title}</p>
                  <p className="text-muted-foreground">
                    {a.when}
                    {a.who ? ` | ${a.who}` : ""}
                  </p>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </AppShell>
  );
}

function Amt({ k, v, tone }: { k: string; v: string; tone?: string }) {
  return (
    <div>
      <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{k}</p>
      <p className={`mt-1 text-xl font-extrabold ${tone ?? ""}`}>{v}</p>
    </div>
  );
}
function Info({ k, v }: { k: string; v: string }) {
  return (
    <div>
      <dt className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{k}</dt>
      <dd className="mt-0.5 font-semibold">{v}</dd>
    </div>
  );
}
