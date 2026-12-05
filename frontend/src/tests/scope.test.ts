import { describe, it, expect } from 'vitest';
import {
  filterInstructorBootcamps,
  filterAdminBootcamps,
  getAdminDivisionIds,
  canDivisionAdminManageAssignment,
} from '../utils/scope';
import {
  buildSessionProposalPayload,
  formatSessionDate,
  formatSessionTimeRange,
  sanitizeApiErrorMessage,
  getSessionPinState,
} from '../utils/sessionForm';
import type { Bootcamp, User } from '../types';

const bootcamps: Bootcamp[] = [
  { id: 'bc-cyber', divisionId: 'div-cyber', title: 'Cyber 2026', status: 'ACTIVE', attendanceWeight: 30, individualTaskWeight: 40, groupMilestoneWeight: 20, peerReviewWeight: 10 },
  { id: 'bc-web', divisionId: 'div-web', title: 'Web 2026', status: 'OPEN', attendanceWeight: 30, individualTaskWeight: 40, groupMilestoneWeight: 20, peerReviewWeight: 10 },
];

describe('filterInstructorBootcamps', () => {
  it('returns only bootcamps assigned to the instructor', () => {
    const instructor: User = {
      id: 'u-inst',
      fullName: 'Yonas Kassa',
      email: 'cyber.instructor@csec.astu.edu.et',
      isEmailVerified: true,
      roles: ['INSTRUCTOR'],
      roleAssignments: [
        { role: 'INSTRUCTOR', scopeType: 'BOOTCAMP', scopeId: 'bc-cyber' },
      ],
    };

    const result = filterInstructorBootcamps(bootcamps, instructor);
    expect(result.map((b) => b.id)).toEqual(['bc-cyber']);
  });

  it('returns all bootcamps for SUPER_ADMIN', () => {
    const superAdmin: User = {
      id: 'u-super',
      fullName: 'Tinsae',
      email: 'super@csec.astu.edu.et',
      isEmailVerified: true,
      roles: ['SUPER_ADMIN'],
      roleAssignments: [{ role: 'SUPER_ADMIN', scopeType: 'GLOBAL', scopeId: null }],
    };

    expect(filterInstructorBootcamps(bootcamps, superAdmin)).toHaveLength(2);
  });
});

describe('sessionForm helpers', () => {
  const fixedNow = new Date('2026-12-10T08:00:00.000Z').getTime();

  it('rejects missing required fields (title, bootcampId, date, startTime, endTime)', () => {
    expect(
      buildSessionProposalPayload(
        { bootcampId: 'bc-1', title: '  ', date: '2026-12-11', startTime: '10:00', endTime: '12:00' },
        fixedNow
      )
    ).toEqual({ ok: false, error: 'Session title is required' });

    expect(
      buildSessionProposalPayload(
        { bootcampId: 'bc-1', title: 'Lecture 1', date: '', startTime: '10:00', endTime: '12:00' },
        fixedNow
      )
    ).toEqual({ ok: false, error: 'Session date is required' });

    expect(
      buildSessionProposalPayload(
        { bootcampId: 'bc-1', title: 'Lecture 1', date: '2026-12-11', startTime: '', endTime: '12:00' },
        fixedNow
      )
    ).toEqual({ ok: false, error: 'Start time and end time are required' });
  });

  it('rejects non-chronological endTime <= startTime and past dates', () => {
    expect(
      buildSessionProposalPayload(
        { bootcampId: 'bc-1', title: 'Lecture 1', date: '2026-12-11', startTime: '14:00', endTime: '13:00' },
        fixedNow
      )
    ).toEqual({ ok: false, error: 'End time must be after start time' });

    const pastResult = buildSessionProposalPayload(
      { bootcampId: 'bc-1', title: 'Lecture 1', date: '2026-12-09', startTime: '10:00', endTime: '12:00' },
      fixedNow
    );
    expect(pastResult.ok).toBe(false);
    if (!pastResult.ok) {
      expect(pastResult.error).toMatch(/past/i);
    }
  });

  it('combines date + startTime/endTime into valid ISO-8601 timestamps', () => {
    const result = buildSessionProposalPayload(
      {
        bootcampId: 'bc-1',
        title: '  Binary Exploitation  ',
        description: '  Stack frames  ',
        location: '  Lab B204 ',
        date: '2026-12-12',
        startTime: '14:00',
        endTime: '16:00',
      },
      fixedNow
    );

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.payload.title).toBe('Binary Exploitation');
      expect(result.payload.description).toBe('Stack frames');
      expect(result.payload.location).toBe('Lab B204');
      expect(new Date(result.payload.startTime).toISOString()).toBe(result.payload.startTime);
      expect(new Date(result.payload.endTime).toISOString()).toBe(result.payload.endTime);
      expect(new Date(result.payload.endTime).getTime() - new Date(result.payload.startTime).getTime()).toBe(
        2 * 60 * 60 * 1000
      );
    }
  });

  it('formats session dates and time ranges cleanly without raw ISO strings', () => {
    const startIso = '2026-12-12T14:00:00.000Z';
    const endIso = '2026-12-12T16:00:00.000Z';

    const dateLabel = formatSessionDate(startIso);
    expect(dateLabel).not.toBe('TBA');
    expect(dateLabel).not.toContain('T14:00');

    const timeLabel = formatSessionTimeRange(startIso, endIso);
    expect(timeLabel).toContain('—');
    expect(timeLabel).not.toContain('2026-12-12T');

    expect(formatSessionDate(undefined)).toBe('TBA');
    expect(formatSessionTimeRange(undefined, undefined)).toBe('');
  });

  it('sanitizes raw Prisma dumps while preserving clean domain messages', () => {
    const prismaErr = {
      response: {
        data: {
          message:
            '\nInvalid `prisma.session.create()` invocation:\n\n{\n  data: { startTime: Invalid Date }\n}',
        },
      },
    };
    const sanitized = sanitizeApiErrorMessage(prismaErr, 'Failed to create session');
    expect(sanitized).toBe('Failed to create session');

    const cleanErr = {
      response: {
        data: {
          message: 'Cannot schedule a session in the past. Please choose a future date and time.',
        },
      },
    };
    expect(sanitizeApiErrorMessage(cleanErr, 'Failed to create session')).toBe(
      'Cannot schedule a session in the past. Please choose a future date and time.'
    );
  });

  it('computes active, expired, and missing attendance PIN states', () => {
    const now = new Date('2026-12-12T14:10:00.000Z').getTime();

    expect(getSessionPinState(null, now)).toEqual({ status: 'NONE' });

    expect(
      getSessionPinState(
        {
          id: 'ac-1',
          sessionId: 's-1',
          code: 'A7X9Q',
          windowMinutes: 15,
          openedAt: '2026-12-12T14:00:00.000Z',
          expiresAt: '2026-12-12T14:15:00.000Z',
        },
        now
      )
    ).toEqual({
      status: 'ACTIVE',
      code: 'A7X9Q',
      expiresAt: '2026-12-12T14:15:00.000Z',
    });

    expect(
      getSessionPinState(
        {
          id: 'ac-1',
          sessionId: 's-1',
          code: 'A7X9Q',
          windowMinutes: 15,
          openedAt: '2026-12-12T13:40:00.000Z',
          expiresAt: '2026-12-12T13:55:00.000Z',
        },
        now
      )
    ).toEqual({
      status: 'EXPIRED',
      code: 'A7X9Q',
      expiresAt: '2026-12-12T13:55:00.000Z',
    });
  });
});

