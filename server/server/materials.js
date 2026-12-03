// Marketing materials a Family Growth Lead (or the admin) makes for themselves: a poster or flyer, a square post and a
// story, each with the code's QR code and link baked in, in English or Swedish. Drawn as SVG with the photo and QR
// inline, so the browser can show it, print it to PDF or turn it into a PNG without anything else.
import { readFileSync } from 'node:fs';
import QRCode from 'qrcode';

const photo = (() => {
  let data = null;
  return () => {
    if (data) return data;
    try { data = `data:image/jpeg;base64,${readFileSync(new URL('../public/media/email/hero-family.jpg', import.meta.url)).toString('base64')}`; } catch { data = ''; }
    return data;
  };
})();

export const MATERIAL_KINDS = {
  poster: { w: 1240, h: 1754, label: 'Poster or flyer (A4, prints as A5 too)' },
  square: { w: 1080, h: 1080, label: 'Square post (Instagram, Facebook)' },
  story: { w: 1080, h: 1920, label: 'Story (Instagram, Facebook)' },
};
export const MATERIAL_LANGS = { en: 'English', sv: 'Svenska' };

const TEXT = {
  en: {
    head: 'Find your au pair', sub: 'Verified au pairs from 30+ countries, ready for your family.',
    points: ['Swipe, match and chat in the app', 'ID checks and two-way reviews', 'Au pair rules for your country built in'],
    gift: (n, code) => `${n} days of the Family Pass free with code ${code}`, noGift: (code) => `Join with code ${code}`,
    scan: 'Scan to start', from: (name) => `With ${name}`,
  },
  sv: {
    head: 'Hitta er au pair', sub: 'Verifierade au pairer från 30+ länder, redo för er familj.',
    points: ['Swipea, matcha och chatta i appen', 'ID-kontroll och omdömen åt båda håll', 'Au pair-reglerna för Sverige inbyggda'],
    gift: (n, code) => `${n} dagar gratis Family Pass med koden ${code}`, noGift: (code) => `Gå med med koden ${code}`,
    scan: 'Skanna och kom igång', from: (name) => `Via ${name}`,
  },
};

const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** The QR code as one path, size x size, at (x, y), with a white quiet zone. */
const qrPath = (text, x, y, size) => {
  const qr = QRCode.create(text, { errorCorrectionLevel: 'M' });
  const n = qr.modules.size; const quiet = 2; const cell = size / (n + quiet * 2);
  let d = '';
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (qr.modules.get(r, c)) d += `M${(x + (c + quiet) * cell).toFixed(2)} ${(y + (r + quiet) * cell).toFixed(2)}h${cell.toFixed(2)}v${cell.toFixed(2)}h-${cell.toFixed(2)}z`;
  return `<rect x="${x}" y="${y}" width="${size}" height="${size}" rx="${size * 0.04}" fill="#fff"/><path d="${d}" fill="#1f2a55"/>`;
};

/** A font size that keeps a line of text within width (bold text is a little wider). */
const fit = (text, size, width, bold = false) => Math.min(size, width / (String(text).length * (bold ? 0.6 : 0.52)));

const FONT = "Inter, 'Helvetica Neue', Helvetica, Arial, sans-serif";

