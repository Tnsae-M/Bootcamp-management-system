import { describe, test, expect, vi, beforeEach } from "vitest";
import prisma from "../src/config/prisma.js";
import {
  getResources,
  getResourcesByBootcamp,
  getResourcesBySession,
  uploadResource,
  downloadResource,
} from "../src/modules/resources/resource.controller.js";

vi.mock("../src/config/prisma.js", () => ({
  default: {
    resource: {
      findMany: vi.fn(),
      findUnique: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
    },
    session: {
      findUnique: vi.fn(),
    },
    bootcamp: {
      findMany: vi.fn().mockResolvedValue([]),
    },
    enrollment: {
      findMany: vi.fn().mockResolvedValue([]),
    },
    userRoleAssignment: {
      findMany: vi.fn().mockResolvedValue([]),
    },
  },
}));

const createMockRes = () => ({
  status: vi.fn().mockReturnThis(),
  json: vi.fn().mockReturnThis(),
  redirect: vi.fn().mockReturnThis(),
  download: vi.fn(),
});

const instructorUser = {
  id: "u-inst-1",
  userId: "u-inst-1",
  roles: ["INSTRUCTOR"],
  roleAssignments: [
    { role: "INSTRUCTOR", scopeType: "BOOTCAMP", scopeId: "bc-1" },
  ],
};

