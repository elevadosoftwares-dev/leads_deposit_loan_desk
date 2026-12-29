import { describe, expect, it } from "vitest";
import { accessLevel } from "@/lib/access";

describe("accessLevel", () => {
  it("keeps a new account pending until an admin approves it", () => {
    expect(accessLevel(null)).toBe("pending");
  });
  it("treats an approved account as a viewer", () => {
    expect(accessLevel("user")).toBe("viewer");
  });
  it("treats an account with the admin role as admin", () => {
    expect(accessLevel("admin")).toBe("admin");
  });
});
