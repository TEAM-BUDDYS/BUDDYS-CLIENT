import type { AnalyticsUserProperties } from './amplitude';

const MONTH_PATTERN = /^\d{4}-(0[1-9]|1[0-2])$/;

export const getDispatchProperties = (
  start: string | null | undefined,
  end: string | null | undefined,
  now = new Date(),
): AnalyticsUserProperties => {
  const dispatchStart = start && MONTH_PATTERN.test(start) ? start : null;
  const dispatchEnd = end && MONTH_PATTERN.test(end) ? end : null;
  const currentMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;

  return {
    dispatch_start: dispatchStart,
    dispatch_end: dispatchEnd,
    dispatch_status:
      !dispatchStart || !dispatchEnd || dispatchStart > dispatchEnd
        ? 'unknown'
        : currentMonth < dispatchStart
          ? 'before'
          : currentMonth > dispatchEnd
            ? 'after'
            : 'during',
  };
};
