import React, { useEffect, useRef, useState } from 'react';
import { useSearchParams, Link } from 'react-router-dom';
import {
  Calendar,
  MapPin,
  KeyRound,
  Loader2,
  Send,
  MessageSquare,
  Star,
  AlertCircle,
  ArrowLeft,
} from 'lucide-react';
import { toast } from 'sonner';
import { sessionsService } from '@/services/sessions.service';
import { attendanceService } from '@/services/attendance.service';
import { enrollmentsService } from '@/services/enrollments.service';
import { feedbackService } from '@/services/index';
import { Session, AttendanceRecord, Enrollment } from '@/types';
import { PageHeader } from '@/components/common/PageHeader';
import { StatusBadge } from '@/components/common/StatusBadge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { FormField } from '@/components/ui/form-field';
import { Modal } from '@/components/ui/modal';
import { EmptyState } from '@/components/ui/empty-state';
import { Skeleton } from '@/components/ui/skeleton';

export default function StudentSessions() {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialBootcampId = searchParams.get('bootcampId') || 'ALL';

  const [sessions, setSessions] = useState<Session[]>([]);
  const [enrollments, setEnrollments] = useState<Enrollment[]>([]);
  const [attendanceRecords, setAttendanceRecords] = useState<AttendanceRecord[]>([]);
  const [selectedBootcampId, setSelectedBootcampId] = useState<string>(initialBootcampId);
  const [loading, setLoading] = useState(true);

  // Session-Scoped Attendance PIN
  const [selectedPinSessionId, setSelectedPinSessionId] = useState<string>('');
  const [pinCode, setPinCode] = useState('');
  const [submittingPin, setSubmittingPin] = useState(false);
  const [pinError, setPinError] = useState<string | null>(null);
  const pinInputRef = useRef<HTMLInputElement>(null);

  // Feedback Modal
  const [feedbackModalOpen, setFeedbackModalOpen] = useState(false);
  const [selectedSession, setSelectedSession] = useState<Session | null>(null);
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');
  const [submittingFeedback, setSubmittingFeedback] = useState(false);

  useEffect(() => {
    const paramBootcamp = searchParams.get('bootcampId') || 'ALL';
    setSelectedBootcampId(paramBootcamp);
  }, [searchParams]);

  useEffect(() => {
    loadSessionsData();
  }, []);

  const loadSessionsData = async () => {
    setLoading(true);
    try {
      const [sessList, attList, enrList] = await Promise.all([
        sessionsService.getSessions().catch(() => []),
        attendanceService.getMyAttendance().catch(() => []),
        enrollmentsService.getMyEnrollments().catch(() => []),
      ]);
      setSessions(sessList);
      setAttendanceRecords(attList);
      setEnrollments(enrList);
    } catch {
      toast.error('Failed to load session schedule');
    } finally {
      setLoading(false);
    }
  };

  // Bootcamps available for filtering (derived from enrollments + sessions)
  const bootcampOptions = React.useMemo(() => {
    const map = new Map<string, string>();
    enrollments.forEach((enr) => {
      if (enr.bootcampId) {
        map.set(
          enr.bootcampId,
          enr.bootcamp?.title || enr.bootcamp?.name || enr.bootcampId
        );
      }
    });
    sessions.forEach((s) => {
      if (s.bootcampId && !map.has(s.bootcampId)) {
        map.set(s.bootcampId, s.bootcamp?.title || s.bootcampId);
      }
    });
    return Array.from(map.entries()).map(([id, title]) => ({ id, title }));
  }, [enrollments, sessions]);

  const filteredSessions = React.useMemo(() => {
    if (selectedBootcampId === 'ALL') return sessions;
    return sessions.filter((s) => s.bootcampId === selectedBootcampId);
  }, [sessions, selectedBootcampId]);

  // Approved sessions eligible for PIN check-in (preferring unchecked-in ones)
  const checkInSessions = React.useMemo(() => {
    return filteredSessions.filter((s) => {
      const status = s.status?.toUpperCase();
      return status === 'APPROVED';
    });
  }, [filteredSessions]);

  useEffect(() => {
    const attendedIds = new Set(attendanceRecords.map((r) => r.sessionId));
    const pendingSession = checkInSessions.find((s) => !attendedIds.has(s.id));
    if (pendingSession) {
      setSelectedPinSessionId(pendingSession.id);
    } else if (checkInSessions.length > 0) {
      setSelectedPinSessionId(checkInSessions[0].id);
    } else {
      setSelectedPinSessionId('');
    }
  }, [checkInSessions, attendanceRecords]);

  const handleBootcampFilterChange = (nextBootcampId: string) => {
    setSelectedBootcampId(nextBootcampId);
    if (nextBootcampId === 'ALL') {
      setSearchParams({});
    } else {
      setSearchParams({ bootcampId: nextBootcampId });
    }
  };

  const handlePinSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setPinError(null);

    if (!selectedPinSessionId) {
      setPinError('Please select an active session to check into');
      return;
    }

    const trimmed = pinCode.trim();
    if (!trimmed) {
      setPinError('Attendance PIN is required');
      return;
    }

    setSubmittingPin(true);
    try {
      await attendanceService.submitCode({
        sessionId: selectedPinSessionId,
        code: trimmed,
      });
      toast.success('Attendance verified and recorded!');
      setPinCode('');
      const updated = await attendanceService.getMyAttendance();
      setAttendanceRecords(updated);
    } catch (err: any) {
      const msg = err.response?.data?.message || 'Invalid or expired attendance PIN.';
      setPinError(msg);
      toast.error(msg);
    } finally {
      setSubmittingPin(false);
    }
  };

  const focusCheckInForSession = (sessionId: string) => {
    setSelectedPinSessionId(sessionId);
    setPinError(null);
    pinInputRef.current?.focus();
    pinInputRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };

  const openFeedback = (session: Session) => {
    setSelectedSession(session);
    setRating(5);
    setComment('');
    setFeedbackModalOpen(true);
  };

  const handleFeedbackSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedSession) return;

    setSubmittingFeedback(true);
    try {
      await feedbackService.submitFeedback(selectedSession.id, { rating, comment });
      toast.success('Feedback submitted! Thank you.');
      setFeedbackModalOpen(false);
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Failed to submit feedback');
    } finally {
      setSubmittingFeedback(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Sessions & Attendance"
        description="View scheduled lectures, lab workshops, and verify your physical/online presence"
        action={
          <Link
            to="/dashboard/student/bootcamps"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--muted-foreground)] hover:text-[var(--foreground)]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            My Bootcamps
          </Link>
        }
      />

      {/* Session-Scoped Attendance PIN Card */}
      <Card className="border-[var(--border)] shadow-xs">
        <CardHeader className="pb-3">
          <div className="flex items-center gap-2">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[var(--accent)] text-[var(--accent-foreground)]">
              <KeyRound className="h-5 w-5" />
            </div>
            <div>
              <CardTitle className="text-base font-bold">Attendance PIN Verification</CardTitle>
              <CardDescription className="text-xs text-[var(--muted-foreground)]">
                Select the active session and enter the PIN shared by your instructor
              </CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          {checkInSessions.length === 0 ? (
            <p className="text-xs text-[var(--muted-foreground)]">
              No active approved sessions available for PIN check-in in this view.
            </p>
          ) : (
            <form onSubmit={handlePinSubmit} className="space-y-3 max-w-2xl">
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                <select
                  aria-label="Target Session"
                  value={selectedPinSessionId}
                  onChange={(e) => {
                    setSelectedPinSessionId(e.target.value);
                    if (pinError) setPinError(null);
                  }}
                  disabled={submittingPin}
                  className="sm:col-span-6 rounded-lg border border-[var(--border)] bg-[var(--background)] px-3 py-2 text-xs text-[var(--foreground)] h-10"
                >
                  {checkInSessions.map((sess) => {
                    const alreadyChecked = attendanceRecords.some((r) => r.sessionId === sess.id);
                    return (
                      <option key={sess.id} value={sess.id}>
                        {sess.title}
                        {sess.bootcamp?.title ? ` — ${sess.bootcamp.title}` : ''}
                        {alreadyChecked ? ' (Checked In)' : ''}
                      </option>
                    );
                  })}
                </select>
                <Input
                  ref={pinInputRef}
                  placeholder="e.g. 749201"
                  value={pinCode}
                  onChange={(e) => {
                    setPinCode(e.target.value);
                    if (pinError) setPinError(null);
                  }}
                  maxLength={10}
                  className="sm:col-span-3 font-mono text-center tracking-widest uppercase font-bold text-base h-10"
                  disabled={submittingPin}
                />
                <Button type="submit" disabled={submittingPin} className="sm:col-span-3 h-10 shrink-0">
                  {submittingPin ? (
                    <>
                      <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
                      Verifying...
                    </>
                  ) : (
                    <>
                      <Send className="mr-1.5 h-4 w-4" />
                      Check In
                    </>
                  )}
                </Button>
              </div>
              {pinError && (
                <div className="flex items-center gap-2 text-xs text-red-600 dark:text-red-400">
                  <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                  <span>{pinError}</span>
                </div>
              )}
            </form>
          )}
        </CardContent>
      </Card>

      {/* Bootcamp Filter + Sessions List */}
      <div className="space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <h2 className="text-lg font-bold text-[var(--foreground)]">Cohort Sessions</h2>

          {bootcampOptions.length > 0 && (
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold text-[var(--muted-foreground)]">Bootcamp:</span>
              <select
                aria-label="Filter by Bootcamp"
                value={selectedBootcampId}
                onChange={(e) => handleBootcampFilterChange(e.target.value)}
                className="rounded-lg border border-[var(--border)] bg-[var(--card)] px-3 py-1.5 text-xs text-[var(--foreground)]"
              >
                <option value="ALL">All My Bootcamps</option>
                {bootcampOptions.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.title}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>

        {loading ? (
          <div className="space-y-3">
            {Array.from({ length: 4 }).map((_, i) => (
              <Card key={i} className="p-4 space-y-2">
                <Skeleton className="h-5 w-1/3" />
                <Skeleton className="h-4 w-1/4" />
              </Card>
            ))}
          </div>
        ) : filteredSessions.length === 0 ? (
          <EmptyState
            icon={<Calendar className="h-10 w-10" />}
            title="No Sessions Scheduled"
            description="There are currently no sessions published for the selected bootcamp."
          />
        ) : (
          <div className="space-y-3">
            {filteredSessions.map((sess) => {
              const record = attendanceRecords.find((r) => r.sessionId === sess.id);
              const statusUpper = sess.status?.toUpperCase();
              const isCompleted = statusUpper === 'COMPLETED';
              const isApproved = statusUpper === 'APPROVED';

              return (
                <Card key={sess.id} className="border-[var(--border)] shadow-xs">
                  <CardContent className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-bold text-sm text-[var(--foreground)]">
                          {sess.title}
                        </span>
                        {sess.bootcamp?.title && (
                          <span className="rounded-md bg-[var(--muted)] px-2 py-0.5 text-[10px] font-medium text-[var(--muted-foreground)]">
                            {sess.bootcamp.title}
                          </span>
                        )}
                        <StatusBadge status={sess.status} />
                        {record && (
                          <StatusBadge status={record.status} className="text-[10px]" />
                        )}
                      </div>

                      {sess.description && (
                        <p className="text-xs text-[var(--muted-foreground)] line-clamp-1">
                          {sess.description}
                        </p>
                      )}

                      <div className="flex flex-wrap items-center gap-3 text-xs text-[var(--muted-foreground)] pt-1">
                        <div className="flex items-center gap-1">
                          <Calendar className="h-3.5 w-3.5" />
                          <span>
                            {sess.date
                              ? new Date(sess.date).toLocaleDateString()
                              : sess.startTime
                              ? new Date(sess.startTime).toLocaleDateString()
                              : 'TBA'}
                          </span>
                        </div>
                        {sess.location && (
                          <div className="flex items-center gap-1">
                            <MapPin className="h-3.5 w-3.5" />
                            <span>{sess.location}</span>
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 self-start sm:self-center">
                      {isApproved && !record && (
                        <Button
                          size="sm"
                          className="text-xs h-8"
                          onClick={() => focusCheckInForSession(sess.id)}
                        >
                          <KeyRound className="mr-1.5 h-3.5 w-3.5" />
                          Check In
                        </Button>
                      )}
                      {isCompleted && (
                        <Button
                          variant="outline"
                          size="sm"
                          className="text-xs h-8"
                          onClick={() => openFeedback(sess)}
                        >
                          <MessageSquare className="mr-1.5 h-3.5 w-3.5" />
                          Rate Session
                        </Button>
                      )}
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        )}
      </div>

      {/* Session Feedback Modal */}
      <Modal
        isOpen={feedbackModalOpen}
        onClose={() => setFeedbackModalOpen(false)}
        title="Session Feedback"
        subtitle={`Rate ${selectedSession?.title} to help instructors improve delivery`}
        size="md"
      >
        <form onSubmit={handleFeedbackSubmit} className="space-y-4">
          <FormField label="Quality Rating (1 to 5 Stars)" required>
            <div className="flex items-center gap-2 pt-1">
              {[1, 2, 3, 4, 5].map((star) => (
                <button
                  key={star}
                  type="button"
                  onClick={() => setRating(star)}
                  className="p-1 hover:scale-110 transition-transform"
                >
                  <Star
                    className={`h-6 w-6 ${
                      star <= rating ? 'fill-amber-400 text-amber-400' : 'text-[var(--muted-foreground)]'
                    }`}
                  />
                </button>
              ))}
              <span className="text-xs font-semibold ml-2 text-[var(--muted-foreground)]">
                {rating} / 5 Stars
              </span>
            </div>
          </FormField>

          <FormField label="Comments & Feedback (Optional)" hint="What went well? Any areas for clarification?">
            <Textarea
              rows={3}
              placeholder="Instructor explained concepts clearly, practical exercises were helpful..."
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              disabled={submittingFeedback}
            />
          </FormField>

          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setFeedbackModalOpen(false)}
              disabled={submittingFeedback}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={submittingFeedback}>
              {submittingFeedback ? (
                <>
                  <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
                  Submitting...
                </>
              ) : (
                'Submit Feedback'
              )}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
