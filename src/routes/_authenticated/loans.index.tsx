import { createFileRoute, Link, type SearchSchemaInput } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { Plus, Search, ChevronLeft, ChevronRight } from "lucide-react";
import { AppShell } from "@/components/app-shell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import {
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
} from "@/components/ui/select";
import { LoanStat, LoanStatus, DeleteLoan, LoanError, LoanNotFound } from "@/components/loan-ui";
import { useAuth } from "@/hooks/use-auth";
import { loansQuery, loanSummary, loanHead } from "@/lib/loans";
import { fmtDate, fmtMoney } from "@/lib/deposits";

export const Route = createFileRoute("/_authenticated/loans/")({
  head: () =>
    loanHead(
      "Loan Tracker",
      "Business loans, borrowing entities, banks and monthly repayment progress.",
    ),
  validateSearch: (
    s: { q?: string; bank?: string; status?: string; page?: number } & SearchSchemaInput,
  ) => ({
    q: typeof s.q === "string" ? s.q : "",
    bank: typeof s.bank === "string" ? s.bank : "all",
    status: typeof s.status === "string" ? s.status : "all",
    page: Math.max(1, Math.floor(Number(s.page) || 1)),
  }),
  loader: ({ context }) => context.queryClient.ensureQueryData(loansQuery),
  errorComponent: LoanError,
  notFoundComponent: LoanNotFound,
  component: Loans,
});
function Loans() {
  const { data } = useSuspenseQuery(loansQuery);
  const { isAdmin } = useAuth();
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const rows = data.map((loan) => ({ loan, summary: loanSummary(loan) }));
  const active = rows.filter((r) => r.summary.unpaidCount > 0);
  const filtered = rows.filter(
    ({ loan, summary }) =>
      `${loan.borrowing_entity} ${loan.lending_bank} ${loan.code}`
        .toLowerCase()
        .includes(search.q.toLowerCase()) &&
      (search.bank === "all" || loan.lending_bank === search.bank) &&
      (search.status === "all" || summary.status === search.status),
  );
  const pages = Math.max(1, Math.ceil(filtered.length / 10));
  const page = Math.min(search.page, pages);
  const update = (key: "q" | "bank" | "status", value: string) =>
    navigate({ search: (prev) => ({ ...prev, [key]: value, page: 1 }), replace: true });
  const overdueCount = rows.reduce(
    (n, r) => n + r.summary.schedule.filter((s) => s.status === "Overdue").length,
    0,
  );
  return (
    <AppShell crumb="Loans">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-extrabold">Business loans</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Borrowing and monthly repayments across your entities.
          </p>
        </div>
        {isAdmin && (
          <Button asChild>
            <Link to="/loans/new">
              <Plus className="h-4 w-4" />
              Register loan
            </Link>
          </Button>
        )}
      </div>
      <div className="my-7 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <LoanStat
          label="Active loans"
          value={String(active.length)}
          note={`Across ${new Set(active.map((r) => r.loan.borrowing_entity)).size} borrowing entities`}
        />
        <LoanStat
          label="Original borrowing"
          value={fmtMoney(
            data.reduce((n, l) => n + Number(l.amount), 0),
            true,
          )}
          note="Total amount originally borrowed"
        />
        <LoanStat
          label="Monthly payments"
          value={fmtMoney(
            active.reduce((n, r) => n + Number(r.loan.monthly_instalment), 0),
            true,
          )}
          note="Combined active monthly instalments"
        />
        <LoanStat
          label="Overdue amount"
          value={fmtMoney(
            rows.reduce((n, r) => n + r.summary.overdue, 0),
            true,
          )}
          note={`${overdueCount} instalments awaiting payment`}
          danger
        />
      </div>
      <section className="min-w-0 border-y bg-card">
        <div className="flex flex-wrap gap-3 p-4">
          <div className="relative min-w-0 flex-1 basis-64">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input
              aria-label="Search loans"
              className="pl-9"
              placeholder="Search entity, bank or loan ID"
              value={search.q}
              onChange={(e) => update("q", e.target.value)}
            />
          </div>
          <div className="w-40">
            <Select value={search.bank} onValueChange={(v) => update("bank", v)}>
              <SelectTrigger aria-label="Filter by bank">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All banks</SelectItem>
                {Array.from(new Set(data.map((l) => l.lending_bank)))
                  .sort()
                  .map((b) => (
                    <SelectItem key={b} value={b}>
                      {b}
                    </SelectItem>
                  ))}
              </SelectContent>
            </Select>
          </div>
          <div className="w-40">
            <Select value={search.status} onValueChange={(v) => update("status", v)}>
              <SelectTrigger aria-label="Filter by status">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {["all", "Overdue", "Due today", "Upcoming", "Completed"].map((s) => (
                  <SelectItem key={s} value={s}>
                    {s === "all" ? "All statuses" : s}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[900px] text-left text-sm">
            <thead className="bg-muted text-xs text-muted-foreground">
              <tr>
                {[
                  "Borrowing entity",
                  "Lending bank",
                  "Borrowed (SGD)",
                  "Monthly (SGD)",
                  "Next unpaid",
                  "Instalments",
                  "Actions",
                ].map((h) => (
                  <th key={h} className="px-4 py-3 font-semibold">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {filtered.slice((page - 1) * 10, page * 10).map(({ loan: l, summary: s }) => (
                <tr key={l.id} className="border-t">
                  <td className="px-4 py-5">
                    <p className="font-bold">{l.borrowing_entity}</p>
                    <p className="mt-1 text-xs text-muted-foreground">{l.code}</p>
                  </td>
                  <td className="px-4 py-5">{l.lending_bank}</td>
                  <td className="px-4 py-5 font-semibold">{fmtMoney(Number(l.amount))}</td>
                  <td className="px-4 py-5 font-semibold">
                    {fmtMoney(Number(l.monthly_instalment))}
                  </td>
                  <td className="px-4 py-5">
                    <p className="mb-2">{fmtDate(s.next?.due)}</p>
                    <LoanStatus status={s.status} />
                  </td>
                  <td className="px-4 py-5">
                    <p className="mb-2 text-xs font-bold">
                      {s.paidCount} / {l.tenure_months} paid
                    </p>
                    <Progress
                      className="h-1.5 w-24"
                      value={(s.paidCount / l.tenure_months) * 100}
                    />
                  </td>
                  <td className="px-4 py-5">
                    <div className="flex items-center gap-1">
                      <Button variant="ghost" size="sm" asChild>
                        <Link to="/loans/$id" params={{ id: l.id }}>
                          View
                        </Link>
                      </Button>
                      {isAdmin && (
                        <>
                          <Button variant="ghost" size="sm" asChild>
                            <Link to="/loans/$id/edit" params={{ id: l.id }}>
                              Edit
                            </Link>
                          </Button>
                          <DeleteLoan loan={l} iconOnly />
                        </>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {!filtered.length && (
          <div className="py-16 text-center text-sm text-muted-foreground">
            {data.length ? "No loans match your filters." : "No business loans registered yet."}
          </div>
        )}
        <footer className="flex items-center justify-between gap-3 border-t px-4 py-3 text-xs text-muted-foreground">
          <span>{filtered.length} loans</span>
          <div className="flex items-center gap-2">
            <Button
              variant="ghost"
              size="icon"
              aria-label="Previous page"
              disabled={page <= 1}
              onClick={() => navigate({ search: (prev) => ({ ...prev, page: page - 1 }) })}
            >
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <span>
              Page {page} of {pages}
            </span>
            <Button
              variant="ghost"
              size="icon"
              aria-label="Next page"
              disabled={page >= pages}
              onClick={() => navigate({ search: (prev) => ({ ...prev, page: page + 1 }) })}
            >
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        </footer>
      </section>
    </AppShell>
  );
}
