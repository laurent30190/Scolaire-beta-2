import { useEffect, useState } from 'react';
import type { User } from 'firebase/auth';
import { Lock, LogIn, ShieldAlert, X } from 'lucide-react';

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
  const [statusLoading, setStatusLoading] = useState(true);
  const [codeConfigured, setCodeConfigured] = useState(true);
  const [codeInput, setCodeInput] = useState('');
  const [confirmCodeInput, setConfirmCodeInput] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    let active = true;
    setStatusLoading(true);
    setError('');
    setCodeInput('');
    setConfirmCodeInput('');

    fetch('/api/admin-code/status')
      .then((res) => res.json())
      .then((data: { configured?: boolean }) => {
        if (active) {
          setCodeConfigured(Boolean(data.configured));
          setStatusLoading(false);
        }
      })
      .catch(() => {
        if (active) {
          setCodeConfigured(true);
          setStatusLoading(false);
        }
      });

    return () => {
      active = false;
    };
  }, [isOpen]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!codeConfigured && codeInput.trim() !== confirmCodeInput.trim()) {
      setError('Les deux codes ne correspondent pas.');
      return;
    }

    setSubmitting(true);
    try {
      const endpoint = codeConfigured ? '/api/admin-code/verify' : '/api/admin-code/setup';
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: codeInput.trim() }),
      });

      const data = (await res.json()) as { ok?: boolean; token?: string; error?: string };
      if (!res.ok || !data.token) {
        setError(data.error || 'Code refusé.');
        return;
      }

      onUnlocked(data.token);
    } catch {
      setError('Impossible de vérifier le code pour le moment.');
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
            <div className="flex items-start gap-3 rounded-xl border border-red-200 bg-red-50/80 p-4 text-sm text-red-900">
              <ShieldAlert className="h-5 w-5 shrink-0 text-red-700 mt-0.5" aria-hidden="true" />
              <p>
                Cet espace est strictement réservé au compte administrateur du photographe. Le
                compte connecté ({user.email}) n’a pas les droits de configuration.
              </p>
            </div>
          ) : statusLoading ? (
            <p className="py-6 text-center text-sm text-slate-500">Chargement…</p>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              {!codeConfigured ? (
                <p className="text-sm text-slate-600 leading-relaxed">
                  Première ouverture : définissez le code secret qui verrouillera votre menu
                  Configuration (4 à 32 caractères).
                </p>
              ) : (
                <p className="text-sm text-slate-600">
                  Saisissez votre code secret pour ouvrir la configuration.
                </p>
              )}

              <div>
                <label
                  htmlFor="admin-config-code"
                  className="block text-xs font-semibold text-slate-700 mb-1.5"
                >
                  {codeConfigured ? 'Code de configuration' : 'Créer votre code secret'}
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

              {!codeConfigured && (
                <div>
                  <label
                    htmlFor="admin-config-code-confirm"
                    className="block text-xs font-semibold text-slate-700 mb-1.5"
                  >
                    Confirmer le code secret
                  </label>
                  <input
                    id="admin-config-code-confirm"
                    type="password"
                    required
                    minLength={4}
                    maxLength={32}
                    value={confirmCodeInput}
                    onChange={(e) => setConfirmCodeInput(e.target.value)}
                    placeholder="••••••••"
                    className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#1E3A8A] focus:outline-none focus:ring-2 focus:ring-[#1E3A8A]/15"
                  />
                </div>
              )}

              {error && (
                <p role="alert" className="text-xs font-medium text-red-700">
                  {error}
                </p>
              )}

              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-50"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="rounded-xl bg-[#1E3A8A] px-4 py-2 text-sm font-semibold text-white hover:bg-blue-950 disabled:bg-slate-400"
                >
                  {submitting
                    ? 'Vérification…'
                    : codeConfigured
                    ? 'Déverrouiller'
                    : 'Enregistrer et ouvrir'}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
