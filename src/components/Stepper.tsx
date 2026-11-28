import { Check } from 'lucide-react';
import type { StepNumber } from '../types';

interface StepItem {
  number: StepNumber;
  title: string;
  subtitle: string;
}

const STEPS: StepItem[] = [
  { number: 1, title: 'Catalogue & Tarifs', subtitle: 'Votre marge sur mesure' },
  { number: 2, title: 'Conditionnement', subtitle: 'Livraison des pochettes' },
  { number: 3, title: 'Prise de vue & Date', subtitle: 'Fond, dates & consignes' },
  { number: 4, title: 'Récapitulatif', subtitle: 'Validation & PDF' },
];

interface StepperProps {
  currentStep: StepNumber;
  maxVisitedStep: StepNumber;
  onStepClick: (step: StepNumber) => void;
}

export default function Stepper({ currentStep, maxVisitedStep, onStepClick }: StepperProps) {
  const progressPercent = ((currentStep - 1) / (STEPS.length - 1)) * 100;

  return (
    <nav aria-label="Progression du configurateur" className="no-print">
      <div className="mb-4 h-1 w-full overflow-hidden rounded-full bg-slate-200/80">
        <div
          className="h-full bg-[#1E3A8A] transition-transform duration-300 ease-out origin-left"
          style={{ transform: `scaleX(${Math.max(0.08, progressPercent / 100)})` }}
        />
      </div>

      <ol className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {STEPS.map((step) => {
          const isCompleted = currentStep > step.number;
          const isCurrent = currentStep === step.number;
          const isReachable = step.number <= maxVisitedStep || step.number <= currentStep;

          return (
            <li key={step.number}>
              <button
                type="button"
                disabled={!isReachable}
                onClick={() => isReachable && onStepClick(step.number)}
                aria-current={isCurrent ? 'step' : undefined}
                className={`group flex w-full items-center gap-3 rounded-xl border px-3.5 py-3 text-left transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E3A8A] ${
                  isCurrent
                    ? 'border-[#1E3A8A] bg-white'
                    : isCompleted
                    ? 'border-emerald-200/90 bg-white hover:border-emerald-300 cursor-pointer'
                    : isReachable
                    ? 'border-slate-200 bg-white hover:border-slate-300 cursor-pointer'
                    : 'border-slate-200/70 bg-slate-50/70 opacity-60 cursor-not-allowed'
                }`}
              >
                <span
                  className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-semibold tabular-nums transition-colors ${
                    isCompleted
                      ? 'bg-emerald-600 text-white'
                      : isCurrent
                      ? 'bg-[#1E3A8A] text-white'
                      : 'bg-slate-100 text-slate-500'
                  }`}
                >
                  {isCompleted ? <Check className="h-4 w-4" aria-hidden="true" /> : step.number}
                </span>

                <span className="min-w-0">
                  <span
                    className={`block truncate text-sm font-semibold ${
                      isCurrent
                        ? 'text-[#1E3A8A]'
                        : isCompleted
                        ? 'text-slate-900'
                        : 'text-slate-600'
                    }`}
                  >
                    {step.title}
                  </span>
                  <span className="hidden sm:block truncate text-xs text-slate-500">
                    {step.subtitle}
                  </span>
                </span>
              </button>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
