import { useEffect, useState } from 'react';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Expand,
  Lock,
  Palette,
  Ruler,
  X,
} from 'lucide-react';
import {
  DEFAULT_CUSTOM_BACKDROP_GUIDE,
  DEFAULT_SEASONS,
  DEFAULT_SUMMER_CLOSURE,
} from '../config';
import { getUnavailableDatesForMonth } from '../services/calendarService';
import type {
  CustomBackdropGuide,
  SeasonConfig,
  ShootConditions,
  StudioBackdrop,
  SummerClosureConfig,
} from '../types';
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
export const CUSTOM_BACKDROP_ID = 'custom-school-backdrop';

interface Step3ShootConditionsProps {
  availableBackdrops: StudioBackdrop[];
  manualBookedDates: string[];
  selectedDates: string[];
  onToggleDate: (isoDate: string) => void;
  selectedBackdropId: string;
  onSelectBackdrop: (backdropId: string) => void;
  shootConditions: ShootConditions;
  onChangeShootConditions: (next: ShootConditions) => void;
  seasons?: SeasonConfig[];
  summerClosure?: SummerClosureConfig;
  customBackdropGuide?: CustomBackdropGuide;
  readOnlyDates?: boolean;
  demoMode?: boolean;
}

export default function Step3ShootConditions({
  availableBackdrops,
  manualBookedDates,
  selectedDates,
  onToggleDate,
  selectedBackdropId,
  onSelectBackdrop,
  shootConditions,
  onChangeShootConditions,
  seasons = DEFAULT_SEASONS,
  summerClosure = DEFAULT_SUMMER_CLOSURE,
  customBackdropGuide = DEFAULT_CUSTOM_BACKDROP_GUIDE,
  readOnlyDates = false,
  demoMode = false,
}: Step3ShootConditionsProps) {
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const [viewYear, setViewYear] = useState(today.getFullYear());
  const [viewMonth, setViewMonth] = useState(today.getMonth());
  const [unavailableDates, setUnavailableDates] = useState<Set<string>>(new Set());
  const [loadingCalendar, setLoadingCalendar] = useState(true);
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});
  const [lightboxBackdrop, setLightboxBackdrop] = useState<StudioBackdrop | null>(null);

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

  useEffect(() => {
    if (!lightboxBackdrop) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setLightboxBackdrop(null);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [lightboxBackdrop]);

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

  // Raccourcis simples pour aller directement sur une saison
  const jumpToSeasonMonth = (seasonId: SeasonConfig['id']) => {
    const currentMonth = today.getMonth(); // 0..11
    const currentYear = today.getFullYear();
    if (seasonId === 'hiver') {
      const targetYear = currentMonth >= 3 ? currentYear + 1 : currentYear;
      setViewYear(targetYear);
      setViewMonth(0); // Janvier
    } else if (seasonId === 'printemps') {
      const targetYear = currentMonth >= 5 ? currentYear + 1 : currentYear;
      setViewYear(targetYear);
      setViewMonth(3); // Avril
    } else {
      const targetYear = currentMonth >= 11 ? currentYear + 1 : currentYear;
      setViewYear(targetYear);
      setViewMonth(8); // Septembre
    }
  };

  const firstDayOfMonth = new Date(viewYear, viewMonth, 1);
  const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
  const startOffset = (firstDayOfMonth.getDay() + 6) % 7;

  const calendarCells: Array<Date | null> = [];
  for (let i = 0; i < startOffset; i++) calendarCells.push(null);
  for (let d = 1; d <= daysInMonth; d++) calendarCells.push(new Date(viewYear, viewMonth, d));

  const enabledBackdrops = availableBackdrops.filter((b) => b.enabled !== false);
  const activeSeason = getActiveSeason(selectedDates, seasons, summerClosure);
  const activeDiscount = getSeasonDiscountPercent(activeSeason);
  const activeSeasonLabel = formatSeasonWithYear(activeSeason, selectedDates);
  const isCustomSelected = selectedBackdropId === CUSTOM_BACKDROP_ID;

  return (
    <div className="space-y-8">
      {/* 1. CHOIX DU FOND PHOTO + OPTION "JE FAIS MON FOND" */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6">
        <div className="pb-5 border-b border-slate-100">
          <h2 className="text-lg font-bold text-[#1E3A8A]">
            1. Choix du fond photo pour la séance
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            Choisissez un décor de notre studio ou sélectionnez l’option créative « Je fais mon
            fond ».
          </p>
        </div>

        <div className="mt-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {enabledBackdrops.map((backdrop) => {
            const isSelected = selectedBackdropId === backdrop.id;
            const imageFailed = failedImages[backdrop.id];

            return (
              <div
                key={backdrop.id}
                className={`group flex flex-col overflow-hidden rounded-xl border transition-colors duration-150 ${
                  isSelected
                    ? 'border-[#1E3A8A] ring-2 ring-[#1E3A8A]/15 bg-white'
                    : 'border-slate-200 hover:border-slate-300 bg-white'
                }`}
              >
                <div className="relative aspect-[4/3] w-full overflow-hidden bg-slate-100">
                  {backdrop.imageUrl && !imageFailed ? (
                    <img
                      src={backdrop.imageUrl}
                      alt={backdrop.name}
                      referrerPolicy="no-referrer"
                      onError={() =>
                        setFailedImages((prev) => ({ ...prev, [backdrop.id]: true }))
                      }
                      className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                    />
                  ) : (
                    <div
                      className="flex h-full w-full items-end p-4"
                      style={{
                        background:
                          backdrop.fallbackGradient ||
                          'linear-gradient(135deg, #E2E8F0 0%, #CBD5E1 100%)',
                      }}
                    >
                      <span className="text-sm font-semibold text-slate-800/80">
                        {backdrop.name}
                      </span>
                    </div>
                  )}

                  {backdrop.imageUrl && !imageFailed && (
                    <button
                      type="button"
                      onClick={() => setLightboxBackdrop(backdrop)}
                      className="absolute bottom-2.5 right-2.5 flex h-8 w-8 items-center justify-center rounded-lg bg-slate-900/65 text-white backdrop-blur-xs transition-colors hover:bg-slate-900/85"
                      aria-label={`Agrandir ${backdrop.name}`}
                      title="Agrandir l’aperçu"
                    >
                      <Expand className="h-3.5 w-3.5" />
                    </button>
                  )}

                  {isSelected && (
                    <span
                      className="absolute top-2.5 right-2.5 flex h-7 w-7 items-center justify-center rounded-full bg-[#1E3A8A] text-white"
                      aria-hidden="true"
                    >
                      <Check className="h-4 w-4" />
                    </span>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => onSelectBackdrop(backdrop.id)}
                  aria-pressed={isSelected}
                  className="flex flex-1 flex-col p-4 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#1E3A8A]"
                >
                  <span className="text-sm font-bold text-[#1E3A8A]">{backdrop.name}</span>
                  {backdrop.subtitle && (
                    <span className="mt-0.5 text-xs font-medium text-slate-500">
                      {backdrop.subtitle}
                    </span>
                  )}
                  <p className="mt-2 text-xs leading-relaxed text-slate-600">
                    {backdrop.description}
                  </p>
                </button>
              </div>
            );
          })}

          {/* Carte spéciale : Je fais mon fond */}
          {customBackdropGuide.enabled && (
            <button
              type="button"
              onClick={() => onSelectBackdrop(CUSTOM_BACKDROP_ID)}
              aria-pressed={isCustomSelected}
              className={`group flex flex-col overflow-hidden rounded-xl border text-left transition-colors duration-150 ${
                isCustomSelected
                  ? 'border-[#1E3A8A] ring-2 ring-[#1E3A8A]/15 bg-blue-50/20'
                  : 'border-dashed border-slate-300 hover:border-[#1E3A8A] bg-slate-50/50'
              }`}
            >
              <div className="relative aspect-[4/3] w-full flex flex-col items-center justify-center bg-gradient-to-br from-blue-50 via-slate-50 to-emerald-50 p-4 text-center">
                <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white text-[#1E3A8A] shadow-sm border border-slate-200">
                  <Palette className="h-6 w-6" aria-hidden="true" />
                </span>
                <span className="mt-2.5 text-xs font-semibold text-[#1E3A8A]">
                  Projet créatif d’école
                </span>

                {isCustomSelected && (
                  <span
                    className="absolute top-2.5 right-2.5 flex h-7 w-7 items-center justify-center rounded-full bg-[#1E3A8A] text-white"
                    aria-hidden="true"
                  >
                    <Check className="h-4 w-4" />
                  </span>
                )}
              </div>

              <div className="flex flex-1 flex-col p-4">
                <span className="text-sm font-bold text-[#1E3A8A]">
                  {customBackdropGuide.title}
                </span>
                <span className="mt-0.5 text-xs font-medium text-slate-500">
                  {customBackdropGuide.subtitle}
                </span>
                <p className="mt-2 text-xs leading-relaxed text-slate-600">
                  Cliquez ici pour voir les dimensions minimales et conseils pour fabriquer votre
                  propre décor.
                </p>
              </div>
            </button>
          )}
        </div>

        {/* Détails méthode & dimensions quand "Je fais mon fond" est sélectionné */}
        {customBackdropGuide.enabled && isCustomSelected && (
          <div className="mt-6 rounded-2xl border border-blue-200 bg-blue-50/40 p-5 space-y-4">
            <div className="flex items-center gap-2 text-sm font-bold text-[#1E3A8A]">
              <Ruler className="h-4 w-4" aria-hidden="true" />
              <span>Guide pratique pour réaliser votre fond photo</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="rounded-xl border border-blue-200/80 bg-white px-4 py-3">
                <span className="block text-xs text-slate-500">Largeur minimale conseillée</span>
                <span className="mt-0.5 block text-lg font-bold text-[#1E3A8A]">
                  {customBackdropGuide.minWidthCm} cm
                </span>
              </div>
              <div className="rounded-xl border border-blue-200/80 bg-white px-4 py-3">
                <span className="block text-xs text-slate-500">Hauteur minimale conseillée</span>
                <span className="mt-0.5 block text-lg font-bold text-[#1E3A8A]">
                  {customBackdropGuide.minHeightCm} cm
                </span>
              </div>
            </div>

            <div className="space-y-2 text-xs sm:text-sm text-slate-700 leading-relaxed">
              <p>
                <strong className="text-[#1E3A8A]">Méthode :</strong>{' '}
                {customBackdropGuide.methodText}
              </p>
              <p>
                <strong className="text-[#1E3A8A]">Conseils :</strong>{' '}
                {customBackdropGuide.tipsText}
              </p>
            </div>
          </div>
        )}
      </section>

      {/* 2. CONDITIONS PRATIQUES */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6">
        <div className="pb-5 border-b border-slate-100">
          <h2 className="text-lg font-bold text-[#1E3A8A]">
            2. Organisation le jour de la séance
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            Précisez simplement vos contraintes horaires et la prise de vue des fratries.
          </p>
        </div>

        <div className="mt-5 grid grid-cols-1 sm:grid-cols-2 gap-5">
          <div>
            <span className="block text-xs font-semibold text-slate-700 mb-1.5">
              Photos des frères et sœurs (fratries)
            </span>
            <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-slate-100 p-1">
              {(
                [
                  { value: 'oui', label: 'Oui, avec fratries' },
                  { value: 'non', label: 'Non, sans fratries' },
                ] as const
              ).map((option) => (
                <button
                  key={option.value}
                  type="button"
                  onClick={() =>
                    onChangeShootConditions({ ...shootConditions, siblings: option.value })
                  }
                  className={`rounded-lg px-3 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                    shootConditions.siblings === option.value
                      ? 'bg-white text-[#1E3A8A] shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {option.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label htmlFor="accessHours" className="block text-xs font-semibold text-slate-700 mb-1.5">
              Heure d’ouverture pour l’installation
            </label>
            <input
              id="accessHours"
              type="text"
              placeholder="Ex. : Dès 7h45 par le portail principal"
              value={shootConditions.accessHours}
              onChange={(e) =>
                onChangeShootConditions({ ...shootConditions, accessHours: e.target.value })
              }
              className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#1E3A8A] focus:outline-none"
            />
          </div>
        </div>

        <div className="mt-4">
          <label htmlFor="shootNotes" className="block text-xs font-semibold text-slate-700 mb-1.5">
            Infos utiles (siestes, sorties, salle dédiée, parking…)
          </label>
          <textarea
            id="shootNotes"
            rows={3}
            placeholder="Ex. : Salle motricité au RDC, sieste des PS de 13h à 14h30…"
            value={shootConditions.notes}
            onChange={(e) =>
              onChangeShootConditions({ ...shootConditions, notes: e.target.value })
            }
            className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#1E3A8A] focus:outline-none"
          />
        </div>
      </section>

      {/* 3. CHOIX DE LA DATE SIMPLIFIÉ */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 border-b border-slate-100">
          <div>
            <h2 className="text-lg font-bold text-[#1E3A8A]">
              3. Quand souhaitez-vous faire les photos ?
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              Touchez un ou plusieurs jours en vert pour réserver votre créneau.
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

        {/* Raccourcis directs par saison (très intuitif) */}
        <div className="mt-4 grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          {seasons.map((s) => {
            const pct = getSeasonDiscountPercent(s);
            return (
              <button
                key={s.id}
                type="button"
                onClick={() => jumpToSeasonMonth(s.id)}
                className="rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-left text-xs hover:border-[#1E3A8A] hover:bg-blue-50/30 transition-colors"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-[#1E3A8A]">{s.label}</span>
                  {!demoMode && (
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

              let buttonClass =
                'border-slate-200/70 bg-slate-50 text-slate-400 cursor-not-allowed';
              let statusText = isClosedPeriod ? 'Fermé' : 'Passé';

              if (isBooked) {
                buttonClass =
                  'border-red-200/90 bg-red-50/80 text-red-700/80 cursor-not-allowed';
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

        <div className="mt-5 pt-4 border-t border-slate-100">
          {selectedDates.length === 0 ? (
            <p className="text-xs text-slate-500">
              Aucune date choisie pour l’instant : cliquez sur une case verte ci-dessus.
            </p>
          ) : (
            <div className="space-y-2">
              <p className="text-xs font-semibold text-[#1E3A8A]">
                Période choisie : <strong>{activeSeasonLabel}</strong>
                {!demoMode && (
                  <span>
                    {activeDiscount > 0
                      ? ` · Remise de -${activeDiscount} % appliquée sur le tarif final`
                      : ' · Tarif de base'}
                  </span>
                )}
              </p>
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

      {lightboxBackdrop && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-xs no-print"
          role="dialog"
          aria-modal="true"
          onClick={() => setLightboxBackdrop(null)}
        >
          <div
            className="w-full max-w-3xl overflow-hidden rounded-2xl bg-white shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="relative aspect-[4/3] w-full bg-slate-100">
              <img
                src={lightboxBackdrop.imageUrl}
                alt={lightboxBackdrop.name}
                referrerPolicy="no-referrer"
                className="h-full w-full object-cover"
              />
              <button
                type="button"
                onClick={() => setLightboxBackdrop(null)}
                className="absolute top-3 right-3 flex h-9 w-9 items-center justify-center rounded-full bg-slate-900/75 text-white hover:bg-slate-900"
                aria-label="Fermer l’aperçu"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-5">
              <div>
                <h3 className="text-base font-bold text-[#1E3A8A]">{lightboxBackdrop.name}</h3>
                <p className="mt-1 text-sm text-slate-600">{lightboxBackdrop.description}</p>
              </div>
              <button
                type="button"
                onClick={() => {
                  onSelectBackdrop(lightboxBackdrop.id);
                  setLightboxBackdrop(null);
                }}
                className="rounded-xl bg-[#1E3A8A] px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-950 whitespace-nowrap shrink-0"
              >
                Choisir ce fond
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
