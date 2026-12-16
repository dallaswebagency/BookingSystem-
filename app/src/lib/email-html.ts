// Turns a plain-text message (the same text the templates already use) into a designed HTML email in the
// company's own logo, colours and footer. Pure code with no server imports, so the settings page can show
// a live preview while you edit. Email programs only understand old-school HTML, so this uses tables and
// inline styles throughout.

export interface EmailBrand {
  html: boolean; fromName: string; logoUrl: string; logoWidth: number; header: 'logo' | 'band' | 'centered';
  brandColor: string; buttonColor: string; buttonShape: 'rounded' | 'pill' | 'square'; background: string; font: 'system' | 'arial' | 'georgia' | 'verdana' | 'trebuchet';
  signature: string; footerText: string; address: string; website: string; facebook: string; instagram: string; google: string; showPoweredBy: boolean;
  /** Name in the 'Booking by ...' line: CleanBook, or the reselling agency's brand. */
  poweredBy?: string;
}
export interface EmailCompany { name: string; logo?: string; brandColor?: string; phone?: string; email?: string }

const FONTS: Record<EmailBrand['font'], string> = {
  system: "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif",
  arial: 'Arial, Helvetica, sans-serif',
  georgia: "Georgia, 'Times New Roman', serif",
  verdana: 'Verdana, Geneva, sans-serif',
  trebuchet: "'Trebuchet MS', Helvetica, sans-serif",
};

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const URL_RE = /(https?:\/\/[^\s<>"]+)/g;
const linkify = (s: string, color: string) => esc(s).replace(URL_RE, (u) => `<a href="${u}" style="color:${color};text-decoration:underline;word-break:break-all">${u}</a>`);
const hex = (c: string, d: string) => (/^#[0-9a-f]{3}([0-9a-f]{3})?$/i.test(c.trim()) ? c.trim() : d);

/** A readable label for a button when the text only gives a bare link. */
function buttonLabel(url: string): string {
  const p = (() => { try { return new URL(url).pathname; } catch { return url; } })();
  if (/set-password/.test(p)) return 'Set your password';
  if (/^\/portal\//.test(p)) return 'Manage my booking';
  if (/^\/q\//.test(p)) return 'View my quote';
  if (/^\/card\//.test(p)) return 'Add my card';
  if (/^\/invoice\//.test(p)) return 'View invoice';
  if (/^\/r\//.test(p)) return 'Rate my clean';
  if (/^\/book\//.test(p)) return 'Book a clean';
  if (/^\/member\//.test(p)) return 'See membership';
  if (/^\/gift\//.test(p)) return 'See gift card';
  if (/^\/admin\/inbox/.test(p)) return 'Reply in inbox';
  if (/^\/admin\//.test(p)) return 'Open in dashboard';
  if (/^\/pro\//.test(p)) return 'Open staff app';
  return 'Open link';
}

/** Renders the whole email. `body` is the filled-in plain text of the template. */
export function renderEmailHtml(opts: { brand: EmailBrand; company: EmailCompany; subject: string; body: string }): string {
  const { brand: b, company: c, subject } = opts;
  const brand = hex(b.brandColor, hex(c.brandColor ?? '', '#0f766e'));
  const btn = hex(b.buttonColor, brand);
  const bg = hex(b.background, '#f4f7f6');
  const font = FONTS[b.font] ?? FONTS.system;
  const radius = b.buttonShape === 'pill' ? '999px' : b.buttonShape === 'square' ? '0' : '8px';
  const logo = (b.logoUrl || c.logo || '').trim();
  const fill = (s: string) => s.replace(/\{\{company_name\}\}/g, c.name);

  const button = (url: string, label: string) =>
    `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:6px 0 18px"><tr><td style="border-radius:${radius};background:${btn}">` +
    `<a href="${esc(url)}" style="display:inline-block;padding:12px 22px;font-family:${font};font-size:15px;font-weight:600;color:#ffffff;text-decoration:none;border-radius:${radius}">${esc(label)}</a></td></tr></table>`;

  const blocks: string[] = [];
  for (const raw of opts.body.replace(/\r/g, '').split(/\n{2,}/)) {
    const lines = raw.split('\n').map((l) => l.trimEnd()).filter((l) => l.trim());
    if (!lines.length) continue;
    // Star rating links: one tappable row per rating.
    if (lines.every((l) => /^[★☆]{5}\s+.+:\s*https?:\/\//.test(l))) {
      blocks.push(`<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="margin:4px 0 16px">${lines.map((l) => {
        const m = l.match(/^([★☆]{5})\s+(.+?):\s*(https?:\/\/\S+)/)!;
        return `<tr><td style="padding:3px 0"><a href="${esc(m[3])}" style="display:block;padding:10px 14px;border:1px solid #e3e8e7;border-radius:${radius === '0' ? '0' : '8px'};text-decoration:none;font-family:${font};font-size:15px;color:#16211f"><span style="color:#f5a524;letter-spacing:2px">${m[1]}</span>&nbsp;&nbsp;${esc(m[2])}</a></td></tr>`;
      }).join('')}</table>`);
      continue;
    }
    // Booking details ("Date: ...", "Total: ..."): a neat two-column box.
    if (lines.length >= 3 && lines.every((l) => /^[A-Z][A-Za-z &/()'-]{0,24}: .+/.test(l) && !/^[^:]+:\s*https?:\/\/\S+$/.test(l))) {
      blocks.push(`<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="margin:4px 0 18px;border:1px solid #e3e8e7;border-radius:8px;background:#fafbfb">${lines.map((l, i) => {
        const at = l.indexOf(': ');
        const k = l.slice(0, at), v = l.slice(at + 2);
        const last = /^total/i.test(k);
        return `<tr><td style="padding:8px 14px;${i ? 'border-top:1px solid #eef1f0;' : ''}font-family:${font};font-size:14px;color:#5b6866;width:38%;vertical-align:top">${esc(k)}</td>` +
          `<td style="padding:8px 14px;${i ? 'border-top:1px solid #eef1f0;' : ''}font-family:${font};font-size:14px;color:#16211f;text-align:right;${last ? 'font-weight:700' : ''}">${linkify(v, brand)}</td></tr>`;
      }).join('')}</table>`);
      continue;
    }
    // Paragraph, with any "Label: link" or bare-link line turned into a button.
    let para: string[] = [];
    const flush = () => { if (para.length) blocks.push(`<p style="margin:0 0 16px;font-family:${font};font-size:15px;line-height:1.6;color:#16211f">${para.join('<br>')}</p>`); para = []; };
    for (const l of lines) {
      const labelled = l.match(/^(.{2,60}?):\s*(https?:\/\/\S+)$/);
      const bare = l.trim().match(/^(https?:\/\/\S+)$/);
      if (labelled && !/^https?$/i.test(labelled[1])) { flush(); blocks.push(button(labelled[2], labelled[1])); }
      else if (bare) {
        // "Set your password to see your bookings:" followed by the link: the button keeps that wording short.
        const prev = para.length ? para[para.length - 1] : '';
        flush();
        blocks.push(button(bare[1], prev.endsWith(':') && prev.length < 40 ? prev.slice(0, -1) : buttonLabel(bare[1])));
      } else para.push(linkify(l, brand));
    }
    flush();
  }
  const signature = fill(b.signature || '').trim();
  if (signature) blocks.push(`<p style="margin:8px 0 0;font-family:${font};font-size:15px;line-height:1.6;color:#16211f">${esc(signature).replace(/\n/g, '<br>')}</p>`);

  const preheader = esc(opts.body.replace(/https?:\/\/\S+/g, '').replace(/\s+/g, ' ').trim().slice(0, 120));
  const nameText = (color: string) => `<span style="font-family:${font};font-size:20px;font-weight:700;color:${color}">${esc(c.name)}</span>`;
  const logoImg = (align: string) => logo
    ? `<img src="${esc(logo)}" alt="${esc(c.name)}" width="${Math.max(60, Math.min(320, b.logoWidth || 160))}" style="display:${align === 'center' ? 'inline-block' : 'block'};max-width:100%;height:auto;border:0">`
    : nameText(b.header === 'band' ? '#ffffff' : brand);
  const header = b.header === 'band'
    ? `<tr><td style="background:${brand};padding:22px 28px;border-radius:12px 12px 0 0" align="left">${logoImg('left')}</td></tr>`
    : b.header === 'centered'
      ? `<tr><td style="padding:26px 28px 8px;border-top:4px solid ${brand};border-radius:12px 12px 0 0;background:#ffffff" align="center">${logoImg('center')}</td></tr>`
      : `<tr><td style="padding:24px 28px 8px;border-top:4px solid ${brand};border-radius:12px 12px 0 0;background:#ffffff" align="left">${logoImg('left')}</td></tr>`;

  const socials = ([['Website', b.website], ['Facebook', b.facebook], ['Instagram', b.instagram], ['Google reviews', b.google]] as const)
    .filter(([, u]) => /^https?:\/\//.test(u.trim()))
    .map(([l, u]) => `<a href="${esc(u.trim())}" style="color:${brand};text-decoration:none;font-weight:600">${l}</a>`).join('&nbsp;&nbsp;·&nbsp;&nbsp;');
  const contact = [c.phone, c.email].filter(Boolean).map((x) => esc(x!)).join('&nbsp;&nbsp;·&nbsp;&nbsp;');
  const small = `font-family:${font};font-size:12.5px;line-height:1.6;color:#6b7775`;
  const footer = [
    `<b style="color:#16211f">${esc(c.name)}</b>`,
    b.address.trim() ? esc(b.address.trim()).replace(/\n/g, '<br>') : '',
    contact,
    socials,
    b.footerText.trim() ? esc(fill(b.footerText.trim())).replace(/\n/g, '<br>') : '',
  ].filter(Boolean).map((x) => `<div style="margin-top:4px">${x}</div>`).join('');

  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><title>${esc(subject)}</title></head>` +
    `<body style="margin:0;padding:0;background:${bg};-webkit-text-size-adjust:100%">` +
    `<div style="display:none;max-height:0;overflow:hidden;opacity:0">${preheader}</div>` +
    `<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="background:${bg}"><tr><td align="center" style="padding:28px 12px">` +
    `<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="max-width:600px">` +
    header +
    `<tr><td style="background:#ffffff;padding:20px 28px 28px;border-radius:0 0 12px 12px">${blocks.join('')}</td></tr>` +
    `<tr><td align="center" style="padding:20px 16px 8px;${small}">${footer}` +
    (b.showPoweredBy ? `<div style="margin-top:10px;color:#9aa5a3">Booking by ${esc(b.poweredBy || 'Cleaning Digital')}</div>` : '') +
    `</td></tr></table></td></tr></table></body></html>`;
}
