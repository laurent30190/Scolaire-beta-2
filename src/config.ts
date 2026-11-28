import type {
  CatalogCategory,
  PackagingOption,
  PhotographerPrivateSettings,
  ProductConfigItem,
  StudioBackdrop,
  StudioCatalogSettings,
} from './types';

/**
 * ============================================================================
 * VALEURS PAR DÉFAUT — CONFIGURATEUR DE PROJET PHOTO SCOLAIRE
 * ============================================================================
 * Ces valeurs initialisent votre espace Configuration au premier lancement.
 * Vous pouvez ensuite tout modifier en direct depuis le menu Configuration (⚙️).
 */

export const PHOTOGRAPHER_CONFIG = {
  brandName: 'Atelier Lumière',
  studioSubtitle: 'Photographie scolaire & portraits de classe',
  contactEmail: 'lsphotopro30@gmail.com',
  contactPhone: '06 12 34 56 78',
  defaultNetRatio: 0.6,

  googleCalendar: {
    useDemoData: true,
    calendarId: '',
    apiKey: '',
    icalProxyEndpoint: '',
  },
};

export const STUDIO_BACKDROPS: StudioBackdrop[] = [
  {
    id: 'gris-perle',
    name: 'Fond Uni Gris Perle',
    subtitle: 'Classique & intemporel',
    description:
      'Un gris lumineux et équilibré qui valorise chaque portrait et s’accorde naturellement avec toutes les tenues.',
    imageUrl: '/src/assets/images/backdrop_gris_perle_1795799709815.jpg',
    fallbackGradient: 'linear-gradient(135deg, #E2E8F0 0%, #CBD5E1 55%, #94A3B8 100%)',
    enabled: true,
  },
  {
    id: 'bois-naturel',
    name: 'Fond Bois Naturel',
    subtitle: 'Chaleureux & authentique',
    description:
      'Un décor boisé clair aux tons doux, idéal pour des portraits modernes, lumineux et accueillants.',
    imageUrl: '/src/assets/images/backdrop_bois_naturel_1795799710167.jpg',
    fallbackGradient: 'linear-gradient(135deg, #EFE3D2 0%, #D9BEA0 55%, #B8936D 100%)',
    enabled: true,
  },
  {
    id: 'craie-ardoise',
    name: 'Fond Craie / Ardoise',
    subtitle: 'Esprit atelier d’école',
    description:
      'Un fond ardoise mat nuancé qui rappelle le tableau d’écolier et apporte un joli relief aux portraits.',
    imageUrl: '/src/assets/images/backdrop_craie_ardoise_1795799711050.jpg',
    fallbackGradient: 'linear-gradient(135deg, #475569 0%, #334155 55%, #1E293B 100%)',
    enabled: true,
  },
  {
    id: 'pastel-doux',
    name: 'Fond Pastel Doux',
    subtitle: 'Tendre & maternelle',
    description:
      'Une toile peinte aux nuances sauge et lin poudré, particulièrement appréciée en école maternelle.',
    imageUrl: '/src/assets/images/backdrop_pastel_doux_1795799711712.jpg',
    fallbackGradient: 'linear-gradient(135deg, #E7F3EC 0%, #CEE5D7 55%, #A7CBB6 100%)',
    enabled: true,
  },
  {
    id: 'exterieur-naturel',
    name: 'Extérieur / Lumière naturelle',
    subtitle: 'Cour ou espace arboré',
    description:
      'Prise de vue en plein air dans la cour ou un coin verdoyant de l’école, avec repli studio prévu en cas de pluie.',
    imageUrl: '/src/assets/images/backdrop_exterieur_naturel_1795799712426.jpg',
    fallbackGradient: 'linear-gradient(135deg, #E2F1E7 0%, #C6E2CF 55%, #8CB59B 100%)',
    enabled: true,
  },
];

