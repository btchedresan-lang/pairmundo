// Stock photos for Nova: it searches Pixabay and/or Pexels (both free for commercial use, no attribution required) and
// turns the photo it picks into a branded PairMundo picture: the photo filling the frame, a dark fade at the bottom, a
// headline in Fraunces, a line under it, a "pairmundo.com" button, the logo, and a small "photo for illustration" note.
//
//   PIXABAY_API_KEY  free at pixabay.com/api/docs (sign in, the key is shown on that page).
//   PEXELS_API_KEY   free at pexels.com/api (new keys are paused at times).
// With both set, results from both are offered. With neither, Nova only uses the pictures in public/media/social.
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
export const BRAND = { blue: '#3b5bdb', ink: '#1f2a5c' };
/** "Photo for illustration", in each language Nova posts in. */
export const ILLUSTRATION = { en: 'Photo for illustration', sv: 'Illustrationsbild', de: 'Symbolbild', fr: "Photo d'illustration", es: 'Foto ilustrativa',
  pt: 'Foto ilustrativa', nl: 'Illustratieve foto', da: 'Illustrationsfoto', no: 'Illustrasjonsfoto' };

const pexelsSearch = (key, fetchImpl) => async (query, { orientation, count }) => {
  const u = new URL('https://api.pexels.com/v1/search');
  u.search = new URLSearchParams({ query, orientation, per_page: String(Math.min(count, 30)), size: 'large' }).toString();
  const res = await fetchImpl(u.toString(), { headers: { Authorization: key } });
  if (!res.ok) throw new Error(`Pexels answered ${res.status}`);
  const data = await res.json();
  return (data.photos || []).map((p) => ({ id: String(p.id), src: p.src?.original ? `${p.src.original}?auto=compress&cs=tinysrgb&w=1600` : p.src?.large2x,
    thumb: p.src?.medium || p.src?.large, alt: p.alt || '', photographer: p.photographer || '', page_url: p.url || '', source: 'Pexels' })).filter((p) => p.src);
};
const pixabaySearch = (key, fetchImpl) => async (query, { orientation, count }) => {
  const u = new URL('https://pixabay.com/api/');
  u.search = new URLSearchParams({ key, q: query.slice(0, 100), image_type: 'photo', safesearch: 'true',
    orientation: orientation === 'portrait' ? 'vertical' : orientation === 'landscape' ? 'horizontal' : 'all',
    per_page: String(Math.max(3, Math.min(count, 200))) }).toString();
  const res = await fetchImpl(u.toString());
  if (!res.ok) throw new Error(`Pixabay answered ${res.status}`);
  const data = await res.json();
  return (data.hits || []).slice(0, count).map((p) => ({ id: `pb${p.id}`, src: p.largeImageURL || p.webformatURL, thumb: p.webformatURL || p.previewURL,
    alt: p.tags || '', photographer: p.user || '', page_url: p.pageURL || '', source: 'Pixabay' })).filter((p) => p.src);
};

export function createStock({ key = process.env.PEXELS_API_KEY, pixabayKey = process.env.PIXABAY_API_KEY, fetchImpl = (...a) => fetch(...a) } = {}) {
  const sources = [pixabayKey && pixabaySearch(pixabayKey, fetchImpl), key && pexelsSearch(key, fetchImpl)].filter(Boolean);
  if (!sources.length) return null;
  return {
    providers: [pixabayKey && 'Pixabay', key && 'Pexels'].filter(Boolean),
    /** Up to `count` photos for a search, best first, mixed from every provider that answers. */
    async search(query, { orientation = 'portrait', count = 8 } = {}) {
      const each = Math.ceil(count / sources.length);
      const got = await Promise.allSettled(sources.map((s) => s(query, { orientation, count: each })));
      if (got.every((g) => g.status === 'rejected')) throw got[0].reason;
      const lists = got.map((g) => (g.status === 'fulfilled' ? g.value : []));
      const out = [];
      for (let i = 0; out.length < count && lists.some((l) => i < l.length); i++) for (const l of lists) if (l[i] && out.length < count) out.push(l[i]);
      return out;
    },
    async download(url) {
      const res = await fetchImpl(url);
      if (!res.ok) throw new Error(`Couldn't download the photo (${res.status})`);
      return Buffer.from(await res.arrayBuffer());
    },
  };
}