describe("resource.controller - uploadResource", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  test("returns 400 when bootcampId cannot be resolved (neither bootcampId nor sessionId provided)", async () => {
    const req = {
      user: instructorUser,
      params: {},
      body: {
        title: "Week 1 Slides",
        externalUrl: "https://example.com/slides",
      },
    };
    const res = createMockRes();

    await uploadResource(req, res);

    expect(res.status).toHaveBeenCalledWith(400);
    expect(res.json).toHaveBeenCalledWith(
      expect.objectContaining({
        success: false,
        message: expect.stringMatching(/bootcampId/i),
      })
    );
    expect(prisma.resource.create).not.toHaveBeenCalled();
  });

  test("returns 400 when neither file nor externalUrl/url is provided", async () => {
    const req = {
      user: instructorUser,
      params: {},
      body: {
        title: "Empty Resource",
        bootcampId: "bc-1",
      },
    };
    const res = createMockRes();

    await uploadResource(req, res);

    expect(res.status).toHaveBeenCalledWith(400);
    expect(res.json).toHaveBeenCalledWith(
      expect.objectContaining({
        success: false,
      })
    );
    expect(prisma.resource.create).not.toHaveBeenCalled();
  });

  test("creates resource with externalUrl (via url field) without req.file for assigned bootcamp", async () => {
    prisma.resource.create.mockImplementation(async ({ data }) => ({
      id: "res-1",
      ...data,
      createdAt: new Date().toISOString(),
    }));

    const req = {
      user: instructorUser,
      params: {},
      body: {
        title: "GitHub Starter Repo",
        description: "Starter code",
        bootcampId: "bc-1",
        url: "https://github.com/csec-astu/starter",
      },
    };
    const res = createMockRes();

    await uploadResource(req, res);

    expect(prisma.resource.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          title: "GitHub Starter Repo",
          bootcampId: "bc-1",
          sessionId: null,
          externalUrl: "https://github.com/csec-astu/starter",
          fileUrl: null,
          uploadedById: "u-inst-1",
        }),
      })
    );
    expect(res.status).toHaveBeenCalledWith(201);
    expect(res.json).toHaveBeenCalledWith(
      expect.objectContaining({
        success: true,
        data: expect.objectContaining({
          id: "res-1",
          externalUrl: "https://github.com/csec-astu/starter",
          url: "https://github.com/csec-astu/starter",
        }),
      })
    );
  });

  test("auto-fills bootcampId from session.bootcampId when only sessionId is provided", async () => {
    prisma.session.findUnique.mockResolvedValue({
      id: "sess-1",
      bootcampId: "bc-1",
    });
    prisma.resource.create.mockImplementation(async ({ data }) => ({
      id: "res-2",
      ...data,
    }));

    const req = {
      user: instructorUser,
      params: { sessionId: "sess-1" },
      body: {
        title: "Session Recording",
        externalUrl: "https://youtu.be/abc123",
      },
    };
    const res = createMockRes();

    await uploadResource(req, res);

    expect(prisma.session.findUnique).toHaveBeenCalledWith({
      where: { id: "sess-1" },
      select: { bootcampId: true },
    });
    expect(prisma.resource.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          bootcampId: "bc-1",
          sessionId: "sess-1",
          externalUrl: "https://youtu.be/abc123",
        }),
      })
    );
    expect(res.status).toHaveBeenCalledWith(201);
  });

  test("rejects with 403 when INSTRUCTOR uploads to an unassigned bootcamp", async () => {
    const req = {
      user: instructorUser,
      params: {},
      body: {
        title: "Unauthorized Resource",
        bootcampId: "bc-other",
        externalUrl: "https://example.com/file",
      },
    };
    const res = createMockRes();

    await uploadResource(req, res);

    expect(res.status).toHaveBeenCalledWith(403);
    expect(res.json).toHaveBeenCalledWith(
      expect.objectContaining({
        success: false,
      })
    );
    expect(prisma.resource.create).not.toHaveBeenCalled();
  });

  test("creates resource with uploaded req.file when externalUrl is absent", async () => {
    prisma.resource.create.mockImplementation(async ({ data }) => ({
      id: "res-file-1",
      ...data,
    }));

    const req = {
      user: instructorUser,
      params: {},
      body: {
        title: "Lecture 01 Slides",
        bootcampId: "bc-1",
      },
      file: {
        path: "uploads/1700000000000-lecture1.pdf",
        filename: "1700000000000-lecture1.pdf",
        mimetype: "application/pdf",
      },
    };
    const res = createMockRes();

    await uploadResource(req, res);

    expect(prisma.resource.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          bootcampId: "bc-1",
          fileUrl: "uploads/1700000000000-lecture1.pdf",
          externalUrl: null,
          mimeType: "application/pdf",
        }),
      })
    );
    expect(res.status).toHaveBeenCalledWith(201);
  });

  test("allows SUPER_ADMIN to upload a resource to any bootcamp", async () => {
    prisma.resource.create.mockImplementation(async ({ data }) => ({
      id: "res-super-1",
      ...data,
    }));

    const req = {
      user: {
        id: "u-super-1",
        roles: ["SUPER_ADMIN"],
        roleAssignments: [{ role: "SUPER_ADMIN", scopeType: "GLOBAL", scopeId: null }],
      },
      headers: { "x-active-role": "SUPER_ADMIN" },
      params: {},
      body: {
        title: "Platform Architecture Guide",
        bootcampId: "bc-any",
        externalUrl: "https://example.com/arch",
      },
    };
    const res = createMockRes();
    const next = vi.fn();

    await uploadResource(req, res, next);

    expect(next).not.toHaveBeenCalled();
    expect(res.status).toHaveBeenCalledWith(201);
    expect(prisma.resource.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          bootcampId: "bc-any",
          uploadedById: "u-super-1",
        }),
      })
    );
  });

  test("allows DIVISION_ADMIN to upload a resource to a bootcamp in their managed division", async () => {
    prisma.bootcamp.findMany.mockResolvedValue([{ id: "bc-div-1" }]);
    prisma.resource.create.mockImplementation(async ({ data }) => ({
      id: "res-div-1",
      ...data,
    }));

    const req = {
      user: {
        id: "u-div-1",
        roles: ["DIVISION_ADMIN"],
        roleAssignments: [{ role: "DIVISION_ADMIN", scopeType: "DIVISION", scopeId: "div-1" }],
      },
      headers: { "x-active-role": "DIVISION_ADMIN" },
      params: {},
      body: {
        title: "Division Syllabus",
        bootcampId: "bc-div-1",
        externalUrl: "https://example.com/syllabus",
      },
    };
    const res = createMockRes();
    const next = vi.fn();

    await uploadResource(req, res, next);

    expect(next).not.toHaveBeenCalled();
    expect(res.status).toHaveBeenCalledWith(201);
  });

  test("delegates unexpected database errors to next(error) without sending raw 500 JSON", async () => {
    const dbError = new Error("Invalid `prisma.resource.create()` invocation");
    prisma.resource.create.mockRejectedValue(dbError);

    const req = {
      user: instructorUser,
      headers: {},
      params: {},
      body: {
        title: "Broken Resource",
        bootcampId: "bc-1",
        externalUrl: "https://example.com/broken",
      },
    };
    const res = createMockRes();
    const next = vi.fn();

    await uploadResource(req, res, next);

    expect(next).toHaveBeenCalledWith(dbError);
    expect(res.status).not.toHaveBeenCalledWith(500);
    expect(res.json).not.toHaveBeenCalled();
  });
});

