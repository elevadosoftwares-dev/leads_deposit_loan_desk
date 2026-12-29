import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireAdmin, requireApproved } from "@/lib/auth-middleware";
import type { DepositRow } from "@/lib/deposits";
import {
  idSchema,
  isoDate,
  money,
  optionalEmail,
  optionalText,
  requiredText,
  validate,
} from "@/lib/validation";

export const listDeposits = createServerFn({ method: "GET" })
  .middleware([requireApproved])
  .handler(async (): Promise<DepositRow[]> => {
    const { fetchDeposits } = await import("@/server/deposits.server");
    return fetchDeposits({});
  });

export const getDeposit = createServerFn({ method: "GET" })
  .middleware([requireApproved])
  .validator(validate(idSchema))
  .handler(async ({ data }): Promise<DepositRow | null> => {
    const { fetchDeposits } = await import("@/server/deposits.server");
    return (await fetchDeposits({ id: data.id }))[0] ?? null;
  });

const remindBeforeDays = z
  .number()
  .int()
  .min(0)
  .max(60, "Remind at most 60 days before the return date.");

const depositSchema = z.object({
  /** Null registers a new deposit. */
  id: z.string().uuid().nullable(),
  recipient: requiredText("Recipient", 300),
  amount: money("Amount"),
  return_by: isoDate("Return date"),
  purpose: requiredText("Purpose", 4000),
  requested_by: requiredText("Who requested", 200),
  paid_on: isoDate("Paid-on date").nullable(),
  reminder_email: optionalEmail("Reminder email"),
  remind_before_days: remindBeforeDays,
});

export const saveDeposit = createServerFn({ method: "POST" })
  .middleware([requireAdmin])
  .validator(validate(depositSchema))
  .handler(async ({ data, context }): Promise<{ id: string }> => {
    const { request, sql, fromIsoDate } = await import("@/server/db.server");
    const req = await request();
    req
      .input("recipient", sql.NVarChar(300), data.recipient)
      .input("amount", sql.Decimal(14, 2), data.amount)
      .input("return_by", sql.Date, fromIsoDate(data.return_by))
      .input("purpose", sql.NVarChar(sql.MAX), data.purpose)
      .input("requested_by", sql.NVarChar(200), data.requested_by)
      .input("paid_on", sql.Date, data.paid_on ? fromIsoDate(data.paid_on) : null)
      .input("reminder_email", sql.NVarChar(320), data.reminder_email)
      .input("remind_before_days", sql.Int, data.remind_before_days);

    if (data.id) {
      const { rowsAffected } = await req.input("id", sql.UniqueIdentifier, data.id).query(
        `UPDATE dbo.deposits SET
           recipient = @recipient, amount = @amount, return_by = @return_by, purpose = @purpose,
           requested_by = @requested_by, paid_on = @paid_on, reminder_email = @reminder_email,
           remind_before_days = @remind_before_days
         WHERE id = @id`,
      );
      if (!rowsAffected[0]) throw new Error("This deposit no longer exists.");
      return { id: data.id };
    }
    const { recordset } = await req
      .input("created_by", sql.UniqueIdentifier, context.user.userId)
      .input("created_by_name", sql.NVarChar(200), context.user.fullName)
      .query<{ id: string }>(
        `INSERT INTO dbo.deposits
           (recipient, amount, return_by, purpose, requested_by, paid_on, reminder_email,
            remind_before_days, created_by, created_by_name)
         OUTPUT inserted.id
         VALUES
           (@recipient, @amount, @return_by, @purpose, @requested_by, @paid_on, @reminder_email,
            @remind_before_days, @created_by, @created_by_name)`,
      );
    return { id: recordset[0]!.id.toLowerCase() };
  });

const reminderSchema = idSchema.extend({
  reminder_enabled: z.boolean(),
  reminder_email: optionalEmail("Reminder email"),
  reminder_cc: optionalEmail("Cc"),
  remind_before: z.boolean(),
  remind_before_days: remindBeforeDays,
  remind_on_due: z.boolean(),
  remind_overdue: z.boolean(),
  send_time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Enter a valid send time."),
});