let fonts = null;
const loadFonts = async () => {
  if (fonts) return fonts;
  const mod = await import('opentype.js');
  const ot = mod.default || mod;
  const load = (f) => { const b = readFileSync(join(here, 'fonts', f)); return ot.parse(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)); };
  fonts = { bold: load('FrauncesSoft-SemiBold.ttf'), medium: load('FrauncesSoft-Medium.ttf') };
  return fonts;
};
/** Splits text into lines no wider than `width` at `size`. */
const wrap = (font, text, size, width, maxLines) => {
  const words = String(text || '').trim().split(/\s+/).filter(Boolean);
  const lines = [];
  let line = '';
  for (const w of words) {
    const tryLine = line ? `${line} ${w}` : w;
    if (font.getAdvanceWidth(tryLine, size) <= width || !line) line = tryLine;
    else { lines.push(line); line = w; }
  }
  if (line) lines.push(line);
  if (lines.length > maxLines) { lines.length = maxLines; lines[maxLines - 1] = `${lines[maxLines - 1].replace(/[\s,.;:]+\S*$/, '')}…`; }
  return lines;
};
const path = (font, text, x, y, size) => font.getPath(text, x, y, size).toPathData(2);
const escAttr = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

/**
 * The branded picture: a JPEG Buffer, 1080 × 1350 for a feed post, 1080 × 1920 for a Story.
 * The headline shrinks until it fits in 3 lines.
 */
export async function composeCreative({ photo, headline, subline = '', cta = 'pairmundo.com', lang = 'en', format = 'post' }) {
  const { default: sharp } = await import('sharp');
  const { bold, medium } = await loadFonts();
  const W = 1080; const H = format === 'story' ? 1920 : 1350;
  const pad = 64; const textW = W - pad * 2;
  let size = format === 'story' ? 92 : 82; let lines;
  for (; size >= 52; size -= 4) { lines = wrap(bold, headline, size, textW, 9); if (lines.length <= 3) break; }
  lines = wrap(bold, headline, size, textW, 3);
  const subSize = format === 'story' ? 42 : 36;
  const subLines = subline ? wrap(medium, subline, subSize, textW, 3) : [];
  const ctaSize = 32; const ctaText = medium.charToGlyphIndex('→') ? `${cta} →` : medium.charToGlyphIndex('›') ? `${cta}  ›` : cta; const ctaW = medium.getAdvanceWidth(ctaText, ctaSize) + 64; const ctaH = 72;
  const bottom = H - (format === 'story' ? 210 : 110); // Stories keep clear of Instagram's reply bar
  const ctaY = bottom - ctaH;
  const subTop = ctaY - 36 - subLines.length * subSize * 1.3;
  const headTop = subTop - (subLines.length ? 24 : 0) - lines.length * size * 1.08;
  const fadeTop = Math.max(0, headTop - 260);
  const headPaths = lines.map((l, i) => path(bold, l, pad, headTop + (i + 1) * size * 1.08 - size * 0.22, size)).join(' ');
  const subPaths = subLines.map((l, i) => path(medium, l, pad, subTop + (i + 1) * subSize * 1.3 - subSize * 0.3, subSize)).join(' ');
  const ctaPath = path(medium, ctaText, pad + 32, ctaY + ctaH / 2 + ctaSize * 0.35, ctaSize);
  const brand = path(bold, 'PairMundo', pad + 62, pad + 37, 34);
  const note = ILLUSTRATION[lang] || ILLUSTRATION.en;
  const notePath = path(medium, note, W - pad - medium.getAdvanceWidth(note, 22), pad + 30, 22);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">
  <defs><linearGradient id="fade" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0b1030" stop-opacity="0"/><stop offset="0.45" stop-color="#0b1030" stop-opacity="0.55"/><stop offset="1" stop-color="#0b1030" stop-opacity="0.9"/></linearGradient>
  <linearGradient id="top" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0b1030" stop-opacity="0.45"/><stop offset="1" stop-color="#0b1030" stop-opacity="0"/></linearGradient></defs>
  <rect x="0" y="0" width="${W}" height="200" fill="url(#top)"/>
  <rect x="0" y="${fadeTop}" width="${W}" height="${H - fadeTop}" fill="url(#fade)"/>
  <rect x="${pad}" y="${pad}" width="48" height="48" rx="12" fill="#ffffff"/>
  <path d="M${pad + 24} ${pad + 11} L${pad + 38} ${pad + 23} L${pad + 38} ${pad + 37} L${pad + 10} ${pad + 37} L${pad + 10} ${pad + 23} Z" fill="${BRAND.blue}"/>
  <path d="${brand}" fill="#ffffff"/>
  <path d="${notePath}" fill="#ffffff" fill-opacity="0.75"/>
  <path d="${headPaths}" fill="#ffffff"/>
  ${subPaths ? `<path d="${subPaths}" fill="#ffffff" fill-opacity="0.9"/>` : ''}
  <rect x="${pad}" y="${ctaY}" width="${ctaW}" height="${ctaH}" rx="${ctaH / 2}" fill="${BRAND.blue}"/>
  <path d="${ctaPath}" fill="#ffffff"/>
  <title>${escAttr(headline)}</title>
</svg>`;
  return sharp(photo).rotate().resize(W, H, { fit: 'cover', position: 'attention' })
    .composite([{ input: Buffer.from(svg), top: 0, left: 0 }])
    .jpeg({ quality: 84, progressive: true, mozjpeg: true }).toBuffer();
}
