import { signInAnonymously, type User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import {
  DEFAULT_APE_PERMISSIONS,
  DEFAULT_CUSTOM_BACKDROP_GUIDE,
  DEFAULT_MARGIN_BREAKDOWN,
  DEFAULT_PRIVATE_SETTINGS,
  DEFAULT_SEASONS,
  DEFAULT_STUDIO_SETTINGS,
  DEFAULT_SUMMER_CLOSURE,
} from '../config';
import { auth, db, handleFirestoreError, OperationType } from '../firebase';
import type {
  AccountType,
  ApePermissions,
  AuthorizedSchool,
  CalendarHoldDoc,
  CatalogSelectionEntry,
  ConfiguredProduct,
  InvisiblePdfDispatch,
  MessageAttachment,
  PackagingOption,
  PartnerBookingDoc,
  PhotographerPrivateSettings,
  SchoolMessage,
  SchoolProjectDoc,
  SchoolZone,
  ShootConditions,
  SiblingOption,
  StudioBackdrop,
  StudioCatalogSettings,
} from '../types';
import { formatEuro } from '../utils/formatters';
import {
  createCalendarEventViaAppsScript,
  deleteCalendarEventViaAppsScript,
  sendEmailViaEmailJS,
} from './emailService';

const UI_SESSION_KEY = 'scolaire_ui_session_v1';

export interface PersistedUiSession {
  mode: 'admin' | 'school' | 'ape' | 'partner';
  schoolId?: string;
}

export function savePersistedUiSession(session: PersistedUiSession): void {
  try {
    localStorage.setItem(UI_SESSION_KEY, JSON.stringify(session));
  } catch {
    // ignore
  }
}

export function loadPersistedUiSession(): PersistedUiSession | null {
  try {
    const raw = localStorage.getItem(UI_SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as PersistedUiSession;
    if (
      parsed?.mode === 'admin' ||
      parsed?.mode === 'school' ||
      parsed?.mode === 'ape' ||
      parsed?.mode === 'partner'
    ) {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

export function clearPersistedUiSession(): void {
  try {
    localStorage.removeItem(UI_SESSION_KEY);
  } catch {
    // ignore
  }
}

export function emailToKey(email: string): string {
  return email
    .trim()
    .toLowerCase()
    .replace(/@/g, '__at__')
    .replace(/\./g, '__dot__')
    .replace(/\+/g, '__plus__')
    .replace(/[^a-z0-9_-]/g, '_');
}

export function slugifyId(input: string): string {
  const base = input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  const suffix = Math.random().toString(36).slice(2, 7);
  return `${base || 'ecole'}-${suffix}`;
}

export function generateDocId(prefix: string): string {
  const rand =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 16)
      : `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
  return `${prefix}_${rand}`;
}

export async function sha256CodeKey(rawCode: string): Promise<string> {
  const normalized = rawCode.trim().toUpperCase();
  const data = new TextEncoder().encode(normalized);
  const digest = await crypto.subtle.digest('SHA-256', data);
  const hex = Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
  return `HASH_${hex}`;
}

export async function ensureAnonymousSession(): Promise<User> {
  if (auth.currentUser) return auth.currentUser;
  const cred = await signInAnonymously(auth);
  return cred.user;
}

export async function unlockPhotographerWithCode(code: string): Promise<string> {
  const user = await ensureAnonymousSession();
  const cleanCode = code.trim();
  if (!cleanCode) throw new Error('Veuillez saisir votre code.');
  try {
    await setDoc(doc(db, 'adminSessions', user.uid), {
      code: cleanCode,
      updatedAt: serverTimestamp(),
    });
    savePersistedUiSession({ mode: 'admin' });
    return 'admin-unlocked';
  } catch {
    throw new Error('Code de configuration incorrect.');
  }
}

export async function verifyExistingAdminSession(): Promise<boolean> {
  try {
    const user = auth.currentUser;
    if (!user) return false;
    await getDoc(doc(db, 'settings', 'private'));
    return true;
  } catch {
    return false;
  }
}

export async function loginWithUniqueAccessCode(code: string): Promise<{
  school: AuthorizedSchool;
  role: 'school' | 'ape' | 'partner';
}> {
  const user = await ensureAnonymousSession();
  const codeKeyPlain = code.trim().toUpperCase();
  if (!codeKeyPlain) throw new Error('Veuillez saisir votre code d’accès.');

  let matchedKey = codeKeyPlain;
  let codeSnap = await getDoc(doc(db, 'accessCodes', codeKeyPlain));

  if (!codeSnap.exists()) {
    const hashKey = await sha256CodeKey(code);
    const hashSnap = await getDoc(doc(db, 'accessCodes', hashKey));
    if (hashSnap.exists()) {
      codeSnap = hashSnap;
      matchedKey = hashKey;
    }
  }

  if (!codeSnap.exists()) {
    throw new Error('Code inconnu. Vérifiez le code remis par votre photographe.');
  }

  const codeData = codeSnap.data() as {
    schoolId: string;
    role: 'school' | 'ape' | 'partner';
    active: boolean;
  };
  if (!codeData.active) throw new Error('Cet accès est actuellement suspendu.');

  await setDoc(doc(db, 'schoolSessions', user.uid), {
    codeKey: matchedKey,
    schoolId: codeData.schoolId,
    role: codeData.role,
    updatedAt: serverTimestamp(),
  });

  const schoolSnap = await getDoc(doc(db, 'schools', codeData.schoolId));
  if (!schoolSnap.exists()) throw new Error('Compte introuvable.');

  const school = { id: schoolSnap.id, ...(schoolSnap.data() as Omit<AuthorizedSchool, 'id'>) };
  if (!school.active) throw new Error('Cet accès est actuellement suspendu.');

  const resolvedRole: 'school' | 'ape' | 'partner' =
    school.accountType === 'partner' || codeData.role === 'partner'
      ? 'partner'
      : codeData.role === 'ape'
      ? 'ape'
      : 'school';

  if (resolvedRole === 'ape' && !school.apeEnabled) {
    throw new Error('Le compte APE n’est pas activé pour cette école.');
  }

  savePersistedUiSession({ mode: resolvedRole, schoolId: school.id });
  return { school, role: resolvedRole };
}

export async function changeSchoolOwnAccessCode(
  school: AuthorizedSchool,
  newCodeRaw: string
): Promise<string> {
  const cleanNew = newCodeRaw.trim();
  if (cleanNew.length < 4 || cleanNew.length > 32) {
    throw new Error('Votre nouveau code doit contenir entre 4 et 32 caractères.');
  }

  const user = await ensureAnonymousSession();
  const newHashKey = await sha256CodeKey(cleanNew);
  const plainUpper = cleanNew.toUpperCase();

  const existingHashSnap = await getDoc(doc(db, 'accessCodes', newHashKey));
  if (existingHashSnap.exists()) {
    const existingData = existingHashSnap.data() as { schoolId?: string };
    if (existingData.schoolId && existingData.schoolId !== school.id) {
      throw new Error('Ce code est déjà utilisé ou trop simple. Veuillez en choisir un autre.');
    }
  }

  const existingPlainSnap = await getDoc(doc(db, 'accessCodes', plainUpper));
  if (existingPlainSnap.exists()) {
    const existingData = existingPlainSnap.data() as { schoolId?: string };
    if (existingData.schoolId && existingData.schoolId !== school.id) {
      throw new Error('Ce code est déjà utilisé ou trop simple. Veuillez en choisir un autre.');
    }
  }

  await setDoc(doc(db, 'accessCodes', newHashKey), {
    schoolId: school.id,
    role: 'school',
    active: true,
    updatedAt: serverTimestamp(),
  });

  await setDoc(doc(db, 'schoolSessions', user.uid), {
    codeKey: newHashKey,
    schoolId: school.id,
    role: 'school',
    updatedAt: serverTimestamp(),
  });

  if (school.accessCode && school.accessCode !== 'CONFIDENTIEL') {
    const oldPlain = school.accessCode.trim().toUpperCase();
    if (oldPlain !== newHashKey) {
      try {
        await deleteDoc(doc(db, 'accessCodes', oldPlain));
      } catch {}
    }
  }
  if (school.customCodeHashKey && school.customCodeHashKey !== newHashKey) {
    try {
      await deleteDoc(doc(db, 'accessCodes', school.customCodeHashKey));
    } catch {}
  }

  await updateDoc(doc(db, 'schools', school.id), {
    accessCode: 'CONFIDENTIEL',
    customCodeHashKey: newHashKey,
    updatedAt: serverTimestamp(),
  });

  return newHashKey;
}

export async function fetchAuthorizedSchoolById(schoolId: string): Promise<AuthorizedSchool | null> {
  try {
    const snap = await getDoc(doc(db, 'schools', schoolId));
    if (!snap.exists()) return null;
    const school = { id: snap.id, ...(snap.data() as Omit<AuthorizedSchool, 'id'>) };
    return school.active ? school : null;
  } catch {
    return null;
  }
}

export async function clearSessionsOnLogout(): Promise<void> {
  clearPersistedUiSession();
  const user = auth.currentUser;
  if (!user) return;
  try {
    await deleteDoc(doc(db, 'schoolSessions', user.uid));
  } catch {}
  try {
    await deleteDoc(doc(db, 'adminSessions', user.uid));
  } catch {}
}

// ============================================================================
// 1. STUDIO, PRIVATE SETTINGS & PRODUCT IMAGES
// ============================================================================
export async function ensureStudioSettingsSeeded(): Promise<void> {
  try {
    const studioRef = doc(db, 'settings', 'studio');
    if (!(await getDoc(studioRef)).exists()) {
      await setDoc(studioRef, { ...DEFAULT_STUDIO_SETTINGS, updatedAt: serverTimestamp() });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'settings/studio');
  }
  try {
    const privateRef = doc(db, 'settings', 'private');
    if (!(await getDoc(privateRef)).exists()) {
      await setDoc(privateRef, { ...DEFAULT_PRIVATE_SETTINGS, updatedAt: serverTimestamp() });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'settings/private');
  }
}

export function subscribeToStudioSettings(onData: (settings: StudioCatalogSettings) => void): Unsubscribe {
  return onSnapshot(
    doc(db, 'settings', 'studio'),
    (snap) => {
      if (snap.exists()) {
        const data = snap.data() as Partial<StudioCatalogSettings>;
        onData({
          brandName: data.brandName || DEFAULT_STUDIO_SETTINGS.brandName,
          studioSubtitle: data.studioSubtitle ?? DEFAULT_STUDIO_SETTINGS.studioSubtitle,
          contactPhone: data.contactPhone ?? DEFAULT_STUDIO_SETTINGS.contactPhone,
          defaultNetRatio:
            typeof data.defaultNetRatio === 'number'
              ? data.defaultNetRatio
              : DEFAULT_STUDIO_SETTINGS.defaultNetRatio,
          defaultSchoolZone: data.defaultSchoolZone ?? 'C',
          products: Array.isArray(data.products) ? data.products : DEFAULT_STUDIO_SETTINGS.products,
          packagingOptions: Array.isArray(data.packagingOptions)
            ? data.packagingOptions
            : DEFAULT_STUDIO_SETTINGS.packagingOptions,
          backdrops: Array.isArray(data.backdrops) ? data.backdrops : DEFAULT_STUDIO_SETTINGS.backdrops,
          bookedDates: Array.isArray(data.bookedDates) ? data.bookedDates : [],
          seasons: Array.isArray(data.seasons) && data.seasons.length === 3 ? data.seasons : DEFAULT_SEASONS,
          summerClosure: data.summerClosure ?? DEFAULT_SUMMER_CLOSURE,
          customBackdropGuide: data.customBackdropGuide ?? DEFAULT_CUSTOM_BACKDROP_GUIDE,
          marginBreakdown: data.marginBreakdown ?? DEFAULT_MARGIN_BREAKDOWN,
          updatedAt: data.updatedAt ?? null,
        });
      } else {
        onData(DEFAULT_STUDIO_SETTINGS);
      }
    },
    () => onData(DEFAULT_STUDIO_SETTINGS)
  );
}

export async function saveStudioSettings(settings: Omit<StudioCatalogSettings, 'updatedAt'>): Promise<void> {
  try {
    await setDoc(doc(db, 'settings', 'studio'), {
      brandName: settings.brandName.trim().slice(0, 100) || DEFAULT_STUDIO_SETTINGS.brandName,
      studioSubtitle: settings.studioSubtitle.trim().slice(0, 160),
      contactPhone: settings.contactPhone.trim().slice(0, 40),
      defaultNetRatio: Math.min(1, Math.max(0.05, Number(settings.defaultNetRatio) || 0.6)),
      defaultSchoolZone: settings.defaultSchoolZone ?? 'C',
      products: settings.products.slice(0, 100).map(({ imageUrl: _img, ...rest }) => rest),
      packagingOptions: settings.packagingOptions.slice(0, 30),
      backdrops: settings.backdrops.slice(0, 30).map((b) => {
        const trimmedUrl = (b.imageUrl || '').trim();
        const safeUrl =
          trimmedUrl.startsWith('/') ||
          trimmedUrl.startsWith('https://') ||
          trimmedUrl.startsWith('http://') ||
          trimmedUrl.startsWith('data:image/')
            ? trimmedUrl
            : '';
        return { ...b, imageUrl: safeUrl };
      }),
      bookedDates: settings.bookedDates.slice(0, 400),
      seasons: settings.seasons ?? DEFAULT_SEASONS,
      summerClosure: settings.summerClosure ?? DEFAULT_SUMMER_CLOSURE,
      customBackdropGuide: settings.customBackdropGuide ?? DEFAULT_CUSTOM_BACKDROP_GUIDE,
      marginBreakdown: settings.marginBreakdown ?? DEFAULT_MARGIN_BREAKDOWN,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'settings/studio');
  }
}

export function subscribeToProductImages(onData: (imagesMap: Record<string, string>) => void): Unsubscribe {
  return onSnapshot(
    collection(db, 'productImages'),
    (snap) => {
      const map: Record<string, string> = {};
      snap.docs.forEach((d) => {
        const data = d.data() as { imageUrl?: string };
        if (typeof data.imageUrl === 'string' && data.imageUrl.trim()) map[d.id] = data.imageUrl;
      });
      onData(map);
    },
    () => onData({})
  );
}

export async function saveProductImage(productId: string, imageUrl: string): Promise<void> {
  const trimmed = (imageUrl || '').trim();
  const safeUrl =
    trimmed.startsWith('/') ||
    trimmed.startsWith('https://') ||
    trimmed.startsWith('http://') ||
    trimmed.startsWith('data:image/')
      ? trimmed
      : '';
  const ref = doc(db, 'productImages', productId);
  try {
    if (!safeUrl) await deleteDoc(ref);
    else await setDoc(ref, { imageUrl: safeUrl, updatedAt: serverTimestamp() });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `productImages/${productId}`);
  }
}

export function subscribeToPrivateSettings(onData: (settings: PhotographerPrivateSettings) => void): Unsubscribe {
  return onSnapshot(
    doc(db, 'settings', 'private'),
    (snap) => {
      if (snap.exists()) {
        const data = snap.data() as Partial<PhotographerPrivateSettings>;
        onData({
          notificationEmail: data.notificationEmail ?? 'lsphotopro30@gmail.com',
          googleCalendarId: data.googleCalendarId ?? '',
          googleCalendarUseDemo:
            typeof data.googleCalendarUseDemo === 'boolean' ? data.googleCalendarUseDemo : true,
          googleAppsScriptUrl: data.googleAppsScriptUrl ?? '',
          googleAppsScriptKey: data.googleAppsScriptKey || 'Lauser-Cal-2030',
          adminCode: data.adminCode || 'Lauser-2030',
          emailjsServiceId: data.emailjsServiceId ?? '',
          emailjsTemplateId: data.emailjsTemplateId ?? '',
          emailjsPublicKey: data.emailjsPublicKey ?? '',
          updatedAt: data.updatedAt ?? null,
        });
      } else {
        onData(DEFAULT_PRIVATE_SETTINGS);
      }
    },
    () => onData(DEFAULT_PRIVATE_SETTINGS)
  );
}

export async function savePrivateSettings(
  settings: Omit<PhotographerPrivateSettings, 'updatedAt'>,
  _adminSessionToken?: string | null
): Promise<void> {
  const cleanEmail = settings.notificationEmail.trim().slice(0, 160);
  const googleAppsScriptUrl = (settings.googleAppsScriptUrl || '').trim();
  const googleAppsScriptKey = (settings.googleAppsScriptKey || 'Lauser-Cal-2030').trim();
  const emailjsServiceId = (settings.emailjsServiceId || '').trim();
  const emailjsTemplateId = (settings.emailjsTemplateId || '').trim();
  const emailjsPublicKey = (settings.emailjsPublicKey || '').trim();
  const adminCode = (settings.adminCode || 'Lauser-2030').trim();

  try {
    await setDoc(doc(db, 'settings', 'private'), {
      notificationEmail: cleanEmail,
      googleCalendarId: settings.googleCalendarId.trim().slice(0, 200),
      googleCalendarUseDemo: Boolean(settings.googleCalendarUseDemo),
      googleAppsScriptUrl,
      googleAppsScriptKey,
      adminCode,
      emailjsServiceId,
      emailjsTemplateId,
      emailjsPublicKey,
      updatedAt: serverTimestamp(),
    });

    await setDoc(doc(db, 'settings', 'emailConfig'), {
      notificationEmail: cleanEmail,
      googleAppsScriptUrl,
      googleAppsScriptKey,
      emailjsServiceId,
      emailjsTemplateId,
      emailjsPublicKey,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'settings/private');
  }
}

async function getEmailRuntimeConfig() {
  try {
    const snap = await getDoc(doc(db, 'settings', 'emailConfig'));
    if (snap.exists()) {
      const d = snap.data() as Record<string, string>;
      return {
        notificationEmail: d.notificationEmail || 'lsphotopro30@gmail.com',
        googleAppsScriptUrl: d.googleAppsScriptUrl || '',
        googleAppsScriptKey: d.googleAppsScriptKey || 'Lauser-Cal-2030',
        serviceId: d.emailjsServiceId || '',
        templateId: d.emailjsTemplateId || '',
        publicKey: d.emailjsPublicKey || '',
      };
    }
  } catch {}
  return {
    notificationEmail: 'lsphotopro30@gmail.com',
    googleAppsScriptUrl: '',
    googleAppsScriptKey: 'Lauser-Cal-2030',
    serviceId: '',
    templateId: '',
    publicKey: '',
  };
}

// ============================================================================
// 2. CALENDAR HOLDS (BLEU = EN ATTENTE, ROUGE = CONFIRMÉ)
// ============================================================================
export function subscribeToCalendarHolds(
  onData: (data: {
    pendingDates: string[];
    confirmedDates: string[];
    holdsBySchool: Record<string, CalendarHoldDoc>;
  }) => void
): Unsubscribe {
  return onSnapshot(
    collection(db, 'calendarHolds'),
    (snap) => {
      const pendingSet = new Set<string>();
      const confirmedSet = new Set<string>();
      const holdsBySchool: Record<string, CalendarHoldDoc> = {};

      snap.docs.forEach((d) => {
        const docData = d.data() as Partial<CalendarHoldDoc>;
        const dates = Array.isArray(docData.dates) ? docData.dates : [];
        const status = docData.status === 'confirmed' ? 'confirmed' : 'pending';
        holdsBySchool[d.id] = {
          schoolId: docData.schoolId || d.id,
          dates,
          status,
          updatedAt: docData.updatedAt ?? null,
        };
        dates.forEach((iso) => {
          if (status === 'confirmed') confirmedSet.add(iso);
          else pendingSet.add(iso);
        });
      });

      onData({
        pendingDates: Array.from(pendingSet),
        confirmedDates: Array.from(confirmedSet),
        holdsBySchool,
      });
    },
    () => onData({ pendingDates: [], confirmedDates: [], holdsBySchool: {} })
  );
}

export function subscribeToAllProjects(
  onData: (projectsMap: Record<string, SchoolProjectDoc>) => void
): Unsubscribe {
  return onSnapshot(
    collection(db, 'projects'),
    (snap) => {
      const map: Record<string, SchoolProjectDoc> = {};
      snap.docs.forEach((d) => {
        map[d.id] = d.data() as SchoolProjectDoc;
      });
      onData(map);
    },
    () => onData({})
  );
}

export async function confirmSchoolShootBooking(params: {
  school: AuthorizedSchool;
  dates: string[];
  brandName: string;
}): Promise<{ calendarCreated: boolean; emailSent: boolean }> {
  const { school, dates, brandName } = params;

  await setDoc(doc(db, 'calendarHolds', school.id), {
    schoolId: school.id,
    dates,
    status: 'confirmed',
    updatedAt: serverTimestamp(),
  });

  try {
    await updateDoc(doc(db, 'projects', school.id), {
      confirmationStatus: 'confirmed',
      updatedAt: serverTimestamp(),
    });
  } catch {}

  const cfg = await getEmailRuntimeConfig();
  const calendarCreated = await createCalendarEventViaAppsScript(
    { googleAppsScriptUrl: cfg.googleAppsScriptUrl, googleAppsScriptKey: cfg.googleAppsScriptKey },
    {
      title: `Photo scolaire — ${school.schoolName}`,
      dates,
      description: [
        `Établissement : ${school.schoolName} (${school.city})`,
        `Contact : ${school.contactName} · ${school.authorizedEmail} · ${school.phone}`,
      ].join('\n'),
    }
  );

  await sendImmutableMessage({
    school,
    senderRole: 'photographer',
    senderName: brandName,
    body: `Bonne nouvelle ! La prise de vue (${school.schoolName}) est officiellement confirmée pour le(s) : ${dates.join(', ')}.`,
    messageType: 'chat',
  });

  return { calendarCreated, emailSent: Boolean(cfg.googleAppsScriptUrl || cfg.serviceId) };
}

export async function releaseSchoolShootBooking(params: {
  school: AuthorizedSchool;
  dates: string[];
  brandName: string;
}): Promise<{ calendarDeleted: boolean }> {
  const { school, dates, brandName } = params;
  try {
    await deleteDoc(doc(db, 'calendarHolds', school.id));
  } catch {}
  try {
    await updateDoc(doc(db, 'projects', school.id), {
      status: 'draft',
      confirmationStatus: 'none',
      updatedAt: serverTimestamp(),
    });
  } catch {}

  const cfg = await getEmailRuntimeConfig();
  const calendarDeleted = await deleteCalendarEventViaAppsScript(
    { googleAppsScriptUrl: cfg.googleAppsScriptUrl, googleAppsScriptKey: cfg.googleAppsScriptKey },
    {
      title: `Photo scolaire — ${school.schoolName}`,
      schoolName: school.schoolName,
      dates,
    }
  );

  if (dates.length > 0) {
    await sendImmutableMessage({
      school,
      senderRole: 'photographer',
      senderName: brandName,
      body: `Les dates demandées (${dates.join(', ')}) ne sont malheureusement pas disponibles. Merci d'en sélectionner de nouvelles sur le calendrier.`,
      messageType: 'chat',
    });
  }

  return { calendarDeleted };
}

// ============================================================================
// 2b. RÉSERVATIONS MULTIPLES DES PARTENAIRES PRO (partnerBookings)
// ============================================================================
export function subscribeToPartnerBookings(
  partnerId: string,
  onData: (bookings: PartnerBookingDoc[]) => void
): Unsubscribe {
  const q = query(collection(db, 'partnerBookings'), where('partnerId', '==', partnerId));
  return onSnapshot(
    q,
    (snap) => {
      const list: PartnerBookingDoc[] = snap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<PartnerBookingDoc, 'id'>),
      }));
      list.sort((a, b) => (a.dates[0] || '').localeCompare(b.dates[0] || ''));
      onData(list);
    },
    () => onData([])
  );
}

