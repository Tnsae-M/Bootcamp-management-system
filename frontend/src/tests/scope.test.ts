import { describe, it, expect } from 'vitest';
import {
  filterInstructorBootcamps,
  filterAdminBootcamps,
  getAdminDivisionIds,
  canDivisionAdminManageAssignment,
} from '../utils/scope';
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
