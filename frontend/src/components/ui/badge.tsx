import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils';

const badgeVariants = cva(
  'inline-flex items-center gap-1 rounded-[4px] border px-2 py-0.5 text-[11px] font-medium leading-tight transition-colors focus:outline-none focus:ring-2 focus:ring-[var(--ring)]',
  {
    variants: {
      variant: {
        default:
          'border-transparent bg-[var(--primary)] text-[var(--primary-foreground)]',
        secondary:
          'border-[var(--border)] bg-[var(--surface-alt)] text-[var(--foreground)]',
        destructive:
          'border-red-500/20 bg-red-500/12 text-red-700 dark:text-red-300',
        outline:
          'border-[var(--border)] bg-transparent text-[var(--muted-foreground)]',
        success:
          'border-emerald-500/20 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300',
        warning:
          'border-amber-500/20 bg-amber-500/12 text-amber-700 dark:text-amber-300',
        info:
          'border-blue-500/20 bg-blue-500/12 text-blue-700 dark:text-blue-300',
      },
    },
    defaultVariants: {
      variant: 'default',
    },
  }
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLDivElement>,
    VariantProps<typeof badgeVariants> {}

function Badge({ className, variant, ...props }: BadgeProps) {
  return (
    <div className={cn(badgeVariants({ variant }), className)} {...props} />
  );
}

export { Badge, badgeVariants };
