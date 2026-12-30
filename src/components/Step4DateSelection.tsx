import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Calendar,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Loader2,
  Lock,
  Send,
  TrendingUp,
  X,
} from 'lucide-react';
import { DEFAULT_SEASONS, DEFAULT_SUMMER_CLOSURE } from '../config';
import { getUnavailableDatesForMonth } from '../services/calendarService';
import type { SchoolZone, SeasonConfig, SummerClosureConfig } from '../types';
import {
  capitalizeFirst,
  formatFrenchDateLong,
  toISODateString,
} from '../utils/formatters';
import {
  getVacationZonesForDate,
  isFrenchPublicHoliday,
  isSchoolZoneOnHoliday,
  ZONE_METADATA,
} from '../utils/schoolHolidays';
import {
  formatSeasonWithYear,
  getActiveSeason,
  getSeasonDiscountPercent,
  getSeasonForDate,
} from '../utils/seasons';

const WEEK_DAYS = ['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim'];

export interface PartnerCalendarEntry {
  schoolName: string;
  status: 'pending' | 'confirmed';
}

interface Step4DateSelectionProps {
  manualBookedDates: string[];
  pendingDates?: string[];
  confirmedDates?: string[];
  schoolZone?: SchoolZone;
  confirmationStatus?: 'none' | 'pending' | 'confirmed';
  selectedDates: string[];
  onToggleDate: (isoDate: string) => void;
  seasons?: SeasonConfig[];
  summerClosure?: SummerClosureConfig;
  readOnlyDates?: boolean;
  demoMode?: boolean;
  partnerMode?: boolean;
  partnerOwnDateLabels?: Record<string, PartnerCalendarEntry>;
  onSelectPartnerDate?: (isoDate: string) => void;
  partnerProposedSchool?: string;
  onChangePartnerProposedSchool?: (val: string) => void;
  partnerNotes?: string;
  onChangePartnerNotes?: (val: string) => void;
  onSubmitPartnerHold?: () => Promise<void>;
  partnerSubmitting?: boolean;
  partnerSuccessRef?: string;
  partnerError?: string;
}

