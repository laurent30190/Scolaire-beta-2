import { Check } from 'lucide-react';
import type { PackagingOption } from '../types';
import { formatEuro } from '../utils/formatters';

interface Step2PackagingProps {
  packagingOptions: PackagingOption[];
  selectedPackagingId: string;
  onSelectPackaging: (packagingId: string) => void;
  studentCount: string;
}

export default function Step2Packaging({
  packagingOptions,
  selectedPackagingId,
  onSelectPackaging,
  studentCount,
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
          Définissez comment les tirages seront présentés et remis aux familles. Le coût unitaire
          s’applique par commande passée et se déduit de la marge finale de l’école.
        </p>
      </div>

      <div className="mt-2 divide-y divide-slate-100">
        {packagingOptions.map((option) => {
          const isSelected = selectedPackagingId === option.id;
          const isFree = option.unitCost === 0;
          const estimatedTotalForSchool = option.unitCost * sampleOrders;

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
                    {option.highlight && (
                      <>
                        <span aria-hidden="true" className="text-slate-300">
                          ·
                        </span>
                        <span
                          className={`text-xs font-semibold ${
                            option.isEco || isFree ? 'text-emerald-700' : 'text-slate-500'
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

                  <p
                    className={`mt-1.5 text-xs font-medium ${
                      isFree ? 'text-emerald-700' : 'text-slate-500'
                    }`}
                  >
                    {option.impactLabel ||
                      (isFree
                        ? 'Aucun frais de conditionnement (0,00 €)'
                        : `Coût déduit de la marge école : ${formatEuro(option.unitCost)} par commande`)}
                  </p>
                </div>
              </div>

              <div className="pl-8 sm:pl-4 sm:text-right shrink-0">
                <span className="block text-xs text-slate-500">Coût par commande</span>
                <span
                  className={`mt-0.5 block font-mono text-lg font-semibold tabular-nums ${
                    isFree ? 'text-emerald-700' : 'text-slate-900'
                  }`}
                >
                  {formatEuro(option.unitCost)}
                </span>
                <span className="mt-0.5 block text-xs text-slate-500 tabular-nums">
                  soit {formatEuro(estimatedTotalForSchool)} pour ~{sampleOrders} cdes
                </span>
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