export const PACKAGING_OPTIONS: PackagingOption[] = [
  {
    id: 'pochette-classique',
    name: 'Pochette Classique',
    highlight: 'Présentation haut de gamme',
    unitCost: 1.2,
    description:
      'Cartonnage imprimé traditionnel accompagné d’un sac plastique individuel pour une remise soignée aux familles.',
    impactLabel: 'Coût déduit de la marge école : 1,20 € par commande',
  },
  {
    id: 'pochette-eco-simple',
    name: 'Pochette Éco simple',
    highlight: 'Compromis budget et présentation',
    unitCost: 0.85,
    description:
      'Pochette allégée avec sac plastique individuel. Un équilibre apprécié entre tenue et maîtrise du coût.',
    impactLabel: 'Coût déduit de la marge école : 0,85 € par commande',
  },
  {
    id: 'carton-simple-imprime',
    name: 'Carton simple imprimé (visuel au choix)',
    highlight: 'Protection renforcée cartable',
    unitCost: 0.65,
    description:
      'Carton rigide imprimé évitant aux tirages de se plier dans le cartable, livré dans un sac plastique protecteur.',
    impactLabel: 'Coût déduit de la marge école : 0,65 € par commande',
  },
  {
    id: 'pochette-cristal',
    name: 'Pochette Cristal',
    highlight: 'Protection efficace et économique',
    unitCost: 0.45,
    description:
      'Pochette transparente accompagnée d’un simple carton rigide non imprimé pour maintenir les photos bien droites.',
    impactLabel: 'Coût déduit de la marge école : 0,45 € par commande',
  },
  {
    id: 'modele-ecologique',
    name: 'Modèle Écologique',
    highlight: 'Zéro plastique · Marge maximale',
    unitCost: 0.0,
    description:
      'Sans pochette ni sac plastique : les tirages sont soigneusement classés par élève et regroupés par classe.',
    impactLabel: 'Aucun frais de conditionnement (0,00 €) — marge intégralement préservée',
    isEco: true,
  },
];

export const CATALOG_CATEGORIES: CatalogCategory[] = [
  {
    id: 'packs',
    title: 'Formules Packs',
    subtitle: 'Les ensembles complets les plus choisis par les familles.',
  },
  {
    id: 'prints',
    title: 'Tirages Individuels & Groupe',
    subtitle: 'Tirages sur papier photo professionnel satiné haute durabilité.',
  },
  {
    id: 'sheets',
    title: 'Planches Multi-formats',
    subtitle: 'Assortiments de portraits moyens, petits formats et identités.',
  },
  {
    id: 'gifts',
    title: 'Objets Souvenirs',
    subtitle: 'Idées cadeaux très appréciées des familles et des grands-parents.',
  },
];

const computeDefaultNet = (recommendedPrice: number): number =>
  Math.round(recommendedPrice * PHOTOGRAPHER_CONFIG.defaultNetRatio * 100) / 100;

