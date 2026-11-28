import { X } from 'lucide-react';

interface ResetModalProps {
  isOpen: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}

export default function ResetModal({ isOpen, onCancel, onConfirm }: ResetModalProps) {
  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-xs no-print"
      role="dialog"
      aria-modal="true"
      aria-labelledby="reset-modal-title"
    >
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-lg">
        <div className="flex items-start justify-between gap-4">
          <h2 id="reset-modal-title" className="text-lg font-bold text-[#1E3A8A]">
            Recommencer une configuration ?
          </h2>
          <button
            type="button"
            onClick={onCancel}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E3A8A]"
            aria-label="Fermer la fenêtre"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className="mt-2.5 text-sm leading-relaxed text-slate-600">
          Les dates choisies, les informations de votre établissement, le conditionnement et vos
          tarifs personnalisés seront remis à zéro.
        </p>

        <div className="mt-6 flex items-center justify-end gap-3">
          <button
            type="button"
            onClick={onCancel}
            className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0"
          >
            Annuler
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className="rounded-xl bg-[#1E3A8A] px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-blue-950 whitespace-nowrap shrink-0"
          >
            Réinitialiser le projet
          </button>
        </div>
      </div>
    </div>
  );
}