/** One material as an SVG string. code: { code, name, gift_days }, link: the full sign-up link, partner: a partner's name or null. */
export function materialSvg(kind, lang, { code, link, giftDays, partner }) {
  const K = MATERIAL_KINDS[kind]; const t = TEXT[lang] || TEXT.en;
  if (!K) return null;
  const { w, h } = K;
  const shortLink = link.replace(/^https?:\/\//, '');
  const offer = giftDays > 0 ? t.gift(giftDays, code) : t.noGift(code);
  const img = photo();
  // Layout per kind: photo band height, text sizes and QR size.
  const L = {
    poster: { band: 785, head: 104, sub: 40, point: 36, qr: 400, pad: 90 },
    square: { band: 470, head: 84, sub: 32, point: 0, qr: 300, pad: 64 },
    story: { band: 760, head: 100, sub: 38, point: 38, qr: 420, pad: 80 },
  }[kind];
  const imgH = L.band; const imgW = imgH * (1200 / 760);
  const imgX = (w - imgW) / 2;
  let y = L.band + L.pad + L.head * 0.8;
  const parts = [];
  parts.push(`<text x="${L.pad}" y="${y}" font-size="${L.head}" font-weight="800" fill="#1f2a55">${esc(t.head)}</text>`);
  y += L.sub * 1.6;
  parts.push(`<text x="${L.pad}" y="${y}" font-size="${fit(t.sub, L.sub, w - L.pad * 2).toFixed(1)}" fill="#4a5378">${esc(t.sub)}</text>`);
  if (L.point) {
    y += L.point * 1.3;
    for (const p of t.points) { y += L.point * 1.45; parts.push(`<text x="${L.pad}" y="${y}" font-size="${L.point}" fill="#1f2a55"><tspan fill="#2f9e6b" font-weight="800">✓ </tspan>${esc(p)}</text>`); }
  }
  // Offer chip across the width, then the QR code with the call to action beside it.
  y += L.sub * 1.4;
  const chipH = L.sub * 2.1;
  parts.push(`<rect x="${L.pad}" y="${y}" width="${w - L.pad * 2}" height="${chipH}" rx="${chipH / 2}" fill="#f5c842"/>`);
  parts.push(`<text x="${w / 2}" y="${y + chipH * 0.64}" text-anchor="middle" font-size="${fit(offer, L.sub * 0.95, w - L.pad * 2 - L.sub * 1.5, true).toFixed(1)}" font-weight="800" fill="#1f2a55">${esc(offer)}</text>`);
  y += chipH + L.pad * 0.6;
  const qrSize = Math.min(L.qr, h - y - L.pad * 0.8);
  parts.push(qrPath(link, L.pad, y, qrSize));
  const cx = L.pad + qrSize + L.pad * 0.6; const room = w - cx - L.pad * 0.5;
  parts.push(`<text x="${cx}" y="${y + qrSize * 0.38}" font-size="${fit(`${t.scan} →`, L.sub * 1.35, room, true).toFixed(1)}" font-weight="800" fill="#3d5bdb">${esc(t.scan)} →</text>`);
  parts.push(`<text x="${cx}" y="${y + qrSize * 0.38 + L.sub * 1.5}" font-size="${fit(shortLink, L.sub * 0.8, room).toFixed(1)}" fill="#4a5378">${esc(shortLink)}</text>`);
  parts.push(`<text x="${cx}" y="${y + qrSize * 0.38 + L.sub * 2.7}" font-size="${L.sub * 0.8}" font-weight="700" fill="#1f2a55">${esc(lang === 'sv' ? 'Kod' : 'Code')}: ${esc(code)}</text>`);
  if (partner) parts.push(`<text x="${cx}" y="${y + qrSize * 0.38 + L.sub * 3.9}" font-size="${L.sub * 0.8}" fill="#4a5378">${esc(t.from(partner))}</text>`);
  return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" font-family="${FONT}">
<rect width="${w}" height="${h}" fill="#fff"/>
<rect width="${w}" height="${L.band}" fill="#4a68e0"/>
${img ? `<image href="${img}" xlink:href="${img}" x="${imgX}" y="0" width="${imgW}" height="${imgH}" preserveAspectRatio="xMidYMid slice"/>` : ''}
<rect x="${L.pad * 0.6}" y="${L.pad * 0.5}" width="${L.sub * 6.2}" height="${L.sub * 1.7}" rx="${L.sub * 0.85}" fill="#fff"/>
<text x="${L.pad * 0.6 + L.sub * 3.1}" y="${L.pad * 0.5 + L.sub * 1.18}" text-anchor="middle" font-size="${L.sub * 0.95}" font-weight="800" fill="#3d5bdb">PairMundo</text>
${parts.join('\n')}
</svg>`;
}

/** Ready-to-paste captions for groups and social posts, with the link. */
export function materialCaptions(lang, { code, link, giftDays, partner }) {
  if (lang === 'sv') {
    return [
      ['Facebook-grupp', `Letar ni efter en au pair? 👋 PairMundo är en ny app där familjer och au pairer hittar varandra: verifierade au pairer från över 30 länder, ID-kontroll och omdömen åt båda håll.${giftDays > 0 ? ` Med min kod ${code} får ni ${giftDays} dagar gratis Family Pass.` : ''}\n\nKom igång här: ${link}\n\nHör gärna av er om ni har frågor! 😊`],
      ['Instagram', `Hitta er au pair 🌍 Swipea, matcha och chatta med verifierade au pairer från över 30 länder.${giftDays > 0 ? ` 🎁 ${giftDays} dagar gratis Family Pass med koden ${code}.` : ''}\n\nLänk i bio, eller ${link}\n\n#aupair #PairMundo #familjeliv #reklam`],
    ];
  }
  return [
    ['Facebook group', `Looking for an au pair? 👋 PairMundo is a new app where host families and au pairs find each other: verified au pairs from over 30 countries, ID checks and two-way reviews.${giftDays > 0 ? ` With my code ${code} you get ${giftDays} days of the Family Pass free.` : ''}${partner ? ` (Shared with ${partner}.)` : ''}\n\nStart here: ${link}\n\nHappy to answer any questions! 😊`],
    ['Instagram', `Find your au pair 🌍 Swipe, match and chat with verified au pairs from over 30 countries.${giftDays > 0 ? ` 🎁 ${giftDays} days of the Family Pass free with code ${code}.` : ''}\n\nLink in bio, or ${link}\n\n#aupair #PairMundo #hostfamily #ad`],
  ];
}
