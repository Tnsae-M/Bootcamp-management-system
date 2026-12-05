import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Layers,
  BookOpen,
  Users,
  ClipboardList,
  Plus,
  Activity,
  CalendarClock,
  UserCheck,
  UserX,
  Loader2,
  ArrowRight,
} from 'lucide-react';
import { toast } from 'sonner';
import { useAppSelector } from '@/app/hooks';
import { getAdminDivisionIds, filterAdminBootcamps } from '@/utils/scope';
import { formatSessionDate, formatSessionTimeRange } from '@/utils/sessionForm';
import { divisionsService } from '@/services/divisions.service';
import { bootcampsService } from '@/services/bootcamps.service';
import { usersService } from '@/services/users.service';
import { enrollmentsService } from '@/services/enrollments.service';
import { sessionsService } from '@/services/sessions.service';
import { auditService } from '@/services/index';
import { Division, Bootcamp, User, Enrollment, Session } from '@/types';
import { PageHeader } from '@/components/common/PageHeader';
import { StatGrid, StatItem } from '@/components/common/StatGrid';
import { StatusBadge } from '@/components/common/StatusBadge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';

export interface AdminDashboardServices {
  getDivisions: () => Promise<Division[]>;
  getBootcamps: (params?: { scope?: 'managed' }) => Promise<Bootcamp[]>;
  getUsers: () => Promise<User[]>;
  getActivities: (limit?: number) => Promise<any[]>;
  getSessions: () => Promise<Session[]>;
  getEnrollmentsByDivision: (divisionId: string, status?: string) => Promise<Enrollment[]>;
}

export interface AdminDashboardData {
  divisions: Division[];
  bootcamps: Bootcamp[];
  users: User[];
  activities: any[];
  applicants: Enrollment[];
  sessions: Session[];
}

const defaultServices: AdminDashboardServices = {
  getDivisions: () => divisionsService.getDivisions(),
  getBootcamps: (params) => bootcampsService.getBootcamps(params),
  getUsers: () => usersService.getUsers(),
  getActivities: (limit) => auditService.getActivities(limit),
  getSessions: () => sessionsService.getSessions(),
  getEnrollmentsByDivision: (divisionId, status) =>
    enrollmentsService.getEnrollmentsByDivision(divisionId, status),
};

export async function fetchAdminDashboardData({
  isSuperAdminActive,
  adminDivisionIds,
  services = defaultServices,
}: {
  isSuperAdminActive: boolean;
  adminDivisionIds: string[] | null;
  services?: AdminDashboardServices;
}): Promise<AdminDashboardData> {
  if (isSuperAdminActive) {
    const [divisions, bootcamps, users, activities] = await Promise.all([
      services.getDivisions().catch(() => []),
      services.getBootcamps({ scope: 'managed' }).catch(() => []),
      services.getUsers().catch(() => []),
      services.getActivities(5).catch(() => []),
    ]);

    return {
      divisions,
      bootcamps,
      users,
      activities,
      applicants: [],
      sessions: [],
    };
  }

  const divIds = adminDivisionIds || [];
  const [bootcamps, users, sessions, applicantGroups] = await Promise.all([
    services.getBootcamps({ scope: 'managed' }).catch(() => []),
    services.getUsers().catch(() => []),
    services.getSessions().catch(() => []),
    Promise.all(
      divIds.map((id) => services.getEnrollmentsByDivision(id, 'APPLICANT').catch(() => []))
    ),
  ]);

  const applicants = applicantGroups
    .flat()
    .sort((a, b) => {
      const timeA = a.appliedAt ? new Date(a.appliedAt).getTime() : 0;
      const timeB = b.appliedAt ? new Date(b.appliedAt).getTime() : 0;
      return timeB - timeA;
    });

  return {
    divisions: [],
    bootcamps,
    users,
    activities: [],
    applicants,
    sessions,
  };
}

