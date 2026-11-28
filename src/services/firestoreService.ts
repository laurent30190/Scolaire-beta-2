import {
  collection,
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
  DEFAULT_PRIVATE_SETTINGS,
  DEFAULT_STUDIO_SETTINGS,
} from '../config';
import { auth, db, handleFirestoreError, OperationType } from '../firebase';
import type {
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

// ============================================================================
// 1. STUDIO & PRIVATE SETTINGS
// ============================================================================
export async function ensureStudioSettingsSeeded(): Promise<void> {
  const studioPath = 'settings/studio';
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
    handleFirestoreError(error, OperationType.WRITE, studioPath);
  }

  const privatePath = 'settings/private';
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
    handleFirestoreError(error, OperationType.WRITE, privatePath);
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
          updatedAt: data.updatedAt ?? null,
        });
      } else {
        onData(DEFAULT_STUDIO_SETTINGS);
      }
    },
    (error) => {
      handleFirestoreError(error, OperationType.GET, 'settings/studio');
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
          notificationEmail: data.notificationEmail ?? '',
          googleCalendarId: data.googleCalendarId ?? '',
          googleCalendarUseDemo:
            typeof data.googleCalendarUseDemo === 'boolean' ? data.googleCalendarUseDemo : true,
          updatedAt: data.updatedAt ?? null,
        });
      } else {
        onData(DEFAULT_PRIVATE_SETTINGS);
      }
    },
    (error) => {
      handleFirestoreError(error, OperationType.GET, 'settings/private');
    }
  );
}

