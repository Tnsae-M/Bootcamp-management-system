import React, { useEffect, useState } from 'react';
import {
  UserCheck,
  Calendar,
  Clock,
  Edit2,
  Loader2,
  CheckCircle2,
  AlertCircle,
  Search,
} from 'lucide-react';
import { toast } from 'sonner';
import { useAppSelector } from '@/app/hooks';
import { filterInstructorBootcamps } from '@/utils/scope';
import { sessionsService } from '@/services/sessions.service';
import { attendanceService } from '@/services/attendance.service';
import { bootcampsService } from '@/services/bootcamps.service';
import { Session, AttendanceRecord, Bootcamp } from '@/types';
import { PageHeader } from '@/components/common/PageHeader';
import { StatusBadge } from '@/components/common/StatusBadge';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { FormField } from '@/components/ui/form-field';
import { Modal } from '@/components/ui/modal';
import { EmptyState } from '@/components/ui/empty-state';
import { Skeleton } from '@/components/ui/skeleton';

export default function InstructorAttendance() {
  const user = useAppSelector((s) => s.auth.user);
  const [sessions, setSessions] = useState<Session[]>([]);
  const [bootcamps, setBootcamps] = useState<Bootcamp[]>([]);
  const [selectedBootcampId, setSelectedBootcampId] = useState<string>('ALL');
  const [selectedSessionId, setSelectedSessionId] = useState<string>('');
  const [records, setRecords] = useState<AttendanceRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingRecords, setLoadingRecords] = useState(false);

  // Override Modal
  const [overrideModalOpen, setOverrideModalOpen] = useState(false);
  const [selectedRecord, setSelectedRecord] = useState<AttendanceRecord | null>(null);
  const [newStatus, setNewStatus] = useState<string>('PRESENT');
  const [overrideNote, setOverrideNote] = useState<string>('');
  const [noteError, setNoteError] = useState<string>('');
  const [submittingOverride, setSubmittingOverride] = useState(false);

  useEffect(() => {
    loadSessions();
  }, []);

  const loadSessions = async () => {
    setLoading(true);
    try {
      const [sessList, bcList] = await Promise.all([
        sessionsService.getSessions(),
        bootcampsService.getBootcamps().catch(() => []),
      ]);
      setBootcamps(filterInstructorBootcamps(bcList, user));
      setSessions(sessList);
      if (sessList.length > 0) {
        const firstId = sessList[0].id;
        setSelectedSessionId(firstId);
        loadRecords(firstId);
      }
    } catch {
      toast.error('Failed to load sessions');
    } finally {
      setLoading(false);
    }
  };

  const loadRecords = async (sessId: string) => {
    setLoadingRecords(true);
    try {
      const recList = await attendanceService.getSessionAttendance(sessId);
      setRecords(recList);
    } catch {
      toast.error('Failed to load attendance records');
    } finally {
      setLoadingRecords(false);
    }
  };

  const openOverrideModal = (record: AttendanceRecord) => {
    setSelectedRecord(record);
    setNewStatus(record.status || 'PRESENT');
    setOverrideNote(record.overrideNote || '');
    setNoteError('');
    setOverrideModalOpen(true);
  };

  const handleOverrideSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedRecord) return;

    if (newStatus === 'EXCUSED' && !overrideNote.trim()) {
      setNoteError('A justification note is required when marking attendance as EXCUSED');
      return;
    }

    setNoteError('');
    setSubmittingOverride(true);
    try {
      await attendanceService.overrideAttendance({
        sessionId: selectedRecord.sessionId || selectedSessionId,
        userId: selectedRecord.userId,
        status: newStatus,
        overrideNote: overrideNote.trim() || undefined,
      });
      toast.success('Attendance override recorded');
      setOverrideModalOpen(false);
      if (selectedSessionId) loadRecords(selectedSessionId);
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Failed to override attendance');
    } finally {
      setSubmittingOverride(false);
    }
  };

  const filteredSessions =
    selectedBootcampId === 'ALL'
      ? sessions
      : sessions.filter((s) => s.bootcampId === selectedBootcampId);

  const selectedSession = filteredSessions.find((s) => s.id === selectedSessionId);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Attendance Roster & Verification"
        description="Review student check-ins per session, audit time-stamps, and manually override excused absences"
      />

      {/* Bootcamp & Session Filter Dropdowns */}
      <div className="flex flex-col sm:flex-row gap-3 items-start sm:items-center justify-between">
        <div className="flex flex-wrap items-center gap-3">
          {bootcamps.length > 0 && (
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold text-[var(--muted-foreground)]">Bootcamp:</span>
              <select
                value={selectedBootcampId}
                onChange={(e) => {
                  const nextBc = e.target.value;
                  setSelectedBootcampId(nextBc);
                  const nextSessions =
                    nextBc === 'ALL' ? sessions : sessions.filter((s) => s.bootcampId === nextBc);
                  if (nextSessions.length > 0) {
                    setSelectedSessionId(nextSessions[0].id);
                    loadRecords(nextSessions[0].id);
                  } else {
                    setSelectedSessionId('');
                    setRecords([]);
                  }
                }}
                className="rounded-lg border border-[var(--border)] bg-[var(--card)] px-3 py-1.5 text-xs text-[var(--foreground)]"
              >
                <option value="ALL">All Assigned Bootcamps</option>
                {bootcamps.map((bc) => (
                  <option key={bc.id} value={bc.id}>
                    {bc.title || bc.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold text-[var(--muted-foreground)]">Select Session:</span>
            <select
              value={selectedSessionId}
              onChange={(e) => {
                setSelectedSessionId(e.target.value);
                loadRecords(e.target.value);
              }}
              className="rounded-lg border border-[var(--border)] bg-[var(--card)] px-3 py-1.5 text-xs text-[var(--foreground)]"
            >
              {filteredSessions.map((sess) => (
                <option key={sess.id} value={sess.id}>
                  {sess.title} ({sess.date ? new Date(sess.date).toLocaleDateString() : 'TBA'})
                </option>
              ))}
            </select>
          </div>
        </div>

        <p className="text-xs text-[var(--muted-foreground)]">
          Total Attendees Logged: <span className="font-semibold text-[var(--foreground)]">{records.length}</span>
        </p>
      </div>

      {loading || loadingRecords ? (
        <div className="space-y-2">
          {Array.from({ length: 5 }).map((_, i) => (
            <Skeleton key={i} className="h-14 w-full" />
          ))}
        </div>
      ) : records.length === 0 ? (
        <EmptyState
          icon={<UserCheck className="h-10 w-10" />}
          title="No Attendance Records Logged"
          description={
            selectedSession
              ? `Zero students have entered the attendance PIN for "${selectedSession.title}".`
              : 'Select a session to view attendance history.'
          }
        />
      ) : (
        <div className="rounded-lg border border-[var(--border)] overflow-hidden">
          <table className="w-full text-xs">
            <thead className="bg-[var(--muted)] border-b border-[var(--border)] text-[var(--muted-foreground)]">
              <tr>
                <th className="px-4 py-3 text-left font-semibold">Student Name</th>
                <th className="px-4 py-3 text-left font-semibold">Email</th>
                <th className="px-4 py-3 text-left font-semibold">Check-in Status</th>
                <th className="px-4 py-3 text-left font-semibold">Timestamp</th>
                <th className="px-4 py-3 text-left font-semibold">Override Reason</th>
                <th className="px-4 py-3 text-right font-semibold">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border)] bg-[var(--card)]">
              {records.map((rec) => (
                <tr key={rec.id} className="hover:bg-[var(--accent)]/50 transition-colors">
                  <td className="px-4 py-3 font-semibold text-[var(--foreground)]">
                    {rec.user?.fullName || 'Student'}
                  </td>
                  <td className="px-4 py-3 text-[var(--muted-foreground)]">
                    {rec.user?.email || '—'}
                  </td>
                  <td className="px-4 py-3">
                    <StatusBadge status={rec.status} />
                  </td>
                  <td className="px-4 py-3 text-[var(--muted-foreground)]">
                    {rec.submittedAt ? new Date(rec.submittedAt).toLocaleTimeString() : '—'}
                  </td>
                  <td className="px-4 py-3 text-[var(--muted-foreground)] italic max-w-xs truncate">
                    {rec.overrideNote || '—'}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-7 text-xs px-2"
                      onClick={() => openOverrideModal(rec)}
                    >
                      <Edit2 className="mr-1 h-3 w-3" />
                      Override
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Override Modal */}
      <Modal
        isOpen={overrideModalOpen}
        onClose={() => !submittingOverride && setOverrideModalOpen(false)}
        title={`Override Attendance: ${selectedRecord?.user?.fullName || 'Student'}`}
        subtitle="Manually adjust student attendance record"
        size="md"
      >
        <form onSubmit={handleOverrideSubmit} className="space-y-4">
          <FormField label="Updated Status" required>
            <select
              value={newStatus}
              onChange={(e) => {
                setNewStatus(e.target.value);
                if (e.target.value !== 'EXCUSED') setNoteError('');
              }}
              className="w-full rounded-md border border-[var(--input)] bg-[var(--background)] p-2 text-sm text-[var(--foreground)]"
            >
              <option value="PRESENT">PRESENT</option>
              <option value="LATE">LATE</option>
              <option value="EXCUSED">EXCUSED</option>
              <option value="ABSENT">ABSENT</option>
            </select>
          </FormField>

          <FormField
            label="Override Justification Note"
            required={newStatus === 'EXCUSED'}
            error={noteError}
            hint="e.g. Official exam conflict, lab equipment issue"
          >
            <Textarea
              rows={3}
              placeholder="Provide reason for this manual attendance change..."
              value={overrideNote}
              onChange={(e) => {
                setOverrideNote(e.target.value);
                if (noteError && e.target.value.trim()) setNoteError('');
              }}
              required={newStatus === 'EXCUSED'}
              disabled={submittingOverride}
            />
          </FormField>

          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setOverrideModalOpen(false)}
              disabled={submittingOverride}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={submittingOverride}>
              {submittingOverride ? (
                <>
                  <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
                  Saving...
                </>
              ) : (
                'Save Override'
              )}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
