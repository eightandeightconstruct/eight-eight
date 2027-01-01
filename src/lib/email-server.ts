import { createClient } from '@supabase/supabase-js';

export type EmailNotificationPayload = {
  notificationId?: string | null;
  title: string;
  body: string;
  url?: string | null;
  category?: string | null;
  severity?: string | null;
  entityType?: string | null;
};

export type EmailDispatchResult = {
  sent: boolean;
  skipped?: string;
  error?: string;
  messageId?: string;
  sentTo?: string;
  redirected?: boolean;
};

type ProfileRow = {
  id: string;
  email: string | null;
  full_name: string | null;
  account_status: string | null;
};

type SeverityStyle = {
  label: string;
  bg: string;
  fg: string;
  border: string;
};

function getServiceSupabase() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const serviceKey = (process.env.SUPABASE_SECRET_KEY?.trim() || process.env.SUPABASE_SERVICE_ROLE_KEY?.trim());
  if (!url || !serviceKey) return null;

  return createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function safePortalPath(raw?: string | null): string {
  if (!raw) return '/portal/notifications';
  const trimmed = raw.trim();
  if (!trimmed.startsWith('/portal')) return '/portal/notifications';
  if (trimmed.startsWith('//')) return '/portal/notifications';
  if (/[\r\n\t\\]/.test(trimmed)) return '/portal/notifications';
  return trimmed;
}

function normalizeBaseUrl(): string {
  const candidates = [
    process.env.NEXT_PUBLIC_APP_URL,
    process.env.NEXT_PUBLIC_SITE_URL,
    process.env.VERCEL_PROJECT_PRODUCTION_URL,
    process.env.VERCEL_URL,
  ];

  for (const raw of candidates) {
    const val = raw?.trim();
    if (!val) continue;
    const withProtocol =
      val.startsWith('http://') || val.startsWith('https://')
        ? val
        : `https://${val}`;
    try {
      const parsed = new URL(withProtocol);
      if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
        return parsed.origin;
      }
    } catch {
      // ignore invalid URL candidate
    }
  }

  return '';
}

function parseCsvEnv(name: string): string[] {
  const raw = process.env[name]?.trim();
  if (!raw) return [];
  return raw
    .split(',')
    .map((entry) => entry.trim().toLowerCase())
    .filter(Boolean);
}

function categoryLabel(category?: string | null): string {
  switch ((category ?? '').toLowerCase()) {
    case 'inquiry':
      return 'Website Inquiry';
    case 'quotation':
      return 'Quotation';
    case 'field_report':
      return 'Field Report';
    case 'assignment':
      return 'Assignment';
    case 'expense':
      return 'Expense Request';
    case 'finance':
      return 'Finance';
    case 'website_media':
      return 'Website Media';
    case 'document':
      return 'Document';
    case 'equipment':
      return 'Equipment & Stock';
    case 'permission':
      return 'Access & Staff';
    case 'career':
      return 'Careers Application';
    case 'video_call':
      return 'Video Call Booking';
    case 'public_project':
      return 'Public Portfolio';
    case 'testimonial':
      return 'Testimonial';
    default:
      return 'Portal Alert';
  }
}

function severityStyle(severity?: string | null): SeverityStyle {
  switch ((severity ?? '').toLowerCase()) {
    case 'success':
      return { label: 'Completed / Approved', bg: '#ecfdf5', fg: '#065f46', border: '#a7f3d0' };
    case 'warning':
      return { label: 'Action Needed', bg: '#fffbeb', fg: '#92400e', border: '#fde68a' };
    case 'urgent':
      return { label: 'Urgent', bg: '#fef2f2', fg: '#991b1b', border: '#fecaca' };
    default:
      return { label: 'Update', bg: '#f0f9ff', fg: '#075985', border: '#bae6fd' };
  }
}

function formatLagosTimestamp(): string {
  try {
    return new Intl.DateTimeFormat('en-NG', {
      dateStyle: 'medium',
      timeStyle: 'short',
      timeZone: 'Africa/Lagos',
    }).format(new Date());
  } catch {
    return new Date().toISOString();
  }
}