export function subscribeToAllPartnerBookings(
  onData: (bookings: PartnerBookingDoc[]) => void
): Unsubscribe {
  return onSnapshot(
    collection(db, 'partnerBookings'),
    (snap) => {
      const list: PartnerBookingDoc[] = snap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<PartnerBookingDoc, 'id'>),
      }));
      list.sort((a, b) => {
        if (a.confirmationStatus !== b.confirmationStatus) {
          return a.confirmationStatus === 'pending' ? -1 : 1;
        }
        return (a.dates[0] || '').localeCompare(b.dates[0] || '');
      });
      onData(list);
    },
    () => onData([])
  );
}

export async function savePartnerBooking(params: {
  partner: AuthorizedSchool;
  existingId?: string;
  existingReference?: string;
  schoolName: string;
  city: string;
  dates: string[];
  studentCount: string;
  classCount: string;
  groupPhotoSize: string;
  minPhotosPerStudent: string;
  siblings: SiblingOption;
  notes: string;
}): Promise<{ id: string; reference: string }> {
  await ensureAnonymousSession();
  const yearShort = String(new Date().getFullYear()).slice(-2);
  const bookingId = params.existingId || generateDocId('pbk');
  const reference =
    params.existingReference || `PRO-${yearShort}-${Math.floor(10000 + Math.random() * 90000)}`;
  const cleanDates = [...params.dates].sort().slice(0, 30);
  const cleanSchoolName = params.schoolName.trim().slice(0, 150) || 'École à préciser';

  const payload = {
    partnerId: params.partner.id,
    partnerName: params.partner.schoolName,
    schoolName: cleanSchoolName,
    city: params.city.trim().slice(0, 100),
    dates: cleanDates,
    studentCount: params.studentCount.trim().slice(0, 20),
    classCount: params.classCount.trim().slice(0, 20),
    groupPhotoSize: params.groupPhotoSize.trim().slice(0, 40),
    minPhotosPerStudent: params.minPhotosPerStudent.trim().slice(0, 20),
    siblings: params.siblings,
    notes: params.notes.trim().slice(0, 2000),
    confirmationStatus: 'pending' as const,
    reference,
    updatedAt: serverTimestamp(),
  };

  const ref = doc(db, 'partnerBookings', bookingId);
  try {
    if (params.existingId) {
      await updateDoc(ref, payload);
    } else {
      await setDoc(ref, {
        ...payload,
        createdAt: serverTimestamp(),
      });
    }
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    throw new Error(`Erreur enregistrement dossier (partnerBookings) : ${msg}`);
  }

  try {
    await setDoc(doc(db, 'calendarHolds', bookingId), {
      schoolId: params.partner.id,
      dates: cleanDates,
      status: 'pending',
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    throw new Error(`Erreur blocage calendrier (calendarHolds) : ${msg}`);
  }

  const summaryLines = [
    `Pré-réservation Partenaire Pro (${reference}) — En attente de confirmation`,
    `École proposée : ${cleanSchoolName}${payload.city ? ` (${payload.city})` : ''}`,
    `Date(s) : ${cleanDates.join(', ')}`,
    `Effectif : ${payload.classCount || '-'} classes · ${payload.studentCount || '-'} élèves`,
    `Groupe : ${payload.groupPhotoSize} · Min. photos/élève : ${payload.minPhotosPerStudent} · Fratries : ${payload.siblings === 'oui' ? 'Oui' : 'Non'}`,
    payload.notes ? `Particularités : ${payload.notes}` : '',
  ].filter(Boolean);

  try {
    await sendImmutableMessage({
      school: params.partner,
      senderRole: 'partner',
      senderName: params.partner.contactName || params.partner.schoolName,
      body: summaryLines.join('\n'),
      messageType: 'validation_summary',
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    throw new Error(`Erreur trace messagerie : ${msg}`);
  }

  const emailCfg = await getEmailRuntimeConfig();
  await sendEmailViaEmailJS(emailCfg, {
    toEmail: emailCfg.notificationEmail || 'lsphotopro30@gmail.com',
    subject: `[PARTENAIRE PRO - À CONFIRMER] ${cleanSchoolName} (${cleanDates.join(', ')})`,
    message: [
      `NOUVELLE PRÉ-RÉSERVATION EN SOUS-TRAITANCE`,
      `Partenaire : ${params.partner.schoolName} (${params.partner.contactName} · ${params.partner.authorizedEmail})`,
      '',
      ...summaryLines,
      '',
      `Connectez-vous à votre Espace Photographe -> Écoles, APE & Partenaires pour confirmer ou libérer la date.`,
    ].join('\n'),
    replyTo: params.partner.authorizedEmail,
  });

  return { id: bookingId, reference };
}

export async function updatePartnerBookingDetails(
  bookingId: string,
  updates: {
    schoolName: string;
    city: string;
    classCount: string;
    studentCount: string;
    groupPhotoSize: string;
    minPhotosPerStudent: string;
    siblings: SiblingOption;
    notes: string;
  }
): Promise<void> {
  await updateDoc(doc(db, 'partnerBookings', bookingId), {
    schoolName: updates.schoolName.trim().slice(0, 150) || 'École à préciser',
    city: updates.city.trim().slice(0, 100),
    classCount: updates.classCount.trim().slice(0, 20),
    studentCount: updates.studentCount.trim().slice(0, 20),
    groupPhotoSize: updates.groupPhotoSize.trim().slice(0, 40),
    minPhotosPerStudent: updates.minPhotosPerStudent.trim().slice(0, 20),
    siblings: updates.siblings,
    notes: updates.notes.trim().slice(0, 2000),
    updatedAt: serverTimestamp(),
  });
}

export async function deletePartnerBooking(booking: PartnerBookingDoc): Promise<void> {
  await deleteDoc(doc(db, 'partnerBookings', booking.id));
  try {
    await deleteDoc(doc(db, 'calendarHolds', booking.id));
  } catch {}
}

export async function confirmPartnerBooking(params: {
  booking: PartnerBookingDoc;
  partner: AuthorizedSchool;
  brandName: string;
}): Promise<{ calendarCreated: boolean }> {
  const { booking, partner, brandName } = params;

  await updateDoc(doc(db, 'partnerBookings', booking.id), {
    confirmationStatus: 'confirmed',
    updatedAt: serverTimestamp(),
  });

  await setDoc(doc(db, 'calendarHolds', booking.id), {
    schoolId: partner.id,
    dates: booking.dates,
    status: 'confirmed',
    updatedAt: serverTimestamp(),
  });

  const cfg = await getEmailRuntimeConfig();
  const calendarCreated = await createCalendarEventViaAppsScript(
    { googleAppsScriptUrl: cfg.googleAppsScriptUrl, googleAppsScriptKey: cfg.googleAppsScriptKey },
    {
      title: `Sous-traitance — ${booking.schoolName} (${partner.schoolName})`,
      dates: booking.dates,
      description: [
        `Partenaire : ${partner.schoolName} (${partner.contactName} · ${partner.phone})`,
        `École : ${booking.schoolName} (${booking.city})`,
        `Classes : ${booking.classCount || '-'} | Élèves : ${booking.studentCount || '-'}`,
        `Groupe : ${booking.groupPhotoSize} | Min. photos/élève : ${booking.minPhotosPerStudent} | Fratries : ${booking.siblings}`,
        booking.notes ? `Particularités : ${booking.notes}` : '',
      ]
        .filter(Boolean)
        .join('\n'),
    }
  );

  await sendImmutableMessage({
    school: partner,
    senderRole: 'photographer',
    senderName: brandName,
    body: `Confirmation : la séance pour « ${booking.schoolName} » le ${booking.dates.join(', ')} (Réf. ${booking.reference}) est officiellement confirmée !`,
    messageType: 'chat',
  });

  return { calendarCreated };
}

export async function releasePartnerBooking(params: {
  booking: PartnerBookingDoc;
  partner: AuthorizedSchool;
  brandName: string;
}): Promise<{ calendarDeleted: boolean }> {
  const { booking, partner, brandName } = params;
  await deletePartnerBooking(booking);

  const cfg = await getEmailRuntimeConfig();
  const calendarDeleted = await deleteCalendarEventViaAppsScript(
    { googleAppsScriptUrl: cfg.googleAppsScriptUrl, googleAppsScriptKey: cfg.googleAppsScriptKey },
    {
      title: `Sous-traitance — ${booking.schoolName} (${partner.schoolName})`,
      schoolName: booking.schoolName,
      dates: booking.dates,
    }
  );

  await sendImmutableMessage({
    school: partner,
    senderRole: 'photographer',
    senderName: brandName,
    body: `Les dates demandées (${booking.dates.join(', ')}) pour « ${booking.schoolName} » ne sont plus disponibles. Elles ont été libérées.`,
    messageType: 'chat',
  });

  return { calendarDeleted };
}

// ============================================================================
// 3. AUTHORIZED SCHOOLS & PARTNERS MANAGEMENT
// ============================================================================
async function assertAccessCodeAvailable(
  rawCode: string,
  excludeSchoolId?: string
): Promise<void> {
  const plain = rawCode.trim().toUpperCase();
  if (!plain || plain === 'CONFIDENTIEL') return;

  const plainSnap = await getDoc(doc(db, 'accessCodes', plain));
  if (plainSnap.exists()) {
    const data = plainSnap.data() as { schoolId?: string };
    if (data.schoolId && data.schoolId !== excludeSchoolId) {
      throw new Error(`Le code « ${plain} » est déjà attribué à un autre compte.`);
    }
  }

  const hashKey = await sha256CodeKey(plain);
  const hashSnap = await getDoc(doc(db, 'accessCodes', hashKey));
  if (hashSnap.exists()) {
    const data = hashSnap.data() as { schoolId?: string };
    if (data.schoolId && data.schoolId !== excludeSchoolId) {
      throw new Error(`Le code « ${plain} » est déjà utilisé par un autre compte.`);
    }
  }
}

export function subscribeToAllSchools(onData: (schools: AuthorizedSchool[]) => void): Unsubscribe {
  const q = query(collection(db, 'schools'), orderBy('schoolName', 'asc'));
  return onSnapshot(
    q,
    (snap) => {
      onData(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AuthorizedSchool, 'id'>) })));
    },
    (error) => handleFirestoreError(error, OperationType.LIST, 'schools')
  );
}

