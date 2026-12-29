import { createFileRoute, Link } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { AppShell, StatusBadge } from "@/components/app-shell";
import { depositsQuery, fmtDateTime, nextReminder } from "@/lib/deposits";

export const Route = createFileRoute("/_authenticated/reminders/")({
  head: () => ({
    meta: [
      { title: "Reminders — DepositDesk" },
      { name: "description", content: "Review return reminder schedules for open deposits." },
      { property: "og:title", content: "Reminders — DepositDesk" },
      {
        property: "og:description",
        content: "Review return reminder schedules for open deposits.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  loader: ({ context }) => context.queryClient.ensureQueryData(depositsQuery),
  component: Reminders,
});

function Reminders() {
  const { data } = useSuspenseQuery(depositsQuery);
  const rows = data
    .filter((d) => d.status !== "Returned")
    .map((d) => ({ d, next: nextReminder(d) }))
    .sort((a, b) => (a.next?.getTime() ?? Infinity) - (b.next?.getTime() ?? Infinity));
  return (
    <AppShell crumb="Reminders">
      <h1 className="text-3xl font-extrabold">Reminders</h1>
      <p className="mt-1 text-muted-foreground">Return reminder emails for open deposits.</p>
      <div className="mt-8 overflow-x-auto rounded-xl border bg-card shadow-card">
        <table className="w-full text-sm">
          <thead className="bg-muted text-left text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            <tr>
              <th className="px-5 py-3">Deposit</th>
              <th className="px-5 py-3">Send to</th>
              <th className="px-5 py-3">Next email</th>
              <th className="px-5 py-3">Status</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {rows.map(({ d, next }) => (
              <tr key={d.id} className="border-t">
                <td className="px-5 py-3">
                  <p className="text-xs font-bold text-primary">{d.code}</p>
                  {d.recipient}
                </td>
                <td className="px-5 py-3">
                  {d.reminder_email ?? <span className="text-muted-foreground">Not set</span>}
                </td>
                <td className="px-5 py-3">
                  {next ? (
                    fmtDateTime(next)
                  ) : (
                    <span className="text-muted-foreground">
                      {d.reminder_enabled ? "—" : "Off"}
                    </span>
                  )}
                </td>
                <td className="px-5 py-3">
                  <StatusBadge status={d.status} />
                </td>
                <td className="px-5 py-3 text-right">
                  <Link
                    to="/reminders/$id"
                    params={{ id: d.id }}
                    className="font-semibold text-primary"
                  >
                    Open
                  </Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </AppShell>
  );
}
