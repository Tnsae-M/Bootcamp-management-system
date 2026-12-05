import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import apiClient from '../api/client';
import {
  inductionService,
  type InductionLeaderboardEntry,
} from '../services/index';
import {
  AdminInductionPanel,
  prioritizeInductionBootcamps,
} from '../components/admin/AdminInductionPanel';
import type { Bootcamp } from '../types';

vi.mock('../api/client', () => ({
  default: {
    get: vi.fn(),
    post: vi.fn(),
    put: vi.fn(),
    delete: vi.fn(),
  },
}));

const sampleBootcamp: Bootcamp = {
  id: 'bc-1',
  divisionId: 'div-1',
  title: 'Web Development Cohort 2026',
  status: 'COMPLETED',
  attendanceWeight: 20,
  individualTaskWeight: 40,
  groupMilestoneWeight: 30,
  peerReviewWeight: 10,
};

const sampleEntries: InductionLeaderboardEntry[] = [
  {
    enrollmentId: 'enr-1',
    userId: 'u-1',
    fullName: 'Hana Tesfaye',
    currentStatus: 'INDUCTED',
    inductionDecision: {
      id: 'dec-1',
      enrollmentId: 'enr-1',
      decision: 'INDUCTED',
      computedScoreAtDecision: 88.5,
      overrideNote: 'Strong capstone leadership',
    },
    computedScore: 88.5,
    rank: 1,
    recommendation: 'RECOMMENDED_PASS',
    signals: {
      attendanceRate: 95,
      avgIndividualScore: 85,
      avgMilestoneScore: 90,
      avgPeerReviewScore: 4.5,
    },
  },
  {
    enrollmentId: 'enr-2',
    userId: 'u-2',
    fullName: 'Dawit Bekele',
    currentStatus: 'STUDENT',
    inductionDecision: null,
    computedScore: 64.0,
    rank: 2,
    recommendation: 'RECOMMENDED_FAIL',
    signals: {
      attendanceRate: 70,
      avgIndividualScore: 60,
      avgMilestoneScore: 65,
      avgPeerReviewScore: 3.0,
    },
  },
];

describe('inductionService Seam', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('posts { enrollmentId, decision, overrideNote } to /induction/decide', async () => {
    (apiClient.post as ReturnType<typeof vi.fn>).mockResolvedValue({
      success: true,
      data: { id: 'dec-1' },
    });

    await inductionService.recordDecision({
      enrollmentId: 'enr-1',
      decision: 'INDUCTED',
      overrideNote: 'Exceptional capstone contribution',
    });

    expect(apiClient.post).toHaveBeenCalledWith('/induction/decide', {
      enrollmentId: 'enr-1',
      decision: 'INDUCTED',
      overrideNote: 'Exceptional capstone contribution',
    });
  });
});

describe('prioritizeInductionBootcamps Seam', () => {
  it('prioritizes COMPLETED cohorts first, then ACTIVE, then remaining statuses', () => {
    const bootcamps: Bootcamp[] = [
      { ...sampleBootcamp, id: 'bc-open', title: 'Open Cohort', status: 'OPEN' },
      { ...sampleBootcamp, id: 'bc-active', title: 'Active Cohort', status: 'ACTIVE' },
      { ...sampleBootcamp, id: 'bc-completed', title: 'Completed Cohort', status: 'COMPLETED' },
      { ...sampleBootcamp, id: 'bc-draft', title: 'Draft Cohort', status: 'DRAFT' },
    ];

    const sorted = prioritizeInductionBootcamps(bootcamps);
    expect(sorted.map((b) => b.id)).toEqual([
      'bc-completed',
      'bc-active',
      'bc-open',
      'bc-draft',
    ]);
  });
});

describe('AdminInductionPanel Seam', () => {
  it('renders 4-signal breakdown, weighted score, >=75% recommendation badge, status, and Induct/Decline controls', () => {
    const html = renderToStaticMarkup(
      <AdminInductionPanel
        bootcamp={sampleBootcamp}
        initialEntries={sampleEntries}
      />
    );

    expect(html).toContain('Hana Tesfaye');
    expect(html).toContain('Dawit Bekele');
    expect(html).toContain('88.5%');
    expect(html).toContain('64.0%');
    expect(html).toContain('95%');
    expect(html).toContain('4.5/5');
    expect(html).toContain('Recommended');
    expect(html).toContain('Below 75%');
    expect(html).toContain('Inducted');
    expect(html).toContain('Strong capstone leadership');
    expect(html).toContain('Induct');
    expect(html).toContain('Decline');
    expect(html).toContain('Optional override note');
  });

  it('shows preview notice and disables decision actions when bootcamp is not COMPLETED', () => {
    const activeBootcamp: Bootcamp = { ...sampleBootcamp, status: 'ACTIVE' };
    const html = renderToStaticMarkup(
      <AdminInductionPanel
        bootcamp={activeBootcamp}
        initialEntries={sampleEntries}
      />
    );

    expect(html).toContain('COMPLETED');
    expect(html).toMatch(/<button[^>]*disabled/);
  });
});
