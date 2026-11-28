import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import dotenv from 'dotenv';
import express from 'express';
import { jsPDF } from 'jspdf';
import nodemailer from 'nodemailer';

dotenv.config();

const app = express();
const PORT = Number(process.env.PORT) || 3000;
const isProd = process.env.NODE_ENV === 'production';

app.use(express.json({ limit: '512kb' }));

// ============================================================================
// SERVER-SIDE SECURITY STATE (Admin Code + Invisible Notification Email)
// ============================================================================
const SESSION_SECRET =
  process.env.SESSION_SECRET && process.env.SESSION_SECRET.length >= 16
    ? process.env.SESSION_SECRET
    : crypto.randomBytes(32).toString('hex');

interface StoredCodeHash {
  salt: string;
  hash: string;
}

let claimedAdminCodeHash: StoredCodeHash | null = null;
let cachedNotificationEmail: string = (process.env.PHOTOGRAPHER_NOTIFY_EMAIL || '').trim();

function hashPasscode(code: string, salt?: string): StoredCodeHash {
  const actualSalt = salt ?? crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(code, actualSalt, 32).toString('hex');
  return { salt: actualSalt, hash: derived };
}

function timingSafeCompareStrings(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function verifyAdminCode(inputCode: string): boolean {
  const envCode = (process.env.ADMIN_CONFIG_CODE || '').trim();
  if (envCode.length > 0) {
    return timingSafeCompareStrings(inputCode, envCode);
  }
  if (!claimedAdminCodeHash) return false;
  const candidate = hashPasscode(inputCode, claimedAdminCodeHash.salt);
  return timingSafeCompareStrings(candidate.hash, claimedAdminCodeHash.hash);
}

function issueAdminSessionToken(): string {
  const payload = JSON.stringify({
    role: 'admin_config',
    exp: Date.now() + 1000 * 60 * 60 * 4, // 4 heures
  });
  const encoded = Buffer.from(payload, 'utf8').toString('base64url');
  const signature = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(encoded)
    .digest('base64url');
  return `${encoded}.${signature}`;
}

function verifyAdminSessionToken(token: string | undefined): boolean {
  if (!token || !token.includes('.')) return false;
  const [encoded, signature] = token.split('.');
  if (!encoded || !signature) return false;
  const expected = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(encoded)
    .digest('base64url');
  if (!timingSafeCompareStrings(signature, expected)) return false;
  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as {
      role?: string;
      exp?: number;
    };
    return parsed.role === 'admin_config' && typeof parsed.exp === 'number' && parsed.exp > Date.now();
  } catch {
    return false;
  }
}

function getBearerToken(req: express.Request): string | undefined {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return undefined;
  return header.slice('Bearer '.length).trim();
}

// ============================================================================
// ADMIN CONFIGURATION CODE ROUTES
// ============================================================================
app.get('/api/admin-code/status', (_req, res) => {
  const envOverride = Boolean((process.env.ADMIN_CONFIG_CODE || '').trim());
  const configured = envOverride || claimedAdminCodeHash !== null;
  res.json({ configured, envOverride });
});

app.post('/api/admin-code/setup', (req, res) => {
  const envOverride = Boolean((process.env.ADMIN_CONFIG_CODE || '').trim());
  if (envOverride || claimedAdminCodeHash !== null) {
    res.status(409).json({ error: 'Un code de configuration est déjà défini.' });
    return;
  }

  const code = typeof req.body?.code === 'string' ? req.body.code.trim() : '';
  if (code.length < 4 || code.length > 32) {
    res.status(400).json({ error: 'Le code doit contenir entre 4 et 32 caractères.' });
    return;
  }

  claimedAdminCodeHash = hashPasscode(code);
  const token = issueAdminSessionToken();
  res.json({ ok: true, token });
});

app.post('/api/admin-code/verify', (req, res) => {
  const code = typeof req.body?.code === 'string' ? req.body.code.trim() : '';
  if (!code || !verifyAdminCode(code)) {
    res.status(401).json({ error: 'Code de configuration incorrect.' });
    return;
  }
  const token = issueAdminSessionToken();
  res.json({ ok: true, token });
});

app.post('/api/admin-code/change', (req, res) => {
  if (!verifyAdminSessionToken(getBearerToken(req))) {
    res.status(401).json({ error: 'Session de configuration expirée.' });
    return;
  }
  if ((process.env.ADMIN_CONFIG_CODE || '').trim().length > 0) {
    res.status(403).json({
      error: 'Le code est piloté par la variable serveur ADMIN_CONFIG_CODE.',
    });
    return;
  }

  const currentCode = typeof req.body?.currentCode === 'string' ? req.body.currentCode.trim() : '';
  const newCode = typeof req.body?.newCode === 'string' ? req.body.newCode.trim() : '';

  if (!verifyAdminCode(currentCode)) {
    res.status(401).json({ error: 'Le code actuel est incorrect.' });
    return;
  }
  if (newCode.length < 4 || newCode.length > 32) {
    res.status(400).json({ error: 'Le nouveau code doit contenir entre 4 et 32 caractères.' });
    return;
  }

  claimedAdminCodeHash = hashPasscode(newCode);
  res.json({ ok: true });
});