export const INITIAL_PRODUCTS: ProductConfigItem[] = [
  {
    id: 'pack-decouverte',
    categoryId: 'packs',
    name: 'Pack DÉCOUVERTE',
    description: 'Photo de Groupe 15×23 cm + Portrait 13×19 cm',
    recommendedPrice: 9.0,
    netPrice: computeDefaultNet(9.0),
    defaultIncluded: true,
  },
  {
    id: 'pack-souvenir',
    categoryId: 'packs',
    name: 'Pack SOUVENIR',
    description: 'Groupe 20×30 cm + Portrait 15×23 cm + Planche 15×23 cm',
    recommendedPrice: 16.0,
    netPrice: computeDefaultNet(16.0),
    defaultIncluded: true,
  },
  {
    id: 'pack-prestige',
    categoryId: 'packs',
    name: 'Pack PRESTIGE',
    description: 'Groupe 20×30 cm + Portrait 20×30 cm + Planche 20×30 cm',
    recommendedPrice: 19.0,
    netPrice: computeDefaultNet(19.0),
    defaultIncluded: true,
  },
  {
    id: 'tirage-10x15',
    categoryId: 'prints',
    name: 'Tirage 10×15 cm',
    description: 'Format classique portrait ou photo de classe',
    recommendedPrice: 4.0,
    netPrice: computeDefaultNet(4.0),
    defaultIncluded: true,
  },
  {
    id: 'tirage-13x19',
    categoryId: 'prints',
    name: 'Tirage 13×19 cm',
    description: 'Format intermédiaire idéal pour un cadre photo',
    recommendedPrice: 5.0,
    netPrice: computeDefaultNet(5.0),
    defaultIncluded: true,
  },
  {
    id: 'tirage-15x23',
    categoryId: 'prints',
    name: 'Tirage 15×23 cm',
    description: 'Grand tirage individuel ou photo de groupe',
    recommendedPrice: 6.0,
    netPrice: computeDefaultNet(6.0),
    defaultIncluded: true,
  },
  {
    id: 'tirage-18x27',
    categoryId: 'prints',
    name: 'Tirage 18×27 cm',
    description: 'Grand format portrait ou fratrie',
    recommendedPrice: 7.0,
    netPrice: computeDefaultNet(7.0),
    defaultIncluded: true,
  },
  {
    id: 'tirage-20x30',
    categoryId: 'prints',
    name: 'Tirage 20×30 cm',
    description: 'Format affiche A4 haute définition',
    recommendedPrice: 8.0,
    netPrice: computeDefaultNet(8.0),
    defaultIncluded: true,
  },
  {
    id: 'planche-13x18',
    categoryId: 'sheets',
    name: 'Planche 13×18 cm',
    description: 'Assortiment de vignettes et petits formats portefeuille',
    recommendedPrice: 6.5,
    netPrice: computeDefaultNet(6.5),
    defaultIncluded: true,
  },
  {
    id: 'planche-18x24',
    categoryId: 'sheets',
    name: 'Planche 18×24 cm',
    description: 'Combinaison de portraits moyens et formats identité',
    recommendedPrice: 7.5,
    netPrice: computeDefaultNet(7.5),
    defaultIncluded: true,
  },
  {
    id: 'planche-21x30',
    categoryId: 'sheets',
    name: 'Planche 21×30 cm',
    description: 'Grande planche complète multi-formats à découper',
    recommendedPrice: 8.5,
    netPrice: computeDefaultNet(8.5),
    defaultIncluded: true,
  },
  {
    id: 'objet-porte-clefs',
    categoryId: 'gifts',
    name: 'Porte-clefs',
    description: 'Porte-clefs acrylique transparent avec portrait recto-verso',
    recommendedPrice: 5.0,
    netPrice: computeDefaultNet(5.0),
    defaultIncluded: true,
  },
  {
    id: 'objet-magnet',
    categoryId: 'gifts',
    name: 'Magnet 10×15 cm',
    description: 'Tirage aimanté souple grand format pour réfrigérateur',
    recommendedPrice: 6.0,
    netPrice: computeDefaultNet(6.0),
    defaultIncluded: true,
  },
  {
    id: 'objet-mug',
    categoryId: 'gifts',
    name: 'Mug blanc céramique',
    description: 'Mug personnalisé haute résistance compatible lave-vaisselle',
    recommendedPrice: 18.5,
    netPrice: computeDefaultNet(18.5),
    defaultIncluded: true,
  },
  {
    id: 'objet-boule-neige',
    categoryId: 'gifts',
    name: 'Boule à neige',
    description: 'Boule à neige décorative avec photo portrait insérée',
    recommendedPrice: 20.0,
    netPrice: computeDefaultNet(20.0),
    defaultIncluded: false,
  },
  {
    id: 'objet-gourde',
    categoryId: 'gifts',
    name: 'Gourde Inox 500 ml',
    description: 'Gourde isotherme en acier inoxydable personnalisée',
    recommendedPrice: 24.5,
    netPrice: computeDefaultNet(24.5),
    defaultIncluded: true,
  },
];

export const DEFAULT_STUDIO_SETTINGS: StudioCatalogSettings = {
  brandName: PHOTOGRAPHER_CONFIG.brandName,
  studioSubtitle: PHOTOGRAPHER_CONFIG.studioSubtitle,
  contactPhone: PHOTOGRAPHER_CONFIG.contactPhone,
  defaultNetRatio: PHOTOGRAPHER_CONFIG.defaultNetRatio,
  products: INITIAL_PRODUCTS,
  packagingOptions: PACKAGING_OPTIONS,
  backdrops: STUDIO_BACKDROPS,
  bookedDates: [],
};

export const DEFAULT_PRIVATE_SETTINGS: PhotographerPrivateSettings = {
  notificationEmail: PHOTOGRAPHER_CONFIG.contactEmail,
  googleCalendarId: '',
  googleCalendarUseDemo: true,
};
