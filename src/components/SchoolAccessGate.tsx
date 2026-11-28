import { useState } from 'react';
import type { User } from 'firebase/auth';
import { ArrowRight, KeyRound, LogIn, LogOut, Settings, ShieldCheck } from 'lucide-react';
import type { AuthorizedSchool } from '../types';

interface SchoolAccessGateProps {
  brandName: string;
  studioSubtitle: string;
  user: User | null;
  authLoading: boolean;
  isAdmin: boolean;
  matchingSchools: AuthorizedSchool[];
  allSchoolsForAdmin: AuthorizedSchool[];
  accessError: string;
  onGoogleSignIn: () => Promise<void>;
  onSignOut: () => Promise<void>;
  onVerifySchoolCode: (code: string) => void;
  onAdminSelectPreviewSchool: (school: AuthorizedSchool) => void;
  onOpenAdminConfig: () => void;
}

export default function SchoolAccessGate({
  brandName,
  studioSubtitle,
  user,
  authLoading,
  isAdmin,
  matchingSchools,
  allSchoolsForAdmin,
  accessError,
  onGoogleSignIn,
  onSignOut,
  onVerifySchoolCode,
  onAdminSelectPreviewSchool,
  onOpenAdminConfig,
}: SchoolAccessGateProps) {
  const [schoolCode, setSchoolCode] = useState('');
  const [signingIn, setSigningIn] = useState(false);

  const handleLogin = async () => {
    setSigningIn(true);
    try {
      await onGoogleSignIn();
    } finally {
      setSigningIn(false);
    }
  };

  const handleCodeSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!schoolCode.trim()) return;
    onVerifySchoolCode(schoolCode.trim());
  };

  return (
    <div className="min-h-[calc(100vh-73px)] flex items-center justify-center px-4 py-12">
      <div className="w-full max-w-xl rounded-2xl border border-slate-200 bg-white p-8">
        <p className="text-xs font-medium text-slate-500">
          Espace privé Direction d’école & APE · {studioSubtitle}
        </p>
        <h1 className="mt-1.5 text-2xl font-bold text-[#1E3A8A]">
          Configurateur de Projet Photo Scolaire
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-slate-600">
          L’accès au catalogue, aux tarifs et aux disponibilités est réservé aux établissements
          préalablement enregistrés par {brandName}.
        </p>

        {authLoading ? (
          <div className="mt-8 py-6 text-center text-sm text-slate-500">
            Vérification de votre session…
          </div>
        ) : !user ? (
          <div className="mt-7 space-y-4">
            <button
              type="button"
              disabled={signingIn}
              onClick={handleLogin}
              className="flex w-full items-center justify-center gap-2.5 rounded-xl bg-[#1E3A8A] px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-blue-950 disabled:bg-slate-400"
            >
              <LogIn className="h-4 w-4" aria-hidden="true" />
              {signingIn ? 'Connexion en cours…' : 'Se connecter avec le compte de l’école'}
            </button>
            <p className="text-xs text-slate-500 leading-relaxed">
              Utilisez l’adresse email communiquée à votre photographe. Le code d’accès
              établissement vous sera ensuite demandé.
            </p>
          </div>
        ) : (
          <div className="mt-6 space-y-6">
            <div className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/70 px-4 py-3">
              <div className="min-w-0">
                <p className="text-xs text-slate-500">Connecté en tant que</p>
                <p className="truncate text-sm font-semibold text-slate-900">{user.email}</p>
              </div>
              <button
                type="button"
                onClick={onSignOut}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50 hover:text-slate-900 whitespace-nowrap shrink-0"
              >
                <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                Changer de compte
              </button>
            </div>

            {/* Si c'est le photographe admin : raccourci Configuration + aperçu d'une école */}
            {isAdmin ? (
              <div className="space-y-5">
                <div className="rounded-xl border border-blue-200/80 bg-blue-50/40 p-4">
                  <div className="flex items-start gap-3">
                    <ShieldCheck className="h-5 w-5 text-[#1E3A8A] shrink-0 mt-0.5" aria-hidden="true" />
                    <div className="flex-1">
                      <p className="text-sm font-semibold text-[#1E3A8A]">
                        Compte photographe reconnu
                      </p>
                      <p className="mt-1 text-xs leading-relaxed text-slate-600">
                        Ouvrez le menu Configuration (roue crantée) pour ajouter vos écoles
                        autorisées, ajuster vos prix, gérer les fonds et consulter votre messagerie.
                      </p>
                      <button
                        type="button"
                        onClick={onOpenAdminConfig}
                        className="mt-3 inline-flex items-center gap-2 rounded-xl bg-[#1E3A8A] px-4 py-2 text-xs font-semibold text-white hover:bg-blue-950"
                      >
                        <Settings className="h-3.5 w-3.5" aria-hidden="true" />
                        Ouvrir la Configuration
                      </button>
                    </div>
                  </div>
                </div>

                {allSchoolsForAdmin.length > 0 && (
                  <div className="pt-2 border-t border-slate-100">
                    <p className="text-xs font-semibold text-slate-700 mb-2.5">
                      Aperçu rapide en tant qu’établissement autorisé :
                    </p>
                    <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 overflow-hidden">
                      {allSchoolsForAdmin.map((school) => (
                        <button
                          key={school.id}
                          type="button"
                          onClick={() => onAdminSelectPreviewSchool(school)}
                          className="flex w-full items-center justify-between gap-3 bg-white px-4 py-3 text-left hover:bg-slate-50 transition-colors"
                        >
                          <div className="min-w-0">
                            <p className="truncate text-sm font-semibold text-slate-900">
                              {school.schoolName}
                            </p>
                            <p className="truncate text-xs text-slate-500">
                              {[school.city, school.authorizedEmail, `Code : ${school.accessCode}`]
                                .filter(Boolean)
                                .join(' · ')}
                            </p>
                          </div>
                          <ArrowRight className="h-4 w-4 text-[#1E3A8A] shrink-0" aria-hidden="true" />
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            ) : matchingSchools.length === 0 ? (
              <div className="rounded-xl border border-red-200/80 bg-red-50/70 p-4 text-sm text-red-900 leading-relaxed">
                Cette adresse email n’est pas encore autorisée à accéder au configurateur. Merci de
                contacter votre photographe afin qu’il enregistre votre établissement dans son espace
                de configuration.
              </div>
            ) : (
              <form onSubmit={handleCodeSubmit} className="space-y-4">
                <div>
                  <label
                    htmlFor="school-access-code"
                    className="block text-xs font-semibold text-slate-700 mb-1.5"
                  >
                    Code d’accès établissement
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
                      autoComplete="off"
                      placeholder="Saisissez le code fourni par le photographe"
                      value={schoolCode}
                      onChange={(e) => setSchoolCode(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 bg-white pl-10 pr-4 py-2.5 text-sm font-mono uppercase tracking-wide text-slate-900 placeholder:font-sans placeholder:normal-case placeholder:tracking-normal placeholder:text-slate-400 focus:border-[#1E3A8A] focus:outline-none focus:ring-2 focus:ring-[#1E3A8A]/15"
                    />
                  </div>
                </div>

                {accessError && (
                  <p role="alert" className="text-xs font-medium text-red-700">
                    {accessError}
                  </p>
                )}

                <button
                  type="submit"
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#1E3A8A] px-5 py-3 text-sm font-semibold text-white hover:bg-blue-950"
                >
                  Accéder au configurateur
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </button>
              </form>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
