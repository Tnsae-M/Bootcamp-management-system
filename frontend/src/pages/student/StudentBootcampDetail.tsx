import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  Award,
  BookOpen,
  Calendar,
  Layers,
} from 'lucide-react';
import { toast } from 'sonner';
import { bootcampsService } from '@/services/bootcamps.service';
import { sessionsService } from '@/services/sessions.service';
import { attendanceService } from '@/services/attendance.service';
import { enrollmentsService } from '@/services/enrollments.service';
import { filterActiveStudentEnrollments } from '@/utils/scope';
import { AttendanceRecord, Bootcamp, Enrollment, Session } from '@/types';
import { PageHeader } from '@/components/common/PageHeader';
import { StatusBadge } from '@/components/common/StatusBadge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { Skeleton } from '@/components/ui/skeleton';
import { StudentSessionSchedule } from '@/components/student/StudentSessionSchedule';

export default function StudentBootcampDetail() {
  const { bootcampId } = useParams<{ bootcampId: string }>();

  const [bootcamp, setBootcamp] = useState<Bootcamp | null>(null);
  const [enrollment, setEnrollment] = useState<Enrollment | null>(null);
  const [sessions, setSessions] = useState<Session[]>([]);
  const [attendanceRecords, setAttendanceRecords] = useState<AttendanceRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [unavailable, setUnavailable] = useState(false);

  useEffect(() => {
    if (bootcampId) {
      loadBootcampDetail(bootcampId);
    }
  }, [bootcampId]);

  const loadBootcampDetail = async (id: string) => {
    setLoading(true);
    setUnavailable(false);
    try {
      const [bcData, sessList, attList, enrList] = await Promise.all([
        bootcampsService.getBootcampById(id),
        sessionsService.getSessionsByBootcamp(id).catch(() => []),
        attendanceService.getMyAttendance().catch(() => []),
        enrollmentsService.getMyEnrollments().catch(() => []),
      ]);

      const activeEnrollments = filterActiveStudentEnrollments(enrList);
      const matchedEnrollment = activeEnrollments.find((e) => e.bootcampId === id) || null;
      const bcStatus = String(bcData?.status || '').toUpperCase();

      if (
        bcStatus === 'COMPLETED' ||
        bcStatus === 'ARCHIVED' ||
        (enrList.length > 0 && !matchedEnrollment)
      ) {
        setBootcamp(null);
        setEnrollment(null);
        setSessions([]);
        setUnavailable(true);
        return;
      }

      setBootcamp(bcData);
      setEnrollment(matchedEnrollment);
      setSessions(sessList);
      setAttendanceRecords(attList);
    } catch {
      toast.error('Failed to load Bootcamp details');
      setUnavailable(true);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <Link
          to="/dashboard/student/bootcamps"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--muted-foreground)] hover:text-[var(--foreground)] transition-colors"
        >
          ← Back to Bootcamps
        </Link>
      </div>

      {loading ? (
        <div className="space-y-4">
          <Skeleton className="h-9 w-72" />
          <Skeleton className="h-44 w-full" />
          <Skeleton className="h-36 w-full" />
        </div>
      ) : unavailable || !bootcamp ? (
        <EmptyState
          icon={<BookOpen className="h-10 w-10" />}
          title="Bootcamp Not Available"
          description="This Bootcamp is either archived, completed, or not part of your active enrollments."
        />
      ) : (
        <>
          <PageHeader
            title={bootcamp.title || bootcamp.name || 'Bootcamp'}
            action={<StatusBadge status={enrollment?.status || bootcamp.status} />}
          />

          {/* Bootcamp Overview + Induction Signal Allocation */}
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
                <StatusBadge status={bootcamp.status} />
              </div>

              {bootcamp.description && (
                <CardDescription className="text-xs text-[var(--muted-foreground)] pt-1">
                  {bootcamp.description}
                </CardDescription>
              )}
            </CardHeader>

            <CardContent className="pt-0">
              <div className="rounded-xl bg-[var(--muted)]/50 p-4 border border-[var(--border)] space-y-3">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--foreground)]">
                  <Award className="h-4 w-4 text-amber-500" />
                  Induction Signal Allocation
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                  <div className="rounded-lg bg-[var(--card)] border border-[var(--border)] px-3 py-2">
                    <div className="text-[11px] text-[var(--muted-foreground)]">Attendance</div>
                    <div className="text-sm font-bold text-[var(--foreground)]">
                      {bootcamp.attendanceWeight}%
                    </div>
                  </div>
                  <div className="rounded-lg bg-[var(--card)] border border-[var(--border)] px-3 py-2">
                    <div className="text-[11px] text-[var(--muted-foreground)]">Individual Tasks</div>
                    <div className="text-sm font-bold text-[var(--foreground)]">
                      {bootcamp.individualTaskWeight}%
                    </div>
                  </div>
                  <div className="rounded-lg bg-[var(--card)] border border-[var(--border)] px-3 py-2">
                    <div className="text-[11px] text-[var(--muted-foreground)]">Group Milestones</div>
                    <div className="text-sm font-bold text-[var(--foreground)]">
                      {bootcamp.groupMilestoneWeight}%
                    </div>
                  </div>
                  <div className="rounded-lg bg-[var(--card)] border border-[var(--border)] px-3 py-2">
                    <div className="text-[11px] text-[var(--muted-foreground)]">Peer Review</div>
                    <div className="text-sm font-bold text-[var(--foreground)]">
                      {bootcamp.peerReviewWeight}%
                    </div>
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Bootcamp-Scoped Sessions & Attendance Code Check-In (no multi-Bootcamp filter) */}
          <StudentSessionSchedule
            sessions={sessions}
            attendanceRecords={attendanceRecords}
            loading={false}
            onAttendanceRecorded={setAttendanceRecords}
            heading="Bootcamp Sessions"
            emptyDescription="There are currently no sessions published for this Bootcamp."
            showBootcampBadge={false}
          />
        </>
      )}
    </div>
  );
}
