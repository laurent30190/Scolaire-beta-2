import { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  FileDown,
  Loader2,
  Lock,
  MessageSquare,
  Send,
} from 'lucide-react';
import { CATALOG_CATEGORIES } from '../config';
import { validateConfigurationAndDispatchInvisibly } from '../services/firestoreService';
import type {
  AuthorizedSchool,
  ConfiguredProduct,
  PackagingOption,
  SeasonConfig,
  ShootConditions,
  StepNumber,
  StudioBackdrop,
} from '../types';
import {
  capitalizeFirst,
  formatEuro,
  formatFrenchDateLong,
} from '../utils/formatters';

interface Step4SummaryProps {
  brandName: string;
  studioSubtitle: string;
  contactPhone: string;
  activeSchool: AuthorizedSchool;
  senderRole: 'school' | 'photographer' | 'ape';
  selectedDates: string[];
  selectedBackdrop: StudioBackdrop | undefined;
  selectedPackaging: PackagingOption | undefined;
  shootConditions: ShootConditions;
  products: ConfiguredProduct[];
  onJumpToStep: (step: StepNumber) => void;
  onDownloadPdf: (referenceOverride?: string) => void;
  onOpenMessaging: () => void;
  onValidated: (reference: string) => void;
  activeSeason?: SeasonConfig;
  canViewPrices?: boolean;
  canValidate?: boolean;
  canViewMessages?: boolean;
}

