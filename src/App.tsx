import { useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { Eye, LogOut, MessageSquare, Settings } from 'lucide-react';
import {
  DEFAULT_APE_PERMISSIONS,
  DEFAULT_CUSTOM_BACKDROP_GUIDE,
  DEFAULT_MARGIN_BREAKDOWN,
  DEFAULT_PRIVATE_SETTINGS,
  DEFAULT_SEASONS,
  DEFAULT_STUDIO_SETTINGS,
  DEFAULT_SUMMER_CLOSURE,
} from './config';
import AdminConfigGateModal from './components/AdminConfigGateModal';
import ConfigurationPanel from './components/ConfigurationPanel';
import MessagingDrawer from './components/MessagingDrawer';
import OfflineIndicator from './components/OfflineIndicator';
import PWAInstallButton from './components/PWAInstallButton';
import ResetModal from './components/ResetModal';
import SchoolAccessGate from './components/SchoolAccessGate';
import Step2Packaging from './components/Step2Packaging';
import Step3Catalog from './components/Step3Catalog';
import Step3ShootConditions, { CUSTOM_BACKDROP_ID } from './components/Step3ShootConditions';
import Step4DateSelection from './components/Step4DateSelection';
import Step4Summary from './components/Step4Summary';
import Stepper from './components/Stepper';
import SummarySidebar from './components/SummarySidebar';
import { auth } from './firebase';
import {
  clearSessionsOnLogout,
  ensureAnonymousSession,
  ensureStudioSettingsSeeded,
  fetchAuthorizedSchoolById,
  loadPersistedUiSession,
  loadSchoolProject,
  savePersistedUiSession,
  saveSchoolProject,
  submitPartnerDateHold,
  subscribeToAllSchools,
  subscribeToCalendarHolds,
  subscribeToPrivateSettings,
  subscribeToProductImages,
  subscribeToSchoolMessages,
  subscribeToStudioSettings,
  verifyExistingAdminSession,
} from './services/firestoreService';
import type {
  ApePermissions,
  AuthorizedSchool,
  ConfiguredProduct,
  PhotographerPrivateSettings,
  SchoolMessage,
  ShootConditions,
  StepNumber,
  StudioCatalogSettings,
} from './types';
import { formatFrenchDateShort } from './utils/formatters';
import { downloadSummaryPdf } from './utils/pdfGenerator';
import {
  formatSeasonWithYear,
  getActiveSeason,
  getSeasonMultiplier,
  roundSeasonPrice,
} from './utils/seasons';

const DEFAULT_SHOOT_CONDITIONS: ShootConditions = {
  siblings: 'oui',
  accessHours: '',
  notes: '',
};

const DEMO_SCHOOL: AuthorizedSchool = {
  id: 'demo-school',
  schoolName: 'École Exemple Jean Moulin',
  city: 'Ville Démo',
  contactName: 'Directeur / Directrice',
  authorizedEmail: '',
  phone: '',
  classCount: '8',
  studentCount: '200',
  accessCode: 'DEMO',
  active: true,
};

const TOP_NAV_STEPS: Array<{ step: StepNumber; label: string }> = [
  { step: 1, label: 'Catalogue' },
  { step: 2, label: 'Conditionnement' },
  { step: 3, label: 'Prise de vue' },
  { step: 4, label: 'Date' },
  { step: 5, label: 'Récapitulatif' },
];

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [restoringSession, setRestoringSession] = useState(true);
  const [isAdmin, setIsAdmin] = useState(false);
  const [allSchoolsAdmin, setAllSchoolsAdmin] = useState<AuthorizedSchool[]>([]);
  const [activeSchool, setActiveSchool] = useState<AuthorizedSchool | null>(null);
  const [activeAccessRole, setActiveAccessRole] = useState<
    'school' | 'ape' | 'partner' | 'photographer'
  >('school');
  const [demoMode, setDemoMode] = useState(false);

  const [adminGateOpen, setAdminGateOpen] = useState(false);
  const [adminSessionToken, setAdminSessionToken] = useState<string | null>(null);
  const [showAdminConfig, setShowAdminConfig] = useState(false);

  const [studioSettings, setStudioSettings] = useState<StudioCatalogSettings>(
    DEFAULT_STUDIO_SETTINGS
  );
  const [productImages, setProductImages] = useState<Record<string, string>>({});
  const [pendingDates, setPendingDates] = useState<string[]>([]);
  const [confirmedDates, setConfirmedDates] = useState<string[]>([]);
  const [privateSettings, setPrivateSettings] = useState<PhotographerPrivateSettings>(
    DEFAULT_PRIVATE_SETTINGS
  );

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
  const [confirmationStatus, setConfirmationStatus] = useState<'none' | 'pending' | 'confirmed'>(
    'none'
  );
  const [lastReference, setLastReference] = useState('');
  const [projectLoaded, setProjectLoaded] = useState(false);

  // États spécifiques Partenaire Pro
  const [partnerProposedSchool, setPartnerProposedSchool] = useState('');
  const [partnerNotes, setPartnerNotes] = useState('');
  const [partnerSubmitting, setPartnerSubmitting] = useState(false);
  const [partnerSuccessRef, setPartnerSuccessRef] = useState('');
  const [partnerError, setPartnerError] = useState('');

  const [messages, setMessages] = useState<SchoolMessage[]>([]);
  const [messagingOpen, setMessagingOpen] = useState(false);
  const [resetModalOpen, setResetModalOpen] = useState(false);

  const saveTimerRef = useRef<number | null>(null);

  const isPartnerView =
    !demoMode && (activeAccessRole === 'partner' || activeSchool?.accountType === 'partner');

  useEffect(() => {
    const title = studioSettings.brandName?.trim() || 'Configurateur Photo Scolaire';
    document.title = `${title} · Configurateur Photo Scolaire`;
  }, [studioSettings.brandName]);

  useEffect(() => {
    void ensureAnonymousSession().catch(() => {});

    const unsub = onAuthStateChanged(auth, async (firebaseUser) => {
      setUser(firebaseUser);
      if (!firebaseUser) {
        setRestoringSession(false);
        return;
      }

      const persisted = loadPersistedUiSession();
      if (persisted?.mode === 'admin') {
        const ok = await verifyExistingAdminSession();
        if (ok) {
          setIsAdmin(true);
          setAdminSessionToken('admin-unlocked');
        }
      } else if (
        (persisted?.mode === 'school' ||
          persisted?.mode === 'ape' ||
          persisted?.mode === 'partner') &&
        persisted.schoolId
      ) {
        const school = await fetchAuthorizedSchoolById(persisted.schoolId);
        if (school) {
          setActiveSchool(school);
          setActiveAccessRole(persisted.mode);
        }
      }
      setRestoringSession(false);
    });

    return () => unsub();
  }, []);

  useEffect(() => {
    if (!user) return;
    const unsubSettings = subscribeToStudioSettings(setStudioSettings);
    const unsubImages = subscribeToProductImages(setProductImages);
    const unsubHolds = subscribeToCalendarHolds((data) => {
      setPendingDates(data.pendingDates);
      setConfirmedDates(data.confirmedDates);
    });
    return () => {
      unsubSettings();
      unsubImages();
      unsubHolds();
    };
  }, [user]);

  useEffect(() => {
    if (!user || !isAdmin) return;
    void ensureStudioSettingsSeeded();
    const unsubSchools = subscribeToAllSchools(setAllSchoolsAdmin);
    const unsubPrivate = subscribeToPrivateSettings(setPrivateSettings);
    return () => {
      unsubSchools();
      unsubPrivate();
    };
  }, [user, isAdmin]);

  const seasons = studioSettings.seasons ?? DEFAULT_SEASONS;
  const summerClosure = studioSettings.summerClosure ?? DEFAULT_SUMMER_CLOSURE;
  const customBackdropGuide = studioSettings.customBackdropGuide ?? DEFAULT_CUSTOM_BACKDROP_GUIDE;
  const marginBreakdown = studioSettings.marginBreakdown ?? DEFAULT_MARGIN_BREAKDOWN;

  const activeSeason = useMemo(
    () => getActiveSeason(selectedDates, seasons, summerClosure),
    [selectedDates, seasons, summerClosure]
  );
  const activeSeasonLabel = useMemo(
    () => formatSeasonWithYear(activeSeason, selectedDates),
    [activeSeason, selectedDates]
  );

  useEffect(() => {
    const multiplier = getSeasonMultiplier(activeSeason);
    setProducts((prev) => {
      const byId = new Map(prev.map((item) => [item.id, item]));
      return studioSettings.products.map((base) => {
        const seasonNet = roundSeasonPrice(base.netPrice * multiplier);
        const img = productImages[base.id] || base.imageUrl;
        const existing = byId.get(base.id);
        if (!existing) {
          return {
            ...base,
            imageUrl: img,
            netPrice: seasonNet,
            recommendedPrice: base.recommendedPrice,
            included: base.defaultIncluded,
            schoolPrice: Math.max(seasonNet, base.recommendedPrice),
          };
        }
        return {
          ...base,
          imageUrl: img,
          netPrice: seasonNet,
          recommendedPrice: base.recommendedPrice,
          included: existing.included,
          schoolPrice: Math.max(seasonNet, existing.schoolPrice),
        };
      });
    });

    if (
      studioSettings.packagingOptions.length > 0 &&
      !studioSettings.packagingOptions.some((o) => o.id === selectedPackagingId)
    ) {
      setSelectedPackagingId(
        studioSettings.packagingOptions[1]?.id ?? studioSettings.packagingOptions[0].id
      );
    }

    const enabledBackdrops = studioSettings.backdrops.filter((b) => b.enabled !== false);
    const customAllowed = customBackdropGuide.enabled && selectedBackdropId === CUSTOM_BACKDROP_ID;
    if (
      !customAllowed &&
      enabledBackdrops.length > 0 &&
      !enabledBackdrops.some((b) => b.id === selectedBackdropId)
    ) {
      setSelectedBackdropId(enabledBackdrops[0].id);
    }
  }, [
    studioSettings,
    productImages,
    activeSeason,
    selectedPackagingId,
    selectedBackdropId,
    customBackdropGuide.enabled,
  ]);

  useEffect(() => {
    if (!activeSchool || demoMode) {
      setProjectLoaded(demoMode);
      setMessages([]);
      setConfirmationStatus('none');
      setPartnerProposedSchool('');
      setPartnerNotes('');
      setPartnerSuccessRef('');
      setPartnerError('');
      return;
    }

    let mounted = true;
    setProjectLoaded(false);

    loadSchoolProject(activeSchool.id)
      .then((saved) => {
        if (!mounted) return;
        if (saved) {
          const loadedDates = Array.isArray(saved.selectedDates) ? saved.selectedDates : [];
          setSelectedDates(loadedDates);
          if (saved.selectedBackdropId) setSelectedBackdropId(saved.selectedBackdropId);
          if (saved.selectedPackagingId) setSelectedPackagingId(saved.selectedPackagingId);
          setShootConditions({
            siblings: saved.siblings === 'non' ? 'non' : 'oui',
            accessHours: saved.accessHours || '',
            notes: saved.notes || '',
          });
          setProjectStatus(saved.status === 'validated' ? 'validated' : 'draft');
          setConfirmationStatus(
            saved.confirmationStatus ?? (saved.status === 'validated' ? 'pending' : 'none')
          );
          setLastReference(saved.lastReference || '');
          setPartnerProposedSchool('');
          setPartnerNotes(saved.notes || '');

          const loadedSeason = getActiveSeason(loadedDates, seasons, summerClosure);
          const mult = getSeasonMultiplier(loadedSeason);
          const selectionMap = new Map(
            (saved.catalogSelections ?? []).map((entry) => [entry.id, entry])
          );
          setProducts(
            studioSettings.products.map((base) => {
              const sNet = roundSeasonPrice(base.netPrice * mult);
              const img = productImages[base.id] || base.imageUrl;
              const savedEntry = selectionMap.get(base.id);
              if (!savedEntry) {
                return {
                  ...base,
                  imageUrl: img,
                  netPrice: sNet,
                  recommendedPrice: base.recommendedPrice,
                  included: base.defaultIncluded,
                  schoolPrice: Math.max(sNet, base.recommendedPrice),
                };
              }
              return {
                ...base,
                imageUrl: img,
                netPrice: sNet,
                recommendedPrice: base.recommendedPrice,
                included: savedEntry.included,
                schoolPrice: Math.max(sNet, savedEntry.schoolPrice),
              };
            })
          );
        } else {
          setSelectedDates([]);
          setShootConditions(DEFAULT_SHOOT_CONDITIONS);
          setProjectStatus('draft');
          setConfirmationStatus('none');
          setLastReference('');
          setPartnerProposedSchool('');
          setPartnerNotes('');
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
  }, [activeSchool?.id, demoMode]);

  useEffect(() => {
    if (!activeSchool || !projectLoaded || showAdminConfig || demoMode || isPartnerView) return;
    if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);

    saveTimerRef.current = window.setTimeout(() => {
      void saveSchoolProject({
        school: activeSchool,
        selectedDates,
        selectedBackdropId,
        selectedPackagingId,
        shootConditions,
        products,
        status: projectStatus,
        confirmationStatus,
        lastReference,
      }).catch(() => {});
    }, 900);

    return () => {
      if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
    };
  }, [
    activeSchool,
    projectLoaded,
    showAdminConfig,
    demoMode,
    isPartnerView,
    selectedDates,
    selectedBackdropId,
    selectedPackagingId,
    shootConditions,
    products,
    projectStatus,
    confirmationStatus,
    lastReference,
  ]);

  const apePermissions: ApePermissions =
    activeAccessRole === 'ape'
      ? { ...DEFAULT_APE_PERMISSIONS, ...(activeSchool?.apePermissions || {}) }
      : {
          canViewDates: true,
          canEditDates: true,
          canViewPrices: true,
          canEditPrices: true,
          canViewMessages: true,
          canSendMessages: true,
          canValidateProject: true,
        };

  const handleLogout = async () => {
    if (demoMode) {
      setDemoMode(false);
      setActiveSchool(null);
      setCurrentStep(1);
      setMaxVisitedStep(1);
      return;
    }
    await clearSessionsOnLogout();
    setActiveSchool(null);
    setIsAdmin(false);
    setShowAdminConfig(false);
    setAdminSessionToken(null);
    setActiveAccessRole('school');
  };

  const handleStartDemo = () => {
    setDemoMode(true);
    setActiveSchool(DEMO_SCHOOL);
    setActiveAccessRole('school');
    setSelectedDates([]);
    setConfirmationStatus('none');
    setCurrentStep(1);
    setMaxVisitedStep(1);
  };

  const handleOpenConfigGear = () => {
    if (demoMode) return;
    if (isAdmin && adminSessionToken) {
      setShowAdminConfig(true);
      return;
    }
    setAdminGateOpen(true);
  };

  const goToStep = (step: StepNumber) => {
    setCurrentStep(step);
    setMaxVisitedStep((prev) => (step > prev ? step : prev));
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleToggleDate = (isoDate: string) => {
    if (confirmationStatus === 'confirmed') return;
    if (confirmationStatus === 'pending') {
      setConfirmationStatus('none');
      setProjectStatus('draft');
    }
    setPartnerSuccessRef('');
    setPartnerError('');
    setSelectedDates((prev) => {
      const exists = prev.includes(isoDate);
      const next = exists ? prev.filter((d) => d !== isoDate) : [...prev, isoDate];
      return next.sort();
    });
  };

  const handlePartnerSubmitHold = async () => {
    if (!activeSchool) return;
    if (selectedDates.length === 0) {
      setPartnerError('Veuillez sélectionner au moins une date libre (verte).');
      return;
    }
    setPartnerError('');
    setPartnerSubmitting(true);
    try {
      const res = await submitPartnerDateHold({
        partner: activeSchool,
        brandName: studioSettings.brandName,
        selectedDates,
        proposedSchoolName: partnerProposedSchool,
        notes: partnerNotes,
      });
      setConfirmationStatus('pending');
      setProjectStatus('validated');
      setLastReference(res.reference);
      setPartnerSuccessRef(res.reference);
    } catch (err) {
      setPartnerError(
        err instanceof Error ? err.message : 'Impossible d’envoyer la pré-réservation.'
      );
    } finally {
      setPartnerSubmitting(false);
    }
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
    setProducts((prev) =>
      prev.map((p) => ({ ...p, schoolPrice: Math.max(p.netPrice, p.recommendedPrice) }))
    );
  };

  const handleSelectAllProducts = () => {
    setProducts((prev) => prev.map((p) => ({ ...p, included: true })));
  };

  const handleConfirmReset = () => {
    setCurrentStep(1);
    setMaxVisitedStep(1);
    setSelectedDates([]);
    setShootConditions(DEFAULT_SHOOT_CONDITIONS);
    setSelectedPackagingId(
      studioSettings.packagingOptions[1]?.id ?? studioSettings.packagingOptions[0]?.id ?? ''
    );
    const firstEnabledBackdrop = studioSettings.backdrops.find((b) => b.enabled !== false);
    setSelectedBackdropId(firstEnabledBackdrop?.id ?? '');
    setProducts(
      studioSettings.products.map((p) => ({
        ...p,
        imageUrl: productImages[p.id] || p.imageUrl,
        included: p.defaultIncluded,
        schoolPrice: p.recommendedPrice,
      }))
    );
    setProjectStatus('draft');
    setConfirmationStatus('none');
    setResetModalOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const isCustomBackdrop = selectedBackdropId === CUSTOM_BACKDROP_ID;
  const selectedBackdrop = isCustomBackdrop
    ? undefined
    : studioSettings.backdrops.find((b) => b.id === selectedBackdropId);
  const customBackdropLabel = isCustomBackdrop
    ? `${customBackdropGuide.title} (${customBackdropGuide.minWidthCm} × ${customBackdropGuide.minHeightCm} cm min.)`
    : undefined;

  const selectedPackaging = studioSettings.packagingOptions.find(
    (p) => p.id === selectedPackagingId
  );

  const handleDownloadPdf = (referenceOverride?: string) => {
    if (!activeSchool || demoMode || isPartnerView) return;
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
      backdropName: customBackdropLabel || selectedBackdrop?.name || 'Non défini',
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
    if (currentStep === 1 && apePermissions.canEditPrices) {
      if (!products.some((p) => p.included)) {
        return {
          canProceed: false,
          hint: 'Activez au moins un produit dans le catalogue pour continuer.',
        };
      }
    }
    if (currentStep === 4 && apePermissions.canEditDates && !demoMode && selectedDates.length === 0) {
      return {
        canProceed: false,
        hint: 'Sélectionnez au moins un jour libre (vert) dans le calendrier pour poursuivre.',
      };
    }
    return { canProceed: true, hint: '' };
  }, [
    currentStep,
    products,
    selectedDates,
    apePermissions.canEditPrices,
    apePermissions.canEditDates,
    demoMode,
  ]);

  const senderRole: 'school' | 'photographer' | 'ape' | 'partner' = isAdmin
    ? 'photographer'
    : activeAccessRole === 'partner'
    ? 'partner'
    : activeAccessRole === 'ape'
    ? 'ape'
    : 'school';

  const activeSchoolZone = activeSchool?.schoolZone ?? studioSettings.defaultSchoolZone ?? 'C';

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-[#475569] pb-24 lg:pb-16">
      {demoMode && (
        <div className="bg-[#1E3A8A] text-white px-4 py-2 text-xs flex flex-wrap items-center justify-between gap-2 no-print">
          <span className="inline-flex items-center gap-2 font-medium">
            <Eye className="h-3.5 w-3.5" aria-hidden="true" />
            MODE DÉMONSTRATION — Présentation partenaire (tarifs réels et marges masqués)
          </span>
          <button
            type="button"
            onClick={handleLogout}
            className="rounded-lg bg-white/15 px-3 py-1 font-semibold hover:bg-white/25"
          >
            Quitter la démo
          </button>
        </div>
      )}

      <header className="border-b border-slate-200 bg-white no-print">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 sm:px-6 py-4">
          <span className="font-[var(--font-display)] text-lg font-bold tracking-tight text-[#1E3A8A] whitespace-nowrap shrink-0">
            {studioSettings.brandName}
          </span>

          {/* Aucun autre onglet visible pour les Partenaires Pro */}
          <nav
            aria-label="Étapes du configurateur"
            className="hidden md:flex items-center gap-5 text-sm font-medium text-slate-600"
          >
            {activeSchool && !showAdminConfig && !isPartnerView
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

          <div className="flex items-center gap-2 shrink-0">
            {!demoMode && <PWAInstallButton />}

            {activeSchool && !showAdminConfig && (isPartnerView || apePermissions.canViewMessages) && !demoMode && (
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

            {(activeSchool || isAdmin) && (
              <button
                type="button"
                onClick={handleLogout}
                className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-500 hover:bg-slate-50 hover:text-slate-900"
                title={demoMode ? 'Quitter la démo' : 'Quitter la session'}
                aria-label="Quitter la session"
              >
                <LogOut className="h-4 w-4" />
              </button>
            )}

            {!demoMode && (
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
            )}
          </div>
        </div>
      </header>

      {restoringSession ? (
        <div className="min-h-[60vh] flex items-center justify-center text-sm text-slate-500">
          Chargement de votre espace…
        </div>
      ) : showAdminConfig && isAdmin && !demoMode ? (
        <ConfigurationPanel
          studioSettings={studioSettings}
          privateSettings={privateSettings}
          schools={allSchoolsAdmin}
          productImages={productImages}
          adminSessionToken={adminSessionToken}
          onClose={() => setShowAdminConfig(false)}
          onPreviewSchool={(school) => {
            setDemoMode(false);
            setActiveSchool(school);
            setActiveAccessRole(school.accountType === 'partner' ? 'partner' : 'photographer');
            setShowAdminConfig(false);
          }}
        />
      ) : !activeSchool ? (
        <SchoolAccessGate
          brandName={studioSettings.brandName}
          studioSubtitle={studioSettings.studioSubtitle}
          isAdmin={isAdmin}
          allSchoolsForAdmin={allSchoolsAdmin}
          accessError=""
          onLoginSuccess={(school, role) => {
            setDemoMode(false);
            setActiveSchool(school);
            setActiveAccessRole(role);
          }}
          onStartDemo={handleStartDemo}
          onAdminSelectPreviewSchool={(school) => {
            setDemoMode(false);
            setActiveSchool(school);
            setActiveAccessRole(school.accountType === 'partner' ? 'partner' : 'photographer');
            savePersistedUiSession({
              mode: school.accountType === 'partner' ? 'partner' : 'school',
              schoolId: school.id,
            });
          }}
          onOpenAdminConfig={handleOpenConfigGear}
        />
      ) : isPartnerView ? (
        /* VUE DÉDIÉE PARTENAIRE PRO : UNIQUEMENT CALENDRIER + MESSAGERIE */
        <main className="mx-auto max-w-6xl px-4 sm:px-6 pt-8 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 no-print">
            <div>
              <p className="text-xs font-medium text-slate-500">
                {activeSchool.schoolName}
                {activeSchool.city ? ` · ${activeSchool.city}` : ''} · Espace Partenaire Pro
              </p>
              <h1 className="mt-1 text-2xl sm:text-3xl font-bold tracking-tight text-[#1E3A8A]">
                Calendrier &amp; Pré-réservation sous-traitance
              </h1>
            </div>

            {isAdmin && (
              <button
                type="button"
                onClick={() => setActiveSchool(null)}
                className="rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Changer de compte
              </button>
            )}
          </div>

          <div className="flex flex-col lg:flex-row items-start gap-6">
            <div className="w-full flex-1 min-w-0">
              <Step4DateSelection
                manualBookedDates={studioSettings.bookedDates}
                pendingDates={pendingDates}
                confirmedDates={confirmedDates}
                schoolZone={activeSchoolZone}
                confirmationStatus={confirmationStatus}
                selectedDates={selectedDates}
                onToggleDate={handleToggleDate}
                seasons={seasons}
                summerClosure={summerClosure}
                partnerMode={true}
                partnerProposedSchool={partnerProposedSchool}
                onChangePartnerProposedSchool={setPartnerProposedSchool}
                partnerNotes={partnerNotes}
                onChangePartnerNotes={setPartnerNotes}
                onSubmitPartnerHold={handlePartnerSubmitHold}
                partnerSubmitting={partnerSubmitting}
                partnerSuccessRef={partnerSuccessRef}
                partnerError={partnerError}
              />
            </div>

            <aside className="w-full lg:w-80 shrink-0 no-print">
              <div className="sticky top-6 rounded-2xl border border-slate-200 bg-white p-6 space-y-4">
                <div className="pb-3 border-b border-slate-100">
                  <h2 className="text-base font-bold text-[#1E3A8A]">Votre pré-réservation</h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {activeSchool.schoolName}
                    {activeSchool.city ? ` · ${activeSchool.city}` : ''}
                  </p>
                </div>

                <div className="text-sm space-y-2">
                  <p className="text-xs font-medium text-slate-500">Date(s) sélectionnée(s)</p>
                  <p className="text-xs text-slate-700 font-medium tabular-nums">
                    {selectedDates.length > 0
                      ? selectedDates.map((d) => formatFrenchDateShort(d)).join(' · ')
                      : 'Aucune date sélectionnée'}
                  </p>
                  {confirmationStatus === 'pending' && (
                    <span className="inline-block rounded-lg bg-sky-50 border border-sky-200 px-2.5 py-1 text-xs font-semibold text-sky-800">
                      En attente de confirmation
                    </span>
                  )}
                  {confirmationStatus === 'confirmed' && (
                    <span className="inline-block rounded-lg bg-emerald-50 border border-emerald-200 px-2.5 py-1 text-xs font-semibold text-emerald-800">
                      Prise de vue confirmée !
                    </span>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => setMessagingOpen(true)}
                  className="flex w-full items-center justify-center gap-2 rounded-xl border border-slate-200 bg-slate-50/70 px-4 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
                >
                  <MessageSquare className="h-4 w-4 text-[#1E3A8A]" aria-hidden="true" />
                  Messagerie photographe ({messages.length})
                </button>
              </div>
            </aside>
          </div>
        </main>
      ) : (
        <main className="mx-auto max-w-6xl px-4 sm:px-6 pt-8 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 no-print">
            <div>
              <p className="text-xs font-medium text-slate-500">
                {activeSchool.schoolName}
                {activeSchool.city ? ` · ${activeSchool.city}` : ''}
                {activeAccessRole === 'ape' ? ' · Espace APE' : ''}
                {isAdmin && !demoMode ? ' · Aperçu photographe' : ''}
              </p>
              <h1 className="mt-1 text-2xl sm:text-3xl font-bold tracking-tight text-[#1E3A8A]">
                Configurateur de Projet Photo Scolaire
              </h1>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {isAdmin && !demoMode && (
                <button
                  type="button"
                  onClick={() => setActiveSchool(null)}
                  className="rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Changer d’école
                </button>
              )}
              {activeAccessRole !== 'ape' && !demoMode && (
                <button
                  type="button"
                  onClick={() => setResetModalOpen(true)}
                  className="rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                >
                  Réinitialiser
                </button>
              )}
            </div>
          </div>

          <Stepper
            currentStep={currentStep}
            maxVisitedStep={maxVisitedStep}
            onStepClick={goToStep}
          />

          <div className="flex flex-col lg:flex-row items-start gap-6">
            <div className="w-full flex-1 min-w-0">
              {currentStep === 1 && (
                <Step3Catalog
                  products={products}
                  onToggleProduct={handleToggleProduct}
                  onUpdatePrice={handleUpdatePrice}
                  onResetRecommended={handleResetRecommended}
                  onSelectAll={handleSelectAllProducts}
                  selectedPackaging={selectedPackaging}
                  activeSeason={activeSeason}
                  selectedDates={selectedDates}
                  readOnly={!apePermissions.canEditPrices}
                  demoMode={demoMode}
                />
              )}

              {currentStep === 2 && (
                <Step2Packaging
                  packagingOptions={studioSettings.packagingOptions}
                  selectedPackagingId={selectedPackagingId}
                  onSelectPackaging={setSelectedPackagingId}
                  studentCount={activeSchool.studentCount}
                  demoMode={demoMode}
                />
              )}

              {currentStep === 3 && (
                <Step3ShootConditions
                  availableBackdrops={studioSettings.backdrops}
                  selectedBackdropId={selectedBackdropId}
                  onSelectBackdrop={setSelectedBackdropId}
                  shootConditions={shootConditions}
                  onChangeShootConditions={setShootConditions}
                  customBackdropGuide={customBackdropGuide}
                />
              )}

              {currentStep === 4 && (
                <Step4DateSelection
                  manualBookedDates={studioSettings.bookedDates}
                  pendingDates={pendingDates}
                  confirmedDates={confirmedDates}
                  schoolZone={activeSchoolZone}
                  confirmationStatus={confirmationStatus}
                  selectedDates={selectedDates}
                  onToggleDate={handleToggleDate}
                  seasons={seasons}
                  summerClosure={summerClosure}
                  readOnlyDates={!apePermissions.canEditDates}
                  demoMode={demoMode}
                />
              )}

              {currentStep === 5 && (
                <Step4Summary
                  brandName={studioSettings.brandName}
                  studioSubtitle={studioSettings.studioSubtitle}
                  contactPhone={studioSettings.contactPhone}
                  activeSchool={activeSchool}
                  senderRole={senderRole}
                  selectedDates={selectedDates}
                  selectedBackdrop={selectedBackdrop}
                  customBackdropLabel={customBackdropLabel}
                  selectedPackaging={selectedPackaging}
                  shootConditions={shootConditions}
                  products={products}
                  onJumpToStep={goToStep}
                  onDownloadPdf={handleDownloadPdf}
                  onOpenMessaging={() => setMessagingOpen(true)}
                  onValidated={(ref) => {
                    setProjectStatus('validated');
                    setConfirmationStatus('pending');
                    setLastReference(ref);
                  }}
                  activeSeason={activeSeason}
                  marginBreakdown={marginBreakdown}
                  confirmationStatus={confirmationStatus}
                  canViewPrices={apePermissions.canViewPrices}
                  canValidate={apePermissions.canValidateProject}
                  canViewMessages={apePermissions.canViewMessages}
                  demoMode={demoMode}
                />
              )}
            </div>

            <SummarySidebar
              currentStep={currentStep}
              activeSchool={activeSchool}
              selectedDates={selectedDates}
              selectedBackdrop={selectedBackdrop}
              customBackdropLabel={customBackdropLabel}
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
              canViewPrices={apePermissions.canViewPrices}
              canViewMessages={apePermissions.canViewMessages}
              demoMode={demoMode}
              activeSeasonLabel={activeSeasonLabel}
            />
          </div>
        </main>
      )}

      <AdminConfigGateModal
        isOpen={adminGateOpen}
        onClose={() => setAdminGateOpen(false)}
        onUnlocked={(token) => {
          setDemoMode(false);
          setIsAdmin(true);
          setAdminSessionToken(token);
          setAdminGateOpen(false);
          setShowAdminConfig(true);
        }}
      />

      {activeSchool && (isPartnerView || apePermissions.canViewMessages) && !demoMode && (
        <MessagingDrawer
          isOpen={messagingOpen}
          onClose={() => setMessagingOpen(false)}
          school={activeSchool}
          messages={messages}
          senderRole={senderRole}
          senderName={
            senderRole === 'photographer'
              ? studioSettings.brandName
              : senderRole === 'ape'
              ? `APE · ${activeSchool.schoolName}`
              : activeSchool.contactName || activeSchool.schoolName
          }
          canSend={isPartnerView || apePermissions.canSendMessages}
          demoMode={demoMode}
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
