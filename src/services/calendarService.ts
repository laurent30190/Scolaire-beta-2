import { PHOTOGRAPHER_CONFIG } from '../config';
import { toISODateString } from '../utils/formatters';

export interface CalendarAvailabilityResult {
  unavailableDates: Set<string>;
  source: 'demo' | 'google-calendar' | 'ical-proxy';
}

/**
 * Récupère uniquement les dates indisponibles ("YYYY-MM-DD") pour un mois donné,
 * combinées aux dates bloquées manuellement par le photographe dans Configuration.
 * Aucun titre ni détail d'événement n'est jamais exposé.
 */
export async function getUnavailableDatesForMonth(
  year: number,
  monthIndex: number,
  manualBookedDates: string[] = []
): Promise<CalendarAvailabilityResult> {
  const { googleCalendar } = PHOTOGRAPHER_CONFIG;
  const merged = new Set<string>(manualBookedDates);

  if (googleCalendar.useDemoData) {
    const demoSet = generateDemoUnavailableDates(year, monthIndex);
    demoSet.forEach((d) => merged.add(d));
    return { unavailableDates: merged, source: 'demo' };
  }

  if (googleCalendar.icalProxyEndpoint) {
    try {
      const params = new URLSearchParams({
        year: String(year),
        month: String(monthIndex + 1),
      });
      const response = await fetch(`${googleCalendar.icalProxyEndpoint}?${params.toString()}`);
      if (!response.ok) throw new Error(`Erreur proxy iCal (${response.status})`);
      const data = (await response.json()) as { busyDates?: string[] };
      (data.busyDates ?? []).forEach((d) => merged.add(d));
      return { unavailableDates: merged, source: 'ical-proxy' };
    } catch (error) {
      console.error('Erreur iCal proxy :', error);
    }
  }

  const apiKey =
    (import.meta.env.VITE_GOOGLE_CALENDAR_API_KEY as string | undefined) || googleCalendar.apiKey;

  if (apiKey && googleCalendar.calendarId) {
    try {
      const startOfMonth = new Date(year, monthIndex, 1, 0, 0, 0);
      const endOfMonth = new Date(year, monthIndex + 1, 0, 23, 59, 59);

      const response = await fetch(
        `https://www.googleapis.com/calendar/v3/freeBusy?key=${encodeURIComponent(apiKey)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            timeMin: startOfMonth.toISOString(),
            timeMax: endOfMonth.toISOString(),
            timeZone: 'Europe/Paris',
            items: [{ id: googleCalendar.calendarId }],
          }),
        }
      );

      if (response.ok) {
        const data = (await response.json()) as {
          calendars?: Record<string, { busy?: Array<{ start: string; end: string }> }>;
        };
        const busySlots = data.calendars?.[googleCalendar.calendarId]?.busy ?? [];
        for (const slot of busySlots) {
          const cursor = new Date(slot.start);
          const end = new Date(slot.end);
          cursor.setHours(0, 0, 0, 0);
          end.setHours(0, 0, 0, 0);
          while (cursor <= end) {
            merged.add(toISODateString(cursor));
            cursor.setDate(cursor.getDate() + 1);
          }
        }
        return { unavailableDates: merged, source: 'google-calendar' };
      }
    } catch (error) {
      console.error('Erreur Google Calendar freeBusy :', error);
    }
  }

  const demoSet = generateDemoUnavailableDates(year, monthIndex);
  demoSet.forEach((d) => merged.add(d));
  return { unavailableDates: merged, source: 'demo' };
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
