import { describe, test, expect } from "vitest";
import { updateMyProfile } from "../src/modules/auth/auth.service.js";

describe("auth.service - updateMyProfile", () => {
  const seedUsers = () => [
    {
      id: "u-guest-1",
      fullName: "Helen Berhanu",
      email: "new.guest@csec.astu.edu.et",
      universityId: "UGR/9012/16",
      department: "Computer Science",
      telegramUsername: null,
      passwordHash: "secret-hash",
      roleAssignments: [{ role: "GUEST", scopeType: "GLOBAL", scopeId: null }],
    },
    {
      id: "u-other",
      fullName: "Chaltu Desta",
      email: "applicant@csec.astu.edu.et",
      universityId: "UGR/5678/16",
      department: "ECE",
      telegramUsername: "chaltu",
      passwordHash: "secret-hash-2",
      roleAssignments: [{ role: "GUEST", scopeType: "GLOBAL", scopeId: null }],
    },
  ];

  test("updates individual profile fields and strips @ from telegramUsername", async () => {
    const db = seedUsers();
    const updated = await updateMyProfile(
      "u-guest-1",
      { fullName: "Helen B. Tadesse", telegramUsername: "@helen_dev" },
      { db }
    );

    expect(updated.fullName).toBe("Helen B. Tadesse");
    expect(updated.telegramUsername).toBe("helen_dev");
    expect(updated.roles).toEqual(["GUEST"]);
    expect(updated).not.toHaveProperty("passwordHash");
  });

  test("rejects duplicate email or invalid email format", async () => {
    const db = seedUsers();

    await expect(
      updateMyProfile("u-guest-1", { email: "applicant@csec.astu.edu.et" }, { db })
    ).rejects.toThrow("Email already exists");

    await expect(
      updateMyProfile("u-guest-1", { email: "not-an-email" }, { db })
    ).rejects.toThrow("Please provide a valid email address.");
  });

  test("rejects empty payload or empty fullName", async () => {
    const db = seedUsers();

    await expect(updateMyProfile("u-guest-1", {}, { db })).rejects.toThrow(
      "At least one profile field is required"
    );

    await expect(updateMyProfile("u-guest-1", { fullName: "   " }, { db })).rejects.toThrow(
      "Full name cannot be empty"
    );
  });
});
