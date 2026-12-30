export interface EmailNotificationConfig {
  googleAppsScriptUrl?: string;
  googleAppsScriptKey?: string;
  serviceId?: string;
  templateId?: string;
  publicKey?: string;
}

export async function sendEmailViaEmailJS(
  config: EmailNotificationConfig,
  params: {
    toEmail: string;
    subject: string;
    message: string;
    replyTo?: string;
  }
): Promise<boolean> {
  const toEmail = (params.toEmail || '').trim();
  if (!toEmail) return false;

  // 1. Priorité : votre Google Apps Script (envoi direct via votre Gmail)
  const scriptUrl = (config.googleAppsScriptUrl || '').trim();
  if (scriptUrl) {
    try {
      const res = await fetch(scriptUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({
          key: (config.googleAppsScriptKey || 'Lauser-Cal-2030').trim(),
          action: 'sendEmail',
          to: toEmail,
          subject: params.subject,
          body: params.message,
          replyTo: params.replyTo || toEmail,
        }),
      });
      if (res.ok) {
        const data = (await res.json()) as { ok?: boolean; emailed?: boolean };
        if (data.ok || data.emailed) return true;
      }
    } catch (err) {
      console.error('Erreur envoi email Google Apps Script :', err);
    }
  }

  // 2. Repli optionnel : EmailJS si configuré
  const serviceId = (config.serviceId || '').trim();
  const templateId = (config.templateId || '').trim();
  const publicKey = (config.publicKey || '').trim();

  if (!serviceId || !templateId || !publicKey) {
    return false;
  }

  try {
    const res = await fetch('https://api.emailjs.com/api/v1.0/email/send', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        service_id: serviceId,
        template_id: templateId,
        user_id: publicKey,
        template_params: {
          to_email: toEmail,
          subject: params.subject,
          message: params.message,
          reply_to: params.replyTo || toEmail,
        },
      }),
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function createCalendarEventViaAppsScript(
  config: { googleAppsScriptUrl?: string; googleAppsScriptKey?: string },
  params: {
    title: string;
    dates: string[];
    description?: string;
  }
): Promise<boolean> {
  const scriptUrl = (config.googleAppsScriptUrl || '').trim();
  if (!scriptUrl || params.dates.length === 0) return false;

  try {
    const res = await fetch(scriptUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({
        key: (config.googleAppsScriptKey || 'Lauser-Cal-2030').trim(),
        action: 'createEvent',
        title: params.title,
        dates: params.dates,
        description: params.description || '',
      }),
    });
    if (!res.ok) return false;
    const data = (await res.json()) as { ok?: boolean };
    return Boolean(data.ok);
  } catch (err) {
    console.error('Erreur ajout Google Calendar :', err);
    return false;
  }
}

export async function deleteCalendarEventViaAppsScript(
  config: { googleAppsScriptUrl?: string; googleAppsScriptKey?: string },
  params: {
    title: string;
    dates: string[];
    schoolName?: string;
  }
): Promise<boolean> {
  const scriptUrl = (config.googleAppsScriptUrl || '').trim();
  if (!scriptUrl || params.dates.length === 0) return false;

  try {
    const res = await fetch(scriptUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({
        key: (config.googleAppsScriptKey || 'Lauser-Cal-2030').trim(),
        action: 'deleteEvent',
        title: params.title,
        schoolName: params.schoolName || '',
        dates: params.dates,
      }),
    });
    if (!res.ok) return false;
    const data = (await res.json()) as { ok?: boolean };
    return Boolean(data.ok);
  } catch (err) {
    console.error('Erreur suppression Google Calendar :', err);
    return false;
  }
}
