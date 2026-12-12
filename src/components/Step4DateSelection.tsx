import { useEffect, useState } from 'react';
import { Calendar, ChevronLeft, ChevronRight, Lock, TrendingUp, X } from 'lucide-react';
import { DEFAULT_SEASONS, DEFAULT_SUMMER_CLOSURE } from '../config';
import { getUnavailableDatesForMonth } from '../services/calendarService';
import type { SeasonConfig, SummerClosureConfig } from '../types';
import {
  capitalizeFirst,
  formatFrenchDateLong,
  toISODateString,
} from '../utils/formatters';
import {
  formatSeasonWithYear,
  getActiveSeason,
  getSeasonDiscountPercent,
  getSeasonForDate,
} from '../utils/seasons';

const WEEK_DAYS = ['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim'];

interface Step4DateSelectionProps {
  manualBookedDates: string[];
  selectedDates: string[];
  onToggleDate: (isoDate: string) => void;
  seasons?: SeasonConfig[];
  summerClosure?: SummerClosureConfig;
  readOnlyDates?: boolean;
  demoMode?: boolean;
}

export default function Step4DateSelection({
  manualBookedDates,
  selectedDates,
  onToggleDate,
  seasons = DEFAULT_SEASONS,
  summerClosure = DEFAULT_SUMMER_CLOSURE,
  readOnlyDates = false,
  demoMode = false,
}: Step4DateSelectionProps) {
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const [viewYear, setViewYear] = useState(today.getFullYear());
  const [viewMonth, setViewMonth] = useState(today.getMonth());
  const [unavailableDates, setUnavailableDates] = useState<Set<string>>(new Set());
  const [loadingCalendar, setLoadingCalendar] = useState(true);

  useEffect(() => {
    let active = true;
    setLoadingCalendar(true);
    getUnavailableDatesForMonth(viewYear, viewMonth, manualBookedDates).then((result) => {
      if (active) {
        setUnavailableDates(result.unavailableDates);
        setLoadingCalendar(false);
      }
    });
    return () => {
      active = false;
    };
  }, [viewYear, viewMonth, manualBookedDates]);

  const monthTitle = capitalizeFirst(
    new Intl.DateTimeFormat('fr-FR', { month: 'long', year: 'numeric' }).format(
      new Date(viewYear, viewMonth, 1)
    )
  );

  const handlePrevMonth = () => {
    if (viewMonth === 0) {
      setViewMonth(11);
      setViewYear((y) => y - 1);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const handleNextMonth = () => {
    if (viewMonth === 11) {
      setViewMonth(0);
      setViewYear((y) => y + 1);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const getTargetYearForSeason = (seasonId: SeasonConfig['id']) => {
    const currentMonth = today.getMonth();
    const currentYear = today.getFullYear();
    if (seasonId === 'hiver') return currentMonth >= 3 ? currentYear + 1 : currentYear;
    if (seasonId === 'printemps') return currentMonth >= 5 ? currentYear + 1 : currentYear;
    return currentMonth >= 11 ? currentYear + 1 : currentYear;
  };

  const jumpToSeasonMonth = (seasonId: SeasonConfig['id']) => {
    const targetYear = getTargetYearForSeason(seasonId);
    setViewYear(targetYear);
    if (seasonId === 'hiver') setViewMonth(0);
    else if (seasonId === 'printemps') setViewMonth(3);
    else setViewMonth(8);
  };

  const firstDayOfMonth = new Date(viewYear, viewMonth, 1);
  const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
  const startOffset = (firstDayOfMonth.getDay() + 6) % 7;

  const calendarCells: Array<Date | null> = [];
  for (let i = 0; i < startOffset; i++) calendarCells.push(null);
  for (let d = 1; d <= daysInMonth; d++) calendarCells.push(new Date(viewYear, viewMonth, d));

  const activeSeason = getActiveSeason(selectedDates, seasons, summerClosure);
  const activeDiscount = getSeasonDiscountPercent(activeSeason);
  const activeSeasonLabel = formatSeasonWithYear(activeSeason, selectedDates);

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 border-b border-slate-100">
        <div>
          <h2 className="flex items-center gap-2 text-lg font-bold text-[#1E3A8A]">
            <Calendar className="h-5 w-5" aria-hidden="true" />
            Quand souhaitez-vous faire les photos ?
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            Touchez une période ci-dessous pour afficher le calendrier, puis cliquez sur un ou
            plusieurs jours en vert.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handlePrevMonth}
            className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50"
            aria-label="Mois précédent"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <span className="min-w-[140px] text-center text-sm font-semibold text-[#1E3A8A] tabular-nums">
            {monthTitle}
          </span>
          <button
            type="button"
            onClick={handleNextMonth}
            className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50"
            aria-label="Mois suivant"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Boutons simples par période avec impact sur la marge école */}
      <div className="mt-4 grid grid-cols-1 sm:grid-cols-3 gap-2.5">
        {seasons.map((s) => {
          const pct = getSeasonDiscountPercent(s);
          const targetYear = getTargetYearForSeason(s.id);
          const titleWithYear = formatSeasonWithYear(s, `${targetYear}-01-01`);
          return (
            <button
              key={s.id}
              type="button"
              onClick={() => jumpToSeasonMonth(s.id)}
              className={`rounded-xl border px-3.5 py-3 text-left text-xs transition-colors cursor-pointer ${
                pct > 0
                  ? 'border-emerald-200 bg-emerald-50/40 hover:border-emerald-400'
                  : 'border-slate-200 bg-slate-50/70 hover:border-[#1E3A8A]'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-bold text-[#1E3A8A]">{titleWithYear}</span>
                {!demoMode && (
                  <span className={`font-semibold ${pct > 0 ? 'text-emerald-700' : 'text-slate-600'}`}>
                    {pct > 0 ? `Remise -${pct} %` : 'Tarif de base'}
                  </span>
                )}
              </div>
              <p className="mt-0.5 text-slate-500">{s.description}</p>
              {!demoMode && pct > 0 && (
                <p className="mt-1 font-semibold text-emerald-700">
                  Marge école plus importante !
                </p>
              )}
            </button>
          );
        })}
      </div>

      {readOnlyDates && (
        <div className="mt-4 flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs text-amber-900">
          <Lock className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>Accès APE : vous pouvez consulter les dates sans les modifier.</span>
        </div>
      )}

      <div className="mt-4 flex flex-wrap items-center gap-x-6 gap-y-2 text-xs text-slate-600">
        <span className="inline-flex items-center gap-2">
          <span className="h-3.5 w-3.5 rounded border border-emerald-300 bg-emerald-50" />
          <span>Disponible</span>
        </span>
        <span className="inline-flex items-center gap-2">
          <span className="h-3.5 w-3.5 rounded bg-emerald-600" />
          <span>Votre choix</span>
        </span>
        <span className="inline-flex items-center gap-2">
          <span className="h-3.5 w-3.5 rounded border border-red-200 bg-red-50" />
          <span>Déjà réservé</span>
        </span>
        <span className="inline-flex items-center gap-2">
          <span className="h-3.5 w-3.5 rounded border border-slate-200 bg-slate-100" />
          <span>Week-end / Vacances / Été</span>
        </span>
      </div>

      <div
        className={`mt-4 transition-opacity duration-150 ${
          loadingCalendar ? 'opacity-60' : 'opacity-100'
        }`}
      >
        <div className="grid grid-cols-7 gap-1.5 text-center text-xs font-semibold text-slate-500 mb-2">
          {WEEK_DAYS.map((day) => (
            <div key={day} className="py-1">
              {day}
            </div>
          ))}
        </div>

        <div className="grid grid-cols-7 gap-1.5">
          {calendarCells.map((dateObj, index) => {
            if (!dateObj) {
              return <div key={`blank-${index}`} className="h-12 sm:h-14" aria-hidden="true" />;
            }

            const iso = toISODateString(dateObj);
            const weekday = dateObj.getDay();
            const isWeekend = weekday === 0 || weekday === 6;
            const isPast = dateObj < today;
            const season = getSeasonForDate(iso, seasons, summerClosure);
            const isClosedPeriod = season === null;
            const isBooked = !isWeekend && !isPast && !isClosedPeriod && unavailableDates.has(iso);
            const isSelected = selectedDates.includes(iso);
            const isAvailable = !isWeekend && !isPast && !isClosedPeriod && !isBooked;

            let buttonClass = 'border-slate-200/70 bg-slate-50 text-slate-400 cursor-not-allowed';
            let statusText = isClosedPeriod ? 'Fermé' : 'Passé';

            if (isBooked) {
              buttonClass = 'border-red-200/90 bg-red-50/80 text-red-700/80 cursor-not-allowed';
              statusText = 'Réservé';
            } else if (isSelected) {
              buttonClass =
                'border-emerald-700 bg-emerald-600 text-white cursor-pointer font-semibold ring-2 ring-emerald-200';
              statusText = 'Choisi';
            } else if (isAvailable) {
              buttonClass =
                'border-emerald-200 bg-emerald-50/80 text-emerald-900 hover:bg-emerald-100 hover:border-emerald-300 cursor-pointer font-medium';
              statusText = season ? season.label : 'Libre';
            }

            return (
              <button
                key={iso}
                type="button"
                disabled={readOnlyDates || (!isAvailable && !isSelected)}
                onClick={() => !readOnlyDates && (isAvailable || isSelected) && onToggleDate(iso)}
                aria-label={`${dateObj.getDate()} ${monthTitle} — ${statusText}`}
                aria-pressed={isSelected}
                className={`flex h-12 sm:h-14 flex-col items-center justify-center rounded-xl border text-sm tabular-nums transition-colors duration-150 ${buttonClass}`}
              >
                <span>{dateObj.getDate()}</span>
                {isBooked && (
                  <span className="hidden sm:block text-[10px] font-normal text-red-600/80 leading-tight">
                    Pris
                  </span>
                )}
                {isAvailable && !isSelected && (
                  <span className="hidden sm:block text-[10px] font-normal text-emerald-700 leading-tight">
                    Libre
                  </span>
                )}
                {isSelected && (
                  <span className="hidden sm:block text-[10px] font-medium text-emerald-50 leading-tight">
                    Choisi
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      <div className="mt-5 pt-4 border-t border-slate-100 space-y-3">
        {selectedDates.length === 0 ? (
          <p className="text-xs text-slate-500">
            Aucune date choisie pour l’instant : cliquez sur une case verte ci-dessus.
          </p>
        ) : (
          <div className="space-y-2.5">
            <div
              className={`flex items-start gap-2.5 rounded-xl border px-3.5 py-2.5 text-xs ${
                !demoMode && activeDiscount > 0
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                  : 'border-blue-200 bg-blue-50/50 text-[#1E3A8A]'
              }`}
            >
              <TrendingUp className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
              <div>
                <p className="font-semibold">
                  Période choisie : {activeSeasonLabel}
                  {!demoMode &&
                    (activeDiscount > 0
                      ? ` · Remise de -${activeDiscount} % appliquée`
                      : ' · Tarif de base')}
                </p>
                {!demoMode && (
                  <p className="mt-0.5 opacity-90">
                    {activeDiscount > 0
                      ? 'La part photographe diminue grâce à la remise saisonnière : la marge de votre école augmente automatiquement !'
                      : 'Bon à savoir : si vous choisissez une date en Saison Hiver ou Saison Printemps, une remise s’applique et la marge de votre école sera plus importante.'}
                  </p>
                )}
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              {selectedDates.map((iso) => (
                <button
                  key={iso}
                  type="button"
                  disabled={readOnlyDates}
                  onClick={() => !readOnlyDates && onToggleDate(iso)}
                  className="inline-flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50/70 px-3 py-1.5 text-xs font-medium text-emerald-900 hover:bg-emerald-100/80 transition-colors disabled:opacity-75"
                >
                  <span>{capitalizeFirst(formatFrenchDateLong(iso))}</span>
                  {!readOnlyDates && <X className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
