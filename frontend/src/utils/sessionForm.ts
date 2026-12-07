import type { AttendanceCode, Session } from '@/types/session';

export interface SessionProposalFormInput {
  bootcampId: string;
  title: string;
  description?: string;
  date: string;
  startTime: string;
  endTime: string;
  location?: string;
}

export interface SessionProposalPayload {
  bootcampId: string;
  title: string;
  description?: string;
  location?: string;
  startTime: string;
  endTime: string;
}

export type SessionProposalValidationResult =
  | { ok: true; payload: SessionProposalPayload; error?: undefined }
  | { ok: false; error: string; payload?: undefined };

/**
 * Validates instructor session proposal inputs and combines date + HH:mm fields
 * into ISO-8601 timestamps for `POST /api/sessions/propose`.
 */
export function buildSessionProposalPayload(
  form: SessionProposalFormInput,
  nowMs: number = Date.now()
): SessionProposalValidationResult {
  const title = form.title.trim();
  if (!title) {
    return { ok: false, error: 'Session title is required' };
  }
  if (!form.bootcampId) {
    return { ok: false, error: 'Please select a target bootcamp' };
  }
  if (!form.date) {
    return { ok: false, error: 'Session date is required' };
  }
  if (!form.startTime || !form.endTime) {
    return { ok: false, error: 'Start time and end time are required' };
  }

  const start = new Date(`${form.date}T${form.startTime}`);
  const end = new Date(`${form.date}T${form.endTime}`);

  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
    return { ok: false, error: 'Please provide valid start and end dates/times.' };
  }
  if (end.getTime() <= start.getTime()) {
    return { ok: false, error: 'End time must be after start time' };
  }
  if (start.getTime() <= nowMs) {
    return {
      ok: false,
      error: 'Cannot schedule a session in the past. Please choose a future date and time.',
    };
  }

  return {
    ok: true,
    payload: {
      bootcampId: form.bootcampId,
      title,
      description: form.description?.trim() || undefined,
      location: form.location?.trim() || undefined,
      startTime: start.toISOString(),
      endTime: end.toISOString(),
    },
  };
}

