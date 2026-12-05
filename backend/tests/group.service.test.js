import { describe, test, expect, vi, beforeEach } from "vitest";
import jwt from "jsonwebtoken";
import prisma from "../src/config/prisma.js";
import {
  formGroup,
  addMemberToGroup,
  reassignGroupLeader,
  getGroupsByBootcamp,
} from "../src/modules/groups/group.service.js";
import groupRouter from "../src/modules/groups/group.routes.js";

vi.mock("../src/config/prisma.js", () => ({
  default: {
    group: { findMany: vi.fn().mockResolvedValue([]) },
    enrollment: { findMany: vi.fn().mockResolvedValue([]) },
    bootcamp: { findMany: vi.fn().mockResolvedValue([]) },
    userRoleAssignment: { findMany: vi.fn().mockResolvedValue([]) },
  },
}));

process.env.JWT_SECRET = process.env.JWT_SECRET || "test-secret-group-routes";

describe("group.service - formGroup", () => {
  test("creates a group and assigns the creator as Group Leader", () => {
    const bootcampId = "bc-dev-2026";
    const creatorId = "u-alice";
    const name = "CyberTitans";

    const result = formGroup({
      bootcampId,
      name,
      creatorId,
      existingGroupMemberships: []
    });

    expect(result.group).toBeDefined();
    expect(result.group.name).toBe("CyberTitans");
    expect(result.group.bootcampId).toBe("bc-dev-2026");

    expect(result.members).toHaveLength(1);
    expect(result.members[0].userId).toBe("u-alice");
    expect(result.members[0].isLeader).toBe(true);
  });

  test("rejects group formation if creator is already in a group in this bootcamp (409)", () => {
    const existingMemberships = [
      { userId: "u-bob", bootcampId: "bc-dev-2026", groupId: "grp-existing-1" }
    ];

    expect(() =>
      formGroup({
        bootcampId: "bc-dev-2026",
        name: "SecondGroup",
        creatorId: "u-bob",
        existingGroupMemberships: existingMemberships
      })
    ).toThrow("User is already a member of a group in this bootcamp");
  });
});

describe("group.service - addMemberToGroup", () => {
  const mockGroup = {
    id: "grp-alpha",
    bootcampId: "bc-dev-2026",
    name: "AlphaTeam"
  };

  test("adds a new member to the group with isLeader false", () => {
    const currentMembers = [
      { id: "m-1", groupId: "grp-alpha", userId: "u-leader", isLeader: true }
    ];

    const newMember = addMemberToGroup({
      group: mockGroup,
      currentMembers,
      userId: "u-recruit-2"
    });

    expect(newMember.userId).toBe("u-recruit-2");
    expect(newMember.isLeader).toBe(false);
    expect(newMember.groupId).toBe("grp-alpha");
  });

  test("rejects adding a member if group has reached max capacity of 8 (400)", () => {
    // Group already has 8 members
    const currentMembers = Array.from({ length: 8 }, (_, i) => ({
      id: `m-${i}`,
      groupId: "grp-alpha",
      userId: `u-user-${i}`,
      isLeader: i === 0
    }));

    expect(() =>
      addMemberToGroup({
        group: mockGroup,
        currentMembers,
        userId: "u-ninth-user"
      })
    ).toThrow("Group capacity cannot exceed 8 members");
  });

  test("rejects adding a student who is already in another group in this bootcamp (409)", () => {
    const currentMembers = [
      { id: "m-1", groupId: "grp-alpha", userId: "u-leader", isLeader: true }
    ];

    const existingMemberships = [
      { userId: "u-taken", bootcampId: "bc-dev-2026", groupId: "grp-other" }
    ];

    expect(() =>
      addMemberToGroup({
        group: mockGroup,
        currentMembers,
        userId: "u-taken",
        existingGroupMemberships: existingMemberships
      })
    ).toThrow("User is already a member of a group in this bootcamp");
  });
});

describe("group.service - reassignGroupLeader", () => {
  const currentMembers = [
    { id: "m-1", groupId: "grp-alpha", userId: "u-alice", isLeader: true },
    { id: "m-2", groupId: "grp-alpha", userId: "u-bob", isLeader: false }
  ];

  test("successfully swaps group leadership to another active member", () => {
    const updatedMembers = reassignGroupLeader({
      currentMembers,
      newLeaderUserId: "u-bob"
    });

    const alice = updatedMembers.find((m) => m.userId === "u-alice");
    const bob = updatedMembers.find((m) => m.userId === "u-bob");

    expect(alice.isLeader).toBe(false);
    expect(bob.isLeader).toBe(true);
  });

  test("rejects leadership reassignment to a non-member (404)", () => {
    expect(() =>
      reassignGroupLeader({
        currentMembers,
        newLeaderUserId: "u-outsider"
      })
    ).toThrow("User is not a member of this group");
  });
});

