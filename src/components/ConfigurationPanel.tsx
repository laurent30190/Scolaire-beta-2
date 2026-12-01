import { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  CalendarRange,
  Check,
  Download,
  Eye,
  FileDown,
  FileText,
  ImagePlus,
  Lock,
  Mail,
  Palette,
  Paperclip,
  PieChart,
  Plus,
  Save,
  Send,
  Trash2,
  Upload,
  Users,
  X,
} from 'lucide-react';
import {
  CATALOG_CATEGORIES,
  DEFAULT_APE_PERMISSIONS,
  DEFAULT_CUSTOM_BACKDROP_GUIDE,
  DEFAULT_MARGIN_BREAKDOWN,
  DEFAULT_SEASONS,
  DEFAULT_SUMMER_CLOSURE,
} from '../config';
import {
  createAuthorizedSchool,
  deleteAuthorizedSchool,
  exportFullBackupData,
  restoreFullBackupData,
  savePrivateSettings,
  saveStudioSettings,
  sendImmutableMessage,
  subscribeToPdfDispatches,
  subscribeToSchoolMessages,
  unlockPhotographerWithCode,
  updateAuthorizedSchool,
  type FullBackupPayload,
} from '../services/firestoreService';
import type {
  ApePermissions,
  AuthorizedSchool,
  CatalogCategoryId,
  CustomBackdropGuide,
  InvisiblePdfDispatch,
  MarginBreakdownConfig,
  MessageAttachment,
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
import { compressImageToDataUrl, fileToMessageAttachment } from '../utils/imageHelper';
import { downloadSummaryPdf } from '../utils/pdfGenerator';
import { getSeasonDiscountPercent } from '../utils/seasons';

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
  { id: 'settings', label: 'Saisons, E-mails & Sauvegarde' },
];