export const saveReminder = createServerFn({ method: "POST" })
  .middleware([requireAdmin])
  .validator(validate(reminderSchema))
  .handler(async ({ data }) => {
    const { request, sql } = await import("@/server/db.server");
    const req = await request();
    const { rowsAffected } = await req
      .input("id", sql.UniqueIdentifier, data.id)
      .input("reminder_enabled", sql.Bit, data.reminder_enabled)
      .input("reminder_email", sql.NVarChar(320), data.reminder_email)
      .input("reminder_cc", sql.NVarChar(320), data.reminder_cc)
      .input("remind_before", sql.Bit, data.remind_before)
      .input("remind_before_days", sql.Int, data.remind_before_days)
      .input("remind_on_due", sql.Bit, data.remind_on_due)
      .input("remind_overdue", sql.Bit, data.remind_overdue)
      .input("send_time", sql.NVarChar(5), data.send_time)
      .query(
        `UPDATE dbo.deposits SET
           reminder_enabled = @reminder_enabled, reminder_email = @reminder_email,
           reminder_cc = @reminder_cc, remind_before = @remind_before,
           remind_before_days = @remind_before_days, remind_on_due = @remind_on_due,
           remind_overdue = @remind_overdue, send_time = @send_time
         WHERE id = @id`,
      );
    if (!rowsAffected[0]) throw new Error("This deposit no longer exists.");
    return { ok: true };
  });

const returnSchema = z.object({
  deposit_id: z.string().uuid("Deposit not found."),
  amount: money("Amount"),
  returned_on: isoDate("Return date"),
  notes: optionalText("Notes", 4000),
});

export const recordReturn = createServerFn({ method: "POST" })
  .middleware([requireAdmin])
  .validator(validate(returnSchema))
  .handler(async ({ data, context }) => {
    const { request, sql, fromIsoDate } = await import("@/server/db.server");
    const req = await request();
    // Locking the deposit row stops two returns at once from exceeding the outstanding amount.
    await req
      .input("deposit_id", sql.UniqueIdentifier, data.deposit_id)
      .input("amount", sql.Decimal(14, 2), data.amount)
      .input("returned_on", sql.Date, fromIsoDate(data.returned_on))
      .input("notes", sql.NVarChar(sql.MAX), data.notes)
      .input("created_by", sql.UniqueIdentifier, context.user.userId)
      .input("created_by_name", sql.NVarChar(200), context.user.fullName)
      .query(
        `SET XACT_ABORT ON;
         BEGIN TRANSACTION;
           DECLARE @total DECIMAL(14, 2);
           SELECT @total = amount FROM dbo.deposits WITH (UPDLOCK) WHERE id = @deposit_id;
           IF @total IS NULL THROW 50001, 'This deposit no longer exists.', 1;
           IF @amount + (SELECT COALESCE(SUM(amount), 0) FROM dbo.deposit_returns
                          WHERE deposit_id = @deposit_id) > @total
             THROW 50002, 'Return exceeds outstanding amount.', 1;
           INSERT INTO dbo.deposit_returns
             (deposit_id, amount, returned_on, notes, created_by, created_by_name)
           VALUES (@deposit_id, @amount, @returned_on, @notes, @created_by, @created_by_name);
         COMMIT TRANSACTION;`,
      );
    return { ok: true };
  });

export const deleteDeposit = createServerFn({ method: "POST" })
  .middleware([requireAdmin])
  .validator(validate(idSchema))
  .handler(async ({ data }) => {
    const { request, sql } = await import("@/server/db.server");
    const req = await request();
    await req
      .input("id", sql.UniqueIdentifier, data.id)
      .query(`DELETE FROM dbo.deposits WHERE id = @id`);
    return { ok: true };
  });
