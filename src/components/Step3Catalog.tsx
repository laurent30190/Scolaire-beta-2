import { useEffect, useState } from 'react';
import {
  AlertCircle,
  CalendarRange,
  Eye,
  Lock,
  Minus,
  Plus,
  RotateCcw,
  X,
} from 'lucide-react';
import { CATALOG_CATEGORIES } from '../config';
import type {
  CatalogCategoryId,
  ConfiguredProduct,
  PackagingOption,
  SeasonConfig,
} from '../types';
import { formatEuro } from '../utils/formatters';
import { formatSeasonWithYear, getSeasonDiscountPercent } from '../utils/seasons';

interface ProductRowProps {
  product: ConfiguredProduct;
  readOnly: boolean;
  demoMode: boolean;
  onToggle: (productId: string) => void;
  onUpdatePrice: (productId: string, price: number) => void;
  onPreviewImage: (product: ConfiguredProduct) => void;
}

function ProductRow({
  product,
  readOnly,
  demoMode,
  onToggle,
  onUpdatePrice,
  onPreviewImage,
}: ProductRowProps) {
  const [draft, setDraft] = useState(product.schoolPrice.toFixed(2));
  const [belowNetWarning, setBelowNetWarning] = useState(false);

  useEffect(() => {
    setDraft(product.schoolPrice.toFixed(2));
    setBelowNetWarning(false);
  }, [product.schoolPrice]);

  const profit = Math.max(0, product.schoolPrice - product.netPrice);
  const marginPercent =
    product.schoolPrice > 0 ? Math.round((profit / product.schoolPrice) * 100) : 0;

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const normalized = e.target.value.replace(',', '.');
    setDraft(normalized);

    const parsed = Number.parseFloat(normalized);
    if (!Number.isNaN(parsed)) {
      if (parsed < product.netPrice) {
        setBelowNetWarning(true);
      } else {
        setBelowNetWarning(false);
        onUpdatePrice(product.id, Math.round(parsed * 100) / 100);
      }
    }
  };

  const handleBlur = () => {
    const parsed = Number.parseFloat(draft.replace(',', '.'));
    if (Number.isNaN(parsed) || parsed < product.netPrice) {
      setBelowNetWarning(false);
      setDraft(product.netPrice.toFixed(2));
      onUpdatePrice(product.id, product.netPrice);
      return;
    }
    const rounded = Math.round(parsed * 100) / 100;
    setDraft(rounded.toFixed(2));
    onUpdatePrice(product.id, rounded);
  };

  const adjustPrice = (delta: number) => {
    const next = Math.round((product.schoolPrice + delta) * 100) / 100;
    if (next < product.netPrice) {
      setBelowNetWarning(true);
      return;
    }
    setBelowNetWarning(false);
    onUpdatePrice(product.id, next);
  };

  return (
    <div
      className={`py-4 px-5 transition-colors duration-150 ${
        product.included ? 'bg-white' : 'bg-slate-50/70'
      }`}
    >
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-start gap-3.5 min-w-0 flex-1">
          <button
            type="button"
            role="switch"
            disabled={readOnly}
            aria-checked={product.included}
            aria-label={`${product.included ? 'Exclure' : 'Inclure'} ${product.name}`}
            onClick={() => !readOnly && onToggle(product.id)}
            className={`relative mt-0.5 inline-flex h-6 w-11 shrink-0 rounded-full border-2 border-transparent transition-colors duration-150 ${
              readOnly ? 'cursor-not-allowed opacity-60' : 'cursor-pointer'
            } ${product.included ? 'bg-[#1E3A8A]' : 'bg-slate-300'}`}
          >
            <span
              className={`pointer-events-none inline-block h-5 w-5 rounded-full bg-white shadow-xs transition-transform duration-150 ${
                product.included ? 'translate-x-5' : 'translate-x-0'
              }`}
            />
          </button>

          <div className={`min-w-0 ${product.included ? '' : 'opacity-60'}`}>
            <div className="flex flex-wrap items-center gap-2">
              <h4 className="text-sm font-bold text-slate-900">{product.name}</h4>

              {product.imageUrl && (
                <button
                  type="button"
                  onClick={() => onPreviewImage(product)}
                  title={`Voir le visuel de ${product.name}`}
                  aria-label={`Voir le visuel de ${product.name}`}
                  className="inline-flex h-6 w-6 items-center justify-center rounded-full border border-slate-200 bg-slate-50 text-[#1E3A8A] transition-colors hover:border-[#1E3A8A] hover:bg-blue-50 cursor-pointer"
                >
                  <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              )}

              {!product.included && (
                <span className="text-xs font-medium text-slate-500">· Retiré de la boutique</span>
              )}
            </div>
            <p className="mt-0.5 text-xs text-slate-600">{product.description}</p>

            {demoMode ? (
              <p className="mt-1.5 text-xs text-slate-400 italic">
                Tarifs nets et conseillés communiqués dans votre espace école privé
              </p>
            ) : (
              <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500 tabular-nums">
                <span>
                  Prix net photographe :{' '}
                  <strong className="font-mono font-medium text-slate-700">
                    {formatEuro(product.netPrice)}
                  </strong>
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  Prix conseillé :{' '}
                  <strong className="font-mono font-medium text-slate-700">
                    {formatEuro(product.recommendedPrice)}
                  </strong>
                </span>
              </div>
            )}
          </div>
        </div>

        {demoMode ? (
          <div className="pl-14 md:pl-0 text-right shrink-0">
            <span className="inline-flex items-center rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-500">
              Tarif libre · Mode Démo
            </span>
          </div>
        ) : (
          <div className="flex flex-wrap items-center justify-between md:justify-end gap-4 pl-14 md:pl-0">
            <div>
              <label
                htmlFor={`price-${product.id}`}
                className="block text-[11px] font-medium text-slate-500 mb-1"
              >
                Prix fixé par l’école
              </label>
              <div className="inline-flex items-center rounded-xl border border-slate-200 bg-slate-50/70 p-0.5">
                <button
                  type="button"
                  disabled={readOnly || !product.included || product.schoolPrice <= product.netPrice}
                  onClick={() => adjustPrice(-0.5)}
                  className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-600 hover:bg-white hover:text-slate-900 disabled:opacity-35 disabled:cursor-not-allowed"
                  aria-label={`Diminuer le prix de ${product.name} de 0,50 €`}
                >
                  <Minus className="h-3.5 w-3.5" />
                </button>

                <div className="flex items-center px-1">
                  <input
                    id={`price-${product.id}`}
                    type="number"
                    step="0.50"
                    min={product.netPrice}
                    disabled={readOnly || !product.included}
                    value={draft}
                    onChange={handleInputChange}
                    onBlur={handleBlur}
                    className="w-16 bg-transparent py-1 text-center font-mono text-sm font-semibold text-[#1E3A8A] tabular-nums focus:outline-none disabled:text-slate-400"
                  />
                  <span className="pr-1.5 font-mono text-xs text-slate-400">€</span>
                </div>

                <button
                  type="button"
                  disabled={readOnly || !product.included}
                  onClick={() => adjustPrice(0.5)}
                  className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-600 hover:bg-white hover:text-slate-900 disabled:opacity-35 disabled:cursor-not-allowed"
                  aria-label={`Augmenter le prix de ${product.name} de 0,50 €`}
                >
                  <Plus className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            <div className="min-w-[140px] text-right">
              <span className="block text-[11px] font-medium text-slate-500">Bénéfice école</span>
              <span
                className={`mt-1 block font-mono text-base font-semibold tabular-nums ${
                  product.included ? 'text-emerald-700' : 'text-slate-400'
                }`}
              >
                {product.included ? (
                  <>
                    +{formatEuro(profit)}{' '}
                    <span className="text-xs font-semibold text-emerald-600">
                      ({marginPercent} %)
                    </span>
                  </>
                ) : (
                  '—'
                )}
              </span>
            </div>
          </div>
        )}
      </div>

      {belowNetWarning && product.included && !readOnly && !demoMode && (
        <div
          role="alert"
          className="mt-3 ml-14 flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50/90 px-3.5 py-2.5 text-xs text-amber-900"
        >
          <AlertCircle className="h-4 w-4 shrink-0 text-amber-700 mt-0.5" aria-hidden="true" />
          <span>
            Pour éviter toute vente à perte pour votre école, le tarif familles ne peut pas être
            inférieur au prix net photographe ({formatEuro(product.netPrice)}).
          </span>
        </div>
      )}
    </div>
  );
}