export async function findAuthorizedSchoolsForEmail(email: string): Promise<AuthorizedSchool[]> {
  const normalized = email.trim().toLowerCase();
  try {
    const q = query(
      collection(db, 'schools'),
      where('authorizedEmail', '==', normalized),
      where('active', '==', true)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AuthorizedSchool, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'schools');
  }
}

export async function createAuthorizedSchool(input: {
  accountType?: AccountType;
  schoolName: string;
  city: string;
  contactName: string;
  authorizedEmail: string;
  phone: string;
  classCount: string;
  studentCount: string;
  accessCode: string;
  active: boolean;
  schoolZone?: SchoolZone;
  apeEnabled?: boolean;
  apeCode?: string;
  apeEmail?: string;
  apePermissions?: ApePermissions;
}): Promise<string> {
  const accountType: AccountType = input.accountType === 'partner' ? 'partner' : 'school';
  const schoolId = slugifyId(input.schoolName);
  const normalizedEmail = input.authorizedEmail.trim().toLowerCase().slice(0, 160);
  const accessCode = input.accessCode.trim().toUpperCase().slice(0, 40);
  const apeEnabled = accountType === 'school' && Boolean(input.apeEnabled);
  const apeCode = apeEnabled && input.apeCode ? input.apeCode.trim().toUpperCase().slice(0, 40) : '';

  if (accessCode) await assertAccessCodeAvailable(accessCode);
  if (apeEnabled && apeCode && apeCode !== accessCode) {
    await assertAccessCodeAvailable(apeCode);
  }

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'schools', schoolId), {
      accountType,
      schoolName: input.schoolName.trim().slice(0, 150),
      city: input.city.trim().slice(0, 100),
      contactName: input.contactName.trim().slice(0, 120),
      authorizedEmail: normalizedEmail,
      phone: input.phone.trim().slice(0, 40),
      classCount: input.classCount.trim().slice(0, 20),
      studentCount: input.studentCount.trim().slice(0, 20),
      accessCode,
      customCodeHashKey: '',
      active: Boolean(input.active),
      schoolZone: input.schoolZone ?? 'C',
      apeEnabled,
      apeCode,
      apeEmail: (input.apeEmail || '').trim().toLowerCase().slice(0, 160),
      apePermissions: input.apePermissions ?? DEFAULT_APE_PERMISSIONS,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    if (accessCode) {
      batch.set(doc(db, 'accessCodes', accessCode), {
        schoolId,
        role: accountType === 'partner' ? 'partner' : 'school',
        active: Boolean(input.active),
        updatedAt: serverTimestamp(),
      });
    }
    if (apeEnabled && apeCode && apeCode !== accessCode) {
      batch.set(doc(db, 'accessCodes', apeCode), {
        schoolId,
        role: 'ape',
        active: Boolean(input.active),
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
    return schoolId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `schools/${schoolId}`);
  }
}

export async function updateAuthorizedSchool(
  school: AuthorizedSchool,
  previousSchoolOrEmail: AuthorizedSchool | string
): Promise<void> {
  const accountType: AccountType = school.accountType === 'partner' ? 'partner' : 'school';
  const normalizedEmail = school.authorizedEmail.trim().toLowerCase().slice(0, 160);
  const prevSchool = typeof previousSchoolOrEmail === 'string' ? null : previousSchoolOrEmail;
  const rawCode = school.accessCode.trim();
  const isKeepingConfidential = rawCode === 'CONFIDENTIEL' && Boolean(school.customCodeHashKey);
  const accessCode = isKeepingConfidential ? 'CONFIDENTIEL' : rawCode.toUpperCase().slice(0, 40);
  const apeEnabled = accountType === 'school' && Boolean(school.apeEnabled);
  const apeCode = apeEnabled && school.apeCode ? school.apeCode.trim().toUpperCase().slice(0, 40) : '';

  if (!isKeepingConfidential && accessCode) {
    await assertAccessCodeAvailable(accessCode, school.id);
  }
  if (apeEnabled && apeCode && apeCode !== accessCode) {
    await assertAccessCodeAvailable(apeCode, school.id);
  }

  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'schools', school.id), {
      accountType,
      schoolName: school.schoolName.trim().slice(0, 150),
      city: school.city.trim().slice(0, 100),
      contactName: school.contactName.trim().slice(0, 120),
      authorizedEmail: normalizedEmail,
      phone: school.phone.trim().slice(0, 40),
      classCount: school.classCount.trim().slice(0, 20),
      studentCount: school.studentCount.trim().slice(0, 20),
      accessCode,
      customCodeHashKey: isKeepingConfidential ? school.customCodeHashKey : '',
      active: Boolean(school.active),
      schoolZone: school.schoolZone ?? 'C',
      apeEnabled,
      apeCode,
      apeEmail: (school.apeEmail || '').trim().toLowerCase().slice(0, 160),
      apePermissions: school.apePermissions ?? DEFAULT_APE_PERMISSIONS,
      updatedAt: serverTimestamp(),
    });

    if (!isKeepingConfidential) {
      if (
        prevSchool?.accessCode &&
        prevSchool.accessCode !== 'CONFIDENTIEL' &&
        prevSchool.accessCode.toUpperCase() !== accessCode
      ) {
        batch.delete(doc(db, 'accessCodes', prevSchool.accessCode.toUpperCase()));
      }
      if (prevSchool?.customCodeHashKey) {
        batch.delete(doc(db, 'accessCodes', prevSchool.customCodeHashKey));
      }
      if (accessCode) {
        batch.set(doc(db, 'accessCodes', accessCode), {
          schoolId: school.id,
          role: accountType === 'partner' ? 'partner' : 'school',
          active: Boolean(school.active),
          updatedAt: serverTimestamp(),
        });
      }
    } else if (school.customCodeHashKey) {
      batch.set(doc(db, 'accessCodes', school.customCodeHashKey), {
        schoolId: school.id,
        role: accountType === 'partner' ? 'partner' : 'school',
        active: Boolean(school.active),
        updatedAt: serverTimestamp(),
      });
    }

    if (prevSchool?.apeCode && prevSchool.apeCode.toUpperCase() !== apeCode) {
      batch.delete(doc(db, 'accessCodes', prevSchool.apeCode.toUpperCase()));
    }
    if (apeEnabled && apeCode && apeCode !== accessCode) {
      batch.set(doc(db, 'accessCodes', apeCode), {
        schoolId: school.id,
        role: 'ape',
        active: Boolean(school.active),
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `schools/${school.id}`);
  }
}

