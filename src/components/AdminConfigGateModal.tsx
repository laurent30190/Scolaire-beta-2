import { useState } from 'react';
import type { User } from 'firebase/auth';
import { Lock, LogIn, ShieldAlert, X } from 'lucide-react';

// Code d'accès photographe (modifiable ici directement sur GitHub)
const ADMIN_ACCESS_CODE = 'LS182sl';

interface AdminConfigGateModalProps {
  isOpen: boolean;
  onClose: () => void;
  user: User | null;
  isAdmin: boolean;
  onGoogleSignIn: () => Promise<void>;
  onUnlocked: (token: string) => void;
}

export default function AdminConfigGateModal({
  isOpen,
  onClose,
  user,
  isAdmin,
  onGoogleSignIn,
  onUnlocked,
}: AdminConfigGateModalProps) {
  const [codeInput, setCodeInput] = useState('');
  const [error, setError] = useState('');

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (codeInput.trim() !== ADMIN_ACCESS_CODE) {
      setError('Code de configuration incorrect.');
      return;
    }

    setCodeInput('');
    onUnlocked('admin-unlocked');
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
                Configuration Photographe
              </h2>
              <p className="text-xs text-slate-500">Accès protégé par code</p>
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

        <div className="mt-5">
          {!user ? (
            <div className="space-y-4">
              <p className="text-sm text-slate-600 leading-relaxed">
                Connectez-vous d’abord avec votre compte photographe administrateur pour accéder à
                la configuration.
              </p>
              <button
                type="button"
                onClick={onGoogleSignIn}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#1E3A8A] px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-950"
              >
                <LogIn className="h-4 w-4" aria-hidden="true" />
                Connexion photographe
              </button>
            </div>
          ) : !isAdmin ? (
            <div className="flex items-start gap-3 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">
              <ShieldAlert className="h-5 w-5 shrink-0 mt-0.5" aria-hidden="true" />
              <p>
                Ce compte Google ({user.email}) n’est pas autorisé à accéder à la configuration
                photographe.
              </p>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label
                  htmlFor="admin-config-code"
                  className="block text-xs font-semibold text-slate-700 mb-1.5"
                >
                  Code de configuration
                </label>
                <input
                  id="admin-config-code"
                  type="password"
                  required
                  minLength={4}
                  maxLength={32}
                  autoFocus
                  value={codeInput}
                  onChange={(e) => setCodeInput(e.target.value)}
                  placeholder="••••••••"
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
                className="w-full rounded-xl bg-[#1E3A8A] px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-950"
              >
                Déverrouiller l’espace photographe
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
