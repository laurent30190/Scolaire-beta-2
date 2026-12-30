import { useState } from 'react';
import type { User } from 'firebase/auth';
import { ArrowRight, Eye, KeyRound, Lock, Settings, ShieldCheck } from 'lucide-react';
import { loginWithUniqueAccessCode } from '../services/firestoreService';
import type { AuthorizedSchool } from '../types';

interface SchoolAccessGateProps {
  brandName: string;
  studioSubtitle: string;
  user?: User | null;
  authLoading?: boolean;
  isAdmin: boolean;
  matchingSchools?: AuthorizedSchool[];
  allSchoolsForAdmin: AuthorizedSchool[];
  accessError: string;
  onGoogleSignIn?: () => Promise<void>;
  onSignOut?: () => Promise<void>;
  onVerifySchoolCode?: (code: string) => void;
  onLoginSuccess?: (school: AuthorizedSchool, role: 'school' | 'ape' | 'partner') => void;
  onStartDemo?: () => void;
  onAdminSelectPreviewSchool: (school: AuthorizedSchool) => void;
  onOpenAdminConfig: () => void;
}

export default function SchoolAccessGate({
  brandName,
  studioSubtitle,
  isAdmin,
  allSchoolsForAdmin,
  accessError,
  onVerifySchoolCode,
  onLoginSuccess,
  onStartDemo,
  onAdminSelectPreviewSchool,
  onOpenAdminConfig,
}: SchoolAccessGateProps) {
  const [schoolCode, setSchoolCode] = useState('');
  const [loading, setLoading] = useState(false);
  const [localError, setLocalError] = useState('');

  const handleCodeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = schoolCode.trim();
    if (!clean) return;

    if (!onLoginSuccess && onVerifySchoolCode) {
      onVerifySchoolCode(clean);
      return;
    }

    setLocalError('');
    setLoading(true);
    try {
      const result = await loginWithUniqueAccessCode(clean);
      onLoginSuccess?.(result.school, result.role);
    } catch (err) {
      setLocalError(
        err instanceof Error ? err.message : 'Code invalide ou accès désactivé.'
      );
    } finally {
      setLoading(false);
    }
  };

  const displayedError = localError || accessError;

  return (
    <div className="min-h-[calc(100vh-73px)] flex items-center justify-center px-4 py-12">
      <div className="w-full max-w-xl rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
        <p className="text-xs font-medium text-slate-500">
          Espace privé Direction d’école, APE &amp; Partenaires · {studioSubtitle}
        </p>
        <h1 className="mt-1.5 text-2xl font-bold text-[#1E3A8A]">
          Configurateur de Projet Photo Scolaire
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-slate-600">
          Saisissez simplement le code d’accès unique remis par <strong>{brandName}</strong>. Aucun
          compte Google n’est nécessaire.
        </p>

        {isAdmin ? (
          <div className="mt-6 space-y-5">
            <div className="rounded-xl border border-blue-200/80 bg-blue-50/40 p-4">
              <div className="flex items-start gap-3">
                <ShieldCheck className="h-5 w-5 text-[#1E3A8A] shrink-0 mt-0.5" aria-hidden="true" />
                <div className="flex-1">
                  <p className="text-sm font-semibold text-[#1E3A8A]">Espace photographe actif</p>
                  <p className="mt-1 text-xs leading-relaxed text-slate-600">
                    Ouvrez la Configuration pour gérer vos écoles, vos comptes APE et vos
                    Partenaires Pro.
                  </p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={onOpenAdminConfig}
                      className="inline-flex items-center gap-2 rounded-xl bg-[#1E3A8A] px-4 py-2 text-xs font-semibold text-white hover:bg-blue-950"
                    >
                      <Settings className="h-3.5 w-3.5" aria-hidden="true" />
                      Ouvrir la Configuration
                    </button>
                    {onStartDemo && (
                      <button
                        type="button"
                        onClick={onStartDemo}
                        className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                      >
                        <Eye className="h-3.5 w-3.5 text-[#1E3A8A]" aria-hidden="true" />
                        Lancer le mode DÉMO
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </div>

            {allSchoolsForAdmin.length > 0 && (
              <div className="pt-2 border-t border-slate-100">
                <p className="text-xs font-semibold text-slate-700 mb-2.5">
                  Aperçu rapide d’un compte :
                </p>
                <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 overflow-hidden">
                  {allSchoolsForAdmin.map((school) => {
                    const isConfidential =
                      school.accessCode === 'CONFIDENTIEL' || Boolean(school.customCodeHashKey);
                    return (
                      <button
                        key={school.id}
                        type="button"
                        onClick={() => onAdminSelectPreviewSchool(school)}
                        className="flex w-full items-center justify-between gap-3 bg-white px-4 py-3 text-left hover:bg-slate-50 transition-colors"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <p className="truncate text-sm font-semibold text-slate-900">
                              {school.schoolName}
                            </p>
                            {school.accountType === 'partner' && (
                              <span className="rounded bg-blue-50 border border-blue-200 px-1.5 py-0.5 text-[10px] font-semibold text-[#1E3A8A]">
                                Partenaire Pro
                              </span>
                            )}
                          </div>
                          <p className="truncate text-xs text-slate-500">
                            {[
                              school.city,
                              isConfidential
                                ? 'Code : Confidentiel (choisi par l’école)'
                                : `Code : ${school.accessCode}`,
                              school.apeEnabled && school.apeCode ? `APE : ${school.apeCode}` : '',
                            ]
                              .filter(Boolean)
                              .join(' · ')}
                          </p>
                        </div>
                        <ArrowRight className="h-4 w-4 text-[#1E3A8A] shrink-0" aria-hidden="true" />
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        ) : (
          <form onSubmit={handleCodeSubmit} className="mt-6 space-y-4">
            <div>
              <label
                htmlFor="school-access-code"
                className="block text-xs font-semibold text-slate-700 mb-1.5"
              >
                Code d’accès unique (École, APE ou Partenaire Pro)
              </label>
              <div className="relative">
                <KeyRound
                  className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400"
                  aria-hidden="true"
                />
                <input
                  id="school-access-code"
                  type="text"
                  required
                  autoFocus
                  autoComplete="off"
                  placeholder="Saisissez votre code d’accès"
                  value={schoolCode}
                  onChange={(e) => setSchoolCode(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-white pl-10 pr-4 py-3 text-sm font-mono uppercase tracking-wide text-slate-900 placeholder:font-sans placeholder:normal-case placeholder:tracking-normal placeholder:text-slate-400 focus:border-[#1E3A8A] focus:outline-none focus:ring-2 focus:ring-[#1E3A8A]/15"
                />
              </div>
            </div>

            {displayedError && (
              <p
                role="alert"
                className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700"
              >
                {displayedError}
              </p>
            )}

            <button
              type="submit"
              disabled={loading}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#1E3A8A] px-5 py-3 text-sm font-semibold text-white hover:bg-blue-950 disabled:bg-slate-400"
            >
              {loading ? 'Vérification…' : 'Accéder à mon espace'}
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>

            <div className="pt-4 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
              {onStartDemo ? (
                <button
                  type="button"
                  onClick={onStartDemo}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-[#1E3A8A] hover:bg-slate-50"
                >
                  <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                  Visite DÉMO (sans tarifs réels)
                </button>
              ) : (
                <span />
              )}

              <button
                type="button"
                onClick={onOpenAdminConfig}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-400 hover:text-[#1E3A8A]"
              >
                <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                Accès Photographe
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
