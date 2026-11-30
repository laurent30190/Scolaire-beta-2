import { useState } from 'react';
import type { User } from 'firebase/auth';
import { Lock, X } from 'lucide-react';
import { unlockPhotographerWithCode } from '../services/firestoreService';

interface AdminConfigGateModalProps {
  isOpen: boolean;
  onClose: () => void;
  user?: User | null;
  isAdmin?: boolean;
  onGoogleSignIn?: () => Promise<void>;
  onUnlocked: (token: string) => void;
}

export default function AdminConfigGateModal({
  isOpen,
  onClose,
  onUnlocked,
}: AdminConfigGateModalProps) {
  const [codeInput, setCodeInput] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);

    try {
      const token = await unlockPhotographerWithCode(codeInput.trim());
      setCodeInput('');
      onUnlocked(token);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Code incorrect.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-xs no-print"
      role="dialog"
      aria-modal="true"
      aria-labelledby="admin-gate-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-50 text-[#1E3A8A]">
              <Lock className="h-4 w-4" aria-hidden="true" />
            </span>
            <div>
              <h2 id="admin-gate-title" className="text-base font-bold text-[#1E3A8A]">
                Espace Photographe
              </h2>
              <p className="text-xs text-slate-500">Entrez votre code secret (sans compte Google)</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            aria-label="Fermer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div>
            <label
              htmlFor="admin-config-code"
              className="block text-xs font-semibold text-slate-700 mb-1.5"
            >
              Code photographe
            </label>
            <input
              id="admin-config-code"
              type="password"
              required
              autoFocus
              value={codeInput}
              onChange={(e) => setCodeInput(e.target.value)}
              placeholder="Saisissez votre code (ex : Lauser-2030)"
              className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#1E3A8A] focus:outline-none focus:ring-2 focus:ring-[#1E3A8A]/15"
            />
          </div>

          {error && (
            <p className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-xl bg-[#1E3A8A] px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-950 disabled:bg-slate-400"
          >
            {submitting ? 'Vérification…' : 'Ouvrir la configuration'}
          </button>
        </form>
      </div>
    </div>
  );
}
