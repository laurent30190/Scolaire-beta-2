import { useState } from 'react';
import { Check, Copy, Download, Laptop, Share, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

export default function PWAInstallButton() {
  const { canNativeInstall, isInstalled, isIOS, isAndroid, isInIframe, install } = usePWAInstall();
  const [modalOpen, setModalOpen] = useState(false);
  const [copiedUrl, setCopiedUrl] = useState(false);

  if (isInstalled) {
    return null;
  }

  const handleClick = async () => {
    if (canNativeInstall) {
      const result = await install();
      if (result === 'accepted') return;
    }
    setModalOpen(true);
  };

  const handleDownloadShortcut = () => {
    const content = `[InternetShortcut]\r\nURL=${window.location.origin}\r\n`;
    const blob = new Blob([content], { type: 'application/internet-shortcut' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'Configurateur Photo Scolaire.url';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleCopyUrl = async () => {
    try {
      await navigator.clipboard.writeText(window.location.origin);
      setCopiedUrl(true);
      window.setTimeout(() => setCopiedUrl(false), 2500);
    } catch {
      // Presse-papiers indisponible
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-[#1E3A8A] hover:border-[#1E3A8A] hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        title="Créer un raccourci sur le bureau"
        aria-label="Créer un raccourci sur le bureau"
      >
        <Laptop className="h-4 w-4 shrink-0" aria-hidden="true" />
        <span className="hidden sm:inline">Créer raccourci sur le bureau</span>
      </button>

      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
          aria-labelledby="pwa-install-title"
          onClick={() => setModalOpen(false)}
        >
          <div
            className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2
                  id="pwa-install-title"
                  className="text-lg font-bold tracking-tight text-[#1E3A8A]"
                >
                  Créer un raccourci sur le bureau
                </h2>
                <p className="mt-1 text-sm text-slate-600">
                  Ajoutez un accès direct au configurateur sur le bureau de votre ordinateur ou
                  l’écran d’accueil de votre téléphone.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                aria-label="Fermer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {canNativeInstall && (
              <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50/70 p-4 flex items-center justify-between gap-3">
                <p className="text-sm font-medium text-emerald-900">
                  Création directe du raccourci disponible sur ce navigateur.
                </p>
                <button
                  type="button"
                  onClick={async () => {
                    const outcome = await install();
                    if (outcome === 'accepted') setModalOpen(false);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#1E3A8A] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#172f73] whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Laptop className="h-3.5 w-3.5" aria-hidden="true" />
                  Créer le raccourci
                </button>
              </div>
            )}

            {isInIframe && !canNativeInstall && (
              <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs text-slate-600">
                Ouvrez le site dans un onglet normal du navigateur pour activer la création directe
                du raccourci.
              </div>
            )}

            <div className="mt-5 space-y-3">
              {/* PC Windows : téléchargement direct du raccourci .url */}
              <div
                className={`rounded-xl border p-4 ${
                  !isIOS && !isAndroid
                    ? 'border-[#1E3A8A]/35 bg-[#1E3A8A]/[0.03]'
                    : 'border-slate-200 bg-white'
                }`}
              >
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                    <Laptop className="h-4 w-4 text-[#1E3A8A]" aria-hidden="true" />
                    <span>Ordinateur (Windows / Mac)</span>
                  </div>
                  <button
                    type="button"
                    onClick={handleDownloadShortcut}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#1E3A8A] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#172f73] cursor-pointer"
                  >
                    <Download className="h-3.5 w-3.5" aria-hidden="true" />
                    Télécharger le raccourci
                  </button>
                </div>
                <p className="mt-2 text-xs leading-relaxed text-slate-600">
                  Téléchargez le raccourci puis glissez-le sur votre <strong>Bureau</strong> (ou
                  dans Chrome/Edge : menu <strong>⋮ → Cast, enregistrer et partager → Créer un
                  raccourci</strong>).
                </p>
              </div>

              {/* Android */}
              <div
                className={`rounded-xl border p-4 ${
                  isAndroid
                    ? 'border-[#1E3A8A]/35 bg-[#1E3A8A]/[0.03]'
                    : 'border-slate-200 bg-white'
                }`}
              >
                <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                  <Smartphone className="h-4 w-4 text-[#1E3A8A]" aria-hidden="true" />
                  <span>Smartphone Android (Chrome)</span>
                </div>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
                  Menu <strong>⋮</strong> en haut à droite →{' '}
                  <strong>Ajouter à l’écran d’accueil</strong>.
                </p>
              </div>

              {/* iOS */}
              <div
                className={`rounded-xl border p-4 ${
                  isIOS
                    ? 'border-[#1E3A8A]/35 bg-[#1E3A8A]/[0.03]'
                    : 'border-slate-200 bg-white'
                }`}
              >
                <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                  <Share className="h-4 w-4 text-[#1E3A8A]" aria-hidden="true" />
                  <span>iPhone &amp; iPad (Safari)</span>
                </div>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
                  Bouton <strong>Partager</strong> en bas →{' '}
                  <strong>Sur l’écran d’accueil</strong> → <strong>Ajouter</strong>.
                </p>
              </div>
            </div>

            <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
              <button
                type="button"
                onClick={handleCopyUrl}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                {copiedUrl ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                    Lien copié
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
                    Copier l’adresse du site
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-xl bg-[#1E3A8A] px-4 py-2 text-xs font-semibold text-white hover:bg-[#172f73] cursor-pointer"
              >
                Fermer
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