export async function savePrivateSettings(
  settings: Omit<PhotographerPrivateSettings, 'updatedAt'>,
  adminSessionToken: string | null
): Promise<void> {
  const path = 'settings/private';
  const cleanEmail = settings.notificationEmail.trim().slice(0, 160);
  try {
    await setDoc(doc(db, 'settings', 'private'), {
      notificationEmail: cleanEmail,
      googleCalendarId: settings.googleCalendarId.trim().slice(0, 200),
      googleCalendarUseDemo: Boolean(settings.googleCalendarUseDemo),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }

  // Synchronise silencieusement l'email côté serveur pour l'envoi invisible des PDF
  if (adminSessionToken) {
    try {
      await fetch('/api/admin/notification-email', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminSessionToken}`,
        },
        body: JSON.stringify({ email: cleanEmail }),
      });
    } catch {
      // Non bloquant
    }
  }
}

// ============================================================================
// 2. AUTHORIZED SCHOOLS MANAGEMENT (ADMIN + SELF LOOKUP)
// ============================================================================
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
  const path = 'schools';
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
    handleFirestoreError(error, OperationType.LIST, path);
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
}): Promise<string> {
  const schoolId = slugifyId(input.schoolName);
  const normalizedEmail = input.authorizedEmail.trim().toLowerCase().slice(0, 160);
  const emailKey = emailToKey(normalizedEmail);
  const path = `schools/${schoolId}`;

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
      accessCode: input.accessCode.trim().toUpperCase().slice(0, 40),
      active: Boolean(input.active),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.set(doc(db, 'authorizedEmails', emailKey), {
      schoolId,
      authorizedEmail: normalizedEmail,
      active: Boolean(input.active),
      updatedAt: serverTimestamp(),
    });

    await batch.commit();
    return schoolId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateAuthorizedSchool(
  school: AuthorizedSchool,
  previousEmail: string
): Promise<void> {
  const normalizedEmail = school.authorizedEmail.trim().toLowerCase().slice(0, 160);
  const prevNormalized = previousEmail.trim().toLowerCase();
  const path = `schools/${school.id}`;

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
      accessCode: school.accessCode.trim().toUpperCase().slice(0, 40),
      active: Boolean(school.active),
      updatedAt: serverTimestamp(),
    });

    if (prevNormalized && prevNormalized !== normalizedEmail) {
      batch.delete(doc(db, 'authorizedEmails', emailToKey(prevNormalized)));
    }

    batch.set(doc(db, 'authorizedEmails', emailToKey(normalizedEmail)), {
      schoolId: school.id,
      authorizedEmail: normalizedEmail,
      active: Boolean(school.active),
      updatedAt: serverTimestamp(),
    });

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteAuthorizedSchool(school: AuthorizedSchool): Promise<void> {
  const path = `schools/${school.id}`;
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'schools', school.id));
    batch.delete(doc(db, 'authorizedEmails', emailToKey(school.authorizedEmail)));
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ============================================================================
// 3. SCHOOL PROJECT STATE (SAVED PER AUTHORIZED SCHOOL)
// ============================================================================
export async function loadSchoolProject(schoolId: string): Promise<SchoolProjectDoc | null> {
  const path = `projects/${schoolId}`;
  try {
    const snap = await getDoc(doc(db, 'projects', schoolId));
    if (!snap.exists()) return null;
    return snap.data() as SchoolProjectDoc;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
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

// ============================================================================
// 4. IMMUTABLE MESSAGING (APPEND-ONLY — NO UPDATE, NO DELETE EVER)
// ============================================================================
export function subscribeToSchoolMessages(
  schoolId: string,
  schoolAuthorizedEmail: string,
  isAdminMode: boolean,
  onData: (messages: SchoolMessage[]) => void
): Unsubscribe {
  const path = `schools/${schoolId}/messages`;
  const colRef = collection(db, 'schools', schoolId, 'messages');

  const q = isAdminMode
    ? query(colRef, orderBy('createdAt', 'asc'))
    : query(
        colRef,
        where('schoolId', '==', schoolId),
        where('schoolAuthorizedEmail', '==', schoolAuthorizedEmail.trim().toLowerCase()),
        orderBy('createdAt', 'asc')
      );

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
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export async function sendImmutableMessage(params: {
  school: AuthorizedSchool;
  senderRole: 'school' | 'photographer';
  senderName: string;
  body: string;
  messageType?: 'chat' | 'validation_summary';
}): Promise<string> {
  const user = auth.currentUser;
  if (!user || !user.email) {
    throw new Error('Vous devez être connecté pour envoyer un message.');
  }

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
      senderEmail: user.email.trim().toLowerCase(),
      authorUid: user.uid,
      body: trimmed,
      messageType: params.messageType ?? 'chat',
      createdAt: serverTimestamp(),
    });
    return messageId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

// ============================================================================
// 5. VALIDATION + INVISIBLE PDF DISPATCH TO PHOTOGRAPHER
// ============================================================================
export async function validateConfigurationAndDispatchInvisibly(params: {
  school: AuthorizedSchool;
  brandName: string;
  selectedDates: string[];
  selectedBackdrop: StudioBackdrop | undefined;
  selectedPackaging: PackagingOption | undefined;
  shootConditions: ShootConditions;
  products: ConfiguredProduct[];
  senderRole: 'school' | 'photographer';
}): Promise<{ reference: string }> {
  const user = auth.currentUser;
  if (!user || !user.email) {
    throw new Error('Connexion requise pour valider votre configuration.');
  }

  const yearShort = String(new Date().getFullYear()).slice(-2);
  const reference = `SCO-${yearShort}-${Math.floor(10000 + Math.random() * 90000)}`;
  const activeProducts = params.products.filter((p) => p.included);

  const catalogSummary = activeProducts.slice(0, 100).map((p) => ({
    name: p.name.slice(0, 120),
    netPrice: p.netPrice,
    schoolPrice: p.schoolPrice,
    schoolProfit: Math.round((p.schoolPrice - p.netPrice) * 100) / 100,
  }));

  // 1. Enregistre le projet validé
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

  // 2. Ajoute une trace immuable dans la messagerie de l'établissement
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
        : params.school.contactName || params.school.schoolName,
    body: summaryMessageLines.join('\n'),
    messageType: 'validation_summary',
  });

  // 3. Envoi INVISIBLE côté serveur (email avec PDF joint vers l'adresse configurée par le photographe)
  let emailDispatched = false;
  try {
    const res = await fetch('/api/dispatch-pdf', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        reference,
        brandName: params.brandName,
        schoolName: params.school.schoolName,
        city: params.school.city,
        contactName: params.school.contactName,
        authorizedEmail: params.school.authorizedEmail,
        phone: params.school.phone,
        classCount: params.school.classCount,
        studentCount: params.school.studentCount,
        selectedDates: params.selectedDates,
        backdropName: params.selectedBackdrop?.name ?? 'Non défini',
        packagingName: params.selectedPackaging?.name ?? 'Non défini',
        packagingUnitCost: params.selectedPackaging?.unitCost ?? 0,
        siblings: params.shootConditions.siblings,
        accessHours: params.shootConditions.accessHours,
        notes: params.shootConditions.notes,
        catalogSummary,
      }),
    });
    if (res.ok) {
      const json = (await res.json()) as { emailed?: boolean };
      emailDispatched = Boolean(json.emailed);
    }
  } catch {
    emailDispatched = false;
  }

  // 4. Archive INVISIBLE dans /pdfDispatches (lisible uniquement par le photographe admin)
  const dispatchId = generateDocId('pdf');
  const dispatchPath = `pdfDispatches/${dispatchId}`;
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
    handleFirestoreError(error, OperationType.CREATE, dispatchPath);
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
