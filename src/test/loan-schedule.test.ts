import { describe, expect, it } from "vitest";
import { loanSchedule, loanSummary, monthlyDue, type Loan, type LoanPayment } from "@/lib/loans";
const loan: Loan = {
  id: "loan",
  code: "L-001",
  borrowing_entity: "Northstar Trading Pte. Ltd.",
  lending_bank: "DBS Bank",
  bank_contact_name: null,
  bank_contact_details: null,
  amount: 120000,
  currency: "SGD",
  issue_date: "2026-01-01",
  tenure_months: 24,
  monthly_instalment: 5250,
  first_due: "2026-02-01",
  repayment_method: "automatic",
  repayment_account: "DBS / Northstar / ****4821",
  has_letter_from_bank: false,
  has_payment_plan: false,
  notes: null,
  created_by: null,
  created_at: "2026-01-01",
  payments: [],
};
const payment = (no: number, amount = 5250): LoanPayment => ({
  id: `p${no}`,
  loan_id: "loan",
  instalment_no: no,
  amount,
  scheduled_amount: 5250,
  due_date: monthlyDue(loan.first_due, no - 1),
  paid_on: monthlyDue(loan.first_due, no - 1),
  created_by: null,
  created_at: monthlyDue(loan.first_due, no - 1),
});
const paidNine: Loan = { ...loan, payments: Array.from({ length: 9 }, (_, i) => payment(i + 1)) };
describe("business loan repayment rules", () => {
  it("uses bank instalments times months for scheduled total", () => {
    expect(loanSummary(loan, "2026-11-06").scheduledTotal).toBe(126000);
  });
  it("matches the PDF nine-paid remaining balance and next overdue instalment", () => {
    const s = loanSummary(paidNine, "2026-11-06");
    expect(s.paidCount).toBe(9);
    expect(s.unpaidCount).toBe(15);
    expect(s.remaining).toBe(78750);
    expect(s.overdue).toBe(5250);
    expect(s.next?.due).toBe("2026-11-01");
  });
  it("advances to December after the tenth payment", () => {
    const s = loanSummary(
      { ...paidNine, payments: [...paidNine.payments, payment(10)] },
      "2026-11-06",
    );
    expect(s.paidCount).toBe(10);
    expect(s.next?.due).toBe("2026-12-01");
    expect(s.overdue).toBe(0);
  });
  it("preserves recorded amounts and due dates when unpaid terms change", () => {
    const schedule = loanSchedule(
      { ...paidNine, monthly_instalment: 6000, first_due: "2026-03-15" },
      "2026-11-06",
    );
    expect(schedule[0]?.due).toBe("2026-02-01");
    expect(schedule[0]?.amount).toBe(5250);
    expect(schedule[9]?.due).toBe("2026-12-15");
    expect(schedule[9]?.amount).toBe(6000);
  });
  it("counts partial payment as unpaid with only the balance overdue", () => {
    const s = loanSummary(
      { ...paidNine, payments: [...paidNine.payments, payment(10, 2000)] },
      "2026-11-06",
    );
    expect(s.paidCount).toBe(9);
    expect(s.overdue).toBe(3250);
    expect(s.remaining).toBe(76750);
  });
  it("clamps month-end due dates without drifting the following month", () => {
    expect(monthlyDue("2026-01-31", 1)).toBe("2026-02-28");
    expect(monthlyDue("2026-01-31", 2)).toBe("2026-03-31");
  });
  it("does not label a due-today instalment overdue", () => {
    expect(loanSchedule(loan, "2026-02-01")[0]?.status).toBe("Due today");
  });
});