describe("resource.controller - downloadResource", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  test("serves uploaded file via res.download when fileUrl is set", async () => {
    prisma.resource.findUnique.mockResolvedValue({
      id: "res-file-1",
      bootcampId: "bc-1",
      title: "Lecture 01 Slides",
      fileUrl: "uploads/1700000000000-lecture1.pdf",
      externalUrl: null,
    });
    prisma.resource.update.mockResolvedValue({ id: "res-file-1", downloadCount: 1 });

    const req = {
      user: {
        id: "u-stu-1",
        roles: ["STUDENT"],
        roleAssignments: [{ role: "STUDENT", scopeType: "BOOTCAMP", scopeId: "bc-1" }],
      },
      params: { id: "res-file-1" },
      headers: {},
    };
    const res = createMockRes();

    await downloadResource(req, res);

    expect(prisma.resource.update).toHaveBeenCalledWith({
      where: { id: "res-file-1" },
      data: { downloadCount: { increment: 1 } },
    });
    expect(res.download).toHaveBeenCalledWith(
      expect.stringContaining("1700000000000-lecture1.pdf")
    );
  });

  test("rejects download with 403 when user is not scoped to the resource bootcamp", async () => {
    prisma.resource.findUnique.mockResolvedValue({
      id: "res-file-2",
      bootcampId: "bc-other",
      title: "Secret Slides",
      fileUrl: "uploads/secret.pdf",
      externalUrl: null,
    });

    const req = {
      user: {
        id: "u-stu-1",
        roles: ["STUDENT"],
        roleAssignments: [{ role: "STUDENT", scopeType: "BOOTCAMP", scopeId: "bc-1" }],
      },
      params: { id: "res-file-2" },
      headers: {},
    };
    const res = createMockRes();

    await downloadResource(req, res);

    expect(res.status).toHaveBeenCalledWith(403);
    expect(res.download).not.toHaveBeenCalled();
  });
});

