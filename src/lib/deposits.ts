import { queryOptions } from "@tanstack/react-query";
import { notFound } from "@tanstack/react-router";
import { getDeposit, listDeposits } from "@/lib/deposits.functions";

export type ReturnRow = {
  id: string;
  deposit_id: string;
  amount: number;
  returned_on: string;
  notes: string | null;
  created_by: string | null;
  created_by_name: string | null;
  created_at: string;
};
export type DepositRow = {
  id: string;
  code: string;
  recipient: string;
  amount: number;
  currency: string;
  return_by: string;
  purpose: string;
  requested_by: string;
  paid_on: string | null;
  reminder_enabled: boolean;
  reminder_email: string | null;
  reminder_cc: string | null;
  remind_before: boolean;
  remind_before_days: number;
  remind_on_due: boolean;
  remind_overdue: boolean;
  send_time: string;
  timezone: string;
  created_by: string | null;
  created_by_name: string | null;
  created_at: string;
  deposit_returns: ReturnRow[];
};
export type DepositStatus = "Active" | "Due soon" | "Overdue" | "Returned";

export type Deposit = Omit<DepositRow, "deposit_returns"> & {
  returns: ReturnRow[];
  returned: number;
  outstanding: number;
  status: DepositStatus;
};

/** Parse a YYYY-MM-DD date as a local date (no timezone shift). */
export function parseDate(d: string): Date {
  const [y = 1970, m = 1, day = 1] = d.split("-").map(Number);
  return new Date(y, m - 1, day);
}

export function toISODate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function daysBetween(from: Date, to: Date): number {
  const a = new Date(from.getFullYear(), from.getMonth(), from.getDate()).getTime();
  const b = new Date(to.getFullYear(), to.getMonth(), to.getDate()).getTime();
  return Math.round((b - a) / 86400000);
}

/** Returned when nothing is outstanding; Overdue past return date; Due soon within 7 days; else Active. */
export function computeStatus(
  amount: number,
  returned: number,
  returnBy: string,
  today: Date = new Date(),
): DepositStatus {
  if (amount - returned <= 0) return "Returned";
  const diff = daysBetween(today, parseDate(returnBy));
  if (diff < 0) return "Overdue";
  if (diff <= 7) return "Due soon";
  return "Active";
}

export function enrich({ deposit_returns: returns, ...row }: DepositRow): Deposit {
  const returned = returns.reduce((s, r) => s + r.amount, 0);
  const amount = row.amount;
  return {
    ...row,
    returns,
    returned,
    outstanding: Math.max(0, amount - returned),
    status: computeStatus(amount, returned, row.return_by),
  };
}

export const depositsQuery = queryOptions({
  queryKey: ["deposits"],
  queryFn: async (): Promise<Deposit[]> => (await listDeposits()).map(enrich),
});

export const depositQuery = (id: string) =>
  queryOptions({
    queryKey: ["deposits", id],
    queryFn: async (): Promise<Deposit> => {
      const row = await getDeposit({ data: { id } });
      if (!row) throw notFound();
      return enrich(row);
    },
  });

export function fmtMoney(n: number, withCurrency = false, currency = "SGD") {
  const s = n.toLocaleString("en-SG", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return withCurrency ? `${currency} ${s}` : s;
}

export function fmtDate(d: string | Date | null | undefined) {
  if (!d) return "—";
  const date = typeof d === "string" ? (d.length === 10 ? parseDate(d) : new Date(d)) : d;
  return date.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
}

/** Next reminder datetime based on settings, or null. */
export function nextReminder(dep: Deposit, today: Date = new Date()): Date | null {
  if (!dep.reminder_enabled || !dep.reminder_email || dep.status === "Returned") return null;
  const due = parseDate(dep.return_by);
  const [h = 9, m = 0] = dep.send_time.split(":").map(Number);
  const at = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate(), h, m);
  const candidates: Date[] = [];
  if (dep.remind_before) {
    const b = new Date(due);
    b.setDate(b.getDate() - dep.remind_before_days);
    candidates.push(at(b));
  }
  if (dep.remind_on_due) candidates.push(at(due));
  if (dep.remind_overdue) {
    const o = new Date(due);
    o.setDate(o.getDate() + 7);
    while (o < today) o.setDate(o.getDate() + 7);
    candidates.push(at(o));
  }
  const now = today.getTime();
  const future = candidates
    .filter((c) => c.getTime() >= now)
    .sort((a, b) => a.getTime() - b.getTime());
  return future[0] ?? null;
}

export function fmtDateTime(d: Date) {
  return `${fmtDate(d)}, ${d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })}`;
}
