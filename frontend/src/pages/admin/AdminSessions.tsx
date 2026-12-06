import React, { useEffect, useState } from 'react';
import { CalendarDays } from 'lucide-react';
import { toast } from 'sonner';
import { useAppSelector } from '@/app/hooks';
import { filterAdminBootcamps, getAdminDivisionIds } from '@/utils/scope';
import { bootcampsService } from '@/services/bootcamps.service';
import { sessionsService } from '@/services/sessions.service';
import { sanitizeApiErrorMessage } from '@/utils/sessionForm';
import type { Bootcamp, Session } from '@/types';
import { PageHeader } from '@/components/common/PageHeader';
import { AdminSessionList } from '@/components/admin/AdminSessionList';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { Skeleton } from '@/components/ui/skeleton';

const STATUS_TABS = [
  'PENDING',
  'APPROVED',
  'COMPLETED',
  'REJECTED',
  'CANCELLED',
  'ALL',
] as const;

type StatusTab = (typeof STATUS_TABS)[number];

export default function AdminSessions() {
  const { user: currentUser, activeRole } = useAppSelector((state) => state.auth);
  const isSuperAdminActive = getAdminDivisionIds(currentUser, activeRole) === null;

  const [bootcamps, setBootcamps] = useState<Bootcamp[]>([]);
  const [sessions, setSessions] = useState<Session[]>([]);
  const [statusFilter, setStatusFilter] = useState<StatusTab>('PENDING');
  const [selectedBootcampId, setSelectedBootcampId] = useState<string>('ALL');
  const [loading, setLoading] = useState(true);

  const loadData = async () => {
    setLoading(true);
    try {
      const [bcList, sessList] = await Promise.all([
        bootcampsService.getBootcamps({ scope: 'managed' }).catch(() => []),
        sessionsService.getSessions(),
      ]);

      const scopedBootcamps = filterAdminBootcamps(bcList, currentUser, activeRole);
      setBootcamps(scopedBootcamps);

      if (isSuperAdminActive) {
        setSessions(sessList);
      } else {
        const managedIds = new Set(scopedBootcamps.map((b) => b.id));
        setSessions(sessList.filter((s) => managedIds.has(s.bootcampId)));
      }
    } catch (err) {
      toast.error(sanitizeApiErrorMessage(err, 'Failed to load sessions'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [activeRole]);

  const bootcampFilteredSessions =
    selectedBootcampId === 'ALL'
      ? sessions
      : sessions.filter((s) => s.bootcampId === selectedBootcampId);

  const filteredSessions =
    statusFilter === 'ALL'
      ? bootcampFilteredSessions
      : bootcampFilteredSessions.filter(
          (s) => String(s.status || '').toUpperCase() === statusFilter
        );

  const getStatusCount = (tab: StatusTab) => {
    if (tab === 'ALL') return bootcampFilteredSessions.length;
    return bootcampFilteredSessions.filter(
      (s) => String(s.status || '').toUpperCase() === tab
    ).length;
  };

  return (
    <div className="space-y-6">
      <PageHeader title="Session approvals" />

      {/* Filter Bar: Status Tabs + Managed Bootcamp Dropdown */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5" role="tablist" aria-label="Session status filter">
          {STATUS_TABS.map((tab) => {
            const active = statusFilter === tab;
            const count = getStatusCount(tab);
            return (
              <button
                key={tab}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setStatusFilter(tab)}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                  active
                    ? 'bg-[var(--foreground)] text-[var(--background)]'
                    : 'bg-[var(--card)] border border-[var(--border)] text-[var(--muted-foreground)] hover:text-[var(--foreground)]'
                }`}
              >
                <span>{tab === 'ALL' ? 'All' : tab.charAt(0) + tab.slice(1).toLowerCase()}</span>
                <span
                  className={`rounded-full px-1.5 py-0.2 text-[10px] font-semibold ${
                    active
                      ? 'bg-[var(--background)]/20 text-[var(--background)]'
                      : 'bg-[var(--muted)] text-[var(--muted-foreground)]'
                  }`}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <label
            htmlFor="admin-sessions-bootcamp-filter"
            className="text-xs font-semibold text-[var(--muted-foreground)]"
          >
            Bootcamp:
          </label>
          <select
            id="admin-sessions-bootcamp-filter"
            value={selectedBootcampId}
            onChange={(e) => setSelectedBootcampId(e.target.value)}
            className="rounded-lg border border-[var(--border)] bg-[var(--card)] px-3 py-1.5 text-xs text-[var(--foreground)]"
          >
            <option value="ALL">All Managed Bootcamps ({bootcamps.length})</option>
            {bootcamps.map((bc) => (
              <option key={bc.id} value={bc.id}>
                {bc.title || bc.name} ({bc.status})
              </option>
            ))}
          </select>
        </div>
      </div>

      {loading ? (
        <div className="space-y-3">
          {Array.from({ length: 4 }).map((_, i) => (
            <Card key={i} className="p-4 space-y-2">
              <Skeleton className="h-5 w-1/3" />
              <Skeleton className="h-4 w-2/3" />
            </Card>
          ))}
        </div>
      ) : filteredSessions.length === 0 ? (
        <EmptyState
          icon={<CalendarDays className="h-10 w-10" />}
          title={
            statusFilter === 'PENDING'
              ? 'No pending session proposals'
              : 'No matching sessions'
          }
          description={
            statusFilter === 'PENDING'
              ? 'Instructor session proposals awaiting approval will appear here.'
              : 'Try adjusting your status tab or bootcamp filter.'
          }
        />
      ) : (
        <AdminSessionList
          sessions={filteredSessions}
          allSessions={sessions}
          onRefresh={loadData}
          showBootcamp
          showCancel
        />
      )}
    </div>
  );
}