export async function deleteAuthorizedSchool(school: AuthorizedSchool): Promise<void> {
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'schools', school.id));
    batch.delete(doc(db, 'calendarHolds', school.id));
    if (school.accessCode && school.accessCode !== 'CONFIDENTIEL') {
      batch.delete(doc(db, 'accessCodes', school.accessCode.trim().toUpperCase()));
    }
    if (school.customCodeHashKey) {
      batch.delete(doc(db, 'accessCodes', school.customCodeHashKey));
    }
    if (school.apeCode) {
      batch.delete(doc(db, 'accessCodes', school.apeCode.trim().toUpperCase()));
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `schools/${school.id}`);
  }
}

// ============================================================================
// 4. SCHOOL PROJECT STATE
// ============================================================================
export async function loadSchoolProject(schoolId: string): Promise<SchoolProjectDoc | null> {
  try {
    const snap = await getDoc(doc(db, 'projects', schoolId));
    return snap.exists() ? (snap.data() as SchoolProjectDoc) : null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `projects/${schoolId}`);
  }
}

export async function saveSchoolProject(params: {
  school: AuthorizedSchool;
  selectedDates: string[];
  selectedBackdropId: string;
  selectedPackagingId: string;
  shootConditions: ShootConditions;
  products: ConfiguredProduct[];
  status: 'draft' | 'validated';
  confirmationStatus?: 'none' | 'pending' | 'confirmed';
  lastReference: string;
}): Promise<void> {
  const path = `projects/${params.school.id}`;
  const catalogSelections: CatalogSelectionEntry[] = params.products.slice(0, 100).map((p) => ({
    id: p.id,
    included: Boolean(p.included),
    schoolPrice: Math.round(Math.max(p.netPrice, p.schoolPrice) * 100) / 100,
  }));

  try {
    const ref = doc(db, 'projects', params.school.id);
    const existingSnap = await getDoc(ref);
    const existingData = existingSnap.exists() ? (existingSnap.data() as SchoolProjectDoc) : null;

    await setDoc(ref, {
      schoolId: params.school.id,
      authorizedEmail: existingData?.authorizedEmail || params.school.authorizedEmail.trim().toLowerCase(),
      selectedDates: params.selectedDates.slice(0, 30),
      selectedBackdropId: params.selectedBackdropId.slice(0, 80),
      selectedPackagingId: params.selectedPackagingId.slice(0, 80),
      siblings: params.shootConditions.siblings,
      accessHours: params.shootConditions.accessHours.trim().slice(0, 200),
      notes: params.shootConditions.notes.trim().slice(0, 2000),
      catalogSelections,
      status: params.status,
      confirmationStatus: params.confirmationStatus ?? existingData?.confirmationStatus ?? 'none',
      lastReference: params.lastReference.slice(0, 40),
      createdAt: existingData?.createdAt ?? serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

// ============================================================================
// 5. MESSAGERIE + NOTIFICATIONS GMAIL INSTANTANÉES
// ============================================================================
export function subscribeToSchoolMessages(
  schoolId: string,
  _schoolAuthorizedEmail: string,
  _isAdminMode: boolean,
  onData: (messages: SchoolMessage[]) => void
): Unsubscribe {
  const q = query(collection(db, 'schools', schoolId, 'messages'), orderBy('createdAt', 'asc'));
  return onSnapshot(
    q,
    (snap) => {
      onData(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<SchoolMessage, 'id'>) })));
    },
    (error) => handleFirestoreError(error, OperationType.LIST, `schools/${schoolId}/messages`)
  );
}