interface Step3CatalogProps {
  products: ConfiguredProduct[];
  onToggleProduct: (productId: string) => void;
  onUpdatePrice: (productId: string, price: number) => void;
  onResetRecommended: () => void;
  onSelectAll: () => void;
  selectedPackaging: PackagingOption | undefined;
  activeSeason?: SeasonConfig;
  selectedDates?: string[];
  readOnly?: boolean;
  demoMode?: boolean;
}

export default function Step3Catalog({
  products,
  onToggleProduct,
  onUpdatePrice,
  onResetRecommended,
  onSelectAll,
  selectedPackaging,
  activeSeason,
  selectedDates = [],
  readOnly = false,
  demoMode = false,
}: Step3CatalogProps) {
  const [activeCategory, setActiveCategory] = useState<'all' | CatalogCategoryId>('all');
  const [previewProduct, setPreviewProduct] = useState<ConfiguredProduct | null>(null);

  useEffect(() => {
    if (!previewProduct) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setPreviewProduct(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [previewProduct]);

  const visibleCategories =
    activeCategory === 'all'
      ? CATALOG_CATEGORIES
      : CATALOG_CATEGORIES.filter((c) => c.id === activeCategory);

  const discountPct = activeSeason ? getSeasonDiscountPercent(activeSeason) : 0;
  const seasonTitle = activeSeason ? formatSeasonWithYear(activeSeason, selectedDates) : '';

  return (
    <div className="space-y-6">
      <section className="rounded-2xl border border-slate-200 bg-white p-6">
        <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
          <div className="max-w-2xl">
            <h2 className="text-lg font-bold text-[#1E3A8A]">
              Configuration du catalogue &amp; liberté tarifaire
            </h2>
            <p className="mt-1 text-sm leading-relaxed text-slate-600">
              Activez les produits souhaités et fixez librement vos prix familles. Votre école
              conserve <strong className="font-semibold text-emerald-700">100 % de la marge</strong>
              .
            </p>
          </div>

          {!readOnly && !demoMode && (
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={onSelectAll}
                className="rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap"
              >
                Tout activer
              </button>
              <button
                type="button"
                onClick={onResetRecommended}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap"
              >
                <RotateCcw className="h-3.5 w-3.5 text-[#1E3A8A]" aria-hidden="true" />
                Prix conseillés
              </button>
            </div>
          )}
        </div>

        {demoMode && (
          <div className="mt-4 flex items-center gap-2.5 rounded-xl border border-blue-200 bg-blue-50/70 px-4 py-2.5 text-xs text-[#1E3A8A]">
            <Eye className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>
              <strong>Mode DÉMO :</strong> vous pouvez activer ou retirer les produits librement.
              Les tarifs réels sont masqués.
            </span>
          </div>
        )}

        {!demoMode && activeSeason && (
          <div
            className={`mt-4 flex items-center gap-2.5 rounded-xl border px-4 py-2.5 text-xs ${
              discountPct > 0
                ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                : 'border-blue-200/80 bg-blue-50/50 text-[#1E3A8A]'
            }`}
          >
            <CalendarRange className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>
              Période : <strong>{seasonTitle}</strong> —{' '}
              {discountPct > 0 ? (
                <strong>Remise de -{discountPct} % appliquée sur le tarif de base</strong>
              ) : (
                <span>Tarif de base ({activeSeason.description})</span>
              )}
            </span>
          </div>
        )}

        {readOnly && !demoMode && (
          <div className="mt-3 flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs text-amber-900">
            <Lock className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Accès APE en lecture seule : la modification des tarifs est réservée à l’école.</span>
          </div>
        )}

        <div className="mt-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-4 border-t border-slate-100">
          <div className="flex flex-wrap items-center gap-1 rounded-xl bg-slate-100 p-1">
            <button
              type="button"
              onClick={() => setActiveCategory('all')}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                activeCategory === 'all'
                  ? 'bg-white text-[#1E3A8A] shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Tout ({products.length})
            </button>
            {CATALOG_CATEGORIES.map((category) => {
              const count = products.filter(
                (p) => p.categoryId === category.id && p.included
              ).length;
              return (
                <button
                  key={category.id}
                  type="button"
                  onClick={() => setActiveCategory(category.id)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap tabular-nums ${
                    activeCategory === category.id
                      ? 'bg-white text-[#1E3A8A] shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {category.title.split(' ')[0]} ({count})
                </button>
              );
            })}
          </div>

          {selectedPackaging && !demoMode && (
            <p className="text-xs text-slate-500 tabular-nums">
              Conditionnement :{' '}
              <strong className="font-semibold text-slate-700">{selectedPackaging.name}</strong> (
              {selectedPackaging.unitCost === 0
                ? 'inclus 0,00 €'
                : selectedPackaging.unitCost < 0
                ? `-${formatEuro(Math.abs(selectedPackaging.unitCost))} / cde`
                : `+${formatEuro(selectedPackaging.unitCost)} / cde`}
              )
            </p>
          )}
        </div>
      </section>

      {visibleCategories.map((category) => {
        const categoryItems = products.filter((p) => p.categoryId === category.id);
        const activeCount = categoryItems.filter((p) => p.included).length;

        return (
          <section
            key={category.id}
            className="overflow-hidden rounded-2xl border border-slate-200 bg-white"
          >
            <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-slate-100 px-5 py-4">
              <div>
                <h3 className="text-base font-bold text-[#1E3A8A]">{category.title}</h3>
                <p className="mt-0.5 text-xs text-slate-500">{category.subtitle}</p>
              </div>
              <span className="text-xs font-medium text-slate-500 tabular-nums">
                {activeCount} / {categoryItems.length} activé{activeCount > 1 ? 's' : ''}
              </span>
            </div>

            <div className="divide-y divide-slate-100">
              {categoryItems.map((product) => (
                <ProductRow
                  key={product.id}
                  product={product}
                  readOnly={readOnly}
                  demoMode={demoMode}
                  onToggle={onToggleProduct}
                  onUpdatePrice={onUpdatePrice}
                  onPreviewImage={setPreviewProduct}
                />
              ))}
            </div>
          </section>
        );
      })}

      {/* Pop-up visuel du produit */}
      {previewProduct && previewProduct.imageUrl && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-xs no-print"
          role="dialog"
          aria-modal="true"
          aria-label={`Visuel ${previewProduct.name}`}
          onClick={() => setPreviewProduct(null)}
        >
          <div
            className="w-full max-w-lg overflow-hidden rounded-2xl bg-white shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="relative bg-slate-100 flex items-center justify-center">
              <img
                src={previewProduct.imageUrl}
                alt={previewProduct.name}
                className="max-h-[65vh] w-full object-contain"
              />
              <button
                type="button"
                onClick={() => setPreviewProduct(null)}
                className="absolute top-3 right-3 flex h-9 w-9 items-center justify-center rounded-full bg-slate-900/75 text-white hover:bg-slate-900 cursor-pointer"
                aria-label="Fermer le visuel"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="p-5 flex items-start justify-between gap-4">
              <div>
                <h3 className="text-base font-bold text-[#1E3A8A]">{previewProduct.name}</h3>
                <p className="mt-1 text-sm text-slate-600">{previewProduct.description}</p>
              </div>
              <button
                type="button"
                onClick={() => setPreviewProduct(null)}
                className="rounded-xl border border-slate-200 px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 shrink-0"
              >
                Fermer
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
