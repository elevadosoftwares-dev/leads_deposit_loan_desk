import { createMiddleware } from "@tanstack/react-start";

// These guards are the app's access control: every server function that touches records must
// use one of them. Hiding buttons in the UI is cosmetic only.

/** Approved viewers and administrators. Receives the user as `context.user`. */
export const requireApproved = createMiddleware({ type: "function" }).server(async ({ next }) => {
  const { getSessionUser } = await import("@/server/auth.server");
  const user = await getSessionUser();
  if (!user) throw new Error("Unauthorized: please sign in again.");
  if (!user.role) throw new Error("Your account is waiting for an admin's approval.");
  return next({ context: { user } });
});

/** Like requireApproved, but only administrators get through. */
export const requireAdmin = createMiddleware({ type: "function" })
  .middleware([requireApproved])
  .server(async ({ next, context }) => {
    if (context.user.role !== "admin") throw new Error("Only admins can perform this action.");
    return next();
  });