export async function sendImmutableMessage(params: {
  school: AuthorizedSchool;
  senderRole: 'school' | 'photographer' | 'ape' | 'partner';
  senderName: string;
  body: string;
  attachment?: MessageAttachment | null;
  messageType?: 'chat' | 'validation_summary';
}): Promise<string> {
  const user = await ensureAnonymousSession();
  const trimmed = params.body.trim().slice(0, 3000);
  if (!trimmed && !params.attachment) throw new Error('Le message ne peut pas être vide.');

  const finalBody = trimmed || (params.attachment ? `Pièce jointe : ${params.attachment.name}` : '');
  const messageId = generateDocId('msg');

  try {
    await setDoc(doc(db, 'schools', params.school.id, 'messages', messageId), {
      schoolId: params.school.id,
      schoolAuthorizedEmail: params.school.authorizedEmail.trim().toLowerCase(),
      senderRole: params.senderRole,
      senderName: params.senderName.trim().slice(0, 120) || 'Direction',
      senderEmail: (user.email || params.school.authorizedEmail || 'session@ecole.fr').toLowerCase(),
      authorUid: user.uid,
      body: finalBody,
      attachment: params.attachment ?? null,
      messageType: params.messageType ?? 'chat',
      createdAt: serverTimestamp(),
    });

    if ((params.messageType ?? 'chat') === 'chat') {
      const emailCfg = await getEmailRuntimeConfig();
      const attachmentNote = params.attachment ? `\n\n[Pièce jointe : ${params.attachment.name}]` : '';

      if (params.senderRole === 'photographer') {
        if (params.school.authorizedEmail) {
          void sendEmailViaEmailJS(emailCfg, {
            toEmail: params.school.authorizedEmail,
            subject: `[Photo Scolaire] Message de votre photographe — ${params.school.schoolName}`,
            message: `Bonjour ${params.school.contactName || ''},\n\nVotre photographe vous a écrit :\n\n"${finalBody}"${attachmentNote}`,
          });
        }
        if (params.school.apeEnabled && params.school.apeEmail) {
          void sendEmailViaEmailJS(emailCfg, {
            toEmail: params.school.apeEmail,
            subject: `[Photo Scolaire APE] Message du photographe — ${params.school.schoolName}`,
            message: `Bonjour,\n\nVotre photographe vous a écrit concernant ${params.school.schoolName} :\n\n"${finalBody}"${attachmentNote}`,
          });
        }
      } else {
        const tag =
          params.senderRole === 'partner'
            ? 'Partenaire Pro'
            : params.senderRole === 'ape'
            ? 'APE'
            : 'École';
        void sendEmailViaEmailJS(emailCfg, {
          toEmail: emailCfg.notificationEmail || 'lsphotopro30@gmail.com',
          subject: `[Message ${tag}] ${params.school.schoolName}`,
          message: `Nouveau message de ${params.senderName} (${params.school.schoolName}) :\n\n"${finalBody}"${attachmentNote}`,
          replyTo: params.school.authorizedEmail,
        });
      }
    }

    return messageId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `schools/${params.school.id}/messages/${messageId}`);
  }
}

