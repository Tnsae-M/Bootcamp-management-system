import React, { useEffect, useState } from 'react';
import { Award } from 'lucide-react';
import { toast } from 'sonner';
import { useAppSelector } from '@/app/hooks';
import { filterAdminBootcamps } from '@/utils/scope';
import { bootcampsService } from '@/services/bootcamps.service';
import { sanitizeApiErrorMessage } from '@/utils/sessionForm';
import type { Bootcamp } from '@/types';
import { PageHeader } from '@/components/common/PageHeader';
import { StatusBadge } from '@/components/common/StatusBadge';
import {
  AdminInductionPanel,
  prioritizeInductionBootcamps,
} from '@/components/admin/AdminInductionPanel';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { Skeleton } from '@/components/ui/skeleton';

export default function AdminInduction() {
  const { user: currentUser, activeRole } = useAppSelector((state) => state.auth);
  const [bootcamps, setBootcamps] = useState<Bootcamp[]>([]);
  const [selectedBootcampId, setSelectedBootcampId] = useState<string>('');
  const [loading, setLoading] = useState(true);

  const loadBootcamps = async () => {
    setLoading(true);
    try {
      const bcList = await bootcampsService.getBootcamps({ scope: 'managed' });
      const scoped = filterAdminBootcamps(bcList, currentUser, activeRole);
      const ordered = prioritizeInductionBootcamps(scoped);
      setBootcamps(ordered);
      setSelectedBootcampId((prev) =>
        prev && ordered.some((b) => b.id === prev) ? prev : ordered[0]?.id || ''
      );
    } catch (err) {
      toast.error(sanitizeApiErrorMessage(err, 'Failed to load managed Bootcamps'));
      setBootcamps([]);
      setSelectedBootcampId('');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadBootcamps();
  }, [activeRole]);

  const selectedBootcamp = bootcamps.find((b) => b.id === selectedBootcampId) || null;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Induction Review & Override"
        action={selectedBootcamp ? <StatusBadge status={selectedBootcamp.status} /> : undefined}
      />

      {!loading && bootcamps.length > 0 && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <label
              htmlFor="admin-induction-cohort-select"
              className="text-xs font-semibold text-[var(--muted-foreground)]"
            >
              Select Cohort:
            </label>
            <select
              id="admin-induction-cohort-select"
              value={selectedBootcampId}
              onChange={(e) => setSelectedBootcampId(e.target.value)}
              className="rounded-lg border border-[var(--border)] bg-[var(--card)] px-3 py-1.5 text-xs text-[var(--foreground)]"
            >
              {bootcamps.map((bc) => (
                <option key={bc.id} value={bc.id}>
                  {bc.title || bc.name} ({bc.status})
                </option>
              ))}
            </select>
          </div>
          {selectedBootcamp?.division?.name && (
            <span className="text-xs text-[var(--muted-foreground)]">
              Division:{' '}
              <strong className="text-[var(--foreground)]">
                {selectedBootcamp.division.name}
              </strong>
            </span>
          )}
        </div>
      )}

      {loading ? (
        <div className="space-y-3">
          {Array.from({ length: 4 }).map((_, i) => (
            <Card key={i} className="p-4">
              <Skeleton className="h-6 w-1/3" />
            </Card>
          ))}
        </div>
      ) : !selectedBootcamp ? (
        <EmptyState
          icon={<Award className="h-10 w-10" />}
          title="No Bootcamps Available"
          description="Managed Bootcamps for Induction Review will appear here."
        />
      ) : (
        <AdminInductionPanel bootcamp={selectedBootcamp} />
      )}
    </div>
  );
}