export default function Step4DateSelection({
  manualBookedDates,
  pendingDates = [],
  confirmedDates = [],
  schoolZone = 'C',
  confirmationStatus = 'none',
  selectedDates,
  onToggleDate,
  seasons = DEFAULT_SEASONS,
  summerClosure = DEFAULT_SUMMER_CLOSURE,
  readOnlyDates = false,
  demoMode = false,
  partnerMode = false,
  partnerOwnDateLabels = {},
  onSelectPartnerDate,
  partnerProposedSchool = '',
  onChangePartnerProposedSchool,
  partnerNotes = '',
  onChangePartnerNotes,
  onSubmitPartnerHold,
  partnerSubmitting = false,
  partnerSuccessRef = '',
  partnerError = '',
}: Step4DateSelectionProps) {
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const [viewYear, setViewYear] = useState(today.getFullYear());
  const [viewMonth, setViewMonth] = useState(today.getMonth());
  const [unavailableDates, setUnavailableDates] = useState<Set<string>>(new Set());
  const [loadingCalendar, setLoadingCalendar] = useState(true);

  const hideCommercialInfo = demoMode || partnerMode;

  useEffect(() => {
    let active = true;
    setLoadingCalendar(true);
    const mergedManual = [...manualBookedDates, ...confirmedDates];
    getUnavailableDatesForMonth(viewYear, viewMonth, mergedManual).then((result) => {
      if (active) {
        setUnavailableDates(result.unavailableDates);
        setLoadingCalendar(false);
      }
    });
    return () => {
      active = false;
    };
  }, [viewYear, viewMonth, manualBookedDates, confirmedDates]);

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

  const pendingSet = new Set(pendingDates);
  const activeSeason = getActiveSeason(selectedDates, seasons, summerClosure);
  const activeDiscount = getSeasonDiscountPercent(activeSeason);
  const activeSeasonLabel = formatSeasonWithYear(activeSeason, selectedDates);

  return (
    <div className="space-y-6">
      <section className="rounded-2xl border border-slate-200 bg-white p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-100">
          <div>
            <h2 className="flex items-center gap-2 text-lg font-bold text-[#1E3A8A]">
              <Calendar className="h-5 w-5" aria-hidden="true" />
              {partnerMode
                ? 'Calendrier de vos pré-réservations'
                : 'Quand souhaitez-vous faire les photos ?'}
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              {partnerMode
                ? 'Cliquez sur un jour vert pour proposer une nouvelle école, ou sur l’une de vos écoles pour la consulter.'
                : 'Cliquez sur un ou plusieurs jours disponibles (vert).'}
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0 self-start sm:self-auto">
            <button
              type="button"
              onClick={handlePrevMonth}
              className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 cursor-pointer"
              aria-label="Mois précédent"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <span className="min-w-[140px] text-center text-base font-bold text-[#1E3A8A] tabular-nums">
              {monthTitle}
            </span>
            <button
              type="button"
              onClick={handleNextMonth}
              className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 cursor-pointer"
              aria-label="Mois suivant"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>

        {readOnlyDates && (
          <div className="flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs text-amber-900">
            <Lock className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Accès en lecture seule : vous pouvez consulter les dates sans les modifier.</span>
          </div>
        )}

        <div
          className={`transition-opacity duration-150 ${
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
                return <div key={`blank-${index}`} className="h-14 sm:h-16" aria-hidden="true" />;
              }

              const iso = toISODateString(dateObj);
              const weekday = dateObj.getDay();
              const isWeekend = weekday === 0 || weekday === 6;
              const isPast = dateObj < today;
              const season = getSeasonForDate(iso, seasons, summerClosure);
              const isClosedPeriod = season === null;
              const vacZones = getVacationZonesForDate(iso);
              const isHoliday = isFrenchPublicHoliday(iso);
              const isZoneHoliday = partnerMode
                ? isHoliday
                : isSchoolZoneOnHoliday(iso, schoolZone);

              const partnerEntry = partnerMode ? partnerOwnDateLabels[iso] : undefined;
              const isBooked = !isWeekend && !isPast && !isClosedPeriod && unavailableDates.has(iso);
              const isSelected = selectedDates.includes(iso);
              const isPending = !isBooked && pendingSet.has(iso);
              const isPendingOwn = isSelected && confirmationStatus === 'pending';
              const isPendingOther = isPending && !isSelected && !partnerEntry;

              const isAvailable =
                !isWeekend &&
                !isPast &&
                !isClosedPeriod &&
                !isZoneHoliday &&
                !isBooked &&
                !isPendingOther &&
                !partnerEntry;

              let buttonClass = 'border-slate-200/70 bg-slate-50 text-slate-400 cursor-not-allowed';
              let statusText = isWeekend
                ? 'Week-end'
                : isHoliday
                ? 'Férié'
                : isZoneHoliday
                ? `Vac. ${schoolZone}`
                : isClosedPeriod
                ? 'Fermé'
                : 'Passé';

              if (partnerEntry) {
                if (partnerEntry.status === 'confirmed') {
                  buttonClass =
                    'border-red-700 bg-red-600 text-white cursor-pointer font-semibold ring-2 ring-red-200';
                } else {
                  buttonClass =
                    'border-sky-700 bg-sky-600 text-white cursor-pointer font-semibold ring-2 ring-sky-200';
                }
                statusText = partnerEntry.schoolName;
              } else if (isSelected) {
                buttonClass = isPendingOwn
                  ? 'border-sky-700 bg-sky-600 text-white cursor-pointer font-semibold ring-2 ring-sky-200'
                  : 'border-emerald-700 bg-emerald-600 text-white cursor-pointer font-semibold ring-2 ring-emerald-200';
                statusText = isPendingOwn ? 'En attente' : 'Choisi';
              } else if (isBooked) {
                buttonClass = 'border-red-200/90 bg-red-50/80 text-red-700/80 cursor-not-allowed';
                statusText = 'Pris';
              } else if (isPendingOther) {
                buttonClass = 'border-sky-300 bg-sky-100 text-sky-900 cursor-not-allowed font-medium';
                statusText = 'En attente';
              } else if (isAvailable) {
                buttonClass =
                  'border-emerald-200 bg-emerald-50/80 text-emerald-900 hover:bg-emerald-100 hover:border-emerald-300 cursor-pointer font-medium';
                statusText = 'Libre';
              }

              const tooltipParts = [`${dateObj.getDate()} ${monthTitle} — ${statusText}`];
              if (partnerEntry) {
                tooltipParts.push(
                  partnerEntry.status === 'confirmed' ? 'Confirmée' : 'En attente de confirmation'
                );
              }
              if (vacZones.length > 0) {
                tooltipParts.push(`Vacances : Zone ${vacZones.join(', ')}`);
              }

              const canClick = Boolean(
                !readOnlyDates && (isAvailable || isSelected || (partnerEntry && onSelectPartnerDate))
              );

              return (
                <button
                  key={iso}
                  type="button"
                  title={tooltipParts.join(' · ')}
                  disabled={!canClick}
                  onClick={() => {
                    if (partnerEntry && onSelectPartnerDate) {
                      onSelectPartnerDate(iso);
                    } else if (isAvailable || isSelected) {
                      onToggleDate(iso);
                    }
                  }}
                  aria-label={tooltipParts.join(' — ')}
                  aria-pressed={isSelected}
                  className={`relative flex h-14 sm:h-16 flex-col items-center justify-center rounded-xl border text-sm tabular-nums transition-colors duration-150 overflow-hidden px-0.5 ${buttonClass}`}
                >
                  <span>{dateObj.getDate()}</span>
                  <span className="hidden sm:block max-w-full truncate px-1 text-[9px] leading-tight opacity-90">
                    {statusText}
                  </span>

                  {vacZones.length > 0 && (
                    <span className="absolute bottom-1 inset-x-1.5 flex gap-0.5 justify-center">
                      {vacZones.map((z) => (
                        <span
                          key={z}
                          className={`h-1 flex-1 max-w-[14px] rounded-full ${ZONE_METADATA[z].barClass}`}
                        />
                      ))}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        <div className="pt-2 border-t border-slate-100 space-y-3">
          {selectedDates.length === 0 ? (
            <p className="text-xs text-slate-500">
              Aucune date choisie pour l’instant : cliquez sur une case verte ci-dessus.
            </p>
          ) : (
            <div className="space-y-2.5">
              <div
                className={`flex items-start gap-2.5 rounded-xl border px-3.5 py-2.5 text-xs ${
                  confirmationStatus === 'pending'
                    ? 'border-sky-300 bg-sky-50 text-sky-900'
                    : !hideCommercialInfo && activeDiscount > 0
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                    : 'border-blue-200 bg-blue-50/50 text-[#1E3A8A]'
                }`}
              >
                <TrendingUp className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
                <div>
                  <p className="font-semibold">
                    Période choisie : {activeSeasonLabel}
                    {!hideCommercialInfo &&
                      (activeDiscount > 0
                        ? ` · Remise de -${activeDiscount} % appliquée`
                        : ' · Tarif de base')}
                    {confirmationStatus === 'pending'
                      ? ' · En attente de confirmation du photographe'
                      : ''}
                    {confirmationStatus === 'confirmed' ? ' · Prise de vue confirmée !' : ''}
                  </p>
                  {!hideCommercialInfo && (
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
                    className={`inline-flex items-center gap-2 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors disabled:opacity-75 ${
                      confirmationStatus === 'pending'
                        ? 'border-sky-300 bg-sky-50 text-sky-900 hover:bg-sky-100'
                        : 'border-emerald-200 bg-emerald-50/70 text-emerald-900 hover:bg-emerald-100/80'
                    }`}
                  >
                    <span>{capitalizeFirst(formatFrenchDateLong(iso))}</span>
                    {!readOnlyDates && <X className="h-3.5 w-3.5" aria-hidden="true" />}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        <div className="space-y-2 rounded-xl bg-slate-50/80 border border-slate-100 p-3.5 text-xs text-slate-600">
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
            <span className="inline-flex items-center gap-2">
              <span className="h-3.5 w-3.5 rounded border border-emerald-300 bg-emerald-50" />
              <span>Libre</span>
            </span>
            <span className="inline-flex items-center gap-2">
              <span className="h-3.5 w-3.5 rounded bg-emerald-600" />
              <span>Votre choix</span>
            </span>
            <span className="inline-flex items-center gap-2">
              <span className="h-3.5 w-3.5 rounded border border-sky-400 bg-sky-100" />
              <span className="font-medium text-sky-900">En attente de confirmation</span>
            </span>
            <span className="inline-flex items-center gap-2">
              <span className="h-3.5 w-3.5 rounded border border-red-200 bg-red-50" />
              <span>Confirmé / Indisponible</span>
            </span>
            <span className="inline-flex items-center gap-2">
              <span className="h-3.5 w-3.5 rounded border border-slate-200 bg-slate-100" />
              <span>{partnerMode ? 'Week-end / Férié / Été' : 'Week-end / Vacances / Été'}</span>
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 pt-2 border-t border-slate-200/70">
            <span className="font-semibold text-slate-700">
              {partnerMode
                ? 'Vacances scolaires (repères toutes zones) :'
                : `Vacances scolaires (secteur : ${ZONE_METADATA[schoolZone].label}) :`}
            </span>
            {(['A', 'B', 'C'] as SchoolZone[]).map((z) => (
              <span
                key={z}
                title={ZONE_METADATA[z].academies}
                className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-[11px] font-semibold ${ZONE_METADATA[z].badgeClass}`}
              >
                <span className={`h-2 w-2 rounded-full ${ZONE_METADATA[z].barClass}`} />
                {ZONE_METADATA[z].label}
              </span>
            ))}
          </div>
        </div>

        <div className="pt-2 border-t border-slate-100 space-y-2.5">
          <p className="text-xs font-semibold text-slate-500">
            Accès rapide aux périodes (cliquez pour afficher le calendrier de la période) :
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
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
                    !hideCommercialInfo && pct > 0
                      ? 'border-emerald-200 bg-emerald-50/40 hover:border-emerald-400'
                      : 'border-slate-200 bg-slate-50/70 hover:border-[#1E3A8A]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-[#1E3A8A]">{titleWithYear}</span>
                    {!hideCommercialInfo && (
                      <span
                        className={`font-semibold ${
                          pct > 0 ? 'text-emerald-700' : 'text-slate-600'
                        }`}
                      >
                        {pct > 0 ? `Remise -${pct} %` : 'Tarif de base'}
                      </span>
                    )}
                  </div>
                  <p className="mt-0.5 text-slate-500">{s.description}</p>
                  {!hideCommercialInfo && pct > 0 && (
                    <p className="mt-1 font-semibold text-emerald-700">
                      Marge école plus importante !
                    </p>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {partnerMode && onSubmitPartnerHold && (
        <section className="rounded-2xl border border-slate-200 bg-white p-6 space-y-4">
          <div>
            <h3 className="text-base font-bold text-[#1E3A8A]">
              Proposer une école en sous-traitance sur cette date
            </h3>
            <p className="mt-1 text-xs text-slate-500">
              Indiquez l’école concernée puis validez : la date passera en bleu (en attente) et le
              photographe sera prévenu par e-mail pour confirmer.
            </p>
          </div>

          <div className="space-y-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Nom et ville de l’école proposée
              </label>
              <input
                type="text"
                placeholder="Ex. : École Jean Jaurès, Montpellier (~180 élèves)"
                value={partnerProposedSchool}
                onChange={(e) => onChangePartnerProposedSchool?.(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#1E3A8A] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Précisions (horaires, type de séance, remarques…)
              </label>
              <textarea
                rows={2}
                placeholder="Ex. : Portraits individuels + groupes, 7 classes…"
                value={partnerNotes}
                onChange={(e) => onChangePartnerNotes?.(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#1E3A8A] focus:outline-none"
              />
            </div>
          </div>

          {partnerError && (
            <div className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-800">
              <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{partnerError}</span>
            </div>
          )}

          {partnerSuccessRef && (
            <div className="flex items-start gap-2.5 rounded-xl border border-sky-300 bg-sky-50 px-4 py-3 text-xs text-sky-900">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-sky-700 mt-0.5" aria-hidden="true" />
              <span>
                <strong>Pré-réservation envoyée (Réf. {partnerSuccessRef}) !</strong> Vos dates
                apparaissent en bleu sur le calendrier et le photographe a été prévenu par e-mail
                pour confirmer.
              </span>
            </div>
          )}

          <div className="flex justify-end">
            <button
              type="button"
              disabled={partnerSubmitting || selectedDates.length === 0}
              onClick={onSubmitPartnerHold}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#1E3A8A] px-6 py-3 text-sm font-semibold text-white hover:bg-blue-950 disabled:bg-slate-300 cursor-pointer"
            >
              {partnerSubmitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  Envoi en cours…
                </>
              ) : (
                <>
                  <Send className="h-4 w-4" aria-hidden="true" />
                  Pré-réserver cette date pour confirmation
                </>
              )}
            </button>
          </div>
        </section>
      )}
    </div>
  );
}
