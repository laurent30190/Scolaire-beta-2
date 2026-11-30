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
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import {
  DEFAULT_APE_PERMISSIONS,
  DEFAULT_PRIVATE_SETTINGS,
  DEFAULT_SEASONS,
  DEFAULT_STUDIO_SETTINGS,
  DEFAULT_SUMMER_CLOSURE,
} from '../config';
import { auth, db, handleFirestoreError, OperationType } from '../firebase';
import type {
  ApePermissions,
  AuthorizedSchool,
  CatalogSelectionEntry,
  ConfiguredProduct,
  InvisiblePdfDispatch,
  PackagingOption,
  PhotographerPrivateSettings,
  SchoolMessage,
  SchoolProjectDoc,
  ShootConditions,
  StudioBackdrop,
  StudioCatalogSettings,
} from '../types';
import { formatEuro } from '../utils/formatters';
import { sendEmailViaEmailJS } from './emailService';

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

export async function ensureAnonymousSession(): Promise<User> {
  if (auth.currentUser) {
    return auth.currentUser;
  }
  const cred = await signInAnonymously(auth);
  return cred.user;
}

export async function unlockPhotographerWithCode(code: string): Promise<string> {
  const user = await ensureAnonymousSession();
  const cleanCode = code.trim();
  if (!cleanCode) {
    throw new Error('Veuillez saisir votre code.');
  }
  try {
    await setDoc(doc(db, 'adminSessions', user.uid), {
      code: cleanCode,
      updatedAt: serverTimestamp(),
    });
    return 'admin-unlocked';
  } catch {
    throw new Error('Code de configuration incorrect.');
  }
}

export async function loginWithUniqueAccessCode(code: string): Promise<{
  school: AuthorizedSchool;
  role: 'school' | 'ape';
}> {
  const user = await ensureAnonymousSession();
  const codeKey = code.trim().toUpperCase();
  if (!codeKey) {
    throw new Error('Veuillez saisir votre code d’accès.');
  }

  const codeSnap = await getDoc(doc(db, 'accessCodes', codeKey));
  if (!codeSnap.exists()) {
    throw new Error('Code inconnu. Vérifiez le code remis par votre photographe.');
  }

  const codeData = codeSnap.data() as {
    schoolId: string;
    role: 'school' | 'ape';
    active: boolean;
  };

  if (!codeData.active) {
    throw new Error('Cet accès établissement est actuellement suspendu.');
  }

  await setDoc(doc(db, 'schoolSessions', user.uid), {
    codeKey,
    schoolId: codeData.schoolId,
    role: codeData.role,
    updatedAt: serverTimestamp(),
  });

  const schoolSnap = await getDoc(doc(db, 'schools', codeData.schoolId));
  if (!schoolSnap.exists()) {
    throw new Error('Établissement introuvable.');
  }

  const school = {
    id: schoolSnap.id,
    ...(schoolSnap.data() as Omit<AuthorizedSchool, 'id'>),
  };

  if (!school.active) {
    throw new Error('Cet accès établissement est suspendu.');
  }
  if (codeData.role === 'ape' && !school.apeEnabled) {
    throw new Error('Le compte APE n’est pas activé pour cette école.');
  }

  return { school, role: codeData.role };
}

export async function clearSessionsOnLogout(): Promise<void> {
  const user = auth.currentUser;
  if (!user) return;
  try {
    await deleteDoc(doc(db, 'schoolSessions', user.uid));
  } catch {
    // ignore
  }
  try {
    await deleteDoc(doc(db, 'adminSessions', user.uid));
  } catch {
    // ignore
  }
}