// ============================================================================
// 6. VALIDATION ÉCOLE
// ============================================================================
export async function submitPartnerDateHold(params: {
  partner: AuthorizedSchool;
  brandName: string;
  selectedDates: string[];
  proposedSchoolName: string;
  notes: string;
}): Promise<{ reference: string }> {
  const res = await savePartnerBooking({
    partner: params.partner,
    schoolName: params.proposedSchoolName || 'École à préciser',
    city: params.partner.city || '',
    dates: params.selectedDates,
    studentCount: '',
    classCount: '',
    groupPhotoSize: '18x24 cm',
    minPhotosPerStudent: '2',
    siblings: 'oui',
    notes: params.notes,
  });
  return { reference: res.reference };
}

export async function validateConfigurationAndDispatchInvisibly(params: {
  school: AuthorizedSchool;
  brandName: string;
  selectedDates: string[];
  selectedBackdrop: StudioBackdrop | undefined;
  selectedPackaging: PackagingOption | undefined;
  shootConditions: ShootConditions;
  products: ConfiguredProduct[];
  senderRole: 'school' | 'photographer' | 'ape' | 'partner';
  customBackdropLabel?: string;
}): Promise<{ reference: string }> {
  const user = await ensureAnonymousSession();
  const yearShort = String(new Date().getFullYear()).slice(-2);
  const reference = `SCO-${yearShort}-${Math.floor(10000 + Math.random() * 90000)}`;
  const activeProducts = params.products.filter((p) => p.included);

  const catalogSummary = activeProducts.slice(0, 100).map((p) => ({
    name: p.name.slice(0, 120),
    netPrice: p.netPrice,
    schoolPrice: p.schoolPrice,
    schoolProfit: Math.round((p.schoolPrice - p.netPrice) * 100) / 100,
  }));

  await saveSchoolProject({
    school: params.school,
    selectedDates: params.selectedDates,
    selectedBackdropId:
      params.selectedBackdrop?.id ?? (params.customBackdropLabel ? 'custom-school-backdrop' : ''),
    selectedPackagingId: params.selectedPackaging?.id ?? '',
    shootConditions: params.shootConditions,
    products: params.products,
    status: 'validated',
    confirmationStatus: 'pending',
    lastReference: reference,
  });

  await setDoc(doc(db, 'calendarHolds', params.school.id), {
    schoolId: params.school.id,
    dates: params.selectedDates.slice(0, 30),
    status: 'pending',
    updatedAt: serverTimestamp(),
  });

  const backdropTitle = params.customBackdropLabel || params.selectedBackdrop?.name || 'Non défini';

  await sendImmutableMessage({
    school: params.school,
    senderRole: params.senderRole,
    senderName:
      params.senderRole === 'photographer'
        ? params.brandName
        : params.senderRole === 'ape'
        ? `APE · ${params.school.schoolName}`
        : params.school.contactName || params.school.schoolName,
    body: [
      `Demande de confirmation envoyée (Réf. ${reference}) — En attente de confirmation du photographe`,
      `Dates demandées : ${params.selectedDates.join(', ') || 'Non précisées'}`,
      `Fond studio : ${backdropTitle}`,
      `Conditionnement : ${params.selectedPackaging?.name ?? 'Non défini'}`,
      `Produits activés : ${activeProducts.length} article${activeProducts.length > 1 ? 's' : ''}`,
    ].join('\n'),
    messageType: 'validation_summary',
  });

  const emailCfg = await getEmailRuntimeConfig();
  const emailBody = [
    `DEMANDE DE CONFIRMATION DE PRISE DE VUE`,
    `L'établissement ${params.school.schoolName} attend votre confirmation pour bloquer définitivement cette date.`,
    '',
    `Référence : ${reference}`,
    `Contact : ${params.school.contactName} · ${params.school.authorizedEmail} · ${params.school.phone}`,
    `Dates demandées (actuellement en BLEU sur le calendrier) : ${params.selectedDates.join(', ') || 'Aucune'}`,
    `Fond choisi : ${backdropTitle}`,
    `Conditionnement : ${params.selectedPackaging?.name ?? 'Non défini'} (${formatEuro(params.selectedPackaging?.unitCost ?? 0)} / cde)`,
    `Fratries : ${params.shootConditions.siblings} | Accès : ${params.shootConditions.accessHours || '-'}`,
    `Consignes : ${params.shootConditions.notes || 'Aucune'}`,
    '',
    'Catalogue retenu :',
    ...catalogSummary.map(
      (item) =>
        `- ${item.name} : Tarif ${formatEuro(item.schoolPrice)} (Net ${formatEuro(item.netPrice)} · Bénéfice +${formatEuro(item.schoolProfit)})`
    ),
    '',
    `Rendez-vous dans votre Espace Photographe -> Écoles, APE & Partenaires pour confirmer.`,
  ].join('\n');

  const emailDispatched = await sendEmailViaEmailJS(emailCfg, {
    toEmail: emailCfg.notificationEmail || 'lsphotopro30@gmail.com',
    subject: `[À CONFIRMER] ${params.school.schoolName} — ${params.selectedDates.join(', ')} (${reference})`,
    message: emailBody,
    replyTo: params.school.authorizedEmail,
  });

  const dispatchId = generateDocId('pdf');
  try {
    await setDoc(doc(db, 'pdfDispatches', dispatchId), {
      reference,
      schoolId: params.school.id,
      schoolName: params.school.schoolName.slice(0, 150),
      authorUid: user.uid,
      selectedDates: params.selectedDates.slice(0, 30),
      backdropName: backdropTitle.slice(0, 120),
      packagingName: (params.selectedPackaging?.name ?? 'Non défini').slice(0, 120),
      packagingUnitCost: Number(params.selectedPackaging?.unitCost ?? 0),
      siblings: params.shootConditions.siblings,
      accessHours: params.shootConditions.accessHours.trim().slice(0, 200),
      notes: params.shootConditions.notes.trim().slice(0, 2000),
      catalogSummary,
      emailDispatched,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `pdfDispatches/${dispatchId}`);
  }

  return { reference };
}

export function subscribeToPdfDispatches(onData: (dispatches: InvisiblePdfDispatch[]) => void): Unsubscribe {
  const q = query(collection(db, 'pdfDispatches'), orderBy('createdAt', 'desc'));
  return onSnapshot(
    q,
    (snap) => {
      onData(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<InvisiblePdfDispatch, 'id'>) })));
    },
    (error) => handleFirestoreError(error, OperationType.LIST, 'pdfDispatches')
  );
}

