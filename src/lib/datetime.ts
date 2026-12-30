export const NIGERIA_TIME_ZONE = 'Africa/Lagos';

function toValidDate(
  input: string | number | Date | null | undefined
): Date | null {
  if (input === null || input === undefined || input === '') return null;
  const date = input instanceof Date ? input : new Date(input);
  return Number.isNaN(date.getTime()) ? null : date;
}

/**
 * Current calendar date in Nigeria (Africa/Lagos, WAT / UTC+1) as YYYY-MM-DD.
 * Safe regardless of the user's laptop, phone, or server timezone.
 */
export function getNigeriaTodayIso(date: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: NIGERIA_TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);

  const year = parts.find((p) => p.type === 'year')?.value;
  const month = parts.find((p) => p.type === 'month')?.value;
  const day = parts.find((p) => p.type === 'day')?.value;

  if (!year || !month || !day) {
    // Africa/Lagos is permanently UTC+1 (no daylight saving time).
    return new Date(date.getTime() + 60 * 60 * 1000).toISOString().slice(0, 10);
  }
  return `${year}-${month}-${day}`;
}

/**
 * Format a timestamp as date + time in Nigeria time (WAT, UTC+1).
 * Example: "29 Dec 2026, 03:34 PM WAT"
 */
export function formatNigeriaDateTime(
  input: string | number | Date | null | undefined
): string {
  const date = toValidDate(input);
  if (!date) return '—';

  const formatted = new Intl.DateTimeFormat('en-GB', {
    timeZone: NIGERIA_TIME_ZONE,
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  })
    .format(date)
    .replace(/\b(am|pm)\b/i, (m) => m.toUpperCase());

  return `${formatted} WAT`;
}

/**
 * Format a timestamp as time only in Nigeria time (WAT, UTC+1).
 * Example: "03:34 PM WAT"
 */
export function formatNigeriaTime(
  input: string | number | Date | null | undefined
): string {
  const date = toValidDate(input);
  if (!date) return '—';

  const formatted = new Intl.DateTimeFormat('en-GB', {
    timeZone: NIGERIA_TIME_ZONE,
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  })
    .format(date)
    .replace(/\b(am|pm)\b/i, (m) => m.toUpperCase());

  return `${formatted} WAT`;
}

/**
 * Format a date or YYYY-MM-DD string in Nigeria time (WAT, UTC+1).
 * Example: "29 Dec 2026"
 */
export function formatNigeriaDate(
  input: string | number | Date | null | undefined
): string {
  if (typeof input === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(input)) {
    return new Intl.DateTimeFormat('en-GB', {
      timeZone: NIGERIA_TIME_ZONE,
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    }).format(new Date(`${input}T12:00:00Z`));
  }

  const date = toValidDate(input);
  if (!date) return '—';

  return new Intl.DateTimeFormat('en-GB', {
    timeZone: NIGERIA_TIME_ZONE,
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(date);
}