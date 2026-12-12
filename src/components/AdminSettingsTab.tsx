import { useEffect, useRef, useState } from 'react';
import {
  CalendarRange,
  Download,
  FileDown,
  Mail,
  PieChart,
  Save,
  Upload,
} from 'lucide-react';
import {
  DEFAULT_MARGIN_BREAKDOWN,
  DEFAULT_SEASONS,
  DEFAULT_SUMMER_CLOSURE,
} from '../config';
import {
  exportFullBackupData,
  restoreFullBackupData,
  savePrivateSettings,
  saveStudioSettings,
  unlockPhotographerWithCode,
  type FullBackupPayload,
} from '../services/firestoreService';
import type {
  AuthorizedSchool,
  CustomBackdropGuide,
  InvisiblePdfDispatch,
  MarginBreakdownConfig,
  PackagingOption,
  PhotographerPrivateSettings,
  ProductConfigItem,
  SeasonConfig,
  StudioBackdrop,
  StudioCatalogSettings,
  SummerClosureConfig,
} from '../types';
import { downloadSummaryPdf } from '../utils/pdfGenerator';
import { getSeasonDiscountPercent } from '../utils/seasons';

interface AdminSettingsTabProps {
  studioSettings: StudioCatalogSettings;
  privateSettings: PhotographerPrivateSettings;
  schools: AuthorizedSchool[];
  adminSessionToken: string | null;
  draftProducts: ProductConfigItem[];
  draftPackaging: PackagingOption[];
  draftBackdrops: StudioBackdrop[];
  draftCustomBackdrop: CustomBackdropGuide;
  pdfDispatches: InvisiblePdfDispatch[];
  saving: boolean;
  setSaving: (v: boolean) => void;
  onSuccess: (msg: string) => void;
  onError: (msg: string) => void;
}

export default function AdminSettingsTab({
  studioSettings,
  privateSettings,
  schools,
  adminSessionToken,
  draftProducts,
  draftPackaging,
  draftBackdrops,
  draftCustomBackdrop,
  pdfDispatches,
  saving,
  setSaving,
  onSuccess,
  onError,
}: AdminSettingsTabProps) {
  const [draftBookedDates, setDraftBookedDates] = useState<string[]>(studioSettings.bookedDates);
  const [draftSeasons, setDraftSeasons] = useState<SeasonConfig[]>(
    studioSettings.seasons ?? DEFAULT_SEASONS
  );
  const [draftSummer, setDraftSummer] = useState<SummerClosureConfig>(
    studioSettings.summerClosure ?? DEFAULT_SUMMER_CLOSURE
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
  const restoreInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setDraftBookedDates(studioSettings.bookedDates);
    setDraftSeasons(studioSettings.seasons ?? DEFAULT_SEASONS);
    setDraftSummer(studioSettings.summerClosure ?? DEFAULT_SUMMER_CLOSURE);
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

  const handleSaveAllSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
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
      onSuccess('Tous vos paramètres ont été enregistrés.');
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Erreur lors de la sauvegarde.');
    } finally {
      setSaving(false);
    }
  };

  const handleChangeAdminCode = async (e: React.FormEvent) => {
    e.preventDefault();
    const expected = (privateSettings.adminCode || 'Lauser-2030').trim();
    if (currentCode.trim() !== expected) {
      onError('Le code actuel est incorrect.');
      return;
    }
    if (newAdminCode.trim().length < 4) {
      onError('Le nouveau code doit contenir au moins 4 caractères.');
      return;
    }

    setSaving(true);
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
      onSuccess('Votre nouveau code photographe est actif.');
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Impossible de modifier le code.');
    } finally {
      setSaving(false);
    }
  };

  const handleDownloadFullBackup = async () => {
    setSaving(true);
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
      onSuccess('Sauvegarde complète téléchargée sur votre ordinateur.');
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Impossible de créer la sauvegarde.');
    } finally {
      setSaving(false);
    }
  };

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
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as FullBackupPayload;
      await restoreFullBackupData(parsed);
      onSuccess('Sauvegarde restaurée avec succès !');
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Fichier de sauvegarde invalide.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <form
        onSubmit={handleSaveAllSettings}
        className="rounded-2xl border border-slate-200 bg-white p-6 space-y-6"
      >
        <div className="space-y-4">
          <div>
            <h2 className="flex items-center gap-2 text-base font-bold text-[#1E3A8A]">
              <CalendarRange className="h-4 w-4" aria-hidden="true" />
              3 Périodes &amp; Remises sur le tarif de base
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              La <strong>Rentrée</strong> est au prix de base (0 % remise). Réglez la remise en %
              pour <strong>Saison Hiver</strong> et <strong>Saison Printemps</strong>.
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
              <label className="block text-[10px] text-slate-500">Fermeture été début (MM-JJ)</label>
              <input
                type="text"
                value={draftSummer.startMonthDay}
                onChange={(e) => setDraftSummer({ ...draftSummer, startMonthDay: e.target.value })}
                className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-mono text-xs"
              />
            </div>
            <div>
              <label className="block text-[10px] text-slate-500">Fermeture été fin (MM-JJ)</label>
              <input
                type="text"
                value={draftSummer.endMonthDay}
                onChange={(e) => setDraftSummer({ ...draftSummer, endMonthDay: e.target.value })}
                className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-mono text-xs"
              />
            </div>
          </div>
        </div>

        <div className="pt-5 border-t border-slate-100 space-y-4">
          <h2 className="flex items-center gap-2 text-base font-bold text-[#1E3A8A]">
            <PieChart className="h-4 w-4" aria-hidden="true" />
            Précisions sur les taxes &amp; coûts de production (affichés à l’étape 5)
          </h2>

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

        <div className="pt-5 border-t border-slate-100 space-y-4">
          <div>
            <h2 className="flex items-center gap-2 text-base font-bold text-[#1E3A8A]">
              <Mail className="h-4 w-4" aria-hidden="true" />
              Notification par e-mail instantanée
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              Recevez instantanément un e-mail lorsqu’une école vous écrit ou valide sa séance, et
              prévenez l’école quand vous lui répondez.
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

        <div className="pt-5 border-t border-slate-100 grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Nom du studio (nom de l’application)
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
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">Sous-titre</label>
            <input
              type="text"
              value={draftSubtitle}
              onChange={(e) => setDraftSubtitle(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">Téléphone</label>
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

      <section className="rounded-2xl border border-blue-200 bg-blue-50/30 p-6 space-y-4">
        <div>
          <h2 className="text-base font-bold text-[#1E3A8A]">
            Sauvegarde complète sur votre ordinateur
          </h2>
          <p className="mt-1 text-xs text-slate-600">
            Téléchargez un fichier unique contenant toutes vos écoles, produits, visuels, prix,
            fonds, messages et paramètres pour pouvoir réinstaller votre site à l’identique à tout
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
                      Dates : {dispatch.selectedDates.join(', ') || '—'} · {dispatch.packagingName}{' '}
                      · {dispatch.catalogSummary.length} produits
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

      <form
        onSubmit={handleChangeAdminCode}
        className="rounded-2xl border border-slate-200 bg-white p-6 space-y-4"
      >
        <h2 className="text-base font-bold text-[#1E3A8A]">
          Modifier votre code secret photographe
        </h2>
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
  );
}
