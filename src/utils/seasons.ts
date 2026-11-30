import { DEFAULT_SEASONS, DEFAULT_SUMMER_CLOSURE } from '../config';
import type { SeasonConfig, SummerClosureConfig } from '../types';

function isMonthDayInRange(mmdd: string, start: string, end: string): boolean {
  if (start <= end) {
    return mmdd >= start && mmdd <= end;
  }
  return mmdd >= start || mmdd <= end;
}

export function isDateClosedForSummer(
  isoDate: string,
  summerClosure: SummerClosureConfig = DEFAULT_SUMMER_CLOSURE
): boolean {
  const mmdd = isoDate.slice(5, 10);
  return isMonthDayInRange(mmdd, summerClosure.startMonthDay, summerClosure.endMonthDay);
}

export function getSeasonForDate(
  isoDate: string,
  seasons: SeasonConfig[] = DEFAULT_SEASONS,
  summerClosure: SummerClosureConfig = DEFAULT_SUMMER_CLOSURE
): SeasonConfig | null {
  if (!isoDate || isDateClosedForSummer(isoDate, summerClosure)) {
    return null;
  }
  const mmdd = isoDate.slice(5, 10);
  return (
    seasons.find((s) => isMonthDayInRange(mmdd, s.startMonthDay, s.endMonthDay)) ?? null
  );
}

export function getActiveSeason(
  selectedDates: string[],
  seasons: SeasonConfig[] = DEFAULT_SEASONS,
  summerClosure: SummerClosureConfig = DEFAULT_SUMMER_CLOSURE
): SeasonConfig {
  if (selectedDates.length > 0) {
    const sorted = [...selectedDates].sort();
    const match = getSeasonForDate(sorted[0], seasons, summerClosure);
    if (match) return match;
  }
  return seasons.find((s) => s.id === 'printemps') ?? seasons[0] ?? DEFAULT_SEASONS[2];
}

export function roundSeasonPrice(value: number): number {
  return Math.round(value * 20) / 20;
}
