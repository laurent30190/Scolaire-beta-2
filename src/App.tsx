import { useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import { LogOut, MessageSquare, Settings } from 'lucide-react';
import { DEFAULT_PRIVATE_SETTINGS, DEFAULT_STUDIO_SETTINGS } from './config';
import AdminConfigGateModal from './components/AdminConfigGateModal';
import ConfigurationPanel from './components/ConfigurationPanel';
import MessagingDrawer from './components/MessagingDrawer';
import OfflineIndicator from './components/OfflineIndicator';
import PWAInstallButton from './components/PWAInstallButton';
import ResetModal from './components/ResetModal';
import SchoolAccessGate from './components/SchoolAccessGate';
import Step2Packaging from './components/Step2Packaging';
import Step3Catalog from './components/Step3Catalog';
import Step3ShootConditions from './components/Step3ShootConditions';
import Step4Summary from './components/Step4Summary';
import Stepper from './components/Stepper';
import SummarySidebar from './components/SummarySidebar';
import { ADMIN_EMAIL, auth, googleProvider } from './firebase';
import {
  ensureStudioSettingsSeeded,
  findAuthorizedSchoolsForEmail,
  loadSchoolProject,
  saveSchoolProject,
  subscribeToAllSchools,
  subscribeToPrivateSettings,
  subscribeToSchoolMessages,
  subscribeToStudioSettings,
} from './services/firestoreService';
import type {
  AuthorizedSchool,
  ConfiguredProduct,
  PhotographerPrivateSettings,
  SchoolMessage,
  ShootConditions,
  StepNumber,
  StudioCatalogSettings,
} from './types';
import { downloadSummaryPdf } from './utils/pdfGenerator';

const DEFAULT_SHOOT_CONDITIONS: ShootConditions = {
  siblings: 'oui',
  accessHours: '',
  notes: '',
};

const TOP_NAV_STEPS: Array<{ step: StepNumber; label: string }> = [
  { step: 1, label: 'Catalogue' },
  { step: 2, label: 'Conditionnement' },
  { step: 3, label: 'Prise de vue & Date' },
  { step: 4, label: 'Récapitulatif' },
];

export default function App() {
  // --- AUTHENTIFICATION ---
  const [user, setUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [matchingSchools, setMatchingSchools] = useState<AuthorizedSchool[]>([]);
  const [allSchoolsAdmin, setAllSchoolsAdmin] = useState<AuthorizedSchool[]>([]);
  const [activeSchool, setActiveSchool] = useState<AuthorizedSchool | null>(null);
  const [accessError, setAccessError] = useState('');

  // --- CONFIGURATION PHOTOGRAPHE (ROUE CRANTÉE + CODE) ---
  const [adminGateOpen, setAdminGateOpen] = useState(false);
  const [adminSessionToken, setAdminSessionToken] = useState<string | null>(null);
  const [showAdminConfig, setShowAdminConfig] = useState(false);

  // --- DONNÉES STUDIO DYNAMIQUES (FIRESTORE) ---
  const [studioSettings, setStudioSettings] = useState<StudioCatalogSettings>(
    DEFAULT_STUDIO_SETTINGS
  );
  const [privateSettings, setPrivateSettings] = useState<PhotographerPrivateSettings>(
    DEFAULT_PRIVATE_SETTINGS
  );

  // --- ÉTAT DU PARCOURS ÉCOLE (4 ÉTAPES) ---
  const [currentStep, setCurrentStep] = useState<StepNumber>(1);
  const [maxVisitedStep, setMaxVisitedStep] = useState<StepNumber>(1);
  const [products, setProducts] = useState<ConfiguredProduct[]>(() =>
    DEFAULT_STUDIO_SETTINGS.products.map((p) => ({
      ...p,
      included: p.defaultIncluded,
      schoolPrice: p.recommendedPrice,
    }))
  );
  const [selectedPackagingId, setSelectedPackagingId] = useState<string>(
    DEFAULT_STUDIO_SETTINGS.packagingOptions[1]?.id ?? ''
  );
  const [selectedBackdropId, setSelectedBackdropId] = useState<string>(
    DEFAULT_STUDIO_SETTINGS.backdrops[0]?.id ?? ''
  );
  const [selectedDates, setSelectedDates] = useState<string[]>([]);
  const [shootConditions, setShootConditions] =
    useState<ShootConditions>(DEFAULT_SHOOT_CONDITIONS);
  const [projectStatus, setProjectStatus] = useState<'draft' | 'validated'>('draft');
  const [lastReference, setLastReference] = useState('');
  const [projectLoaded, setProjectLoaded] = useState(false);

  // --- MESSAGERIE IMMUABLE & MODALE RESET ---
  const [messages, setMessages] = useState<SchoolMessage[]>([]);
  const [messagingOpen, setMessagingOpen] = useState(false);
  const [resetModalOpen, setResetModalOpen] = useState(false);

  const saveTimerRef = useRef<number | null>(null);

  const isAdmin = Boolean(
    user?.email && user.emailVerified && user.email.toLowerCase() === ADMIN_EMAIL.toLowerCase()
  );

  // 1. Suivi Firebase Auth
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (firebaseUser) => {
      setUser(firebaseUser);
      setAuthLoading(false);
      if (!firebaseUser) {
        setActiveSchool(null);
        setMatchingSchools([]);
        setAllSchoolsAdmin([]);
        setShowAdminConfig(false);
        setAdminSessionToken(null);
      }
    });
    return () => unsub();
  }, []);

  // 2. Chargement des écoles autorisées selon l'utilisateur connecté
  useEffect(() => {
    if (!user || !user.email || !user.emailVerified) return;

    if (isAdmin) {
      void ensureStudioSettingsSeeded();
      const unsubSchools = subscribeToAllSchools(setAllSchoolsAdmin);
      const unsubStudio = subscribeToStudioSettings(setStudioSettings);
      const unsubPrivate = subscribeToPrivateSettings(setPrivateSettings);
      return () => {
        unsubSchools();
        unsubStudio();
        unsubPrivate();
      };
    }

    let active = true;
    findAuthorizedSchoolsForEmail(user.email)
      .then((found) => {
        if (active) {
          setMatchingSchools(found);
        }
      })
      .catch(() => {
        if (active) setMatchingSchools([]);
      });

    return () => {
      active = false;
    };
  }, [user, isAdmin]);

  // 2b. Synchronise silencieusement l'email de réception PDF vers le serveur dès le déverrouillage
  useEffect(() => {
    if (!adminSessionToken || !privateSettings.notificationEmail) return;
    void fetch('/api/admin/notification-email', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminSessionToken}`,
      },
      body: JSON.stringify({ email: privateSettings.notificationEmail }),
    }).catch(() => {
      // Non bloquant
    });
  }, [adminSessionToken, privateSettings.notificationEmail]);

  // 3. Abonnement aux paramètres studio pour une école autorisée connectée
  useEffect(() => {
    if (!user || isAdmin || matchingSchools.length === 0) return;
    const unsub = subscribeToStudioSettings(setStudioSettings);
    return () => unsub();
  }, [user, isAdmin, matchingSchools.length]);

  // 4. Synchronise la liste produits locale si le photographe met à jour le catalogue
  useEffect(() => {
    setProducts((prev) => {
      const byId = new Map(prev.map((item) => [item.id, item]));
      return studioSettings.products.map((base) => {
        const existing = byId.get(base.id);
        if (!existing) {
          return {
            ...base,
            included: base.defaultIncluded,
            schoolPrice: base.recommendedPrice,
          };
        }
        return {
          ...base,
          included: existing.included,
          schoolPrice: Math.max(base.netPrice, existing.schoolPrice),
        };
      });
    });

    if (
      studioSettings.packagingOptions.length > 0 &&
      !studioSettings.packagingOptions.some((o) => o.id === selectedPackagingId)
    ) {
      setSelectedPackagingId(studioSettings.packagingOptions[0].id);
    }

    const enabledBackdrops = studioSettings.backdrops.filter((b) => b.enabled !== false);
    if (
      enabledBackdrops.length > 0 &&
      !enabledBackdrops.some((b) => b.id === selectedBackdropId)
    ) {
      setSelectedBackdropId(enabledBackdrops[0].id);
    }
  }, [studioSettings, selectedPackagingId, selectedBackdropId]);

  // 5. Chargement du projet & messagerie de l'école active
  useEffect(() => {
    if (!activeSchool) {
      setProjectLoaded(false);
      setMessages([]);
      return;
    }

    let mounted = true;
    setProjectLoaded(false);

    loadSchoolProject(activeSchool.id)
      .then((saved) => {
        if (!mounted) return;
        if (saved) {
          setSelectedDates(Array.isArray(saved.selectedDates) ? saved.selectedDates : []);
          if (saved.selectedBackdropId) setSelectedBackdropId(saved.selectedBackdropId);
          if (saved.selectedPackagingId) setSelectedPackagingId(saved.selectedPackagingId);
          setShootConditions({
            siblings: saved.siblings === 'non' ? 'non' : 'oui',
            accessHours: saved.accessHours || '',
            notes: saved.notes || '',
          });
          setProjectStatus(saved.status === 'validated' ? 'validated' : 'draft');
          setLastReference(saved.lastReference || '');

          const selectionMap = new Map(
            (saved.catalogSelections ?? []).map((entry) => [entry.id, entry])
          );
          setProducts(
            studioSettings.products.map((base) => {
              const savedEntry = selectionMap.get(base.id);
              if (!savedEntry) {
                return {
                  ...base,
                  included: base.defaultIncluded,
                  schoolPrice: base.recommendedPrice,
                };
              }
              return {
                ...base,
                included: savedEntry.included,
                schoolPrice: Math.max(base.netPrice, savedEntry.schoolPrice),
              };
            })
          );
        } else {
          setSelectedDates([]);
          setShootConditions(DEFAULT_SHOOT_CONDITIONS);
          setProjectStatus('draft');
          setLastReference('');
          setProducts(
            studioSettings.products.map((base) => ({
              ...base,
              included: base.defaultIncluded,
              schoolPrice: base.recommendedPrice,
            }))
          );
        }
        setCurrentStep(1);
        setMaxVisitedStep(1);
        setProjectLoaded(true);
      })
      .catch(() => {
        if (mounted) setProjectLoaded(true);
      });

    const unsubMessages = subscribeToSchoolMessages(
      activeSchool.id,
      activeSchool.authorizedEmail,
      isAdmin,
      setMessages
    );

    return () => {
      mounted = false;
      unsubMessages();
    };
  }, [activeSchool?.id]);

  // 6. Auto-sauvegarde debounced du brouillon de l'école dans Firestore
  useEffect(() => {
    if (!activeSchool || !projectLoaded || showAdminConfig) return;

    if (saveTimerRef.current) {
      window.clearTimeout(saveTimerRef.current);
    }

    saveTimerRef.current = window.setTimeout(() => {
      void saveSchoolProject({
        school: activeSchool,
        selectedDates,
        selectedBackdropId,
        selectedPackagingId,
        shootConditions,
        products,
        status: projectStatus,
        lastReference,
      }).catch(() => {
        // Auto-save silencieux
      });
    }, 900);

    return () => {
      if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
    };
  }, [
    activeSchool,
    projectLoaded,
    showAdminConfig,
    selectedDates,
    selectedBackdropId,
    selectedPackagingId,
    shootConditions,
    products,
    projectStatus,
    lastReference,
  ]);

  // --- HANDLERS AUTH & ACCÈS ---
  const handleGoogleSignIn = async () => {
    setAccessError('');
    await signInWithPopup(auth, googleProvider);
  };

  const handleSignOut = async () => {
    await signOut(auth);
  };

  const handleVerifySchoolCode = (code: string) => {
    const normalized = code.trim().toUpperCase();
    const matched = matchingSchools.find(
      (s) => s.active && s.accessCode.trim().toUpperCase() === normalized
    );
    if (!matched) {
      setAccessError("Code d'accès établissement incorrect. Vérifiez le code remis par le photographe.");
      return;
    }
    setAccessError('');
    setActiveSchool(matched);
  };

  const handleOpenConfigGear = () => {
    if (isAdmin && adminSessionToken) {
      setShowAdminConfig(true);
      return;
    }
    setAdminGateOpen(true);
  };

  // --- HANDLERS PARCOURS ---
  const goToStep = (step: StepNumber) => {
    setCurrentStep(step);
    setMaxVisitedStep((prev) => (step > prev ? step : prev));
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleToggleDate = (isoDate: string) => {
    setSelectedDates((prev) => {
      const exists = prev.includes(isoDate);
      const next = exists ? prev.filter((d) => d !== isoDate) : [...prev, isoDate];
      return next.sort();
    });
  };

  const handleToggleProduct = (productId: string) => {
    setProducts((prev) =>
      prev.map((p) => (p.id === productId ? { ...p, included: !p.included } : p))
    );
  };

  const handleUpdatePrice = (productId: string, nextPrice: number) => {
    setProducts((prev) =>
      prev.map((p) =>
        p.id === productId ? { ...p, schoolPrice: Math.max(p.netPrice, nextPrice) } : p
      )
    );
  };

  const handleResetRecommended = () => {
    setProducts((prev) => prev.map((p) => ({ ...p, schoolPrice: p.recommendedPrice })));
  };

  const handleSelectAllProducts = () => {
    setProducts((prev) => prev.map((p) => ({ ...p, included: true })));
  };

  const handleConfirmReset = () => {
    setCurrentStep(1);
    setMaxVisitedStep(1);
    setSelectedDates([]);
    setShootConditions(DEFAULT_SHOOT_CONDITIONS);
    setSelectedPackagingId(studioSettings.packagingOptions[0]?.id ?? '');
    const firstEnabledBackdrop = studioSettings.backdrops.find((b) => b.enabled !== false);
    setSelectedBackdropId(firstEnabledBackdrop?.id ?? '');
    setProducts(
      studioSettings.products.map((p) => ({
        ...p,
        included: p.defaultIncluded,
        schoolPrice: p.recommendedPrice,
      }))
    );
    setProjectStatus('draft');
    setResetModalOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const selectedBackdrop = studioSettings.backdrops.find((b) => b.id === selectedBackdropId);
  const selectedPackaging = studioSettings.packagingOptions.find(
    (p) => p.id === selectedPackagingId
  );

  const handleDownloadPdf = (referenceOverride?: string) => {
    if (!activeSchool) return;
    const activeItems = products.filter((p) => p.included);
    downloadSummaryPdf({
      reference: referenceOverride || lastReference || 'BROUILLON',
      brandName: studioSettings.brandName,
      schoolName: activeSchool.schoolName,
      city: activeSchool.city,
      contactName: activeSchool.contactName,
      authorizedEmail: activeSchool.authorizedEmail,
      phone: activeSchool.phone,
      classCount: activeSchool.classCount,
      studentCount: activeSchool.studentCount,
      selectedDates,
      backdropName: selectedBackdrop?.name ?? 'Non défini',
      packagingName: selectedPackaging?.name ?? 'Non défini',
      packagingUnitCost: selectedPackaging?.unitCost ?? 0,
      siblings: shootConditions.siblings,
      accessHours: shootConditions.accessHours,
      notes: shootConditions.notes,
      catalogSummary: activeItems.map((p) => ({
        name: p.name,
        netPrice: p.netPrice,
        schoolPrice: p.schoolPrice,
        schoolProfit: Math.round((p.schoolPrice - p.netPrice) * 100) / 100,
      })),
    });
  };

  const stepValidation = useMemo(() => {
    if (currentStep === 1) {
      const hasActive = products.some((p) => p.included);
      if (!hasActive) {
        return {
          canProceed: false,
          hint: 'Activez au moins un produit dans le catalogue pour continuer.',
        };
      }
    }
    if (currentStep === 3) {
      if (selectedDates.length === 0) {
        return {
          canProceed: false,
          hint: 'Sélectionnez au moins un jour libre (vert) dans le calendrier pour poursuivre.',
        };
      }
    }
    return { canProceed: true, hint: '' };
  }, [currentStep, products, selectedDates]);

  const senderRole: 'school' | 'photographer' = isAdmin ? 'photographer' : 'school';

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-[#475569] pb-24 lg:pb-16">
      {/* BARRE SUPÉRIEURE — 3 ZONES ÉPURÉES + ROUE CRANTÉE CONFIGURATION */}
      <header className="border-b border-slate-200 bg-white no-print">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-8 px-4 sm:px-6 py-4">
          {/* Zone 1 : Marque seule */}
          <span className="font-[var(--font-display)] text-lg font-bold tracking-tight text-[#1E3A8A] whitespace-nowrap shrink-0">
            {studioSettings.brandName}
          </span>

          {/* Zone 2 : Navigation des 4 étapes (uniquement quand une école autorisée est active) */}
          <nav
            aria-label="Étapes du configurateur"
            className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600"
          >
            {activeSchool && !showAdminConfig
              ? TOP_NAV_STEPS.map((item) => {
                  const isReachable = item.step <= maxVisitedStep || item.step <= currentStep;
                  const isCurrent = currentStep === item.step;
                  return (
                    <button
                      key={item.step}
                      type="button"
                      disabled={!isReachable}
                      onClick={() => isReachable && goToStep(item.step)}
                      className={`py-1 transition-colors whitespace-nowrap shrink-0 ${
                        isCurrent
                          ? 'text-[#1E3A8A] font-semibold border-b-2 border-[#1E3A8A]'
                          : isReachable
                          ? 'hover:text-[#1E3A8A] cursor-pointer'
                          : 'text-slate-400 cursor-not-allowed'
                      }`}
                    >
                      {item.label}
                    </button>
                  );
                })
              : null}
          </nav>

          {/* Zone 3 : Installation PWA + Messagerie / Déconnexion + Roue crantée Configuration */}
          <div className="flex items-center gap-2 shrink-0">
            <PWAInstallButton />

            {activeSchool && !showAdminConfig && (
              <button
                type="button"
                onClick={() => setMessagingOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0 tabular-nums"
                aria-label="Ouvrir la messagerie"
              >
                <MessageSquare className="h-4 w-4 text-[#1E3A8A]" aria-hidden="true" />
                <span className="hidden sm:inline">Messagerie ({messages.length})</span>
              </button>
            )}

            {user && (
              <button
                type="button"
                onClick={handleSignOut}
                className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-500 hover:bg-slate-50 hover:text-slate-900"
                title="Se déconnecter"
                aria-label="Se déconnecter"
              >
                <LogOut className="h-4 w-4" />
              </button>
            )}

            <button
              type="button"
              onClick={handleOpenConfigGear}
              className={`flex h-9 w-9 items-center justify-center rounded-xl border transition-colors ${
                showAdminConfig
                  ? 'border-[#1E3A8A] bg-[#1E3A8A] text-white'
                  : 'border-slate-200 bg-white text-slate-600 hover:border-[#1E3A8A] hover:text-[#1E3A8A]'
              }`}
              title="Configuration photographe"
              aria-label="Ouvrir le menu Configuration"
            >
              <Settings className="h-4 w-4" />
            </button>
          </div>
        </div>
      </header>

      {/* VUE 1 : MENU CONFIGURATION PHOTOGRAPHE (VERROUILLÉ PAR CODE) */}
      {showAdminConfig && isAdmin ? (
        <ConfigurationPanel
          studioSettings={studioSettings}
          privateSettings={privateSettings}
          schools={allSchoolsAdmin}
          adminSessionToken={adminSessionToken}
          onClose={() => setShowAdminConfig(false)}
          onPreviewSchool={(school) => {
            setActiveSchool(school);
            setShowAdminConfig(false);
          }}
        />
      ) : !activeSchool ? (
        /* VUE 2 : PORTAIL D'ACCÈS RÉSERVÉ AUX ÉCOLES AUTORISÉES */
        <SchoolAccessGate
          brandName={studioSettings.brandName}
          studioSubtitle={studioSettings.studioSubtitle}
          user={user}
          authLoading={authLoading}
          isAdmin={isAdmin}
          matchingSchools={matchingSchools}
          allSchoolsForAdmin={allSchoolsAdmin}
          accessError={accessError}
          onGoogleSignIn={handleGoogleSignIn}
          onSignOut={handleSignOut}
          onVerifySchoolCode={handleVerifySchoolCode}
          onAdminSelectPreviewSchool={(school) => setActiveSchool(school)}
          onOpenAdminConfig={handleOpenConfigGear}
        />
      ) : (
        /* VUE 3 : PARCOURS CONFIGURATEUR EN 4 ÉTAPES (NOUVEL ORDRE) */
        <main className="mx-auto max-w-6xl px-4 sm:px-6 pt-8 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 no-print">
            <div>
              <p className="text-xs font-medium text-slate-500">
                {activeSchool.schoolName}
                {activeSchool.city ? ` · ${activeSchool.city}` : ''}
                {isAdmin ? ' · Aperçu photographe' : ''}
              </p>
              <h1 className="mt-1 text-2xl sm:text-3xl font-bold tracking-tight text-[#1E3A8A]">
                Configurateur de Projet Photo Scolaire
              </h1>
              <p className="mt-1 text-sm text-slate-600">
                Composez votre catalogue et vos tarifs, choisissez le conditionnement, puis fixez
                vos conditions de prise de vue et votre date.
              </p>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {isAdmin && (
                <button
                  type="button"
                  onClick={() => setActiveSchool(null)}
                  className="rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                >
                  Changer d’école
                </button>
              )}
              <button
                type="button"
                onClick={() => setResetModalOpen(true)}
                className="rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50 hover:text-slate-900 whitespace-nowrap"
              >
                Réinitialiser
              </button>
            </div>
          </div>

          <Stepper
            currentStep={currentStep}
            maxVisitedStep={maxVisitedStep}
            onStepClick={goToStep}
          />

          <div className="flex flex-col lg:flex-row items-start gap-6">
            <div className="w-full flex-1 min-w-0">
              {/* ÉTAPE 1 : CATALOGUE & TARIFS */}
              {currentStep === 1 && (
                <Step3Catalog
                  products={products}
                  onToggleProduct={handleToggleProduct}
                  onUpdatePrice={handleUpdatePrice}
                  onResetRecommended={handleResetRecommended}
                  onSelectAll={handleSelectAllProducts}
                  selectedPackaging={selectedPackaging}
                />
              )}

              {/* ÉTAPE 2 : CONDITIONNEMENT */}
              {currentStep === 2 && (
                <Step2Packaging
                  packagingOptions={studioSettings.packagingOptions}
                  selectedPackagingId={selectedPackagingId}
                  onSelectPackaging={setSelectedPackagingId}
                  studentCount={activeSchool.studentCount}
                />
              )}

              {/* ÉTAPE 3 : CONDITIONS DE PRISE DE VUE & DATE */}
              {currentStep === 3 && (
                <Step3ShootConditions
                  availableBackdrops={studioSettings.backdrops}
                  manualBookedDates={studioSettings.bookedDates}
                  selectedDates={selectedDates}
                  onToggleDate={handleToggleDate}
                  selectedBackdropId={selectedBackdropId}
                  onSelectBackdrop={setSelectedBackdropId}
                  shootConditions={shootConditions}
                  onChangeShootConditions={setShootConditions}
                />
              )}

              {/* ÉTAPE 4 : RÉCAPITULATIF & VALIDATION */}
              {currentStep === 4 && (
                <Step4Summary
                  brandName={studioSettings.brandName}
                  studioSubtitle={studioSettings.studioSubtitle}
                  contactPhone={studioSettings.contactPhone}
                  activeSchool={activeSchool}
                  senderRole={senderRole}
                  selectedDates={selectedDates}
                  selectedBackdrop={selectedBackdrop}
                  selectedPackaging={selectedPackaging}
                  shootConditions={shootConditions}
                  products={products}
                  onJumpToStep={goToStep}
                  onDownloadPdf={handleDownloadPdf}
                  onOpenMessaging={() => setMessagingOpen(true)}
                  onValidated={(ref) => {
                    setProjectStatus('validated');
                    setLastReference(ref);
                  }}
                />
              )}
            </div>

            <SummarySidebar
              currentStep={currentStep}
              activeSchool={activeSchool}
              selectedDates={selectedDates}
              selectedBackdrop={selectedBackdrop}
              selectedPackaging={selectedPackaging}
              products={products}
              messageCount={messages.length}
              canProceed={stepValidation.canProceed}
              validationHint={stepValidation.hint}
              onPrev={() => goToStep((currentStep - 1) as StepNumber)}
              onNext={() =>
                stepValidation.canProceed && goToStep((currentStep + 1) as StepNumber)
              }
              onDownloadPdf={() => handleDownloadPdf()}
              onOpenMessaging={() => setMessagingOpen(true)}
            />
          </div>
        </main>
      )}

      {/* MODALE CODE CONFIGURATION (ROUE CRANTÉE) */}
      <AdminConfigGateModal
        isOpen={adminGateOpen}
        onClose={() => setAdminGateOpen(false)}
        user={user}
        isAdmin={isAdmin}
        onGoogleSignIn={handleGoogleSignIn}
        onUnlocked={(token) => {
          setAdminSessionToken(token);
          setAdminGateOpen(false);
          setShowAdminConfig(true);
        }}
      />

      {/* TIROIR MESSAGERIE IMMUABLE */}
      {activeSchool && (
        <MessagingDrawer
          isOpen={messagingOpen}
          onClose={() => setMessagingOpen(false)}
          school={activeSchool}
          messages={messages}
          senderRole={senderRole}
          senderName={
            senderRole === 'photographer'
              ? studioSettings.brandName
              : activeSchool.contactName || activeSchool.schoolName
          }
        />
      )}

      <ResetModal
        isOpen={resetModalOpen}
        onCancel={() => setResetModalOpen(false)}
        onConfirm={handleConfirmReset}
      />

      <OfflineIndicator />
    </div>
  );
}