describe('filterAdminBootcamps & canDivisionAdminManageAssignment (Ticket #3)', () => {
  it('filters bootcamps to DIVISION_ADMIN assigned division, including dual-role activeRole=DIVISION_ADMIN', () => {
    const dualAdmin: User = {
      id: 'u-dual',
      fullName: 'Dual Admin',
      email: 'dual@csec.astu.edu.et',
      isEmailVerified: true,
      roles: ['SUPER_ADMIN', 'DIVISION_ADMIN'],
      roleAssignments: [
        { role: 'SUPER_ADMIN', scopeType: 'GLOBAL', scopeId: null },
        { role: 'DIVISION_ADMIN', scopeType: 'DIVISION', scopeId: 'div-cyber' },
      ],
    };

    expect(getAdminDivisionIds(dualAdmin, 'SUPER_ADMIN')).toBeNull();
    expect(filterAdminBootcamps(bootcamps, dualAdmin, 'SUPER_ADMIN')).toHaveLength(2);

    expect(getAdminDivisionIds(dualAdmin, 'DIVISION_ADMIN')).toEqual(['div-cyber']);
    expect(filterAdminBootcamps(bootcamps, dualAdmin, 'DIVISION_ADMIN').map((b) => b.id)).toEqual([
      'bc-cyber',
    ]);
  });

  it('restricts DIVISION_ADMIN assignment management to INSTRUCTOR/STUDENT on managed bootcamps', () => {
    const managed = new Set(['bc-cyber']);

    expect(
      canDivisionAdminManageAssignment(
        { role: 'INSTRUCTOR', scopeType: 'BOOTCAMP', scopeId: 'bc-cyber' },
        managed,
        false
      )
    ).toBe(true);
    expect(
      canDivisionAdminManageAssignment(
        { role: 'STUDENT', scopeType: 'BOOTCAMP', scopeId: 'bc-cyber' },
        managed,
        false
      )
    ).toBe(true);
    expect(
      canDivisionAdminManageAssignment(
        { role: 'STUDENT', scopeType: 'BOOTCAMP', scopeId: 'bc-web' },
        managed,
        false
      )
    ).toBe(false);
    expect(
      canDivisionAdminManageAssignment(
        { role: 'GUEST', scopeType: 'GLOBAL', scopeId: null },
        managed,
        false
      )
    ).toBe(false);
    expect(
      canDivisionAdminManageAssignment(
        { role: 'DIVISION_ADMIN', scopeType: 'DIVISION', scopeId: 'div-cyber' },
        managed,
        false
      )
    ).toBe(false);
    expect(
      canDivisionAdminManageAssignment(
        { role: 'DIVISION_ADMIN', scopeType: 'DIVISION', scopeId: 'div-cyber' },
        managed,
        true
      )
    ).toBe(true);
  });
});