describe("resource.controller - scoped listing", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  test("getResources scopes across visible bootcamps for an instructor and formats url", async () => {
    prisma.resource.findMany.mockResolvedValue([
      {
        id: "r-1",
        bootcampId: "bc-1",
        title: "Slides",
        externalUrl: "https://example.com/slides",
        fileUrl: null,
      },
      {
        id: "r-2",
        bootcampId: "bc-1",
        title: "Worksheet",
        externalUrl: null,
        fileUrl: "uploads/worksheet.pdf",
      },
    ]);

    const req = {
      user: instructorUser,
      query: {},
      headers: {},
    };
    const res = createMockRes();

    await getResources(req, res);

    expect(prisma.resource.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { bootcampId: { in: ["bc-1"] } },
      })
    );
    expect(res.status).toHaveBeenCalledWith(200);
    expect(res.json).toHaveBeenCalledWith({
      success: true,
      data: [
        expect.objectContaining({ id: "r-1", url: "https://example.com/slides" }),
        expect.objectContaining({ id: "r-2", url: "uploads/worksheet.pdf" }),
      ],
    });
  });

  test("getResources returns empty array without querying when filtering by an unassigned bootcamp", async () => {
    const req = {
      user: instructorUser,
      query: { bootcampId: "bc-unassigned" },
      headers: {},
    };
    const res = createMockRes();

    await getResources(req, res);

    expect(prisma.resource.findMany).not.toHaveBeenCalled();
    expect(res.status).toHaveBeenCalledWith(200);
    expect(res.json).toHaveBeenCalledWith({ success: true, data: [] });
  });

  test("getResourcesByBootcamp scopes to visible bootcamps", async () => {
    prisma.resource.findMany.mockResolvedValue([
      { id: "r-1", bootcampId: "bc-1", title: "Lab 1", externalUrl: "https://example.com/lab1", fileUrl: null },
    ]);

    const req = {
      user: instructorUser,
      params: { bootcampId: "bc-1" },
      headers: {},
    };
    const res = createMockRes();

    await getResourcesByBootcamp(req, res);

    expect(prisma.resource.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { bootcampId: "bc-1" },
      })
    );
    expect(res.status).toHaveBeenCalledWith(200);
    expect(res.json).toHaveBeenCalledWith({
      success: true,
      data: [expect.objectContaining({ id: "r-1", url: "https://example.com/lab1" })],
    });
  });

  test("getResourcesBySession rejects with 403 when session belongs to an unassigned bootcamp", async () => {
    prisma.session.findUnique.mockResolvedValue({
      id: "sess-other",
      bootcampId: "bc-other",
    });

    const req = {
      user: instructorUser,
      params: { sessionId: "sess-other" },
      headers: {},
    };
    const res = createMockRes();

    await getResourcesBySession(req, res);

    expect(res.status).toHaveBeenCalledWith(403);
    expect(prisma.resource.findMany).not.toHaveBeenCalled();
  });

  test("getResources delegates unexpected errors to next(error)", async () => {
    const dbError = new Error("Prisma failure");
    prisma.resource.findMany.mockRejectedValue(dbError);

    const req = {
      user: instructorUser,
      query: {},
      headers: {},
    };
    const res = createMockRes();
    const next = vi.fn();

    await getResources(req, res, next);

    expect(next).toHaveBeenCalledWith(dbError);
    expect(res.status).not.toHaveBeenCalledWith(500);
  });

  test("getResourcesByBootcamp delegates unexpected errors to next(error)", async () => {
    const dbError = new Error("Prisma failure");
    prisma.resource.findMany.mockRejectedValue(dbError);

    const req = {
      user: instructorUser,
      params: { bootcampId: "bc-1" },
      headers: {},
    };
    const res = createMockRes();
    const next = vi.fn();

    await getResourcesByBootcamp(req, res, next);

    expect(next).toHaveBeenCalledWith(dbError);
    expect(res.status).not.toHaveBeenCalledWith(500);
  });

  test("getResourcesBySession delegates unexpected errors to next(error)", async () => {
    const dbError = new Error("Prisma failure");
    prisma.session.findUnique.mockRejectedValue(dbError);

    const req = {
      user: instructorUser,
      params: { sessionId: "sess-1" },
      headers: {},
    };
    const res = createMockRes();
    const next = vi.fn();

    await getResourcesBySession(req, res, next);

    expect(next).toHaveBeenCalledWith(dbError);
    expect(res.status).not.toHaveBeenCalledWith(500);
  });

  test("downloadResource delegates unexpected errors to next(error)", async () => {
    const dbError = new Error("Prisma failure");
    prisma.resource.findUnique.mockRejectedValue(dbError);

    const req = {
      user: instructorUser,
      params: { id: "res-1" },
      headers: {},
    };
    const res = createMockRes();
    const next = vi.fn();

    await downloadResource(req, res, next);

    expect(next).toHaveBeenCalledWith(dbError);
    expect(res.status).not.toHaveBeenCalledWith(500);
  });
});
