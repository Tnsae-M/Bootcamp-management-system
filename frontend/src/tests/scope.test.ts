import { describe, it, expect } from 'vitest';
import { filterInstructorBootcamps } from '../utils/scope';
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