function shouldSendEmailFor(payload: EmailNotificationPayload): string | null {
  if (process.env.EMAIL_ENABLED?.trim().toLowerCase() === 'false') {
    return 'email_disabled';
  }

  const allowedSeverities = parseCsvEnv('EMAIL_NOTIFY_SEVERITIES');
  if (allowedSeverities.length > 0) {
    const sev = (payload.severity ?? 'info').toLowerCase();
    if (!allowedSeverities.includes(sev)) {
      return 'severity_filtered';
    }
  }

  const allowedCategories = parseCsvEnv('EMAIL_NOTIFY_CATEGORIES');
  if (allowedCategories.length > 0) {
    const cat = (payload.category ?? 'system').toLowerCase();
    if (!allowedCategories.includes(cat)) {
      return 'category_filtered';
    }
  }

  const skippedEntities = parseCsvEnv('EMAIL_SKIP_ENTITY_TYPES');
  if (skippedEntities.length > 0 && payload.entityType) {
    if (skippedEntities.includes(payload.entityType.toLowerCase())) {
      return 'entity_filtered';
    }
  }

  return null;
}

function renderNotificationEmail(params: {
  recipientName: string;
  title: string;
  body: string;
  category?: string | null;
  severity?: string | null;
  portalUrl: string | null;
}): { subject: string; html: string; text: string } {
  const cat = categoryLabel(params.category);
  const style = severityStyle(params.severity);
  const isUrgent = (params.severity ?? '').toLowerCase() === 'urgent';
  const subjectPrefix = isUrgent ? '[URGENT] ' : '';
  const subject = `${subjectPrefix}${params.title} — Eight&Eight`;
  const when = formatLagosTimestamp();

  const safeName = escapeHtml(params.recipientName || 'Team member');
  const safeTitle = escapeHtml(params.title);
  const safeBody = escapeHtml(params.body);
  const safeCat = escapeHtml(cat);
  const safeWhen = escapeHtml(when);

  const ctaHtml = params.portalUrl
    ? `<div style="margin-top:24px;">
         <a href="${escapeHtml(params.portalUrl)}"
            style="display:inline-block;background:#0f2342;color:#ffffff;text-decoration:none;font-weight:700;font-size:13px;padding:11px 20px;border-radius:8px;border:1px solid #0f2342;">
           Open in Portal &rarr;
         </a>
       </div>`
    : '';

  const html = `<!doctype html>
<html lang="en">
  <body style="margin:0;padding:0;background:#f1f5f9;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif;color:#0f172a;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="padding:28px 14px;">
      <tr>
        <td align="center">
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;background:#ffffff;border-radius:14px;overflow:hidden;border:1px solid #e2e8f0;">
            <tr>
              <td style="background:#0f2342;padding:18px 24px;border-bottom:3px solid #d4a017;">
                <span style="color:#d4a017;font-size:12px;font-weight:800;letter-spacing:0.12em;text-transform:uppercase;">
                  Eight&amp;Eight Portal
                </span>
              </td>
            </tr>
            <tr>
              <td style="padding:24px;">
                <p style="margin:0 0 12px 0;">
                  <span style="display:inline-block;background:${style.bg};color:${style.fg};border:1px solid ${style.border};border-radius:999px;padding:3px 10px;font-size:11px;font-weight:700;letter-spacing:0.04em;text-transform:uppercase;">
                    ${safeCat} &middot; ${escapeHtml(style.label)}
                  </span>
                </p>
                <h1 style="margin:0 0 10px 0;font-size:19px;line-height:1.35;color:#0f172a;">
                  ${safeTitle}
                </h1>
                <p style="margin:0 0 10px 0;font-size:13px;color:#475569;">
                  Hello ${safeName},
                </p>
                <p style="margin:0;font-size:14px;line-height:1.6;color:#1e293b;">
                  ${safeBody}
                </p>
                ${ctaHtml}
                <p style="margin:24px 0 0 0;padding-top:14px;border-top:1px solid #e2e8f0;font-size:11px;color:#64748b;">
                  Sent ${safeWhen} (WAT) &middot; Automated alert from Eight&amp;Eight Operations Portal.
                </p>
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;

  const textLines = [
    `Eight&Eight Portal — ${cat}`,
    '',
    params.title,
    '',
    `Hello ${params.recipientName || 'Team member'},`,
    params.body,
    '',
    ...(params.portalUrl ? [`Open in Portal: ${params.portalUrl}`, ''] : []),
    `Sent ${when} (WAT)`,
  ];

  return { subject, html, text: textLines.join('\n') };
}

export async function sendEmailNotificationToUser(
  userId: string,
  payload: EmailNotificationPayload,
  options?: { bypassFilters?: boolean }
): Promise<EmailDispatchResult> {
  if (!options?.bypassFilters) {
    const skipReason = shouldSendEmailFor(payload);
    if (skipReason) {
      return { sent: false, skipped: skipReason };
    }
  }

  const apiKey = process.env.RESEND_API_KEY?.trim();
  const fromEmail = process.env.RESEND_FROM_EMAIL?.trim();
  if (!apiKey || !fromEmail) {
    return { sent: false, skipped: 'resend_not_configured' };
  }

  const supabase = getServiceSupabase();
  if (!supabase) {
    return { sent: false, skipped: 'service_role_missing' };
  }

  const { data, error } = await supabase
    .from('profiles')
    .select('id, email, full_name, account_status')
    .eq('id', userId)
    .maybeSingle();

  if (error || !data) {
    return { sent: false, skipped: 'profile_not_found' };
  }

  const profile = data as ProfileRow;
  if (profile.account_status !== 'active') {
    return { sent: false, skipped: 'account_inactive' };
  }

  const intendedTo = profile.email?.trim();
  if (!intendedTo) {
    return { sent: false, skipped: 'recipient_email_missing' };
  }

  const devOverride = process.env.EMAIL_DEV_OVERRIDE_TO?.trim();
  const recipientTo = devOverride || intendedTo;
  const redirected = Boolean(devOverride && devOverride.toLowerCase() !== intendedTo.toLowerCase());

  const baseUrl = normalizeBaseUrl();
  const portalUrl = baseUrl ? `${baseUrl}${safePortalPath(payload.url)}` : null;

  const rendered = renderNotificationEmail({
    recipientName: profile.full_name?.trim() || 'Team member',
    title: payload.title.trim() || 'Eight&Eight Alert',
    body: payload.body.trim() || 'Open the portal to review this update.',
    category: payload.category ?? null,
    severity: payload.severity ?? null,
    portalUrl,
  });

  const finalSubject = redirected ? `[DEV -> ${intendedTo}] ${rendered.subject}` : rendered.subject;

  const requestBody: Record<string, unknown> = {
    from: fromEmail,
    to: [recipientTo],
    subject: finalSubject,
    html: rendered.html,
    text: rendered.text,
  };

  const replyTo = process.env.EMAIL_REPLY_TO?.trim();
  if (replyTo) {
    requestBody.reply_to = replyTo;
  }

  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(requestBody),
      signal: AbortSignal.timeout(8000),
    });

    const json = (await res.json().catch(() => null)) as
      | { id?: string; message?: string; name?: string }
      | null;

    if (!res.ok) {
      const detail = json?.message || json?.name || `HTTP ${res.status}`;
      return {
        sent: false,
        error: `Resend rejected email: ${String(detail).slice(0, 180)}`,
      };
    }

    const result: EmailDispatchResult = {
      sent: true,
      sentTo: recipientTo,
      redirected,
    };
    if (json?.id) {
      result.messageId = json.id;
    }
    return result;
  } catch (err) {
    return {
      sent: false,
      error: err instanceof Error ? err.message.slice(0, 180) : 'Email request failed',
    };
  }
}