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
  // Par défaut avant choix d'une date : tarif de base (Rentrée)
  return seasons.find((s) => s.id === 'automne') ?? seasons[0] ?? DEFAULT_SEASONS[0];
}

export function getSeasonDiscountPercent(season: SeasonConfig): number {
  if (typeof season.discountPercent === 'number') {
    return Math.max(0, Math.min(90, Math.round(season.discountPercent)));
  }
  return Math.max(0, Math.round((1 - (season.multiplier || 1)) * 100));
}

export function getSeasonMultiplier(season: SeasonConfig): number {
  const discount = getSeasonDiscountPercent(season);
  return Math.max(0.1, Math.round((1 - discount / 100) * 100) / 100);
}

export function formatSeasonWithYear(
  season: SeasonConfig,
  selectedDatesOrIso?: string[] | string
): string {
  let year = new Date().getFullYear();
  if (typeof selectedDatesOrIso === 'string' && selectedDatesOrIso.length >= 4) {
    year = Number(selectedDatesOrIso.slice(0, 4)) || year;
  } else if (Array.isArray(selectedDatesOrIso) && selectedDatesOrIso.length > 0) {
    const first = [...selectedDatesOrIso].sort()[0];
    year = Number(first.slice(0, 4)) || year;
  }
  const cleanLabel =
    season.id === 'automne'
      ? 'Rentrée'
      : season.id === 'hiver'
      ? 'Saison Hiver'
      : season.id === 'printemps'
      ? 'Saison Printemps'
      : season.label;
  return `${cleanLabel} ${year}`;
}

export function roundSeasonPrice(value: number): number {
  return Math.round(value * 20) / 20;
}
