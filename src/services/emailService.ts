export interface EmailNotificationConfig {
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
  const serviceId = (config.serviceId || '').trim();
  const templateId = (config.templateId || '').trim();
  const publicKey = (config.publicKey || '').trim();
  const toEmail = (params.toEmail || '').trim();

  if (!serviceId || !templateId || !publicKey || !toEmail) {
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
