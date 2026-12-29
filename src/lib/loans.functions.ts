import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireAdmin, requireApproved } from "@/lib/auth-middleware";
import { validateLoanDocument, type LoanDocumentKind } from "@/lib/loan-documents";
import { singaporeToday, type Loan } from "@/lib/loans";
import { idSchema, isoDate, money, optionalText, requiredText, validate } from "@/lib/validation";

export const listLoans = createServerFn({ method: "GET" })
  .middleware([requireApproved])
  .handler(async (): Promise<Loan[]> => {
    const { fetchLoans } = await import("@/server/loans.server");
    return fetchLoans({});
  });

export const getLoan = createServerFn({ method: "GET" })
  .middleware([requireApproved])
  .validator(validate(idSchema))
  .handler(async ({ data }): Promise<Loan | null> => {
    const { fetchLoans } = await import("@/server/loans.server");
    return (await fetchLoans({ id: data.id }))[0] ?? null;
  });

const loanSchema = z
  .object({
    /** Null registers a new loan. */
    id: z.string().uuid().nullable(),
    borrowing_entity: requiredText("Borrowing entity", 300),
    lending_bank: requiredText("Lending bank", 200),
    bank_contact_name: optionalText("Bank contact name", 200),
    bank_contact_details: optionalText("Bank contact details", 320),
    amount: money("Loan amount"),
    issue_date: isoDate("Issue date"),
    tenure_months: z
      .number()
      .int("Tenure must be a whole number of months.")
      .min(1, "Tenure must be at least 1 month.")
      .max(600, "Tenure must be 600 months or fewer."),
    monthly_instalment: money("Monthly instalment"),
    first_due: isoDate("First instalment date"),
    repayment_method: z.enum(["automatic", "transfer"]),
    repayment_account: requiredText("Repayment account", 400),
    notes: optionalText("Notes", 10_000),
    /** Attached documents to delete. */
    remove_documents: z.array(z.enum(["letter-from-bank", "payment-plan"])),
  })
  .refine((v) => v.first_due >= v.issue_date, "First instalment cannot be before the issue date.");

export type LoanInput = z.input<typeof loanSchema>;

async function readDocument(form: FormData, kind: LoanDocumentKind): Promise<Buffer | null> {
  const file = form.get(kind);
  if (!(file instanceof File)) return null;
  const problem = validateLoanDocument(file);
  if (problem) throw new Error(problem);
  return Buffer.from(await file.arrayBuffer());
}

/**
 * Creates or updates a loan. Takes FormData so the PDFs are saved in the same transaction:
 * `loan` is LoanInput as JSON, plus an optional file per LoanDocumentKind.
 */
export const saveLoan = createServerFn({ method: "POST" })
  .middleware([requireAdmin])
  .validator((input: unknown) => {
    if (!(input instanceof FormData)) throw new Error("Expected form data.");
    return input;
  })
  .handler(async ({ data: form, context }): Promise<{ id: string }> => {
    const loan = validate(loanSchema)(JSON.parse(String(form.get("loan"))));
    const letter = await readDocument(form, "letter-from-bank");
    const plan = await readDocument(form, "payment-plan");
    const { request, sql, fromIsoDate } = await import("@/server/db.server");

    const req = await request();
    const { recordset } = await req
      .input("id", sql.UniqueIdentifier, loan.id)
      .input("borrowing_entity", sql.NVarChar(300), loan.borrowing_entity)
      .input("lending_bank", sql.NVarChar(200), loan.lending_bank)
      .input("bank_contact_name", sql.NVarChar(200), loan.bank_contact_name)
      .input("bank_contact_details", sql.NVarChar(320), loan.bank_contact_details)
      .input("amount", sql.Decimal(16, 2), loan.amount)
      .input("issue_date", sql.Date, fromIsoDate(loan.issue_date))
      .input("tenure_months", sql.Int, loan.tenure_months)
      .input("monthly_instalment", sql.Decimal(16, 2), loan.monthly_instalment)
      .input("first_due", sql.Date, fromIsoDate(loan.first_due))
      .input("repayment_method", sql.NVarChar(10), loan.repayment_method)
      .input("repayment_account", sql.NVarChar(400), loan.repayment_account)
      .input("notes", sql.NVarChar(sql.MAX), loan.notes)
      .input("created_by", sql.UniqueIdentifier, context.user.userId)
      .input("letter", sql.VarBinary(sql.MAX), letter)
      .input("plan", sql.VarBinary(sql.MAX), plan)
      .input("drop_letter", sql.Bit, !!letter || loan.remove_documents.includes("letter-from-bank"))
      .input("drop_plan", sql.Bit, !!plan || loan.remove_documents.includes("payment-plan"))
      .query<{ id: string }>(
        `SET XACT_ABORT ON;
         BEGIN TRANSACTION;
           DECLARE @loan_id UNIQUEIDENTIFIER = COALESCE(@id, NEWID());
           IF @id IS NULL
             INSERT INTO dbo.loans
               (id, borrowing_entity, lending_bank, bank_contact_name, bank_contact_details, amount,
                issue_date, tenure_months, monthly_instalment, first_due, repayment_method,
                repayment_account, notes, created_by)
             VALUES
               (@loan_id, @borrowing_entity, @lending_bank, @bank_contact_name, @bank_contact_details,
                @amount, @issue_date, @tenure_months, @monthly_instalment, @first_due,
                @repayment_method, @repayment_account, @notes, @created_by);
           ELSE
           BEGIN
             -- Updating first locks the loan row, so no payment can slip in before the checks.
             UPDATE dbo.loans SET
               borrowing_entity = @borrowing_entity, lending_bank = @lending_bank,
               bank_contact_name = @bank_contact_name, bank_contact_details = @bank_contact_details,
               amount = @amount, issue_date = @issue_date, tenure_months = @tenure_months,
               monthly_instalment = @monthly_instalment, first_due = @first_due,
               repayment_method = @repayment_method, repayment_account = @repayment_account,
               notes = @notes
             WHERE id = @loan_id;
             IF @@ROWCOUNT = 0 THROW 50001, 'This loan no longer exists.', 1;
             IF EXISTS (SELECT 1 FROM dbo.loan_payments
                         WHERE loan_id = @loan_id AND instalment_no > @tenure_months)
               THROW 50002, 'Tenure cannot remove recorded instalments.', 1;
             IF EXISTS (SELECT 1 FROM dbo.loan_payments
                         WHERE loan_id = @loan_id AND paid_on < @issue_date)
               THROW 50003, 'Issue date cannot be after recorded payments.', 1;
           END;
           DELETE FROM dbo.loan_documents
            WHERE loan_id = @loan_id
              AND ((kind = N'letter-from-bank' AND @drop_letter = 1)
                OR (kind = N'payment-plan' AND @drop_plan = 1));
           INSERT INTO dbo.loan_documents (loan_id, kind, data)
           SELECT @loan_id, v.kind, v.data
             FROM (VALUES (N'letter-from-bank', @letter), (N'payment-plan', @plan)) v(kind, data)
            WHERE v.data IS NOT NULL;
         COMMIT TRANSACTION;
         SELECT @loan_id AS id;`,
      );
    return { id: recordset[0]!.id.toLowerCase() };
  });

