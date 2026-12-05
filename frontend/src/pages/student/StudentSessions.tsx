import React, { useEffect, useState } from 'react';
import { useSearchParams, Link } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { toast } from 'sonner';
import { sessionsService } from '@/services/sessions.service';
import { attendanceService } from '@/services/attendance.service';
import { enrollmentsService } from '@/services/enrollments.service';
import { filterActiveStudentEnrollments } from '@/utils/scope';
import { Session, AttendanceRecord, Enrollment } from '@/types';
import { PageHeader } from '@/components/common/PageHeader';
import { StudentSessionSchedule } from '@/components/student/StudentSessionSchedule';

export default function StudentSessions() {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialBootcampId = searchParams.get('bootcampId') || 'ALL';

  const [sessions, setSessions] = useState<Session[]>([]);
  const [enrollments, setEnrollments] = useState<Enrollment[]>([]);
  const [attendanceRecords, setAttendanceRecords] = useState<AttendanceRecord[]>([]);
  const [selectedBootcampId, setSelectedBootcampId] = useState<string>(initialBootcampId);
  const [loading, setLoading] = useState(true);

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
      const activeEnrollments = filterActiveStudentEnrollments(enrList);
      const closedBootcampIds = new Set(
        enrList
          .filter((e) => ['COMPLETED', 'ARCHIVED'].includes(String(e.bootcamp?.status || '').toUpperCase()))
          .map((e) => e.bootcampId)
      );
      setEnrollments(activeEnrollments);
      setSessions(sessList.filter((s) => !closedBootcampIds.has(s.bootcampId)));
      setAttendanceRecords(attList);
    } catch {
      toast.error('Failed to load session schedule');
    } finally {
      setLoading(false);
    }
  };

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

  const handleBootcampFilterChange = (nextBootcampId: string) => {
    setSelectedBootcampId(nextBootcampId);
    if (nextBootcampId === 'ALL') {
      setSearchParams({});
    } else {
      setSearchParams({ bootcampId: nextBootcampId });
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Sessions & Attendance"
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

      <StudentSessionSchedule
        sessions={filteredSessions}
        attendanceRecords={attendanceRecords}
        loading={loading}
        onAttendanceRecorded={setAttendanceRecords}
        heading="Bootcamp Sessions"
        emptyDescription="There are currently no sessions published for the selected Bootcamp."
        showBootcampBadge
        headerAction={
          bootcampOptions.length > 0 ? (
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
          ) : null
        }
      />
    </div>
  );
}
