import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  Award,
  CheckCircle2,
  Loader2,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  inductionService,
  type InductionDecisionValue,
  type InductionLeaderboardEntry,
} from '@/services/index';
import { sanitizeApiErrorMessage } from '@/utils/sessionForm';
import type { Bootcamp } from '@/types';
import { StatusBadge } from '@/components/common/StatusBadge';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { EmptyState } from '@/components/ui/empty-state';
import { Skeleton } from '@/components/ui/skeleton';

const INDUCTION_CUTOFF_THRESHOLD = 75;

const COHORT_STATUS_PRIORITY: Record<string, number> = {
  COMPLETED: 0,
  ACTIVE: 1,
  SCREENING: 2,
  OPEN: 3,
  DRAFT: 4,
  ARCHIVED: 5,
};

/**
 * Orders Bootcamps for Induction Review, prioritizing COMPLETED cohorts first,
 * followed by ACTIVE cohorts, then remaining lifecycle states.
 */
export function prioritizeInductionBootcamps(bootcamps: Bootcamp[]): Bootcamp[] {
  return [...bootcamps].sort((a, b) => {
    const rankA = COHORT_STATUS_PRIORITY[String(a.status || '').toUpperCase()] ?? 99;
    const rankB = COHORT_STATUS_PRIORITY[String(b.status || '').toUpperCase()] ?? 99;
    return rankA - rankB;
  });
}

function buildInitialNotes(entries: InductionLeaderboardEntry[]): Record<string, string> {
  const map: Record<string, string> = {};
  for (const entry of entries) {
    if (entry.inductionDecision?.overrideNote) {
      map[entry.enrollmentId] = entry.inductionDecision.overrideNote;
    }
  }
  return map;
}

export interface AdminInductionPanelProps {
  bootcamp: Bootcamp;
  /** Optional preloaded entries (useful for SSR tests or initial hydration). */
  initialEntries?: InductionLeaderboardEntry[];
}

