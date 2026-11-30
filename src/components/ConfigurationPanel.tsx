import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  CalendarRange,
  Check,
  Eye,
  FileDown,
  Lock,
  Mail,
  Plus,
  Save,
  Send,
  Trash2,
  Users,
} from 'lucide-react';
import {
  CATALOG_CATEGORIES,
  DEFAULT_APE_PERMISSIONS,
  DEFAULT_SEASONS,
  DEFAULT_SUMMER_CLOSURE,
} from '../config';
import {
  createAuthorizedSchool,
  deleteAuthorizedSchool,
  savePrivateSettings,
  saveStudioSettings,
  sendImmutableMessage,
  subscribeToPdfDispatches,
  subscribeToSchoolMessages,
  unlockPhotographerWithCode,
  updateAuthorizedSchool,
} from '../services/firestoreService';
import type {
  ApePermissions,
  AuthorizedSchool,
  CatalogCategoryId,
  InvisiblePdfDispatch,
  PackagingOption,
  PhotographerPrivateSettings,
  ProductConfigItem,
  SchoolMessage,
  SeasonConfig,
  StudioBackdrop,
  StudioCatalogSettings,
  SummerClosureConfig,
} from '../types';
import { formatEuro } from '../utils/formatters';
import { downloadSummaryPdf } from '../utils/pdfGenerator';

type ConfigTab = 'schools' | 'catalog' | 'packaging' | 'backdrops' | 'messages' | 'settings';

interface ConfigurationPanelProps {
  studioSettings: StudioCatalogSettings;
  privateSettings: PhotographerPrivateSettings;
  schools: AuthorizedSchool[];
  adminSessionToken: string | null;
  onClose: () => void;
  onPreviewSchool: (school: AuthorizedSchool) => void;
}

const TABS: Array<{ id: ConfigTab; label: string }> = [
  { id: 'schools', label: 'Écoles & APE' },
  { id: 'catalog', label: 'Catalogue & Prix' },
  { id: 'packaging', label: 'Conditionnements' },
  { id: 'backdrops', label: 'Fonds photo' },
  { id: 'messages', label: 'Messagerie' },
  { id: 'settings', label: 'Saisons, E-mails & PDF' },
];

const APE_PERMISSION_LABELS: Array<{ key: keyof ApePermissions; label: string }> = [
  { key: 'canViewDates', label: 'Voir le calendrier et les dates' },
  { key: 'canEditDates', label: 'Choisir ou modifier les dates' },
  { key: 'canViewPrices', label: 'Voir les tarifs et bénéfices' },
  { key: 'canEditPrices', label: 'Modifier les prix et produits' },
  { key: 'canViewMessages', label: 'Lire la messagerie' },
  { key: 'canSendMessages', label: 'Envoyer des messages' },
  { key: 'canValidateProject', label: 'Valider définitivement la commande' },
];

function generateSchoolCode(name: string, suffix = ''): string {
  const letters = name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z]/g, '')
    .toUpperCase()
    .slice(0, 4);
  const digits = Math.floor(1000 + Math.random() * 9000);
  return `${letters || 'ECOL'}${suffix}-${digits}`;
}

