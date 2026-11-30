import { useEffect, useRef, useState } from 'react';
import { Lock, Send, X } from 'lucide-react';
import { sendImmutableMessage } from '../services/firestoreService';
import type { AuthorizedSchool, SchoolMessage } from '../types';

interface MessagingDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  school: AuthorizedSchool;
  messages: SchoolMessage[];
  senderRole: 'school' | 'photographer' | 'ape';
  senderName: string;
  canSend?: boolean;
}

function formatMessageTime(msg: SchoolMessage): string {
  if (!msg.createdAt || typeof msg.createdAt.toDate !== 'function') {
    return 'À l’instant';
  }
  return new Intl.DateTimeFormat('fr-FR', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  }).format(msg.createdAt.toDate());
}

export default function MessagingDrawer({
  isOpen,
  onClose,
  school,
  messages,
  senderRole,
  senderName,
  canSend = true,
}: MessagingDrawerProps) {
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const endRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (isOpen) {
      endRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [isOpen, messages.length]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSend) return;
    const text = draft.trim();
    if (!text || sending) return;

    setSending(true);
    setError('');
    try {
      await sendImmutableMessage({
        school,
        senderRole,
        senderName,
        body: text,
        messageType: 'chat',
      });
      setDraft('');
    } catch (err) {
      setError(err instanceof Error ? err.message : "Impossible d'envoyer le message.");
    } finally {
      setSending(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-slate-900/40 backdrop-blur-xs no-print"
      role="dialog"
      aria-modal="true"
      aria-label="Messagerie avec le photographe"
      onClick={onClose}
    >
      <div
        className="flex h-full w-full max-w-lg flex-col bg-white shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 border-b border-slate-200 px-6 py-4">
          <div>
            <h2 className="text-base font-bold text-[#1E3A8A]">
              Messagerie · {school.schoolName}
            </h2>
            <p className="mt-0.5 flex items-center gap-1.5 text-xs text-slate-500">
              <Lock className="h-3.5 w-3.5 text-slate-400 shrink-0" aria-hidden="true" />
              <span>Historique certifié : les messages ne peuvent être ni modifiés ni supprimés.</span>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            aria-label="Fermer la messagerie"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-4 bg-[#F8FAFC]">
          {messages.length === 0 ? (
            <div className="py-12 text-center">
              <p className="text-sm font-medium text-slate-700">Aucun message pour le moment</p>
              <p className="mt-1 text-xs text-slate-500 max-w-xs mx-auto">
                Posez vos questions sur les tarifs, le planning ou la logistique directement au
                photographe.
              </p>
            </div>
          ) : (
            messages.map((msg) => {
              const isOwn = msg.senderRole === senderRole;
              const isValidation = msg.messageType === 'validation_summary';

              return (
                <div
                  key={msg.id}
                  className={`flex flex-col ${isOwn ? 'items-end' : 'items-start'}`}
                >
                  <div className="mb-1 flex items-center gap-2 text-[11px] text-slate-500">
                    <span className="font-semibold text-slate-700">{msg.senderName}</span>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">{formatMessageTime(msg)}</span>
                  </div>
                  <div
                    className={`max-w-[85%] rounded-2xl px-4 py-3 text-sm leading-relaxed whitespace-pre-line ${
                      isValidation
                        ? 'border border-emerald-200 bg-emerald-50 text-emerald-950'
                        : isOwn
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
          <div ref={endRef} />
        </div>

        {canSend ? (
          <form onSubmit={handleSend} className="border-t border-slate-200 bg-white p-4 space-y-2">
            {error && <p className="text-xs text-red-700">{error}</p>}
            <div className="flex items-end gap-2">
              <textarea
                rows={2}
                maxLength={3000}
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                placeholder="Écrire un message au photographe…"
                className="flex-1 resize-none rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#1E3A8A] focus:outline-none focus:ring-2 focus:ring-[#1E3A8A]/15"
              />
              <button
                type="submit"
                disabled={!draft.trim() || sending}
                className="flex h-11 items-center gap-1.5 rounded-xl bg-[#1E3A8A] px-4 text-sm font-semibold text-white hover:bg-blue-950 disabled:bg-slate-300 whitespace-nowrap shrink-0"
              >
                <Send className="h-4 w-4" aria-hidden="true" />
                Envoyer
              </button>
            </div>
          </form>
        ) : (
          <div className="border-t border-slate-200 bg-amber-50 p-4 text-center text-xs text-amber-900">
            Consultation seule : l’envoi de messages n’est pas activé pour ce compte APE.
          </div>
        )}
      </div>
    </div>
  );
}
