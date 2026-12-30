import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Calendar,
  CheckCircle2,
  Clock,
  Loader2,
  MessageSquare,
  Pencil,
  Plus,
  Send,
  Trash2,
} from 'lucide-react';
import {
  deletePartnerBooking,
  savePartnerBooking,
  subscribeToPartnerBookings,
} from '../services/firestoreService';
import type {
  AuthorizedSchool,
  PartnerBookingDoc,
  SeasonConfig,
  SiblingOption,
  SummerClosureConfig,
} from '../types';
import { formatFrenchDateShort } from '../utils/formatters';
import Step4DateSelection, { type PartnerCalendarEntry } from './Step4DateSelection';

interface PartnerWorkspaceProps {
  partner: AuthorizedSchool;
  manualBookedDates: string[];
  pendingDates: string[];
  confirmedDates: string[];
  seasons: SeasonConfig[];
  summerClosure: SummerClosureConfig;
  messageCount: number;
  onOpenMessaging: () => void;
}

const GROUP_SIZE_OPTIONS = ['15x23 cm', '18x24 cm', '20x30 cm'];
const MIN_PHOTOS_OPTIONS = ['1', '2', '3', '4'];

export default function PartnerWorkspace({
  partner,
  manualBookedDates,
  pendingDates,
  confirmedDates,
  seasons,
  summerClosure,
  messageCount,
  onOpenMessaging,
}: PartnerWorkspaceProps) {
  const [bookings, setBookings] = useState<PartnerBookingDoc[]>([]);
  const [editingBookingId, setEditingBookingId] = useState<string | null>(null);
  const [editingReference, setEditingReference] = useState<string | undefined>(undefined);
  const [highlightedBookingId, setHighlightedBookingId] = useState<string | null>(null);

  const [selectedDates, setSelectedDates] = useState<string[]>([]);
  const [schoolName, setSchoolName] = useState('');
  const [city, setCity] = useState('');
  const [classCount, setClassCount] = useState('');
  const [studentCount, setStudentCount] = useState('');
  const [groupPhotoSize, setGroupPhotoSize] = useState('18x24 cm');
  const [minPhotosPerStudent, setMinPhotosPerStudent] = useState('2');
  const [siblings, setSiblings] = useState<SiblingOption>('oui');
  const [notes, setNotes] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  useEffect(() => {
    const unsub = subscribeToPartnerBookings(partner.id, setBookings);
    return () => unsub();
  }, [partner.id]);

  // Carte des dates réservées par ce partenaire (avec le nom de ses écoles)
  const partnerOwnDateLabels = useMemo(() => {
    const map: Record<string, PartnerCalendarEntry> = {};
    for (const b of bookings) {
      if (editingBookingId && b.id === editingBookingId) continue;
      for (const d of b.dates) {
        map[d] = {
          schoolName: b.schoolName,
          status: b.confirmationStatus,
        };
      }
    }
    return map;
  }, [bookings, editingBookingId]);

  const resetForm = () => {
    setEditingBookingId(null);
    setEditingReference(undefined);
    setSelectedDates([]);
    setSchoolName('');
    setCity('');
    setClassCount('');
    setStudentCount('');
    setGroupPhotoSize('18x24 cm');
    setMinPhotosPerStudent('2');
    setSiblings('oui');
    setNotes('');
    setErrorMsg('');
  };

  const handleEditBooking = (booking: PartnerBookingDoc) => {
    if (booking.confirmationStatus === 'confirmed') return;
    setEditingBookingId(booking.id);
    setEditingReference(booking.reference);
    setSelectedDates([...booking.dates]);
    setSchoolName(booking.schoolName);
    setCity(booking.city);
    setClassCount(booking.classCount);
    setStudentCount(booking.studentCount);
    setGroupPhotoSize(booking.groupPhotoSize || '18x24 cm');
    setMinPhotosPerStudent(booking.minPhotosPerStudent || '2');
    setSiblings(booking.siblings === 'non' ? 'non' : 'oui');
    setNotes(booking.notes);
    setErrorMsg('');
    setSuccessMsg('');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleToggleDate = (iso: string) => {
    setErrorMsg('');
    setSuccessMsg('');
    setSelectedDates((prev) =>
      prev.includes(iso) ? prev.filter((d) => d !== iso) : [...prev, iso].sort()
    );
  };

  const handleSelectPartnerDate = (iso: string) => {
    const found = bookings.find((b) => b.dates.includes(iso));
    if (found) {
      setHighlightedBookingId(found.id);
      const el = document.getElementById(`partner-booking-${found.id}`);
      el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedDates.length === 0) {
      setErrorMsg('Veuillez cliquer sur au moins un jour vert dans le calendrier.');
      return;
    }
    if (!schoolName.trim()) {
      setErrorMsg('Veuillez indiquer le nom de l’école proposée.');
      return;
    }

    setErrorMsg('');
    setSuccessMsg('');
    setSubmitting(true);

    try {
      const res = await savePartnerBooking({
        partner,
        existingId: editingBookingId ?? undefined,
        existingReference: editingReference,
        schoolName,
        city,
        dates: selectedDates,
        studentCount,
        classCount,
        groupPhotoSize,
        minPhotosPerStudent,
        siblings,
        notes,
      });

      resetForm();
      setSuccessMsg(
        `Demande enregistrée (Réf. ${res.reference}) ! Elle apparaît en bleu sur le calendrier et le photographe a été prévenu par e-mail.`
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Impossible d’enregistrer cette pré-réservation.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleCancelBooking = async (booking: PartnerBookingDoc) => {
    if (booking.confirmationStatus === 'confirmed') return;
    if (!window.confirm(`Annuler la pré-réservation pour « ${booking.schoolName} » ?`)) return;
    try {
      await deletePartnerBooking(booking);
      if (editingBookingId === booking.id) resetForm();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erreur lors de l’annulation.');
    }
  };

  const pendingBookings = bookings.filter((b) => b.confirmationStatus === 'pending');
  const confirmedBookings = bookings.filter((b) => b.confirmationStatus === 'confirmed');

  return (
    <div className="flex flex-col lg:flex-row items-start gap-6">
      {/* COLONNE PRINCIPALE */}
      <div className="w-full flex-1 min-w-0 space-y-6">
        <Step4DateSelection
          manualBookedDates={manualBookedDates}
          pendingDates={pendingDates}
          confirmedDates={confirmedDates}
          selectedDates={selectedDates}
          onToggleDate={handleToggleDate}
          seasons={seasons}
          summerClosure={summerClosure}
          partnerMode={true}
          partnerOwnDateLabels={partnerOwnDateLabels}
          onSelectPartnerDate={handleSelectPartnerDate}
        />

        {/* FORMULAIRE D'AJOUT / MODIFICATION D'UNE ÉCOLE PROPOSÉE */}
        <form
          onSubmit={handleSubmit}
          className="rounded-2xl border border-slate-200 bg-white p-6 space-y-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-100">
            <div>
              <h3 className="text-base font-bold text-[#1E3A8A]">
                {editingBookingId
                  ? `Modifier la demande : ${schoolName}`
                  : 'Proposer une école sur la date sélectionnée'}
              </h3>
              <p className="mt-1 text-xs text-slate-500">
                Vous pouvez proposer autant d’écoles différentes que nécessaire (une école par
                demande).
              </p>
            </div>
            {editingBookingId && (
              <button
                type="button"
                onClick={resetForm}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-50"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                Nouvelle école
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Nom de l’école proposée *
              </label>
              <input
                type="text"
                required
                placeholder="Ex. : École Primaire Jean Jaurès"
                value={schoolName}
                onChange={(e) => setSchoolName(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#1E3A8A] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Ville / Commune
              </label>
              <input
                type="text"
                placeholder="Ex. : Montpellier"
                value={city}
                onChange={(e) => setCity(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#1E3A8A] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Nombre de classes
              </label>
              <input
                type="number"
                min={1}
                placeholder="Ex. : 8"
                value={classCount}
                onChange={(e) => setClassCount(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#1E3A8A] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Nombre estimé d’élèves
              </label>
              <input
                type="number"
                min={1}
                placeholder="Ex. : 200"
                value={studentCount}
                onChange={(e) => setStudentCount(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#1E3A8A] focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <span className="block text-xs font-semibold text-slate-700 mb-1.5">
                Taille photo de groupe
              </span>
              <div className="grid grid-cols-3 gap-1.5 rounded-xl bg-slate-100 p-1">
                {GROUP_SIZE_OPTIONS.map((size) => (
                  <button
                    key={size}
                    type="button"
                    onClick={() => setGroupPhotoSize(size)}
                    className={`rounded-lg py-2 text-xs font-semibold transition-colors cursor-pointer ${
                      groupPhotoSize === size
                        ? 'bg-white text-[#1E3A8A] shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {size.replace(' cm', '')}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <span className="block text-xs font-semibold text-slate-700 mb-1.5">
                Min. photos / élève
              </span>
              <div className="grid grid-cols-4 gap-1 rounded-xl bg-slate-100 p-1">
                {MIN_PHOTOS_OPTIONS.map((qty) => (
                  <button
                    key={qty}
                    type="button"
                    onClick={() => setMinPhotosPerStudent(qty)}
                    className={`rounded-lg py-2 text-xs font-semibold transition-colors cursor-pointer ${
                      minPhotosPerStudent === qty
                        ? 'bg-white text-[#1E3A8A] shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {qty}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <span className="block text-xs font-semibold text-slate-700 mb-1.5">Fratries</span>
              <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-slate-100 p-1">
                {(
                  [
                    { value: 'oui', label: 'Oui' },
                    { value: 'non', label: 'Non' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setSiblings(opt.value)}
                    className={`rounded-lg py-2 text-xs font-semibold transition-colors cursor-pointer ${
                      siblings === opt.value
                        ? 'bg-white text-[#1E3A8A] shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Informations &amp; particularités
            </label>
            <textarea
              rows={3}
              placeholder="Ex. : Horaires d’arrivée, accès parking, siestes maternelles, consignes particulières…"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#1E3A8A] focus:outline-none"
            />
          </div>

          {errorMsg && (
            <div className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-800">
              <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{errorMsg}</span>
            </div>
          )}

          {successMsg && (
            <div className="flex items-start gap-2.5 rounded-xl border border-sky-300 bg-sky-50 px-4 py-3 text-xs text-sky-900">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-sky-700 mt-0.5" aria-hidden="true" />
              <span>{successMsg}</span>
            </div>
          )}

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={submitting || selectedDates.length === 0}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#1E3A8A] px-6 py-3 text-sm font-semibold text-white hover:bg-blue-950 disabled:bg-slate-300 cursor-pointer"
            >
              {submitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  Envoi en cours…
                </>
              ) : (
                <>
                  <Send className="h-4 w-4" aria-hidden="true" />
                  {editingBookingId
                    ? 'Enregistrer et renvoyer pour confirmation'
                    : 'Pré-réserver cette date pour confirmation'}
                </>
              )}
            </button>
          </div>
        </form>

        {/* LISTE / HISTORIQUE DE TOUTES SES ÉCOLES RÉSERVÉES */}
        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
          <div className="border-b border-slate-100 px-6 py-4 flex items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-bold text-[#1E3A8A]">
                Vos écoles pré-réservées &amp; confirmées ({bookings.length})
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Retrouvez ici tout le détail de vos dossiers proposés au photographe.
              </p>
            </div>
          </div>

          {bookings.length === 0 ? (
            <p className="p-8 text-center text-sm text-slate-500">
              Aucune école proposée pour le moment. Sélectionnez une date verte ci-dessus pour
              commencer.
            </p>
          ) : (
            <div className="divide-y divide-slate-100">
              {bookings.map((b) => {
                const isConfirmed = b.confirmationStatus === 'confirmed';
                const isHighlighted = highlightedBookingId === b.id;
                return (
                  <div
                    key={b.id}
                    id={`partner-booking-${b.id}`}
                    className={`p-5 transition-colors ${
                      isHighlighted ? 'bg-blue-50/40' : 'bg-white'
                    }`}
                  >
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                      <div className="space-y-1.5 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-bold text-slate-900">
                            {b.schoolName}
                          </span>
                          {b.city && <span className="text-xs text-slate-500">· {b.city}</span>}
                          <span
                            className={`inline-flex items-center gap-1 rounded-lg border px-2 py-0.5 text-[11px] font-semibold ${
                              isConfirmed
                                ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                                : 'border-sky-300 bg-sky-50 text-sky-900'
                            }`}
                          >
                            {isConfirmed ? (
                              <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                            ) : (
                              <Clock className="h-3 w-3" aria-hidden="true" />
                            )}
                            {isConfirmed ? 'Confirmée' : 'En attente'}
                          </span>
                          <span className="font-mono text-[11px] text-slate-400">
                            {b.reference}
                          </span>
                        </div>

                        <p className="flex items-center gap-1.5 text-xs font-semibold text-[#1E3A8A]">
                          <Calendar className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                          <span>{b.dates.map((d) => formatFrenchDateShort(d)).join(' · ')}</span>
                        </p>

                        <p className="text-xs text-slate-600 tabular-nums">
                          {b.classCount ? `${b.classCount} classes · ` : ''}
                          {b.studentCount ? `${b.studentCount} élèves · ` : ''}
                          Groupe : <strong>{b.groupPhotoSize}</strong> · Min.{' '}
                          <strong>{b.minPhotosPerStudent}</strong> photo(s)/élève · Fratries :{' '}
                          <strong>{b.siblings === 'oui' ? 'Oui' : 'Non'}</strong>
                        </p>

                        {b.notes && (
                          <p className="text-xs text-slate-500 italic bg-slate-50 rounded-lg px-3 py-2 border border-slate-100">
                            {b.notes}
                          </p>
                        )}
                      </div>

                      {!isConfirmed && (
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleEditBooking(b)}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-[#1E3A8A] hover:bg-slate-50 cursor-pointer"
                          >
                            <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                            Modifier
                          </button>
                          <button
                            type="button"
                            onClick={() => handleCancelBooking(b)}
                            className="rounded-lg border border-slate-200 p-1.5 text-slate-400 hover:text-red-700 hover:border-red-200 cursor-pointer"
                            title="Annuler cette pré-réservation"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>

      {/* BARRE LATÉRALE COMPACTE */}
      <aside className="w-full lg:w-80 shrink-0 no-print">
        <div className="sticky top-6 rounded-2xl border border-slate-200 bg-white p-6 space-y-4">
          <div className="pb-3 border-b border-slate-100">
            <h2 className="text-base font-bold text-[#1E3A8A]">Espace Partenaire Pro</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {partner.schoolName}
              {partner.city ? ` · ${partner.city}` : ''}
            </p>
          </div>

          <div className="grid grid-cols-2 gap-2 text-center">
            <div className="rounded-xl border border-sky-200 bg-sky-50/70 p-3">
              <span className="block text-lg font-bold text-sky-900 tabular-nums">
                {pendingBookings.length}
              </span>
              <span className="block text-[11px] text-sky-800">En attente</span>
            </div>
            <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3">
              <span className="block text-lg font-bold text-emerald-800 tabular-nums">
                {confirmedBookings.length}
              </span>
              <span className="block text-[11px] text-emerald-800">Confirmée(s)</span>
            </div>
          </div>

          {selectedDates.length > 0 && (
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs space-y-1">
              <span className="font-semibold text-slate-700">Sélection en cours :</span>
              <p className="text-[#1E3A8A] font-medium">
                {selectedDates.map((d) => formatFrenchDateShort(d)).join(' · ')}
              </p>
            </div>
          )}

          <button
            type="button"
            onClick={onOpenMessaging}
            className="flex w-full items-center justify-center gap-2 rounded-xl border border-slate-200 bg-slate-50/70 px-4 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
          >
            <MessageSquare className="h-4 w-4 text-[#1E3A8A]" aria-hidden="true" />
            Messagerie photographe ({messageCount})
          </button>
        </div>
      </aside>
    </div>
  );
}