/** Formats an ISO timestamp (or fallback date string) for display in session cards. */
export function formatSessionDate(
  startTime?: string | null,
  fallbackDate?: string | null
): string {
  const raw = startTime || fallbackDate;
  if (!raw) return 'TBA';
  const parsed = new Date(raw);
  if (Number.isNaN(parsed.getTime())) return 'TBA';
  return parsed.toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

/** Formats session startTime and endTime ISO timestamps into a readable local time range. */
export function formatSessionTimeRange(
  startTime?: string | null,
  endTime?: string | null
): string {
  if (!startTime) return '';
  const start = new Date(startTime);
  if (Number.isNaN(start.getTime())) {
    return endTime ? `${startTime} — ${endTime}` : startTime;
  }

  const timeOpts: Intl.DateTimeFormatOptions = { hour: '2-digit', minute: '2-digit' };
  const startLabel = start.toLocaleTimeString([], timeOpts);

  if (!endTime) return startLabel;
  const end = new Date(endTime);
  if (Number.isNaN(end.getTime())) return startLabel;
  return `${startLabel} — ${end.toLocaleTimeString([], timeOpts)}`;
}

const TECHNICAL_ERROR_PATTERN =
  /(Invalid\s+`?prisma\.|prisma\.[a-zA-Z0-9_]+\.|invocation:|^\s*at\s+|ECONNREFUSED|SQLSTATE)/im;

/** Strips raw Prisma/stack dumps from API errors so toasts always show human-readable copy. */
export function sanitizeApiErrorMessage(
  err: unknown,
  fallback: string = 'Something went wrong. Please try again.'
): string {
  const candidate =
    (err as { response?: { data?: { message?: unknown } }; message?: unknown })?.response?.data
      ?.message ??
    (err as { message?: unknown })?.message ??
    (typeof err === 'string' ? err : '');

  if (typeof candidate !== 'string') return fallback;
  const trimmed = candidate.trim();
  if (!trimmed) return fallback;
  if (TECHNICAL_ERROR_PATTERN.test(trimmed) || (trimmed.includes('\n') && trimmed.length > 180)) {
    return fallback;
  }
  return trimmed;
}

export type SessionPinState =
  | { status: 'NONE' }
  | { status: 'ACTIVE'; code: string; expiresAt: string }
  | { status: 'EXPIRED'; code: string; expiresAt: string };

/** Derives whether a Session's Attendance Code is missing, active, or expired. */
export function getSessionPinState(
  attendanceCode?: AttendanceCode | null,
  nowMs: number = Date.now()
): SessionPinState {
  if (!attendanceCode || !attendanceCode.code || !attendanceCode.expiresAt) {
    return { status: 'NONE' };
  }
  const expiresAtMs = new Date(attendanceCode.expiresAt).getTime();
  if (Number.isNaN(expiresAtMs) || expiresAtMs <= nowMs) {
    return {
      status: 'EXPIRED',
      code: attendanceCode.code,
      expiresAt: attendanceCode.expiresAt,
    };
  }
  return {
    status: 'ACTIVE',
    code: attendanceCode.code,
    expiresAt: attendanceCode.expiresAt,
  };
}

export type SessionTimeWindow = 'UPCOMING' | 'LIVE' | 'ENDED';

/** Classifies a session into UPCOMING, LIVE, or ENDED relative to nowMs. */
export function getSessionTimeWindow(
  session: Pick<Session, 'startTime' | 'endTime'>,
  nowMs: number = Date.now()
): SessionTimeWindow {
  const startMs = session.startTime ? new Date(session.startTime).getTime() : NaN;
  const endMs = session.endTime ? new Date(session.endTime).getTime() : NaN;

  if (!Number.isNaN(startMs) && nowMs < startMs) {
    return 'UPCOMING';
  }
  if (!Number.isNaN(endMs) && nowMs > endMs) {
    return 'ENDED';
  }
  return 'LIVE';
}

/** True only when a session is APPROVED and currently underway (startTime <= now <= endTime). */
export function canOpenAttendancePin(
  session: Pick<Session, 'status' | 'startTime' | 'endTime'>,
  nowMs: number = Date.now()
): boolean {
  if (String(session.status || '').toUpperCase() !== 'APPROVED') {
    return false;
  }
  return getSessionTimeWindow(session, nowMs) === 'LIVE';
}

const OVERLAP_ELIGIBLE_STATUSES = new Set(['APPROVED', 'PENDING']);

/**
 * Finds APPROVED or PENDING sessions whose [startTime, endTime] window overlaps
 * the target session (strictly open interval: startA < endB && endA > startB).
 * Returns APPROVED conflicts before PENDING conflicts.
 */
export function findOverlappingSessions(
  target: Session,
  candidates: Session[]
): Session[] {
  if (!target.startTime || !target.endTime) return [];
  const targetStart = new Date(target.startTime).getTime();
  const targetEnd = new Date(target.endTime).getTime();
  if (Number.isNaN(targetStart) || Number.isNaN(targetEnd) || targetEnd <= targetStart) {
    return [];
  }

  const conflicts = candidates.filter((candidate) => {
    if (candidate.id === target.id) return false;
    const status = String(candidate.status || '').toUpperCase();
    if (!OVERLAP_ELIGIBLE_STATUSES.has(status)) return false;
    if (!candidate.startTime || !candidate.endTime) return false;

    const cStart = new Date(candidate.startTime).getTime();
    const cEnd = new Date(candidate.endTime).getTime();
    if (Number.isNaN(cStart) || Number.isNaN(cEnd) || cEnd <= cStart) return false;

    return cStart < targetEnd && cEnd > targetStart;
  });

  return conflicts.sort((a, b) => {
    const aApproved = String(a.status || '').toUpperCase() === 'APPROVED' ? 0 : 1;
    const bApproved = String(b.status || '').toUpperCase() === 'APPROVED' ? 0 : 1;
    return aApproved - bApproved;
  });
}