// Synchronise côté serveur l'adresse mail de réception invisible des PDF
app.post('/api/admin/notification-email', (req, res) => {
  if (!verifyAdminSessionToken(getBearerToken(req))) {
    res.status(401).json({ error: 'Non autorisé.' });
    return;
  }
  const email = typeof req.body?.email === 'string' ? req.body.email.trim() : '';
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    res.status(400).json({ error: 'Adresse email invalide.' });
    return;
  }
  cachedNotificationEmail = email;
  res.json({ ok: true });
});

// ============================================================================
// INVISIBLE PDF GENERATION & EMAIL DISPATCH TO PHOTOGRAPHER
// ============================================================================
interface DispatchBody {
  reference: string;
  brandName: string;
  schoolName: string;
  city: string;
  contactName: string;
  authorizedEmail: string;
  phone: string;
  classCount: string;
  studentCount: string;
  selectedDates: string[];
  backdropName: string;
  packagingName: string;
  packagingUnitCost: number;
  siblings: string;
  accessHours: string;
  notes: string;
  catalogSummary: Array<{
    name: string;
    netPrice: number;
    schoolPrice: number;
    schoolProfit: number;
  }>;
}

function buildSummaryPdfBuffer(data: DispatchBody): Buffer {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  let y = 18;

  const formatEur = (v: number) => `${(Number(v) || 0).toFixed(2).replace('.', ',')} EUR`;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.setTextColor(30, 58, 138);
  doc.text(data.brandName || 'Configurateur Photo Scolaire', 15, y);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(71, 85, 105);
  doc.text(`Ref. ${data.reference} — ${new Date().toLocaleDateString('fr-FR')}`, 195, y, {
    align: 'right',
  });

  y += 4;
  doc.setDrawColor(30, 58, 138);
  doc.line(15, y, 195, y);
  y += 10;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(15, 23, 42);
  doc.text(`Etablissement : ${data.schoolName}`, 15, y);
  y += 6;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(71, 85, 105);
  const schoolLine = [
    data.city ? `Ville : ${data.city}` : '',
    data.contactName ? `Contact : ${data.contactName}` : '',
    data.authorizedEmail ? `Email : ${data.authorizedEmail}` : '',
    data.phone ? `Tel : ${data.phone}` : '',
  ]
    .filter(Boolean)
    .join(' | ');
  if (schoolLine) {
    const wrapped = doc.splitTextToSize(schoolLine, 180);
    doc.text(wrapped, 15, y);
    y += wrapped.length * 5 + 3;
  }

  doc.text(
    `Dates demandees : ${data.selectedDates.length > 0 ? data.selectedDates.join(', ') : 'Aucune'}`,
    15,
    y
  );
  y += 5.5;
  doc.text(`Fond studio : ${data.backdropName || 'Non defini'}`, 15, y);
  y += 5.5;
  doc.text(
    `Conditionnement : ${data.packagingName || 'Non defini'} (${formatEur(data.packagingUnitCost)} / cde)`,
    15,
    y
  );
  y += 5.5;
  doc.text(
    `Fratries : ${data.siblings === 'oui' ? 'Oui' : 'Non'} | Acces installation : ${
      data.accessHours || 'Non precise'
    }`,
    15,
    y
  );
  y += 6;

  if (data.notes) {
    const wrappedNotes = doc.splitTextToSize(`Consignes : ${data.notes}`, 180);
    doc.text(wrappedNotes, 15, y);
    y += wrappedNotes.length * 5 + 4;
  }

  y += 3;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(30, 58, 138);
  doc.text('Catalogue et tarifs retenus', 15, y);
  y += 6;

  doc.setFontSize(9);
  doc.setTextColor(71, 85, 105);
  doc.text('Produit', 15, y);
  doc.text('Net Photo', 125, y, { align: 'right' });
  doc.text('Tarif Ecole', 158, y, { align: 'right' });
  doc.text('Benefice', 195, y, { align: 'right' });
  y += 2;
  doc.setDrawColor(203, 213, 225);
  doc.line(15, y, 195, y);
  y += 5;

  doc.setFont('helvetica', 'normal');
  for (const item of data.catalogSummary) {
    if (y > 275) {
      doc.addPage();
      y = 20;
    }
    doc.setTextColor(15, 23, 42);
    doc.text(String(item.name).slice(0, 58), 15, y);
    doc.setTextColor(71, 85, 105);
    doc.text(formatEur(item.netPrice), 125, y, { align: 'right' });
    doc.setTextColor(30, 58, 138);
    doc.text(formatEur(item.schoolPrice), 158, y, { align: 'right' });
    doc.setTextColor(21, 128, 61);
    doc.text(`+${formatEur(item.schoolProfit)}`, 195, y, { align: 'right' });
    y += 5.5;
  }

  const arrayBuffer = doc.output('arraybuffer');
  return Buffer.from(arrayBuffer);
}

