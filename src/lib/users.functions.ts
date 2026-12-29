import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { accessLevel, type AccessLevel, type AppRole } from "@/lib/access";
import { requireAdmin } from "@/lib/auth-middleware";
import { passwordField } from "@/lib/auth.functions";
import { validate } from "@/lib/validation";

export interface UserAccount {
  id: string;
  full_name: string;
  email: string;
  created_at: string;
  level: AccessLevel;
}

export const listUsers = createServerFn({ method: "GET" })
  .middleware([requireAdmin])
  .handler(async (): Promise<UserAccount[]> => {
    const { request } = await import("@/server/db.server");
    const req = await request();
    const { recordset } = await req.query<{
      id: string;
      full_name: string;
      email: string;
      role: AppRole | null;
      created_at: Date;
    }>(`SELECT id, full_name, email, role, created_at FROM dbo.users ORDER BY created_at`);
    return recordset.map(({ role, ...u }) => ({
      ...u,
      id: u.id.toLowerCase(),
      created_at: u.created_at.toISOString(),
      level: accessLevel(role),
    }));
  });

const userId = z.string().uuid("User not found.");

export const setUserAccess = createServerFn({ method: "POST" })
  .middleware([requireAdmin])
  .validator(validate(z.object({ userId, level: z.enum(["admin", "viewer", "pending"]) })))
  .handler(async ({ data, context }) => {
    if (data.userId.toLowerCase() === context.user.userId)
      throw new Error("You cannot change your own access.");
    const { request, sql } = await import("@/server/db.server");
    const req = await request();
    // Refused when it would leave no admin; the lock hints make the count and update atomic.
    const { rowsAffected } = await req
      .input("id", sql.UniqueIdentifier, data.userId)
      .input(
        "role",
        sql.NVarChar(10),
        { admin: "admin", viewer: "user", pending: null }[data.level],
      )
      .query(
        `UPDATE dbo.users SET role = @role
          WHERE id = @id
            AND (@role = N'admin' OR role IS NULL OR role <> N'admin'
                 OR (SELECT COUNT(*) FROM dbo.users WITH (UPDLOCK, HOLDLOCK) WHERE role = N'admin') > 1)`,
      );
    if (!rowsAffected[0]) throw new Error("There must be at least one admin.");
    return { ok: true };
  });

/** Sets a new password and signs the user out everywhere. */
export const resetUserPassword = createServerFn({ method: "POST" })
  .middleware([requireAdmin])
  .validator(validate(z.object({ userId, password: passwordField })))
  .handler(async ({ data, context }) => {
    const { request, sql } = await import("@/server/db.server");
    const { hashPassword } = await import("@/server/crypto.server");
    const passwordHash = await hashPassword(data.password);
    const req = await request();
    const { rowsAffected } = await req
      .input("id", sql.UniqueIdentifier, data.userId)
      .input("password_hash", sql.NVarChar(256), passwordHash)
      .query(
        `UPDATE dbo.users SET password_hash = @password_hash WHERE id = @id;
         DELETE FROM dbo.sessions WHERE user_id = @id;`,
      );
    if (!rowsAffected[0]) throw new Error("User not found.");
    if (data.userId.toLowerCase() === context.user.userId) {
      // Keep the admin who changed their own password signed in here.
      const { createSession } = await import("@/server/auth.server");
      await createSession(context.user.userId);
    }
    return { ok: true };
  });
