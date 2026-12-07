import { describe, test, expect, vi, beforeEach } from "vitest";
const mockSession = {
  findUnique: vi.fn(),
};
const mockAttendanceCode = {
  upsert: vi.fn(),
};
const mockAttendanceRecord = {
  findUnique: vi.fn(),
  upsert: vi.fn(),
};

vi.mock("../src/config/prisma.js", () => ({
  default: {
    session: mockSession,
    attendanceCode: mockAttendanceCode,
    attendanceRecord: mockAttendanceRecord,
  },
}));

const { default: prisma } = await import("../src/config/prisma.js");
const {
  determineAttendanceStatus,
  verifyAndRecordAttendance,
  overrideAttendanceRecord,
  submitCode,
  openWindow
} = await import("../src/modules/attendance/attendance.service.js");
const { overrideAttendance: overrideAttendanceController } = await import(
  "../src/modules/attendance/attendance.controller.js"
);

describe("attendance.service - determineAttendanceStatus", () => {
  test("classifies attendance as PRESENT when submitted within the active window (<= 30 min)", () => {
    const openedAt = new Date("2026-11-12T10:00:00.000Z");
    const expiresAt = new Date("2026-11-12T11:00:00.000Z");
    const windowMinutes = 30;

    // Student submits 15 minutes after window opens
    const submittedAt = new Date("2026-11-12T10:15:00.000Z");

    const status = determineAttendanceStatus({
      submittedAt,
      openedAt,
      windowMinutes,
      expiresAt
    });

    expect(status).toBe("PRESENT");
  });

  test("classifies attendance as LATE when submitted after windowMinutes but before expiry", () => {
    const openedAt = new Date("2026-11-12T10:00:00.000Z");
    const expiresAt = new Date("2026-11-12T11:00:00.000Z");
    const windowMinutes = 30;

    // Student submits at 35 minutes -> LATE
    const submittedAt = new Date("2026-11-12T10:35:00.000Z");

    const status = determineAttendanceStatus({
      submittedAt,
      openedAt,
      windowMinutes,
      expiresAt
    });

    expect(status).toBe("LATE");
  });

  test("throws 422 when submission is attempted after the code has expired", () => {
    const openedAt = new Date("2026-11-12T10:00:00.000Z");
    const expiresAt = new Date("2026-11-12T11:00:00.000Z");
    const windowMinutes = 30;

    // Student submits after expiry at 11:05
    const submittedAt = new Date("2026-11-12T11:05:00.000Z");

    expect(() =>
      determineAttendanceStatus({
        submittedAt,
        openedAt,
        windowMinutes,
        expiresAt
      })
    ).toThrow("Attendance window has closed");
  });
});

describe("attendance.service - verifyAndRecordAttendance", () => {
  const activeCode = {
    code: "A7X9Q",
    openedAt: new Date("2026-11-12T10:00:00.000Z"),
    windowMinutes: 30,
    expiresAt: new Date("2026-11-12T11:00:00.000Z")
  };

  test("rejects mismatched attendance code (400)", () => {
    expect(() =>
      verifyAndRecordAttendance({
        sessionId: "s-1",
        userId: "u-1",
        code: "WRONG9",
        submittedAt: new Date("2026-11-12T10:10:00.000Z"),
        activeCode
      })
    ).toThrow("Invalid attendance code");
  });

  test("rejects duplicate attendance record for same session and user (409)", () => {
    expect(() =>
      verifyAndRecordAttendance({
        sessionId: "s-1",
        userId: "u-1",
        code: "A7X9Q",
        submittedAt: new Date("2026-11-12T10:10:00.000Z"),
        activeCode,
        existingRecord: { id: "rec-123", status: "PRESENT" }
      })
    ).toThrow("Attendance already recorded");
  });

  test("successfully records attendance record with computed status and timestamp", () => {
    const record = verifyAndRecordAttendance({
      sessionId: "s-1",
      userId: "u-1",
      code: "a7x9q", // case-insensitive match
      submittedAt: new Date("2026-11-12T10:10:00.000Z"),
      activeCode,
      existingRecord: null
    });

    expect(record.sessionId).toBe("s-1");
    expect(record.userId).toBe("u-1");
    expect(record.status).toBe("PRESENT");
    expect(record.submittedAt).toEqual(new Date("2026-11-12T10:10:00.000Z"));
  });
});

describe("attendance.service - overrideAttendanceRecord", () => {
  const existingRecord = {
    id: "rec-1",
    sessionId: "s-1",
    userId: "u-1",
    status: "ABSENT",
    overrideNote: null
  };

  test("requires a note when overriding status to EXCUSED (400)", () => {
    expect(() =>
      overrideAttendanceRecord({
        record: existingRecord,
        newStatus: "EXCUSED",
        note: ""
      })
    ).toThrow("A note is required when marking attendance as EXCUSED");
  });

  test("successfully updates status and applies override note", () => {
    const updated = overrideAttendanceRecord({
      record: existingRecord,
      newStatus: "EXCUSED",
      note: "Medical letter submitted to division lead"
    });

    expect(updated.status).toBe("EXCUSED");
    expect(updated.overrideNote).toBe("Medical letter submitted to division lead");
  });

  test("submitCode rejects missing sessionId or empty code with 400", async () => {
    await expect(submitCode(undefined, "u-1", "749201")).rejects.toThrow(
      "Session ID and attendance code are required"
    );
    await expect(submitCode("sess-1", "u-1", "   ")).rejects.toThrow(
      "Session ID and attendance code are required"
    );
  });
});

