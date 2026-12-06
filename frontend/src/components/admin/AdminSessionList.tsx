import React, { useState } from 'react';
import {
  Calendar,
  Clock,
  MapPin,
  UserCheck,
  CheckCircle2,
  XCircle,
  Ban,
  Users,
  Loader2,
  AlertCircle,
  AlertTriangle,
} from 'lucide-react';
import { toast } from 'sonner';
import { sessionsService } from '@/services/sessions.service';
import { attendanceService } from '@/services/attendance.service';
import {
  sanitizeApiErrorMessage,
  formatSessionDate,
  formatSessionTimeRange,
  findOverlappingSessions,
} from '@/utils/sessionForm';
import type { AttendanceRecord, Session } from '@/types';
import { StatusBadge } from '@/components/common/StatusBadge';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Modal } from '@/components/ui/modal';
import { Skeleton } from '@/components/ui/skeleton';

interface AdminSessionListProps {
  sessions: Session[];
  allSessions?: Session[];
  onRefresh: () => Promise<void> | void;
  showBootcamp?: boolean;
  showCancel?: boolean;
}

export function AdminSessionList({
  sessions,
  allSessions,
  onRefresh,
  showBootcamp = true,
  showCancel = false,
}: AdminSessionListProps) {
  const overlapPool = allSessions ?? sessions;
  const [processingId, setProcessingId] = useState<string | null>(null);
  const [rejectingId, setRejectingId] = useState<string | null>(null);
  const [rejectionNote, setRejectionNote] = useState('');

  // Attendance Roster Drawer/Modal state
  const [rosterSession, setRosterSession] = useState<Session | null>(null);
  const [rosterRecords, setRosterRecords] = useState<AttendanceRecord[]>([]);
  const [loadingRoster, setLoadingRoster] = useState(false);

  const handleApprove = async (sess: Session) => {
    if (processingId) return;
    setProcessingId(sess.id);
    try {
      await sessionsService.approveSession(sess.id);
      toast.success(`Session "${sess.title}" approved`);
      await onRefresh();
    } catch (err) {
      toast.error(sanitizeApiErrorMessage(err, 'Failed to approve session'));
    } finally {
      setProcessingId(null);
    }
  };

  const openInlineReject = (sess: Session) => {
    setRejectingId(sess.id);
    setRejectionNote('');
  };

  const cancelInlineReject = () => {
    setRejectingId(null);
    setRejectionNote('');
  };

  const handleConfirmReject = async (sess: Session) => {
    if (processingId) return;
    setProcessingId(sess.id);
    try {
      const trimmed = rejectionNote.trim();
      await sessionsService.rejectSession(sess.id, trimmed || undefined);
      toast.success(`Session "${sess.title}" rejected`);
      setRejectingId(null);
      setRejectionNote('');
      await onRefresh();
    } catch (err) {
      toast.error(sanitizeApiErrorMessage(err, 'Failed to reject session'));
    } finally {
      setProcessingId(null);
    }
  };

  const handleCancelSession = async (sess: Session) => {
    if (processingId) return;
    if (!confirm(`Cancel approved session "${sess.title}"?`)) return;
    setProcessingId(sess.id);
    try {
      await sessionsService.cancelSession(sess.id);
      toast.success(`Session "${sess.title}" cancelled`);
      await onRefresh();
    } catch (err) {
      toast.error(sanitizeApiErrorMessage(err, 'Failed to cancel session'));
    } finally {
      setProcessingId(null);
    }
  };

  const openAttendanceRoster = async (sess: Session) => {
    setRosterSession(sess);
    setRosterRecords([]);
    setLoadingRoster(true);
    try {
      const records = await attendanceService.getSessionAttendance(sess.id);
      setRosterRecords(records);
    } catch (err) {
      toast.error(sanitizeApiErrorMessage(err, 'Failed to load attendance roster'));
    } finally {
      setLoadingRoster(false);
    }
  };

  const rosterCounts = {
    present: rosterRecords.filter((r) => r.status?.toUpperCase() === 'PRESENT').length,
    late: rosterRecords.filter((r) => r.status?.toUpperCase() === 'LATE').length,
    absent: rosterRecords.filter((r) => r.status?.toUpperCase() === 'ABSENT').length,
    excused: rosterRecords.filter((r) => r.status?.toUpperCase() === 'EXCUSED').length,
  };

  return (
    <>
      <div className="space-y-3">
        {sessions.map((sess) => {
          const statusUpper = String(sess.status || '').toUpperCase();
          const isPending = statusUpper === 'PENDING';
          const isApproved = statusUpper === 'APPROVED';
          const isCompleted = statusUpper === 'COMPLETED';
          const isRejected = statusUpper === 'REJECTED';
          const isRejectingThis = rejectingId === sess.id;
          const bootcampLabel = sess.bootcamp?.title || sess.bootcamp?.name;
          const overlappingSessions = isPending
            ? findOverlappingSessions(sess, overlapPool)
            : [];

          return (
            <Card key={sess.id}>
              <CardContent className="p-4 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                  <div className="space-y-1.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-sm text-[var(--foreground)]">
                        {sess.title}
                      </span>
                      <StatusBadge status={sess.status} />
                      {overlappingSessions.length > 0 && (
                        <span className="inline-flex items-center gap-1 rounded-md bg-amber-500/15 px-2 py-0.5 text-[11px] font-semibold text-amber-700 dark:text-amber-300">
                          <AlertTriangle className="h-3 w-3 shrink-0" />
                          Schedule conflict
                        </span>
                      )}
                      {showBootcamp && bootcampLabel && (
                        <span className="rounded-md bg-[var(--accent)] px-2 py-0.5 text-[11px] font-medium text-[var(--accent-foreground)]">
                          {bootcampLabel}
                        </span>
                      )}
                    </div>

                    {sess.description && (
                      <p className="text-xs text-[var(--muted-foreground)] line-clamp-2">
                        {sess.description}
                      </p>
                    )}

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[var(--muted-foreground)] pt-0.5">
                      <span className="inline-flex items-center gap-1">
                        <UserCheck className="h-3.5 w-3.5" />
                        {sess.instructor?.fullName || 'Instructor'}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Calendar className="h-3.5 w-3.5" />
                        {formatSessionDate(sess.startTime, sess.date)}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Clock className="h-3.5 w-3.5" />
                        {formatSessionTimeRange(sess.startTime, sess.endTime) || 'TBA'}
                      </span>
                      {sess.location && (
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="h-3.5 w-3.5" />
                          {sess.location}
                        </span>
                      )}
                    </div>

                    {overlappingSessions.length > 0 && (
                      <div className="mt-2 inline-flex items-start gap-1.5 rounded-md bg-amber-500/10 px-2.5 py-1.5 text-xs text-amber-700 dark:text-amber-300">
                        <AlertTriangle className="h-3.5 w-3.5 mt-0.5 shrink-0" />
                        <span>
                          <strong>Overlaps with:</strong>{' '}
                          {overlappingSessions
                            .map((conflict) => {
                              const timeRange = formatSessionTimeRange(
                                conflict.startTime,
                                conflict.endTime
                              );
                              return `"${conflict.title}" (${String(conflict.status || '').toUpperCase()}${
                                timeRange ? `, ${timeRange}` : ''
                              })`;
                            })
                            .join('; ')}
                        </span>
                      </div>
                    )}

                    {isRejected && sess.rejectionNote && (
                      <div className="mt-2 inline-flex items-start gap-1.5 rounded-md bg-red-500/10 px-2.5 py-1.5 text-xs text-red-600 dark:text-red-400">
                        <AlertCircle className="h-3.5 w-3.5 mt-0.5 shrink-0" />
                        <span>
                          <strong>Rejection note:</strong> {sess.rejectionNote}
                        </span>
                      </div>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {isPending && (
                      <>
                        <Button
                          size="sm"
                          disabled={processingId !== null}
                          className="h-8 text-xs bg-green-600 hover:bg-green-700 text-white"
                          onClick={() => handleApprove(sess)}
                        >
                          {processingId === sess.id ? (
                            <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <CheckCircle2 className="mr-1.5 h-3.5 w-3.5" />
                          )}
                          Approve
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          disabled={processingId !== null}
                          className="h-8 text-xs text-red-600 hover:text-red-700 hover:bg-red-500/10"
                          onClick={() =>
                            isRejectingThis ? cancelInlineReject() : openInlineReject(sess)
                          }
                        >
                          <XCircle className="mr-1.5 h-3.5 w-3.5" />
                          Reject
                        </Button>
                      </>
                    )}

                    {(isApproved || isCompleted) && (
                      <Button
                        variant="outline"
                        size="sm"
                        className="h-8 text-xs"
                        onClick={() => openAttendanceRoster(sess)}
                      >
                        <Users className="mr-1.5 h-3.5 w-3.5" />
                        Attendance Roster
                      </Button>
                    )}

                    {showCancel && isApproved && (
                      <Button
                        variant="ghost"
                        size="sm"
                        disabled={processingId !== null}
                        className="h-8 text-xs text-red-600 hover:text-red-700 hover:bg-red-500/10"
                        onClick={() => handleCancelSession(sess)}
                      >
                        {processingId === sess.id ? (
                          <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Ban className="mr-1.5 h-3.5 w-3.5" />
                        )}
                        Cancel
                      </Button>
                    )}
                  </div>
                </div>

                {/* Inline optional rejection reason popover/bar */}
                {isPending && isRejectingThis && (
                  <div className="rounded-lg border border-[var(--border)] bg-[var(--muted)]/40 p-3 flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                    <Input
                      placeholder="Optional rejection reason for the instructor..."
                      value={rejectionNote}
                      onChange={(e) => setRejectionNote(e.target.value)}
                      disabled={processingId !== null}
                      className="h-8 text-xs flex-1"
                    />
                    <div className="flex items-center gap-2 shrink-0">
                      <Button
                        size="sm"
                        variant="destructive"
                        disabled={processingId !== null}
                        className="h-8 text-xs"
                        onClick={() => handleConfirmReject(sess)}
                      >
                        {processingId === sess.id && (
                          <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                        )}
                        Confirm Reject
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        disabled={processingId !== null}
                        className="h-8 text-xs"
                        onClick={cancelInlineReject}
                      >
                        Cancel
                      </Button>
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>
          );
        })}
      </div>

      {/* Attendance Roster Modal */}
      <Modal
        isOpen={Boolean(rosterSession)}
        onClose={() => setRosterSession(null)}
        title={rosterSession ? `Attendance Roster — ${rosterSession.title}` : 'Attendance Roster'}
        subtitle={
          rosterSession
            ? `${formatSessionDate(rosterSession.startTime, rosterSession.date)} • ${
                formatSessionTimeRange(rosterSession.startTime, rosterSession.endTime) || 'TBA'
              }`
            : undefined
        }
        size="lg"
      >
        {loadingRoster ? (
          <div className="space-y-2">
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-full" />
          </div>
        ) : (
          <div className="space-y-4">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
              <div className="rounded-lg border border-[var(--border)] bg-[var(--muted)]/40 px-3 py-2">
                <span className="text-[var(--muted-foreground)]">Present</span>
                <p className="text-sm font-bold text-[var(--foreground)]">{rosterCounts.present}</p>
              </div>
              <div className="rounded-lg border border-[var(--border)] bg-[var(--muted)]/40 px-3 py-2">
                <span className="text-[var(--muted-foreground)]">Late</span>
                <p className="text-sm font-bold text-[var(--foreground)]">{rosterCounts.late}</p>
              </div>
              <div className="rounded-lg border border-[var(--border)] bg-[var(--muted)]/40 px-3 py-2">
                <span className="text-[var(--muted-foreground)]">Absent</span>
                <p className="text-sm font-bold text-[var(--foreground)]">{rosterCounts.absent}</p>
              </div>
              <div className="rounded-lg border border-[var(--border)] bg-[var(--muted)]/40 px-3 py-2">
                <span className="text-[var(--muted-foreground)]">Excused</span>
                <p className="text-sm font-bold text-[var(--foreground)]">{rosterCounts.excused}</p>
              </div>
            </div>

            {rosterRecords.length === 0 ? (
              <div className="py-8 text-center text-xs text-[var(--muted-foreground)]">
                No attendance records logged for this session yet.
              </div>
            ) : (
              <div className="rounded-lg border border-[var(--border)] overflow-hidden">
                <table className="w-full text-xs">
                  <thead className="bg-[var(--muted)] border-b border-[var(--border)] text-[var(--muted-foreground)]">
                    <tr>
                      <th className="px-3 py-2.5 text-left font-semibold">Student</th>
                      <th className="px-3 py-2.5 text-left font-semibold">University ID</th>
                      <th className="px-3 py-2.5 text-left font-semibold">Status</th>
                      <th className="px-3 py-2.5 text-left font-semibold">Note</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border)] bg-[var(--card)]">
                    {rosterRecords.map((rec) => (
                      <tr key={rec.id}>
                        <td className="px-3 py-2.5">
                          <p className="font-medium text-[var(--foreground)]">
                            {rec.user?.fullName || 'Student'}
                          </p>
                          <p className="text-[11px] text-[var(--muted-foreground)]">
                            {rec.user?.email}
                          </p>
                        </td>
                        <td className="px-3 py-2.5 font-mono text-[var(--muted-foreground)]">
                          {rec.user?.universityId || '—'}
                        </td>
                        <td className="px-3 py-2.5">
                          <StatusBadge status={rec.status} />
                        </td>
                        <td className="px-3 py-2.5 text-[var(--muted-foreground)]">
                          {rec.overrideNote || '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </Modal>
    </>
  );
}
