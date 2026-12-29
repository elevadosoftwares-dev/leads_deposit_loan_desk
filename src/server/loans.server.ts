// Reads loans with their payments. Callers must check access first.
import type { Loan, LoanPayment } from "@/lib/loans";
import { groupBy, request, sql, toIsoDate } from "./db.server";

type RawLoan = Omit<Loan, "payments" | "issue_date" | "first_due" | "created_at"> & {
  issue_date: Date;
  first_due: Date;
  created_at: Date;
};
type RawPayment = Omit<LoanPayment, "due_date" | "paid_on" | "created_at"> & {
  due_date: Date;
  paid_on: Date;
  created_at: Date;
};

const lower = (id: string | null) => id?.toLowerCase() ?? null;
const hasDocument = (kind: string) =>
  `CAST(CASE WHEN EXISTS (SELECT 1 FROM dbo.loan_documents d WHERE d.loan_id = l.id AND d.kind = N'${kind}')
        THEN 1 ELSE 0 END AS BIT)`;

export async function fetchLoans({ id, limit }: { id?: string | undefined; limit?: number }) {
  const req = await request();
  const { recordsets } = await req
    .input("id", sql.UniqueIdentifier, id ?? null)
    .input("limit", sql.Int, limit ?? 2147483647)
    .query(
      `SELECT TOP (@limit) id, code, borrowing_entity, lending_bank, bank_contact_name,
              bank_contact_details, amount, currency, issue_date, tenure_months,
              monthly_instalment, first_due, repayment_method, repayment_account, notes,
              created_by, created_at,
              ${hasDocument("letter-from-bank")} AS has_letter_from_bank,
              ${hasDocument("payment-plan")} AS has_payment_plan
         FROM dbo.loans l WHERE @id IS NULL OR id = @id ORDER BY created_at DESC;
       SELECT id, loan_id, instalment_no, due_date, scheduled_amount, amount, paid_on,
              created_by, created_at
         FROM dbo.loan_payments WHERE @id IS NULL OR loan_id = @id ORDER BY created_at;`,
    );
  const [loans, payments] = recordsets as unknown as [RawLoan[], RawPayment[]];

  const byLoan = groupBy(
    payments.map((p): LoanPayment => ({
      ...p,
      id: p.id.toLowerCase(),
      loan_id: p.loan_id.toLowerCase(),
      created_by: lower(p.created_by),
      due_date: toIsoDate(p.due_date),
      paid_on: toIsoDate(p.paid_on),
      created_at: p.created_at.toISOString(),
    })),
    (p) => p.loan_id,
  );
  return loans.map((l): Loan => ({
    ...l,
    id: l.id.toLowerCase(),
    created_by: lower(l.created_by),
    issue_date: toIsoDate(l.issue_date),
    first_due: toIsoDate(l.first_due),
    created_at: l.created_at.toISOString(),
    payments: byLoan.get(l.id.toLowerCase()) ?? [],
  }));
}
