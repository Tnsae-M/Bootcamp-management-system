import { useState } from 'react';
import { UserCheck, UserX, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { enrollmentsService } from '@/services/enrollments.service';
import { sanitizeApiErrorMessage } from '@/utils/sessionForm';
import type { Enrollment } from '@/types';
import { Button } from '@/components/ui/button';

export type ScreeningDecision = 'ACCEPT' | 'REJECT';

/**
 * Shared hook encapsulating applicant screening (`ACCEPT` / `REJECT`) mutation state,
 * toast feedback, and post-screening refresh callback.
 */
export function useApplicantScreening(onScreened: () => Promise<void> | void) {
  const [processingId, setProcessingId] = useState<string | null>(null);

  const screenApplicant = async (
    bootcampId: string,
    enrollment: Enrollment,
    decision: ScreeningDecision
  ) => {
    if (!bootcampId || processingId) return;

    setProcessingId(enrollment.id);
    try {
      await enrollmentsService.screenApplicant(bootcampId, {
        enrollmentId: enrollment.id,
        decision,
      });
      toast.success(
        decision === 'ACCEPT'
          ? `${enrollment.user?.fullName || 'Applicant'} admitted as Student`
          : `${enrollment.user?.fullName || 'Applicant'} rejected`
      );
      await onScreened();
    } catch (err) {
      toast.error(sanitizeApiErrorMessage(err, 'Failed to screen applicant'));
    } finally {
      setProcessingId(null);
    }
  };

  return { processingId, screenApplicant };
}

interface ApplicantActionCellProps {
  enrollment: Enrollment;
  processingId: string | null;
  onScreen: (decision: ScreeningDecision) => void;
  showScreenedLabel?: boolean;
}

/** Renders Admit / Reject screening buttons for APPLICANT enrollments. */
export function ApplicantActionCell({
  enrollment,
  processingId,
  onScreen,
  showScreenedLabel = true,
}: ApplicantActionCellProps) {
  const isApplicant = String(enrollment.status || '').toUpperCase() === 'APPLICANT';
  if (!isApplicant) {
    return showScreenedLabel ? (
      <span className="text-[11px] font-medium text-[var(--muted-foreground)]">
        Screened
      </span>
    ) : null;
  }

  const isProcessingThis = processingId === enrollment.id;

  return (
    <div className="inline-flex items-center gap-1.5">
      <Button
        size="sm"
        disabled={processingId !== null}
        className="h-7 text-xs px-2.5 bg-green-600 hover:bg-green-700 text-white"
        onClick={() => onScreen('ACCEPT')}
      >
        {isProcessingThis ? (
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
        onClick={() => onScreen('REJECT')}
      >
        {isProcessingThis ? (
          <Loader2 className="mr-1 h-3 w-3 animate-spin" />
        ) : (
          <UserX className="mr-1 h-3 w-3" />
        )}
        Reject
      </Button>
    </div>
  );
}