export default function ConfigurationPanel({
  studioSettings,
  privateSettings,
  schools,
  adminSessionToken,
  onClose,
  onPreviewSchool,
}: ConfigurationPanelProps) {
  const [activeTab, setActiveTab] = useState<ConfigTab>('schools');
  const [feedback, setFeedback] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [saving, setSaving] = useState(false);

  const [draftProducts, setDraftProducts] = useState<ProductConfigItem[]>(studioSettings.products);
  const [draftPackaging, setDraftPackaging] = useState<PackagingOption[]>(
    studioSettings.packagingOptions
  );
  const [draftBackdrops, setDraftBackdrops] = useState<StudioBackdrop[]>(studioSettings.backdrops);
  const [draftBookedDates, setDraftBookedDates] = useState<string[]>(studioSettings.bookedDates);
  const [draftSeasons, setDraftSeasons] = useState<SeasonConfig[]>(
    studioSettings.seasons ?? DEFAULT_SEASONS
  );
  const [draftSummer, setDraftSummer] = useState<SummerClosureConfig>(
    studioSettings.summerClosure ?? DEFAULT_SUMMER_CLOSURE
  );
  const [newBlockedDate, setNewBlockedDate] = useState('');

  const [draftBrandName, setDraftBrandName] = useState(studioSettings.brandName);
  const [draftSubtitle, setDraftSubtitle] = useState(studioSettings.studioSubtitle);
  const [draftPhone, setDraftPhone] = useState(studioSettings.contactPhone);
  const [draftNotifyEmail, setDraftNotifyEmail] = useState(privateSettings.notificationEmail);
  const [draftEmailjsService, setDraftEmailjsService] = useState(
    privateSettings.emailjsServiceId || ''
  );
  const [draftEmailjsTemplate, setDraftEmailjsTemplate] = useState(
    privateSettings.emailjsTemplateId || ''
  );
  const [draftEmailjsKey, setDraftEmailjsKey] = useState(privateSettings.emailjsPublicKey || '');

  const [currentCode, setCurrentCode] = useState('');
  const [newAdminCode, setNewAdminCode] = useState('');

  // Nouvelle école + option APE
  const [newSchool, setNewSchool] = useState({
    schoolName: '',
    city: '',
    contactName: '',
    authorizedEmail: '',
    phone: '',
    classCount: '',
    studentCount: '',
    accessCode: '',
    apeEnabled: false,
    apeCode: '',
    apeEmail: '',
    apePermissions: { ...DEFAULT_APE_PERMISSIONS },
  });
  const [editingApeSchool, setEditingApeSchool] = useState<AuthorizedSchool | null>(null);
  const [confirmDeleteSchoolId, setConfirmDeleteSchoolId] = useState<string | null>(null);

  // Nouveau produit
  const [newProd, setNewProd] = useState<{
    categoryId: CatalogCategoryId;
    name: string;
    description: string;
    netPrice: string;
    recommendedPrice: string;
  }>({
    categoryId: 'packs',
    name: '',
    description: '',
    netPrice: '6.00',
    recommendedPrice: '10.00',
  });

  // Nouveau conditionnement (positif ou négatif)
  const [newPack, setNewPack] = useState({
    name: '',
    highlight: '',
    description: '',
    unitCost: '0.00',
  });

  // Nouveau fond
  const [newBackdrop, setNewBackdrop] = useState({
    name: '',
    subtitle: '',
    description: '',
    imageUrl: '',
  });

  const [selectedSchoolIdForChat, setSelectedSchoolIdForChat] = useState<string>(
    schools[0]?.id ?? ''
  );
  const [chatMessages, setChatMessages] = useState<SchoolMessage[]>([]);
  const [chatReply, setChatReply] = useState('');
  const [sendingReply, setSendingReply] = useState(false);
  const [pdfDispatches, setPdfDispatches] = useState<InvisiblePdfDispatch[]>([]);

  useEffect(() => {
    setDraftProducts(studioSettings.products);
    setDraftPackaging(studioSettings.packagingOptions);
    setDraftBackdrops(studioSettings.backdrops);
    setDraftBookedDates(studioSettings.bookedDates);
    setDraftSeasons(studioSettings.seasons ?? DEFAULT_SEASONS);
    setDraftSummer(studioSettings.summerClosure ?? DEFAULT_SUMMER_CLOSURE);
    setDraftBrandName(studioSettings.brandName);
    setDraftSubtitle(studioSettings.studioSubtitle);
    setDraftPhone(studioSettings.contactPhone);
  }, [studioSettings]);

  useEffect(() => {
    setDraftNotifyEmail(privateSettings.notificationEmail);
    setDraftEmailjsService(privateSettings.emailjsServiceId || '');
    setDraftEmailjsTemplate(privateSettings.emailjsTemplateId || '');
    setDraftEmailjsKey(privateSettings.emailjsPublicKey || '');
  }, [privateSettings]);

  useEffect(() => {
    if (!selectedSchoolIdForChat && schools.length > 0) {
      setSelectedSchoolIdForChat(schools[0].id);
    }
  }, [schools, selectedSchoolIdForChat]);

  useEffect(() => {
    const selected = schools.find((s) => s.id === selectedSchoolIdForChat);
    if (!selected) {
      setChatMessages([]);
      return;
    }
    const unsub = subscribeToSchoolMessages(
      selected.id,
      selected.authorizedEmail,
      true,
      setChatMessages
    );
    return () => unsub();
  }, [selectedSchoolIdForChat, schools]);

  useEffect(() => {
    const unsub = subscribeToPdfDispatches(setPdfDispatches);
    return () => unsub();
  }, []);

  const flashSuccess = (message: string) => {
    setErrorMsg('');
    setFeedback(message);
    window.setTimeout(() => setFeedback(''), 3500);
  };

  const persistStudio = async (overrides?: Partial<Omit<StudioCatalogSettings, 'updatedAt'>>) => {
    setSaving(true);
    setErrorMsg('');
    try {
      await saveStudioSettings({
        brandName: overrides?.brandName ?? draftBrandName,
        studioSubtitle: overrides?.studioSubtitle ?? draftSubtitle,
        contactPhone: overrides?.contactPhone ?? draftPhone,
        defaultNetRatio: studioSettings.defaultNetRatio,
        products: overrides?.products ?? draftProducts,
        packagingOptions: overrides?.packagingOptions ?? draftPackaging,
        backdrops: overrides?.backdrops ?? draftBackdrops,
        bookedDates: overrides?.bookedDates ?? draftBookedDates,
        seasons: overrides?.seasons ?? draftSeasons,
        summerClosure: overrides?.summerClosure ?? draftSummer,
      });
      flashSuccess('Configuration enregistrée.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erreur lors de la sauvegarde.');
    } finally {
      setSaving(false);
    }
  };

  // --- ÉCOLES & APE ---
  const handleAddSchool = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSchool.schoolName.trim() || !newSchool.authorizedEmail.trim()) return;
    setSaving(true);
    setErrorMsg('');
    try {
      const code = newSchool.accessCode.trim() || generateSchoolCode(newSchool.schoolName);
      const apeCode = newSchool.apeEnabled
        ? newSchool.apeCode.trim() || generateSchoolCode(newSchool.schoolName, 'APE')
        : '';

      await createAuthorizedSchool({
        ...newSchool,
        accessCode: code,
        apeCode,
        active: true,
      });

      setNewSchool({
        schoolName: '',
        city: '',
        contactName: '',
        authorizedEmail: '',
        phone: '',
        classCount: '',
        studentCount: '',
        accessCode: '',
        apeEnabled: false,
        apeCode: '',
        apeEmail: '',
        apePermissions: { ...DEFAULT_APE_PERMISSIONS },
      });
      flashSuccess(
        `École ajoutée (code : ${code.toUpperCase()}${
          apeCode ? ` · code APE : ${apeCode.toUpperCase()}` : ''
        }).`
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Impossible d'ajouter l'école.");
    } finally {
      setSaving(false);
    }
  };

  const handleSaveEditedApe = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingApeSchool) return;
    setSaving(true);
    setErrorMsg('');
    try {
      const prevSchool = schools.find((s) => s.id === editingApeSchool.id) ?? editingApeSchool;
      const cleanApeCode = editingApeSchool.apeEnabled
        ? (editingApeSchool.apeCode || '').trim() ||
          generateSchoolCode(editingApeSchool.schoolName, 'APE')
        : '';
      await updateAuthorizedSchool(
        { ...editingApeSchool, apeCode: cleanApeCode },
        prevSchool
      );
      setEditingApeSchool(null);
      flashSuccess('Réglages APE enregistrés.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erreur lors de la mise à jour APE.');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleSchoolActive = async (school: AuthorizedSchool) => {
    try {
      await updateAuthorizedSchool({ ...school, active: !school.active }, school);
      flashSuccess(school.active ? 'Accès suspendu.' : 'Accès réactivé.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erreur de mise à jour.');
    }
  };

  const handleDeleteSchool = async (school: AuthorizedSchool) => {
    try {
      await deleteAuthorizedSchool(school);
      setConfirmDeleteSchoolId(null);
      flashSuccess('École supprimée.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erreur lors de la suppression.');
    }
  };

  // --- CATALOGUE ---
  const handleAddProduct = () => {
    if (!newProd.name.trim()) return;
    const net = Math.max(0, Number.parseFloat(newProd.netPrice.replace(',', '.')) || 0);
    const rec = Math.max(net, Number.parseFloat(newProd.recommendedPrice.replace(',', '.')) || net);
    const nextList: ProductConfigItem[] = [
      ...draftProducts,
      {
        id: `prod-${Date.now().toString(36)}`,
        categoryId: newProd.categoryId,
        name: newProd.name.trim(),
        description: newProd.description.trim(),
        netPrice: Math.round(net * 100) / 100,
        recommendedPrice: Math.round(rec * 100) / 100,
        defaultIncluded: true,
      },
    ];
    setDraftProducts(nextList);
    setNewProd({
      categoryId: newProd.categoryId,
      name: '',
      description: '',
      netPrice: '6.00',
      recommendedPrice: '10.00',
    });
    void persistStudio({ products: nextList });
  };

  // --- CONDITIONNEMENTS ---
  const formatPackagingImpact = (val: number) => {
    if (val === 0) return 'Conditionnement inclus (0,00 € ajouté)';
    if (val < 0) return `Moins cher : +${formatEuro(Math.abs(val))} d’économie par commande`;
    return `Supplément conditionnement : +${formatEuro(val)} déduit par commande`;
  };

  const handleAddPackaging = () => {
    if (!newPack.name.trim()) return;
    const cost = Number.parseFloat(newPack.unitCost.replace(',', '.')) || 0;
    const rounded = Math.round(cost * 100) / 100;
    const nextList: PackagingOption[] = [
      ...draftPackaging,
      {
        id: `pack-${Date.now().toString(36)}`,
        name: newPack.name.trim(),
        highlight:
          newPack.highlight.trim() ||
          (rounded <= 0 ? 'Économique' : `Supplément +${formatEuro(rounded)}`),
        description: newPack.description.trim(),
        unitCost: rounded,
        impactLabel: formatPackagingImpact(rounded),
        isEco: rounded <= 0,
      },
    ];
    setDraftPackaging(nextList);
    setNewPack({ name: '', highlight: '', description: '', unitCost: '0.00' });
    void persistStudio({ packagingOptions: nextList });
  };

  // --- FONDS PHOTO ---
  const handleAddBackdrop = () => {
    if (!newBackdrop.name.trim()) return;
    const nextList: StudioBackdrop[] = [
      ...draftBackdrops,
      {
        id: `fond-${Date.now().toString(36)}`,
        name: newBackdrop.name.trim(),
        subtitle: newBackdrop.subtitle.trim() || 'Fond studio',
        description: newBackdrop.description.trim(),
        imageUrl: newBackdrop.imageUrl.trim(),
        fallbackGradient: 'linear-gradient(135deg, #E2E8F0 0%, #CBD5E1 100%)',
        enabled: true,
      },
    ];
    setDraftBackdrops(nextList);
    setNewBackdrop({ name: '', subtitle: '', description: '', imageUrl: '' });
    void persistStudio({ backdrops: nextList });
  };

  // --- MESSAGERIE ---
  const handleSendPhotographerReply = async (e: React.FormEvent) => {
    e.preventDefault();
    const school = schools.find((s) => s.id === selectedSchoolIdForChat);
    if (!school || !chatReply.trim() || sendingReply) return;

    setSendingReply(true);
    setErrorMsg('');
    try {
      await sendImmutableMessage({
        school,
        senderRole: 'photographer',
        senderName: draftBrandName || 'Photographe',
        body: chatReply.trim(),
        messageType: 'chat',
      });
      setChatReply('');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Impossible d'envoyer le message.");
    } finally {
      setSendingReply(false);
    }
  };

  // --- PARAMÈTRES SAISONS + EMAILJS + STUDIO ---
  const handleSaveAllSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setErrorMsg('');
    try {
      await saveStudioSettings({
        brandName: draftBrandName,
        studioSubtitle: draftSubtitle,
        contactPhone: draftPhone,
        defaultNetRatio: studioSettings.defaultNetRatio,
        products: draftProducts,
        packagingOptions: draftPackaging,
        backdrops: draftBackdrops,
        bookedDates: draftBookedDates,
        seasons: draftSeasons,
        summerClosure: draftSummer,
      });

      await savePrivateSettings(
        {
          notificationEmail: draftNotifyEmail,
          googleCalendarId: privateSettings.googleCalendarId,
          googleCalendarUseDemo: privateSettings.googleCalendarUseDemo,
          adminCode: privateSettings.adminCode || 'Lauser-2030',
          emailjsServiceId: draftEmailjsService,
          emailjsTemplateId: draftEmailjsTemplate,
          emailjsPublicKey: draftEmailjsKey,
        },
        adminSessionToken
      );
      flashSuccess('Paramètres, saisons et e-mails enregistrés.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erreur lors de la sauvegarde.');
    } finally {
      setSaving(false);
    }
  };

  const handleChangeAdminCode = async (e: React.FormEvent) => {
    e.preventDefault();
    const expected = (privateSettings.adminCode || 'Lauser-2030').trim();
    if (currentCode.trim() !== expected) {
      setErrorMsg('Le code actuel est incorrect.');
      return;
    }
    if (newAdminCode.trim().length < 4) {
      setErrorMsg('Le nouveau code doit contenir au moins 4 caractères.');
      return;
    }

    setSaving(true);
    setErrorMsg('');
    try {
      await savePrivateSettings(
        {
          notificationEmail: draftNotifyEmail,
          googleCalendarId: privateSettings.googleCalendarId,
          googleCalendarUseDemo: privateSettings.googleCalendarUseDemo,
          adminCode: newAdminCode.trim(),
          emailjsServiceId: draftEmailjsService,
          emailjsTemplateId: draftEmailjsTemplate,
          emailjsPublicKey: draftEmailjsKey,
        },
        adminSessionToken
      );
      await unlockPhotographerWithCode(newAdminCode.trim());
      setCurrentCode('');
      setNewAdminCode('');
      flashSuccess('Votre nouveau code photographe est actif.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Impossible de modifier le code.');
    } finally {
      setSaving(false);
    }
  };

  const selectedChatSchool = schools.find((s) => s.id === selectedSchoolIdForChat);

  return (
    <div className="mx-auto max-w-6xl px-4 sm:px-6 pt-8 pb-16 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-slate-500">Espace administrateur photographe</p>
          <h1 className="mt-1 text-2xl font-bold text-[#1E3A8A]">Configuration du configurateur</h1>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0 self-start sm:self-auto"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Quitter la configuration
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-1 rounded-xl bg-slate-200/60 p-1">
        {TABS.map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            className={`rounded-lg px-3.5 py-2 text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap ${
              activeTab === tab.id
                ? 'bg-white text-[#1E3A8A] shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {feedback && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-900">
          <Check className="h-4 w-4 text-emerald-700 shrink-0" aria-hidden="true" />
          <span>{feedback}</span>
        </div>
      )}

      {errorMsg && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
        >
          {errorMsg}
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 1 : ÉCOLES & COMPTES APE                                          */}
      {/* ===================================================================== */}
      {activeTab === 'schools' && (
        <div className="space-y-6">
          <section className="rounded-2xl border border-slate-200 bg-white p-6">
            <h2 className="text-base font-bold text-[#1E3A8A]">Autoriser un nouvel établissement</h2>
            <p className="mt-1 text-xs text-slate-500">
              Chaque école reçoit son code unique pour accéder au configurateur (sans compte Google).
            </p>

            <form onSubmit={handleAddSchool} className="mt-4 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
                <input
                  type="text"
                  required
                  placeholder="Nom de l’école *"
                  value={newSchool.schoolName}
                  onChange={(e) => setNewSchool({ ...newSchool, schoolName: e.target.value })}
                  className="rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-[#1E3A8A] focus:outline-none"
                />
                <input
                  type="email"
                  required
                  placeholder="Email de l’école (notifications) *"
                  value={newSchool.authorizedEmail}
                  onChange={(e) => setNewSchool({ ...newSchool, authorizedEmail: e.target.value })}
                  className="rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-[#1E3A8A] focus:outline-none"
                />
                <input
                  type="text"
                  placeholder="Ville"
                  value={newSchool.city}
                  onChange={(e) => setNewSchool({ ...newSchool, city: e.target.value })}
                  className="rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-[#1E3A8A] focus:outline-none"
                />
                <input
                  type="text"
                  placeholder="Nom du directeur"
                  value={newSchool.contactName}
                  onChange={(e) => setNewSchool({ ...newSchool, contactName: e.target.value })}
                  className="rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-[#1E3A8A] focus:outline-none"
                />
                <input
                  type="tel"
                  placeholder="Téléphone"
                  value={newSchool.phone}
                  onChange={(e) => setNewSchool({ ...newSchool, phone: e.target.value })}
                  className="rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-[#1E3A8A] focus:outline-none"
                />
                <input
                  type="number"
                  min={1}
                  placeholder="Nb. classes"
                  value={newSchool.classCount}
                  onChange={(e) => setNewSchool({ ...newSchool, classCount: e.target.value })}
                  className="rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-[#1E3A8A] focus:outline-none"
                />
                <input
                  type="number"
                  min={1}
                  placeholder="Nb. élèves estimé"
                  value={newSchool.studentCount}
                  onChange={(e) => setNewSchool({ ...newSchool, studentCount: e.target.value })}
                  className="rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-[#1E3A8A] focus:outline-none"
                />
                <input
                  type="text"
                  placeholder="Code école unique (auto si vide)"
                  value={newSchool.accessCode}
                  onChange={(e) => setNewSchool({ ...newSchool, accessCode: e.target.value })}
                  className="rounded-xl border border-slate-200 px-3 py-2 font-mono text-sm uppercase text-slate-900 placeholder:font-sans placeholder:normal-case focus:border-[#1E3A8A] focus:outline-none"
                />
              </div>

              {/* Bloc compte APE optionnel */}
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3">
                <label className="flex items-center gap-2.5 text-sm font-semibold text-[#1E3A8A] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={newSchool.apeEnabled}
                    onChange={(e) => setNewSchool({ ...newSchool, apeEnabled: e.target.checked })}
                    className="h-4 w-4 accent-[#1E3A8A]"
                  />
                  <Users className="h-4 w-4" aria-hidden="true" />
                  Activer un compte « APE » séparé pour cette école
                </label>

                {newSchool.apeEnabled && (
                  <div className="space-y-3 pt-2 border-t border-slate-200/80">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <input
                        type="text"
                        placeholder="Code d’accès APE (auto si vide)"
                        value={newSchool.apeCode}
                        onChange={(e) => setNewSchool({ ...newSchool, apeCode: e.target.value })}
                        className="rounded-xl border border-slate-200 bg-white px-3 py-2 font-mono text-sm uppercase text-slate-900 placeholder:font-sans placeholder:normal-case"
                      />
                      <input
                        type="email"
                        placeholder="Email APE (optionnel, pour notifications)"
                        value={newSchool.apeEmail}
                        onChange={(e) => setNewSchool({ ...newSchool, apeEmail: e.target.value })}
                        className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900"
                      />
                    </div>

                    <div>
                      <p className="text-xs font-semibold text-slate-700 mb-2">
                        Ce que l’APE a le droit de voir / faire :
                      </p>
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                        {APE_PERMISSION_LABELS.map((perm) => (
                          <label
                            key={perm.key}
                            className="flex items-center gap-2 rounded-lg bg-white border border-slate-200 px-3 py-2 text-xs text-slate-700 cursor-pointer"
                          >
                            <input
                              type="checkbox"
                              checked={newSchool.apePermissions[perm.key]}
                              onChange={(e) =>
                                setNewSchool({
                                  ...newSchool,
                                  apePermissions: {
                                    ...newSchool.apePermissions,
                                    [perm.key]: e.target.checked,
                                  },
                                })
                              }
                              className="h-3.5 w-3.5 accent-[#1E3A8A]"
                            />
                            <span>{perm.label}</span>
                          </label>
                        ))}
                      </div>
                    </div>
                  </div>
                )}
              </div>

              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#1E3A8A] px-4 py-2 text-sm font-semibold text-white hover:bg-blue-950 disabled:bg-slate-400"
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  Ajouter l’école autorisée
                </button>
              </div>
            </form>
          </section>

          <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
            <div className="border-b border-slate-100 px-6 py-4">
              <h2 className="text-base font-bold text-[#1E3A8A]">
                Écoles enregistrées ({schools.length})
              </h2>
            </div>

            {schools.length === 0 ? (
              <p className="p-8 text-center text-sm text-slate-500">
                Aucune école autorisée pour le moment.
              </p>
            ) : (
              <div className="divide-y divide-slate-100">
                {schools.map((school) => (
                  <div
                    key={school.id}
                    className="flex flex-col md:flex-row md:items-center justify-between gap-4 px-6 py-4"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                        <span className="text-sm font-bold text-slate-900">{school.schoolName}</span>
                        {school.city && <span className="text-xs text-slate-500">· {school.city}</span>}
                        <span
                          className={`text-xs font-semibold ${
                            school.active ? 'text-emerald-700' : 'text-red-700'
                          }`}
                        >
                          · {school.active ? 'Actif' : 'Suspendu'}
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-slate-600 tabular-nums">
                        {school.authorizedEmail} · Code école :{' '}
                        <strong className="font-mono text-[#1E3A8A]">{school.accessCode}</strong>
                        {school.apeEnabled && school.apeCode && (
                          <>
                            {' '}
                            · Code APE :{' '}
                            <strong className="font-mono text-emerald-700">{school.apeCode}</strong>
                          </>
                        )}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() =>
                          setEditingApeSchool({
                            ...school,
                            apeEnabled: Boolean(school.apeEnabled),
                            apeCode: school.apeCode || '',
                            apeEmail: school.apeEmail || '',
                            apePermissions: {
                              ...DEFAULT_APE_PERMISSIONS,
                              ...(school.apePermissions || {}),
                            },
                          })
                        }
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                      >
                        <Users className="h-3.5 w-3.5 text-[#1E3A8A]" aria-hidden="true" />
                        APE &amp; droits
                      </button>

                      <button
                        type="button"
                        onClick={() => onPreviewSchool(school)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-[#1E3A8A] hover:bg-slate-50"
                      >
                        <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                        Ouvrir
                      </button>

                      <button
                        type="button"
                        onClick={() => handleToggleSchoolActive(school)}
                        className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                      >
                        {school.active ? 'Suspendre' : 'Réactiver'}
                      </button>

                      {confirmDeleteSchoolId === school.id ? (
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleDeleteSchool(school)}
                            className="rounded-lg bg-red-600 px-2.5 py-1.5 text-xs font-semibold text-white"
                          >
                            Confirmer
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteSchoolId(null)}
                            className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs text-slate-600"
                          >
                            Annuler
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteSchoolId(school.id)}
                          className="rounded-lg border border-slate-200 p-1.5 text-slate-400 hover:text-red-700"
                          aria-label={`Supprimer ${school.schoolName}`}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Modale édition APE d'une école existante */}
          {editingApeSchool && (
            <div
              className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
              onClick={() => setEditingApeSchool(null)}
            >
              <form
                onSubmit={handleSaveEditedApe}
                onClick={(e) => e.stopPropagation()}
                className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 shadow-xl space-y-4"
              >
                <h3 className="text-base font-bold text-[#1E3A8A]">
                  Compte APE — {editingApeSchool.schoolName}
                </h3>

                <label className="flex items-center gap-2 text-sm font-semibold text-slate-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(editingApeSchool.apeEnabled)}
                    onChange={(e) =>
                      setEditingApeSchool({ ...editingApeSchool, apeEnabled: e.target.checked })
                    }
                    className="h-4 w-4 accent-[#1E3A8A]"
                  />
                  Activer l’accès APE
                </label>

                {editingApeSchool.apeEnabled && (
                  <>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <input
                        type="text"
                        placeholder="Code APE (auto si vide)"
                        value={editingApeSchool.apeCode || ''}
                        onChange={(e) =>
                          setEditingApeSchool({ ...editingApeSchool, apeCode: e.target.value })
                        }
                        className="rounded-xl border border-slate-200 px-3 py-2 font-mono text-sm uppercase"
                      />
                      <input
                        type="email"
                        placeholder="Email APE (optionnel)"
                        value={editingApeSchool.apeEmail || ''}
                        onChange={(e) =>
                          setEditingApeSchool({ ...editingApeSchool, apeEmail: e.target.value })
                        }
                        className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
                      />
                    </div>

                    <div className="space-y-2">
                      <p className="text-xs font-semibold text-slate-700">Droits de l’APE :</p>
                      {APE_PERMISSION_LABELS.map((perm) => (
                        <label
                          key={perm.key}
                          className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer"
                        >
                          <input
                            type="checkbox"
                            checked={Boolean(editingApeSchool.apePermissions?.[perm.key])}
                            onChange={(e) =>
                              setEditingApeSchool({
                                ...editingApeSchool,
                                apePermissions: {
                                  ...(editingApeSchool.apePermissions ?? DEFAULT_APE_PERMISSIONS),
                                  [perm.key]: e.target.checked,
                                },
                              })
                            }
                            className="h-4 w-4 accent-[#1E3A8A]"
                          />
                          <span>{perm.label}</span>
                        </label>
                      ))}
                    </div>
                  </>
                )}

                <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => setEditingApeSchool(null)}
                    className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600"
                  >
                    Annuler
                  </button>
                  <button
                    type="submit"
                    disabled={saving}
                    className="rounded-xl bg-[#1E3A8A] px-4 py-2 text-xs font-semibold text-white"
                  >
                    Enregistrer APE
                  </button>
                </div>
              </form>
            </div>
          )}
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 2 : CATALOGUE & PRIX                                              */}
      {/* ===================================================================== */}
      {activeTab === 'catalog' && (
        <div className="space-y-6">
          <section className="rounded-2xl border border-slate-200 bg-white p-6">
            <h2 className="text-base font-bold text-[#1E3A8A]">Ajouter un produit au catalogue</h2>
            <p className="mt-1 text-xs text-slate-500">
              Prix de référence (Tarif moyenne saison). Les hausses/baisses selon la saison
              s’appliquent automatiquement dessus.
            </p>
            <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
              <select
                value={newProd.categoryId}
                onChange={(e) =>
                  setNewProd({ ...newProd, categoryId: e.target.value as CatalogCategoryId })
                }
                className="rounded-xl border border-slate-200 px-3 py-2 text-sm bg-white"
              >
                {CATALOG_CATEGORIES.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.title}
                  </option>
                ))}
              </select>
              <input
                type="text"
                placeholder="Nom du produit"
                value={newProd.name}
                onChange={(e) => setNewProd({ ...newProd, name: e.target.value })}
                className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
              <input
                type="text"
                placeholder="Description"
                value={newProd.description}
                onChange={(e) => setNewProd({ ...newProd, description: e.target.value })}
                className="sm:col-span-2 rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
              <input
                type="number"
                step="0.10"
                min={0}
                placeholder="Net (€)"
                value={newProd.netPrice}
                onChange={(e) => setNewProd({ ...newProd, netPrice: e.target.value })}
                className="rounded-xl border border-slate-200 px-3 py-2 font-mono text-sm"
              />
              <input
                type="number"
                step="0.10"
                min={0}
                placeholder="Conseillé (€)"
                value={newProd.recommendedPrice}
                onChange={(e) => setNewProd({ ...newProd, recommendedPrice: e.target.value })}
                className="rounded-xl border border-slate-200 px-3 py-2 font-mono text-sm"
              />
            </div>
            <div className="mt-3 flex justify-end">
              <button
                type="button"
                onClick={handleAddProduct}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#1E3A8A] px-4 py-2 text-xs font-semibold text-white"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                Ajouter le produit
              </button>
            </div>
          </section>

          <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
            <div className="flex items-center justify-between gap-4 border-b border-slate-100 px-6 py-4">
              <h2 className="text-base font-bold text-[#1E3A8A]">
                Produits &amp; tarifs de base ({draftProducts.length})
              </h2>
              <button
                type="button"
                disabled={saving}
                onClick={() => persistStudio()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#1E3A8A] px-4 py-2 text-xs font-semibold text-white disabled:bg-slate-400"
              >
                <Save className="h-3.5 w-3.5" aria-hidden="true" />
                Enregistrer les prix
              </button>
            </div>

            <div className="divide-y divide-slate-100">
              {draftProducts.map((prod, idx) => (
                <div
                  key={prod.id}
                  className="grid grid-cols-1 md:grid-cols-12 items-center gap-3 px-6 py-3.5"
                >
                  <div className="md:col-span-3">
                    <input
                      type="text"
                      value={prod.name}
                      onChange={(e) => {
                        const next = [...draftProducts];
                        next[idx] = { ...prod, name: e.target.value };
                        setDraftProducts(next);
                      }}
                      className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-sm font-semibold"
                    />
                  </div>
                  <div className="md:col-span-4">
                    <input
                      type="text"
                      value={prod.description}
                      onChange={(e) => {
                        const next = [...draftProducts];
                        next[idx] = { ...prod, description: e.target.value };
                        setDraftProducts(next);
                      }}
                      className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs"
                    />
                  </div>
                  <div className="md:col-span-2">
                    <label className="block text-[10px] text-slate-500">Net photo (€)</label>
                    <input
                      type="number"
                      step="0.10"
                      min={0}
                      value={prod.netPrice}
                      onChange={(e) => {
                        const val = Math.max(0, Number.parseFloat(e.target.value) || 0);
                        const next = [...draftProducts];
                        next[idx] = { ...prod, netPrice: Math.round(val * 100) / 100 };
                        setDraftProducts(next);
                      }}
                      className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 font-mono text-sm"
                    />
                  </div>
                  <div className="md:col-span-2">
                    <label className="block text-[10px] text-slate-500">Conseillé (€)</label>
                    <input
                      type="number"
                      step="0.10"
                      min={prod.netPrice}
                      value={prod.recommendedPrice}
                      onChange={(e) => {
                        const val = Math.max(prod.netPrice, Number.parseFloat(e.target.value) || 0);
                        const next = [...draftProducts];
                        next[idx] = { ...prod, recommendedPrice: Math.round(val * 100) / 100 };
                        setDraftProducts(next);
                      }}
                      className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 font-mono text-sm text-[#1E3A8A]"
                    />
                  </div>
                  <div className="md:col-span-1 flex justify-end">
                    <button
                      type="button"
                      onClick={() => setDraftProducts(draftProducts.filter((item) => item.id !== prod.id))}
                      className="rounded-lg border border-slate-200 p-2 text-slate-400 hover:text-red-700"
                      aria-label={`Supprimer ${prod.name}`}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 3 : CONDITIONNEMENTS (0 € = ÉCO SIMPLE, +X € CLASSIQUE, -X € BAS) */}
      {/* ===================================================================== */}
      {activeTab === 'packaging' && (
        <div className="space-y-6">
          <section className="rounded-2xl border border-slate-200 bg-white p-6">
            <h2 className="text-base font-bold text-[#1E3A8A]">Ajouter un conditionnement</h2>
            <p className="mt-1 text-xs text-slate-500">
              Mettez <strong>0.00</strong> pour un conditionnement inclus (comme Pochette Éco
              simple), un nombre positif (ex. <strong>0.35</strong>) pour un supplément, ou un nombre
              négatif (ex. <strong>-0.40</strong>) pour une option moins chère.
            </p>
            <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
              <input
                type="text"
                placeholder="Nom de la pochette"
                value={newPack.name}
                onChange={(e) => setNewPack({ ...newPack, name: e.target.value })}
                className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
              <input
                type="text"
                placeholder="Mention courte"
                value={newPack.highlight}
                onChange={(e) => setNewPack({ ...newPack, highlight: e.target.value })}
                className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
              <input
                type="text"
                placeholder="Description"
                value={newPack.description}
                onChange={(e) => setNewPack({ ...newPack, description: e.target.value })}
                className="lg:col-span-2 rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
              <input
                type="number"
                step="0.05"
                min={-10}
                placeholder="+/- €/cde"
                value={newPack.unitCost}
                onChange={(e) => setNewPack({ ...newPack, unitCost: e.target.value })}
                className="rounded-xl border border-slate-200 px-3 py-2 font-mono text-sm"
              />
            </div>
            <div className="mt-3 flex justify-end">
              <button
                type="button"
                onClick={handleAddPackaging}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#1E3A8A] px-4 py-2 text-xs font-semibold text-white"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                Ajouter l’option
              </button>
            </div>
          </section>

          <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
            <div className="flex items-center justify-between gap-4 border-b border-slate-100 px-6 py-4">
              <h2 className="text-base font-bold text-[#1E3A8A]">
                Options de conditionnement ({draftPackaging.length})
              </h2>
              <button
                type="button"
                disabled={saving}
                onClick={() => persistStudio()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#1E3A8A] px-4 py-2 text-xs font-semibold text-white disabled:bg-slate-400"
              >
                <Save className="h-3.5 w-3.5" aria-hidden="true" />
                Enregistrer
              </button>
            </div>

            <div className="divide-y divide-slate-100">
              {draftPackaging.map((item, idx) => (
                <div
                  key={item.id}
                  className="grid grid-cols-1 md:grid-cols-12 items-center gap-3 px-6 py-4"
                >
                  <div className="md:col-span-3">
                    <input
                      type="text"
                      value={item.name}
                      onChange={(e) => {
                        const next = [...draftPackaging];
                        next[idx] = { ...item, name: e.target.value };
                        setDraftPackaging(next);
                      }}
                      className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-sm font-semibold"
                    />
                  </div>
                  <div className="md:col-span-6">
                    <input
                      type="text"
                      value={item.description}
                      onChange={(e) => {
                        const next = [...draftPackaging];
                        next[idx] = { ...item, description: e.target.value };
                        setDraftPackaging(next);
                      }}
                      className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs"
                    />
                  </div>
                  <div className="md:col-span-2">
                    <label className="block text-[10px] text-slate-500">+/- €/cde</label>
                    <input
                      type="number"
                      step="0.05"
                      min={-10}
                      value={item.unitCost}
                      onChange={(e) => {
                        const val = Number.parseFloat(e.target.value) || 0;
                        const rounded = Math.round(val * 100) / 100;
                        const next = [...draftPackaging];
                        next[idx] = {
                          ...item,
                          unitCost: rounded,
                          impactLabel: formatPackagingImpact(rounded),
                          isEco: rounded <= 0,
                        };
                        setDraftPackaging(next);
                      }}
                      className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 font-mono text-sm"
                    />
                  </div>
                  <div className="md:col-span-1 flex justify-end">
                    <button
                      type="button"
                      onClick={() =>
                        setDraftPackaging(draftPackaging.filter((opt) => opt.id !== item.id))
                      }
                      className="rounded-lg border border-slate-200 p-2 text-slate-400 hover:text-red-700"
                      aria-label={`Supprimer ${item.name}`}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 4 : FONDS PHOTO                                                   */}
      {/* ===================================================================== */}
      {activeTab === 'backdrops' && (
        <div className="space-y-6">
          <section className="rounded-2xl border border-slate-200 bg-white p-6">
            <h2 className="text-base font-bold text-[#1E3A8A]">Ajouter un fond photo</h2>
            <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <input
                type="text"
                placeholder="Nom du fond"
                value={newBackdrop.name}
                onChange={(e) => setNewBackdrop({ ...newBackdrop, name: e.target.value })}
                className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
              <input
                type="text"
                placeholder="Ambiance courte"
                value={newBackdrop.subtitle}
                onChange={(e) => setNewBackdrop({ ...newBackdrop, subtitle: e.target.value })}
                className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
              <input
                type="text"
                placeholder="Description"
                value={newBackdrop.description}
                onChange={(e) => setNewBackdrop({ ...newBackdrop, description: e.target.value })}
                className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
              <input
                type="text"
                placeholder="URL image"
                value={newBackdrop.imageUrl}
                onChange={(e) => setNewBackdrop({ ...newBackdrop, imageUrl: e.target.value })}
                className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
            <div className="mt-3 flex justify-end">
              <button
                type="button"
                onClick={handleAddBackdrop}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#1E3A8A] px-4 py-2 text-xs font-semibold text-white"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                Ajouter ce fond
              </button>
            </div>
          </section>

          <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
            <div className="flex items-center justify-between gap-4 border-b border-slate-100 px-6 py-4">
              <h2 className="text-base font-bold text-[#1E3A8A]">
                Fonds photo disponibles ({draftBackdrops.length})
              </h2>
              <button
                type="button"
                disabled={saving}
                onClick={() => persistStudio()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#1E3A8A] px-4 py-2 text-xs font-semibold text-white disabled:bg-slate-400"
              >
                <Save className="h-3.5 w-3.5" aria-hidden="true" />
                Enregistrer
              </button>
            </div>

            <div className="divide-y divide-slate-100">
              {draftBackdrops.map((bg, idx) => (
                <div
                  key={bg.id}
                  className="flex flex-col md:flex-row md:items-center gap-4 px-6 py-4"
                >
                  <div className="h-16 w-24 shrink-0 overflow-hidden rounded-lg border border-slate-200 bg-slate-100">
                    {bg.imageUrl ? (
                      <img
                        src={bg.imageUrl}
                        alt={bg.name}
                        referrerPolicy="no-referrer"
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <div className="h-full w-full" style={{ background: bg.fallbackGradient }} />
                    )}
                  </div>

                  <div className="flex-1 grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    <input
                      type="text"
                      value={bg.name}
                      onChange={(e) => {
                        const next = [...draftBackdrops];
                        next[idx] = { ...bg, name: e.target.value };
                        setDraftBackdrops(next);
                      }}
                      className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-sm font-semibold"
                    />
                    <input
                      type="text"
                      value={bg.description}
                      onChange={(e) => {
                        const next = [...draftBackdrops];
                        next[idx] = { ...bg, description: e.target.value };
                        setDraftBackdrops(next);
                      }}
                      className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs"
                    />
                    <input
                      type="text"
                      value={bg.imageUrl}
                      placeholder="URL photo"
                      onChange={(e) => {
                        const next = [...draftBackdrops];
                        next[idx] = { ...bg, imageUrl: e.target.value };
                        setDraftBackdrops(next);
                      }}
                      className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs"
                    />
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        const next = [...draftBackdrops];
                        next[idx] = { ...bg, enabled: bg.enabled === false ? true : false };
                        setDraftBackdrops(next);
                      }}
                      className={`rounded-lg border px-3 py-1.5 text-xs font-semibold ${
                        bg.enabled !== false
                          ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                          : 'border-slate-200 bg-slate-50 text-slate-500'
                      }`}
                    >
                      {bg.enabled !== false ? 'Disponible' : 'Masqué'}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setDraftBackdrops(draftBackdrops.filter((item) => item.id !== bg.id))
                      }
                      className="rounded-lg border border-slate-200 p-2 text-slate-400 hover:text-red-700"
                      aria-label={`Supprimer ${bg.name}`}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 5 : MESSAGERIE                                                    */}
      {/* ===================================================================== */}
      {activeTab === 'messages' && (
        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
          <div className="border-b border-slate-100 px-6 py-4">
            <h2 className="text-base font-bold text-[#1E3A8A]">
              Messagerie centralisée (notification e-mail auto à l’école lors de votre réponse)
            </h2>
            <p className="mt-0.5 flex items-center gap-1.5 text-xs text-slate-500">
              <Lock className="h-3.5 w-3.5 text-slate-400 shrink-0" aria-hidden="true" />
              <span>Stockage immuable garanti : aucun message ne peut être modifié ni supprimé.</span>
            </p>
          </div>

          {schools.length === 0 ? (
            <p className="p-8 text-center text-sm text-slate-500">
              Ajoutez au moins une école autorisée pour échanger des messages.
            </p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-12 min-h-[460px]">
              <div className="md:col-span-4 border-b md:border-b-0 md:border-r border-slate-100 divide-y divide-slate-100">
                {schools.map((school) => {
                  const selected = school.id === selectedSchoolIdForChat;
                  return (
                    <button
                      key={school.id}
                      type="button"
                      onClick={() => setSelectedSchoolIdForChat(school.id)}
                      className={`w-full px-5 py-3.5 text-left transition-colors ${
                        selected ? 'bg-blue-50/50' : 'hover:bg-slate-50'
                      }`}
                    >
                      <p
                        className={`truncate text-sm font-semibold ${
                          selected ? 'text-[#1E3A8A]' : 'text-slate-900'
                        }`}
                      >
                        {school.schoolName}
                      </p>
                      <p className="truncate text-xs text-slate-500">
                        {school.contactName || school.authorizedEmail}
                      </p>
                    </button>
                  );
                })}
              </div>

              <div className="md:col-span-8 flex flex-col bg-[#F8FAFC]">
                <div className="flex-1 overflow-y-auto p-5 space-y-4 max-h-[380px]">
                  {chatMessages.length === 0 ? (
                    <p className="py-12 text-center text-sm text-slate-500">
                      Aucun message échangé avec {selectedChatSchool?.schoolName}.
                    </p>
                  ) : (
                    chatMessages.map((msg) => {
                      const isPhoto = msg.senderRole === 'photographer';
                      const isSummary = msg.messageType === 'validation_summary';
                      const timeStr =
                        msg.createdAt && typeof msg.createdAt.toDate === 'function'
                          ? new Intl.DateTimeFormat('fr-FR', {
                              day: '2-digit',
                              month: 'short',
                              hour: '2-digit',
                              minute: '2-digit',
                            }).format(msg.createdAt.toDate())
                          : 'À l’instant';

                      return (
                        <div
                          key={msg.id}
                          className={`flex flex-col ${isPhoto ? 'items-end' : 'items-start'}`}
                        >
                          <div className="mb-1 flex items-center gap-2 text-[11px] text-slate-500">
                            <span className="font-semibold text-slate-700">{msg.senderName}</span>
                            <span aria-hidden="true">·</span>
                            <span className="tabular-nums">{timeStr}</span>
                          </div>
                          <div
                            className={`max-w-[85%] rounded-2xl px-4 py-3 text-sm leading-relaxed whitespace-pre-line ${
                              isSummary
                                ? 'border border-emerald-200 bg-emerald-50 text-emerald-950'
                                : isPhoto
                                ? 'bg-[#1E3A8A] text-white'
                                : 'border border-slate-200 bg-white text-slate-800'
                            }`}
                          >
                            {msg.body}
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>

                <form
                  onSubmit={handleSendPhotographerReply}
                  className="border-t border-slate-200 bg-white p-4 flex items-end gap-2"
                >
                  <textarea
                    rows={2}
                    maxLength={3000}
                    value={chatReply}
                    onChange={(e) => setChatReply(e.target.value)}
                    placeholder={`Répondre à ${selectedChatSchool?.schoolName ?? 'l’école'}…`}
                    className="flex-1 resize-none rounded-xl border border-slate-200 px-3.5 py-2 text-sm text-slate-900"
                  />
                  <button
                    type="submit"
                    disabled={!chatReply.trim() || sendingReply || !selectedChatSchool}
                    className="flex h-10 items-center gap-1.5 rounded-xl bg-[#1E3A8A] px-4 text-sm font-semibold text-white hover:bg-blue-950 disabled:bg-slate-300 shrink-0"
                  >
                    <Send className="h-4 w-4" aria-hidden="true" />
                    Envoyer
                  </button>
                </form>
              </div>
            </div>
          )}
        </section>
      )}

      {/* ===================================================================== */}
      {/* TAB 6 : SAISONS, NOTIFICATIONS EMAILJS & ARCHIVES PDF                 */}
      {/* ===================================================================== */}
      {activeTab === 'settings' && (
        <div className="space-y-6">
          <form
            onSubmit={handleSaveAllSettings}
            className="rounded-2xl border border-slate-200 bg-white p-6 space-y-6"
          >
            {/* Réglage des 3 Saisons */}
            <div className="space-y-4">
              <div>
                <h2 className="flex items-center gap-2 text-base font-bold text-[#1E3A8A]">
                  <CalendarRange className="h-4 w-4" aria-hidden="true" />
                  3 Saisons tarifaires &amp; fermeture d’été
                </h2>
                <p className="mt-1 text-xs text-slate-500">
                  Variation en % par rapport au tarif moyenne saison (ex. +15 pour +15 %, -10 pour
                  -10 %, 0 pour le prix moyen).
                </p>
              </div>

              <div className="space-y-3">
                {draftSeasons.map((season, idx) => {
                  const pct = Math.round((season.multiplier - 1) * 100);
                  return (
                    <div
                      key={season.id}
                      className="grid grid-cols-1 sm:grid-cols-12 items-center gap-3 rounded-xl border border-slate-200 bg-slate-50/50 p-3"
                    >
                      <div className="sm:col-span-4">
                        <p className="text-sm font-bold text-[#1E3A8A]">{season.label}</p>
                        <p className="text-xs text-slate-500">{season.priceTierLabel}</p>
                      </div>
                      <div className="sm:col-span-3">
                        <label className="block text-[10px] text-slate-500">Début (MM-JJ)</label>
                        <input
                          type="text"
                          value={season.startMonthDay}
                          onChange={(e) => {
                            const next = [...draftSeasons];
                            next[idx] = { ...season, startMonthDay: e.target.value };
                            setDraftSeasons(next);
                          }}
                          className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-mono text-xs"
                        />
                      </div>
                      <div className="sm:col-span-3">
                        <label className="block text-[10px] text-slate-500">Fin (MM-JJ)</label>
                        <input
                          type="text"
                          value={season.endMonthDay}
                          onChange={(e) => {
                            const next = [...draftSeasons];
                            next[idx] = { ...season, endMonthDay: e.target.value };
                            setDraftSeasons(next);
                          }}
                          className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-mono text-xs"
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <label className="block text-[10px] text-slate-500">Variation (%)</label>
                        <input
                          type="number"
                          step="1"
                          value={pct}
                          onChange={(e) => {
                            const nextPct = Number(e.target.value) || 0;
                            const next = [...draftSeasons];
                            next[idx] = {
                              ...season,
                              multiplier: Math.max(0.2, Math.round((1 + nextPct / 100) * 100) / 100),
                            };
                            setDraftSeasons(next);
                          }}
                          className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-mono text-xs font-bold text-[#1E3A8A]"
                        />
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 rounded-xl border border-slate-200 bg-slate-50/50 p-3">
                <div>
                  <label className="block text-[10px] text-slate-500">
                    Fermeture été début (MM-JJ)
                  </label>
                  <input
                    type="text"
                    value={draftSummer.startMonthDay}
                    onChange={(e) => setDraftSummer({ ...draftSummer, startMonthDay: e.target.value })}
                    className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-mono text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[10px] text-slate-500">
                    Fermeture été fin (MM-JJ)
                  </label>
                  <input
                    type="text"
                    value={draftSummer.endMonthDay}
                    onChange={(e) => setDraftSummer({ ...draftSummer, endMonthDay: e.target.value })}
                    className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-mono text-xs"
                  />
                </div>
              </div>
            </div>

            {/* Notifications E-mail EmailJS */}
            <div className="pt-5 border-t border-slate-100 space-y-4">
              <div>
                <h2 className="flex items-center gap-2 text-base font-bold text-[#1E3A8A]">
                  <Mail className="h-4 w-4" aria-hidden="true" />
                  Notifications e-mail automatiques (EmailJS gratuit)
                </h2>
                <p className="mt-1 text-xs text-slate-500">
                  Créez un compte gratuit sur <strong>emailjs.com</strong> avec un modèle utilisant{' '}
                  <code>{'{{to_email}}'}</code>, <code>{'{{subject}}'}</code> et{' '}
                  <code>{'{{message}}'}</code>, puis collez les 3 codes ci-dessous.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Votre email de réception
                  </label>
                  <input
                    type="email"
                    required
                    value={draftNotifyEmail}
                    onChange={(e) => setDraftNotifyEmail(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    EmailJS Service ID
                  </label>
                  <input
                    type="text"
                    placeholder="ex : service_xxxxxx"
                    value={draftEmailjsService}
                    onChange={(e) => setDraftEmailjsService(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2 font-mono text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    EmailJS Template ID
                  </label>
                  <input
                    type="text"
                    placeholder="ex : template_xxxxxx"
                    value={draftEmailjsTemplate}
                    onChange={(e) => setDraftEmailjsTemplate(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2 font-mono text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    EmailJS Public Key
                  </label>
                  <input
                    type="text"
                    placeholder="ex : user_xxxxxxxx"
                    value={draftEmailjsKey}
                    onChange={(e) => setDraftEmailjsKey(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2 font-mono text-sm"
                  />
                </div>
              </div>
            </div>

            {/* Identité studio + dates bloquées */}
            <div className="pt-5 border-t border-slate-100 grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Nom du studio
                </label>
                <input
                  type="text"
                  required
                  value={draftBrandName}
                  onChange={(e) => setDraftBrandName(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Sous-titre
                </label>
                <input
                  type="text"
                  value={draftSubtitle}
                  onChange={(e) => setDraftSubtitle(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Téléphone
                </label>
                <input
                  type="tel"
                  value={draftPhone}
                  onChange={(e) => setDraftPhone(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm"
                />
              </div>
            </div>

            <div className="pt-4 border-t border-slate-100">
              <p className="text-xs font-semibold text-slate-700 mb-2">
                Bloquer manuellement des dates déjà prises :
              </p>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="date"
                  value={newBlockedDate}
                  onChange={(e) => setNewBlockedDate(e.target.value)}
                  className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (!newBlockedDate || draftBookedDates.includes(newBlockedDate)) return;
                    setDraftBookedDates([...draftBookedDates, newBlockedDate].sort());
                    setNewBlockedDate('');
                  }}
                  className="rounded-xl border border-slate-200 px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Bloquer cette date
                </button>
              </div>
              {draftBookedDates.length > 0 && (
                <div className="mt-2.5 flex flex-wrap gap-2">
                  {draftBookedDates.map((d) => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => setDraftBookedDates(draftBookedDates.filter((x) => x !== d))}
                      className="rounded-lg border border-red-200 bg-red-50 px-2.5 py-1 font-mono text-xs text-red-800"
                    >
                      {d} ×
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-2 rounded-xl bg-[#1E3A8A] px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-950 disabled:bg-slate-400"
              >
                <Save className="h-4 w-4" aria-hidden="true" />
                Enregistrer tous les paramètres
              </button>
            </div>
          </form>

          {/* Archives PDF */}
          <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
            <div className="border-b border-slate-100 px-6 py-4">
              <h2 className="text-base font-bold text-[#1E3A8A]">
                Récapitulatifs PDF reçus ({pdfDispatches.length})
              </h2>
            </div>

            {pdfDispatches.length === 0 ? (
              <p className="p-6 text-center text-sm text-slate-500">
                Aucune validation reçue pour le moment.
              </p>
            ) : (
              <div className="divide-y divide-slate-100">
                {pdfDispatches.map((dispatch) => {
                  const school = schools.find((s) => s.id === dispatch.schoolId);
                  return (
                    <div
                      key={dispatch.id}
                      className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-6 py-4"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-slate-900">
                          {dispatch.schoolName}{' '}
                          <span className="font-mono text-xs font-medium text-[#1E3A8A]">
                            · {dispatch.reference}
                          </span>
                        </p>
                        <p className="mt-0.5 text-xs text-slate-500 tabular-nums">
                          Dates : {dispatch.selectedDates.join(', ') || '—'} ·{' '}
                          {dispatch.packagingName} · {dispatch.catalogSummary.length} produits
                        </p>
                      </div>

                      <button
                        type="button"
                        onClick={() =>
                          downloadSummaryPdf({
                            reference: dispatch.reference,
                            brandName: draftBrandName,
                            schoolName: dispatch.schoolName,
                            city: school?.city,
                            contactName: school?.contactName,
                            authorizedEmail: school?.authorizedEmail,
                            phone: school?.phone,
                            classCount: school?.classCount,
                            studentCount: school?.studentCount,
                            selectedDates: dispatch.selectedDates,
                            backdropName: dispatch.backdropName,
                            packagingName: dispatch.packagingName,
                            packagingUnitCost: dispatch.packagingUnitCost,
                            siblings: dispatch.siblings,
                            accessHours: dispatch.accessHours,
                            notes: dispatch.notes,
                            catalogSummary: dispatch.catalogSummary,
                          })
                        }
                        className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3.5 py-2 text-xs font-semibold text-[#1E3A8A] hover:bg-slate-50"
                      >
                        <FileDown className="h-3.5 w-3.5" aria-hidden="true" />
                        Télécharger PDF
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Changer le code secret photographe */}
          <form
            onSubmit={handleChangeAdminCode}
            className="rounded-2xl border border-slate-200 bg-white p-6 space-y-4"
          >
            <div>
              <h2 className="text-base font-bold text-[#1E3A8A]">
                Modifier votre code secret photographe
              </h2>
              <p className="mt-1 text-xs text-slate-500">
                Code actuel par défaut : <code>Lauser-2030</code>.
              </p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <input
                type="password"
                required
                minLength={4}
                placeholder="Code actuel"
                value={currentCode}
                onChange={(e) => setCurrentCode(e.target.value)}
                className="rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm"
              />
              <input
                type="password"
                required
                minLength={4}
                maxLength={32}
                placeholder="Nouveau code (4 caractères min.)"
                value={newAdminCode}
                onChange={(e) => setNewAdminCode(e.target.value)}
                className="rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm"
              />
            </div>
            <div className="flex justify-end">
              <button
                type="submit"
                disabled={saving}
                className="rounded-xl border border-[#1E3A8A] px-4 py-2 text-xs font-semibold text-[#1E3A8A] hover:bg-blue-50/50"
              >
                Mettre à jour le code secret
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