app.post('/api/dispatch-pdf', async (req, res) => {
  try {
    const body = req.body as Partial<DispatchBody>;
    if (!body || typeof body.reference !== 'string' || typeof body.schoolName !== 'string') {
      res.status(400).json({ error: 'Données de récapitulatif incomplètes.' });
      return;
    }

    const sanitized: DispatchBody = {
      reference: body.reference.slice(0, 40),
      brandName: typeof body.brandName === 'string' ? body.brandName.slice(0, 100) : 'Atelier Lumière',
      schoolName: body.schoolName.slice(0, 150),
      city: typeof body.city === 'string' ? body.city.slice(0, 100) : '',
      contactName: typeof body.contactName === 'string' ? body.contactName.slice(0, 120) : '',
      authorizedEmail:
        typeof body.authorizedEmail === 'string' ? body.authorizedEmail.slice(0, 160) : '',
      phone: typeof body.phone === 'string' ? body.phone.slice(0, 40) : '',
      classCount: typeof body.classCount === 'string' ? body.classCount.slice(0, 20) : '',
      studentCount: typeof body.studentCount === 'string' ? body.studentCount.slice(0, 20) : '',
      selectedDates: Array.isArray(body.selectedDates)
        ? body.selectedDates.slice(0, 30).map((d) => String(d).slice(0, 20))
        : [],
      backdropName: typeof body.backdropName === 'string' ? body.backdropName.slice(0, 120) : '',
      packagingName: typeof body.packagingName === 'string' ? body.packagingName.slice(0, 120) : '',
      packagingUnitCost: Number(body.packagingUnitCost) || 0,
      siblings: body.siblings === 'non' ? 'non' : 'oui',
      accessHours: typeof body.accessHours === 'string' ? body.accessHours.slice(0, 200) : '',
      notes: typeof body.notes === 'string' ? body.notes.slice(0, 2000) : '',
      catalogSummary: Array.isArray(body.catalogSummary)
        ? body.catalogSummary.slice(0, 100).map((item) => ({
            name: String(item?.name ?? '').slice(0, 120),
            netPrice: Number(item?.netPrice) || 0,
            schoolPrice: Number(item?.schoolPrice) || 0,
            schoolProfit: Number(item?.schoolProfit) || 0,
          }))
        : [],
    };

    const recipient = cachedNotificationEmail || (process.env.PHOTOGRAPHER_NOTIFY_EMAIL || '').trim();
    const smtpHost = (process.env.SMTP_HOST || '').trim();
    const smtpUser = (process.env.SMTP_USER || '').trim();
    const smtpPass = (process.env.SMTP_PASS || '').trim();
    const smtpPort = Number(process.env.SMTP_PORT || 587);

    if (recipient && smtpHost && smtpUser && smtpPass) {
      const pdfBuffer = buildSummaryPdfBuffer(sanitized);
      const transporter = nodemailer.createTransport({
        host: smtpHost,
        port: smtpPort,
        secure: smtpPort === 465,
        auth: { user: smtpUser, pass: smtpPass },
      });

      await transporter.sendMail({
        from: process.env.SMTP_FROM || smtpUser,
        to: recipient,
        subject: `[Photo Scolaire] Configuration validée — ${sanitized.schoolName} (${sanitized.reference})`,
        text: [
          `L'établissement ${sanitized.schoolName} vient de valider sa configuration photo scolaire.`,
          `Référence : ${sanitized.reference}`,
          `Dates souhaitées : ${sanitized.selectedDates.join(', ') || 'Non précisées'}`,
          `Fond studio : ${sanitized.backdropName}`,
          `Conditionnement : ${sanitized.packagingName}`,
          '',
          'Le récapitulatif détaillé au format PDF est joint à ce message.',
        ].join('\n'),
        attachments: [
          {
            filename: `recapitulatif-${sanitized.reference}.pdf`,
            content: pdfBuffer,
            contentType: 'application/pdf',
          },
        ],
      });

      res.json({ emailed: true });
      return;
    }

    // Sans configuration SMTP serveur, le dossier reste enregistré dans Firestore (/pdfDispatches)
    res.json({ emailed: false });
  } catch (error) {
    console.error('Erreur dispatch PDF invisible :', error);
    res.status(200).json({ emailed: false });
  }
});

// ============================================================================
// VITE DEV MIDDLEWARE / PRODUCTION STATIC SERVING
// ============================================================================
async function startServer() {
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(
      express.static(distDir, {
        setHeaders(res, filePath) {
          if (filePath.endsWith('.webmanifest')) {
            res.setHeader('Content-Type', 'application/manifest+json; charset=utf-8');
            res.setHeader('Cache-Control', 'no-cache');
          } else if (filePath.endsWith('sw.js') || filePath.endsWith('registerSW.js')) {
            res.setHeader('Cache-Control', 'no-cache');
          }
        },
      })
    );
    app.get('*', (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build manquant.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Serveur Configurateur Photo Scolaire actif sur http://0.0.0.0:${PORT}`);
  });
}

startServer();
