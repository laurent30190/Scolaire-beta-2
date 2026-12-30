import { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  Clock,
  Download,
  Eye,
  FileText,
  ImagePlus,
  KeyRound,
  Lock,
  Palette,
  Paperclip,
  Pencil,
  Plus,
  Save,
  Send,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { DEFAULT_APE_PERMISSIONS, DEFAULT_CUSTOM_BACKDROP_GUIDE } from '../config';
import {
  confirmPartnerBooking,
  confirmSchoolShootBooking,
  createAuthorizedSchool,
  deleteAuthorizedSchool,
  releasePartnerBooking,
  releaseSchoolShootBooking,
  saveStudioSettings,
  sendImmutableMessage,
  subscribeToAllPartnerBookings,
  subscribeToCalendarHolds,
  subscribeToPdfDispatches,
  subscribeToSchoolMessages,
  updateAuthorizedSchool,
  updatePartnerBookingDetails,
} from '../services/firestoreService';
import type {
  AccountType,
  ApePermissions,
  AuthorizedSchool,
  CalendarHoldDoc,
  CustomBackdropGuide,
  InvisiblePdfDispatch,
  MessageAttachment,
  PackagingOption,
  PartnerBookingDoc,
  PhotographerPrivateSettings,
  ProductConfigItem,
  SchoolMessage,
  SchoolZone,
  SiblingOption,
  StudioBackdrop,
  StudioCatalogSettings,
} from '../types';
import { formatEuro } from '../utils/formatters';
import { compressImageToDataUrl, fileToMessageAttachment } from '../utils/imageHelper';
import { ZONE_METADATA } from '../utils/schoolHolidays';
import AdminCatalogTab from './AdminCatalogTab';
import AdminSettingsTab from './AdminSettingsTab';

type ConfigTab = 'schools' | 'catalog' | 'packaging' | 'backdrops' | 'messages' | 'settings';

interface ConfigurationPanelProps {
  studioSettings: StudioCatalogSettings;
  privateSettings: PhotographerPrivateSettings;
  schools: AuthorizedSchool[];
  productImages?: Record<string, string>;
  adminSessionToken: string | null;
  onClose: () => void;
  onPreviewSchool: (school: AuthorizedSchool) => void;
}

const TABS: Array<{ id: ConfigTab; label: string }> = [
  { id: 'schools', label: 'Écoles, APE & Partenaires' },
  { id: 'catalog', label: 'Catalogue & Prix' },
  { id: 'packaging', label: 'Conditionnements' },
  { id: 'backdrops', label: 'Fonds photo' },
  { id: 'messages', label: 'Messagerie' },
  { id: 'settings', label: 'Saisons, Agenda & Sauvegarde' },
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
  productImages = {},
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
  const [draftCustomBackdrop, setDraftCustomBackdrop] = useState<CustomBackdropGuide>(
    studioSettings.customBackdropGuide ?? DEFAULT_CUSTOM_BACKDROP_GUIDE
  );

  const [holdsBySchool, setHoldsBySchool] = useState<Record<string, CalendarHoldDoc>>({});
  const [allPartnerBookings, setAllPartnerBookings] = useState<PartnerBookingDoc[]>([]);
  const [editingPartnerBooking, setEditingPartnerBooking] = useState<PartnerBookingDoc | null>(null);

  const [newSchool, setNewSchool] = useState({
    accountType: 'school' as AccountType,
    schoolName: '',
    city: '',
    contactName: '',
    authorizedEmail: '',
    phone: '',
    classCount: '',
    studentCount: '',
    accessCode: '',
    schoolZone: (studioSettings.defaultSchoolZone ?? 'C') as SchoolZone,
    apeEnabled: false,
    apeCode: '',
    apeEmail: '',
    apePermissions: { ...DEFAULT_APE_PERMISSIONS },
  });
  const [editingAccount, setEditingAccount] = useState<AuthorizedSchool | null>(null);
  const [replacementCodeInput, setReplacementCodeInput] = useState('');
  const [confirmDeleteSchoolId, setConfirmDeleteSchoolId] = useState<string | null>(null);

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

  useEffect(() => {
    setDraftProducts(studioSettings.products);
    setDraftPackaging(studioSettings.packagingOptions);
    setDraftBackdrops(studioSettings.backdrops);
    setDraftCustomBackdrop(studioSettings.customBackdropGuide ?? DEFAULT_CUSTOM_BACKDROP_GUIDE);
  }, [studioSettings]);

  useEffect(() => {
    const unsubHolds = subscribeToCalendarHolds((data) => {
      setHoldsBySchool(data.holdsBySchool);
    });
    const unsubBookings = subscribeToAllPartnerBookings(setAllPartnerBookings);
    return () => {
      unsubHolds();
      unsubBookings();
    };
  }, []);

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
    window.setTimeout(() => setFeedback(''), 5000);
  };

  const persistStudio = async (overrides?: Partial<Omit<StudioCatalogSettings, 'updatedAt'>>) => {
    setSaving(true);
    setErrorMsg('');
    try {
      await saveStudioSettings({
        brandName: studioSettings.brandName,
        studioSubtitle: studioSettings.studioSubtitle,
        contactPhone: studioSettings.contactPhone,
        defaultNetRatio: studioSettings.defaultNetRatio,
        defaultSchoolZone: studioSettings.defaultSchoolZone ?? 'C',
        products: overrides?.products ?? draftProducts,
        packagingOptions: overrides?.packagingOptions ?? draftPackaging,
        backdrops: overrides?.backdrops ?? draftBackdrops,
        bookedDates: studioSettings.bookedDates,
        seasons: studioSettings.seasons,
        summerClosure: studioSettings.summerClosure,
        customBackdropGuide: overrides?.customBackdropGuide ?? draftCustomBackdrop,
        marginBreakdown: studioSettings.marginBreakdown,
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
      const isPartner = newSchool.accountType === 'partner';
      const code =
        newSchool.accessCode.trim() ||
        generateSchoolCode(newSchool.schoolName, isPartner ? 'PRO' : '');
      const apeCode =
        !isPartner && newSchool.apeEnabled
          ? newSchool.apeCode.trim() || generateSchoolCode(newSchool.schoolName, 'APE')
          : '';

      await createAuthorizedSchool({
        ...newSchool,
        accessCode: code,
        apeCode,
        active: true,
      });

      setNewSchool({
        accountType: 'school',
        schoolName: '',
        city: '',
        contactName: '',
        authorizedEmail: '',
        phone: '',
        classCount: '',
        studentCount: '',
        accessCode: '',
        schoolZone: studioSettings.defaultSchoolZone ?? 'C',
        apeEnabled: false,
        apeCode: '',
        apeEmail: '',
        apePermissions: { ...DEFAULT_APE_PERMISSIONS },
      });
      flashSuccess(
        `${isPartner ? 'Partenaire Pro' : 'École'} ajouté(e) (code : ${code.toUpperCase()}${
          apeCode ? ` · code APE : ${apeCode.toUpperCase()}` : ''
        }).`
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Impossible d'ajouter ce compte.");
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmBooking = async (school: AuthorizedSchool, dates: string[]) => {
    setSaving(true);
    setErrorMsg('');
    try {
      const res = await confirmSchoolShootBooking({
        school,
        dates,
        brandName: studioSettings.brandName,
      });
      flashSuccess(
        res.calendarCreated
          ? `Prise de vue confirmée pour ${school.schoolName}, ajoutée à Google Calendar et mail envoyé !`
          : `Prise de vue confirmée pour ${school.schoolName} !`
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erreur lors de la confirmation.');
    } finally {
      setSaving(false);
    }
  };

  const handleReleaseBooking = async (school: AuthorizedSchool, dates: string[]) => {
    if (!window.confirm(`Libérer les dates (${dates.join(', ')}) pour ${school.schoolName} ?`)) {
      return;
    }
    setSaving(true);
    setErrorMsg('');
    try {
      const res = await releaseSchoolShootBooking({
        school,
        dates,
        brandName: studioSettings.brandName,
      });
      flashSuccess(
        res.calendarDeleted
          ? `Dates libérées pour ${school.schoolName} et supprimées de Google Calendar !`
          : `Dates libérées dans l’application pour ${school.schoolName}.`
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erreur lors de la libération.');
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmPartnerItem = async (partner: AuthorizedSchool, booking: PartnerBookingDoc) => {
    setSaving(true);
    setErrorMsg('');
    try {
      const res = await confirmPartnerBooking({
        booking,
        partner,
        brandName: studioSettings.brandName,
      });
      flashSuccess(
        res.calendarCreated
          ? `Séance « ${booking.schoolName} » confirmée, ajoutée à Google Calendar et mail envoyé !`
          : `Séance « ${booking.schoolName} » confirmée !`
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erreur lors de la confirmation.');
    } finally {
      setSaving(false);
    }
  };

  const handleReleasePartnerItem = async (partner: AuthorizedSchool, booking: PartnerBookingDoc) => {
    if (!window.confirm(`Libérer la date de « ${booking.schoolName} » (${booking.dates.join(', ')}) ?`)) {
      return;
    }
    setSaving(true);
    setErrorMsg('');
    try {
      const res = await releasePartnerBooking({
        booking,
        partner,
        brandName: studioSettings.brandName,
      });
      flashSuccess(
        res.calendarDeleted
          ? `Date libérée pour « ${booking.schoolName} » et supprimée de Google Calendar !`
          : `Date libérée dans l’application pour « ${booking.schoolName} ».`
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erreur lors de la libération.');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveEditedPartnerBooking = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingPartnerBooking) return;
    setSaving(true);
    setErrorMsg('');
    try {
      await updatePartnerBookingDetails(editingPartnerBooking.id, {
        schoolName: editingPartnerBooking.schoolName,
        city: editingPartnerBooking.city,
        classCount: editingPartnerBooking.classCount,
        studentCount: editingPartnerBooking.studentCount,
        groupPhotoSize: editingPartnerBooking.groupPhotoSize,
        minPhotosPerStudent: editingPartnerBooking.minPhotosPerStudent,
        siblings: editingPartnerBooking.siblings,
        notes: editingPartnerBooking.notes,
      });
      setEditingPartnerBooking(null);
      flashSuccess('Infos de l’école partenaire mises à jour !');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erreur lors de la mise à jour.');
    } finally {
      setSaving(false);
    }
  };

  const openEditAccountModal = (school: AuthorizedSchool) => {
    setEditingAccount({
      ...school,
      schoolZone: school.schoolZone ?? studioSettings.defaultSchoolZone ?? 'C',
      apeEnabled: Boolean(school.apeEnabled),
      apeCode: school.apeCode || '',
      apeEmail: school.apeEmail || '',
      apePermissions: {
        ...DEFAULT_APE_PERMISSIONS,
        ...(school.apePermissions || {}),
      },
    });
    setReplacementCodeInput('');
  };

  const handleSaveEditedAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingAccount) return;
    setSaving(true);
    setErrorMsg('');
    try {
      const prevSchool = schools.find((s) => s.id === editingAccount.id) ?? editingAccount;
      const isPartner = editingAccount.accountType === 'partner';
      const cleanApeCode =
        !isPartner && editingAccount.apeEnabled
          ? (editingAccount.apeCode || '').trim() ||
            generateSchoolCode(editingAccount.schoolName, 'APE')
          : '';

      const nextAccessCode = replacementCodeInput.trim()
        ? replacementCodeInput.trim().toUpperCase()
        : editingAccount.accessCode;

      await updateAuthorizedSchool(
        {
          ...editingAccount,
          accessCode: nextAccessCode,
          apeCode: cleanApeCode,
        },
        prevSchool
      );
      setEditingAccount(null);
      setReplacementCodeInput('');
      flashSuccess('Codes et réglages enregistrés.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erreur lors de la mise à jour.');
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
      flashSuccess('Compte supprimé.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erreur lors de la suppression.');
    }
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
      flashSuccess('Image chargée ! Cliquez sur « Enregistrer ».');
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
        senderName: studioSettings.brandName || 'Photographe',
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

  const selectedChatSchool = schools.find((s) => s.id === selectedSchoolIdForChat);
  const pendingSchoolsCount = Object.values(holdsBySchool).filter(
    (h) => h.status === 'pending' && h.dates.length > 0
  ).length;
  const pendingPartnersCount = allPartnerBookings.filter(
    (b) => b.confirmationStatus === 'pending'
  ).length;
  const totalPendingCount = pendingSchoolsCount + pendingPartnersCount;
  const isNewPartner = newSchool.accountType === 'partner';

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
            {tab.id === 'schools' && totalPendingCount > 0 ? ` (${totalPendingCount})` : ''}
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

      {activeTab === 'schools' && (
        <div className="space-y-6">
          <section className="rounded-2xl border border-slate-200 bg-white p-6">
            <h2 className="text-base font-bold text-[#1E3A8A]">
              Autoriser une école ou un Partenaire Pro
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              Un <strong>Partenaire Pro</strong> voit uniquement le calendrier (toutes zones
              visibles, multi-écoles) et la messagerie.
            </p>

            <form onSubmit={handleAddSchool} className="mt-4 space-y-4">
              <div className="inline-flex rounded-xl bg-slate-100 p-1">
                <button
                  type="button"
                  onClick={() => setNewSchool({ ...newSchool, accountType: 'school' })}
                  className={`rounded-lg px-4 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                    !isNewPartner
                      ? 'bg-white text-[#1E3A8A] shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Établissement scolaire (École / APE)
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setNewSchool({ ...newSchool, accountType: 'partner', apeEnabled: false })
                  }
                  className={`rounded-lg px-4 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                    isNewPartner
                      ? 'bg-white text-[#1E3A8A] shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Partenaire Pro (sous-traitance)
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
                <input
                  type="text"
                  required
                  placeholder={isNewPartner ? 'Nom du partenaire / société *' : 'Nom de l’école *'}
                  value={newSchool.schoolName}
                  onChange={(e) => setNewSchool({ ...newSchool, schoolName: e.target.value })}
                  className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
                />
                <input
                  type="email"
                  required
                  placeholder={isNewPartner ? 'Email du partenaire *' : 'Email de l’école *'}
                  value={newSchool.authorizedEmail}
                  onChange={(e) => setNewSchool({ ...newSchool, authorizedEmail: e.target.value })}
                  className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
                />
                <input
                  type="text"
                  placeholder={isNewPartner ? 'Ville / Secteur' : 'Ville'}
                  value={newSchool.city}
                  onChange={(e) => setNewSchool({ ...newSchool, city: e.target.value })}
                  className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
                />
                <input
                  type="text"
                  placeholder={
                    isNewPartner ? 'Nom du contact' : 'Directeur / Directrice (ou APE)'
                  }
                  value={newSchool.contactName}
                  onChange={(e) => setNewSchool({ ...newSchool, contactName: e.target.value })}
                  className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
                />
                <input
                  type="tel"
                  placeholder="Téléphone"
                  value={newSchool.phone}
                  onChange={(e) => setNewSchool({ ...newSchool, phone: e.target.value })}
                  className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
                />

                {!isNewPartner && (
                  <>
                    <input
                      type="number"
                      min={1}
                      placeholder="Nb. classes"
                      value={newSchool.classCount}
                      onChange={(e) => setNewSchool({ ...newSchool, classCount: e.target.value })}
                      className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
                    />
                    <input
                      type="number"
                      min={1}
                      placeholder="Nb. élèves estimé"
                      value={newSchool.studentCount}
                      onChange={(e) => setNewSchool({ ...newSchool, studentCount: e.target.value })}
                      className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
                    />
                  </>
                )}

                <div className="flex gap-2">
                  <input
                    type="text"
                    placeholder="Code (auto si vide)"
                    value={newSchool.accessCode}
                    onChange={(e) => setNewSchool({ ...newSchool, accessCode: e.target.value })}
                    className="flex-1 min-w-0 rounded-xl border border-slate-200 px-3 py-2 font-mono text-sm uppercase placeholder:font-sans placeholder:normal-case"
                  />
                  {!isNewPartner && (
                    <select
                      value={newSchool.schoolZone}
                      onChange={(e) =>
                        setNewSchool({ ...newSchool, schoolZone: e.target.value as SchoolZone })
                      }
                      className="rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs font-semibold text-[#1E3A8A]"
                      title="Zone de vacances scolaires"
                    >
                      <option value="A">Zone A</option>
                      <option value="B">Zone B</option>
                      <option value="C">Zone C</option>
                    </select>
                  )}
                </div>
              </div>

              {!isNewPartner && (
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
                          className="rounded-xl border border-slate-200 bg-white px-3 py-2 font-mono text-sm uppercase placeholder:font-sans placeholder:normal-case"
                        />
                        <input
                          type="email"
                          placeholder="Email APE (optionnel)"
                          value={newSchool.apeEmail}
                          onChange={(e) => setNewSchool({ ...newSchool, apeEmail: e.target.value })}
                          className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"
                        />
                      </div>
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
                  )}
                </div>
              )}

              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#1E3A8A] px-4 py-2 text-sm font-semibold text-white hover:bg-blue-950 disabled:bg-slate-400"
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  {isNewPartner ? 'Ajouter le Partenaire Pro' : 'Ajouter l’école autorisée'}
                </button>
              </div>
            </form>
          </section>

          <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
            <div className="border-b border-slate-100 px-6 py-4">
              <h2 className="text-base font-bold text-[#1E3A8A]">
                Comptes enregistrés ({schools.length})
              </h2>
            </div>

            {schools.length === 0 ? (
              <p className="p-8 text-center text-sm text-slate-500">
                Aucun compte enregistré pour le moment.
              </p>
            ) : (
              <div className="divide-y divide-slate-100">
                {schools.map((school) => {
                  const hold = holdsBySchool[school.id];
                  const z = school.schoolZone ?? studioSettings.defaultSchoolZone ?? 'C';
                  const isPartner = school.accountType === 'partner';
                  const partnerItems = isPartner
                    ? allPartnerBookings.filter((b) => b.partnerId === school.id)
                    : [];
                  const isConfidentialCode =
                    school.accessCode === 'CONFIDENTIEL' || Boolean(school.customCodeHashKey);

                  return (
                    <div key={school.id} className="px-6 py-4 space-y-3">
                      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-sm font-bold text-slate-900">
                              {school.schoolName}
                            </span>
                            {isPartner ? (
                              <span className="inline-flex items-center rounded border border-indigo-200 bg-indigo-50 px-2 py-0.5 text-[10px] font-bold text-indigo-800">
                                Partenaire Pro (Toutes zones)
                              </span>
                            ) : (
                              <span
                                className={`inline-flex items-center rounded border px-1.5 py-0.5 text-[10px] font-semibold ${ZONE_METADATA[z].badgeClass}`}
                              >
                                {ZONE_METADATA[z].label}
                              </span>
                            )}
                            {school.city && (
                              <span className="text-xs text-slate-500">· {school.city}</span>
                            )}
                            <span
                              className={`text-xs font-semibold ${
                                school.active ? 'text-emerald-700' : 'text-red-700'
                              }`}
                            >
                              · {school.active ? 'Actif' : 'Suspendu'}
                            </span>
                          </div>
                          <p className="mt-1 text-xs text-slate-600 tabular-nums">
                            {school.authorizedEmail} · Code :{' '}
                            {isConfidentialCode ? (
                              <strong className="text-amber-700">
                                Confidentiel (défini par l’école)
                              </strong>
                            ) : (
                              <strong className="font-mono text-[#1E3A8A]">
                                {school.accessCode}
                              </strong>
                            )}
                            {!isPartner && school.apeEnabled && school.apeCode && (
                              <>
                                {' '}
                                · Code APE :{' '}
                                <strong className="font-mono text-emerald-700">
                                  {school.apeCode}
                                </strong>
                              </>
                            )}
                          </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => openEditAccountModal(school)}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                          >
                            <KeyRound className="h-3.5 w-3.5 text-[#1E3A8A]" aria-hidden="true" />
                            {isPartner ? 'Gérer code' : 'Codes, APE & Zone'}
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

                      {!isPartner && hold && hold.dates.length > 0 && (
                        <div
                          className={`flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border px-4 py-2.5 text-xs ${
                            hold.status === 'pending'
                              ? 'border-sky-300 bg-sky-50 text-sky-900'
                              : 'border-emerald-200 bg-emerald-50 text-emerald-900'
                          }`}
                        >
                          <div className="flex items-center gap-2">
                            {hold.status === 'pending' ? (
                              <Clock className="h-4 w-4 text-sky-700 shrink-0" aria-hidden="true" />
                            ) : (
                              <CheckCircle2
                                className="h-4 w-4 text-emerald-700 shrink-0"
                                aria-hidden="true"
                              />
                            )}
                            <span>
                              {hold.status === 'pending'
                                ? 'En attente de votre confirmation : '
                                : 'Séance confirmée : '}
                              <strong className="font-mono">{hold.dates.join(', ')}</strong>
                            </span>
                          </div>

                          <div className="flex flex-wrap items-center gap-2">
                            {hold.status === 'pending' && (
                              <button
                                type="button"
                                disabled={saving}
                                onClick={() => handleConfirmBooking(school, hold.dates)}
                                className="rounded-lg bg-[#1E3A8A] px-3 py-1.5 font-semibold text-white hover:bg-blue-950 cursor-pointer"
                              >
                                Confirmer la prise de vue
                              </button>
                            )}
                            <button
                              type="button"
                              disabled={saving}
                              onClick={() => handleReleaseBooking(school, hold.dates)}
                              className="rounded-lg border border-red-200 bg-white px-3 py-1.5 font-semibold text-red-700 hover:bg-red-50 cursor-pointer"
                            >
                              Libérer la date
                            </button>
                          </div>
                        </div>
                      )}

                      {isPartner && partnerItems.length > 0 && (
                        <div className="space-y-2 pt-1">
                          {partnerItems.map((b) => (
                            <div
                              key={b.id}
                              className={`flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border px-4 py-3 text-xs ${
                                b.confirmationStatus === 'pending'
                                  ? 'border-sky-300 bg-sky-50 text-sky-900'
                                  : 'border-emerald-200 bg-emerald-50 text-emerald-900'
                              }`}
                            >
                              <div className="space-y-1 min-w-0">
                                <div className="flex flex-wrap items-center gap-2">
                                  {b.confirmationStatus === 'pending' ? (
                                    <Clock className="h-3.5 w-3.5 text-sky-700 shrink-0" />
                                  ) : (
                                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-700 shrink-0" />
                                  )}
                                  <strong>{b.schoolName}</strong>
                                  {b.city && <span>({b.city})</span>}
                                  <span className="font-mono font-semibold">
                                    · {b.dates.join(', ')}
                                  </span>
                                </div>
                                <p className="opacity-90">
                                  {b.classCount ? `${b.classCount} cl. · ` : ''}
                                  {b.studentCount ? `${b.studentCount} él. · ` : ''}
                                  Groupe {b.groupPhotoSize} · Min. {b.minPhotosPerStudent}{' '}
                                  photo(s)/élève · Fratries : {b.siblings}
                                  {b.notes ? ` · Infos : ${b.notes}` : ''}
                                </p>
                              </div>

                              <div className="flex flex-wrap items-center gap-2 shrink-0">
                                <button
                                  type="button"
                                  disabled={saving}
                                  onClick={() =>
                                    setEditingPartnerBooking({
                                      ...b,
                                      groupPhotoSize:
                                        b.groupPhotoSize === '20x30 cm' ? '20x30 cm' : '18x24 cm',
                                    })
                                  }
                                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 font-semibold text-[#1E3A8A] hover:bg-slate-50 cursor-pointer"
                                >
                                  <Pencil className="h-3 w-3" aria-hidden="true" />
                                  Compléter / Modifier
                                </button>
                                {b.confirmationStatus === 'pending' && (
                                  <button
                                    type="button"
                                    disabled={saving}
                                    onClick={() => handleConfirmPartnerItem(school, b)}
                                    className="rounded-lg bg-[#1E3A8A] px-3 py-1.5 font-semibold text-white hover:bg-blue-950 cursor-pointer"
                                  >
                                    Confirmer cette école
                                  </button>
                                )}
                                <button
                                  type="button"
                                  disabled={saving}
                                  onClick={() => handleReleasePartnerItem(school, b)}
                                  className="rounded-lg border border-red-200 bg-white px-3 py-1.5 font-semibold text-red-700 hover:bg-red-50 cursor-pointer"
                                >
                                  Libérer la date
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {editingPartnerBooking && (
            <div
              className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
              onClick={() => setEditingPartnerBooking(null)}
            >
              <form
                onSubmit={handleSaveEditedPartnerBooking}
                onClick={(e) => e.stopPropagation()}
                className="w-full max-w-lg max-h-[85vh] overflow-y-auto rounded-2xl border border-slate-200 bg-white p-6 shadow-xl space-y-4"
              >
                <h3 className="text-base font-bold text-[#1E3A8A]">
                  Compléter / Modifier la demande ({editingPartnerBooking.dates.join(', ')})
                </h3>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Nom de l’école
                    </label>
                    <input
                      type="text"
                      value={editingPartnerBooking.schoolName}
                      onChange={(e) =>
                        setEditingPartnerBooking({
                          ...editingPartnerBooking,
                          schoolName: e.target.value,
                        })
                      }
                      className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Ville
                    </label>
                    <input
                      type="text"
                      value={editingPartnerBooking.city}
                      onChange={(e) =>
                        setEditingPartnerBooking({
                          ...editingPartnerBooking,
                          city: e.target.value,
                        })
                      }
                      className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Nb. classes
                    </label>
                    <input
                      type="number"
                      min={1}
                      value={editingPartnerBooking.classCount}
                      onChange={(e) =>
                        setEditingPartnerBooking({
                          ...editingPartnerBooking,
                          classCount: e.target.value,
                        })
                      }
                      className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Nb. élèves
                    </label>
                    <input
                      type="number"
                      min={1}
                      value={editingPartnerBooking.studentCount}
                      onChange={(e) =>
                        setEditingPartnerBooking({
                          ...editingPartnerBooking,
                          studentCount: e.target.value,
                        })
                      }
                      className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Taille photo groupe
                    </label>
                    <select
                      value={editingPartnerBooking.groupPhotoSize}
                      onChange={(e) =>
                        setEditingPartnerBooking({
                          ...editingPartnerBooking,
                          groupPhotoSize: e.target.value,
                        })
                      }
                      className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"
                    >
                      <option value="18x24 cm">18x24 cm</option>
                      <option value="20x30 cm">20x30 cm</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Min. photos / élève
                    </label>
                    <select
                      value={editingPartnerBooking.minPhotosPerStudent}
                      onChange={(e) =>
                        setEditingPartnerBooking({
                          ...editingPartnerBooking,
                          minPhotosPerStudent: e.target.value,
                        })
                      }
                      className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"
                    >
                      <option value="1">1</option>
                      <option value="2">2</option>
                      <option value="3">3</option>
                      <option value="4">4</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Fratries</label>
                  <select
                    value={editingPartnerBooking.siblings}
                    onChange={(e) =>
                      setEditingPartnerBooking({
                        ...editingPartnerBooking,
                        siblings: e.target.value as SiblingOption,
                      })
                    }
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"
                  >
                    <option value="oui">Oui</option>
                    <option value="non">Non</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Informations &amp; particularités
                  </label>
                  <textarea
                    rows={3}
                    value={editingPartnerBooking.notes}
                    onChange={(e) =>
                      setEditingPartnerBooking({
                        ...editingPartnerBooking,
                        notes: e.target.value,
                      })
                    }
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>

                <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => setEditingPartnerBooking(null)}
                    className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600"
                  >
                    Annuler
                  </button>
                  <button
                    type="submit"
                    disabled={saving}
                    className="rounded-xl bg-[#1E3A8A] px-4 py-2 text-xs font-semibold text-white"
                  >
                    Enregistrer
                  </button>
                </div>
              </form>
            </div>
          )}

          {editingAccount && (
            <div
              className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
              onClick={() => setEditingAccount(null)}
            >
              <form
                onSubmit={handleSaveEditedAccount}
                onClick={(e) => e.stopPropagation()}
                className="w-full max-w-lg max-h-[85vh] overflow-y-auto rounded-2xl border border-slate-200 bg-white p-6 shadow-xl space-y-4"
              >
                <h3 className="text-base font-bold text-[#1E3A8A]">
                  Codes &amp; réglages — {editingAccount.schoolName}
                </h3>

                <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-2.5">
                  <label className="block text-xs font-semibold text-slate-700">
                    Code d’accès principal
                  </label>
                  {editingAccount.accessCode === 'CONFIDENTIEL' ||
                  editingAccount.customCodeHashKey ? (
                    <div className="space-y-2">
                      <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
                        L’école a défini son propre code confidentiel (caché). Si elle l’a perdu,
                        saisissez un nouveau code ci-dessous pour effacer l’ancien et le remplacer :
                      </p>
                      <div className="flex gap-2">
                        <input
                          type="text"
                          placeholder="Nouveau code de remplacement (optionnel)"
                          value={replacementCodeInput}
                          onChange={(e) => setReplacementCodeInput(e.target.value)}
                          className="flex-1 rounded-xl border border-slate-200 bg-white px-3 py-2 font-mono text-sm uppercase placeholder:font-sans placeholder:normal-case"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setReplacementCodeInput(
                              generateSchoolCode(
                                editingAccount.schoolName,
                                editingAccount.accountType === 'partner' ? 'PRO' : ''
                              )
                            )
                          }
                          className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-[#1E3A8A] hover:bg-slate-50"
                        >
                          Générer
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex gap-2">
                      <input
                        type="text"
                        required
                        value={editingAccount.accessCode}
                        onChange={(e) =>
                          setEditingAccount({ ...editingAccount, accessCode: e.target.value })
                        }
                        className="flex-1 rounded-xl border border-slate-200 bg-white px-3 py-2 font-mono text-sm uppercase"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setEditingAccount({
                            ...editingAccount,
                            accessCode: generateSchoolCode(
                              editingAccount.schoolName,
                              editingAccount.accountType === 'partner' ? 'PRO' : ''
                            ),
                          })
                        }
                        className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-[#1E3A8A] hover:bg-slate-50"
                      >
                        Générer
                      </button>
                    </div>
                  )}
                </div>

                {editingAccount.accountType !== 'partner' && (
                  <>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Zone de vacances scolaires
                      </label>
                      <select
                        value={editingAccount.schoolZone ?? 'C'}
                        onChange={(e) =>
                          setEditingAccount({
                            ...editingAccount,
                            schoolZone: e.target.value as SchoolZone,
                          })
                        }
                        className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"
                      >
                        <option value="A">Zone A (Orange)</option>
                        <option value="B">Zone B (Bleu)</option>
                        <option value="C">Zone C (Vert)</option>
                      </select>
                    </div>

                    <label className="flex items-center gap-2 text-sm font-semibold text-slate-800 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={Boolean(editingAccount.apeEnabled)}
                        onChange={(e) =>
                          setEditingAccount({ ...editingAccount, apeEnabled: e.target.checked })
                        }
                        className="h-4 w-4 accent-[#1E3A8A]"
                      />
                      Activer l’accès APE
                    </label>

                    {editingAccount.apeEnabled && (
                      <>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <input
                            type="text"
                            placeholder="Code APE (auto si vide)"
                            value={editingAccount.apeCode || ''}
                            onChange={(e) =>
                              setEditingAccount({ ...editingAccount, apeCode: e.target.value })
                            }
                            className="rounded-xl border border-slate-200 px-3 py-2 font-mono text-sm uppercase"
                          />
                          <input
                            type="email"
                            placeholder="Email APE (optionnel)"
                            value={editingAccount.apeEmail || ''}
                            onChange={(e) =>
                              setEditingAccount({ ...editingAccount, apeEmail: e.target.value })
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
                                checked={Boolean(editingAccount.apePermissions?.[perm.key])}
                                onChange={(e) =>
                                  setEditingAccount({
                                    ...editingAccount,
                                    apePermissions: {
                                      ...(editingAccount.apePermissions ?? DEFAULT_APE_PERMISSIONS),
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
                  </>
                )}

                <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => setEditingAccount(null)}
                    className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600"
                  >
                    Annuler
                  </button>
                  <button
                    type="submit"
                    disabled={saving}
                    className="rounded-xl bg-[#1E3A8A] px-4 py-2 text-xs font-semibold text-white"
                  >
                    Enregistrer
                  </button>
                </div>
              </form>
            </div>
          )}
        </div>
      )}

      {activeTab === 'catalog' && (
        <AdminCatalogTab
          draftProducts={draftProducts}
          setDraftProducts={setDraftProducts}
          productImages={productImages}
          saving={saving}
          onPersistProducts={async (next) => {
            await persistStudio({ products: next });
          }}
          onSuccess={flashSuccess}
          onError={setErrorMsg}
        />
      )}

      {activeTab === 'packaging' && (
        <div className="space-y-6">
          <section className="rounded-2xl border border-slate-200 bg-white p-6">
            <h2 className="text-base font-bold text-[#1E3A8A]">Ajouter un conditionnement</h2>
            <p className="mt-1 text-xs text-slate-500">
              Mettez <strong>0.00</strong> pour inclus (Pochette Éco simple), positif pour
              supplément, ou négatif (ex. <strong>-0.40</strong>) pour moins cher.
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

      {activeTab === 'messages' && (
        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
          <div className="border-b border-slate-100 px-6 py-4">
            <h2 className="text-base font-bold text-[#1E3A8A]">
              Messagerie centralisée (avec photos, captures d’écran et documents)
            </h2>
            <p className="mt-0.5 flex items-center gap-1.5 text-xs text-slate-500">
              <Lock className="h-3.5 w-3.5 text-slate-400 shrink-0" aria-hidden="true" />
              <span>Chaque réponse envoie automatiquement une notification par e-mail.</span>
            </p>
          </div>

          {schools.length === 0 ? (
            <p className="p-8 text-center text-sm text-slate-500">
              Ajoutez au moins un compte autorisé pour échanger des messages.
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
                        {school.accountType === 'partner' ? ' (Pro)' : ''}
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
                      placeholder={`Répondre à ${selectedChatSchool?.schoolName ?? 'ce compte'} (ou Ctrl+V capture)…`}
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

      {activeTab === 'settings' && (
        <AdminSettingsTab
          studioSettings={studioSettings}
          privateSettings={privateSettings}
          schools={schools}
          adminSessionToken={adminSessionToken}
          draftProducts={draftProducts}
          draftPackaging={draftPackaging}
          draftBackdrops={draftBackdrops}
          draftCustomBackdrop={draftCustomBackdrop}
          pdfDispatches={pdfDispatches}
          saving={saving}
          setSaving={setSaving}
          onSuccess={flashSuccess}
          onError={setErrorMsg}
        />
      )}
    </div>
  );
}
