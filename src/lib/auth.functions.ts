import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { accessLevel } from "@/lib/access";
import { requiredText, validate } from "@/lib/validation";

export interface Me {
  id: string;
  email: string;
  name: string;
  isAdmin: boolean;
  /** False while the account waits for an admin's approval. */
  hasAccess: boolean;
  /** Whether the server has an AI provider key, i.e. AI assist can be offered. */
  aiEnabled: boolean;
}

/** The signed-in user, or null when nobody is signed in. */
export const getMe = createServerFn({ method: "GET" }).handler(async (): Promise<Me | null> => {
  const { getSessionUser } = await import("@/server/auth.server");
  const user = await getSessionUser();
  if (!user) return null;
  const level = accessLevel(user.role);
  return {
    id: user.userId,
    email: user.email,
    name: user.fullName,
    isAdmin: level === "admin",
    hasAccess: level !== "pending",
    aiEnabled: Boolean(process.env["OPENAI_API_KEY"]),
  };
});

const emailField = z.string().trim().toLowerCase().email("Enter a valid email address.").max(320);
export const passwordField = z
  .string()
  .min(8, "Password must be at least 8 characters.")
  .max(200, "Password must be 200 characters or fewer.");

export const signIn = createServerFn({ method: "POST" })
  .validator(validate(z.object({ email: emailField, password: z.string().min(1).max(200) })))
  .handler(async ({ data }) => {
    const { request, sql } = await import("@/server/db.server");
    const { verifyPassword, getDummyHash } = await import("@/server/crypto.server");
    const { createSession } = await import("@/server/auth.server");

    const req = await request();
    const { recordset } = await req.input("email", sql.NVarChar(320), data.email).query<{
      id: string;
      password_hash: string;
    }>(`SELECT id, password_hash FROM dbo.users WHERE email = @email`);
    const user = recordset[0];
    const ok = await verifyPassword(data.password, user?.password_hash ?? (await getDummyHash()));
    if (!user || !ok) throw new Error("Wrong email or password.");

    await createSession(user.id);
    return { ok: true };
  });

/**
 * Creates an account and signs it in. While no admin exists the new account becomes admin;
 * every later account has no role and can read nothing until an admin approves it.
 */
export const signUp = createServerFn({ method: "POST" })
  .validator(
    validate(
      z.object({
        email: emailField,
        password: passwordField,
        fullName: requiredText("Full name", 200),
      }),
    ),
  )
  .handler(async ({ data }) => {
    const { request, sql, isDuplicateKeyError } = await import("@/server/db.server");
    const { hashPassword } = await import("@/server/crypto.server");
    const { createSession } = await import("@/server/auth.server");

    const passwordHash = await hashPassword(data.password);
    const req = await request();
    try {
      // The lock hints make the "no admin yet" check and the insert atomic.
      const { recordset } = await req
        .input("email", sql.NVarChar(320), data.email)
        .input("full_name", sql.NVarChar(200), data.fullName)
        .input("password_hash", sql.NVarChar(256), passwordHash)
        .query<{ id: string }>(
          `INSERT INTO dbo.users (email, full_name, password_hash, role)
           OUTPUT inserted.id
           SELECT @email, @full_name, @password_hash,
                  CASE WHEN EXISTS (SELECT 1 FROM dbo.users WITH (TABLOCKX, HOLDLOCK) WHERE role = N'admin')
                       THEN NULL ELSE N'admin' END`,
        );
      await createSession(recordset[0]!.id);
    } catch (error) {
      if (isDuplicateKeyError(error))
        throw new Error("An account with this email already exists. Sign in instead.");
      throw error;
    }
    return { ok: true };
  });

export const signOut = createServerFn({ method: "POST" }).handler(async () => {
  const { destroySession } = await import("@/server/auth.server");
  await destroySession();
  return { ok: true };
});
