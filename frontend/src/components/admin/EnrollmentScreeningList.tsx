import { ExternalLink } from 'lucide-react';
import type { Enrollment } from '@/types';
import { StatusBadge } from '@/components/common/StatusBadge';
import {
  ApplicantActionCell,
  useApplicantScreening,
} from '@/components/admin/ApplicantActionCell';

interface EnrollmentScreeningListProps {
  bootcampId: string;
  enrollments: Enrollment[];
  onScreened: () => Promise<void> | void;
}

/** Shared Bootcamp enrollment and applicant screening table used across admin views. */
export function EnrollmentScreeningList({
  bootcampId,
  enrollments,
  onScreened,
}: EnrollmentScreeningListProps) {
  const { processingId, screenApplicant } = useApplicantScreening(onScreened);

  return (
    <div className="rounded-lg border border-[var(--border)] overflow-x-auto">
      <table className="w-full text-xs">
        <thead className="bg-[var(--muted)] border-b border-[var(--border)] text-[var(--muted-foreground)]">
          <tr>
            <th className="px-4 py-3 text-left font-semibold">Applicant</th>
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
              <td className="px-4 py-3 text-right">
                <ApplicantActionCell
                  enrollment={enr}
                  processingId={processingId}
                  onScreen={(decision) => screenApplicant(bootcampId, enr, decision)}
                />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
