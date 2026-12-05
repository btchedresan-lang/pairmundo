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
export const ILLUSTRATION_VIDEO = { en: 'Video for illustration', sv: 'Illustrationsvideo', de: 'Symbolvideo', fr: "Vidéo d'illustration", es: 'Vídeo ilustrativo',
  pt: 'Vídeo ilustrativo', nl: 'Illustratieve video', da: 'Illustrationsvideo', no: 'Illustrasjonsvideo' };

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

const pixabayVideos = (key, fetchImpl) => async (query, { count }) => {
  const u = new URL('https://pixabay.com/api/videos/');
  u.search = new URLSearchParams({ key, q: query.slice(0, 100), video_type: 'film', safesearch: 'true', per_page: String(Math.max(3, Math.min(count * 3, 200))) }).toString();
  const res = await fetchImpl(u.toString());
  if (!res.ok) throw new Error(`Pixabay answered ${res.status}`);
  const data = await res.json();
  return (data.hits || []).map((v) => {
    const files = Object.values(v.videos || {}).filter((f) => f?.url && f.width);
    // The smallest file that is still sharp after cropping to 9:16 (at least 1080 tall), else the biggest there is.
    const tall = (f) => f.height >= 1080; const file = files.filter(tall).sort((a, b) => (a.size || 0) - (b.size || 0))[0] || files.sort((a, b) => b.height - a.height)[0];
    return file && { id: `pbv${v.id}`, src: file.url, thumb: file.thumbnail || v.videos?.medium?.thumbnail || v.videos?.tiny?.thumbnail, alt: v.tags || '', photographer: v.user || '',
      page_url: v.pageURL || '', source: 'Pixabay', duration: v.duration || null, portrait: file.height > file.width };
  }).filter((x) => x?.thumb).sort((a, b) => b.portrait - a.portrait).slice(0, count);
};
const pexelsVideos = (key, fetchImpl) => async (query, { count }) => {
  const u = new URL('https://api.pexels.com/videos/search');
  u.search = new URLSearchParams({ query, orientation: 'portrait', per_page: String(Math.min(count, 30)), size: 'medium' }).toString();
  const res = await fetchImpl(u.toString(), { headers: { Authorization: key } });
  if (!res.ok) throw new Error(`Pexels answered ${res.status}`);
  const data = await res.json();
  return (data.videos || []).map((v) => {
    const files = (v.video_files || []).filter((f) => f.link && f.width && /mp4/.test(f.file_type || 'mp4'));
    const file = files.filter((f) => f.height >= 1280).sort((a, b) => a.height - b.height)[0] || files.sort((a, b) => b.height - a.height)[0];
    return file && { id: `pxv${v.id}`, src: file.link, thumb: v.image, alt: '', photographer: v.user?.name || '', page_url: v.url || '', source: 'Pexels', duration: v.duration || null, portrait: file.height > file.width };
  }).filter((x) => x?.thumb);
};

