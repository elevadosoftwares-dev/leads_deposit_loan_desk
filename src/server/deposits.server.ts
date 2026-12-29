// Reads deposits with their returns. Callers must check access first.
import type { DepositRow, ReturnRow } from "@/lib/deposits";
import { groupBy, request, sql, toIsoDate } from "./db.server";

type Raw<T, D extends keyof T> = Omit<T, D> & { [K in D]: null extends T[K] ? Date | null : Date };
type RawDeposit = Raw<Omit<DepositRow, "deposit_returns">, "return_by" | "paid_on" | "created_at">;
type RawReturn = Raw<ReturnRow, "returned_on" | "created_at">;

const lower = (id: string | null) => id?.toLowerCase() ?? null;

export async function fetchDeposits({ id, limit }: { id?: string | undefined; limit?: number }) {
  const req = await request();
  const { recordsets } = await req
    .input("id", sql.UniqueIdentifier, id ?? null)
    .input("limit", sql.Int, limit ?? 2147483647)
    .query(
      `SELECT TOP (@limit) id, code, recipient, amount, currency, return_by, purpose, requested_by,
              paid_on, reminder_enabled, reminder_email, reminder_cc, remind_before,
              remind_before_days, remind_on_due, remind_overdue, send_time, timezone,
              created_by, created_by_name, created_at
         FROM dbo.deposits WHERE @id IS NULL OR id = @id ORDER BY code DESC;
       SELECT id, deposit_id, amount, returned_on, notes, created_by, created_by_name, created_at
         FROM dbo.deposit_returns WHERE @id IS NULL OR deposit_id = @id ORDER BY created_at;`,
    );
  const [deposits, returns] = recordsets as unknown as [RawDeposit[], RawReturn[]];

  const byDeposit = groupBy(
    returns.map((r): ReturnRow => ({
      ...r,
      id: r.id.toLowerCase(),
      deposit_id: r.deposit_id.toLowerCase(),
      created_by: lower(r.created_by),
      returned_on: toIsoDate(r.returned_on),
      created_at: r.created_at.toISOString(),
    })),
    (r) => r.deposit_id,
  );
  return deposits.map((d): DepositRow => ({
    ...d,
    id: d.id.toLowerCase(),
    created_by: lower(d.created_by),
    return_by: toIsoDate(d.return_by),
    paid_on: d.paid_on && toIsoDate(d.paid_on),
    created_at: d.created_at.toISOString(),
    deposit_returns: byDeposit.get(d.id.toLowerCase()) ?? [],
  }));
}
