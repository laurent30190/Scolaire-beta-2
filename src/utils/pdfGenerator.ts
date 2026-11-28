import { jsPDF } from 'jspdf';
import { formatEuro, formatFrenchDateLong } from './formatters';

export interface PdfSummaryData {
  reference: string;
  brandName: string;
  schoolName: string;
  city?: string;
  contactName?: string;
  authorizedEmail?: string;
  phone?: string;
  classCount?: string;
  studentCount?: string;
  selectedDates: string[];
  backdropName: string;
  packagingName: string;
  packagingUnitCost: number;
  siblings: 'oui' | 'non';
  accessHours: string;
  notes: string;
  catalogSummary: Array<{
    name: string;
    netPrice: number;
    schoolPrice: number;
    schoolProfit: number;
  }>;
  createdAtLabel?: string;
}

export function downloadSummaryPdf(data: PdfSummaryData): void {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  let y = 18;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.setTextColor(30, 58, 138);
  doc.text(data.brandName || 'Atelier Lumière', 15, y);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(71, 85, 105);
  const dateStr = data.createdAtLabel || new Intl.DateTimeFormat('fr-FR').format(new Date());
  doc.text(`Réf. ${data.reference} · ${dateStr}`, 195, y, { align: 'right' });

  y += 4;
  doc.setDrawColor(30, 58, 138);
  doc.setLineWidth(0.5);
  doc.line(15, y, 195, y);
  y += 10;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.setTextColor(15, 23, 42);
  doc.text(data.schoolName, 15, y);
  y += 6;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(71, 85, 105);
  const metaParts = [
    data.city ? `Ville : ${data.city}` : '',
    data.contactName ? `Responsable : ${data.contactName}` : '',
    data.authorizedEmail ? `Email : ${data.authorizedEmail}` : '',
    data.phone ? `Tél. : ${data.phone}` : '',
  ].filter(Boolean);

  if (metaParts.length > 0) {
    const wrapped = doc.splitTextToSize(metaParts.join(' · '), 180);
    doc.text(wrapped, 15, y);
    y += wrapped.length * 4.8 + 3;
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(30, 58, 138);
  doc.text('Conditions de prise de vue & conditionnement', 15, y);
  y += 6;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(51, 65, 85);

  const formattedDates =
    data.selectedDates.length > 0
      ? data.selectedDates.map((d) => formatFrenchDateLong(d)).join(', ')
      : 'Aucune date sélectionnée';
  const dateLines = doc.splitTextToSize(`Dates souhaitées : ${formattedDates}`, 180);
  doc.text(dateLines, 15, y);
  y += dateLines.length * 4.8 + 1;

  doc.text(`Fond photo : ${data.backdropName || 'Non défini'}`, 15, y);
  y += 5;
  doc.text(
    `Conditionnement : ${data.packagingName || 'Non défini'} (${formatEuro(
      data.packagingUnitCost
    )} / commande)`,
    15,
    y
  );
  y += 5;
  doc.text(
    `Fratries : ${data.siblings === 'oui' ? 'Oui' : 'Non'} · Accès installation : ${
      data.accessHours || 'Non précisé'
    }`,
    15,
    y
  );
  y += 6;

  if (data.notes) {
    const notesLines = doc.splitTextToSize(`Consignes particulières : ${data.notes}`, 180);
    doc.text(notesLines, 15, y);
    y += notesLines.length * 4.8 + 3;
  }

  y += 3;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(30, 58, 138);
  doc.text(`Catalogue retenu (${data.catalogSummary.length} produits)`, 15, y);
  y += 6;

  doc.setFontSize(9);
  doc.setTextColor(71, 85, 105);
  doc.text('Produit', 15, y);
  doc.text('Net Photographe', 132, y, { align: 'right' });
  doc.text('Tarif Familles', 163, y, { align: 'right' });
  doc.text('Bénéfice École', 195, y, { align: 'right' });
  y += 2;
  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(0.3);
  doc.line(15, y, 195, y);
  y += 5.5;

  doc.setFont('helvetica', 'normal');
  for (const item of data.catalogSummary) {
    if (y > 275) {
      doc.addPage();
      y = 20;
    }
    doc.setTextColor(15, 23, 42);
    doc.text(item.name.slice(0, 60), 15, y);
    doc.setTextColor(100, 116, 139);
    doc.text(formatEuro(item.netPrice), 132, y, { align: 'right' });
    doc.setTextColor(30, 58, 138);
    doc.text(formatEuro(item.schoolPrice), 163, y, { align: 'right' });
    doc.setTextColor(21, 128, 61);
    doc.text(`+${formatEuro(item.schoolProfit)}`, 195, y, { align: 'right' });
    y += 5.5;
  }

  doc.save(`recapitulatif-photo-${data.reference}.pdf`);
}