const paymentSchema = z.object({
  loan_id: z.string().uuid("Loan not found."),
  instalment_no: z.number().int().min(1),
  amount: money("Amount"),
  paid_on: isoDate("Payment date"),
});

export const recordPayment = createServerFn({ method: "POST" })
  .middleware([requireAdmin])
  .validator(validate(paymentSchema))
  .handler(async ({ data, context }) => {
    const { request, sql, fromIsoDate } = await import("@/server/db.server");
    const req = await request();
    // The due date and scheduled amount come from the instalment's first payment if there is
    // one, otherwise from the loan's current terms - never from the browser.
    await req
      .input("loan_id", sql.UniqueIdentifier, data.loan_id)
      .input("no", sql.Int, data.instalment_no)
      .input("amount", sql.Decimal(16, 2), data.amount)
      .input("paid_on", sql.Date, fromIsoDate(data.paid_on))
      .input("today", sql.Date, fromIsoDate(singaporeToday()))
      .input("created_by", sql.UniqueIdentifier, context.user.userId)
      .query(
        `SET XACT_ABORT ON;
         BEGIN TRANSACTION;
           DECLARE @tenure INT, @issued DATE, @due DATE, @scheduled DECIMAL(16, 2);
           SELECT @tenure = tenure_months, @issued = issue_date,
                  @due = DATEADD(MONTH, @no - 1, first_due), @scheduled = monthly_instalment
             FROM dbo.loans WITH (UPDLOCK) WHERE id = @loan_id;
           IF @tenure IS NULL THROW 50001, 'This loan no longer exists.', 1;
           IF @no > @tenure THROW 50002, 'Instalment is outside the loan tenure.', 1;
           IF @paid_on > @today OR @paid_on < @issued
             THROW 50003, 'Payment date must be between issue date and today.', 1;
           SELECT TOP (1) @due = due_date, @scheduled = scheduled_amount
             FROM dbo.loan_payments WHERE loan_id = @loan_id AND instalment_no = @no
            ORDER BY created_at;
           IF @amount + (SELECT COALESCE(SUM(amount), 0) FROM dbo.loan_payments
                          WHERE loan_id = @loan_id AND instalment_no = @no) > @scheduled
             THROW 50004, 'Payment exceeds the remaining instalment amount.', 1;
           INSERT INTO dbo.loan_payments
             (loan_id, instalment_no, due_date, scheduled_amount, amount, paid_on, created_by)
           VALUES (@loan_id, @no, @due, @scheduled, @amount, @paid_on, @created_by);
         COMMIT TRANSACTION;`,
      );
    return { ok: true };
  });

/** Payments and documents are deleted with the loan (ON DELETE CASCADE). */
export const deleteLoan = createServerFn({ method: "POST" })
  .middleware([requireAdmin])
  .validator(validate(idSchema))
  .handler(async ({ data }) => {
    const { request, sql } = await import("@/server/db.server");
    const req = await request();
    await req
      .input("id", sql.UniqueIdentifier, data.id)
      .query(`DELETE FROM dbo.loans WHERE id = @id`);
    return { ok: true };
  });
