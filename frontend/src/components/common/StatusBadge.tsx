import * as React from 'react';
import {
  Activity,
  CheckCircle2,
  Clock,
  ShieldCheck,
  XCircle,
  AlertCircle,
  FileCheck,
  Send,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import type { BadgeProps } from '@/components/ui/badge';
import { cn } from '@/lib/utils';

type BadgeVariant = BadgeProps['variant'];

interface StatusConfig {
  variant: BadgeVariant;
  label?: string;
  icon?: React.ReactNode;
}

const ICON_CLS = 'h-3 w-3 shrink-0';

const STATUS_MAP: Record<string, StatusConfig> = {
  // Bootcamp lifecycle
  DRAFT:      { variant: 'outline',     label: 'Draft' },
  OPEN:       { variant: 'info',        label: 'Open',       icon: <Activity className={ICON_CLS} /> },
  SCREENING:  { variant: 'warning',     label: 'Screening',  icon: <Clock className={ICON_CLS} /> },
  ACTIVE:     { variant: 'success',     label: 'Active',     icon: <Activity className={ICON_CLS} /> },
  COMPLETED:  { variant: 'secondary',   label: 'Completed',  icon: <CheckCircle2 className={ICON_CLS} /> },
  ARCHIVED:   { variant: 'outline',     label: 'Archived' },

  // Enrollment
  APPLICANT:           { variant: 'info',        label: 'Applicant',    icon: <Clock className={ICON_CLS} /> },
  APPLICANT_REJECTED:  { variant: 'destructive', label: 'Rejected',     icon: <XCircle className={ICON_CLS} /> },
  STUDENT:             { variant: 'success',     label: 'Student',      icon: <CheckCircle2 className={ICON_CLS} /> },
  DROPPED:             { variant: 'destructive', label: 'Dropped',      icon: <XCircle className={ICON_CLS} /> },
  INDUCTED:            { variant: 'success',     label: 'Inducted',     icon: <ShieldCheck className={ICON_CLS} /> },
  NOT_INDUCTED:        { variant: 'warning',     label: 'Not Inducted', icon: <AlertCircle className={ICON_CLS} /> },

  // Attendance
  PRESENT:   { variant: 'success',     label: 'Present', icon: <CheckCircle2 className={ICON_CLS} /> },
  LATE:      { variant: 'warning',     label: 'Late',    icon: <Clock className={ICON_CLS} /> },
  ABSENT:    { variant: 'destructive', label: 'Absent',  icon: <XCircle className={ICON_CLS} /> },
  EXCUSED:   { variant: 'secondary',   label: 'Excused' },

  // Session
  PENDING:    { variant: 'warning',     label: 'Pending',   icon: <Clock className={ICON_CLS} /> },
  APPROVED:   { variant: 'success',     label: 'Approved',  icon: <CheckCircle2 className={ICON_CLS} /> },
  REJECTED:   { variant: 'destructive', label: 'Rejected',  icon: <XCircle className={ICON_CLS} /> },
  CANCELLED:  { variant: 'outline',     label: 'Cancelled' },

  // Roles (display)
  SUPER_ADMIN:     { variant: 'info',      label: 'Super Admin',     icon: <ShieldCheck className={ICON_CLS} /> },
  DIVISION_ADMIN:  { variant: 'info',      label: 'Division Admin' },
  DIVISION_MEMBER: { variant: 'success',   label: 'Division Member', icon: <ShieldCheck className={ICON_CLS} /> },
  ADMIN:           { variant: 'info',      label: 'Admin' },
  INSTRUCTOR:      { variant: 'secondary', label: 'Instructor' },
  STUDENT_ROLE:    { variant: 'secondary', label: 'Student' },
  GUEST:           { variant: 'outline',   label: 'Guest' },

  // Submission / Task
  SUBMITTED: { variant: 'info',        label: 'Submitted', icon: <Send className={ICON_CLS} /> },
  GRADED:    { variant: 'success',     label: 'Graded',    icon: <FileCheck className={ICON_CLS} /> },
  RETURNED:  { variant: 'warning',     label: 'Returned',  icon: <AlertCircle className={ICON_CLS} /> },
  OVERDUE:   { variant: 'destructive', label: 'Overdue',   icon: <AlertCircle className={ICON_CLS} /> },
};

export interface StatusBadgeProps {
  status: string;
  className?: string;
}

function StatusBadge({ status, className }: StatusBadgeProps) {
  const config = STATUS_MAP[status?.toUpperCase()] ?? {
    variant: 'outline' as BadgeVariant,
    label: status,
  };

  return (
    <Badge variant={config.variant} className={cn('capitalize', className)}>
      {config.icon}
      <span>{config.label ?? status}</span>
    </Badge>
  );
}

export { StatusBadge };
