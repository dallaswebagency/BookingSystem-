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
  const bg = hex(b.background, '#f3f4f8');
  const font = FONTS[b.font] ?? FONTS.system;
  const radius = b.buttonShape === 'pill' ? '999px' : b.buttonShape === 'square' ? '0' : '10px';
  const logo = (b.logoUrl || c.logo || '').trim();
  const fill = (s: string) => s.replace(/\{\{company_name\}\}/g, c.name);
  const INK = '#1d2433', MUTED = '#667085', LINE = '#e7e9f0';
  const tint = (hexc: string, a: number) => { const h = hexc.replace('#', ''); const f = h.length === 3 ? h.split('').map((x) => x + x).join('') : h; const n = parseInt(f, 16); const mix = (v: number) => Math.round(v * a + 255 * (1 - a)); return `rgb(${mix((n >> 16) & 255)},${mix((n >> 8) & 255)},${mix(n & 255)})`; };

  const button = (url: string, label: string) =>
    `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:8px 0 22px"><tr><td style="border-radius:${radius};background:${btn};box-shadow:0 6px 16px -6px ${btn}">` +
    `<a href="${esc(url)}" style="display:inline-block;padding:15px 30px;font-family:${font};font-size:16px;font-weight:700;letter-spacing:.1px;color:#ffffff;text-decoration:none;border-radius:${radius}">${esc(label)}&nbsp;&nbsp;&rarr;</a></td></tr></table>`;

  const blocks: string[] = [];
  for (const raw of opts.body.replace(/\r/g, '').split(/\n{2,}/)) {
    const lines = raw.split('\n').map((l) => l.trimEnd()).filter((l) => l.trim());
    if (!lines.length) continue;
    // Star rating links: one tappable row per rating.
    if (lines.every((l) => /^[★☆]{5}\s+.+:\s*https?:\/\//.test(l))) {
      blocks.push(`<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="margin:4px 0 16px">${lines.map((l) => {
        const m = l.match(/^([★☆]{5})\s+(.+?):\s*(https?:\/\/\S+)/)!;
        return `<tr><td style="padding:4px 0"><a href="${esc(m[3])}" style="display:block;padding:12px 16px;border:1px solid ${LINE};border-radius:${radius === '0' ? '0' : '12px'};background:#ffffff;text-decoration:none;font-family:${font};font-size:15px;color:${INK}"><span style="color:#f5a524;letter-spacing:2px">${m[1]}</span>&nbsp;&nbsp;${esc(m[2])}</a></td></tr>`;
      }).join('')}</table>`);
      continue;
    }
    // Booking details ("Date: ...", "Total: ..."): a neat two-column box.
    if (lines.length >= 3 && lines.every((l) => /^[A-Z][A-Za-z &/()'-]{0,24}: .+/.test(l) && !/^[^:]+:\s*https?:\/\/\S+$/.test(l))) {
      blocks.push(`<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="margin:6px 0 22px;border:1px solid ${LINE};border-radius:14px;border-collapse:separate;overflow:hidden">${lines.map((l, i) => {
        const at = l.indexOf(': ');
        const k = l.slice(0, at), v = l.slice(at + 2);
        const last = /^total/i.test(k);
        const cell = `padding:${last ? '14px' : '11px'} 18px;${i ? `border-top:1px solid ${LINE};` : ''}font-family:${font};${last ? `background:${tint(brand, 0.07)};` : ''}`;
        return `<tr><td style="${cell}font-size:12px;font-weight:700;letter-spacing:.6px;text-transform:uppercase;color:${MUTED};width:38%;vertical-align:top">${esc(k)}</td>` +
          `<td style="${cell}font-size:${last ? '18px' : '15px'};color:${last ? brand : INK};text-align:right;font-weight:${last ? '800' : '600'}">${linkify(v, brand)}</td></tr>`;
      }).join('')}</table>`);
      continue;
    }
    // Paragraph, with any "Label: link" or bare-link line turned into a button.
    let para: string[] = [];
    const flush = () => { if (para.length) blocks.push(`<p style="margin:0 0 18px;font-family:${font};font-size:16px;line-height:1.65;color:${INK}">${para.join('<br>')}</p>`); para = []; };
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
  if (signature) blocks.push(`<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="margin:10px 0 0"><tr><td style="border-top:1px solid ${LINE};padding-top:18px;font-family:${font};font-size:15px;line-height:1.6;color:${INK}">${esc(signature).replace(/\n/g, '<br>')}</td></tr></table>`);

  const preheader = esc(opts.body.replace(/https?:\/\/\S+/g, '').replace(/\s+/g, ' ').trim().slice(0, 120));
  const nameText = (color: string) => `<span style="font-family:${font};font-size:20px;font-weight:700;color:${color}">${esc(c.name)}</span>`;
  const logoImg = (align: string) => logo
    ? `<img src="${esc(logo)}" alt="${esc(c.name)}" width="${Math.max(60, Math.min(320, b.logoWidth || 160))}" style="display:${align === 'center' ? 'inline-block' : 'block'};max-width:100%;height:auto;border:0">`
    : nameText(b.header === 'band' ? '#ffffff' : brand);
  const accent = `<tr><td style="height:5px;line-height:5px;font-size:0;background:${brand};border-radius:16px 16px 0 0">&nbsp;</td></tr>`;
  const header = b.header === 'band'
    ? `<tr><td style="background:${brand};padding:26px 36px;border-radius:16px 16px 0 0" align="left">${logoImg('left')}</td></tr>`
    : b.header === 'centered'
      ? `${accent}<tr><td style="padding:30px 36px 6px;background:#ffffff" align="center">${logoImg('center')}</td></tr>`
      : `${accent}<tr><td style="padding:28px 36px 6px;background:#ffffff" align="left">${logoImg('left')}</td></tr>`;
  const title = `<h1 style="margin:0 0 18px;font-family:${font};font-size:24px;line-height:1.3;font-weight:800;letter-spacing:-.3px;color:${INK}">${esc(subject)}</h1>`;

  const socials = ([['Website', b.website], ['Facebook', b.facebook], ['Instagram', b.instagram], ['Google reviews', b.google]] as const)
    .filter(([, u]) => /^https?:\/\//.test(u.trim()))
    .map(([l, u]) => `<a href="${esc(u.trim())}" style="display:inline-block;margin:3px 3px 0;padding:6px 12px;border:1px solid ${LINE};border-radius:999px;background:#ffffff;color:${INK};text-decoration:none;font-weight:600;font-size:12.5px">${l}</a>`).join('');
  const contact = [c.phone, c.email].filter(Boolean).map((x) => esc(x!)).join('&nbsp;&nbsp;·&nbsp;&nbsp;');
  const small = `font-family:${font};font-size:12.5px;line-height:1.7;color:${MUTED}`;
  const footer = [
    `<b style="color:${INK};font-size:13.5px">${esc(c.name)}</b>`,
    b.address.trim() ? esc(b.address.trim()).replace(/\n/g, '<br>') : '',
    contact,
    socials,
    b.footerText.trim() ? esc(fill(b.footerText.trim())).replace(/\n/g, '<br>') : '',
  ].filter(Boolean).map((x) => `<div style="margin-top:4px">${x}</div>`).join('');

  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><title>${esc(subject)}</title></head>` +
    `<body style="margin:0;padding:0;background:${bg};-webkit-text-size-adjust:100%">` +
    `<div style="display:none;max-height:0;overflow:hidden;opacity:0">${preheader}</div>` +
    `<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="background:${bg}"><tr><td align="center" style="padding:32px 12px">` +
    `<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="max-width:600px;background:#ffffff;border:1px solid ${LINE};border-radius:16px;border-collapse:separate;box-shadow:0 12px 32px -16px rgba(16,24,40,.18)">` +
    header +
    `<tr><td style="background:#ffffff;padding:22px 36px 34px;border-radius:0 0 16px 16px">${title}${blocks.join('')}</td></tr>` +
    `</table>` +
    `<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="max-width:600px">` +
    `<tr><td align="center" style="padding:24px 20px 8px;${small}">${footer}` +
    (b.showPoweredBy ? `<div style="margin-top:14px;font-size:11.5px;color:#98a2b3">Booking by ${esc(b.poweredBy || 'Cleaning Digital')}</div>` : '') +
    `</td></tr></table></td></tr></table></body></html>`;
}
