import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  BookOpen,
  Calendar,
  Layers,
  ArrowUpRight,
} from 'lucide-react';
import { toast } from 'sonner';
import { enrollmentsService } from '@/services/enrollments.service';
import { filterActiveStudentEnrollments } from '@/utils/scope';
import { Enrollment } from '@/types';
import { PageHeader } from '@/components/common/PageHeader';
import { StatusBadge } from '@/components/common/StatusBadge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { Skeleton } from '@/components/ui/skeleton';

export default function StudentBootcamps() {
  const navigate = useNavigate();
  const [enrollments, setEnrollments] = useState<Enrollment[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadBootcamps();
  }, []);

  const loadBootcamps = async () => {
    setLoading(true);
    try {
      const data = await enrollmentsService.getMyEnrollments();
      setEnrollments(filterActiveStudentEnrollments(data));
    } catch {
      toast.error('Failed to load enrolled bootcamps');
    } finally {
      setLoading(false);
    }
  };

  const openBootcampDetail = (bootcampId?: string) => {
    if (!bootcampId) return;
    navigate(`/dashboard/student/bootcamps/${bootcampId}`);
  };

  return (
    <div className="space-y-6">
      <PageHeader title="My Enrolled Bootcamps" />

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {Array.from({ length: 4 }).map((_, i) => (
            <Card key={i} className="p-6 space-y-4">
              <Skeleton className="h-6 w-1/2" />
              <Skeleton className="h-4 w-1/3" />
              <Skeleton className="h-12 w-full" />
            </Card>
          ))}
        </div>
      ) : enrollments.length === 0 ? (
        <EmptyState
          icon={<BookOpen className="h-10 w-10" />}
          title="No Active Enrollments"
          description="You are not currently enrolled as a Student in any active Bootcamp."
          action={{
            label: 'Explore Available Bootcamps',
            onClick: () => navigate('/dashboard/guest'),
          }}
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {enrollments.map((enr) => {
            const bc = enr.bootcamp;
            const targetId = bc?.id || enr.bootcampId;

            return (
              <Card
                key={enr.id}
                role="button"
                tabIndex={0}
                onClick={() => openBootcampDetail(targetId)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    openBootcampDetail(targetId);
                  }
                }}
                className="group flex flex-col justify-between cursor-pointer hover:border-[var(--primary)]/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]"
              >
                <CardHeader className="pb-3">
                  <div className="flex items-start justify-between gap-2 mb-2">
                    <div className="flex items-center gap-2">
                      {bc?.division?.name && (
                        <span className="inline-flex items-center gap-1 rounded-md bg-[var(--accent)] px-2 py-0.5 text-xs font-medium text-[var(--accent-foreground)]">
                          <Layers className="h-3 w-3" />
                          {bc.division.name}
                        </span>
                      )}
                      <StatusBadge status={enr.status} />
                    </div>
                    <span className="inline-flex items-center gap-1 text-xs font-medium text-[var(--muted-foreground)] group-hover:text-[var(--primary)] transition-colors">
                      Open
                      <ArrowUpRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                    </span>
                  </div>

                  <CardTitle className="text-xl font-bold group-hover:text-[var(--primary)] transition-colors">
                    {bc?.title || bc?.name || 'Bootcamp Track'}
                  </CardTitle>

                  <CardDescription className="text-xs text-[var(--muted-foreground)] line-clamp-2 mt-1">
                    {bc?.description || 'Structured engineering Bootcamp with scheduled Sessions and Capstone Project milestones.'}
                  </CardDescription>
                </CardHeader>

                {(bc?.startDate || bc?.endDate) && (
                  <CardContent className="pt-0 text-xs">
                    <div className="flex items-center gap-2 text-[var(--muted-foreground)]">
                      <Calendar className="h-3.5 w-3.5 shrink-0" />
                      <span>
                        {bc.startDate ? new Date(bc.startDate).toLocaleDateString() : 'TBA'}
                        {' — '}
                        {bc.endDate ? new Date(bc.endDate).toLocaleDateString() : 'TBA'}
                      </span>
                    </div>
                  </CardContent>
                )}
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
