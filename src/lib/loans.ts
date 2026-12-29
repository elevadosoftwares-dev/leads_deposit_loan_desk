import { queryOptions } from "@tanstack/react-query";
import { notFound } from "@tanstack/react-router";
import { getLoan, listLoans } from "@/lib/loans.functions";

export type LoanPayment = {
  id: string;
  loan_id: string;
  instalment_no: number;
  due_date: string;
  scheduled_amount: number;
  amount: number;
  paid_on: string;
  created_by: string | null;
  created_at: string;
};
export type Loan = {
  id: string;
  code: string;
  borrowing_entity: string;
  lending_bank: string;
  bank_contact_name: string | null;
  bank_contact_details: string | null;
  amount: number;
  currency: string;
  issue_date: string;
  tenure_months: number;
  monthly_instalment: number;
  first_due: string;
  repayment_method: "automatic" | "transfer";
  repayment_account: string;
  notes: string | null;
  has_letter_from_bank: boolean;
  has_payment_plan: boolean;
  created_by: string | null;
  created_at: string;
  payments: LoanPayment[];
};
export type Instalment = {
  no: number;
  due: string;
  amount: number;
  paid: number;
  remaining: number;
  paidOn: string | null;
  status: "Paid" | "Overdue" | "Due today" | "Upcoming";
};

export function singaporeToday(date = new Date()) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Singapore",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

export function monthlyDue(first: string, offset: number) {
  const [year = 1970, month = 1, day = 1] = first.split("-").map(Number);
  const end = new Date(Date.UTC(year, month + offset, 0));
  const due = new Date(Date.UTC(year, month - 1 + offset, Math.min(day, end.getUTCDate())));
  return due.toISOString().slice(0, 10);
}

export function loanSchedule(loan: Loan, today = singaporeToday()): Instalment[] {
  return Array.from({ length: loan.tenure_months }, (_, i) => {
    const payments = loan.payments
      .filter((p) => p.instalment_no === i + 1)
      .sort((a, b) => a.created_at.localeCompare(b.created_at));
    const due = payments[0]?.due_date ?? monthlyDue(loan.first_due, i);
    const amount = Number(payments[0]?.scheduled_amount ?? loan.monthly_instalment);
    const paid = Math.round(payments.reduce((sum, p) => sum + Number(p.amount), 0) * 100) / 100;
    const remaining = Math.max(0, Math.round((amount - paid) * 100) / 100);
    return {
      no: i + 1,
      due,
      amount,
      paid,
      remaining,
      paidOn: payments.length
        ? (payments
            .map((p) => p.paid_on)
            .sort()
            .at(-1) ?? null)
        : null,
      status:
        remaining === 0
          ? "Paid"
          : due < today
            ? "Overdue"
            : due === today
              ? "Due today"
              : "Upcoming",
    };
  });
}

export function loanSummary(loan: Loan, today = singaporeToday()) {
  const schedule = loanSchedule(loan, today);
  const paidCount = schedule.filter((s) => s.status === "Paid").length;
  const next = schedule.find((s) => s.remaining > 0);
  return {
    schedule,
    paidCount,
    unpaidCount: schedule.length - paidCount,
    next,
    remaining: schedule.reduce((sum, s) => sum + s.remaining, 0),
    overdue: schedule
      .filter((s) => s.status === "Overdue")
      .reduce((sum, s) => sum + s.remaining, 0),
    scheduledTotal: loan.tenure_months * Number(loan.monthly_instalment),
    status: next ? next.status : "Completed",
  };
}

export const loansQuery = queryOptions({ queryKey: ["loans"], queryFn: () => listLoans() });
export const loanQuery = (id: string) =>
  queryOptions({
    queryKey: ["loans", id],
    queryFn: async (): Promise<Loan> => {
      const loan = await getLoan({ data: { id } });
      if (!loan) throw notFound();
      return loan;
    },
  });
export function loanHead(title: string, description: string) {
  return {
    meta: [
      { title: `${title} — DepositDesk` },
      { name: "description", content: description },
      { property: "og:title", content: `${title} — DepositDesk` },
      { property: "og:description", content: description },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  };
}
