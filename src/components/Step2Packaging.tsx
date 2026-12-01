import { Check } from 'lucide-react';
import type { PackagingOption } from '../types';
import { formatEuro } from '../utils/formatters';

interface Step2PackagingProps {
  packagingOptions: PackagingOption[];
  selectedPackagingId: string;
  onSelectPackaging: (packagingId: string) => void;
  studentCount: string;
  demoMode?: boolean;
}

export default function Step2Packaging({
  packagingOptions,
  selectedPackagingId,
  onSelectPackaging,
  studentCount,
  demoMode = false,
}: Step2PackagingProps) {
  const parsedStudents = Number(studentCount);
  const sampleOrders =
    Number.isFinite(parsedStudents) && parsedStudents > 0
      ? Math.round(parsedStudents * 0.75)
      : 150;

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-6">
      <div className="pb-5 border-b border-slate-100">
        <h2 className="text-lg font-bold text-[#1E3A8A]">
          Choix du conditionnement des pochettes
        </h2>
        <p className="mt-1 text-sm text-slate-600">
          La <strong>Pochette Éco simple</strong> est déjà comprise dans le prix des produits. Les
          options en dessous réduisent le coût et augmentent la marge de l’école.
        </p>
      </div>

      <div className="mt-2 divide-y divide-slate-100">
        {packagingOptions.map((option) => {
          const isSelected = selectedPackagingId === option.id;
          const isIncluded = option.unitCost === 0;
          const isCheaper = option.unitCost < 0;
          const estimatedDelta = Math.abs(option.unitCost) * sampleOrders;

          return (
            <button
              key={option.id}
              type="button"
              onClick={() => onSelectPackaging(option.id)}
              aria-pressed={isSelected}
              className={`group flex w-full flex-col sm:flex-row sm:items-center justify-between gap-4 py-5 px-4 -mx-4 first:mt-2 rounded-xl text-left transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E3A8A] ${
                isSelected ? 'bg-blue-50/45' : 'hover:bg-slate-50/80'
              }`}
            >
              <div className="flex items-start gap-3.5 min-w-0">
                <span
                  className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border transition-colors ${
                    isSelected
                      ? 'border-[#1E3A8A] bg-[#1E3A8A] text-white'
                      : 'border-slate-300 bg-white group-hover:border-slate-400'
                  }`}
                >
                  {isSelected && <Check className="h-3.5 w-3.5" aria-hidden="true" />}
                </span>

                <div className="min-w-0">
                  <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                    <span className="text-base font-bold text-[#1E3A8A]">{option.name}</span>
                    {!demoMode && option.highlight && (
                      <>
                        <span aria-hidden="true" className="text-slate-300">
                          ·
                        </span>
                        <span
                          className={`text-xs font-semibold ${
                            isIncluded || isCheaper ? 'text-emerald-700' : 'text-slate-600'
                          }`}
                        >
                          {option.highlight}
                        </span>
                      </>
                    )}
                  </div>

                  <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
                    {option.description}
                  </p>

                  {!demoMode && (
                    <p
                      className={`mt-1.5 text-xs font-medium ${
                        isIncluded || isCheaper ? 'text-emerald-700' : 'text-slate-500'
                      }`}
                    >
                      {isIncluded
                        ? 'Comprise dans le tarif des produits (0,00 € ajouté)'
                        : isCheaper
                        ? `Moins cher : +${formatEuro(Math.abs(option.unitCost))} ajouté à votre marge par commande`
                        : `Supplément ajouté : ${formatEuro(option.unitCost)} déduit par commande`}
                    </p>
                  )}
                </div>
              </div>

              <div className="pl-8 sm:pl-4 sm:text-right shrink-0">
                {demoMode ? (
                  <span
                    className={`inline-flex items-center rounded-lg px-3 py-1 text-xs font-semibold ${
                      isIncluded || isCheaper
                        ? 'bg-emerald-50 text-emerald-700'
                        : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    {isIncluded ? 'Incluse' : isCheaper ? 'Option économique' : 'Option premium'}
                  </span>
                ) : (
                  <>
                    <span className="block text-xs text-slate-500">
                      {isIncluded ? 'Comprise' : isCheaper ? 'Économie / cde' : 'Supplément / cde'}
                    </span>
                    <span
                      className={`mt-0.5 block font-mono text-lg font-semibold tabular-nums ${
                        isIncluded || isCheaper ? 'text-emerald-700' : 'text-slate-900'
                      }`}
                    >
                      {isIncluded
                        ? '0,00 €'
                        : isCheaper
                        ? `-${formatEuro(Math.abs(option.unitCost))}`
                        : `+${formatEuro(option.unitCost)}`}
                    </span>
                    {!isIncluded && (
                      <span className="mt-0.5 block text-xs text-slate-500 tabular-nums">
                        soit {isCheaper ? '+' : '-'}
                        {formatEuro(estimatedDelta)} pour ~{sampleOrders} cdes
                      </span>
                    )}
                  </>
                )}
              </div>
            </button>
          );
        })}
      </div>

      <p className="mt-6 pt-4 border-t border-slate-100 text-xs italic text-slate-500">
        Liste non exhaustive, évolutive selon vos besoins et les nouveautés de nos fournisseurs.
      </p>
    </section>
  );
}