// ============================================================================
// 7. SAUVEGARDE & RESTAURATION COMPLÈTE (.JSON)
// ============================================================================
export interface FullBackupPayload {
  version: string;
  exportedAt: string;
  studioSettings: Omit<StudioCatalogSettings, 'updatedAt'>;
  privateSettings: Omit<PhotographerPrivateSettings, 'updatedAt'>;
  productImages?: Record<string, string>;
  schools: Array<Record<string, unknown>>;
  projects: Array<Record<string, unknown>>;
  partnerBookings?: Array<Record<string, unknown>>;
  messagesBySchool: Record<string, Array<Record<string, unknown>>>;
}

export async function exportFullBackupData(): Promise<FullBackupPayload> {
  const studioSnap = await getDoc(doc(db, 'settings', 'studio'));
  const privateSnap = await getDoc(doc(db, 'settings', 'private'));
  const productImagesSnap = await getDocs(collection(db, 'productImages'));
  const schoolsSnap = await getDocs(collection(db, 'schools'));
  const projectsSnap = await getDocs(collection(db, 'projects'));
  const bookingsSnap = await getDocs(collection(db, 'partnerBookings'));

  const stripTimestamps = (obj: Record<string, unknown>): Record<string, unknown> => {
    const clean: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(obj)) {
      if (k === 'createdAt' || k === 'updatedAt') continue;
      clean[k] = v;
    }
    return clean;
  };

  const productImages: Record<string, string> = {};
  productImagesSnap.docs.forEach((d) => {
    const data = d.data() as { imageUrl?: string };
    if (data.imageUrl) productImages[d.id] = data.imageUrl;
  });

  const schools: Array<Record<string, unknown>> = [];
  const messagesBySchool: Record<string, Array<Record<string, unknown>>> = {};

  for (const sDoc of schoolsSnap.docs) {
    schools.push({ id: sDoc.id, ...stripTimestamps(sDoc.data() as Record<string, unknown>) });
    const msgSnap = await getDocs(collection(db, 'schools', sDoc.id, 'messages'));
    messagesBySchool[sDoc.id] = msgSnap.docs.map((m) => ({
      id: m.id,
      ...stripTimestamps(m.data() as Record<string, unknown>),
    }));
  }

  return {
    version: 'scolaire-backup-v1',
    exportedAt: new Date().toISOString(),
    studioSettings: (studioSnap.exists()
      ? stripTimestamps(studioSnap.data() as Record<string, unknown>)
      : DEFAULT_STUDIO_SETTINGS) as Omit<StudioCatalogSettings, 'updatedAt'>,
    privateSettings: (privateSnap.exists()
      ? stripTimestamps(privateSnap.data() as Record<string, unknown>)
      : DEFAULT_PRIVATE_SETTINGS) as Omit<PhotographerPrivateSettings, 'updatedAt'>,
    productImages,
    schools,
    projects: projectsSnap.docs.map((p) => ({
      id: p.id,
      ...stripTimestamps(p.data() as Record<string, unknown>),
    })),
    partnerBookings: bookingsSnap.docs.map((b) => ({
      id: b.id,
      ...stripTimestamps(b.data() as Record<string, unknown>),
    })),
    messagesBySchool,
  };
}