export function AdminInductionPanel({ bootcamp, initialEntries }: AdminInductionPanelProps) {
  const [entries, setEntries] = useState<InductionLeaderboardEntry[]>(initialEntries ?? []);
  const [loading, setLoading] = useState<boolean>(initialEntries === undefined);
  const [notesByEnrollment, setNotesByEnrollment] = useState<Record<string, string>>(() =>
    buildInitialNotes(initialEntries ?? [])
  );
  const [submittingEnrollmentId, setSubmittingEnrollmentId] = useState<string | null>(null);

  const isCompletedBootcamp = String(bootcamp.status || '').toUpperCase() === 'COMPLETED';

  const loadLeaderboard = async (bootcampId: string) => {
    setLoading(true);
    try {
      const data = await inductionService.getLeaderboard(bootcampId);
      setEntries(data);
      setNotesByEnrollment((prev) => ({
        ...buildInitialNotes(data),
        ...prev,
      }));
    } catch (err) {
      toast.error(sanitizeApiErrorMessage(err, 'Failed to load Induction leaderboard'));
      setEntries([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (initialEntries !== undefined) {
      setEntries(initialEntries);
      setNotesByEnrollment(buildInitialNotes(initialEntries));
      setLoading(false);
      return;
    }
    if (bootcamp?.id) {
      loadLeaderboard(bootcamp.id);
    }
  }, [bootcamp?.id, initialEntries]);

  const handleDecision = async (
    entry: InductionLeaderboardEntry,
    decision: InductionDecisionValue
  ) => {
    if (!isCompletedBootcamp || submittingEnrollmentId) return;
    setSubmittingEnrollmentId(entry.enrollmentId);
    const trimmedNote = notesByEnrollment[entry.enrollmentId]?.trim() || undefined;
    try {
      await inductionService.recordDecision({
        enrollmentId: entry.enrollmentId,
        decision,
        overrideNote: trimmedNote,
      });
      toast.success(
        decision === 'INDUCTED'
          ? `${entry.fullName} inducted as Division Member`
          : `${entry.fullName} marked Not Inducted`
      );
      await loadLeaderboard(bootcamp.id);
    } catch (err) {
      toast.error(sanitizeApiErrorMessage(err, 'Failed to record Induction Decision'));
    } finally {
      setSubmittingEnrollmentId(null);
    }
  };

  return (
    <div className="space-y-4">
      {/* Weights & ADR-0008 Recommendation Guidance Bar */}
      <Card>
        <CardContent className="p-4 flex flex-col md:flex-row md:items-center justify-between gap-3 text-xs">
          <div className="flex flex-wrap items-center gap-2 text-[var(--muted-foreground)]">
            <Award className="h-4 w-4 text-amber-500 shrink-0" />
            <span className="font-semibold text-[var(--foreground)]">Signal Weights:</span>
            <span>Attendance {bootcamp.attendanceWeight}%</span>
            <span>•</span>
            <span>Individual {bootcamp.individualTaskWeight}%</span>
            <span>•</span>
            <span>Milestone {bootcamp.groupMilestoneWeight}%</span>
            <span>•</span>
            <span>Peer Review {bootcamp.peerReviewWeight}%</span>
          </div>
          <span className="text-[11px] text-[var(--muted-foreground)]">
            {INDUCTION_CUTOFF_THRESHOLD}%+ Weighted Score is recommended only — Division Admin holds final authority.
          </span>
        </CardContent>
      </Card>

      {!isCompletedBootcamp && (
        <div className="flex items-start gap-2.5 rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-xs text-amber-700 dark:text-amber-300">
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
          <span>
            This Bootcamp is currently <strong>{bootcamp.status}</strong>. Induction Decisions can be recorded once the Bootcamp reaches <strong>COMPLETED</strong> status.
          </span>
        </div>
      )}

      {loading ? (
        <div className="space-y-2">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-14 w-full" />
          ))}
        </div>
      ) : entries.length === 0 ? (
        <EmptyState
          icon={<Award className="h-10 w-10" />}
          title="No Students to Evaluate"
          description="Enrolled Students for this Bootcamp will appear on the Induction leaderboard once admitted."
        />
      ) : (
        <div className="rounded-lg border border-[var(--border)] overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-[var(--muted)] border-b border-[var(--border)] text-[var(--muted-foreground)]">
              <tr>
                <th className="px-3 py-3 text-left font-semibold">Rank</th>
                <th className="px-3 py-3 text-left font-semibold">Student</th>
                <th className="px-3 py-3 text-right font-semibold">Attendance</th>
                <th className="px-3 py-3 text-right font-semibold">Individual</th>
                <th className="px-3 py-3 text-right font-semibold">Milestone</th>
                <th className="px-3 py-3 text-right font-semibold">Peer Review</th>
                <th className="px-3 py-3 text-right font-semibold">Weighted Score</th>
                <th className="px-3 py-3 text-left font-semibold">Recommendation</th>
                <th className="px-3 py-3 text-left font-semibold">Status & Decision</th>
                <th className="px-3 py-3 text-right font-semibold">Review & Override</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border)] bg-[var(--card)]">
              {entries.map((entry) => {
                const isRecommended =
                  entry.recommendation === 'RECOMMENDED_PASS' ||
                  entry.computedScore >= INDUCTION_CUTOFF_THRESHOLD;
                const isSubmitting = submittingEnrollmentId === entry.enrollmentId;
                const noteValue =
                  notesByEnrollment[entry.enrollmentId] ??
                  entry.inductionDecision?.overrideNote ??
                  '';

                return (
                  <tr
                    key={entry.enrollmentId || entry.userId}
                    className="hover:bg-[var(--accent)]/40 transition-colors align-top"
                  >
                    <td className="px-3 py-3 font-mono font-semibold text-[var(--muted-foreground)]">
                      #{entry.rank}
                    </td>
                    <td className="px-3 py-3">
                      <p className="font-semibold text-[var(--foreground)]">{entry.fullName}</p>
                    </td>
                    <td className="px-3 py-3 text-right font-mono text-[var(--foreground)]">
                      {Math.round(entry.signals.attendanceRate)}%
                    </td>
                    <td className="px-3 py-3 text-right font-mono text-[var(--foreground)]">
                      {Math.round(entry.signals.avgIndividualScore)}%
                    </td>
                    <td className="px-3 py-3 text-right font-mono text-[var(--foreground)]">
                      {Math.round(entry.signals.avgMilestoneScore)}%
                    </td>
                    <td className="px-3 py-3 text-right font-mono text-[var(--foreground)]">
                      {Number(entry.signals.avgPeerReviewScore).toFixed(1)}/5
                    </td>
                    <td className="px-3 py-3 text-right font-mono font-bold text-[var(--foreground)]">
                      {Number(entry.computedScore).toFixed(1)}%
                    </td>
                    <td className="px-3 py-3">
                      {isRecommended ? (
                        <Badge variant="success">
                          <CheckCircle2 className="h-3 w-3 shrink-0" />
                          <span>Recommended (&ge; 75%)</span>
                        </Badge>
                      ) : (
                        <Badge variant="warning">
                          <AlertCircle className="h-3 w-3 shrink-0" />
                          <span>Below 75%</span>
                        </Badge>
                      )}
                    </td>
                    <td className="px-3 py-3 space-y-1">
                      <StatusBadge status={entry.currentStatus || 'STUDENT'} />
                      {entry.inductionDecision?.overrideNote && (
                        <p className="text-[11px] text-[var(--muted-foreground)] italic max-w-[180px] truncate">
                          {entry.inductionDecision.overrideNote}
                        </p>
                      )}
                    </td>
                    <td className="px-3 py-3 text-right">
                      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-end gap-1.5">
                        <Input
                          type="text"
                          value={noteValue}
                          disabled={!isCompletedBootcamp || submittingEnrollmentId !== null}
                          onChange={(e) =>
                            setNotesByEnrollment((prev) => ({
                              ...prev,
                              [entry.enrollmentId]: e.target.value,
                            }))
                          }
                          placeholder="Optional override note"
                          aria-label={`Override note for ${entry.fullName}`}
                          className="h-7 w-40 text-xs"
                        />
                        <div className="flex items-center justify-end gap-1.5">
                          <Button
                            size="sm"
                            disabled={!isCompletedBootcamp || submittingEnrollmentId !== null}
                            onClick={() => handleDecision(entry, 'INDUCTED')}
                            className="h-7 px-2.5 text-xs bg-green-600 hover:bg-green-700 text-white"
                          >
                            {isSubmitting ? (
                              <Loader2 className="mr-1 h-3 w-3 animate-spin" />
                            ) : (
                              <ShieldCheck className="mr-1 h-3 w-3" />
                            )}
                            Induct
                          </Button>
                          <Button
                            variant="outline"
                            size="sm"
                            disabled={!isCompletedBootcamp || submittingEnrollmentId !== null}
                            onClick={() => handleDecision(entry, 'NOT_INDUCTED')}
                            className="h-7 px-2.5 text-xs text-red-600 hover:text-red-700 hover:bg-red-500/10"
                          >
                            {isSubmitting ? (
                              <Loader2 className="mr-1 h-3 w-3 animate-spin" />
                            ) : (
                              <XCircle className="mr-1 h-3 w-3" />
                            )}
                            Decline
                          </Button>
                        </div>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
