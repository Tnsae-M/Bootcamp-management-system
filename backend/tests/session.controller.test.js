import { describe, test, expect, vi, beforeEach } from "vitest";
import prisma from "../src/config/prisma.js";
import { reject, approve } from "../src/modules/sessions/session.controller.js";

vi.mock("../src/config/prisma.js", () => ({
  default: {
    session: {
      findUnique: vi.fn(),
      findMany: vi.fn(),
      update: vi.fn(),
    },
  },
}));

const createMockRes = () => ({
  status: vi.fn().mockReturnThis(),
  json: vi.fn().mockReturnThis(),
});

const divisionAdminUser = {
  id: "u-admin-1",
  userId: "u-admin-1",
  roles: ["DIVISION_ADMIN"],
  roleAssignments: [
    { role: "DIVISION_ADMIN", scopeType: "DIVISION", scopeId: "div-1" },
  ],
};

describe("session.controller - reject", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  test("persists req.body.rejectionNote when rejecting a session", async () => {
    prisma.session.findUnique.mockResolvedValue({
      id: "sess-1",
      title: "Intro to Graphs",
      status: "PENDING",
    });
    prisma.session.update.mockResolvedValue({
      id: "sess-1",
      status: "REJECTED",
      rejectionNote: "Conflicts with exam schedule",
    });

    const req = {
      user: divisionAdminUser,
      params: { id: "sess-1" },
      body: { rejectionNote: "Conflicts with exam schedule" },
    };
    const res = createMockRes();
    const next = vi.fn();

    await reject(req, res, next);

    expect(next).not.toHaveBeenCalled();
    expect(prisma.session.update).toHaveBeenCalledWith({
      where: { id: "sess-1" },
      data: {
        status: "REJECTED",
        rejectionNote: "Conflicts with exam schedule",
      },
    });
    expect(res.status).toHaveBeenCalledWith(200);
    expect(res.json).toHaveBeenCalledWith(
      expect.objectContaining({
        success: true,
        data: expect.objectContaining({
          rejectionNote: "Conflicts with exam schedule",
        }),
      })
    );
  });

  test("falls back to req.body.note when rejectionNote is omitted", async () => {
    prisma.session.findUnique.mockResolvedValue({
      id: "sess-2",
      title: "Dynamic Programming",
      status: "PENDING",
    });
    prisma.session.update.mockResolvedValue({
      id: "sess-2",
      status: "REJECTED",
      rejectionNote: "Room unavailable",
    });

    const req = {
      user: divisionAdminUser,
      params: { id: "sess-2" },
      body: { note: "Room unavailable" },
    };
    const res = createMockRes();
    const next = vi.fn();

    await reject(req, res, next);

    expect(next).not.toHaveBeenCalled();
    expect(prisma.session.update).toHaveBeenCalledWith({
      where: { id: "sess-2" },
      data: {
        status: "REJECTED",
        rejectionNote: "Room unavailable",
      },
    });
  });

  test("uses default rejection message when neither rejectionNote nor note is provided", async () => {
    prisma.session.findUnique.mockResolvedValue({
      id: "sess-3",
      title: "Trees",
      status: "PENDING",
    });
    prisma.session.update.mockResolvedValue({
      id: "sess-3",
      status: "REJECTED",
      rejectionNote: "Session proposal rejected by admin",
    });

    const req = {
      user: divisionAdminUser,
      params: { id: "sess-3" },
      body: {},
    };
    const res = createMockRes();
    const next = vi.fn();

    await reject(req, res, next);

    expect(next).not.toHaveBeenCalled();
    expect(prisma.session.update).toHaveBeenCalledWith({
      where: { id: "sess-3" },
      data: {
        status: "REJECTED",
        rejectionNote: "Session proposal rejected by admin",
      },
    });
  });
});

describe("session.controller - approve", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  test("approves pending session when no approved overlap exists", async () => {
    const startTime = new Date(Date.now() + 24 * 60 * 60 * 1000);
    const endTime = new Date(startTime.getTime() + 90 * 60 * 1000);

    prisma.session.findUnique.mockResolvedValue({
      id: "sess-4",
      title: "REST APIs",
      status: "PENDING",
      startTime,
      endTime,
    });
    prisma.session.findMany.mockResolvedValue([]);
    prisma.session.update.mockResolvedValue({
      id: "sess-4",
      status: "APPROVED",
    });

    const req = {
      user: divisionAdminUser,
      params: { id: "sess-4" },
    };
    const res = createMockRes();
    const next = vi.fn();

    await approve(req, res, next);

    expect(next).not.toHaveBeenCalled();
    expect(prisma.session.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: "sess-4" },
        data: { status: "APPROVED" },
      })
    );
    expect(res.status).toHaveBeenCalledWith(200);
  });
});
