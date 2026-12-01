import { useEffect, useRef, useState } from 'react';
import { Download, FileText, Lock, Paperclip, Send, X } from 'lucide-react';
import { sendImmutableMessage } from '../services/firestoreService';
import type { AuthorizedSchool, MessageAttachment, SchoolMessage } from '../types';
import { fileToMessageAttachment } from '../utils/imageHelper';

interface MessagingDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  school: AuthorizedSchool;
  messages: SchoolMessage[];
  senderRole: 'school' | 'photographer' | 'ape';
  senderName: string;
  canSend?: boolean;
  demoMode?: boolean;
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
  demoMode = false,
}: MessagingDrawerProps) {
  const [draft, setDraft] = useState('');
  const [pendingAttachment, setPendingAttachment] = useState<MessageAttachment | null>(null);
  const [attaching, setAttaching] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const endRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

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

  const processSelectedFile = async (file: File) => {
    setError('');
    setAttaching(true);
    try {
      const att = await fileToMessageAttachment(file);
      setPendingAttachment(att);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Impossible de joindre ce fichier.');
    } finally {
      setAttaching(false);
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (file) {
      await processSelectedFile(file);
    }
  };

  // Permet aussi de coller directement une capture d'écran (Ctrl+V) dans la messagerie
  const handlePaste = async (e: React.ClipboardEvent<HTMLTextAreaElement>) => {
    const items = e.clipboardData?.items;
    if (!items) return;
    for (const item of Array.from(items)) {
      if (item.type.startsWith('image/')) {
        const file = item.getAsFile();
        if (file) {
          e.preventDefault();
          await processSelectedFile(file);
          return;
        }
      }
    }
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSend || demoMode) return;
    const text = draft.trim();
    if ((!text && !pendingAttachment) || sending) return;

    setSending(true);
    setError('');
    try {
      await sendImmutableMessage({
        school,
        senderRole,
        senderName,
        body: text,
        attachment: pendingAttachment,
        messageType: 'chat',
      });
      setDraft('');
      setPendingAttachment(null);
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
              <span>Vous pouvez envoyer photos, captures d’écran (Ctrl+V) et documents.</span>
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
                Posez vos questions ou envoyez une photo / un plan de la salle au photographe.
              </p>
            </div>
          ) : (
            messages.map((msg) => {
              const isOwn = msg.senderRole === senderRole;
              const isValidation = msg.messageType === 'validation_summary';
              const att = msg.attachment;
              const isImage = Boolean(att?.type?.startsWith('image/'));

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
                    {msg.body && <div>{msg.body}</div>}

                    {att && (
                      <div className="mt-2.5">
                        {isImage ? (
                          <a
                            href={att.dataUrl}
                            download={att.name}
                            className="block overflow-hidden rounded-xl border border-black/10"
                            title="Cliquer pour télécharger l'image"
                          >
                            <img
                              src={att.dataUrl}
                              alt={att.name}
                              className="max-h-56 w-full object-contain bg-black/5"
                            />
                          </a>
                        ) : (
                          <a
                            href={att.dataUrl}
                            download={att.name}
                            className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-xs font-semibold ${
                              isOwn
                                ? 'border-white/25 bg-white/10 text-white hover:bg-white/20'
                                : 'border-slate-200 bg-slate-50 text-[#1E3A8A] hover:bg-slate-100'
                            }`}
                          >
                            <FileText className="h-4 w-4 shrink-0" aria-hidden="true" />
                            <span className="truncate flex-1">{att.name}</span>
                            <Download className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                          </a>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              );
            })
          )}
          <div ref={endRef} />
        </div>

        {demoMode ? (
          <div className="border-t border-slate-200 bg-blue-50 p-4 text-center text-xs text-[#1E3A8A]">
            Mode démonstration : l’envoi réel de messages est désactivé.
          </div>
        ) : canSend ? (
          <form onSubmit={handleSend} className="border-t border-slate-200 bg-white p-4 space-y-2.5">
            {error && <p className="text-xs text-red-700">{error}</p>}

            {pendingAttachment && (
              <div className="flex items-center justify-between gap-2 rounded-xl border border-blue-200 bg-blue-50/60 px-3 py-2 text-xs">
                <div className="flex items-center gap-2 min-w-0">
                  {pendingAttachment.type.startsWith('image/') ? (
                    <img
                      src={pendingAttachment.dataUrl}
                      alt={pendingAttachment.name}
                      className="h-9 w-9 rounded object-cover border border-slate-200 shrink-0"
                    />
                  ) : (
                    <FileText className="h-4 w-4 text-[#1E3A8A] shrink-0" aria-hidden="true" />
                  )}
                  <span className="truncate font-medium text-slate-800">
                    {pendingAttachment.name}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setPendingAttachment(null)}
                  className="rounded p-1 text-slate-400 hover:bg-white hover:text-slate-700"
                  aria-label="Retirer la pièce jointe"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            )}

            <input
              ref={fileInputRef}
              type="file"
              accept="image/*,.pdf,.doc,.docx,.xls,.xlsx,.txt"
              onChange={handleFileChange}
              className="hidden"
            />

            <div className="flex items-end gap-2">
              <button
                type="button"
                disabled={attaching}
                onClick={() => fileInputRef.current?.click()}
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100 hover:text-[#1E3A8A]"
                title="Joindre une photo, capture d’écran ou document"
                aria-label="Joindre un fichier"
              >
                <Paperclip className="h-4 w-4" aria-hidden="true" />
              </button>

              <textarea
                rows={2}
                maxLength={3000}
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                onPaste={handlePaste}
                placeholder="Écrire un message ou coller une capture d’écran…"
                className="flex-1 resize-none rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#1E3A8A] focus:outline-none focus:ring-2 focus:ring-[#1E3A8A]/15"
              />

              <button
                type="submit"
                disabled={(!draft.trim() && !pendingAttachment) || sending || attaching}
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
