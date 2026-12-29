import { createFileRoute, Link } from "@tanstack/react-router";
import { useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { AppShell } from "@/components/app-shell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Checkbox } from "@/components/ui/checkbox";
import { useAuth } from "@/hooks/use-auth";
import { saveReminder } from "@/lib/deposits.functions";
import {
  depositQuery,
  fmtDate,
  fmtDateTime,
  fmtMoney,
  nextReminder,
  parseDate,
} from "@/lib/deposits";

export const Route = createFileRoute("/_authenticated/reminders/$id")({
  head: () => ({
    meta: [
      { title: "Reminder email — DepositDesk" },
      {
        name: "description",
        content: "Configure a deposit return reminder and review its email preview.",
      },
      { property: "og:title", content: "Reminder email — DepositDesk" },
      {
        property: "og:description",
        content: "Configure a deposit return reminder and review its email preview.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  loader: ({ context, params }) => context.queryClient.ensureQueryData(depositQuery(params.id)),
  component: ReminderSetup,
});

function ReminderSetup() {
  const { id } = Route.useParams();
  const { data: d } = useSuspenseQuery(depositQuery(id));
  const { isAdmin } = useAuth();
  const qc = useQueryClient();
  const [s, setS] = useState({
    reminder_enabled: d.reminder_enabled,
    reminder_email: d.reminder_email ?? "",
    reminder_cc: d.reminder_cc ?? "",
    remind_before: d.remind_before,
    remind_before_days: d.remind_before_days,
    remind_on_due: d.remind_on_due,
    remind_overdue: d.remind_overdue,
    send_time: d.send_time,
  });
  const [busy, setBusy] = useState(false);
  const next = nextReminder({ ...d, ...s, reminder_email: s.reminder_email || null });
  const firstName = d.requested_by.split(" ")[0];
  const dueShort = parseDate(d.return_by).toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
  });

  async function save() {
    setBusy(true);
    try {
      await saveReminder({ data: { ...s, id: d.id } });
      toast.success("Reminder saved");
      await qc.invalidateQueries({ queryKey: ["deposits"] });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not save reminder");
    } finally {
      setBusy(false);
    }
  }

  const dis = !isAdmin;
  return (
    <AppShell crumb="Reminders">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-extrabold">Reminder email</h1>
          <p className="mt-1 text-muted-foreground">
            <Link to="/deposits/$id" params={{ id: d.id }} className="hover:text-primary">
              {d.code}
            </Link>{" "}
            / {d.recipient}
          </p>
        </div>
        {isAdmin && (
          <Button size="lg" onClick={save} disabled={busy}>
            {busy ? "Saving…" : "Save reminder"}
          </Button>
        )}
      </div>

      <div className="mt-8 grid gap-6 lg:grid-cols-2">
        <div className="rounded-xl border bg-card p-6 shadow-card">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold">Reminder settings</h2>
            <Switch
              disabled={dis}
              checked={s.reminder_enabled}
              onCheckedChange={(v) => setS({ ...s, reminder_enabled: v })}
              aria-label="Reminders on"
            />
          </div>
          <div className="mt-6 space-y-5">
            <div className="space-y-1.5">
              <Label className="font-semibold">To *</Label>
              <Input
                disabled={dis}
                type="email"
                value={s.reminder_email}
                onChange={(e) => setS({ ...s, reminder_email: e.target.value })}
              />
            </div>
            <div className="space-y-1.5">
              <Label className="font-semibold">Cc</Label>
              <Input
                disabled={dis}
                type="email"
                value={s.reminder_cc}
                onChange={(e) => setS({ ...s, reminder_cc: e.target.value })}
              />
            </div>
            <div className="space-y-3">
              <Label className="font-semibold">Send reminders</Label>
              <label className="flex items-center gap-3 text-sm">
                <Checkbox
                  disabled={dis}
                  checked={s.remind_before}
                  onCheckedChange={(v) => setS({ ...s, remind_before: !!v })}
                />
                <Input
                  disabled={dis}
                  type="number"
                  min={1}
                  max={60}
                  className="h-8 w-16"
                  value={s.remind_before_days}
                  onChange={(e) => setS({ ...s, remind_before_days: Number(e.target.value) })}
                />
                days before expected return
              </label>
              <label className="flex items-center gap-3 text-sm">
                <Checkbox
                  disabled={dis}
                  checked={s.remind_on_due}
                  onCheckedChange={(v) => setS({ ...s, remind_on_due: !!v })}
                />
                On the expected return date
              </label>
              <label className="flex items-center gap-3 text-sm">
                <Checkbox
                  disabled={dis}
                  checked={s.remind_overdue}
                  onCheckedChange={(v) => setS({ ...s, remind_overdue: !!v })}
                />
                Every 7 days while overdue
              </label>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label className="font-semibold">Send time</Label>
                <Input
                  disabled={dis}
                  type="time"
                  value={s.send_time}
                  onChange={(e) => setS({ ...s, send_time: e.target.value })}
                />
              </div>
              <div className="space-y-1.5">
                <Label className="font-semibold">Time zone</Label>
                <Input disabled value="Asia/Singapore" />
              </div>
            </div>
            <div className="rounded-lg bg-primary-soft p-4 text-sm">
              <p className="font-bold">
                {next ? `Next email: ${fmtDateTime(next)}` : "No upcoming email"}
              </p>
              <p className="text-muted-foreground">Reminders stop when the balance reaches zero.</p>
            </div>
          </div>
        </div>

        <div className="rounded-xl border bg-card p-6 shadow-card">
          <h2 className="text-lg font-bold">Email preview</h2>
          <div className="mt-4 space-y-1 border-b pb-4 text-sm">
            <p>
              <span className="text-muted-foreground">To</span> {s.reminder_email || "—"}
            </p>
            {s.reminder_cc && (
              <p>
                <span className="text-muted-foreground">Cc</span> {s.reminder_cc}
              </p>
            )}
          </div>
          <p className="mt-4 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            Subject
          </p>
          <p className="font-bold">
            Deposit return due {dueShort} - {d.code}
          </p>
          <div className="mt-4 space-y-3 text-sm">
            <p>Hi {firstName},</p>
            <p>
              Your deposit with {d.recipient} is due to be returned on {fmtDate(d.return_by)}.
            </p>
            <table className="w-full rounded-lg bg-muted text-left">
              <tbody>
                <tr>
                  <th className="p-3">Outstanding amount</th>
                  <td className="p-3 font-bold">{fmtMoney(d.outstanding, true)}</td>
                </tr>
                <tr className="border-t">
                  <th className="p-3">Purpose</th>
                  <td className="p-3">{d.purpose}</td>
                </tr>
              </tbody>
            </table>
            <p>
              Please follow up with the recipient and record the return in DepositDesk once funds
              are received.
            </p>
            <span className="inline-block rounded-md bg-primary px-4 py-2 font-semibold text-primary-foreground">
              View deposit
            </span>
          </div>
        </div>
      </div>
    </AppShell>
  );
}