export default function AdminDashboard() {
  const navigate = useNavigate();
  const { user: currentUser, activeRole } = useAppSelector((state) => state.auth);
  const adminDivisionIds = getAdminDivisionIds(currentUser, activeRole);
  const isSuperAdminActive = adminDivisionIds === null;

  const [divisions, setDivisions] = useState<Division[]>([]);
  const [bootcamps, setBootcamps] = useState<Bootcamp[]>([]);
  const [users, setUsers] = useState<User[]>([]);
  const [activities, setActivities] = useState<any[]>([]);
  const [applicants, setApplicants] = useState<Enrollment[]>([]);
  const [sessions, setSessions] = useState<Session[]>([]);
  const [loading, setLoading] = useState(true);
  const [processingId, setProcessingId] = useState<string | null>(null);

  const loadAdminMetrics = async () => {
    setLoading(true);
    try {
      const data = await fetchAdminDashboardData({
        isSuperAdminActive,
        adminDivisionIds,
      });
      setDivisions(data.divisions);
      setBootcamps(filterAdminBootcamps(data.bootcamps, currentUser, activeRole));
      setUsers(data.users);
      setActivities(data.activities);
      setApplicants(data.applicants);
      setSessions(data.sessions);
    } catch {
      toast.error('Failed to load administration metrics');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAdminMetrics();
  }, [activeRole]);

  const handleScreenApplicant = async (enr: Enrollment, decision: 'ACCEPT' | 'REJECT') => {
    if (!enr.bootcampId || processingId) return;
    setProcessingId(enr.id);
    try {
      await enrollmentsService.screenApplicant(enr.bootcampId, {
        enrollmentId: enr.id,
        decision,
      });
      toast.success(
        decision === 'ACCEPT'
          ? `${enr.user?.fullName || 'Applicant'} admitted as Student`
          : `${enr.user?.fullName || 'Applicant'} rejected`
      );
      await loadAdminMetrics();
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Failed to screen applicant');
    } finally {
      setProcessingId(null);
    }
  };

  const activeBootcamps = bootcamps.filter(
    (b) => b.status?.toUpperCase() === 'ACTIVE' || b.status?.toUpperCase() === 'OPEN'
  );

  if (!isSuperAdminActive) {
    const pendingSessions = sessions.filter(
      (s) => s.status?.toUpperCase() === 'PENDING'
    );

    const divisionStats: StatItem[] = [
      {
        title: 'Division Users',
        value: users.length,
        icon: <Users className="h-5 w-5 text-blue-500" />,
        description: 'Users affiliated with your division',
      },
      {
        title: 'Division Bootcamps',
        value: bootcamps.length,
        icon: <BookOpen className="h-5 w-5 text-indigo-500" />,
        description: `${activeBootcamps.length} open or running`,
      },
      {
        title: 'Pending Applicants',
        value: applicants.length,
        icon: <ClipboardList className="h-5 w-5 text-amber-500" />,
        description: 'Awaiting admission screening',
      },
      {
        title: 'Pending Sessions',
        value: pendingSessions.length,
        icon: <CalendarClock className="h-5 w-5 text-purple-500" />,
        description: 'Instructor proposals awaiting approval',
      },
    ];

    return (
      <div className="space-y-6">
        <PageHeader
          title="Division Control Center"
          description="Overview of your division cohorts and applicants."
          action={
            <Button size="sm" onClick={() => navigate('/dashboard/admin/bootcamps')}>
              <Plus className="mr-1.5 h-3.5 w-3.5" />
              New Bootcamp
            </Button>
          }
        />

        <StatGrid stats={divisionStats} cols={4} />

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Division Applicants Card */}
          <div className="lg:col-span-7">
            <Card className="h-full flex flex-col justify-between">
              <CardHeader className="pb-3 flex flex-row items-center justify-between">
                <div>
                  <CardTitle className="text-base font-bold">Division Applicants</CardTitle>
                  <CardDescription className="text-xs text-[var(--muted-foreground)]">
                    Recent applicant submissions across your division bootcamps
                  </CardDescription>
                </div>
                <Button
                  variant="ghost"
                  size="sm"
                  className="text-xs"
                  onClick={() => navigate('/dashboard/admin/enrollments')}
                >
                  Review All
                  <ArrowRight className="ml-1 h-3.5 w-3.5" />
                </Button>
              </CardHeader>

              <CardContent className="space-y-3">
                {loading ? (
                  <div className="space-y-2">
                    <Skeleton className="h-12 w-full" />
                    <Skeleton className="h-12 w-full" />
                  </div>
                ) : applicants.length === 0 ? (
                  <div className="py-8 text-center text-xs text-[var(--muted-foreground)]">
                    No pending applicants in your division.
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {applicants.slice(0, 6).map((enr) => (
                      <div
                        key={enr.id}
                        className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-lg border border-[var(--border)] p-3 text-xs"
                      >
                        <div className="min-w-0">
                          <p className="font-semibold text-[var(--foreground)] truncate">
                            {enr.user?.fullName || 'Applicant'}
                          </p>
                          <p className="text-[11px] text-[var(--muted-foreground)] truncate">
                            {enr.bootcamp?.title || 'Cohort'} • {enr.user?.email}
                          </p>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <Button
                            size="sm"
                            disabled={processingId !== null}
                            className="h-7 text-xs px-2.5 bg-green-600 hover:bg-green-700 text-white"
                            onClick={() => handleScreenApplicant(enr, 'ACCEPT')}
                          >
                            {processingId === enr.id ? (
                              <Loader2 className="mr-1 h-3 w-3 animate-spin" />
                            ) : (
                              <UserCheck className="mr-1 h-3 w-3" />
                            )}
                            Admit
                          </Button>
                          <Button
                            variant="outline"
                            size="sm"
                            disabled={processingId !== null}
                            className="h-7 text-xs px-2.5 text-red-600 hover:text-red-700 hover:bg-red-500/10"
                            onClick={() => handleScreenApplicant(enr, 'REJECT')}
                          >
                            {processingId === enr.id ? (
                              <Loader2 className="mr-1 h-3 w-3 animate-spin" />
                            ) : (
                              <UserX className="mr-1 h-3 w-3" />
                            )}
                            Reject
                          </Button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>

              <div className="p-3 border-t border-[var(--border)]">
                <Button
                  variant="outline"
                  size="sm"
                  className="w-full text-xs"
                  onClick={() => navigate('/dashboard/admin/enrollments')}
                >
                  <ClipboardList className="mr-1.5 h-3.5 w-3.5" />
                  Open Full Screening Queue
                </Button>
              </div>
            </Card>
          </div>

          {/* Pending Session Approvals Summary Card */}
          <div className="lg:col-span-5">
            <Card className="h-full flex flex-col justify-between">
              <CardHeader className="pb-3 flex flex-row items-center justify-between gap-2">
                <div>
                  <CardTitle className="text-base font-bold">Pending Session Approvals</CardTitle>
                  <CardDescription className="text-xs text-[var(--muted-foreground)]">
                    Instructor proposals awaiting division review
                  </CardDescription>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="rounded-md bg-[var(--muted)] px-2 py-0.5 text-[11px] font-semibold text-[var(--muted-foreground)]">
                    {pendingSessions.length} pending
                  </span>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="text-xs"
                    onClick={() => navigate('/dashboard/admin/sessions')}
                  >
                    Review Queue
                    <ArrowRight className="ml-1 h-3.5 w-3.5" />
                  </Button>
                </div>
              </CardHeader>

              <CardContent className="space-y-3">
                {loading ? (
                  <div className="space-y-2">
                    <Skeleton className="h-12 w-full" />
                    <Skeleton className="h-12 w-full" />
                  </div>
                ) : pendingSessions.length === 0 ? (
                  <div className="py-8 text-center text-xs text-[var(--muted-foreground)]">
                    No pending session approvals right now.
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {pendingSessions.slice(0, 5).map((sess) => (
                      <div
                        key={sess.id}
                        className="flex items-start justify-between gap-2 rounded-lg border border-[var(--border)] p-3 text-xs"
                      >
                        <div className="min-w-0 space-y-0.5">
                          <p className="font-semibold text-[var(--foreground)] truncate">
                            {sess.title}
                          </p>
                          <p className="text-[11px] text-[var(--muted-foreground)] truncate">
                            {sess.instructor?.fullName || 'Instructor'} • {sess.bootcamp?.title || 'Cohort'}
                          </p>
                          <p className="text-[11px] text-[var(--muted-foreground)]">
                            {formatSessionDate(sess.startTime)}{' '}
                            {formatSessionTimeRange(sess.startTime, sess.endTime)}
                          </p>
                        </div>
                        <StatusBadge status={sess.status} className="shrink-0 text-[10px]" />
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>

              <div className="p-3 border-t border-[var(--border)]">
                <Button
                  variant="outline"
                  size="sm"
                  className="w-full text-xs"
                  onClick={() => navigate('/dashboard/admin/sessions')}
                >
                  <CalendarClock className="mr-1.5 h-3.5 w-3.5" />
                  Open Session Approval Queue
                </Button>
              </div>
            </Card>
          </div>
        </div>
      </div>
    );
  }

  const stats: StatItem[] = [
    {
      title: 'Total Users',
      value: users.length,
      icon: <Users className="h-5 w-5 text-blue-500" />,
      description: 'Registered student & instructor accounts',
    },
    {
      title: 'Active Divisions',
      value: divisions.length,
      icon: <Layers className="h-5 w-5 text-purple-500" />,
      description: 'CSEC-ASTU specialized tracks',
    },
    {
      title: 'Total Cohorts',
      value: bootcamps.length,
      icon: <BookOpen className="h-5 w-5 text-indigo-500" />,
      description: `${activeBootcamps.length} open or running`,
    },
    {
      title: 'System Health',
      value: 'Operational',
      icon: <Activity className="h-5 w-5 text-green-500" />,
      description: 'Audit logs and services active',
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Admin Control Center"
        description="Overview of your divisions, bootcamps, and activity."
        action={
          <div className="flex items-center gap-2">
            <Button size="sm" onClick={() => navigate('/dashboard/admin/bootcamps')}>
              <Plus className="mr-1.5 h-3.5 w-3.5" />
              New Bootcamp
            </Button>
            <Button variant="outline" size="sm" onClick={() => navigate('/dashboard/admin/divisions')}>
              <Plus className="mr-1.5 h-3.5 w-3.5" />
              New Division
            </Button>
          </div>
        }
      />

      <StatGrid stats={stats} cols={4} />

      {/* Main Grid: Divisions Overview + Recent Audit Events */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Divisions Card */}
        <div className="lg:col-span-6">
          <Card className="h-full flex flex-col justify-between">
            <CardHeader className="pb-3 flex flex-row items-center justify-between">
              <div>
                <CardTitle className="text-base font-bold">CSEC-ASTU Divisions</CardTitle>
                <CardDescription className="text-xs text-[var(--muted-foreground)]">
                  Organized tracks and curriculum pillars
                </CardDescription>
              </div>
              <Button
                variant="ghost"
                size="sm"
                className="text-xs"
                onClick={() => navigate('/dashboard/admin/divisions')}
              >
                Manage
              </Button>
            </CardHeader>

            <CardContent className="space-y-3">
              {loading ? (
                <div className="space-y-2">
                  <Skeleton className="h-12 w-full" />
                  <Skeleton className="h-12 w-full" />
                </div>
              ) : divisions.length === 0 ? (
                <div className="py-8 text-center text-xs text-[var(--muted-foreground)]">
                  No divisions configured in the system.
                </div>
              ) : (
                <div className="space-y-2.5">
                  {divisions.slice(0, 4).map((div) => {
                    const count = bootcamps.filter((b) => b.divisionId === div.id).length;
                    return (
                      <div
                        key={div.id}
                        className="flex items-center justify-between rounded-lg border border-[var(--border)] p-3 text-xs"
                      >
                        <div>
                          <p className="font-semibold text-[var(--foreground)]">{div.name}</p>
                          <p className="text-[11px] text-[var(--muted-foreground)]">
                            Slug: {div.slug} • {count} active cohorts
                          </p>
                        </div>
                        <span className="rounded-md bg-[var(--muted)] px-2 py-0.5 text-[11px] font-semibold text-[var(--muted-foreground)]">
                          ACTIVE
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </CardContent>

            <div className="p-3 border-t border-[var(--border)]">
              <Button
                variant="outline"
                size="sm"
                className="w-full text-xs"
                onClick={() => navigate('/dashboard/admin/bootcamps')}
              >
                <BookOpen className="mr-1.5 h-3.5 w-3.5" />
                Browse All Cohorts & Programs
              </Button>
            </div>
          </Card>
        </div>

        {/* Audit Log Preview */}
        <div className="lg:col-span-6">
          <Card className="h-full flex flex-col justify-between">
            <CardHeader className="pb-3 flex flex-row items-center justify-between">
              <div>
                <CardTitle className="text-base font-bold">Recent System Activity</CardTitle>
                <CardDescription className="text-xs text-[var(--muted-foreground)]">
                  Live audit trail of security and administrative operations
                </CardDescription>
              </div>
              <Button
                variant="ghost"
                size="sm"
                className="text-xs"
                onClick={() => navigate('/dashboard/admin/audit-log')}
              >
                Full audit
              </Button>
            </CardHeader>

            <CardContent className="space-y-3">
              {loading ? (
                <div className="space-y-2">
                  <Skeleton className="h-12 w-full" />
                  <Skeleton className="h-12 w-full" />
                </div>
              ) : activities.length === 0 ? (
                <div className="py-8 text-center text-xs text-[var(--muted-foreground)]">
                  No administrative events logged yet.
                </div>
              ) : (
                <div className="space-y-2.5">
                  {activities.map((act, i) => (
                    <div
                      key={act.id || i}
                      className="flex items-center justify-between rounded-lg border border-[var(--border)] p-2.5 text-xs"
                    >
                      <div>
                        <p className="font-semibold text-[var(--foreground)]">
                          {act.action || act.description || 'System Event'}
                        </p>
                        <p className="text-[11px] text-[var(--muted-foreground)]">
                          User: {act.user?.fullName || act.userId || 'System'}
                        </p>
                      </div>
                      <span className="text-[11px] text-[var(--muted-foreground)]">
                        {act.createdAt ? new Date(act.createdAt).toLocaleTimeString() : 'Recent'}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>

            <div className="p-3 border-t border-[var(--border)]">
              <Button
                variant="outline"
                size="sm"
                className="w-full text-xs"
                onClick={() => navigate('/dashboard/admin/users')}
              >
                <Users className="mr-1.5 h-3.5 w-3.5" />
                Manage User Access & Roles
              </Button>
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}
