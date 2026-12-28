import { useState } from 'react';
import { ImagePlus, Plus, Save, Trash2, X } from 'lucide-react';
import { CATALOG_CATEGORIES } from '../config';
import { saveProductImage } from '../services/firestoreService';
import type { CatalogCategoryId, ProductConfigItem } from '../types';
import { compressImageToDataUrl } from '../utils/imageHelper';

interface AdminCatalogTabProps {
  draftProducts: ProductConfigItem[];
  setDraftProducts: React.Dispatch<React.SetStateAction<ProductConfigItem[]>>;
  productImages: Record<string, string>;
  saving: boolean;
  onPersistProducts: (products: ProductConfigItem[]) => Promise<void>;
  onSuccess: (msg: string) => void;
  onError: (msg: string) => void;
}

export default function AdminCatalogTab({
  draftProducts,
  setDraftProducts,
  productImages,
  saving,
  onPersistProducts,
  onSuccess,
  onError,
}: AdminCatalogTabProps) {
  const [uploadingId, setUploadingId] = useState<string | null>(null);
  const [newProd, setNewProd] = useState<{
    categoryId: CatalogCategoryId;
    name: string;
    description: string;
    netPrice: string;
    recommendedPrice: string;
    imageUrl: string;
  }>({
    categoryId: 'packs',
    name: '',
    description: '',
    netPrice: '6.00',
    recommendedPrice: '10.00',
    imageUrl: '',
  });

  const handleUploadNewImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const dataUrl = await compressImageToDataUrl(file, 720, 0.72);
      setNewProd((prev) => ({ ...prev, imageUrl: dataUrl }));
      onSuccess('Photo prête ! Cliquez sur « Ajouter le produit ».');
    } catch (err) {
      onError(err instanceof Error ? err.message : "Impossible d'importer la photo.");
    }
  };

  const handleUploadExistingImage = async (
    productId: string,
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploadingId(productId);
    try {
      const dataUrl = await compressImageToDataUrl(file, 720, 0.72);
      await saveProductImage(productId, dataUrl);
      onSuccess('Visuel du produit enregistré !');
    } catch (err) {
      onError(err instanceof Error ? err.message : "Impossible d'enregistrer le visuel.");
    } finally {
      setUploadingId(null);
    }
  };

  const handleRemoveImage = async (productId: string) => {
    try {
      await saveProductImage(productId, '');
      onSuccess('Visuel retiré.');
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Erreur lors du retrait du visuel.');
    }
  };

  const handleAddProduct = async () => {
    if (!newProd.name.trim()) return;
    const net = Math.max(0, Number.parseFloat(newProd.netPrice.replace(',', '.')) || 0);
    const rec = Math.max(net, Number.parseFloat(newProd.recommendedPrice.replace(',', '.')) || net);
    const newId = `prod-${Date.now().toString(36)}`;
    const nextList: ProductConfigItem[] = [
      ...draftProducts,
      {
        id: newId,
        categoryId: newProd.categoryId,
        name: newProd.name.trim(),
        description: newProd.description.trim(),
        netPrice: Math.round(net * 100) / 100,
        recommendedPrice: Math.round(rec * 100) / 100,
        defaultIncluded: true,
      },
    ];
    const imageToSave = newProd.imageUrl;
    setDraftProducts(nextList);
    setNewProd({
      categoryId: newProd.categoryId,
      name: '',
      description: '',
      netPrice: '6.00',
      recommendedPrice: '10.00',
      imageUrl: '',
    });
    await onPersistProducts(nextList);
    if (imageToSave) {
      await saveProductImage(newId, imageToSave);
    }
  };

  return (
    <div className="space-y-6">
      <section className="rounded-2xl border border-slate-200 bg-white p-6">
        <h2 className="text-base font-bold text-[#1E3A8A]">Ajouter un produit au catalogue</h2>
        <p className="mt-1 text-xs text-slate-500">
          Prix de base pour la Rentrée (0 % remise). Importez une photo pour afficher l’icône œil
          aux écoles.
        </p>
        <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-7 gap-3 items-center">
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
          <label className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#1E3A8A] bg-blue-50/40 px-3 py-2 text-xs font-semibold text-[#1E3A8A] hover:bg-blue-50 cursor-pointer">
            <ImagePlus className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{newProd.imageUrl ? 'Photo prête ✓' : 'Photo (PC)'}</span>
            <input type="file" accept="image/*" onChange={handleUploadNewImage} className="hidden" />
          </label>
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
            Produits, tarifs de base &amp; visuels ({draftProducts.length})
          </h2>
          <button
            type="button"
            disabled={saving}
            onClick={() => onPersistProducts(draftProducts)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#1E3A8A] px-4 py-2 text-xs font-semibold text-white disabled:bg-slate-400"
          >
            <Save className="h-3.5 w-3.5" aria-hidden="true" />
            Enregistrer les prix
          </button>
        </div>

        <div className="divide-y divide-slate-100">
          {draftProducts.map((prod, idx) => {
            const imgUrl = productImages[prod.id];
            const isBusy = uploadingId === prod.id;
            return (
              <div
                key={prod.id}
                className="grid grid-cols-1 md:grid-cols-12 items-center gap-3 px-6 py-3.5"
              >
                <div className="md:col-span-2 flex items-center gap-2">
                  {imgUrl ? (
                    <div className="relative h-11 w-11 shrink-0 rounded-lg border border-slate-200 overflow-hidden bg-slate-100">
                      <img src={imgUrl} alt={prod.name} className="h-full w-full object-cover" />
                      <button
                        type="button"
                        onClick={() => handleRemoveImage(prod.id)}
                        title="Retirer le visuel"
                        className="absolute top-0.5 right-0.5 flex h-4 w-4 items-center justify-center rounded-full bg-slate-900/75 text-white hover:bg-red-600"
                      >
                        <X className="h-2.5 w-2.5" />
                      </button>
                    </div>
                  ) : (
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-dashed border-slate-300 bg-slate-50 text-slate-400">
                      <ImagePlus className="h-4 w-4" aria-hidden="true" />
                    </div>
                  )}

                  <label className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[11px] font-semibold text-[#1E3A8A] hover:bg-slate-100 cursor-pointer whitespace-nowrap">
                    <span>{isBusy ? 'Envoi…' : imgUrl ? 'Changer' : 'Photo'}</span>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={(e) => handleUploadExistingImage(prod.id, e)}
                      className="hidden"
                    />
                  </label>
                </div>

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
                <div className="md:col-span-3">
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
                  <label className="block text-[10px] text-slate-500">Net (€) / Conseillé (€)</label>
                  <div className="flex gap-1.5">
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
                      className="w-1/2 rounded-lg border border-slate-200 px-2 py-1.5 font-mono text-xs"
                    />
                    <input
                      type="number"
                      step="0.10"
                      min={prod.netPrice}
                      value={prod.recommendedPrice}
                      onChange={(e) => {
                        const val = Math.max(
                          prod.netPrice,
                          Number.parseFloat(e.target.value) || 0
                        );
                        const next = [...draftProducts];
                        next[idx] = { ...prod, recommendedPrice: Math.round(val * 100) / 100 };
                        setDraftProducts(next);
                      }}
                      className="w-1/2 rounded-lg border border-slate-200 px-2 py-1.5 font-mono text-xs text-[#1E3A8A]"
                    />
                  </div>
                </div>
                <div className="md:col-span-2 flex justify-end">
                  <button
                    type="button"
                    onClick={() => {
                      setDraftProducts(draftProducts.filter((item) => item.id !== prod.id));
                      void saveProductImage(prod.id, '');
                    }}
                    className="rounded-lg border border-slate-200 p-2 text-slate-400 hover:text-red-700"
                    aria-label={`Supprimer ${prod.name}`}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
