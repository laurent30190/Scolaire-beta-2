import { useEffect, useState } from 'react';
import { Check, Expand, Palette, Ruler, X } from 'lucide-react';
import { DEFAULT_CUSTOM_BACKDROP_GUIDE } from '../config';
import type {
  CustomBackdropGuide,
  SeasonConfig,
  ShootConditions,
  StudioBackdrop,
  SummerClosureConfig,
} from '../types';

export const CUSTOM_BACKDROP_ID = 'custom-school-backdrop';

interface Step3ShootConditionsProps {
  availableBackdrops: StudioBackdrop[];
  manualBookedDates?: string[];
  selectedDates?: string[];
  onToggleDate?: (isoDate: string) => void;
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
  selectedBackdropId,
  onSelectBackdrop,
  shootConditions,
  onChangeShootConditions,
  customBackdropGuide = DEFAULT_CUSTOM_BACKDROP_GUIDE,
}: Step3ShootConditionsProps) {
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});
  const [lightboxBackdrop, setLightboxBackdrop] = useState<StudioBackdrop | null>(null);

  useEffect(() => {
    if (!lightboxBackdrop) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setLightboxBackdrop(null);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [lightboxBackdrop]);

  const enabledBackdrops = availableBackdrops.filter((b) => b.enabled !== false);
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
