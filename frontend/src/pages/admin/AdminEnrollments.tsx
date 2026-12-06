import { useEffect, useState } from 'react';
import { ClipboardList } from 'lucide-react';
import { toast } from 'sonner';
import { useAppSelector } from '@/app/hooks';
import { filterAdminBootcamps } from '@/utils/scope';
import { enrollmentsService } from '@/services/enrollments.service';
import { bootcampsService } from '@/services/bootcamps.service';
import { Enrollment, Bootcamp } from '@/types';
import { PageHeader } from '@/components/common/PageHeader';
import { EnrollmentScreeningList } from '@/components/admin/EnrollmentScreeningList';
import { EmptyState } from '@/components/ui/empty-state';
import { Skeleton } from '@/components/ui/skeleton';

export default function AdminEnrollments() {
  const { user: currentUser, activeRole } = useAppSelector((state) => state.auth);
  const [bootcamps, setBootcamps] = useState<Bootcamp[]>([]);
  const [selectedBootcampId, setSelectedBootcampId] = useState<string>('');
  const [enrollments, setEnrollments] = useState<Enrollment[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingEnrollments, setLoadingEnrollments] = useState(false);

  useEffect(() => {
    loadBootcamps();
  }, [activeRole]);

  const loadBootcamps = async () => {
    setLoading(true);
    try {
      const bcList = await bootcampsService.getBootcamps({ scope: 'managed' });
      const scopedBcs = filterAdminBootcamps(bcList, currentUser, activeRole);
      setBootcamps(scopedBcs);
      if (scopedBcs.length > 0) {
        const firstId = scopedBcs[0].id;
        setSelectedBootcampId(firstId);
        loadEnrollments(firstId);
      } else {
        setSelectedBootcampId('');
        setEnrollments([]);
      }
    } catch {
      toast.error('Failed to load bootcamps');
    } finally {
      setLoading(false);
    }
  };

  const loadEnrollments = async (bcId: string) => {
    setLoadingEnrollments(true);
    try {
      const list = await enrollmentsService.getBootcampEnrollments(bcId);
      setEnrollments(list);
    } catch {
      toast.error('Failed to load bootcamp applicants');
    } finally {
      setLoadingEnrollments(false);
    }
  };

  const selectedBootcamp = bootcamps.find((b) => b.id === selectedBootcampId);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Applicant Screening & Admissions"
      />

      {/* Bootcamp Filter Dropdown */}
      <div className="flex flex-col sm:flex-row gap-3 items-start sm:items-center justify-between">
        <div className="flex items-center gap-2">
          <span className="text-xs font-semibold text-[var(--muted-foreground)]">Select Bootcamp:</span>
          <select
            value={selectedBootcampId}
            onChange={(e) => {
              setSelectedBootcampId(e.target.value);
              loadEnrollments(e.target.value);
            }}
            className="rounded-lg border border-[var(--border)] bg-[var(--card)] px-3 py-1.5 text-xs text-[var(--foreground)]"
          >
            {bootcamps.map((bc) => (
              <option key={bc.id} value={bc.id}>
                {bc.title || bc.name} ({bc.status})
              </option>
            ))}
          </select>
        </div>

        <p className="text-xs text-[var(--muted-foreground)]">
          Total Applicants: <span className="font-semibold text-[var(--foreground)]">{enrollments.length}</span>
        </p>
      </div>

      {loading || loadingEnrollments ? (
        <div className="space-y-2">
          {Array.from({ length: 5 }).map((_, i) => (
            <Skeleton key={i} className="h-16 w-full" />
          ))}
        </div>
      ) : enrollments.length === 0 ? (
        <EmptyState
          icon={<ClipboardList className="h-10 w-10" />}
          title="No Applicants Registered"
          description={
            selectedBootcamp
              ? `There are no applications on file for "${selectedBootcamp.title}".`
              : 'Select a bootcamp to view applicant submissions.'
          }
        />
      ) : (
        <EnrollmentScreeningList
          bootcampId={selectedBootcampId}
          enrollments={enrollments}
          onScreened={() => loadEnrollments(selectedBootcampId)}
        />
      )}
    </div>
  );
}
