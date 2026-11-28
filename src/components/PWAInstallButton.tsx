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

  const handleCopyUrl = async () => {
    try {
      await navigator.clipboard.writeText(window.location.origin);
      setCopiedUrl(true);
      window.setTimeout(() => setCopiedUrl(false), 2500);
    } catch {
      // Presse-papiers indisponible dans certains contextes restreints
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-[#1E3A8A] hover:border-[#1E3A8A] hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        title="Installer l'application sur PC ou smartphone"
        aria-label="Installer l'application sur PC ou smartphone"
      >
        <Download className="h-4 w-4 shrink-0" aria-hidden="true" />
        <span className="hidden sm:inline">Installer</span>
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
                  Installer sur PC ou smartphone
                </h2>
                <p className="mt-1 text-sm text-slate-600">
                  Installez le configurateur comme une véritable application sur votre ordinateur,
                  tablette ou téléphone, accessible directement depuis votre écran d’accueil.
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
                  Installation directe disponible sur cet appareil.
                </p>
                <button
                  type="button"
                  onClick={async () => {
                    const outcome = await install();
                    if (outcome === 'accepted') setModalOpen(false);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#1E3A8A] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#172f73] whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                  Installer maintenant
                </button>
              </div>
            )}

            {isInIframe && !canNativeInstall && (
              <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs text-slate-600">
                Vous consultez l’application dans une fenêtre d’aperçu. Une fois ouverte directement
                dans un onglet de votre navigateur (adresse publiée du site), le bouton
                d’installation automatique s’activera en un clic.
              </div>
            )}

            <div className="mt-5 space-y-3">
              {/* PC / Mac */}
              <div
                className={`rounded-xl border p-4 ${
                  !isIOS && !isAndroid
                    ? 'border-[#1E3A8A]/35 bg-[#1E3A8A]/[0.03]'
                    : 'border-slate-200 bg-white'
                }`}
              >
                <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                  <Laptop className="h-4 w-4 text-[#1E3A8A]" aria-hidden="true" />
                  <span>Ordinateur (Windows, Mac, Linux)</span>
                </div>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
                  Ouvrez le site dans <strong>Google Chrome</strong> ou <strong>Microsoft Edge</strong>,
                  puis cliquez sur l’icône <strong>Installer</strong> dans la barre d’adresse en haut
                  à droite (ou menu <span className="font-semibold">⋮ → Enregistrer et partager → Installer</span>).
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
                  Touchez le menu <strong>⋮</strong> en haut à droite du navigateur, puis sélectionnez{' '}
                  <strong>Installer l’application</strong> ou{' '}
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
                  Dans <strong>Safari</strong>, touchez le bouton <strong>Partager</strong> en bas de
                  l’écran, faites défiler puis touchez{' '}
                  <strong>Sur l’écran d’accueil</strong> et validez par <strong>Ajouter</strong>.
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
