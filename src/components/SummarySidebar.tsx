import { useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  ChevronDown,
  ChevronUp,
  FileDown,
  MessageSquare,
} from 'lucide-react';
import type {
  AuthorizedSchool,
  ConfiguredProduct,
  PackagingOption,
  StepNumber,
  StudioBackdrop,
} from '../types';
import { formatEuro, formatFrenchDateShort } from '../utils/formatters';

interface SummarySidebarProps {
  currentStep: StepNumber;
  activeSchool: AuthorizedSchool;
  selectedDates: string[];
  selectedBackdrop: StudioBackdrop | undefined;
  customBackdropLabel?: string;
  selectedPackaging: PackagingOption | undefined;
  products: ConfiguredProduct[];
  messageCount: number;
  canProceed: boolean;
  validationHint: string;
  onPrev: () => void;
  onNext: () => void;
  onDownloadPdf: () => void;
  onOpenMessaging: () => void;
  canViewPrices?: boolean;
  canViewMessages?: boolean;
  demoMode?: boolean;
  activeSeasonLabel?: string;
}

export default function SummarySidebar({
  currentStep,
  activeSchool,
  selectedDates,
  selectedBackdrop,
  customBackdropLabel,
  selectedPackaging,
  products,
  messageCount,
  canProceed,
  validationHint,
  onPrev,
  onNext,
  onDownloadPdf,
  onOpenMessaging,
  canViewPrices = true,
  canViewMessages = true,
  demoMode = false,
  activeSeasonLabel,
}: SummarySidebarProps) {
  const [mobileExpanded, setMobileExpanded] = useState(false);

  const activeProducts = products.filter((p) => p.included);
  const averageProfit =
    activeProducts.length > 0
      ? activeProducts.reduce((sum, p) => sum + (p.schoolPrice - p.netPrice), 0) /
        activeProducts.length
      : 0;

  const packProducts = activeProducts.filter((p) => p.categoryId === 'packs');
  const avgPackProfit =
    packProducts.length > 0
      ? packProducts.reduce((sum, p) => sum + (p.schoolPrice - p.netPrice), 0) / packProducts.length
      : averageProfit;

  const formatPackCost = (cost: number) => {
    if (cost === 0) return 'Inclus (0,00 €)';
    if (cost < 0) return `-${formatEuro(Math.abs(cost))} / cde`;
    return `+${formatEuro(cost)} / cde`;
  };

  const backdropDisplay =
    customBackdropLabel || (selectedBackdrop ? selectedBackdrop.name : 'Fond non défini');

  const renderDetails = () => (
    <dl className="divide-y divide-slate-100 text-sm">
      <div className="py-3 first:pt-0">
        <dt className="text-xs font-medium text-slate-500">Établissement</dt>
        <dd className="mt-1 font-semibold text-slate-900">{activeSchool.schoolName}</dd>
        {(activeSchool.city || activeSchool.studentCount) && (
          <dd className="mt-0.5 text-xs text-slate-500">
            {[
              activeSchool.city,
              activeSchool.classCount ? `${activeSchool.classCount} cl.` : '',
              activeSchool.studentCount ? `${activeSchool.studentCount} élèves` : '',
            ]
              .filter(Boolean)
              .join(' · ')}
          </dd>
        )}
      </div>

      <div className="py-3">
        <dt className="text-xs font-medium text-slate-500">1. Catalogue boutique</dt>
        <dd className="mt-1 flex items-baseline justify-between gap-2">
          <span className="font-medium text-slate-800 tabular-nums">
            {activeProducts.length} article{activeProducts.length > 1 ? 's' : ''} actif
            {activeProducts.length > 1 ? 's' : ''}
          </span>
          <span className="text-xs text-slate-500 tabular-nums">sur {products.length}</span>
        </dd>
        {canViewPrices && !demoMode && (
          <>
            <dd className="mt-1 flex items-baseline justify-between gap-2">
              <span className="text-xs text-emerald-800">Marge moyenne / art.</span>
              <span className="font-mono text-sm font-semibold text-emerald-700 tabular-nums">
                +{formatEuro(averageProfit)}
              </span>
            </dd>
            {packProducts.length > 0 && (
              <dd className="mt-0.5 flex items-baseline justify-between gap-2">
                <span className="text-xs text-slate-500">Marge moyenne / pack</span>
                <span className="font-mono text-xs font-medium text-emerald-700 tabular-nums">
                  +{formatEuro(avgPackProfit)}
                </span>
              </dd>
            )}
          </>
        )}
      </div>

      <div className="py-3">
        <dt className="text-xs font-medium text-slate-500">2. Conditionnement</dt>
        <dd className="mt-1 flex items-baseline justify-between gap-2">
          <span className="font-medium text-slate-800">
            {selectedPackaging ? selectedPackaging.name : 'Non défini'}
          </span>
          {selectedPackaging && !demoMode && (
            <span
              className={`font-mono text-xs font-medium tabular-nums whitespace-nowrap shrink-0 ${
                selectedPackaging.unitCost <= 0 ? 'text-emerald-700' : 'text-slate-600'
              }`}
            >
              {formatPackCost(selectedPackaging.unitCost)}
            </span>
          )}
        </dd>
      </div>

      <div className="py-3">
        <dt className="text-xs font-medium text-slate-500">3. Prise de vue</dt>
        <dd className="mt-1 font-medium text-slate-800">{backdropDisplay}</dd>
      </div>

      <div className="py-3">
        <dt className="text-xs font-medium text-slate-500">4. Date de séance</dt>
        {activeSeasonLabel && selectedDates.length > 0 && (
          <dd className="mt-1 text-xs font-semibold text-[#1E3A8A]">{activeSeasonLabel}</dd>
        )}
        <dd className="mt-0.5 text-xs text-slate-600 tabular-nums">
          {selectedDates.length > 0
            ? selectedDates.map((d) => formatFrenchDateShort(d)).join(' · ')
            : 'Aucune date sélectionnée'}
        </dd>
      </div>
    </dl>
  );

  return (
    <>
      <aside className="hidden lg:block w-80 shrink-0 no-print" aria-label="Récapitulatif en temps réel">
        <div className="sticky top-6 rounded-2xl border border-slate-200 bg-white p-6">
          <div className="flex items-baseline justify-between gap-2 pb-4 border-b border-slate-100">
            <h2 className="text-base font-bold text-[#1E3A8A]">Votre projet</h2>
            <span className="text-xs font-medium text-slate-500 tabular-nums">
              Étape {currentStep} / 5
            </span>
          </div>

          <div className="mt-4">{renderDetails()}</div>

          {validationHint && (
            <p className="mt-4 rounded-xl bg-amber-50/90 border border-amber-200/90 px-3.5 py-2.5 text-xs leading-relaxed text-amber-900">
              {validationHint}
            </p>
          )}

          <div className="mt-5 flex flex-col gap-2.5 border-t border-slate-100 pt-4">
            {currentStep < 5 ? (
              <button
                type="button"
                onClick={onNext}
                disabled={!canProceed}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#1E3A8A] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-blue-950 disabled:bg-slate-300 disabled:cursor-not-allowed whitespace-nowrap"
              >
                Étape suivante
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>
            ) : !demoMode ? (
              <button
                type="button"
                onClick={onDownloadPdf}
                className="flex w-full items-center justify-center gap-2 rounded-xl border border-[#1E3A8A] bg-white px-4 py-2.5 text-sm font-semibold text-[#1E3A8A] transition-colors hover:bg-blue-50/50 whitespace-nowrap"
              >
                <FileDown className="h-4 w-4" aria-hidden="true" />
                Télécharger le PDF
              </button>
            ) : null}

            {currentStep > 1 && (
              <button
                type="button"
                onClick={onPrev}
                className="flex w-full items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-slate-600 transition-colors hover:bg-slate-50 hover:text-slate-900 whitespace-nowrap"
              >
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                Étape précédente
              </button>
            )}

            {canViewMessages && !demoMode && (
              <button
                type="button"
                onClick={onOpenMessaging}
                className="mt-1 flex w-full items-center justify-center gap-2 rounded-xl border border-slate-200 bg-slate-50/70 px-4 py-2.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-100 whitespace-nowrap tabular-nums"
              >
                <MessageSquare className="h-4 w-4 text-[#1E3A8A]" aria-hidden="true" />
                Messagerie photographe ({messageCount})
              </button>
            )}
          </div>
        </div>
      </aside>

      <div className="lg:hidden fixed bottom-0 inset-x-0 z-40 border-t border-slate-200 bg-white/95 backdrop-blur no-print">
        {mobileExpanded && (
          <div className="max-h-[60vh] overflow-y-auto border-b border-slate-200 bg-white px-4 py-4">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-sm font-bold text-[#1E3A8A]">Récapitulatif en temps réel</h3>
              <button
                type="button"
                onClick={() => setMobileExpanded(false)}
                className="text-xs font-medium text-slate-500 hover:text-slate-800"
              >
                Masquer
              </button>
            </div>
            {renderDetails()}
            {canViewMessages && !demoMode && (
              <button
                type="button"
                onClick={() => {
                  setMobileExpanded(false);
                  onOpenMessaging();
                }}
                className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-xs font-semibold text-slate-700"
              >
                <MessageSquare className="h-4 w-4 text-[#1E3A8A]" aria-hidden="true" />
                Ouvrir la messagerie ({messageCount})
              </button>
            )}
            {validationHint && (
              <p className="mt-3 rounded-lg bg-amber-50 border border-amber-200 px-3 py-2 text-xs text-amber-900">
                {validationHint}
              </p>
            )}
          </div>
        )}

        <div className="flex items-center justify-between gap-3 px-4 py-2.5">
          <button
            type="button"
            onClick={() => setMobileExpanded((prev) => !prev)}
            className="flex min-w-0 items-center gap-2 text-left"
            aria-expanded={mobileExpanded}
          >
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-[#1E3A8A]">
              {mobileExpanded ? (
                <ChevronDown className="h-4 w-4" aria-hidden="true" />
              ) : (
                <ChevronUp className="h-4 w-4" aria-hidden="true" />
              )}
            </span>
            <span className="min-w-0">
              <span className="block truncate text-xs text-slate-500 tabular-nums">
                Étape {currentStep}/5 · {activeProducts.length} produits
              </span>
              {canViewPrices && !demoMode && (
                <span className="block truncate text-xs font-semibold text-emerald-700 tabular-nums">
                  Marge moy. +{formatEuro(averageProfit)} / art.
                </span>
              )}
            </span>
          </button>

          <div className="flex items-center gap-2 shrink-0">
            {currentStep > 1 && (
              <button
                type="button"
                onClick={onPrev}
                className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50"
                aria-label="Étape précédente"
              >
                <ArrowLeft className="h-4 w-4" />
              </button>
            )}

            {currentStep < 5 ? (
              <button
                type="button"
                onClick={onNext}
                disabled={!canProceed}
                className="flex h-10 items-center gap-1.5 rounded-xl bg-[#1E3A8A] px-4 text-sm font-semibold text-white disabled:bg-slate-300 whitespace-nowrap shrink-0"
              >
                Suivant
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>
            ) : !demoMode ? (
              <button
                type="button"
                onClick={onDownloadPdf}
                className="flex h-10 items-center gap-1.5 rounded-xl bg-[#1E3A8A] px-4 text-sm font-semibold text-white whitespace-nowrap shrink-0"
              >
                <FileDown className="h-4 w-4" aria-hidden="true" />
                PDF
              </button>
            ) : null}
          </div>
        </div>
      </div>
    </>
  );
}