export async function ensureStudioSettingsSeeded(): Promise<void> {
  try {
    const studioRef = doc(db, 'settings', 'studio');
    const studioSnap = await getDoc(studioRef);
    if (!studioSnap.exists()) {
      await setDoc(studioRef, {
        ...DEFAULT_STUDIO_SETTINGS,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'settings/studio');
  }

  try {
    const privateRef = doc(db, 'settings', 'private');
    const privateSnap = await getDoc(privateRef);
    if (!privateSnap.exists()) {
      await setDoc(privateRef, {
        ...DEFAULT_PRIVATE_SETTINGS,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'settings/private');
  }
}

export function subscribeToStudioSettings(
  onData: (settings: StudioCatalogSettings) => void
): Unsubscribe {
  const ref = doc(db, 'settings', 'studio');
  return onSnapshot(
    ref,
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
          products: Array.isArray(data.products) ? data.products : DEFAULT_STUDIO_SETTINGS.products,
          packagingOptions: Array.isArray(data.packagingOptions)
            ? data.packagingOptions
            : DEFAULT_STUDIO_SETTINGS.packagingOptions,
          backdrops: Array.isArray(data.backdrops)
            ? data.backdrops
            : DEFAULT_STUDIO_SETTINGS.backdrops,
          bookedDates: Array.isArray(data.bookedDates) ? data.bookedDates : [],
          seasons:
            Array.isArray(data.seasons) && data.seasons.length === 3
              ? data.seasons
              : DEFAULT_SEASONS,
          summerClosure: data.summerClosure ?? DEFAULT_SUMMER_CLOSURE,
          updatedAt: data.updatedAt ?? null,
        });
      } else {
        onData(DEFAULT_STUDIO_SETTINGS);
      }
    },
    () => {
      onData(DEFAULT_STUDIO_SETTINGS);
    }
  );
}

