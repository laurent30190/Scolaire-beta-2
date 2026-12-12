import { Check } from 'lucide-react';
import type { StepNumber } from '../types';

interface StepperProps {
  currentStep: StepNumber;
  maxVisitedStep: StepNumber;
  onStepClick: (step: StepNumber) => void;
}

const STEPS: Array<{ number: StepNumber; title: string; subtitle: string }> = [
  { number: 1, title: 'Catalogue', subtitle: 'Votre marge sur mesure' },
  { number: 2, title: 'Conditionnement', subtitle: 'Livraison des pochettes' },
  { number: 3, title: 'Prise de vue', subtitle: 'Fond & consignes' },
  { number: 4, title: 'Date', subtitle: 'Jour de séance' },
  { number: 5, title: 'Récapitulatif', subtitle: 'Validation & PDF' },
];

export default function Stepper({ currentStep, onStepClick, maxVisitedStep }: StepperProps) {
  return (
    <nav aria-label="Progression du configurateur" className="w-full py-2 no-print">
      <ol className="grid grid-cols-2 sm:grid-cols-5 gap-2 sm:gap-3">
        {STEPS.map((step) => {
          const isCompleted = currentStep > step.number;
          const isCurrent = currentStep === step.number;
          const isClickable = step.number <= maxVisitedStep;

          return (
            <li key={step.number} className={step.number === 5 ? 'col-span-2 sm:col-span-1' : ''}>
              <button
                type="button"
                disabled={!isClickable}
                onClick={() => isClickable && onStepClick(step.number)}
                className={`group flex w-full items-center gap-2.5 rounded-xl border p-2.5 sm:p-3 text-left transition-all ${
                  isCurrent
                    ? 'border-[#1E3A8A] bg-white shadow-sm ring-1 ring-[#1E3A8A]/10'
                    : isCompleted
                    ? 'border-emerald-200 bg-emerald-50/50 hover:bg-emerald-50 cursor-pointer'
                    : isClickable
                    ? 'border-slate-200 bg-white hover:border-slate-300 cursor-pointer'
                    : 'border-slate-200/70 bg-slate-50/70 opacity-60 cursor-not-allowed'
                }`}
              >
                <span
                  className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-semibold transition-colors ${
                    isCompleted
                      ? 'bg-emerald-600 text-white'
                      : isCurrent
                      ? 'bg-[#1E3A8A] text-white'
                      : 'bg-slate-200 text-slate-600'
                  }`}
                >
                  {isCompleted ? <Check className="h-4 w-4" aria-hidden="true" /> : step.number}
                </span>

                <div className="min-w-0">
                  <p
                    className={`truncate text-xs sm:text-sm font-semibold ${
                      isCurrent
                        ? 'text-[#1E3A8A]'
                        : isCompleted
                        ? 'text-emerald-800'
                        : 'text-slate-600'
                    }`}
                  >
                    {step.title}
                  </p>
                  <p className="hidden lg:block truncate text-[11px] text-slate-500">
                    {step.subtitle}
                  </p>
                </div>
              </button>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
