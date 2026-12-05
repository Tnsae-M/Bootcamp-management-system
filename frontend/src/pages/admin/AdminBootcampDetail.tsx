import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  Award,
  BookOpen,
  Calendar,
  CalendarDays,
  CheckSquare,
  ClipboardList,
  ExternalLink,
  Layers,
  Loader2,
  UserCheck,
  UserX,
} from 'lucide-react';
import { toast } from 'sonner';
import { bootcampsService } from '@/services/bootcamps.service';
import { sessionsService } from '@/services/sessions.service';
import { enrollmentsService } from '@/services/enrollments.service';
import { tasksService } from '@/services/tasks.service';
import { sanitizeApiErrorMessage } from '@/utils/sessionForm';
import type { Bootcamp, Enrollment, Session, Task } from '@/types';
import { PageHeader } from '@/components/common/PageHeader';
import { StatusBadge } from '@/components/common/StatusBadge';
import { AdminSessionList } from '@/components/admin/AdminSessionList';
import { AdminInductionPanel } from '@/components/admin/AdminInductionPanel';
import { Card, CardContent, CardDescription, CardHeader } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { Skeleton } from '@/components/ui/skeleton';

type DetailTab = 'sessions' | 'enrollments' | 'tasks' | 'induction';

export default function AdminBootcampDetail() {
  const { bootcampId } = useParams<{ bootcampId: string }>();

  const [bootcamp, setBootcamp] = useState<Bootcamp | null>(null);
  const [sessions, setSessions] = useState<Session[]>([]);
  const [enrollments, setEnrollments] = useState<Enrollment[]>([]);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [activeTab, setActiveTab] = useState<DetailTab>('sessions');
  const [loading, setLoading] = useState(true);
  const [unavailable, setUnavailable] = useState(false);
  const [processingEnrollmentId, setProcessingEnrollmentId] = useState<string | null>(null);

  const loadBootcampDetail = async (id: string) => {
    setLoading(true);
    setUnavailable(false);
    try {
      const [bcData, sessList, enrList, taskList] = await Promise.all([
        bootcampsService.getBootcampById(id),
        sessionsService.getSessionsByBootcamp(id).catch(() => []),
        enrollmentsService.getBootcampEnrollments(id).catch(() => []),
        tasksService.getTasks(id).catch(() => []),
      ]);

      setBootcamp(bcData);
      setSessions(sessList);
      setEnrollments(enrList);
      setTasks(taskList);
    } catch (err) {
      toast.error(sanitizeApiErrorMessage(err, 'Failed to load Bootcamp details'));
      setUnavailable(true);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (bootcampId) {
      loadBootcampDetail(bootcampId);
    }
  }, [bootcampId]);

  const handleScreenApplicant = async (enr: Enrollment, decision: 'ACCEPT' | 'REJECT') => {
    if (!bootcampId || processingEnrollmentId) return;
    setProcessingEnrollmentId(enr.id);
    try {
      await enrollmentsService.screenApplicant(bootcampId, {
        enrollmentId: enr.id,
        decision,
      });
      toast.success(
        decision === 'ACCEPT'
          ? `${enr.user?.fullName || 'Applicant'} admitted as Student`
          : `${enr.user?.fullName || 'Applicant'} rejected`
      );
      const updated = await enrollmentsService.getBootcampEnrollments(bootcampId);
      setEnrollments(updated);
    } catch (err) {
      toast.error(sanitizeApiErrorMessage(err, 'Failed to screen applicant'));
    } finally {
      setProcessingEnrollmentId(null);
    }
  };

  const refreshSessions = async () => {
    if (!bootcampId) return;
    try {
      const sessList = await sessionsService.getSessionsByBootcamp(bootcampId);
      setSessions(sessList);
    } catch (err) {
      toast.error(sanitizeApiErrorMessage(err, 'Failed to refresh sessions'));
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <Link
          to="/dashboard/admin/bootcamps"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--muted-foreground)] hover:text-[var(--foreground)] transition-colors"
        >
          ← Back to Bootcamps
        </Link>
      </div>

      {loading ? (
        <div className="space-y-4">
          <Skeleton className="h-9 w-72" />
          <Skeleton className="h-40 w-full" />
          <Skeleton className="h-36 w-full" />
        </div>
      ) : unavailable || !bootcamp ? (
        <EmptyState
          icon={<BookOpen className="h-10 w-10" />}
          title="Bootcamp Not Found"
          description="This Bootcamp could not be loaded or you do not have access to manage it."
        />
      ) : (
        <>
          <PageHeader
            title={bootcamp.title || bootcamp.name || 'Bootcamp'}
            action={<StatusBadge status={bootcamp.status} />}
          />

          {/* Bootcamp Summary Header */}
          <Card>
            <CardHeader className="pb-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  {bootcamp.division?.name && (
                    <span className="inline-flex items-center gap-1 rounded-md bg-[var(--accent)] px-2.5 py-0.5 text-xs font-medium text-[var(--accent-foreground)]">
                      <Layers className="h-3 w-3" />
                      {bootcamp.division.name}
                    </span>
                  )}
                  {(bootcamp.startDate || bootcamp.endDate) && (
                    <span className="inline-flex items-center gap-1.5 text-xs text-[var(--muted-foreground)]">
                      <Calendar className="h-3.5 w-3.5" />
                      {bootcamp.startDate ? new Date(bootcamp.startDate).toLocaleDateString() : 'TBA'}
                      {' — '}
                      {bootcamp.endDate ? new Date(bootcamp.endDate).toLocaleDateString() : 'TBA'}
                    </span>
                  )}
                </div>
                <span className="inline-flex items-center gap-1.5 text-xs text-[var(--muted-foreground)]">
                  <Award className="h-3.5 w-3.5 text-amber-500" />
                  Weights: {bootcamp.attendanceWeight}% / {bootcamp.individualTaskWeight}% /{' '}
                  {bootcamp.groupMilestoneWeight}% / {bootcamp.peerReviewWeight}%
                </span>
              </div>

              {bootcamp.description && (
                <CardDescription className="text-xs text-[var(--muted-foreground)] pt-1">
                  {bootcamp.description}
                </CardDescription>
              )}
            </CardHeader>
          </Card>

          {/* Interior Tabs */}
          <div className="flex flex-wrap items-center gap-2 border-b border-[var(--border)] pb-3" role="tablist">
            <Button
              variant={activeTab === 'sessions' ? 'default' : 'ghost'}
              size="sm"
              role="tab"
              aria-selected={activeTab === 'sessions'}
              onClick={() => setActiveTab('sessions')}
              className="h-8 text-xs"
            >
              <CalendarDays className="mr-1.5 h-3.5 w-3.5" />
              Sessions ({sessions.length})
            </Button>
            <Button
              variant={activeTab === 'enrollments' ? 'default' : 'ghost'}
              size="sm"
              role="tab"
              aria-selected={activeTab === 'enrollments'}
              onClick={() => setActiveTab('enrollments')}
              className="h-8 text-xs"
            >
              <ClipboardList className="mr-1.5 h-3.5 w-3.5" />
              Enrollments ({enrollments.length})
            </Button>
            <Button
              variant={activeTab === 'tasks' ? 'default' : 'ghost'}
              size="sm"
              role="tab"
              aria-selected={activeTab === 'tasks'}
              onClick={() => setActiveTab('tasks')}
              className="h-8 text-xs"
            >
              <CheckSquare className="mr-1.5 h-3.5 w-3.5" />
              Tasks ({tasks.length})
            </Button>
            <Button
              variant={activeTab === 'induction' ? 'default' : 'ghost'}
              size="sm"
              role="tab"
              aria-selected={activeTab === 'induction'}
              onClick={() => setActiveTab('induction')}
              className="h-8 text-xs"
            >
              <Award className="mr-1.5 h-3.5 w-3.5" />
              Induction
            </Button>
          </div>

          {/* Sessions Tab */}
          {activeTab === 'sessions' && (
            sessions.length === 0 ? (
              <EmptyState
                icon={<CalendarDays className="h-10 w-10" />}
                title="No Sessions Scheduled"
                description="Instructor session proposals for this Bootcamp will appear here."
              />
            ) : (
              <AdminSessionList
                sessions={sessions}
                onRefresh={refreshSessions}
                showBootcamp={false}
                showCancel
              />
            )
          )}

          {/* Enrollments Tab */}
          {activeTab === 'enrollments' && (
            enrollments.length === 0 ? (
              <EmptyState
                icon={<ClipboardList className="h-10 w-10" />}
                title="No Enrollments Yet"
                description="Applications and enrolled students for this Bootcamp will appear here."
              />
            ) : (
              <div className="rounded-lg border border-[var(--border)] overflow-x-auto">
                <table className="w-full text-xs">
                  <thead className="bg-[var(--muted)] border-b border-[var(--border)] text-[var(--muted-foreground)]">
                    <tr>
                      <th className="px-4 py-3 text-left font-semibold">Candidate</th>
                      <th className="px-4 py-3 text-left font-semibold">University ID</th>
                      <th className="px-4 py-3 text-left font-semibold">Status</th>
                      <th className="px-4 py-3 text-left font-semibold">Motivation</th>
                      <th className="px-4 py-3 text-left font-semibold">Portfolio</th>
                      <th className="px-4 py-3 text-right font-semibold">Screening</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border)] bg-[var(--card)]">
                    {enrollments.map((enr) => (
                      <tr key={enr.id} className="hover:bg-[var(--accent)]/50 transition-colors">
                        <td className="px-4 py-3">
                          <p className="font-semibold text-[var(--foreground)]">
                            {enr.user?.fullName || 'Applicant'}
                          </p>
                          <p className="text-[11px] text-[var(--muted-foreground)]">
                            {enr.user?.email}
                          </p>
                        </td>
                        <td className="px-4 py-3 text-[var(--muted-foreground)] font-mono">
                          {enr.user?.universityId || '—'}
                        </td>
                        <td className="px-4 py-3">
                          <StatusBadge status={enr.status} />
                        </td>
                        <td className="px-4 py-3 text-[var(--muted-foreground)] italic max-w-xs truncate">
                          {enr.motivation || '—'}
                        </td>
                        <td className="px-4 py-3">
                          {enr.portfolioUrl ? (
                            <a
                              href={enr.portfolioUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-[var(--primary)] hover:underline"
                            >
                              <ExternalLink className="h-3 w-3" />
                              Link
                            </a>
                          ) : (
                            '—'
                          )}
                        </td>
                        <td className="px-4 py-3 text-right space-x-1.5">
                          {enr.status?.toUpperCase() === 'APPLICANT' ? (
                            <>
                              <Button
                                size="sm"
                                disabled={processingEnrollmentId !== null}
                                className="h-7 text-xs px-2.5 bg-green-600 hover:bg-green-700 text-white"
                                onClick={() => handleScreenApplicant(enr, 'ACCEPT')}
                              >
                                {processingEnrollmentId === enr.id ? (
                                  <Loader2 className="mr-1 h-3 w-3 animate-spin" />
                                ) : (
                                  <UserCheck className="mr-1 h-3 w-3" />
                                )}
                                Admit
                              </Button>
                              <Button
                                variant="outline"
                                size="sm"
                                disabled={processingEnrollmentId !== null}
                                className="h-7 text-xs px-2.5 text-red-600 hover:text-red-700 hover:bg-red-500/10"
                                onClick={() => handleScreenApplicant(enr, 'REJECT')}
                              >
                                {processingEnrollmentId === enr.id ? (
                                  <Loader2 className="mr-1 h-3 w-3 animate-spin" />
                                ) : (
                                  <UserX className="mr-1 h-3 w-3" />
                                )}
                                Reject
                              </Button>
                            </>
                          ) : (
                            <span className="text-[11px] font-medium text-[var(--muted-foreground)]">
                              Screened
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )
          )}

          {/* Tasks Tab */}
          {activeTab === 'tasks' && (
            tasks.length === 0 ? (
              <EmptyState
                icon={<CheckSquare className="h-10 w-10" />}
                title="No Tasks Assigned"
                description="Individual tasks and group milestone tasks created for this Bootcamp will appear here."
              />
            ) : (
              <div className="space-y-3">
                {tasks.map((task) => (
                  <Card key={task.id}>
                    <CardContent className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-semibold text-sm text-[var(--foreground)]">
                            {task.title}
                          </span>
                          <span className="rounded-md bg-[var(--accent)] px-2 py-0.5 text-[11px] font-medium text-[var(--accent-foreground)]">
                            {task.type === 'GROUP_MILESTONE'
                              ? `Group Milestone${task.milestoneNumber ? ` #${task.milestoneNumber}` : ''}`
                              : 'Individual Task'}
                          </span>
                          <span className="rounded-md bg-[var(--muted)] px-2 py-0.5 text-[11px] text-[var(--muted-foreground)]">
                            {task.submissionType}
                          </span>
                        </div>
                        {task.description && (
                          <p className="text-xs text-[var(--muted-foreground)] line-clamp-2">
                            {task.description}
                          </p>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-4 text-xs text-[var(--muted-foreground)] shrink-0">
                        <span>
                          Due:{' '}
                          <strong className="text-[var(--foreground)]">
                            {task.deadline ? new Date(task.deadline).toLocaleDateString() : 'TBA'}
                          </strong>
                        </span>
                        <span>
                          Max Score:{' '}
                          <strong className="text-[var(--foreground)]">{task.maxScore}</strong>
                        </span>
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
            )
          )}

          {/* Induction Tab */}
          {activeTab === 'induction' && <AdminInductionPanel bootcamp={bootcamp} />}
        </>
      )}
    </div>
  );
}