const APE_PERMISSION_LABELS: Array<{ key: keyof ApePermissions; label: string }> = [
  { key: 'canViewDates', label: 'Voir le calendrier et les dates' },
  { key: 'canEditDates', label: 'Choisir ou modifier les dates' },
  { key: 'canViewPrices', label: 'Voir les tarifs et marges' },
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
  const [draftCustomBackdrop, setDraftCustomBackdrop] = useState<CustomBackdropGuide>(
    studioSettings.customBackdropGuide ?? DEFAULT_CUSTOM_BACKDROP_GUIDE
  );
  const [draftMarginBreakdown, setDraftMarginBreakdown] = useState<MarginBreakdownConfig>(
    studioSettings.marginBreakdown ?? DEFAULT_MARGIN_BREAKDOWN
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

  const [newPack, setNewPack] = useState({
    name: '',
    highlight: '',
    description: '',
    unitCost: '0.00',
  });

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
  const [chatAttachment, setChatAttachment] = useState<MessageAttachment | null>(null);
  const [sendingReply, setSendingReply] = useState(false);
  const [pdfDispatches, setPdfDispatches] = useState<InvisiblePdfDispatch[]>([]);

  const chatFileInputRef = useRef<HTMLInputElement | null>(null);
  const restoreInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setDraftProducts(studioSettings.products);
    setDraftPackaging(studioSettings.packagingOptions);
    setDraftBackdrops(studioSettings.backdrops);
    setDraftBookedDates(studioSettings.bookedDates);
    setDraftSeasons(studioSettings.seasons ?? DEFAULT_SEASONS);
    setDraftSummer(studioSettings.summerClosure ?? DEFAULT_SUMMER_CLOSURE);
    setDraftCustomBackdrop(studioSettings.customBackdropGuide ?? DEFAULT_CUSTOM_BACKDROP_GUIDE);
    setDraftMarginBreakdown(studioSettings.marginBreakdown ?? DEFAULT_MARGIN_BREAKDOWN);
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
        customBackdropGuide: overrides?.customBackdropGuide ?? draftCustomBackdrop,
        marginBreakdown: overrides?.marginBreakdown ?? draftMarginBreakdown,
      });
      flashSuccess('Configuration enregistrée.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erreur lors de la sauvegarde.');
    } finally {
      setSaving(false);
    }
  };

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

  // Import d'une image de fond directement depuis l'ordinateur
  const handleUploadNewBackdropImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const dataUrl = await compressImageToDataUrl(file, 1100, 0.78);
      setNewBackdrop((prev) => ({ ...prev, imageUrl: dataUrl }));
      flashSuccess('Image prête ! Cliquez sur « Ajouter ce fond ».');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Impossible d'importer l'image.");
    }
  };

  const handleUploadExistingBackdropImage = async (
    idx: number,
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const dataUrl = await compressImageToDataUrl(file, 1100, 0.78);
      const next = [...draftBackdrops];
      next[idx] = { ...next[idx], imageUrl: dataUrl };
      setDraftBackdrops(next);
      flashSuccess('Image chargée ! Cliquez sur « Enregistrer » pour valider.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Impossible d'importer l'image.");
    }
  };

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

  const handleChatFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const att = await fileToMessageAttachment(file);
      setChatAttachment(att);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Fichier trop lourd ou invalide.');
    }
  };

  const handleChatPaste = async (e: React.ClipboardEvent<HTMLTextAreaElement>) => {
    const items = e.clipboardData?.items;
    if (!items) return;
    for (const item of Array.from(items)) {
      if (item.type.startsWith('image/')) {
        const file = item.getAsFile();
        if (file) {
          e.preventDefault();
          try {
            const att = await fileToMessageAttachment(file);
            setChatAttachment(att);
          } catch (err) {
            setErrorMsg(err instanceof Error ? err.message : 'Capture invalide.');
          }
          return;
        }
      }
    }
  };

  const handleSendPhotographerReply = async (e: React.FormEvent) => {
    e.preventDefault();
    const school = schools.find((s) => s.id === selectedSchoolIdForChat);
    if (!school || (!chatReply.trim() && !chatAttachment) || sendingReply) return;

    setSendingReply(true);
    setErrorMsg('');
    try {
      await sendImmutableMessage({
        school,
        senderRole: 'photographer',
        senderName: draftBrandName || 'Photographe',
        body: chatReply.trim(),
        attachment: chatAttachment,
        messageType: 'chat',
      });
      setChatReply('');
      setChatAttachment(null);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Impossible d'envoyer le message.");
    } finally {
      setSendingReply(false);
    }
  };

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
        customBackdropGuide: draftCustomBackdrop,
        marginBreakdown: draftMarginBreakdown,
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
      flashSuccess('Tous vos paramètres ont été enregistrés.');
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

  // Télécharger une sauvegarde complète sur le PC
  const handleDownloadFullBackup = async () => {
    setSaving(true);
    setErrorMsg('');
    try {
      const backup = await exportFullBackupData();
      const blob = new Blob([JSON.stringify(backup, null, 2)], {
        type: 'application/json;charset=utf-8',
      });
      const url = URL.createObjectURL(blob);
      const dateStr = new Date().toISOString().slice(0, 10);
      const a = document.createElement('a');
      a.href = url;
      a.download = `sauvegarde-configurateur-${dateStr}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      flashSuccess('Sauvegarde complète téléchargée sur votre ordinateur.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Impossible de créer la sauvegarde.');
    } finally {
      setSaving(false);
    }
  };

  // Restaurer depuis un fichier de sauvegarde
  const handleRestoreFromFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (
      !window.confirm(
        'Voulez-vous restaurer cette sauvegarde ? Cela mettra à jour vos écoles, prix, fonds et paramètres.'
      )
    ) {
      return;
    }
    setSaving(true);
    setErrorMsg('');
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as FullBackupPayload;
      await restoreFullBackupData(parsed);
      flashSuccess('Sauvegarde restaurée avec succès !');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Fichier de sauvegarde invalide.');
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

      {/* TAB 1 : ÉCOLES & APE */}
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
                  placeholder="Directeur / Directrice (ou APE)"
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

      {/* TAB 2 : CATALOGUE */}
      {activeTab === 'catalog' && (
        <div className="space-y-6">
          <section className="rounded-2xl border border-slate-200 bg-white p-6">
            <h2 className="text-base font-bold text-[#1E3A8A]">Ajouter un produit au catalogue</h2>
            <p className="mt-1 text-xs text-slate-500">
              Prix de base pour la Rentrée (0 % remise). Les remises Hiver et Printemps s’appliquent
              automatiquement dessus.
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

      {/* TAB 3 : CONDITIONNEMENTS */}
      {activeTab === 'packaging' && (
        <div className="space-y-6">
          <section className="rounded-2xl border border-slate-200 bg-white p-6">
            <h2 className="text-base font-bold text-[#1E3A8A]">Ajouter un conditionnement</h2>
            <p className="mt-1 text-xs text-slate-500">
              Mettez <strong>0.00</strong> pour inclus (Pochette Éco simple), un nombre positif (ex.{' '}
              <strong>0.35</strong>) pour supplément, ou négatif (ex. <strong>-0.40</strong>) pour
              moins cher.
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

      {/* TAB 4 : FONDS PHOTO (IMPORT PC + GUIDE "JE FAIS MON FOND") */}
      {activeTab === 'backdrops' && (
        <div className="space-y-6">
          <section className="rounded-2xl border border-slate-200 bg-white p-6">
            <h2 className="text-base font-bold text-[#1E3A8A]">Ajouter un fond photo</h2>
            <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 items-center">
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
              <label className="inline-flex items-center justify-center gap-2 rounded-xl border border-[#1E3A8A] bg-blue-50/40 px-3 py-2 text-xs font-semibold text-[#1E3A8A] hover:bg-blue-50 cursor-pointer">
                <ImagePlus className="h-4 w-4" aria-hidden="true" />
                <span>{newBackdrop.imageUrl ? 'Image prête ✓' : 'Importer image du PC'}</span>
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleUploadNewBackdropImage}
                  className="hidden"
                />
              </label>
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

                  <div className="flex-1 grid grid-cols-1 sm:grid-cols-3 gap-2.5 items-center">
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
                    <label className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-[#1E3A8A] hover:bg-slate-100 cursor-pointer">
                      <ImagePlus className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Changer l’image (PC)</span>
                      <input
                        type="file"
                        accept="image/*"
                        onChange={(e) => handleUploadExistingBackdropImage(idx, e)}
                        className="hidden"
                      />
                    </label>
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

          {/* Réglages de l'option "Je fais mon fond" */}
          <section className="rounded-2xl border border-slate-200 bg-white p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="flex items-center gap-2 text-base font-bold text-[#1E3A8A]">
                  <Palette className="h-4 w-4" aria-hidden="true" />
                  Option « Je fais mon fond » (réglages pour les écoles)
                </h2>
                <p className="mt-1 text-xs text-slate-500">
                  Modifiez les tailles minimales et conseils affichés aux écoles qui fabriquent leur
                  propre décor.
                </p>
              </div>
              <button
                type="button"
                disabled={saving}
                onClick={() => persistStudio()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#1E3A8A] px-4 py-2 text-xs font-semibold text-white"
              >
                <Save className="h-3.5 w-3.5" aria-hidden="true" />
                Enregistrer ce guide
              </button>
            </div>

            <label className="flex items-center gap-2 text-sm font-semibold text-slate-800 cursor-pointer">
              <input
                type="checkbox"
                checked={draftCustomBackdrop.enabled}
                onChange={(e) =>
                  setDraftCustomBackdrop({ ...draftCustomBackdrop, enabled: e.target.checked })
                }
                className="h-4 w-4 accent-[#1E3A8A]"
              />
              Proposer « Je fais mon fond » aux écoles
            </label>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Largeur minimale (cm)
                </label>
                <input
                  type="text"
                  value={draftCustomBackdrop.minWidthCm}
                  onChange={(e) =>
                    setDraftCustomBackdrop({ ...draftCustomBackdrop, minWidthCm: e.target.value })
                  }
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Hauteur minimale (cm)
                </label>
                <input
                  type="text"
                  value={draftCustomBackdrop.minHeightCm}
                  onChange={(e) =>
                    setDraftCustomBackdrop({ ...draftCustomBackdrop, minHeightCm: e.target.value })
                  }
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Méthode recommandée
              </label>
              <textarea
                rows={2}
                value={draftCustomBackdrop.methodText}
                onChange={(e) =>
                  setDraftCustomBackdrop({ ...draftCustomBackdrop, methodText: e.target.value })
                }
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Conseils pratiques &amp; précautions
              </label>
              <textarea
                rows={2}
                value={draftCustomBackdrop.tipsText}
                onChange={(e) =>
                  setDraftCustomBackdrop({ ...draftCustomBackdrop, tipsText: e.target.value })
                }
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
          </section>
        </div>
      )}

      {/* TAB 5 : MESSAGERIE AVEC PIÈCES JOINTES */}
      {activeTab === 'messages' && (
        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
          <div className="border-b border-slate-100 px-6 py-4">
            <h2 className="text-base font-bold text-[#1E3A8A]">
              Messagerie centralisée (avec photos, captures d’écran et documents)
            </h2>
            <p className="mt-0.5 flex items-center gap-1.5 text-xs text-slate-500">
              <Lock className="h-3.5 w-3.5 text-slate-400 shrink-0" aria-hidden="true" />
              <span>Chaque réponse envoie automatiquement une notification par e-mail à l’école.</span>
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
                      const att = msg.attachment;
                      const isImage = Boolean(att?.type?.startsWith('image/'));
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
                            {msg.body && <div>{msg.body}</div>}
                            {att && (
                              <div className="mt-2.5">
                                {isImage ? (
                                  <a href={att.dataUrl} download={att.name} className="block">
                                    <img
                                      src={att.dataUrl}
                                      alt={att.name}
                                      className="max-h-56 rounded-xl object-contain"
                                    />
                                  </a>
                                ) : (
                                  <a
                                    href={att.dataUrl}
                                    download={att.name}
                                    className="flex items-center gap-2 rounded-xl border border-white/25 bg-white/10 px-3 py-2 text-xs font-semibold"
                                  >
                                    <FileText className="h-4 w-4" aria-hidden="true" />
                                    <span className="truncate">{att.name}</span>
                                    <Download className="h-3.5 w-3.5" aria-hidden="true" />
                                  </a>
                                )}
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>

                <form
                  onSubmit={handleSendPhotographerReply}
                  className="border-t border-slate-200 bg-white p-4 space-y-2"
                >
                  {chatAttachment && (
                    <div className="flex items-center justify-between gap-2 rounded-xl border border-blue-200 bg-blue-50/60 px-3 py-2 text-xs">
                      <span className="truncate font-medium">{chatAttachment.name}</span>
                      <button
                        type="button"
                        onClick={() => setChatAttachment(null)}
                        className="rounded p-1 text-slate-500 hover:bg-white"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  )}

                  <input
                    ref={chatFileInputRef}
                    type="file"
                    accept="image/*,.pdf,.doc,.docx,.xls,.xlsx,.txt"
                    onChange={handleChatFileSelect}
                    className="hidden"
                  />

                  <div className="flex items-end gap-2">
                    <button
                      type="button"
                      onClick={() => chatFileInputRef.current?.click()}
                      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100"
                      title="Joindre un fichier ou image"
                    >
                      <Paperclip className="h-4 w-4" aria-hidden="true" />
                    </button>
                    <textarea
                      rows={2}
                      maxLength={3000}
                      value={chatReply}
                      onChange={(e) => setChatReply(e.target.value)}
                      onPaste={handleChatPaste}
                      placeholder={`Répondre à ${selectedChatSchool?.schoolName ?? 'l’école'} (ou Ctrl+V capture)…`}
                      className="flex-1 resize-none rounded-xl border border-slate-200 px-3.5 py-2 text-sm text-slate-900"
                    />
                    <button
                      type="submit"
                      disabled={(!chatReply.trim() && !chatAttachment) || sendingReply || !selectedChatSchool}
                      className="flex h-10 items-center gap-1.5 rounded-xl bg-[#1E3A8A] px-4 text-sm font-semibold text-white hover:bg-blue-950 disabled:bg-slate-300 shrink-0"
                    >
                      <Send className="h-4 w-4" aria-hidden="true" />
                      Envoyer
                    </button>
                  </div>
                </form>
              </div>
            </div>
          )}
        </section>
      )}

      {/* TAB 6 : SAISONS (REMISE), TAXES/COÛTS, E-MAIL INSTANTANÉ & SAUVEGARDE PC */}
      {activeTab === 'settings' && (
        <div className="space-y-6">
          <form
            onSubmit={handleSaveAllSettings}
            className="rounded-2xl border border-slate-200 bg-white p-6 space-y-6"
          >
            {/* 3 Saisons avec remise sur le prix de base (Rentrée) */}
            <div className="space-y-4">
              <div>
                <h2 className="flex items-center gap-2 text-base font-bold text-[#1E3A8A]">
                  <CalendarRange className="h-4 w-4" aria-hidden="true" />
                  3 Périodes &amp; Remises sur le tarif de base
                </h2>
                <p className="mt-1 text-xs text-slate-500">
                  La <strong>Rentrée</strong> est au prix de base (0 % remise). Réglez la remise en
                  % pour <strong>Saison Hiver</strong> et <strong>Saison Printemps</strong>.
                </p>
              </div>

              <div className="space-y-3">
                {draftSeasons.map((season, idx) => {
                  const discount = getSeasonDiscountPercent(season);
                  return (
                    <div
                      key={season.id}
                      className="grid grid-cols-1 sm:grid-cols-12 items-center gap-3 rounded-xl border border-slate-200 bg-slate-50/50 p-3"
                    >
                      <div className="sm:col-span-4">
                        <p className="text-sm font-bold text-[#1E3A8A]">{season.label}</p>
                        <p className="text-xs text-slate-500">{season.description}</p>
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
                        <label className="block text-[10px] text-slate-500">Remise (%)</label>
                        <input
                          type="number"
                          min={0}
                          max={70}
                          step="1"
                          value={discount}
                          onChange={(e) => {
                            const nextDisc = Math.max(0, Math.min(70, Number(e.target.value) || 0));
                            const next = [...draftSeasons];
                            next[idx] = {
                              ...season,
                              discountPercent: nextDisc,
                              multiplier: Math.max(0.3, Math.round((1 - nextDisc / 100) * 100) / 100),
                              priceTierLabel:
                                nextDisc === 0 ? 'Tarif de base' : `Remise -${nextDisc} %`,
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
                    onChange={(e) =>
                      setDraftSummer({ ...draftSummer, startMonthDay: e.target.value })
                    }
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
                    onChange={(e) =>
                      setDraftSummer({ ...draftSummer, endMonthDay: e.target.value })
                    }
                    className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-mono text-xs"
                  />
                </div>
              </div>
            </div>

            {/* Marge moyenne de l'école : Taxes & Coûts de production */}
            <div className="pt-5 border-t border-slate-100 space-y-4">
              <div>
                <h2 className="flex items-center gap-2 text-base font-bold text-[#1E3A8A]">
                  <PieChart className="h-4 w-4" aria-hidden="true" />
                  Précisions sur les taxes &amp; coûts de production (affichés à l’étape 4)
                </h2>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Taxes &amp; TVA (%)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={60}
                    value={draftMarginBreakdown.taxPercent}
                    onChange={(e) =>
                      setDraftMarginBreakdown({
                        ...draftMarginBreakdown,
                        taxPercent: Number(e.target.value) || 0,
                      })
                    }
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Coût de production / labo (%)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={80}
                    value={draftMarginBreakdown.productionCostPercent}
                    onChange={(e) =>
                      setDraftMarginBreakdown({
                        ...draftMarginBreakdown,
                        productionCostPercent: Number(e.target.value) || 0,
                      })
                    }
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Explication des charges &amp; coûts incluse dans la Part Photographe
                </label>
                <textarea
                  rows={2}
                  value={draftMarginBreakdown.note}
                  onChange={(e) =>
                    setDraftMarginBreakdown({ ...draftMarginBreakdown, note: e.target.value })
                  }
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm"
                />
              </div>
            </div>

            {/* Notification par e-mail instantanée */}
            <div className="pt-5 border-t border-slate-100 space-y-4">
              <div>
                <h2 className="flex items-center gap-2 text-base font-bold text-[#1E3A8A]">
                  <Mail className="h-4 w-4" aria-hidden="true" />
                  Notification par e-mail instantanée
                </h2>
                <p className="mt-1 text-xs text-slate-500">
                  Recevez instantanément un e-mail lorsqu’une école vous écrit ou valide sa séance,
                  et prévenez l’école quand vous lui répondez.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Votre e-mail de réception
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
                    Identifiant de service d’envoi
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
                    Identifiant du modèle e-mail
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
                    Clé publique d’envoi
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

            {/* Nom du studio (appliqué partout) */}
            <div className="pt-5 border-t border-slate-100 grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Nom du studio (utilisé partout comme nom du site)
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

            {/* Dates bloquées */}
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

          {/* SAUVEGARDE & RESTAURATION COMPLÈTE SUR L'ORDINATEUR */}
          <section className="rounded-2xl border border-blue-200 bg-blue-50/30 p-6 space-y-4">
            <div>
              <h2 className="text-base font-bold text-[#1E3A8A]">
                Sauvegarde complète sur votre ordinateur
              </h2>
              <p className="mt-1 text-xs text-slate-600">
                Téléchargez un fichier unique contenant toutes vos écoles, produits, prix, fonds,
                messages et paramètres pour pouvoir réinstaller votre site à l’identique à tout
                moment.
              </p>
            </div>

            <div className="flex flex-wrap gap-3">
              <button
                type="button"
                disabled={saving}
                onClick={handleDownloadFullBackup}
                className="inline-flex items-center gap-2 rounded-xl bg-[#1E3A8A] px-4 py-2.5 text-xs font-semibold text-white hover:bg-blue-950"
              >
                <Download className="h-4 w-4" aria-hidden="true" />
                Télécharger la sauvegarde complète (.json)
              </button>

              <input
                ref={restoreInputRef}
                type="file"
                accept=".json,application/json"
                onChange={handleRestoreFromFile}
                className="hidden"
              />
              <button
                type="button"
                disabled={saving}
                onClick={() => restoreInputRef.current?.click()}
                className="inline-flex items-center gap-2 rounded-xl border border-[#1E3A8A] bg-white px-4 py-2.5 text-xs font-semibold text-[#1E3A8A] hover:bg-blue-50"
              >
                <Upload className="h-4 w-4" aria-hidden="true" />
                Restaurer depuis une sauvegarde
              </button>
            </div>
          </section>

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

          {/* Code secret photographe */}
          <form
            onSubmit={handleChangeAdminCode}
            className="rounded-2xl border border-slate-200 bg-white p-6 space-y-4"
          >
            <div>
              <h2 className="text-base font-bold text-[#1E3A8A]">
                Modifier votre code secret photographe
              </h2>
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