describe("attendance.service - openWindow", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  test.each(["PENDING", "REJECTED", "CANCELLED", "COMPLETED"])(
    "rejects opening attendance PIN when session status is %s (400/422)",
    async (status) => {
      mockSession.findUnique.mockResolvedValue({ id: "sess-1", status });

      let caught;
      try {
        await openWindow("sess-1", "inst-1", 15);
      } catch (err) {
        caught = err;
      }

      expect(caught).toBeDefined();
      expect([400, 422]).toContain(caught.statusCode);
      expect(caught.message).toMatch(/approved/i);
      expect(mockAttendanceCode.upsert).not.toHaveBeenCalled();
    }
  );

  test("opens attendance window and returns code when session is APPROVED", async () => {
    mockSession.findUnique.mockResolvedValue({ id: "sess-1", status: "APPROVED" });
    mockAttendanceCode.upsert.mockImplementation(async ({ create }) => ({
      ...create,
      id: "ac-1",
    }));

    const result = await openWindow("sess-1", "inst-1", 15);

    expect(mockAttendanceCode.upsert).toHaveBeenCalledTimes(1);
    expect(result.code).toHaveLength(5);
    expect(result.windowMinutes).toBe(15);
    expect(result.expiresAt).toBeInstanceOf(Date);
  });

  test("rejects opening attendance PIN before session startTime (422)", async () => {
    const now = Date.now();
    mockSession.findUnique.mockResolvedValue({
      id: "sess-upcoming",
      status: "APPROVED",
      startTime: new Date(now + 60 * 60 * 1000),
      endTime: new Date(now + 2 * 60 * 60 * 1000),
    });

    await expect(openWindow("sess-upcoming", "inst-1", 15)).rejects.toMatchObject({
      statusCode: 422,
      message: expect.stringMatching(/before the session starts/i),
    });
    expect(mockAttendanceCode.upsert).not.toHaveBeenCalled();
  });

  test("rejects opening attendance PIN after session endTime (422)", async () => {
    const now = Date.now();
    mockSession.findUnique.mockResolvedValue({
      id: "sess-ended",
      status: "APPROVED",
      startTime: new Date(now - 2 * 60 * 60 * 1000),
      endTime: new Date(now - 60 * 60 * 1000),
    });

    await expect(openWindow("sess-ended", "inst-1", 15)).rejects.toMatchObject({
      statusCode: 422,
      message: expect.stringMatching(/after the session has ended/i),
    });
    expect(mockAttendanceCode.upsert).not.toHaveBeenCalled();
  });

  test("submitCode rejects check-in before session startTime even if an active code exists (422)", async () => {
    const now = Date.now();
    prisma.attendanceCode.findUnique = vi.fn().mockResolvedValue({
      id: "ac-early",
      sessionId: "sess-upcoming",
      code: "EARLY1",
      windowMinutes: 30,
      openedAt: new Date(now - 60 * 1000),
      expiresAt: new Date(now + 30 * 60 * 1000),
      session: {
        id: "sess-upcoming",
        status: "APPROVED",
        startTime: new Date(now + 30 * 60 * 1000),
        endTime: new Date(now + 90 * 60 * 1000),
      },
    });
    mockAttendanceRecord.findUnique.mockResolvedValue(null);

    await expect(submitCode("sess-upcoming", "u-1", "EARLY1")).rejects.toMatchObject({
      statusCode: 422,
      message: expect.stringMatching(/before the session starts/i),
    });
  });
});

describe("attendance.controller - overrideAttendance", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  test("accepts overrideNote when marking attendance as EXCUSED", async () => {
    prisma.attendanceRecord.findUnique.mockResolvedValue({
      id: "rec-1",
      sessionId: "sess-1",
      userId: "student-1",
      status: "ABSENT",
      overrideNote: null,
    });
    prisma.attendanceRecord.upsert.mockImplementation(async ({ update }) => ({
      id: "rec-1",
      sessionId: "sess-1",
      userId: "student-1",
      status: update.status,
      overrideNote: update.overrideNote,
    }));

    const req = {
      user: { id: "inst-1" },
      body: {
        sessionId: "sess-1",
        userId: "student-1",
        status: "EXCUSED",
        overrideNote: "Medical letter verified",
      },
    };
    const res = {
      status: vi.fn().mockReturnThis(),
      json: vi.fn().mockReturnThis(),
    };
    const next = vi.fn();

    await overrideAttendanceController(req, res, next);

    expect(next).not.toHaveBeenCalled();
    expect(prisma.attendanceRecord.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        update: {
          status: "EXCUSED",
          overrideNote: "Medical letter verified",
        },
      })
    );
    expect(res.status).toHaveBeenCalledWith(200);
    expect(res.json).toHaveBeenCalledWith(
      expect.objectContaining({
        success: true,
        data: expect.objectContaining({
          status: "EXCUSED",
          overrideNote: "Medical letter verified",
        }),
      })
    );
  });

  test("still accepts legacy note field when overrideNote is absent", async () => {
    prisma.attendanceRecord.findUnique.mockResolvedValue(null);
    prisma.attendanceRecord.upsert.mockImplementation(async ({ create }) => ({
      id: "rec-2",
      ...create,
    }));

    const req = {
      user: { id: "inst-1" },
      body: {
        sessionId: "sess-1",
        userId: "student-2",
        status: "EXCUSED",
        note: "Official university event",
      },
    };
    const res = {
      status: vi.fn().mockReturnThis(),
      json: vi.fn().mockReturnThis(),
    };
    const next = vi.fn();

    await overrideAttendanceController(req, res, next);

    expect(next).not.toHaveBeenCalled();
    expect(res.status).toHaveBeenCalledWith(200);
    expect(res.json).toHaveBeenCalledWith(
      expect.objectContaining({
        success: true,
        data: expect.objectContaining({
          status: "EXCUSED",
          overrideNote: "Official university event",
        }),
      })
    );
  });
});
