export type AppRole = "admin" | "user";
export type AccessLevel = "admin" | "viewer" | "pending";

/** Admins manage everything, approved viewers can only look, everyone else waits for approval. */
export function accessLevel(role: AppRole | null): AccessLevel {
  if (role === "admin") return "admin";
  if (role === "user") return "viewer";
  return "pending";
}