export async function saveStudioSettings(
  settings: Omit<StudioCatalogSettings, 'updatedAt'>
): Promise<void> {
  const path = 'settings/studio';
  try {
    await setDoc(doc(db, 'settings', 'studio'), {
      brandName: settings.brandName.trim().slice(0, 100) || DEFAULT_STUDIO_SETTINGS.brandName,
      studioSubtitle: settings.studioSubtitle.trim().slice(0, 160),
      contactPhone: settings.contactPhone.trim().slice(0, 40),
      defaultNetRatio: Math.min(1, Math.max(0.05, Number(settings.defaultNetRatio) || 0.6)),
      products: settings.products.slice(0, 100),
      packagingOptions: settings.packagingOptions.slice(0, 30),
      backdrops: settings.backdrops.slice(0, 30).map((b) => {
        const trimmedUrl = (b.imageUrl || '').trim();
        const safeUrl =
          trimmedUrl.startsWith('/') ||
          trimmedUrl.startsWith('https://') ||
          trimmedUrl.startsWith('http://')
            ? trimmedUrl
            : '';
        return { ...b, imageUrl: safeUrl };
      }),
      bookedDates: settings.bookedDates.slice(0, 400),
      seasons: settings.seasons ?? DEFAULT_SEASONS,
      summerClosure: settings.summerClosure ?? DEFAULT_SUMMER_CLOSURE,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export function subscribeToPrivateSettings(
  onData: (settings: PhotographerPrivateSettings) => void
): Unsubscribe {
  const ref = doc(db, 'settings', 'private');
  return onSnapshot(
    ref,
    (snap) => {
      if (snap.exists()) {
        const data = snap.data() as Partial<PhotographerPrivateSettings>;
        onData({
          notificationEmail: data.notificationEmail ?? 'lsphotopro30@gmail.com',
          googleCalendarId: data.googleCalendarId ?? '',
          googleCalendarUseDemo:
            typeof data.googleCalendarUseDemo === 'boolean' ? data.googleCalendarUseDemo : true,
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
    () => {
      onData(DEFAULT_PRIVATE_SETTINGS);
    }
  );
}

export async function savePrivateSettings(
  settings: Omit<PhotographerPrivateSettings, 'updatedAt'>,
  _adminSessionToken?: string | null
): Promise<void> {
  const path = 'settings/private';
  const cleanEmail = settings.notificationEmail.trim().slice(0, 160);
  const emailjsServiceId = (settings.emailjsServiceId || '').trim();
  const emailjsTemplateId = (settings.emailjsTemplateId || '').trim();
  const emailjsPublicKey = (settings.emailjsPublicKey || '').trim();
  const adminCode = (settings.adminCode || 'Lauser-2030').trim();

  try {
    await setDoc(doc(db, 'settings', 'private'), {
      notificationEmail: cleanEmail,
      googleCalendarId: settings.googleCalendarId.trim().slice(0, 200),
      googleCalendarUseDemo: Boolean(settings.googleCalendarUseDemo),
      adminCode,
      emailjsServiceId,
      emailjsTemplateId,
      emailjsPublicKey,
      updatedAt: serverTimestamp(),
    });

    await setDoc(doc(db, 'settings', 'emailConfig'), {
      notificationEmail: cleanEmail,
      emailjsServiceId,
      emailjsTemplateId,
      emailjsPublicKey,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

async function getEmailRuntimeConfig(): Promise<{
  notificationEmail: string;
  emailjsServiceId: string;
  emailjsTemplateId: string;
  emailjsPublicKey: string;
}> {
  try {
    const snap = await getDoc(doc(db, 'settings', 'emailConfig'));
    if (snap.exists()) {
      const d = snap.data() as Record<string, string>;
      return {
        notificationEmail: d.notificationEmail || 'lsphotopro30@gmail.com',
        emailjsServiceId: d.emailjsServiceId || '',
        emailjsTemplateId: d.emailjsTemplateId || '',
        emailjsPublicKey: d.emailjsPublicKey || '',
      };
    }
  } catch {
    // ignore
  }
  return {
    notificationEmail: 'lsphotopro30@gmail.com',
    emailjsServiceId: '',
    emailjsTemplateId: '',
    emailjsPublicKey: '',
  };
}

export function subscribeToAllSchools(
  onData: (schools: AuthorizedSchool[]) => void
): Unsubscribe {
  const q = query(collection(db, 'schools'), orderBy('schoolName', 'asc'));
  return onSnapshot(
    q,
    (snap) => {
      const list: AuthorizedSchool[] = snap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<AuthorizedSchool, 'id'>),
      }));
      onData(list);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, 'schools');
    }
  );
}

export async function findAuthorizedSchoolsForEmail(
  email: string
): Promise<AuthorizedSchool[]> {
  const normalized = email.trim().toLowerCase();
  try {
    const q = query(
      collection(db, 'schools'),
      where('authorizedEmail', '==', normalized),
      where('active', '==', true)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<AuthorizedSchool, 'id'>),
    }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'schools');
  }
}

export async function createAuthorizedSchool(input: {
  schoolName: string;
  city: string;
  contactName: string;
  authorizedEmail: string;
  phone: string;
  classCount: string;
  studentCount: string;
  accessCode: string;
  active: boolean;
  apeEnabled?: boolean;
  apeCode?: string;
  apeEmail?: string;
  apePermissions?: ApePermissions;
}): Promise<string> {
  const schoolId = slugifyId(input.schoolName);
  const normalizedEmail = input.authorizedEmail.trim().toLowerCase().slice(0, 160);
  const accessCode = input.accessCode.trim().toUpperCase().slice(0, 40);
  const apeEnabled = Boolean(input.apeEnabled);
  const apeCode = apeEnabled && input.apeCode ? input.apeCode.trim().toUpperCase().slice(0, 40) : '';
  const apePermissions = input.apePermissions ?? DEFAULT_APE_PERMISSIONS;

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'schools', schoolId), {
      schoolName: input.schoolName.trim().slice(0, 150),
      city: input.city.trim().slice(0, 100),
      contactName: input.contactName.trim().slice(0, 120),
      authorizedEmail: normalizedEmail,
      phone: input.phone.trim().slice(0, 40),
      classCount: input.classCount.trim().slice(0, 20),
      studentCount: input.studentCount.trim().slice(0, 20),
      accessCode,
      active: Boolean(input.active),
      apeEnabled,
      apeCode,
      apeEmail: (input.apeEmail || '').trim().toLowerCase().slice(0, 160),
      apePermissions,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    if (accessCode) {
      batch.set(doc(db, 'accessCodes', accessCode), {
        schoolId,
        role: 'school',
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
  const normalizedEmail = school.authorizedEmail.trim().toLowerCase().slice(0, 160);
  const accessCode = school.accessCode.trim().toUpperCase().slice(0, 40);
  const apeEnabled = Boolean(school.apeEnabled);
  const apeCode = apeEnabled && school.apeCode ? school.apeCode.trim().toUpperCase().slice(0, 40) : '';
  const prevSchool = typeof previousSchoolOrEmail === 'string' ? null : previousSchoolOrEmail;

  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'schools', school.id), {
      schoolName: school.schoolName.trim().slice(0, 150),
      city: school.city.trim().slice(0, 100),
      contactName: school.contactName.trim().slice(0, 120),
      authorizedEmail: normalizedEmail,
      phone: school.phone.trim().slice(0, 40),
      classCount: school.classCount.trim().slice(0, 20),
      studentCount: school.studentCount.trim().slice(0, 20),
      accessCode,
      active: Boolean(school.active),
      apeEnabled,
      apeCode,
      apeEmail: (school.apeEmail || '').trim().toLowerCase().slice(0, 160),
      apePermissions: school.apePermissions ?? DEFAULT_APE_PERMISSIONS,
      updatedAt: serverTimestamp(),
    });

    if (prevSchool?.accessCode && prevSchool.accessCode.toUpperCase() !== accessCode) {
      batch.delete(doc(db, 'accessCodes', prevSchool.accessCode.toUpperCase()));
    }
    if (prevSchool?.apeCode && prevSchool.apeCode.toUpperCase() !== apeCode) {
      batch.delete(doc(db, 'accessCodes', prevSchool.apeCode.toUpperCase()));
    }

    if (accessCode) {
      batch.set(doc(db, 'accessCodes', accessCode), {
        schoolId: school.id,
        role: 'school',
        active: Boolean(school.active),
        updatedAt: serverTimestamp(),
      });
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
    if (school.accessCode) {
      batch.delete(doc(db, 'accessCodes', school.accessCode.trim().toUpperCase()));
    }
    if (school.apeCode) {
      batch.delete(doc(db, 'accessCodes', school.apeCode.trim().toUpperCase()));
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `schools/${school.id}`);
  }
}

export async function loadSchoolProject(schoolId: string): Promise<SchoolProjectDoc | null> {
  try {
    const snap = await getDoc(doc(db, 'projects', schoolId));
    if (!snap.exists()) return null;
    return snap.data() as SchoolProjectDoc;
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

    if (existingSnap.exists()) {
      const existingData = existingSnap.data() as SchoolProjectDoc;
      await setDoc(ref, {
        schoolId: params.school.id,
        authorizedEmail: existingData.authorizedEmail,
        selectedDates: params.selectedDates.slice(0, 30),
        selectedBackdropId: params.selectedBackdropId.slice(0, 80),
        selectedPackagingId: params.selectedPackagingId.slice(0, 80),
        siblings: params.shootConditions.siblings,
        accessHours: params.shootConditions.accessHours.trim().slice(0, 200),
        notes: params.shootConditions.notes.trim().slice(0, 2000),
        catalogSelections,
        status: params.status,
        lastReference: params.lastReference.slice(0, 40),
        createdAt: existingData.createdAt,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        schoolId: params.school.id,
        authorizedEmail: params.school.authorizedEmail.trim().toLowerCase(),
        selectedDates: params.selectedDates.slice(0, 30),
        selectedBackdropId: params.selectedBackdropId.slice(0, 80),
        selectedPackagingId: params.selectedPackagingId.slice(0, 80),
        siblings: params.shootConditions.siblings,
        accessHours: params.shootConditions.accessHours.trim().slice(0, 200),
        notes: params.shootConditions.notes.trim().slice(0, 2000),
        catalogSelections,
        status: params.status,
        lastReference: params.lastReference.slice(0, 40),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export function subscribeToSchoolMessages(
  schoolId: string,
  _schoolAuthorizedEmail: string,
  _isAdminMode: boolean,
  onData: (messages: SchoolMessage[]) => void
): Unsubscribe {
  const colRef = collection(db, 'schools', schoolId, 'messages');
  const q = query(colRef, orderBy('createdAt', 'asc'));

  return onSnapshot(
    q,
    (snap) => {
      const msgs: SchoolMessage[] = snap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<SchoolMessage, 'id'>),
      }));
      onData(msgs);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, `schools/${schoolId}/messages`);
    }
  );
}

export async function sendImmutableMessage(params: {
  school: AuthorizedSchool;
  senderRole: 'school' | 'photographer' | 'ape';
  senderName: string;
  body: string;
  messageType?: 'chat' | 'validation_summary';
}): Promise<string> {
  const user = await ensureAnonymousSession();
  const trimmed = params.body.trim().slice(0, 3000);
  if (!trimmed) {
    throw new Error('Le message ne peut pas être vide.');
  }

  const messageId = generateDocId('msg');
  const path = `schools/${params.school.id}/messages/${messageId}`;

  try {
    await setDoc(doc(db, 'schools', params.school.id, 'messages', messageId), {
      schoolId: params.school.id,
      schoolAuthorizedEmail: params.school.authorizedEmail.trim().toLowerCase(),
      senderRole: params.senderRole,
      senderName: params.senderName.trim().slice(0, 120) || 'Utilisateur',
      senderEmail: (user.email || params.school.authorizedEmail || 'session@ecole.fr').toLowerCase(),
      authorUid: user.uid,
      body: trimmed,
      messageType: params.messageType ?? 'chat',
      createdAt: serverTimestamp(),
    });

    if ((params.messageType ?? 'chat') === 'chat') {
      const emailCfg = await getEmailRuntimeConfig();
      const ejsConfig = {
        serviceId: emailCfg.emailjsServiceId,
        templateId: emailCfg.emailjsTemplateId,
        publicKey: emailCfg.emailjsPublicKey,
      };

      if (params.senderRole === 'photographer') {
        if (params.school.authorizedEmail) {
          void sendEmailViaEmailJS(ejsConfig, {
            toEmail: params.school.authorizedEmail,
            subject: `[Photo Scolaire] Réponse de votre photographe — ${params.school.schoolName}`,
            message: `Bonjour ${params.school.contactName || ''},\n\nVotre photographe vous a répondu sur votre configurateur :\n\n"${trimmed}"\n\nCode d'accès école : ${params.school.accessCode}`,
          });
        }
        if (params.school.apeEnabled && params.school.apeEmail) {
          void sendEmailViaEmailJS(ejsConfig, {
            toEmail: params.school.apeEmail,
            subject: `[Photo Scolaire APE] Réponse du photographe — ${params.school.schoolName}`,
            message: `Bonjour,\n\nVotre photographe a répondu sur l'espace de ${params.school.schoolName} :\n\n"${trimmed}"`,
          });
        }
      } else {
        void sendEmailViaEmailJS(ejsConfig, {
          toEmail: emailCfg.notificationEmail || 'lsphotopro30@gmail.com',
          subject: `[Message ${params.senderRole === 'ape' ? 'APE' : 'École'}] ${params.school.schoolName}`,
          message: `Nouveau message de ${params.senderName} (${params.school.schoolName} - ${params.school.city}) :\n\n"${trimmed}"`,
          replyTo: params.school.authorizedEmail,
        });
      }
    }

    return messageId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function validateConfigurationAndDispatchInvisibly(params: {
  school: AuthorizedSchool;
  brandName: string;
  selectedDates: string[];
  selectedBackdrop: StudioBackdrop | undefined;
  selectedPackaging: PackagingOption | undefined;
  shootConditions: ShootConditions;
  products: ConfiguredProduct[];
  senderRole: 'school' | 'photographer' | 'ape';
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
    selectedBackdropId: params.selectedBackdrop?.id ?? '',
    selectedPackagingId: params.selectedPackaging?.id ?? '',
    shootConditions: params.shootConditions,
    products: params.products,
    status: 'validated',
    lastReference: reference,
  });

  const summaryMessageLines = [
    `Configuration validée (Réf. ${reference})`,
    `Dates demandées : ${params.selectedDates.join(', ') || 'Non précisées'}`,
    `Fond studio : ${params.selectedBackdrop?.name ?? 'Non défini'}`,
    `Conditionnement : ${params.selectedPackaging?.name ?? 'Non défini'}`,
    `Produits activés : ${activeProducts.length} article${activeProducts.length > 1 ? 's' : ''}`,
  ];
  await sendImmutableMessage({
    school: params.school,
    senderRole: params.senderRole,
    senderName:
      params.senderRole === 'photographer'
        ? params.brandName
        : params.senderRole === 'ape'
        ? `APE · ${params.school.schoolName}`
        : params.school.contactName || params.school.schoolName,
    body: summaryMessageLines.join('\n'),
    messageType: 'validation_summary',
  });

  const emailCfg = await getEmailRuntimeConfig();
  const emailBody = [
    `Établissement : ${params.school.schoolName} (${params.school.city})`,
    `Référence : ${reference}`,
    `Contact : ${params.school.contactName} · ${params.school.authorizedEmail} · ${params.school.phone}`,
    `Dates demandées : ${params.selectedDates.join(', ') || 'Aucune'}`,
    `Fond choisi : ${params.selectedBackdrop?.name ?? 'Non défini'}`,
    `Conditionnement : ${params.selectedPackaging?.name ?? 'Non défini'} (${formatEuro(params.selectedPackaging?.unitCost ?? 0)} / cde)`,
    `Fratries : ${params.shootConditions.siblings} | Accès : ${params.shootConditions.accessHours || '-'}`,
    `Consignes : ${params.shootConditions.notes || 'Aucune'}`,
    '',
    'Catalogue retenu :',
    ...catalogSummary.map(
      (item) =>
        `- ${item.name} : Tarif ${formatEuro(item.schoolPrice)} (Net ${formatEuro(item.netPrice)} · Bénéfice +${formatEuro(item.schoolProfit)})`
    ),
  ].join('\n');

  const emailDispatched = await sendEmailViaEmailJS(
    {
      serviceId: emailCfg.emailjsServiceId,
      templateId: emailCfg.emailjsTemplateId,
      publicKey: emailCfg.emailjsPublicKey,
    },
    {
      toEmail: emailCfg.notificationEmail || 'lsphotopro30@gmail.com',
      subject: `[Validation Photo Scolaire] ${params.school.schoolName} (${reference})`,
      message: emailBody,
      replyTo: params.school.authorizedEmail,
    }
  );

  const dispatchId = generateDocId('pdf');
  try {
    await setDoc(doc(db, 'pdfDispatches', dispatchId), {
      reference,
      schoolId: params.school.id,
      schoolName: params.school.schoolName.slice(0, 150),
      authorUid: user.uid,
      selectedDates: params.selectedDates.slice(0, 30),
      backdropName: (params.selectedBackdrop?.name ?? 'Non défini').slice(0, 120),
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

export function subscribeToPdfDispatches(
  onData: (dispatches: InvisiblePdfDispatch[]) => void
): Unsubscribe {
  const q = query(collection(db, 'pdfDispatches'), orderBy('createdAt', 'desc'));
  return onSnapshot(
    q,
    (snap) => {
      const items: InvisiblePdfDispatch[] = snap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<InvisiblePdfDispatch, 'id'>),
      }));
      onData(items);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, 'pdfDispatches');
    }
  );
}