export default function Step4Summary({
  brandName,
  studioSubtitle,
  contactPhone,
  activeSchool,
  senderRole,
  selectedDates,
  selectedBackdrop,
  selectedPackaging,
  shootConditions,
  products,
  onJumpToStep,
  onDownloadPdf,
  onOpenMessaging,
  onValidated,
  activeSeason,
  canViewPrices = true,
  canValidate = true,
  canViewMessages = true,
}: Step4SummaryProps) {
  const [participationRate, setParticipationRate] = useState(75);
  const [itemsPerOrder, setItemsPerOrder] = useState(1.4);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [submittedRef, setSubmittedRef] = useState('');

  const activeProducts = products.filter((p) => p.included);
  const parsedStudents = Number(activeSchool.studentCount);
  const estimatedStudents =
    Number.isFinite(parsedStudents) && parsedStudents > 0 ? parsedStudents : 150;
  const estimatedOrders = Math.round((estimatedStudents * participationRate) / 100);

  const avgUnitProfit =
    activeProducts.length > 0
      ? activeProducts.reduce((sum, p) => sum + (p.schoolPrice - p.netPrice), 0) /
        activeProducts.length
      : 0;

  const grossProfit = estimatedOrders * itemsPerOrder * avgUnitProfit;
  const packagingImpact = estimatedOrders * (selectedPackaging?.unitCost ?? 0);
  const netCooperativeProfit = Math.max(0, grossProfit - packagingImpact);

  const handleValidate = async () => {
    if (!canValidate) return;
    if (activeProducts.length === 0) {
      setSubmitError("Veuillez activer au moins un produit à l'étape 1 avant de valider.");
      return;
    }
    if (selectedDates.length === 0) {
      setSubmitError("Veuillez choisir au moins une date libre à l'étape 3 avant de valider.");
      return;
    }

    setSubmitError('');
    setSubmitting(true);

    try {
      const result = await validateConfigurationAndDispatchInvisibly({
        school: activeSchool,
        brandName,
        selectedDates,
        selectedBackdrop,
        selectedPackaging,
        shootConditions,
        products,
        senderRole,
      });

      setSubmittedRef(result.reference);
      onValidated(result.reference);
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Une erreur s'est produite lors de la validation.";
      setSubmitError(msg);
    } finally {
      setSubmitting(false);
    }
  };

  if (submittedRef) {
    return (
      <section className="rounded-2xl border border-emerald-200 bg-white p-8 sm:p-10 text-center">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-emerald-50 text-emerald-700">
          <CheckCircle2 className="h-8 w-8" aria-hidden="true" />
        </div>

        <h2 className="mt-5 text-2xl font-bold text-[#1E3A8A]">
          Votre projet photo est bien enregistré
        </h2>

        <p className="mx-auto mt-3 max-w-xl text-sm leading-relaxed text-slate-600">
          Merci. La configuration de{' '}
          <strong className="font-semibold text-slate-900">{activeSchool.schoolName}</strong> a été
          transmise au photographe sous la référence{' '}
          <span className="font-mono font-semibold text-[#1E3A8A]">{submittedRef}</span>.
        </p>

        <div className="mt-8 flex flex-wrap items-center justify-center gap-3 no-print">
          <button
            type="button"
            onClick={() => onDownloadPdf(submittedRef)}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-5 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap"
          >
            <FileDown className="h-4 w-4 text-[#1E3A8A]" aria-hidden="true" />
            Télécharger le récapitulatif PDF
          </button>
          {canViewMessages && (
            <button
              type="button"
              onClick={onOpenMessaging}
              className="inline-flex items-center gap-2 rounded-xl bg-[#1E3A8A] px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-950 whitespace-nowrap"
            >
              <MessageSquare className="h-4 w-4" aria-hidden="true" />
              Ouvrir la messagerie
            </button>
          )}
        </div>
      </section>
    );
  }

  return (
    <div className="space-y-6">
      <div className="hidden print-only border-b-2 border-[#1E3A8A] pb-4 mb-6">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-xl font-bold text-[#1E3A8A]">{brandName}</p>
            <p className="text-xs text-slate-600">{studioSubtitle}</p>
            {contactPhone && <p className="mt-1 text-xs text-slate-500">{contactPhone}</p>}
          </div>
          <div className="text-right">
            <p className="text-sm font-bold text-slate-900">
              Récapitulatif de Projet Photo Scolaire
            </p>
            <p className="mt-0.5 text-xs text-slate-500 tabular-nums">
              Édité le {new Intl.DateTimeFormat('fr-FR').format(new Date())}
            </p>
          </div>
        </div>
      </div>

      <section className="rounded-2xl border border-slate-200 bg-white p-6 no-print">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-bold text-[#1E3A8A]">
              Récapitulatif &amp; validation de votre offre
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              Relisez les éléments sélectionnés pour{' '}
              <strong className="font-semibold text-slate-900">{activeSchool.schoolName}</strong>
              {activeSeason ? ` (${activeSeason.label} · ${activeSeason.priceTierLabel})` : ''}.
            </p>
          </div>

          <button
            type="button"
            onClick={() => onDownloadPdf()}
            className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-[#1E3A8A] hover:bg-slate-50 whitespace-nowrap shrink-0"
          >
            <FileDown className="h-4 w-4" aria-hidden="true" />
            Télécharger le récapitulatif en PDF
          </button>
        </div>
      </section>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 print-avoid-break">
        <section className="rounded-2xl border border-slate-200 bg-white p-6 print-clean-border">
          <div className="flex items-baseline justify-between gap-2 pb-3 border-b border-slate-100">
            <h3 className="text-base font-bold text-[#1E3A8A]">Établissement &amp; conditions</h3>
            <button
              type="button"
              onClick={() => onJumpToStep(3)}
              className="text-xs font-medium text-[#1E3A8A] hover:underline no-print"
            >
              Modifier
            </button>
          </div>

          <dl className="mt-4 space-y-2.5 text-sm">
            <div className="flex justify-between gap-4">
              <dt className="text-slate-500 shrink-0">École</dt>
              <dd className="text-right font-semibold text-slate-900">
                {activeSchool.schoolName}
                {activeSchool.city ? `, ${activeSchool.city}` : ''}
              </dd>
            </div>
            {activeSchool.contactName && (
              <div className="flex justify-between gap-4">
                <dt className="text-slate-500 shrink-0">Responsable</dt>
                <dd className="text-right font-medium text-slate-800">
                  {activeSchool.contactName}
                </dd>
              </div>
            )}
            <div className="flex justify-between gap-4">
              <dt className="text-slate-500 shrink-0">Fratries</dt>
              <dd className="text-right text-slate-700">
                {shootConditions.siblings === 'oui' ? 'Oui, avec fratries' : 'Non, sans fratries'}
              </dd>
            </div>
            {shootConditions.accessHours && (
              <div className="flex justify-between gap-4">
                <dt className="text-slate-500 shrink-0">Accès installation</dt>
                <dd className="text-right text-slate-700">{shootConditions.accessHours}</dd>
              </div>
            )}
            {shootConditions.notes && (
              <div className="pt-3 border-t border-slate-100">
                <dt className="text-xs font-medium text-slate-500">Consignes particulières</dt>
                <dd className="mt-1 text-sm text-slate-700 leading-relaxed">
                  {shootConditions.notes}
                </dd>
              </div>
            )}
          </dl>
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-6 space-y-5 print-clean-border">
          <div>
            <div className="flex items-baseline justify-between gap-2 pb-2 border-b border-slate-100">
              <h3 className="text-base font-bold text-[#1E3A8A]">Dates de prise de vue</h3>
              <button
                type="button"
                onClick={() => onJumpToStep(3)}
                className="text-xs font-medium text-[#1E3A8A] hover:underline no-print"
              >
                Modifier
              </button>
            </div>
            {selectedDates.length > 0 ? (
              <ul className="mt-3 space-y-1 text-sm font-medium text-emerald-800">
                {selectedDates.map((iso) => (
                  <li key={iso}>{capitalizeFirst(formatFrenchDateLong(iso))}</li>
                ))}
              </ul>
            ) : (
              <p className="mt-3 text-sm text-red-700">Aucune date sélectionnée</p>
            )}
          </div>

          <div className="pt-4 border-t border-slate-100">
            <h3 className="text-sm font-bold text-[#1E3A8A]">Fond studio sélectionné</h3>
            {selectedBackdrop ? (
              <div className="mt-2.5 flex items-center gap-3.5">
                {selectedBackdrop.imageUrl && (
                  <img
                    src={selectedBackdrop.imageUrl}
                    alt={selectedBackdrop.name}
                    referrerPolicy="no-referrer"
                    className="h-14 w-20 rounded-lg object-cover border border-slate-200 shrink-0"
                  />
                )}
                <div>
                  <p className="text-sm font-semibold text-slate-900">{selectedBackdrop.name}</p>
                  <p className="text-xs text-slate-500">{selectedBackdrop.subtitle}</p>
                </div>
              </div>
            ) : (
              <p className="mt-2 text-sm text-slate-500">Non sélectionné</p>
            )}
          </div>

          <div className="pt-4 border-t border-slate-100">
            <div className="flex items-baseline justify-between gap-2">
              <h3 className="text-sm font-bold text-[#1E3A8A]">Conditionnement</h3>
              <button
                type="button"
                onClick={() => onJumpToStep(2)}
                className="text-xs font-medium text-[#1E3A8A] hover:underline no-print"
              >
                Modifier
              </button>
            </div>
            {selectedPackaging && (
              <div className="mt-2 flex items-baseline justify-between gap-3">
                <div>
                  <p className="text-sm font-semibold text-slate-900">{selectedPackaging.name}</p>
                  <p className="text-xs text-slate-500">{selectedPackaging.highlight}</p>
                </div>
                <span className="font-mono text-sm font-semibold text-slate-900 tabular-nums whitespace-nowrap shrink-0">
                  {selectedPackaging.unitCost === 0
                    ? 'Inclus (0,00 €)'
                    : selectedPackaging.unitCost < 0
                    ? `-${formatEuro(Math.abs(selectedPackaging.unitCost))} / cde`
                    : `+${formatEuro(selectedPackaging.unitCost)} / cde`}
                </span>
              </div>
            )}
          </div>
        </section>
      </div>

      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white print-clean-border">
        <div className="flex items-baseline justify-between gap-2 border-b border-slate-100 px-6 py-4">
          <div>
            <h3 className="text-base font-bold text-[#1E3A8A]">
              Catalogue retenu ({activeProducts.length} article
              {activeProducts.length > 1 ? 's' : ''})
            </h3>
          </div>
          <button
            type="button"
            onClick={() => onJumpToStep(1)}
            className="text-xs font-medium text-[#1E3A8A] hover:underline no-print whitespace-nowrap shrink-0"
          >
            Ajuster les tarifs
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-slate-100 bg-slate-50/70 text-xs font-semibold text-slate-500">
                <th className="py-3 pl-6 pr-4">Produit</th>
                {canViewPrices && (
                  <>
                    <th className="px-4 py-3 text-right whitespace-nowrap">Prix net photographe</th>
                    <th className="px-4 py-3 text-right whitespace-nowrap">Tarif familles</th>
                    <th className="py-3 pl-4 pr-6 text-right text-emerald-800 whitespace-nowrap">
                      Bénéfice école
                    </th>
                  </>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {CATALOG_CATEGORIES.map((category) => {
                const items = activeProducts.filter((p) => p.categoryId === category.id);
                if (items.length === 0) return null;

                return items.map((item, idx) => {
                  const profit = item.schoolPrice - item.netPrice;
                  return (
                    <tr key={item.id} className="hover:bg-slate-50/50">
                      <td className="py-3 pl-6 pr-4">
                        {idx === 0 && (
                          <span className="block text-[11px] font-semibold text-slate-400 mb-0.5">
                            {category.title}
                          </span>
                        )}
                        <span className="font-semibold text-slate-900">{item.name}</span>
                        <span className="block text-xs text-slate-500">{item.description}</span>
                      </td>
                      {canViewPrices && (
                        <>
                          <td className="px-4 py-3 text-right font-mono text-slate-500 tabular-nums whitespace-nowrap">
                            {formatEuro(item.netPrice)}
                          </td>
                          <td className="px-4 py-3 text-right font-mono font-semibold text-[#1E3A8A] tabular-nums whitespace-nowrap">
                            {formatEuro(item.schoolPrice)}
                          </td>
                          <td className="py-3 pl-4 pr-6 text-right font-mono font-semibold text-emerald-700 tabular-nums whitespace-nowrap">
                            +{formatEuro(profit)}
                          </td>
                        </>
                      )}
                    </tr>
                  );
                });
              })}
            </tbody>
          </table>
        </div>
      </section>

      {canViewPrices && (
        <section className="rounded-2xl border border-emerald-200/90 bg-white p-6 print-avoid-break print-clean-border">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-5 border-b border-slate-100">
            <div>
              <h3 className="text-base font-bold text-[#1E3A8A]">
                Projection indicative de bénéfice école / APE
              </h3>
              <p className="mt-1 text-xs text-slate-600 tabular-nums">
                Estimation sur {estimatedStudents} élèves, {participationRate} % de participation (
                {estimatedOrders} commandes) et {itemsPerOrder.toFixed(1)} article moyen par famille.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-5 no-print">
              <label className="flex items-center gap-2.5 text-xs font-medium text-slate-700">
                <span>Participation</span>
                <input
                  type="range"
                  min={30}
                  max={95}
                  step={5}
                  value={participationRate}
                  onChange={(e) => setParticipationRate(Number(e.target.value))}
                  className="w-24 accent-[#1E3A8A]"
                />
                <span className="w-9 text-right font-mono font-semibold text-[#1E3A8A] tabular-nums">
                  {participationRate}%
                </span>
              </label>

              <label className="flex items-center gap-2.5 text-xs font-medium text-slate-700">
                <span>Articles / cde</span>
                <input
                  type="range"
                  min={1}
                  max={2.5}
                  step={0.1}
                  value={itemsPerOrder}
                  onChange={(e) => setItemsPerOrder(Number(e.target.value))}
                  className="w-24 accent-[#1E3A8A]"
                />
                <span className="w-7 text-right font-mono font-semibold text-[#1E3A8A] tabular-nums">
                  {itemsPerOrder.toFixed(1)}
                </span>
              </label>
            </div>
          </div>

          <div className="mt-5 grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-slate-100">
            <div className="pb-4 sm:pb-0 sm:pr-6">
              <span className="block text-xs font-medium text-slate-500">Marge brute estimée</span>
              <span className="mt-1 block font-mono text-xl font-semibold text-slate-900 tabular-nums">
                {formatEuro(grossProfit)}
              </span>
            </div>

            <div className="py-4 sm:py-0 sm:px-6">
              <span className="block text-xs font-medium text-slate-500">
                Conditionnement ({estimatedOrders} commandes)
              </span>
              <span
                className={`mt-1 block font-mono text-xl font-semibold tabular-nums ${
                  packagingImpact <= 0 ? 'text-emerald-700' : 'text-slate-700'
                }`}
              >
                {packagingImpact === 0
                  ? '0,00 € (inclus)'
                  : packagingImpact < 0
                  ? `+${formatEuro(Math.abs(packagingImpact))} (économie)`
                  : `-${formatEuro(packagingImpact)}`}
              </span>
            </div>

            <div className="pt-4 sm:pt-0 sm:pl-6">
              <span className="block text-xs font-semibold text-emerald-800">
                Recette nette estimée pour l’école
              </span>
              <span className="mt-1 block font-mono text-2xl font-bold text-emerald-700 tabular-nums">
                +{formatEuro(netCooperativeProfit)}
              </span>
            </div>
          </div>
        </section>
      )}

      <section className="rounded-2xl border border-slate-200 bg-white p-6 no-print">
        {submitError && (
          <div
            role="alert"
            className="mb-4 flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50/90 px-4 py-3 text-sm text-red-800"
          >
            <AlertTriangle className="h-4 w-4 shrink-0 text-red-700 mt-0.5" aria-hidden="true" />
            <span>{submitError}</span>
          </div>
        )}

        {canValidate ? (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <p className="text-xs leading-relaxed text-slate-500 max-w-md">
              En validant, votre projet est transmis au photographe pour confirmation définitive des
              dates retenues.
            </p>

            <button
              type="button"
              disabled={submitting}
              onClick={handleValidate}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#1E3A8A] px-6 py-3 text-sm font-semibold text-white transition-colors hover:bg-blue-950 disabled:bg-slate-400 whitespace-nowrap"
            >
              {submitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  Validation en cours…
                </>
              ) : (
                <>
                  <Send className="h-4 w-4" aria-hidden="true" />
                  Valider ma configuration
                </>
              )}
            </button>
          </div>
        ) : (
          <div className="flex items-center gap-2.5 text-xs text-amber-900 bg-amber-50 border border-amber-200 rounded-xl px-4 py-3">
            <Lock className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>
              Seul le compte principal de l’établissement peut valider définitivement la commande.
            </span>
          </div>
        )}
      </section>
    </div>
  );
}
