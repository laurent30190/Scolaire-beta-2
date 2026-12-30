import type { Timestamp } from 'firebase/firestore';

export type StepNumber = 1 | 2 | 3 | 4 | 5;

export type SiblingOption = 'oui' | 'non';

export type SeasonId = 'automne' | 'hiver' | 'printemps';

export type SchoolZone = 'A' | 'B' | 'C';

export type AccountType = 'school' | 'partner';

export interface SeasonConfig {
  id: SeasonId;
  label: string;
  priceTierLabel: string;
  description: string;
  startMonthDay: string; // ex: "09-01"
  endMonthDay: string;   // ex: "12-20"
  multiplier: number;
  discountPercent?: number;
}

export interface SummerClosureConfig {
  label: string;
  startMonthDay: string; // "06-01"
  endMonthDay: string;   // "08-31"
}

export interface CustomBackdropGuide {
  enabled: boolean;
  title: string;
  subtitle: string;
  minWidthCm: string;
  minHeightCm: string;
  methodText: string;
  tipsText: string;
}

export interface MarginBreakdownConfig {
  taxPercent: number;
  productionCostPercent: number;
  note: string;
}

export interface ApePermissions {
  canViewDates: boolean;
  canEditDates: boolean;
  canViewPrices: boolean;
  canEditPrices: boolean;
  canViewMessages: boolean;
  canSendMessages: boolean;
  canValidateProject: boolean;
}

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
  imageUrl?: string;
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
  defaultSchoolZone?: SchoolZone;
  products: ProductConfigItem[];
  packagingOptions: PackagingOption[];
  backdrops: StudioBackdrop[];
  bookedDates: string[];
  seasons?: SeasonConfig[];
  summerClosure?: SummerClosureConfig;
  customBackdropGuide?: CustomBackdropGuide;
  marginBreakdown?: MarginBreakdownConfig;
  updatedAt?: Timestamp | null;
}

export interface PhotographerPrivateSettings {
  notificationEmail: string;
  googleCalendarId: string;
  googleCalendarUseDemo: boolean;
  googleAppsScriptUrl?: string;
  googleAppsScriptKey?: string;
  adminCode?: string;
  emailjsServiceId?: string;
  emailjsTemplateId?: string;
  emailjsPublicKey?: string;
  updatedAt?: Timestamp | null;
}

export interface AuthorizedSchool {
  id: string;
  accountType?: AccountType;
  schoolName: string;
  city: string;
  contactName: string;
  authorizedEmail: string;
  phone: string;
  classCount: string;
  studentCount: string;
  accessCode: string;
  customCodeHashKey?: string;
  active: boolean;
  schoolZone?: SchoolZone;
  apeEnabled?: boolean;
  apeCode?: string;
  apeEmail?: string;
  apePermissions?: ApePermissions;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface PartnerBookingDoc {
  id: string;
  partnerId: string;
  partnerName: string;
  schoolName: string;
  city: string;
  dates: string[];
  studentCount: string;
  classCount: string;
  groupPhotoSize: string;
  minPhotosPerStudent: string;
  siblings: SiblingOption;
  notes: string;
  confirmationStatus: 'pending' | 'confirmed';
  reference: string;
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
  confirmationStatus?: 'none' | 'pending' | 'confirmed';
  lastReference: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface CalendarHoldDoc {
  schoolId: string;
  dates: string[];
  status: 'pending' | 'confirmed';
  updatedAt?: Timestamp | null;
}

export interface ShootConditions {
  siblings: SiblingOption;
  accessHours: string;
  notes: string;
}

export interface MessageAttachment {
  name: string;
  type: string;
  size: number;
  dataUrl: string;
}

export interface SchoolMessage {
  id: string;
  schoolId: string;
  schoolAuthorizedEmail: string;
  senderRole: 'school' | 'photographer' | 'ape' | 'partner';
  senderName: string;
  senderEmail: string;
  authorUid: string;
  body: string;
  attachment?: MessageAttachment | null;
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
