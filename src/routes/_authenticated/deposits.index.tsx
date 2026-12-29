import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { AppShell, StatusBadge } from "@/components/app-shell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useAuth } from "@/hooks/use-auth";
import {
  daysBetween,
  depositsQuery,
  fmtDate,
  fmtMoney,
  parseDate,
  type Deposit,
} from "@/lib/deposits";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/deposits/")({
  head: () => ({
    meta: [
      { title: "Deposits — DepositDesk" },
      {
        name: "description",
        content: "Track deposits, outstanding balances and expected return dates.",
      },
      { property: "og:title", content: "Deposits — DepositDesk" },
      {
        property: "og:description",
        content: "Track deposits, outstanding balances and expected return dates.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  loader: ({ context }) => context.queryClient.ensureQueryData(depositsQuery),
  component: DepositsPage,
});

function Stat({
  label,
  value,
  sub,
  tone,
}: {
  label: string;
  value: number;
  sub: string;
  tone: string;
}) {
  return (
    <div className="rounded-xl border bg-card p-5 shadow-card">
      <p className="text-sm font-semibold text-muted-foreground">{label}</p>
      <p className={cn("mt-2 text-3xl font-extrabold", tone)}>
        SGD {value.toLocaleString("en-SG")}
      </p>
      <p className="mt-2 text-sm text-muted-foreground">{sub}</p>
    </div>
  );
}

function DepositsPage() {
  const { data } = useSuspenseQuery(depositsQuery);
  const { isAdmin } = useAuth();
  const navigate = useNavigate();
  const [tab, setTab] = useState<"all" | "active" | "returned">("all");
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("all");
  const [range, setRange] = useState("all");
  const [selected, setSelected] = useState<string[]>([]);

  const today = new Date();
  const open = data.filter((d) => d.status !== "Returned");
  const dueSoon = data.filter((d) => d.status === "Due soon");
  const overdue = data.filter((d) => d.status === "Overdue");
  const returnedThisMonth = data.filter((d) =>
    d.returns.some((r) => {
      const rd = parseDate(r.returned_on);
      return rd.getMonth() === today.getMonth() && rd.getFullYear() === today.getFullYear();
    }),
  );
  const sum = (arr: Deposit[], f: (d: Deposit) => number) => arr.reduce((s, d) => s + f(d), 0);
  const returnedSum = returnedThisMonth.reduce(
    (s, d) =>
      s +
      d.returns
        .filter((r) => {
          const rd = parseDate(r.returned_on);
          return rd.getMonth() === today.getMonth() && rd.getFullYear() === today.getFullYear();
        })
        .reduce((a, r) => a + Number(r.amount), 0),
    0,
  );

  const rows = useMemo(() => {
    return data.filter((d) => {
      if (tab === "active" && d.status === "Returned") return false;
      if (tab === "returned" && d.status !== "Returned") return false;
      if (status !== "all" && d.status !== status) return false;
      if (range !== "all") {
        const diff = daysBetween(today, parseDate(d.return_by));
        if (range === "7" && (diff < 0 || diff > 7)) return false;
        if (range === "30" && (diff < 0 || diff > 30)) return false;
        if (range === "past" && diff >= 0) return false;
      }
      const s = q.trim().toLowerCase();
      if (
        s &&
        ![d.code, d.recipient, d.purpose, d.requested_by].some((v) => v.toLowerCase().includes(s))
      )
        return false;
      return true;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, tab, q, status, range]);

  const allSel = rows.length > 0 && rows.every((r) => selected.includes(r.id));

  return (
    <AppShell crumb="Deposits">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-extrabold">Deposits</h1>
          <p className="mt-1 text-muted-foreground">
            Track who holds each deposit and when it should come back.
          </p>
        </div>
        {isAdmin && (
          <div className="flex gap-3">
            <Button variant="outline" size="lg" asChild>
              <Link to="/exports" search={selected.length ? { ids: selected.join(",") } : {}}>
                Export to Excel{selected.length ? ` (${selected.length})` : ""}
              </Link>
            </Button>
            <Button size="lg" asChild>
              <Link to="/deposits/new">+ Register deposit</Link>
            </Button>
          </div>
        )}
      </div>

      <div className="mt-8 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat
          label="Outstanding"
          value={sum(open, (d) => d.outstanding)}
          sub={`${open.length} deposits to recover`}
          tone="text-primary"
        />
        <Stat
          label="Due in 7 days"
          value={sum(dueSoon, (d) => d.outstanding)}
          sub={`${dueSoon.length} deposits need follow-up`}
          tone="text-warning"
        />
        <Stat
          label="Overdue"
          value={sum(overdue, (d) => d.outstanding)}
          sub={`${overdue.length} past return date`}
          tone="text-destructive"
        />
        <Stat
          label="Returned this month"
          value={returnedSum}
          sub={`${returnedThisMonth.length} deposits with returns`}
          tone="text-success"
        />
      </div>

      <div className="mt-8 rounded-xl border bg-card shadow-card">
        <div className="flex gap-6 border-b px-6">
          {(
            [
              ["all", "All deposits", data.length],
              ["active", "Active", open.length],
              ["returned", "Returned", data.length - open.length],
            ] as const
          ).map(([k, l, n]) => (
            <button
              key={k}
              onClick={() => setTab(k)}
              className={cn(
                "-mb-px border-b-2 py-4 text-sm",
                tab === k
                  ? "border-primary font-bold text-primary"
                  : "border-transparent text-muted-foreground",
              )}
            >
              {l} <span className="ml-1">{n}</span>
            </button>
          ))}
        </div>
        <div className="flex flex-wrap gap-3 p-5">
          <Input
            placeholder="Search recipient, deposit ID or purpose..."
            value={q}
            onChange={(e) => setQ(e.target.value)}
            className="max-w-md flex-1"
          />
          <div className="ml-auto flex gap-3">
            <Select value={status} onValueChange={setStatus}>
              <SelectTrigger className="w-44">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Status: All</SelectItem>
                {["Active", "Due soon", "Overdue", "Returned"].map((s) => (
                  <SelectItem key={s} value={s}>
                    {s}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select value={range} onValueChange={setRange}>
              <SelectTrigger className="w-52">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Return date: All dates</SelectItem>
                <SelectItem value="7">Next 7 days</SelectItem>
                <SelectItem value="30">Next 30 days</SelectItem>
                <SelectItem value="past">Past return date</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-muted text-left text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              <tr>
                <th className="w-10 px-4 py-3">
                  <Checkbox
                    checked={allSel}
                    onCheckedChange={(v) => setSelected(v ? rows.map((r) => r.id) : [])}
                    aria-label="Select all"
                  />
                </th>
                <th className="px-2 py-3">Deposit / Recipient</th>
                <th className="px-4 py-3">Purpose</th>
                <th className="px-4 py-3 text-right">Amount</th>
                <th className="px-4 py-3">Return by</th>
                <th className="px-4 py-3">Requested by</th>
                <th className="px-4 py-3">Status</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((d) => (
                <tr
                  key={d.id}
                  className="cursor-pointer border-t hover:bg-primary-soft/50"
                  onClick={() => navigate({ to: "/deposits/$id", params: { id: d.id } })}
                >
                  <td className="px-4 py-3" onClick={(e) => e.stopPropagation()}>
                    <Checkbox
                      checked={selected.includes(d.id)}
                      onCheckedChange={(v) =>
                        setSelected((s) => (v ? [...s, d.id] : s.filter((x) => x !== d.id)))
                      }
                      aria-label={`Select ${d.code}`}
                    />
                  </td>
                  <td className="px-2 py-3">
                    <p className="text-xs font-bold text-primary">{d.code}</p>
                    <p>{d.recipient}</p>
                  </td>
                  <td className="max-w-xs truncate px-4 py-3">{d.purpose}</td>
                  <td className="px-4 py-3 text-right font-bold">{fmtMoney(Number(d.amount))}</td>
                  <td className={cn("px-4 py-3", d.status === "Overdue" && "text-destructive")}>
                    {fmtDate(d.return_by)}
                  </td>
                  <td className="px-4 py-3">{d.requested_by}</td>
                  <td className="px-4 py-3">
                    <StatusBadge status={d.status} />
                  </td>
                </tr>
              ))}
              {rows.length === 0 && (
                <tr>
                  <td colSpan={7} className="px-4 py-12 text-center text-muted-foreground">
                    No deposits match these filters.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <p className="border-t px-6 py-4 text-sm text-muted-foreground">
          Showing {rows.length} of {data.length} deposits | All amounts in SGD
        </p>
      </div>
    </AppShell>
  );
}
