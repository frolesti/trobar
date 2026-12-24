'use strict';

const { background: grana } = require('../app/src/theme/brandColors.json');
const palette = require('../brand/palette.json');
const contactEmails = require('../app/src/data/contactEmails.json');
const { getEmailDesign } = require('./artDirection.cjs');
const { cream, ink, muted, night, nightCard, nightMuted } = palette;
const darkRules = [
  ['.email-background', `background-color:${night}!important;`],
  ['.email-card', `background-color:${nightCard}!important;`],
  ['.email-heading,.email-value', `color:${cream}!important;`],
  ['.email-copy', `color:${cream}!important;`],
  ['.email-muted', `color:${nightMuted}!important;`],
  ['.email-summary', `background-color:${grana}!important;`],
  ['.email-message-panel', `background-color:${grana}!important;`],
  ['.email-summary .email-summary-label', `color:${cream}!important;`],
  ['.email-link', `color:${cream}!important;`],
  ['.email-cta-bg,.email-cta', `background-color:${cream}!important;background-image:none!important;border-color:${cream}!important;color:${grana}!important;`],
];
const darkCss = prefix => darkRules.map(([selectors, rules]) =>
  `${selectors.split(',').map(selector => prefix + selector).join(',')}{${rules}}`).join('\n');

function escapeHtml(value) {
  return value.replace(/[&<>"']/g, (character) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[character]));
}

function singleLine(value, field) {
  if (typeof value !== 'string' || /[\u0000-\u001f\u007f-\u009f\u2028\u2029]/u.test(value)) {
    throw new TypeError(`${field} must be a single-line string`);
  }
  return value;
}

function httpsUrl(value, field) {
  singleLine(value, field);
  if (value !== value.trim() || !/^https:\/\//i.test(value) || /%0[ad]/i.test(value)) {
    throw new TypeError(`${field} must be an absolute HTTPS URL`);
  }
  let url;
  try {
    url = new URL(value);
  } catch {
    throw new TypeError(`${field} must be an absolute HTTPS URL`);
  }
  if (url.protocol !== 'https:' || !url.hostname || url.username || url.password) {
    throw new TypeError(`${field} must be an HTTPS URL without credentials`);
  }
  return url;
}

function trustedActionUrl(value, allowedActionOrigins) {
  if (!Array.isArray(allowedActionOrigins) || allowedActionOrigins.length === 0) {
    throw new TypeError('allowedActionOrigins must contain trusted HTTPS origins');
  }
  const origins = allowedActionOrigins.map((origin) => {
    const url = httpsUrl(origin, 'allowedActionOrigins');
    if (url.pathname !== '/' || url.search || url.hash) {
      throw new TypeError('allowedActionOrigins must contain origins, not paths');
    }
    return url.origin;
  });
  const action = httpsUrl(value, 'actionUrl');
  if (!origins.includes(action.origin)) throw new TypeError('actionUrl origin is not allowed');
  return action.href;
}

function formatGreeting(displayName = '') {
  const name = singleLine(displayName, 'displayName').trim();
  if (name.length > 120) throw new TypeError('displayName is too long');
  return name ? `Hola, ${name}!` : 'Hola!';
}

/** Shared presentation only. Delivery and trusted URLs belong to the server. */
function renderEmail({
  subject, preheader, title, greeting = '', message, paragraphs = [], logoUrl,
  action, allowedActionOrigins, actionHint = '', notice = '',
  summary, details = [], secondaryAction,
  channel = 'support',
  footerNote = '',
  design = 'service',
}) {
  const composition = getEmailDesign(design);
  const summarySize = composition.summary === 'amount' ? '42px;line-height:48px'
    : composition.summary === 'date' ? '28px;line-height:36px' : '22px;line-height:30px';
  const personalReply = composition.layout === 'reply';
  const attention = composition.layout === 'attention';
  for (const [field, value] of Object.entries({ subject, preheader, title, message })) {
    if (!singleLine(value, field).trim()) throw new TypeError(`${field} must not be empty`);
  }
  for (const [field, value] of Object.entries({ greeting, actionHint, notice, footerNote })) singleLine(value, field);
  if (!Array.isArray(paragraphs) || paragraphs.length > 4) throw new TypeError('Invalid email paragraphs');
  for (const paragraph of paragraphs) {
    if (!singleLine(paragraph, 'paragraph').trim()) throw new TypeError('Empty email paragraph');
  }
  if (!Object.hasOwn(contactEmails, channel)) throw new TypeError('Unknown email channel');
  if (!Array.isArray(details) || details.length > 12) throw new TypeError('Invalid email details');
  for (const item of [...details, ...(summary ? [summary] : [])]) {
    for (const key of ['label', 'value']) {
      if (!singleLine(item[key], key).trim()) throw new TypeError(`Empty ${key}`);
    }
  }
  const logo = httpsUrl(logoUrl, 'logoUrl');
  const brandLogo = /^https:\/\/www\.trobar\.cat\/assets\/logos\/logo-(?:red|brand)\.png$/.test(logo.href)
    ? 'https://www.trobar.cat/assets/logos/brand-lockup-grana.png' : logo.href;
  const instagramUrl = 'https://www.instagram.com/trobarapp/';
  const publicUrl = 'https://www.trobar.cat';
  const sharing = [
    { name: 'WhatsApp', icon: 'whatsapp', url: `https://wa.me/?text=${encodeURIComponent(`Troba on veure el Barça amb troBar. ${publicUrl}`)}` },
    { name: 'Facebook', icon: 'facebook', url: `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(publicUrl)}` },
    { name: 'Twitter', icon: 'twitter', url: `https://twitter.com/intent/tweet?url=${encodeURIComponent(publicUrl)}&text=${encodeURIComponent('El partit es viu al bar. Descobreix troBar.')}` },
  ];
  const actionUrl = action ? trustedActionUrl(action.url, allowedActionOrigins) : null;
  if (action && !singleLine(action.label, 'action.label').trim()) throw new TypeError('action.label must not be empty');
  const secondaryUrl = secondaryAction ? trustedActionUrl(secondaryAction.url, allowedActionOrigins) : null;
  if (secondaryAction && !singleLine(secondaryAction.label, 'secondaryAction.label').trim()) throw new TypeError('Empty secondary action');
  const link = actionUrl ? escapeHtml(actionUrl) : '';
  const text = [
    title, greeting, message, ...paragraphs, summary ? `${summary.label}: ${summary.value}` : '',
    ...details.map(item => `${item.label}: ${item.value}`),
    action ? `${action.label}:\n${actionUrl}` : '', actionHint,
    secondaryAction ? `${secondaryAction.label}:\n${secondaryUrl}` : '', notice,
    'troBar', footerNote, 'Comparteix troBar', ...sharing.map(item => `${item.name}: ${item.url}`),
    'Segueix-nos', `Instagram: ${instagramUrl}`,
  ].filter(Boolean).join('\n\n');

  const html = `<!doctype html>
<html lang="ca">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="color-scheme" content="light dark">
  <meta name="supported-color-schemes" content="light dark">
  <meta name="referrer" content="no-referrer">
  <title>${escapeHtml(subject)}</title>
  <style>
    :root{color-scheme:light dark;supported-color-schemes:light dark;}
    @media(max-width:420px){
      .email-content-padding{padding-left:22px!important;padding-right:22px!important;}
      .email-heading{font-size:30px!important;line-height:36px!important;}
    }
    @media(prefers-color-scheme:dark){
      ${darkCss('')}
    }
    ${darkCss('[data-ogsc] ')}
    u + .body .gmail-blend-screen{background:#000;mix-blend-mode:screen;}
    u + .body .gmail-blend-difference{background:#000;mix-blend-mode:difference;}
  </style>
  <!--[if mso]><style>.email-heading{font-family:Arial,Helvetica,sans-serif!important;}</style><![endif]-->
</head>
<body class="body email-background" style="margin:0;padding:0;background-color:${cream};color:${ink};font-family:Arial,Helvetica,sans-serif;-webkit-text-size-adjust:100%;word-wrap:break-word;overflow-wrap:anywhere;">
  <div style="display:none;font-size:1px;color:${cream};line-height:1px;max-height:0;max-width:0;opacity:0;overflow:hidden;mso-hide:all;">${escapeHtml(preheader)}</div>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" class="email-background" bgcolor="${cream}" style="width:100%;background-color:${cream};">
    <tr><td align="center" style="padding:20px 16px 12px;">
      <!--[if mso]><table role="presentation" width="560" cellpadding="0" cellspacing="0" border="0"><tr><td><![endif]-->
      <table data-email-layout="${composition.layout}" align="center" role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" class="email-card" bgcolor="${cream}" style="width:100%;max-width:560px;margin:0 auto;table-layout:fixed;background-color:${cream};border:1px solid rgba(122,0,51,0.08);border-radius:42px 18px 42px 18px;box-shadow:0 16px 48px rgba(41,18,28,0.13),0 2px 8px rgba(41,18,28,0.06);">
        <tr><td data-email-header align="center" style="padding:28px 28px 18px;text-align:center;">
          <table role="presentation" align="center" cellpadding="0" cellspacing="0" border="0" bgcolor="${cream}" style="background-color:${cream};background-image:linear-gradient(${cream},${cream});border-radius:24px;"><tr>
            <td style="padding:8px 12px;"><img src="${escapeHtml(brandLogo)}" alt="troBar — mascota i Monofett" width="84" height="96" style="display:block;width:84px;height:96px;object-fit:contain;border:0;"></td>
          </tr></table>
        </td></tr>
        <tr><td data-email-content class="email-content-padding" align="left" style="padding:12px 28px 32px;text-align:left;">
          <h1 class="email-heading" style="margin:0 0 24px;font-family:Georgia,'Times New Roman',serif;font-size:${composition.layout === 'receipt' ? '32px;line-height:38px' : '36px;line-height:42px'};font-weight:400;color:${grana};">${escapeHtml(title)}</h1>
          ${greeting ? `<p data-email-greeting class="email-copy" style="margin:0 0 12px;font-size:16px;line-height:24px;color:${ink};">${escapeHtml(greeting)}</p>` : ''}
          <p data-email-message class="email-copy${personalReply ? ' email-message-panel' : ''}" style="margin:0 0 20px;${personalReply ? "padding:20px;background-color:#ead5dc;border-radius:4px 24px 24px 24px;font-family:Georgia,'Times New Roman',serif;font-size:20px;line-height:30px;" : 'font-size:16px;line-height:26px;'}color:${ink};">${escapeHtml(message)}</p>
          ${summary ? `<table data-email-summary data-email-priority="${composition.summary || 'change'}" class="email-summary" role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${grana}" style="margin:0 0 24px;background-color:${grana};border-radius:24px 8px 24px 8px;table-layout:fixed;text-align:left;"><tr><td style="padding:20px;">
            <p class="email-summary-label" style="margin:0 0 8px;font-size:13px;line-height:20px;color:${cream};">${escapeHtml(summary.label)}</p>
            <p class="email-value" style="margin:0;font-family:${composition.summary === 'date' ? "Georgia,'Times New Roman',serif" : 'Arial,Helvetica,sans-serif'};font-size:${summarySize};font-weight:${composition.summary === 'date' ? '400' : '700'};font-variant-numeric:tabular-nums;color:${cream};">${escapeHtml(summary.value)}</p>
          </td></tr></table>` : ''}
${paragraphs.map(paragraph => `          <p data-email-paragraph class="email-copy" style="margin:0 0 20px;font-size:16px;line-height:26px;color:${ink};">${escapeHtml(paragraph)}</p>`).join('\n')}
${details.length ? `          <table data-email-details role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:4px 0 12px;table-layout:fixed;text-align:left;">
            ${details.map((item, index) => `<tr${index === composition.featuredDetail ? ' data-email-featured-detail' : ''}><td style="padding:0 0 20px;">
              <p class="email-detail-label email-muted" style="margin:0 0 4px;font-size:12px;line-height:18px;color:${muted};">${escapeHtml(item.label)}</p>
              <p class="email-detail-value email-value" style="margin:0;font-size:${index === composition.featuredDetail ? '20px;line-height:28px;font-weight:700' : '15px;line-height:23px;font-weight:400'};font-variant-numeric:tabular-nums;color:${index === composition.featuredDetail ? grana : ink};">${escapeHtml(item.value)}</p>
            </td></tr>`).join('')}
          </table>` : ''}
          ${action ? `<table role="presentation" align="center" cellpadding="0" cellspacing="0" border="0" style="max-width:100%;margin:0 auto 12px;">
            <tr><td class="email-cta-bg" align="center" bgcolor="${grana}" style="background-color:${grana};background-image:linear-gradient(${grana},${grana});border-radius:999px;mso-padding-alt:14px 22px;">
              <a data-email-action class="email-cta" href="${link}" style="display:block;padding:14px 22px;border:1px solid transparent;border-radius:999px;color:${cream};font-size:16px;line-height:24px;font-weight:bold;text-align:center;text-decoration:none;"><span class="gmail-blend-screen" style="display:block;"><span class="gmail-blend-difference" style="display:block;">${escapeHtml(action.label)}</span></span></a>
            </td></tr>
          </table>` : ''}
          ${actionHint ? `<p data-email-action-hint class="email-muted" style="max-width:360px;margin:0 auto;font-size:13px;line-height:20px;text-align:center;color:${muted};">${escapeHtml(actionHint)}</p>` : ''}
          ${secondaryAction ? `<p style="margin:0 0 12px;font-size:14px;line-height:22px;"><a data-email-secondary class="email-link" href="${escapeHtml(secondaryUrl)}" style="display:inline-block;padding:10px 0;color:${grana};text-decoration:underline;">${escapeHtml(secondaryAction.label)}</a></p>` : ''}
          ${notice ? `<p data-email-notice class="${attention ? 'email-copy' : 'email-muted'}" style="margin:28px 0 0;font-size:${attention ? '15px' : '13px'};line-height:22px;font-weight:${attention ? '700' : '400'};color:${attention ? ink : muted};">${escapeHtml(notice)}</p>` : ''}
        </td></tr>
      <tr><td style="padding:0 16px 16px;">
      <table data-email-footer class="email-card" role="presentation" align="center" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${cream}" style="width:100%;max-width:560px;margin:0 auto;background-color:${cream};">
        <tr><td align="center" style="padding:8px 4px 4px;text-align:center;">
            ${footerNote ? `<p class="email-muted" style="margin:0 0 20px;font-size:12px;line-height:19px;color:${muted};">${escapeHtml(footerNote)}</p>` : ''}
            <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;table-layout:fixed;"><tr>
              <td width="65%" align="center" valign="top" style="width:65%;">
                <table data-email-share role="presentation" align="center" cellpadding="0" cellspacing="0" border="0" style="margin:0 auto;">
                  <tr><td colspan="3" align="center" class="email-muted" style="padding:0 0 10px;font-size:12px;line-height:18px;color:${muted};">Comparteix troBar</td></tr>
                  <tr>${sharing.map(item => `<td style="padding:0 2px;"><a href="${escapeHtml(item.url)}" aria-label="Compartir troBar a ${item.name}" style="display:inline-block;padding:10px;background-color:${grana};border-radius:999px;line-height:24px;"><img src="https://www.trobar.cat/assets/logos/${item.icon}-email-cream.png" alt="Compartir a ${item.name}" width="24" height="24" style="display:block;width:24px;height:24px;border:0;"></a></td>`).join('')}</tr>
                </table>
              </td>
              <td width="35%" align="center" valign="top" style="width:35%;">
                <table data-email-follow role="presentation" align="center" cellpadding="0" cellspacing="0" border="0" style="margin:0 auto;">
                  <tr><td align="center" class="email-muted" style="padding:0 0 10px;font-size:12px;line-height:18px;color:${muted};">Segueix-nos</td></tr>
                  <tr><td align="center"><a href="${instagramUrl}" aria-label="Seguir troBar a Instagram" style="display:inline-block;padding:10px;background-color:${grana};border-radius:999px;line-height:24px;"><img src="https://www.trobar.cat/assets/logos/instagram-email-cream.png" alt="Instagram de troBar" width="24" height="24" style="display:block;width:24px;height:24px;border:0;"></a></td></tr>
                </table>
              </td>
            </tr></table>
        </td></tr>
      </table>
      </td></tr></table>
      <!--[if mso]></td></tr></table><![endif]-->
    </td></tr>
  </table>
</body>
</html>
`;
  return { subject, html, text, from: `troBar <${contactEmails[channel]}>`, replyTo: contactEmails[channel] };
}

module.exports = { renderEmail, formatGreeting };
