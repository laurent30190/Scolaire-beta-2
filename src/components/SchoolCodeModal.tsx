import { useState } from 'react';
import { CheckCircle2, KeyRound, Lock, X } from 'lucide-react';
import { changeSchoolOwnAccessCode } from '../services/firestoreService';
import type { AuthorizedSchool } from '../types';

interface SchoolCodeModalProps {
  isOpen: boolean;
  onClose: () => void;
  school: AuthorizedSchool;
  onSuccess: (newHashKey: string) => void;
}

export default function SchoolCodeModal({
  isOpen,
  onClose,
  school,
  onSuccess,
}: SchoolCodeModalProps) {
  const [newCode, setNewCode] = useState('');
  const [confirmCode, setConfirmCode] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (newCode.trim().length < 4) {
      setError('Votre nouveau code doit contenir au moins 4 caractères.');
      return;
    }
    if (newCode.trim().toUpperCase() !== confirmCode.trim().toUpperCase()) {
      setError('Les deux codes saisis ne sont pas identiques.');
      return;
    }

    setSaving(true);
    try {
      const newHashKey = await changeSchoolOwnAccessCode(school, newCode.trim());
      setDone(true);
      setNewCode('');
      setConfirmCode('');
      onSuccess(newHashKey);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Impossible de modifier votre code.');
    } finally {
      setSaving(false);
    }
  };

  const handleClose = () => {
    setDone(false);
    setError('');
    setNewCode('');
    setConfirmCode('');
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-xs no-print"
      role="dialog"
      aria-modal="true"
      aria-labelledby="school-code-title"
      onClick={handleClose}
    >
      <div
        className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-50 text-[#1E3A8A]">
              <KeyRound className="h-4 w-4" aria-hidden="true" />
            </span>
            <div>
              <h2 id="school-code-title" className="text-base font-bold text-[#1E3A8A]">
                Modifier mon code d’accès
              </h2>
              <p className="text-xs text-slate-500">{school.schoolName}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            aria-label="Fermer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {done ? (
          <div className="mt-5 space-y-4 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-emerald-50 text-emerald-700">
              <CheckCircle2 className="h-7 w-7" aria-hidden="true" />
            </div>
            <p className="text-sm font-semibold text-slate-900">
              Votre nouveau code personnel est actif !
            </p>
            <p className="text-xs text-slate-500 leading-relaxed">
              Ce code est confidentiel (même votre photographe ne peut pas le voir). Notez-le
              bien. En cas d’oubli, votre photographe pourra simplement l’effacer et vous en
              attribuer un nouveau.
            </p>
            <button
              type="button"
              onClick={handleClose}
              className="w-full rounded-xl bg-[#1E3A8A] px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-950"
            >
              Fermer
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-5 space-y-4">
            <div className="flex items-start gap-2 rounded-xl border border-blue-200 bg-blue-50/50 px-3.5 py-2.5 text-xs text-[#1E3A8A]">
              <Lock className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
              <span>
                Votre code est confidentiel : personne (pas même le photographe) ne peut le lire.
                En cas de perte, demandez simplement au photographe de vous en créer un nouveau.
              </span>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Nouveau code d’accès (4 caractères min.)
              </label>
              <input
                type="password"
                required
                minLength={4}
                maxLength={32}
                autoFocus
                value={newCode}
                onChange={(e) => setNewCode(e.target.value)}
                placeholder="Saisissez votre code personnel"
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#1E3A8A] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Confirmez le nouveau code
              </label>
              <input
                type="password"
                required
                minLength={4}
                maxLength={32}
                value={confirmCode}
                onChange={(e) => setConfirmCode(e.target.value)}
                placeholder="Retapez le même code"
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#1E3A8A] focus:outline-none"
              />
            </div>

            {error && (
              <p className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={saving}
              className="w-full rounded-xl bg-[#1E3A8A] px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-950 disabled:bg-slate-400"
            >
              {saving ? 'Enregistrement…' : 'Enregistrer mon nouveau code'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
