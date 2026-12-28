export type SchoolZone = 'A' | 'B' | 'C';

interface HolidayRange {
  start: string; // YYYY-MM-DD (premier jour sans classe)
  end: string;   // YYYY-MM-DD (dernier jour avant la reprise)
  zones: SchoolZone[];
  label: string;
}

// Couleurs officielles des zones scolaires en France
export const ZONE_METADATA: Record<
  SchoolZone,
  {
    label: string;
    academies: string;
    barClass: string;
    badgeClass: string;
  }
> = {
  A: {
    label: 'Zone A',
    academies: 'Besançon, Bordeaux, Clermont-Ferrand, Dijon, Grenoble, Limoges, Lyon, Poitiers',
    barClass: 'bg-orange-500',
    badgeClass: 'border-orange-300 bg-orange-50 text-orange-800',
  },
  B: {
    label: 'Zone B',
    academies:
      'Aix-Marseille, Amiens, Lille, Nancy-Metz, Nantes, Nice, Normandie, Orléans-Tours, Reims, Rennes, Strasbourg',
    barClass: 'bg-blue-600',
    badgeClass: 'border-blue-300 bg-blue-50 text-blue-800',
  },
  C: {
    label: 'Zone C',
    academies: 'Créteil, Montpellier, Paris, Toulouse, Versailles',
    barClass: 'bg-green-600',
    badgeClass: 'border-green-300 bg-green-50 text-green-800',
  },
};

// Dates officielles (Ministère de l'Éducation nationale) 2026-2027 et 2027-2028
const OFFICIAL_HOLIDAYS: HolidayRange[] = [
  // --- 2026 - 2027 ---
  { start: '2026-10-17', end: '2026-11-01', zones: ['A', 'B', 'C'], label: 'Toussaint' },
  { start: '2026-12-19', end: '2027-01-03', zones: ['A', 'B', 'C'], label: 'Noël' },
  { start: '2027-02-06', end: '2027-02-21', zones: ['C'], label: 'Hiver Zone C' },
  { start: '2027-02-13', end: '2027-02-28', zones: ['A'], label: 'Hiver Zone A' },
  { start: '2027-02-20', end: '2027-03-07', zones: ['B'], label: 'Hiver Zone B' },
  { start: '2027-04-03', end: '2027-04-18', zones: ['C'], label: 'Printemps Zone C' },
  { start: '2027-04-10', end: '2027-04-25', zones: ['A'], label: 'Printemps Zone A' },
  { start: '2027-04-17', end: '2027-05-02', zones: ['B'], label: 'Printemps Zone B' },
  { start: '2027-05-06', end: '2027-05-09', zones: ['A', 'B', 'C'], label: 'Pont Ascension' },
  { start: '2027-07-03', end: '2027-09-01', zones: ['A', 'B', 'C'], label: 'Été' },

  // --- 2027 - 2028 ---
  { start: '2027-10-23', end: '2027-11-07', zones: ['A', 'B', 'C'], label: 'Toussaint' },
  { start: '2027-12-18', end: '2028-01-02', zones: ['A', 'B', 'C'], label: 'Noël' },
  { start: '2028-02-05', end: '2028-02-20', zones: ['B'], label: 'Hiver Zone B' },
  { start: '2028-02-12', end: '2028-02-27', zones: ['C'], label: 'Hiver Zone C' },
  { start: '2028-02-19', end: '2028-03-05', zones: ['A'], label: 'Hiver Zone A' },
  { start: '2028-04-08', end: '2028-04-23', zones: ['B'], label: 'Printemps Zone B' },
  { start: '2028-04-15', end: '2028-05-01', zones: ['C'], label: 'Printemps Zone C' },
  { start: '2028-04-22', end: '2028-05-08', zones: ['A'], label: 'Printemps Zone A' },
  { start: '2028-05-25', end: '2028-05-28', zones: ['A', 'B', 'C'], label: 'Pont Ascension' },
  { start: '2028-07-04', end: '2028-08-31', zones: ['A', 'B', 'C'], label: 'Été' },
];

function getEasterSunday(year: number): Date {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return new Date(year, month - 1, day);
}

function formatYMD(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function isFrenchPublicHoliday(isoDate: string): boolean {
  const [yStr, mStr, dStr] = isoDate.split('-');
  const mmdd = `${mStr}-${dStr}`;
  if (
    mmdd === '01-01' ||
    mmdd === '05-01' ||
    mmdd === '05-08' ||
    mmdd === '07-14' ||
    mmdd === '08-15' ||
    mmdd === '11-01' ||
    mmdd === '11-11' ||
    mmdd === '12-25'
  ) {
    return true;
  }
  const year = Number(yStr);
  if (!year) return false;
  const easter = getEasterSunday(year);
  const addDays = (base: Date, days: number) => {
    const copy = new Date(base);
    copy.setDate(copy.getDate() + days);
    return formatYMD(copy);
  };
  return (
    isoDate === addDays(easter, 1) || // Lundi de Pâques
    isoDate === addDays(easter, 39) || // Jeudi de l'Ascension
    isoDate === addDays(easter, 50) // Lundi de Pentecôte
  );
}

export function getVacationZonesForDate(isoDate: string): SchoolZone[] {
  const zones = new Set<SchoolZone>();
  for (const h of OFFICIAL_HOLIDAYS) {
    if (isoDate >= h.start && isoDate <= h.end) {
      h.zones.forEach((z) => zones.add(z));
    }
  }
  return (['A', 'B', 'C'] as SchoolZone[]).filter((z) => zones.has(z));
}

export function isSchoolZoneOnHoliday(isoDate: string, schoolZone: SchoolZone = 'C'): boolean {
  if (isFrenchPublicHoliday(isoDate)) return true;
  return getVacationZonesForDate(isoDate).includes(schoolZone);
}
