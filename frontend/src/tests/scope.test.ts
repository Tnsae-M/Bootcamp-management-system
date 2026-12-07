import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { Provider } from 'react-redux';
import { configureStore } from '@reduxjs/toolkit';
import { MemoryRouter } from 'react-router-dom';
import { describe, it, expect, vi } from 'vitest';
import authReducer from '../features/auth/authSlice';
import uiReducer from '../features/ui/uiSlice';
import apiClient from '../api/client';
import { bootcampsService } from '../services/bootcamps.service';
import { enrollmentsService } from '../services/enrollments.service';
import AdminDashboard, { fetchAdminDashboardData } from '../pages/admin/AdminDashboard';
import {
  filterInstructorBootcamps,
  filterAdminBootcamps,
  filterAdminDivisions,
  getDivisionSelectorState,
  getAdminDivisionIds,
  canDivisionAdminManageAssignment,
  filterActiveStudentEnrollments,
  filterOpenGuestBootcamps,
  buildTelegramUrl,
  getRequiredScopeType,
  mergePendingRoleAssignment,
} from '../utils/scope';
import {
  buildSessionProposalPayload,
  formatSessionDate,
  formatSessionTimeRange,
  sanitizeApiErrorMessage,
  getSessionPinState,
  getSessionTimeWindow,
  canOpenAttendancePin,
  findOverlappingSessions,
} from '../utils/sessionForm';
import type { Bootcamp, Enrollment, Session, User } from '../types';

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

  it('detects overlapping APPROVED and PENDING sessions while ignoring back-to-back or cancelled ones', () => {
    const targetPending: Session = {
      id: 's-pending',
      bootcampId: 'bc-1',
      title: 'Graphs Workshop',
      status: 'PENDING',
      startTime: '2026-12-12T14:00:00.000Z',
      endTime: '2026-12-12T16:00:00.000Z',
    };

    const allSessions: Session[] = [
      targetPending,
      {
        id: 's-approved-overlap',
        bootcampId: 'bc-2',
        title: 'Web Security Intro',
        status: 'APPROVED',
        startTime: '2026-12-12T15:00:00.000Z',
        endTime: '2026-12-12T17:00:00.000Z',
      },
      {
        id: 's-pending-overlap',
        bootcampId: 'bc-3',
        title: 'Docker Basics',
        status: 'PENDING',
        startTime: '2026-12-12T13:30:00.000Z',
        endTime: '2026-12-12T14:30:00.000Z',
      },
      {
        id: 's-adjacent',
        bootcampId: 'bc-1',
        title: 'Adjacent Morning Session',
        status: 'APPROVED',
        startTime: '2026-12-12T12:00:00.000Z',
        endTime: '2026-12-12T14:00:00.000Z',
      },
      {
        id: 's-cancelled-overlap',
        bootcampId: 'bc-1',
        title: 'Cancelled Overlap',
        status: 'CANCELLED',
        startTime: '2026-12-12T14:30:00.000Z',
        endTime: '2026-12-12T15:30:00.000Z',
      },
      {
        id: 's-rejected-overlap',
        bootcampId: 'bc-1',
        title: 'Rejected Overlap',
        status: 'REJECTED',
        startTime: '2026-12-12T14:30:00.000Z',
        endTime: '2026-12-12T15:30:00.000Z',
      },
    ];

    const conflicts = findOverlappingSessions(targetPending, allSessions);
    expect(conflicts.map((c) => c.id)).toEqual(['s-approved-overlap', 's-pending-overlap']);
    expect(findOverlappingSessions({ ...targetPending, startTime: undefined }, allSessions)).toEqual([]);
  });

  it('classifies session time windows and restricts PIN access exclusively to live APPROVED sessions', () => {
    const now = new Date('2026-12-12T14:30:00.000Z').getTime();

    const upcoming: Session = {
      id: 's-upcoming',
      bootcampId: 'bc-1',
      title: 'Upcoming',
      status: 'APPROVED',
      startTime: '2026-12-12T15:00:00.000Z',
      endTime: '2026-12-12T16:00:00.000Z',
    };
    const liveApproved: Session = {
      id: 's-live',
      bootcampId: 'bc-1',
      title: 'Live',
      status: 'APPROVED',
      startTime: '2026-12-12T14:00:00.000Z',
      endTime: '2026-12-12T15:30:00.000Z',
    };
    const livePending: Session = {
      ...liveApproved,
      id: 's-pending-live',
      status: 'PENDING',
    };
    const ended: Session = {
      id: 's-ended',
      bootcampId: 'bc-1',
      title: 'Ended',
      status: 'APPROVED',
      startTime: '2026-12-12T12:00:00.000Z',
      endTime: '2026-12-12T13:30:00.000Z',
    };

    expect(getSessionTimeWindow(upcoming, now)).toBe('UPCOMING');
    expect(getSessionTimeWindow(liveApproved, now)).toBe('LIVE');
    expect(getSessionTimeWindow(ended, now)).toBe('ENDED');

    expect(canOpenAttendancePin(upcoming, now)).toBe(false);
    expect(canOpenAttendancePin(ended, now)).toBe(false);
    expect(canOpenAttendancePin(livePending, now)).toBe(false);
    expect(canOpenAttendancePin(liveApproved, now)).toBe(true);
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

describe('Division Scoping & Service Contracts (Ticket #7)', () => {
  const divisions = [
    { id: 'div-cyber', name: 'Cybersecurity', slug: 'cybersecurity' },
    { id: 'div-web', name: 'Development', slug: 'development' },
  ];

  it('filters divisions and locks selector when DIVISION_ADMIN manages one division', () => {
    const divAdmin: User = {
      id: 'u-div',
      fullName: 'Cyber Head',
      email: 'cyber@csec.astu.edu.et',
      isEmailVerified: true,
      roles: ['DIVISION_ADMIN'],
      roleAssignments: [
        { role: 'DIVISION_ADMIN', scopeType: 'DIVISION', scopeId: 'div-cyber' },
      ],
    };

    const scoped = filterAdminDivisions(divisions, divAdmin, 'DIVISION_ADMIN');
    expect(scoped.map((d) => d.id)).toEqual(['div-cyber']);

    const lockedState = getDivisionSelectorState(divisions, divAdmin, 'DIVISION_ADMIN');
    expect(lockedState).toEqual({
      scopedDivisions: [divisions[0]],
      lockedDivisionId: 'div-cyber',
      isLocked: true,
    });
  });

  it('leaves division selector unlocked for SUPER_ADMIN', () => {
    const superAdmin: User = {
      id: 'u-super',
      fullName: 'Super Admin',
      email: 'super@csec.astu.edu.et',
      isEmailVerified: true,
      roles: ['SUPER_ADMIN'],
      roleAssignments: [{ role: 'SUPER_ADMIN', scopeType: 'GLOBAL', scopeId: null }],
    };

    expect(filterAdminDivisions(divisions, superAdmin, 'SUPER_ADMIN')).toHaveLength(2);
    expect(getDivisionSelectorState(divisions, superAdmin, 'SUPER_ADMIN')).toEqual({
      scopedDivisions: divisions,
      lockedDivisionId: null,
      isLocked: false,
    });
  });

  it('passes scope=managed on bootcampsService.getBootcamps and queries division enrollments', async () => {
    const getSpy = vi.spyOn(apiClient, 'get').mockResolvedValue({ data: [] } as any);

    await bootcampsService.getBootcamps({ scope: 'managed' });
    expect(getSpy).toHaveBeenCalledWith('/bootcamps', { params: { scope: 'managed' } });

    await enrollmentsService.getEnrollmentsByDivision('div-cyber', 'APPLICANT');
    expect(getSpy).toHaveBeenCalledWith('/enrollments/division/div-cyber', {
      params: { status: 'APPLICANT' },
    });

    getSpy.mockRestore();
  });
});

describe('AdminDashboard Role Partitioning Seam (Ticket #7)', () => {
  const renderDashboardFor = (user: User, activeRole: string) => {
    const store = configureStore({
      reducer: { auth: authReducer, ui: uiReducer },
      preloadedState: {
        auth: {
          user,
          token: 'tok',
          isAuthenticated: true,
          loading: false,
          error: null,
          activeRole,
          isInitializing: false,
        },
      },
    });

    return renderToStaticMarkup(
      React.createElement(
        Provider,
        { store, children: null },
        React.createElement(
          MemoryRouter,
          { initialEntries: ['/dashboard/admin'] },
          React.createElement(AdminDashboard)
        )
      )
    );
  };

  it('renders Division-scoped KPIs and cards without New Division for DIVISION_ADMIN', () => {
    const divAdmin: User = {
      id: 'u-div',
      fullName: 'Cyber Head',
      email: 'cyber@csec.astu.edu.et',
      isEmailVerified: true,
      roles: ['DIVISION_ADMIN'],
      roleAssignments: [
        { role: 'DIVISION_ADMIN', scopeType: 'DIVISION', scopeId: 'div-cyber' },
      ],
    };

    const html = renderDashboardFor(divAdmin, 'DIVISION_ADMIN');
    expect(html).not.toContain('New Division');
    expect(html).toContain('Division Users');
    expect(html).toContain('Division Bootcamps');
    expect(html).toContain('Pending Applicants');
    expect(html).toContain('Pending Sessions');
    expect(html).toContain('Division Applicants');
    expect(html).toContain('Pending Session Approvals');
    expect(html).not.toContain('CSEC-ASTU Divisions');
    expect(html).not.toContain('Recent System Activity');
  });

  it('preserves SUPER_ADMIN view with 7-word subtitle, New Division, and Audit Log preview', () => {
    const superAdmin: User = {
      id: 'u-super',
      fullName: 'Super Admin',
      email: 'super@csec.astu.edu.et',
      isEmailVerified: true,
      roles: ['SUPER_ADMIN'],
      roleAssignments: [{ role: 'SUPER_ADMIN', scopeType: 'GLOBAL', scopeId: null }],
    };

    const html = renderDashboardFor(superAdmin, 'SUPER_ADMIN');
    expect(html).toContain('New Division');
    expect(html).toContain('Overview of your divisions, bootcamps, and activity.');
    expect(html).toContain('CSEC-ASTU Divisions');
    expect(html).toContain('Recent System Activity');
  });

  it('never calls auditService.getActivities for DIVISION_ADMIN and fetches division applicants + sessions', async () => {
    const mockServices = {
      getDivisions: vi.fn().mockResolvedValue([]),
      getBootcamps: vi.fn().mockResolvedValue([{ id: 'bc-cyber', divisionId: 'div-cyber' }]),
      getUsers: vi.fn().mockResolvedValue([{ id: 'u-1' }]),
      getActivities: vi.fn().mockResolvedValue([{ id: 'act-1' }]),
      getSessions: vi.fn().mockResolvedValue([{ id: 's-1', status: 'PENDING' }]),
      getEnrollmentsByDivision: vi.fn().mockResolvedValue([{ id: 'enr-1', status: 'APPLICANT' }]),
    };

    const divData = await fetchAdminDashboardData({
      isSuperAdminActive: false,
      adminDivisionIds: ['div-cyber'],
      services: mockServices,
    });

    expect(mockServices.getActivities).not.toHaveBeenCalled();
    expect(mockServices.getDivisions).not.toHaveBeenCalled();
    expect(mockServices.getBootcamps).toHaveBeenCalledWith({ scope: 'managed' });
    expect(mockServices.getUsers).toHaveBeenCalled();
    expect(mockServices.getSessions).toHaveBeenCalled();
    expect(mockServices.getEnrollmentsByDivision).toHaveBeenCalledWith('div-cyber', 'APPLICANT');
    expect(divData.applicants).toHaveLength(1);
    expect(divData.sessions).toHaveLength(1);

    const superData = await fetchAdminDashboardData({
      isSuperAdminActive: true,
      adminDivisionIds: null,
      services: mockServices,
    });
    expect(mockServices.getActivities).toHaveBeenCalledWith(5);
    expect(mockServices.getDivisions).toHaveBeenCalled();
    expect(superData.activities).toHaveLength(1);
  });
});

describe('filterActiveStudentEnrollments & filterOpenGuestBootcamps (Issue 4.5)', () => {
  const makeEnrollment = (
    id: string,
    status: string,
    bootcampStatus: string
  ): Enrollment => ({
    id,
    userId: 'u-stu',
    bootcampId: `bc-${id}`,
    status,
    bootcamp: {
      id: `bc-${id}`,
      divisionId: 'div-1',
      title: `Bootcamp ${id}`,
      status: bootcampStatus,
      attendanceWeight: 30,
      individualTaskWeight: 40,
      groupMilestoneWeight: 20,
      peerReviewWeight: 10,
    },
  });

  it('keeps only STUDENT/INDUCTED enrollments whose bootcamp is not COMPLETED or ARCHIVED', () => {
    const enrollments: Enrollment[] = [
      makeEnrollment('1', 'STUDENT', 'ACTIVE'),
      makeEnrollment('2', 'INDUCTED', 'ACTIVE'),
      makeEnrollment('3', 'STUDENT', 'COMPLETED'),
      makeEnrollment('4', 'INDUCTED', 'ARCHIVED'),
      makeEnrollment('5', 'APPLICANT', 'OPEN'),
      makeEnrollment('6', 'APPLICANT_REJECTED', 'ACTIVE'),
      makeEnrollment('7', 'DROPPED', 'ACTIVE'),
      makeEnrollment('8', 'NOT_INDUCTED', 'COMPLETED'),
    ];

    const result = filterActiveStudentEnrollments(enrollments);
    expect(result.map((e) => e.id)).toEqual(['1', '2']);
  });

  it('returns an empty array without leaking rejected/dropped/applicant enrollments when none are active', () => {
    const onlyInactive: Enrollment[] = [
      makeEnrollment('1', 'APPLICANT', 'OPEN'),
      makeEnrollment('2', 'APPLICANT_REJECTED', 'ACTIVE'),
      makeEnrollment('3', 'DROPPED', 'ACTIVE'),
      makeEnrollment('4', 'STUDENT', 'ARCHIVED'),
      makeEnrollment('5', 'INDUCTED', 'COMPLETED'),
    ];

    expect(filterActiveStudentEnrollments(onlyInactive)).toEqual([]);
  });

  it('filters Guest catalogue to only OPEN bootcamps', () => {
    const catalogue: Bootcamp[] = [
      { id: 'b-draft', divisionId: 'd-1', title: 'Draft', status: 'DRAFT', attendanceWeight: 25, individualTaskWeight: 25, groupMilestoneWeight: 25, peerReviewWeight: 25 },
      { id: 'b-open', divisionId: 'd-1', title: 'Open', status: 'OPEN', attendanceWeight: 25, individualTaskWeight: 25, groupMilestoneWeight: 25, peerReviewWeight: 25 },
      { id: 'b-screen', divisionId: 'd-1', title: 'Screening', status: 'SCREENING', attendanceWeight: 25, individualTaskWeight: 25, groupMilestoneWeight: 25, peerReviewWeight: 25 },
      { id: 'b-active', divisionId: 'd-1', title: 'Active', status: 'ACTIVE', attendanceWeight: 25, individualTaskWeight: 25, groupMilestoneWeight: 25, peerReviewWeight: 25 },
      { id: 'b-comp', divisionId: 'd-1', title: 'Completed', status: 'COMPLETED', attendanceWeight: 25, individualTaskWeight: 25, groupMilestoneWeight: 25, peerReviewWeight: 25 },
      { id: 'b-arch', divisionId: 'd-1', title: 'Archived', status: 'ARCHIVED', attendanceWeight: 25, individualTaskWeight: 25, groupMilestoneWeight: 25, peerReviewWeight: 25 },
    ];

    expect(filterOpenGuestBootcamps(catalogue).map((b) => b.id)).toEqual(['b-open']);
  });

  it('normalizes @telegramUsername into safe https://t.me/ URLs', () => {
    expect(buildTelegramUrl('@alice_dev')).toBe('https://t.me/alice_dev');
    expect(buildTelegramUrl('bob_sec')).toBe('https://t.me/bob_sec');
    expect(buildTelegramUrl('  @@charlie  ')).toBe('https://t.me/charlie');
    expect(buildTelegramUrl('')).toBeNull();
    expect(buildTelegramUrl(null)).toBeNull();
  });

  it('merges pending DIVISION_ADMIN selection when saving roles without clicking Add first', () => {
    const existing = [{ role: 'GUEST', scopeType: 'GLOBAL', scopeId: null }];

    expect(getRequiredScopeType('DIVISION_ADMIN')).toBe('DIVISION');
    expect(getRequiredScopeType('INSTRUCTOR')).toBe('BOOTCAMP');
    expect(getRequiredScopeType('SUPER_ADMIN')).toBe('GLOBAL');

    const missingTarget = mergePendingRoleAssignment(existing, 'DIVISION_ADMIN', '');
    expect(missingTarget.added).toBe(false);
    expect(missingTarget.error).toMatch(/target division/i);
    expect(missingTarget.assignments).toEqual(existing);

    const merged = mergePendingRoleAssignment(existing, 'DIVISION_ADMIN', 'div-cyber');
    expect(merged.error).toBeUndefined();
    expect(merged.added).toBe(true);
    expect(merged.assignments).toEqual([
      { role: 'GUEST', scopeType: 'GLOBAL', scopeId: null },
      { role: 'DIVISION_ADMIN', scopeType: 'DIVISION', scopeId: 'div-cyber' },
    ]);

    const duplicate = mergePendingRoleAssignment(merged.assignments, 'DIVISION_ADMIN', 'div-cyber');
    expect(duplicate.added).toBe(false);
    expect(duplicate.error).toBeUndefined();
    expect(duplicate.assignments).toEqual(merged.assignments);

    const noDraft = mergePendingRoleAssignment(existing, '', '');
    expect(noDraft.added).toBe(false);
    expect(noDraft.assignments).toEqual(existing);
  });
});