export async function restoreFullBackupData(backup: FullBackupPayload): Promise<void> {
  if (!backup || backup.version !== 'scolaire-backup-v1') {
    throw new Error('Fichier de sauvegarde non reconnu.');
  }
  if (backup.studioSettings) await saveStudioSettings(backup.studioSettings);
  if (backup.privateSettings) await savePrivateSettings(backup.privateSettings);
  if (backup.productImages) {
    for (const [prodId, imageUrl] of Object.entries(backup.productImages)) {
      await saveProductImage(prodId, imageUrl);
    }
  }
  for (const s of backup.schools || []) {
    const id = String(s.id || '');
    if (!id) continue;
    const { id: _ignored, ...rest } = s;
    await setDoc(doc(db, 'schools', id), { ...rest, createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
    const hashKey = String(s.customCodeHashKey || '').trim();
    const accessCode = String(s.accessCode || '').trim().toUpperCase();
    const role = s.accountType === 'partner' ? 'partner' : 'school';
    if (hashKey) {
      await setDoc(doc(db, 'accessCodes', hashKey), { schoolId: id, role, active: s.active !== false, updatedAt: serverTimestamp() });
    } else if (accessCode && accessCode !== 'CONFIDENTIEL') {
      await setDoc(doc(db, 'accessCodes', accessCode), { schoolId: id, role, active: s.active !== false, updatedAt: serverTimestamp() });
    }
    const apeCode = String(s.apeCode || '').trim().toUpperCase();
    if (s.apeEnabled && apeCode && apeCode !== accessCode) {
      await setDoc(doc(db, 'accessCodes', apeCode), { schoolId: id, role: 'ape', active: s.active !== false, updatedAt: serverTimestamp() });
    }
  }
  for (const p of backup.projects || []) {
    const id = String(p.id || p.schoolId || '');
    if (!id) continue;
    const { id: _ignored, ...rest } = p;
    await setDoc(doc(db, 'projects', id), { ...rest, createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
  }
  for (const b of backup.partnerBookings || []) {
    const id = String(b.id || '');
    if (!id) continue;
    const { id: _ignored, ...rest } = b;
    await setDoc(doc(db, 'partnerBookings', id), { ...rest, createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
  }
  for (const [schoolId, msgs] of Object.entries(backup.messagesBySchool || {})) {
    for (const m of msgs || []) {
      const msgId = String(m.id || generateDocId('msg'));
      const { id: _ignored, ...rest } = m;
      await setDoc(doc(db, 'schools', schoolId, 'messages', msgId), { ...rest, createdAt: serverTimestamp() });
    }
  }
}
