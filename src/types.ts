import type { Timestamp } from 'firebase/firestore';

export type StepNumber = 1 | 2 | 3 | 4;

export type SiblingOption = 'oui' | 'non';

export interface StudioBackdrop {
  id: string;
  name: string;
  subtitle: string;
  description: string;
  imageUrl: string;
  fallbackGradient: string;
  enabled: boolean;
}

export interface PackagingOption {
  id: string;
  name: string;
  highlight: string;
  unitCost: number;
  description: string;
  impactLabel: string;
  isEco?: boolean;
}

export type CatalogCategoryId = 'packs' | 'prints' | 'sheets' | 'gifts';

export interface CatalogCategory {
  id: CatalogCategoryId;
  title: string;
  subtitle: string;
}

export interface ProductConfigItem {
  id: string;
  categoryId: CatalogCategoryId;
  name: string;
  description: string;
  recommendedPrice: number;
  netPrice: number;
  defaultIncluded: boolean;
}

export interface ConfiguredProduct extends ProductConfigItem {
  included: boolean;
  schoolPrice: number;
}

export interface StudioCatalogSettings {
  brandName: string;
  studioSubtitle: string;
  contactPhone: string;
  defaultNetRatio: number;
  products: ProductConfigItem[];
  packagingOptions: PackagingOption[];
  backdrops: StudioBackdrop[];
  bookedDates: string[];
  updatedAt?: Timestamp | null;
}

export interface PhotographerPrivateSettings {
  notificationEmail: string;
  googleCalendarId: string;
  googleCalendarUseDemo: boolean;
  updatedAt?: Timestamp | null;
}

export interface AuthorizedSchool {
  id: string;
  schoolName: string;
  city: string;
  contactName: string;
  authorizedEmail: string;
  phone: string;
  classCount: string;
  studentCount: string;
  accessCode: string;
  active: boolean;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface CatalogSelectionEntry {
  id: string;
  included: boolean;
  schoolPrice: number;
}

export interface SchoolProjectDoc {
  schoolId: string;
  authorizedEmail: string;
  selectedDates: string[];
  selectedBackdropId: string;
  selectedPackagingId: string;
  siblings: SiblingOption;
  accessHours: string;
  notes: string;
  catalogSelections: CatalogSelectionEntry[];
  status: 'draft' | 'validated';
  lastReference: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface ShootConditions {
  siblings: SiblingOption;
  accessHours: string;
  notes: string;
}

export interface SchoolMessage {
  id: string;
  schoolId: string;
  schoolAuthorizedEmail: string;
  senderRole: 'school' | 'photographer';
  senderName: string;
  senderEmail: string;
  authorUid: string;
  body: string;
  messageType: 'chat' | 'validation_summary';
  createdAt?: Timestamp | null;
}

export interface InvisiblePdfDispatch {
  id: string;
  reference: string;
  schoolId: string;
  schoolName: string;
  authorUid: string;
  selectedDates: string[];
  backdropName: string;
  packagingName: string;
  packagingUnitCost: number;
  siblings: SiblingOption;
  accessHours: string;
  notes: string;
  catalogSummary: Array<{
    name: string;
    netPrice: number;
    schoolPrice: number;
    schoolProfit: number;
  }>;
  emailDispatched: boolean;
  createdAt?: Timestamp | null;
}
