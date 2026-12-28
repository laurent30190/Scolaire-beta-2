import { doc, getDoc } from 'firebase/firestore';
import { PHOTOGRAPHER_CONFIG } from '../config';
import { db } from '../firebase';
import { toISODateString } from '../utils/formatters';

export interface CalendarAvailabilityResult {
  unavailableDates: Set<string>;
  source: 'demo' | 'google-calendar' | 'ical-proxy' | 'apps-script';
}

async function getAppsScriptConfig(): Promise<{ url: string; key: string } | null> {
  try {
    const snap = await getDoc(doc(db, 'settings', 'emailConfig'));
    if (snap.exists()) {
      const data = snap.data() as {
        googleAppsScriptUrl?: string;
        googleAppsScriptKey?: string;
      };
      const url = (data.googleAppsScriptUrl || '').trim();
      if (url) {
        return {
          url,
          key: (data.googleAppsScriptKey || 'Lauser-Cal-2030').trim(),
        };
      }
    }
  } catch {
    // Ignore si non connecté ou hors ligne
  }
  return null;
}

/**
 * Récupère les dates indisponibles ("YYYY-MM-DD") pour un mois donné,
 * depuis votre Google Calendar privé (via Google Apps Script) + dates bloquées manuellement.
 * Aucun titre ni détail d'événement n'est jamais exposé.
 */
export async function getUnavailableDatesForMonth(
  year: number,
  monthIndex: number,
  manualBookedDates: string[] = []
): Promise<CalendarAvailabilityResult> {
  const merged = new Set<string>(manualBookedDates);

  // 1. Liaison prioritaire : votre Google Apps Script privé (Méthode A)
  const scriptCfg = await getAppsScriptConfig();
  if (scriptCfg) {
    try {
      const params = new URLSearchParams({
        key: scriptCfg.key,
        year: String(year),
        month: String(monthIndex + 1),
      });
      const response = await fetch(`${scriptCfg.url}?${params.toString()}`);
      if (response.ok) {
        const data = (await response.json()) as { ok?: boolean; busyDates?: string[] };
        if (data.ok && Array.isArray(data.busyDates)) {
          data.busyDates.forEach((d) => merged.add(d));
          return { unavailableDates: merged, source: 'apps-script' };
        }
      }
    } catch (error) {
      console.error('Erreur lecture Google Calendar (Apps Script) :', error);
    }
    return { unavailableDates: merged, source: 'apps-script' };
  }

  // 2. Repli mode démo si aucun lien Google Apps Script n'est encore configuré
  const { googleCalendar } = PHOTOGRAPHER_CONFIG;
  if (googleCalendar.useDemoData) {
    const demoSet = generateDemoUnavailableDates(year, monthIndex);
    demoSet.forEach((d) => merged.add(d));
    return { unavailableDates: merged, source: 'demo' };
  }

  return { unavailableDates: merged, source: 'google-calendar' };
}

function generateDemoUnavailableDates(year: number, monthIndex: number): Set<string> {
  const unavailable = new Set<string>();
  const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();

  for (let day = 1; day <= daysInMonth; day++) {
    const date = new Date(year, monthIndex, day);
    const weekday = date.getDay();
    if (weekday === 0 || weekday === 6) continue;
    const seed = (year * 31 + (monthIndex + 1) * 19 + day * 13) % 11;
    if (seed === 1 || seed === 4 || seed === 7 || seed === 10) {
      unavailable.add(toISODateString(date));
    }
  }

  return unavailable;
}