describe("group.service - getGroupsByBootcamp (Issue 4.3)", () => {
  test("projects telegramUsername, email, and department while excluding sensitive auth/chat fields", async () => {
    const mockGroups = [
      {
        id: "grp-1",
        bootcampId: "bc-dev-2026",
        name: "CyberTitans",
        members: [
          {
            id: "gm-1",
            userId: "u-alice",
            isLeader: true,
            user: {
              id: "u-alice",
              fullName: "Alice Tesfaye",
              email: "alice@csec.astu.edu.et",
              universityId: "UGR/1001/15",
              department: "div-dev",
              telegramUsername: "alice_dev",
            },
          },
        ],
      },
    ];
    const mockDb = {
      group: {
        findMany: vi.fn().mockResolvedValue(mockGroups),
      },
    };

    const result = await getGroupsByBootcamp("bc-dev-2026", { db: mockDb });

    expect(result).toEqual(mockGroups);
    expect(mockDb.group.findMany).toHaveBeenCalledTimes(1);
    const queryArg = mockDb.group.findMany.mock.calls[0][0];
    const userSelect = queryArg.include.members.include.user.select;

    expect(userSelect).toMatchObject({
      id: true,
      fullName: true,
      email: true,
      universityId: true,
      department: true,
      telegramUsername: true,
    });
    expect(userSelect.passwordHash).toBeUndefined();
    expect(userSelect.refreshTokenHash).toBeUndefined();
    expect(userSelect.telegramChatId).toBeUndefined();
    expect(userSelect.passwordResetToken).toBeUndefined();
  });
});

describe("group.routes - GET /bootcamp/:bootcampId scope visibility (Issue 4.3)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    prisma.group.findMany.mockResolvedValue([]);
    prisma.enrollment.findMany.mockResolvedValue([]);
    prisma.bootcamp.findMany.mockResolvedValue([]);
    prisma.userRoleAssignment.findMany.mockResolvedValue([]);
  });

  const runGroupRoute = (bootcampId, tokenPayload, activeRole = null) =>
    new Promise((resolve) => {
      const token = jwt.sign(tokenPayload, process.env.JWT_SECRET);
      const req = {
        method: "GET",
        url: `/bootcamp/${bootcampId}`,
        headers: {
          authorization: `Bearer ${token}`,
          ...(activeRole ? { "x-active-role": activeRole } : {}),
        },
        query: {},
        params: { bootcampId },
        body: {},
      };
      const res = {
        status: vi.fn().mockReturnThis(),
        json: vi.fn((body) => resolve({ status: res.status.mock.calls[0]?.[0], body, err: undefined })),
      };
      groupRouter(req, res, (err) => resolve({ err, req, res }));
    });

  test("rejects unenrolled STUDENT with 403 when querying another bootcamp's groups", async () => {
    const attempt = await runGroupRoute(
      "bc-other-2026",
      {
        userId: "u-stu-1",
        roles: ["STUDENT"],
        roleAssignments: [
          { role: "STUDENT", scopeType: "BOOTCAMP", scopeId: "bc-dev-2026" },
        ],
      },
      "STUDENT"
    );

    expect(attempt.err).toBeDefined();
    expect(attempt.err.status).toBe(403);
    expect(prisma.group.findMany).not.toHaveBeenCalled();
  });

  test("allows enrolled STUDENT to fetch groups for their own active bootcamp", async () => {
    prisma.group.findMany.mockResolvedValue([
      { id: "grp-1", bootcampId: "bc-dev-2026", name: "CyberTitans", members: [] },
    ]);

    const attempt = await runGroupRoute(
      "bc-dev-2026",
      {
        userId: "u-stu-1",
        roles: ["STUDENT"],
        roleAssignments: [
          { role: "STUDENT", scopeType: "BOOTCAMP", scopeId: "bc-dev-2026" },
        ],
      },
      "STUDENT"
    );

    expect(attempt.err).toBeUndefined();
    expect(attempt.status).toBe(200);
    expect(attempt.body.data).toHaveLength(1);
    expect(prisma.group.findMany).toHaveBeenCalledTimes(1);
  });
});
