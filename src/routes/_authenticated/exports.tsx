import { createFileRoute } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { useState } from "react";
import { AppShell, ViewOnlyNote } from "@/components/app-shell";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { useAuth } from "@/hooks/use-auth";
import {
  depositsQuery,
  fmtDate,
  fmtDateTime,
  nextReminder,
  toISODate,
  type Deposit,
} from "@/lib/deposits";

export const Route = createFileRoute("/_authenticated/exports")({
  validateSearch: (s: Record<string, unknown>): { ids?: string } =>
    typeof s["ids"] === "string" ? { ids: s["ids"] } : {},
  head: () => ({
    meta: [
      { title: "Export to Excel — DepositDesk" },
      { name: "description", content: "Export deposit records for reporting and reconciliation." },
      { property: "og:title", content: "Export to Excel — DepositDesk" },
      {
        property: "og:description",
        content: "Export deposit records for reporting and reconciliation.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  loader: ({ context }) => context.queryClient.ensureQueryData(depositsQuery),
  component: ExportPage,
});

const GROUPS: { key: string; label: string; cols: [string, (d: Deposit) => string | number][] }[] =
  [
    {
      key: "id",
      label: "Deposit ID and status",
      cols: [
        ["Deposit ID", (d) => d.code],
        ["Status", (d) => d.status],
      ],
    },
    { key: "to", label: "To whom / recipient", cols: [["To whom", (d) => d.recipient]] },
    {
      key: "amt",
      label: "How much / currency",
      cols: [
        ["Amount", (d) => Number(d.amount)],
        ["Currency", (d) => d.currency],
      ],
    },
    {
      key: "ret",
      label: "When return / expected date",
      cols: [["Expected return", (d) => fmtDate(d.return_by)]],
    },
    { key: "pur", label: "Purpose of deposit", cols: [["Purpose", (d) => d.purpose]] },
    { key: "req", label: "Who requested", cols: [["Requested by", (d) => d.requested_by]] },
    {
      key: "rem",
      label: "Reminder email and schedule",
      cols: [
        ["Reminder email", (d) => d.reminder_email ?? ""],
        [
          "Next reminder",
          (d) => {
            const n = nextReminder(d);
            return n ? fmtDateTime(n) : "";
          },
        ],
      ],
    },
    {
      key: "bal",
      label: "Amount returned / balance",
      cols: [
        ["Returned", (d) => d.returned],
        ["Balance", (d) => d.outstanding],
      ],
    },
  ];

function ExportPage() {
  const { data } = useSuspenseQuery(depositsQuery);
  const { ids } = Route.useSearch();
  const { isAdmin, isLoading } = useAuth();
  const selectedIds = ids?.split(",") ?? [];
  const [scope, setScope] = useState<"all" | "selected">(selectedIds.length ? "selected" : "all");
  const [groups, setGroups] = useState(GROUPS.map((g) => g.key));
  const rows = scope === "selected" ? data.filter((d) => selectedIds.includes(d.id)) : data;
  const cols = GROUPS.filter((g) => groups.includes(g.key)).flatMap((g) => g.cols);
  const fileName = `deposits_${toISODate(new Date())}.xlsx`;

  async function download() {
    const XLSX = await import("xlsx");
    const sheet = XLSX.utils.aoa_to_sheet([
      cols.map((c) => c[0]),
      ...rows.map((d) => cols.map((c) => c[1](d))),
    ]);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, sheet, "Deposits");
    XLSX.writeFile(wb, fileName);
  }

  if (isLoading) return <AppShell crumb="Exports">{null}</AppShell>;
  if (!isAdmin)
    return (
      <AppShell crumb="Exports">
        <ViewOnlyNote />
      </AppShell>
    );

  return (
    <AppShell crumb="Exports">
      <h1 className="text-3xl font-extrabold">Export to Excel</h1>
      <p className="mt-1 text-muted-foreground">
        Create a workbook for reporting, reconciliation, or follow-up.
      </p>
      <div className="mt-8 grid gap-6 lg:grid-cols-[380px_1fr]">
        <div className="space-y-6">
          <div className="rounded-xl border bg-card p-6 shadow-card">
            <h2 className="font-bold">1 Select records</h2>
            <div className="mt-4 space-y-2 text-sm">
              <label className="flex items-center gap-2">
                <input type="radio" checked={scope === "all"} onChange={() => setScope("all")} />{" "}
                All deposits ({data.length} records)
              </label>
              <label className="flex items-center gap-2">
                <input
                  type="radio"
                  disabled={!selectedIds.length}
                  checked={scope === "selected"}
                  onChange={() => setScope("selected")}
                />{" "}
                Selected rows ({selectedIds.length})
              </label>
              {!selectedIds.length && (
                <p className="text-xs text-muted-foreground">
                  Tick rows on the Deposits page to export only those.
                </p>
              )}
            </div>
          </div>
          <div className="rounded-xl border bg-card p-6 shadow-card">
            <h2 className="font-bold">2 Choose columns</h2>
            <div className="mt-4 space-y-3">
              {GROUPS.map((g) => (
                <label key={g.key} className="flex items-center gap-3 text-sm">
                  <Checkbox
                    checked={groups.includes(g.key)}
                    onCheckedChange={(v) =>
                      setGroups((s) => (v ? [...s, g.key] : s.filter((x) => x !== g.key)))
                    }
                  />
                  {g.label}
                </label>
              ))}
            </div>
            <p className="mt-4 text-xs text-muted-foreground">
              {groups.length} column groups selected · Dates: DD MMM YYYY · Amounts: numeric
            </p>
          </div>
        </div>
        <div className="rounded-xl border bg-card p-6 shadow-card">
          <div className="flex items-center justify-between">
            <h2 className="font-bold">Workbook preview</h2>
            <span className="rounded bg-success-soft px-2 py-1 text-xs font-bold text-success">
              .xlsx
            </span>
          </div>
          <p className="mt-1 text-sm text-muted-foreground">{fileName}</p>
          <div className="mt-4 overflow-x-auto rounded-lg border">
            <table className="w-full text-xs">
              <thead className="bg-muted">
                <tr>
                  {cols.map((c) => (
                    <th key={c[0]} className="whitespace-nowrap px-3 py-2 text-left">
                      {c[0]}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.slice(0, 5).map((d) => (
                  <tr key={d.id} className="border-t">
                    {cols.map((c) => (
                      <td key={c[0]} className="whitespace-nowrap px-3 py-2">
                        {String(c[1](d))}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-3 text-xs text-muted-foreground">
            Previewing {Math.min(5, rows.length)} of {rows.length} rows
          </p>
          <div className="mt-6 flex items-center justify-between gap-4 rounded-lg bg-primary-soft p-4">
            <p className="text-sm font-semibold">
              Ready to export {rows.length} deposits with {cols.length} columns.
            </p>
            <Button onClick={download} disabled={!rows.length || !cols.length}>
              Download .xlsx
            </Button>
          </div>
        </div>
      </div>
    </AppShell>
  );
}