export function createStock({ key = process.env.PEXELS_API_KEY, pixabayKey = process.env.PIXABAY_API_KEY, fetchImpl = (...a) => fetch(...a) } = {}) {
  const sources = [pixabayKey && pixabaySearch(pixabayKey, fetchImpl), key && pexelsSearch(key, fetchImpl)].filter(Boolean);
  if (!sources.length) return null;
  const videoSources = [pixabayKey && pixabayVideos(pixabayKey, fetchImpl), key && pexelsVideos(key, fetchImpl)].filter(Boolean);
  /** Asks every provider at once and takes turns between their results, so one that's down doesn't stop the rest. */
  const mixed = async (list, query, opts, count) => {
    const each = Math.ceil(count / list.length);
    const got = await Promise.allSettled(list.map((s) => s(query, { ...opts, count: each })));
    if (got.every((g) => g.status === 'rejected')) throw got[0].reason;
    const lists = got.map((g) => (g.status === 'fulfilled' ? g.value : []));
    const out = [];
    for (let i = 0; out.length < count && lists.some((l) => i < l.length); i++) for (const l of lists) if (l[i] && out.length < count) out.push(l[i]);
    return out;
  };
  return {
    providers: [pixabayKey && 'Pixabay', key && 'Pexels'].filter(Boolean),
    /** Up to `count` photos for a search, best first, mixed from every provider that answers. */
    async search(query, { orientation = 'portrait', count = 8 } = {}) { return mixed(sources, query, { orientation }, count); },
    /** Short stock video clips for Reels, upright ones first. */
    async searchVideos(query, { count = 6 } = {}) { return mixed(videoSources, query, {}, count); },
    async download(url, { maxBytes = 80 * 1024 * 1024 } = {}) {
      const res = await fetchImpl(url);
      if (!res.ok) throw new Error(`Couldn't download the photo (${res.status})`);
      if (Number(res.headers?.get?.('content-length')) > maxBytes) throw new Error('The file is too big.');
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
async function overlaySvg({ headline, subline = '', cta = 'pairmundo.com', lang = 'en', format = 'post' }) {
  const { bold, medium } = await loadFonts();
  const tall = format !== 'post';
  const W = 1080; const H = tall ? 1920 : 1350;
  // On a Reel, Instagram puts its buttons down the right side and the caption at the bottom: keep the text clear of both.
  const pad = 64; const textW = W - pad * 2 - (format === 'reel' ? 120 : 0);
  let size = tall ? 92 : 82; let lines;
  for (; size >= 52; size -= 4) { lines = wrap(bold, headline, size, textW, 9); if (lines.length <= 3) break; }
  lines = wrap(bold, headline, size, textW, 3);
  const subSize = tall ? 42 : 36;
  const subLines = subline ? wrap(medium, subline, subSize, textW, 3) : [];
  const ctaSize = 32; const ctaText = medium.charToGlyphIndex('→') ? `${cta} →` : medium.charToGlyphIndex('›') ? `${cta}  ›` : cta; const ctaW = medium.getAdvanceWidth(ctaText, ctaSize) + 64; const ctaH = 72;
  const bottom = H - (format === 'reel' ? 380 : format === 'story' ? 210 : 110); // Stories keep clear of the reply bar, Reels of the caption
  const ctaY = bottom - ctaH;
  const subTop = ctaY - 36 - subLines.length * subSize * 1.3;
  const headTop = subTop - (subLines.length ? 24 : 0) - lines.length * size * 1.08;
  const fadeTop = Math.max(0, headTop - 260);
  const headPaths = lines.map((l, i) => path(bold, l, pad, headTop + (i + 1) * size * 1.08 - size * 0.22, size)).join(' ');
  const subPaths = subLines.map((l, i) => path(medium, l, pad, subTop + (i + 1) * subSize * 1.3 - subSize * 0.3, subSize)).join(' ');
  const ctaPath = path(medium, ctaText, pad + 32, ctaY + ctaH / 2 + ctaSize * 0.35, ctaSize);
  const brand = path(bold, 'PairMundo', pad + 62, pad + 37, 34);
  const notes = format === 'reel' ? ILLUSTRATION_VIDEO : ILLUSTRATION;
  const note = notes[lang] || notes.en;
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
  return { svg, W, H };
}

export async function composeCreative({ photo, headline, subline = '', cta = 'pairmundo.com', lang = 'en', format = 'post' }) {
  const { default: sharp } = await import('sharp');
  const { svg, W, H } = await overlaySvg({ headline, subline, cta, lang, format });
  return sharp(photo).rotate().resize(W, H, { fit: 'cover', position: 'attention' })
    .composite([{ input: Buffer.from(svg), top: 0, left: 0 }])
    .jpeg({ quality: 84, progressive: true, mozjpeg: true }).toBuffer();
}

/** The ffmpeg to use: FFMPEG_PATH, else the one bundled by ffmpeg-static, else whatever is installed. */
export const ffmpegPath = async () => {
  if (process.env.FFMPEG_PATH) return process.env.FFMPEG_PATH;
  try { const m = await import('ffmpeg-static'); if (m.default) return m.default; } catch { /* not installed */ }
  return 'ffmpeg';
};

/**
 * A branded Reel from a stock clip: cropped to 9:16, at most `seconds` long, with the same headline, line, button and
 * logo as the pictures, and no sound (Instagram adds the music). Returns the MP4 as a Buffer.
 */
export async function composeReel({ video, headline, subline = '', cta = 'pairmundo.com', lang = 'en', seconds = 10 }) {
  const { default: sharp } = await import('sharp');
  const { execFile } = await import('node:child_process');
  const { mkdtempSync, writeFileSync, readFileSync: read, rmSync } = await import('node:fs');
  const { tmpdir } = await import('node:os');
  const { svg } = await overlaySvg({ headline, subline, cta, lang, format: 'reel' });
  const dir = mkdtempSync(join(tmpdir(), 'nova-reel-'));
  try {
    writeFileSync(join(dir, 'in.mp4'), video);
    writeFileSync(join(dir, 'over.png'), await sharp(Buffer.from(svg)).png().toBuffer());
    const bin = await ffmpegPath();
    await new Promise((resolve, reject) => execFile(bin, ['-y', '-i', join(dir, 'in.mp4'), '-loop', '1', '-i', join(dir, 'over.png'), '-t', String(seconds),
      '-filter_complex', '[0:v]scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,fps=30,setsar=1[v];[1:v]format=rgba,fade=t=in:st=0.3:d=0.6:alpha=1[o];[v][o]overlay=0:0:shortest=1,format=yuv420p',
      '-an', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '23', '-movflags', '+faststart', join(dir, 'out.mp4')],
    { timeout: 180000, maxBuffer: 8 * 1024 * 1024 }, (err, _o, stderr) => (err ? reject(new Error(`Making the Reel failed: ${String(stderr || err.message).trim().split('\n').pop()}`)) : resolve())));
    return read(join(dir, 'out.mp4'));
  } finally { rmSync(dir, { recursive: true, force: true }); }
}
