import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Check,
  Eye,
  FileDown,
  Lock,
  Plus,
  Save,
  Send,
  Trash2,
} from 'lucide-react';
import { CATALOG_CATEGORIES } from '../config';
import {
  createAuthorizedSchool,
  deleteAuthorizedSchool,
  savePrivateSettings,
  saveStudioSettings,
  sendImmutableMessage,
  subscribeToPdfDispatches,
  subscribeToSchoolMessages,
  updateAuthorizedSchool,
} from '../services/firestoreService';
import type {
  AuthorizedSchool,
  CatalogCategoryId,
  InvisiblePdfDispatch,
  PackagingOption,
  PhotographerPrivateSettings,
  ProductConfigItem,
  SchoolMessage,
  StudioBackdrop,
  StudioCatalogSettings,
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
  { id: 'schools', label: 'Écoles autorisées' },
  { id: 'catalog', label: 'Catalogue & Prix' },
  { id: 'packaging', label: 'Conditionnements' },
  { id: 'backdrops', label: 'Fonds photo' },
  { id: 'messages', label: 'Messagerie' },
  { id: 'settings', label: 'Paramètres & PDF' },
];

function generateSchoolCode(name: string): string {
  const letters = name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z]/g, '')
    .toUpperCase()
    .slice(0, 4);
  const digits = Math.floor(1000 + Math.random() * 9000);
  return `${letters || 'ECOL'}-${digits}`;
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

  // Drafts locaux pour studio & paramètres privés
  const [draftProducts, setDraftProducts] = useState<ProductConfigItem[]>(studioSettings.products);
  const [draftPackaging, setDraftPackaging] = useState<PackagingOption[]>(
    studioSettings.packagingOptions
  );
  const [draftBackdrops, setDraftBackdrops] = useState<StudioBackdrop[]>(studioSettings.backdrops);
  const [draftBookedDates, setDraftBookedDates] = useState<string[]>(studioSettings.bookedDates);
  const [newBlockedDate, setNewBlockedDate] = useState('');

  const [draftBrandName, setDraftBrandName] = useState(studioSettings.brandName);
  const [draftSubtitle, setDraftSubtitle] = useState(studioSettings.studioSubtitle);
  const [draftPhone, setDraftPhone] = useState(studioSettings.contactPhone);
  const [draftNotifyEmail, setDraftNotifyEmail] = useState(privateSettings.notificationEmail);
  const [draftCalendarId, setDraftCalendarId] = useState(privateSettings.googleCalendarId);
  const [draftUseDemoCal, setDraftUseDemoCal] = useState(privateSettings.googleCalendarUseDemo);

  // Changement de code Configuration
  const [currentCode, setCurrentCode] = useState('');
  const [newAdminCode, setNewAdminCode] = useState('');

  // Formulaire nouvelle école autorisée
  const [newSchool, setNewSchool] = useState({
    schoolName: '',
    city: '',
    contactName: '',
    authorizedEmail: '',
    phone: '',
    classCount: '',
    studentCount: '',
    accessCode: '',
  });
  const [confirmDeleteSchoolId, setConfirmDeleteSchoolId] = useState<string | null>(null);

  // Formulaire nouveau produit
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

  // Formulaire nouveau conditionnement
  const [newPack, setNewPack] = useState({
    name: '',
    highlight: '',
    description: '',
    unitCost: '0.50',
  });

  // Formulaire nouveau fond
  const [newBackdrop, setNewBackdrop] = useState({
    name: '',
    subtitle: '',
    description: '',
    imageUrl: '',
  });

  // Messagerie immuable (vue photographe)
  const [selectedSchoolIdForChat, setSelectedSchoolIdForChat] = useState<string>(
    schools[0]?.id ?? ''
  );
  const [chatMessages, setChatMessages] = useState<SchoolMessage[]>([]);
  const [chatReply, setChatReply] = useState('');
  const [sendingReply, setSendingReply] = useState(false);

  // Archives invisibles PDF reçues
  const [pdfDispatches, setPdfDispatches] = useState<InvisiblePdfDispatch[]>([]);

  useEffect(() => {
    setDraftProducts(studioSettings.products);
    setDraftPackaging(studioSettings.packagingOptions);
    setDraftBackdrops(studioSettings.backdrops);
    setDraftBookedDates(studioSettings.bookedDates);
    setDraftBrandName(studioSettings.brandName);
    setDraftSubtitle(studioSettings.studioSubtitle);
    setDraftPhone(studioSettings.contactPhone);
  }, [studioSettings]);

  useEffect(() => {
    setDraftNotifyEmail(privateSettings.notificationEmail);
    setDraftCalendarId(privateSettings.googleCalendarId);
    setDraftUseDemoCal(privateSettings.googleCalendarUseDemo);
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
      });
      flashSuccess('Configuration enregistrée.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erreur lors de la sauvegarde.');
    } finally {
      setSaving(false);
    }
  };

  // --- ÉCOLES AUTORISÉES ---
  const handleAddSchool = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSchool.schoolName.trim() || !newSchool.authorizedEmail.trim()) return;
    setSaving(true);
    setErrorMsg('');
    try {
      const code = newSchool.accessCode.trim() || generateSchoolCode(newSchool.schoolName);
      await createAuthorizedSchool({
        ...newSchool,
        accessCode: code,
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
      });
      flashSuccess(`École ajoutée (code d’accès : ${code.toUpperCase()}).`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Impossible d'ajouter l'école.");
    } finally {
      setSaving(false);
    }
  };

  const handleToggleSchoolActive = async (school: AuthorizedSchool) => {
    try {
      await updateAuthorizedSchool({ ...school, active: !school.active }, school.authorizedEmail);
      flashSuccess(school.active ? 'Accès établissement suspendu.' : 'Accès établissement réactivé.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erreur de mise à jour.');
    }
  };

  const handleDeleteSchool = async (school: AuthorizedSchool) => {
    try {
      await deleteAuthorizedSchool(school);
      setConfirmDeleteSchoolId(null);
      flashSuccess('École retirée de la liste autorisée.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erreur lors de la suppression.');
    }
  };

  // --- CATALOGUE & PRIX ---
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
  const handleAddPackaging = () => {
    if (!newPack.name.trim()) return;
    const cost = Math.max(0, Number.parseFloat(newPack.unitCost.replace(',', '.')) || 0);
    const rounded = Math.round(cost * 100) / 100;
    const nextList: PackagingOption[] = [
      ...draftPackaging,
      {
        id: `pack-${Date.now().toString(36)}`,
        name: newPack.name.trim(),
        highlight: newPack.highlight.trim() || 'Option personnalisée',
        description: newPack.description.trim(),
        unitCost: rounded,
        impactLabel:
          rounded === 0
            ? 'Aucun frais de conditionnement (0,00 €)'
            : `Coût déduit de la marge école : ${formatEuro(rounded)} par commande`,
        isEco: rounded === 0,
      },
    ];
    setDraftPackaging(nextList);
    setNewPack({ name: '', highlight: '', description: '', unitCost: '0.50' });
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

  // --- MESSAGERIE IMMUABLE ---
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

  // --- PARAMÈTRES PRIVÉS & EMAIL INVISIBLE ---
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
      });

      await savePrivateSettings(
        {
          notificationEmail: draftNotifyEmail,
          googleCalendarId: draftCalendarId,
          googleCalendarUseDemo: draftUseDemoCal,
        },
        adminSessionToken
      );
      flashSuccess('Paramètres et adresse de réception PDF enregistrés.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erreur lors de la sauvegarde.');
    } finally {
      setSaving(false);
    }
  };

  const handleChangeAdminCode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentCode.trim() || !newAdminCode.trim()) return;
    setSaving(true);
    setErrorMsg('');
    try {
      const res = await fetch('/api/admin-code/change', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminSessionToken ?? ''}`,
        },
        body: JSON.stringify({
          currentCode: currentCode.trim(),
          newCode: newAdminCode.trim(),
        }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok) {
        setErrorMsg(data.error || 'Impossible de modifier le code.');
        return;
      }
      setCurrentCode('');
      setNewAdminCode('');
      flashSuccess('Code de configuration mis à jour.');
    } catch {
      setErrorMsg('Erreur réseau lors du changement de code.');
    } finally {
      setSaving(false);
    }
  };

  const selectedChatSchool = schools.find((s) => s.id === selectedSchoolIdForChat);

  return (
    <div className="mx-auto max-w-6xl px-4 sm:px-6 pt-8 pb-16 space-y-6">
      {/* En-tête Configuration */}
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

      {/* Onglets de navigation */}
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
      {/* TAB 1 : ÉCOLES AUTORISÉES                                             */}
      {/* ===================================================================== */}
      {activeTab === 'schools' && (
        <div className="space-y-6">
          <section className="rounded-2xl border border-slate-200 bg-white p-6">
            <h2 className="text-base font-bold text-[#1E3A8A]">Autoriser un nouvel établissement</h2>
            <p className="mt-1 text-xs text-slate-500">
              Seules les écoles enregistrées ci-dessous peuvent accéder au catalogue, aux tarifs et
              à la messagerie.
            </p>

            <form
              onSubmit={handleAddSchool}
              className="mt-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5"
            >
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
                placeholder="Email autorisé (Google) *"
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
                placeholder="Nom du directeur / APE"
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
                placeholder="Code d’accès (auto si vide)"
                value={newSchool.accessCode}
                onChange={(e) => setNewSchool({ ...newSchool, accessCode: e.target.value })}
                className="rounded-xl border border-slate-200 px-3 py-2 font-mono text-sm uppercase text-slate-900 placeholder:font-sans placeholder:normal-case focus:border-[#1E3A8A] focus:outline-none"
              />
              <div className="sm:col-span-2 lg:col-span-4 flex justify-end">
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
            <div className="border-b border-slate-100 px-6 py-4 flex items-baseline justify-between">
              <h2 className="text-base font-bold text-[#1E3A8A]">
                Écoles enregistrées ({schools.length})
              </h2>
            </div>

            {schools.length === 0 ? (
              <p className="p-8 text-center text-sm text-slate-500">
                Aucune école autorisée pour le moment. Ajoutez votre premier établissement ci-dessus.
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
                        {school.city && (
                          <>
                            <span aria-hidden="true" className="text-slate-300">
                              ·
                            </span>
                            <span className="text-xs text-slate-500">{school.city}</span>
                          </>
                        )}
                        <span aria-hidden="true" className="text-slate-300">
                          ·
                        </span>
                        <span
                          className={`text-xs font-semibold ${
                            school.active ? 'text-emerald-700' : 'text-red-700'
                          }`}
                        >
                          {school.active ? 'Accès actif' : 'Accès suspendu'}
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-slate-600 tabular-nums">
                        {school.authorizedEmail}
                        {school.contactName ? ` · ${school.contactName}` : ''}
                        {school.studentCount ? ` · ~${school.studentCount} élèves` : ''} · Code :{' '}
                        <strong className="font-mono text-[#1E3A8A]">{school.accessCode}</strong>
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => onPreviewSchool(school)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-[#1E3A8A] hover:bg-slate-50 whitespace-nowrap"
                      >
                        <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                        Ouvrir l’espace
                      </button>

                      <button
                        type="button"
                        onClick={() => handleToggleSchoolActive(school)}
                        className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                      >
                        {school.active ? 'Suspendre' : 'Réactiver'}
                      </button>

                      {confirmDeleteSchoolId === school.id ? (
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleDeleteSchool(school)}
                            className="rounded-lg bg-red-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-red-700"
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
                          className="rounded-lg border border-slate-200 p-1.5 text-slate-400 hover:text-red-700 hover:border-red-200"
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
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 2 : CATALOGUE & PRIX                                              */}
      {/* ===================================================================== */}
      {activeTab === 'catalog' && (
        <div className="space-y-6">
          <section className="rounded-2xl border border-slate-200 bg-white p-6">
            <h2 className="text-base font-bold text-[#1E3A8A]">Ajouter un produit au catalogue</h2>
            <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
              <select
                value={newProd.categoryId}
                onChange={(e) =>
                  setNewProd({ ...newProd, categoryId: e.target.value as CatalogCategoryId })
                }
                className="rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-900 bg-white focus:border-[#1E3A8A] focus:outline-none"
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
                className="rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-[#1E3A8A] focus:outline-none"
              />
              <input
                type="text"
                placeholder="Description"
                value={newProd.description}
                onChange={(e) => setNewProd({ ...newProd, description: e.target.value })}
                className="sm:col-span-2 rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-[#1E3A8A] focus:outline-none"
              />
              <input
                type="number"
                step="0.10"
                min={0}
                placeholder="Net photographe (€)"
                value={newProd.netPrice}
                onChange={(e) => setNewProd({ ...newProd, netPrice: e.target.value })}
                className="rounded-xl border border-slate-200 px-3 py-2 font-mono text-sm text-slate-900 focus:border-[#1E3A8A] focus:outline-none"
              />
              <input
                type="number"
                step="0.10"
                min={0}
                placeholder="Conseillé (€)"
                value={newProd.recommendedPrice}
                onChange={(e) => setNewProd({ ...newProd, recommendedPrice: e.target.value })}
                className="rounded-xl border border-slate-200 px-3 py-2 font-mono text-sm text-slate-900 focus:border-[#1E3A8A] focus:outline-none"
              />
            </div>
            <div className="mt-3 flex justify-end">
              <button
                type="button"
                onClick={handleAddProduct}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#1E3A8A] px-4 py-2 text-xs font-semibold text-white hover:bg-blue-950"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                Ajouter le produit
              </button>
            </div>
          </section>

          <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
            <div className="flex items-center justify-between gap-4 border-b border-slate-100 px-6 py-4">
              <h2 className="text-base font-bold text-[#1E3A8A]">
                Produits & tarifs ({draftProducts.length})
              </h2>
              <button
                type="button"
                disabled={saving}
                onClick={() => persistStudio()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#1E3A8A] px-4 py-2 text-xs font-semibold text-white hover:bg-blue-950 disabled:bg-slate-400"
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
                      className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-sm font-semibold text-slate-900"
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
                      className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs text-slate-700"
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
                      className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 font-mono text-sm text-slate-900 tabular-nums"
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
                      className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 font-mono text-sm text-[#1E3A8A] tabular-nums"
                    />
                  </div>
                  <div className="md:col-span-1 flex justify-end">
                    <button
                      type="button"
                      onClick={() => {
                        const next = draftProducts.filter((item) => item.id !== prod.id);
                        setDraftProducts(next);
                      }}
                      className="rounded-lg border border-slate-200 p-2 text-slate-400 hover:text-red-700 hover:border-red-200"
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
      {/* TAB 3 : CONDITIONNEMENTS                                              */}
      {/* ===================================================================== */}
      {activeTab === 'packaging' && (
        <div className="space-y-6">
          <section className="rounded-2xl border border-slate-200 bg-white p-6">
            <h2 className="text-base font-bold text-[#1E3A8A]">Ajouter un conditionnement</h2>
            <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
              <input
                type="text"
                placeholder="Nom de la pochette"
                value={newPack.name}
                onChange={(e) => setNewPack({ ...newPack, name: e.target.value })}
                className="rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-900"
              />
              <input
                type="text"
                placeholder="Mention courte (ex. Économique)"
                value={newPack.highlight}
                onChange={(e) => setNewPack({ ...newPack, highlight: e.target.value })}
                className="rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-900"
              />
              <input
                type="text"
                placeholder="Description"
                value={newPack.description}
                onChange={(e) => setNewPack({ ...newPack, description: e.target.value })}
                className="lg:col-span-2 rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-900"
              />
              <input
                type="number"
                step="0.05"
                min={0}
                placeholder="Coût / cde (€)"
                value={newPack.unitCost}
                onChange={(e) => setNewPack({ ...newPack, unitCost: e.target.value })}
                className="rounded-xl border border-slate-200 px-3 py-2 font-mono text-sm text-slate-900"
              />
            </div>
            <div className="mt-3 flex justify-end">
              <button
                type="button"
                onClick={handleAddPackaging}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#1E3A8A] px-4 py-2 text-xs font-semibold text-white hover:bg-blue-950"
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
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#1E3A8A] px-4 py-2 text-xs font-semibold text-white hover:bg-blue-950 disabled:bg-slate-400"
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
                      className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-sm font-semibold text-slate-900"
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
                      className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs text-slate-700"
                    />
                  </div>
                  <div className="md:col-span-2">
                    <label className="block text-[10px] text-slate-500">Coût / cde (€)</label>
                    <input
                      type="number"
                      step="0.05"
                      min={0}
                      value={item.unitCost}
                      onChange={(e) => {
                        const val = Math.max(0, Number.parseFloat(e.target.value) || 0);
                        const rounded = Math.round(val * 100) / 100;
                        const next = [...draftPackaging];
                        next[idx] = {
                          ...item,
                          unitCost: rounded,
                          impactLabel:
                            rounded === 0
                              ? 'Aucun frais de conditionnement (0,00 €) — marge intégralement préservée'
                              : `Coût déduit de la marge école : ${formatEuro(rounded)} par commande`,
                          isEco: rounded === 0,
                        };
                        setDraftPackaging(next);
                      }}
                      className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 font-mono text-sm text-slate-900 tabular-nums"
                    />
                  </div>
                  <div className="md:col-span-1 flex justify-end">
                    <button
                      type="button"
                      onClick={() =>
                        setDraftPackaging(draftPackaging.filter((opt) => opt.id !== item.id))
                      }
                      className="rounded-lg border border-slate-200 p-2 text-slate-400 hover:text-red-700 hover:border-red-200"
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
      {/* TAB 4 : FONDS PHOTO DISPONIBLES                                       */}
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
                className="rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-900"
              />
              <input
                type="text"
                placeholder="Ambiance courte"
                value={newBackdrop.subtitle}
                onChange={(e) => setNewBackdrop({ ...newBackdrop, subtitle: e.target.value })}
                className="rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-900"
              />
              <input
                type="text"
                placeholder="Description"
                value={newBackdrop.description}
                onChange={(e) => setNewBackdrop({ ...newBackdrop, description: e.target.value })}
                className="rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-900"
              />
              <input
                type="text"
                placeholder="URL de votre image (/images/...)"
                value={newBackdrop.imageUrl}
                onChange={(e) => setNewBackdrop({ ...newBackdrop, imageUrl: e.target.value })}
                className="rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-900"
              />
            </div>
            <div className="mt-3 flex justify-end">
              <button
                type="button"
                onClick={handleAddBackdrop}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#1E3A8A] px-4 py-2 text-xs font-semibold text-white hover:bg-blue-950"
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
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#1E3A8A] px-4 py-2 text-xs font-semibold text-white hover:bg-blue-950 disabled:bg-slate-400"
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
                      className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-sm font-semibold text-slate-900"
                    />
                    <input
                      type="text"
                      value={bg.description}
                      onChange={(e) => {
                        const next = [...draftBackdrops];
                        next[idx] = { ...bg, description: e.target.value };
                        setDraftBackdrops(next);
                      }}
                      className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs text-slate-700"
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
                      className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs text-slate-600"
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
                      className={`rounded-lg border px-3 py-1.5 text-xs font-semibold whitespace-nowrap ${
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
                      className="rounded-lg border border-slate-200 p-2 text-slate-400 hover:text-red-700 hover:border-red-200"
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
      {/* TAB 5 : MESSAGERIE IMMUABLE AVEC LES ÉCOLES                           */}
      {/* ===================================================================== */}
      {activeTab === 'messages' && (
        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
          <div className="border-b border-slate-100 px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-bold text-[#1E3A8A]">
                Messagerie centralisée avec les établissements
              </h2>
              <p className="mt-0.5 flex items-center gap-1.5 text-xs text-slate-500">
                <Lock className="h-3.5 w-3.5 text-slate-400 shrink-0" aria-hidden="true" />
                <span>
                  Stockage immuable garanti : aucun message ne peut être modifié ni supprimé.
                </span>
              </p>
            </div>
          </div>

          {schools.length === 0 ? (
            <p className="p-8 text-center text-sm text-slate-500">
              Ajoutez au moins une école autorisée pour commencer à échanger des messages.
            </p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-12 min-h-[460px]">
              {/* Liste des établissements */}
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

              {/* Fil immuable sélectionné */}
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
                    className="flex-1 resize-none rounded-xl border border-slate-200 px-3.5 py-2 text-sm text-slate-900 focus:border-[#1E3A8A] focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={!chatReply.trim() || sendingReply || !selectedChatSchool}
                    className="flex h-10 items-center gap-1.5 rounded-xl bg-[#1E3A8A] px-4 text-sm font-semibold text-white hover:bg-blue-950 disabled:bg-slate-300 whitespace-nowrap shrink-0"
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
      {/* TAB 6 : PARAMÈTRES, EMAIL INVISIBLE & RÉCAPITULATIFS PDF REÇUS        */}
      {/* ===================================================================== */}
      {activeTab === 'settings' && (
        <div className="space-y-6">
          <form
            onSubmit={handleSaveAllSettings}
            className="rounded-2xl border border-slate-200 bg-white p-6 space-y-5"
          >
            <div>
              <h2 className="text-base font-bold text-[#1E3A8A]">
                Envoi invisible des récapitulatifs PDF & identité du studio
              </h2>
              <p className="mt-1 text-xs text-slate-500">
                Lorsqu’une école valide son projet, un détail PDF est automatiquement généré et
                transmis en arrière-plan à votre adresse ci-dessous, de façon totalement invisible
                pour l’établissement.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Adresse email de réception des PDF (invisible pour les écoles)
                </label>
                <input
                  type="email"
                  required
                  value={draftNotifyEmail}
                  onChange={(e) => setDraftNotifyEmail(e.target.value)}
                  placeholder="votre-email@studio.fr"
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#1E3A8A] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Nom du studio affiché aux écoles
                </label>
                <input
                  type="text"
                  required
                  value={draftBrandName}
                  onChange={(e) => setDraftBrandName(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#1E3A8A] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Sous-titre du studio
                </label>
                <input
                  type="text"
                  value={draftSubtitle}
                  onChange={(e) => setDraftSubtitle(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#1E3A8A] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Téléphone du studio
                </label>
                <input
                  type="tel"
                  value={draftPhone}
                  onChange={(e) => setDraftPhone(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#1E3A8A] focus:outline-none"
                />
              </div>
            </div>

            {/* Dates bloquées manuellement */}
            <div className="pt-4 border-t border-slate-100">
              <p className="text-xs font-semibold text-slate-700 mb-2">
                Bloquer des dates supplémentaires sur le calendrier (affichées en rouge indisponible)
              </p>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="date"
                  value={newBlockedDate}
                  onChange={(e) => setNewBlockedDate(e.target.value)}
                  className="rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-900"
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
                      className="rounded-lg border border-red-200 bg-red-50 px-2.5 py-1 font-mono text-xs text-red-800 hover:bg-red-100"
                      title="Débloquer cette date"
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
                Enregistrer les paramètres
              </button>
            </div>
          </form>

          {/* Archives invisibles des récapitulatifs PDF reçus */}
          <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
            <div className="border-b border-slate-100 px-6 py-4">
              <h2 className="text-base font-bold text-[#1E3A8A]">
                Récapitulatifs PDF reçus ({pdfDispatches.length})
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Archive confidentielle alimentée automatiquement et silencieusement à chaque
                validation d’établissement.
              </p>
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
                          {dispatch.emailDispatched
                            ? ' · Email PDF envoyé'
                            : ' · Enregistré dans votre espace'}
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
                        className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3.5 py-2 text-xs font-semibold text-[#1E3A8A] hover:bg-slate-50 whitespace-nowrap shrink-0"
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

          {/* Modification du code de verrouillage */}
          <form
            onSubmit={handleChangeAdminCode}
            className="rounded-2xl border border-slate-200 bg-white p-6 space-y-4"
          >
            <div>
              <h2 className="text-base font-bold text-[#1E3A8A]">
                Modifier le code secret de la Configuration
              </h2>
              <p className="mt-1 text-xs text-slate-500">
                Ce code protège l’accès à la roue crantée de configuration.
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
                className="rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900"
              />
              <input
                type="password"
                required
                minLength={4}
                maxLength={32}
                placeholder="Nouveau code (4 caractères min.)"
                value={newAdminCode}
                onChange={(e) => setNewAdminCode(e.target.value)}
                className="rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900"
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
