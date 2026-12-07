// Nova, the social agent: it runs PairMundo's own Facebook Page and Instagram account, so Badji only steps in for the
// comments that need a person.
//
//   Planning (Fridays)      next week's posts, one per posting slot: a picture from the library, captions for
//                           Facebook (with a tracked link) and Instagram (link in bio, hashtags), in English or Swedish
//   Publishing              each post at its slot, on the Page and on Instagram, through Meta's Graph API
//   Reels and Stories       Reels (default Sat 11:00) from the video library, Stories (Mon, Wed, Fri 12:00) from 9:16
//                           pictures, on both; Stories have no caption
//   DMs (every 10 min)      new private messages on Messenger and Instagram, answered within Meta's 24-hour window
//   Comments (every 10 min) new comments on both, sorted and answered in the commenter's language; spam is hidden;
//                           complaints, safety, legal, press, partners and anything unclear wait for Badji
//   Self-review (Mondays)   likes, comments, shares and sign-ups per post, plus every edit Badji made to its drafts,
//                           go to Claude, which rewrites the playbook it follows from then on; Badji gets the lessons
//   Daily summary           one email to Badji after 18:00 with what was posted and answered, and what waits for him
//
// It starts in approval mode: posts and replies wait in Admin > Social agent for a tap, and a post that isn't approved
// by its time is skipped. Badji switches it to running on its own when he's happy with what it writes. Escalations
// always wait for him. Without Meta connected it still plans the posts, for Badji to copy and post by hand.
// Facebook groups stay manual: Meta removed group posting for all apps in April 2024.
import { LIBRARY, LIBRARY_KEYS, LANGUAGES, mediaFile, usableLibrary } from './social-brain.js';
import { composeCreative, composeReel } from './social-stock.js';

export const SOCIAL_AGENT_NAME = process.env.SOCIAL_AGENT_NAME || 'Nova';
const HOME_TZ = 'Europe/Stockholm';
export const DEFAULT_SLOTS = 'Tue 19:30, Thu 19:30, Sun 11:00';
export const DEFAULT_REEL_SLOTS = 'Sat 11:00';
export const DEFAULT_STORY_SLOTS = 'Mon 12:00, Wed 12:00, Fri 12:00';
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
/** A post more than this late (the server was down) is skipped rather than posted at an odd hour. */
const LATE_MS = 6 * 3600 * 1000;
const COMMENTS_EVERY_MS = 10 * 60 * 1000;
export const MAX_REPLIES_HOUR = 30;
export const MAX_REPLIES_PERSON_DAY = 3;

export function ensureSocialSchema(db) {
  db.exec(`
CREATE TABLE IF NOT EXISTS social_settings (key TEXT PRIMARY KEY, value TEXT);
CREATE TABLE IF NOT EXISTS social_posts (
  id INTEGER PRIMARY KEY,
  planned_for TEXT NOT NULL,             -- ISO time (UTC) it goes out
  lang TEXT, audience TEXT, theme TEXT,
  image TEXT NOT NULL,                   -- a library key, or an https URL
  caption_fb TEXT, caption_ig TEXT,
  status TEXT NOT NULL DEFAULT 'draft',  -- draft | queued | published | partial | failed | skipped
  fb_id TEXT, fb_url TEXT, ig_id TEXT, ig_url TEXT,
  error TEXT, reason TEXT, origin TEXT NOT NULL DEFAULT 'agent', -- agent | admin
  published_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE INDEX IF NOT EXISTS social_posts_when ON social_posts(status, planned_for);
CREATE TABLE IF NOT EXISTS social_comments (
  id INTEGER PRIMARY KEY,
  platform TEXT NOT NULL,                -- facebook | instagram
  external_id TEXT NOT NULL UNIQUE,
  post_external_id TEXT, post_text TEXT, post_url TEXT, parent_id TEXT,
  author TEXT, author_id TEXT, text TEXT, commented_at TEXT,
  category TEXT, summary TEXT, reason TEXT,
  action TEXT,                           -- reply | hide | escalate | ignore
  reply_text TEXT,
  status TEXT NOT NULL,                  -- draft | queued | held | sent | hidden | ignored | skipped | failed
  send_after TEXT, reply_id TEXT, error TEXT, done_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE INDEX IF NOT EXISTS social_comments_status ON social_comments(status);
-- The playbook: the lessons the agent follows, rewritten by its weekly self-review (or by Badji). Newest row wins.
CREATE TABLE IF NOT EXISTS social_lessons (id INTEGER PRIMARY KEY, playbook TEXT NOT NULL, summary TEXT, slot_advice TEXT, by TEXT NOT NULL DEFAULT 'agent', created_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS social_events (id INTEGER PRIMARY KEY, kind TEXT NOT NULL, body TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS social_ads (
  id INTEGER PRIMARY KEY,
  post_id INTEGER NOT NULL,              -- the social_posts row it boosts
  campaign_id TEXT, adset_id TEXT, ad_id TEXT,
  daily REAL NOT NULL,                   -- daily budget in the ad account's currency
  currency TEXT,
  status TEXT NOT NULL DEFAULT 'active', -- active | stopped | ended | failed
  started_at TEXT NOT NULL, ends_at TEXT NOT NULL,
  spend REAL NOT NULL DEFAULT 0, clicks INTEGER NOT NULL DEFAULT 0, impressions INTEGER NOT NULL DEFAULT 0, reach INTEGER NOT NULL DEFAULT 0,
  signups_start INTEGER NOT NULL DEFAULT 0, signups INTEGER NOT NULL DEFAULT 0,
  targeting TEXT,                        -- the audience it ran with, in words, and why
  reason TEXT, updated_at TEXT
);
`);
  // What the agent first wrote, to learn from Badji's edits; and how each post did.
  const add = (table, col, type = 'TEXT') => { if (!db.prepare(`PRAGMA table_info(${table})`).all().some((c) => c.name === col)) db.exec(`ALTER TABLE ${table} ADD COLUMN ${col} ${type}`); };
  add('social_posts', 'caption_fb_orig'); add('social_posts', 'caption_ig_orig'); add('social_posts', 'image_orig'); add('social_posts', 'metrics'); add('social_posts', 'metrics_at');
  add('social_comments', 'reply_orig');
  add('social_posts', 'format', "TEXT NOT NULL DEFAULT 'post'"); // post | reel | story
  add('social_comments', 'kind', "TEXT NOT NULL DEFAULT 'comment'"); // comment | dm
  add('social_ads', 'country'); // the one country a boost ran in, so each country's cost per sign-up can be compared
  add('social_comments', 'thread_id');
  // A stock photo Nova made into a branded picture: the photo's address, who took it, and the words printed on it.
  add('social_posts', 'stock_src'); add('social_posts', 'stock_credit'); add('social_posts', 'headline'); add('social_posts', 'subline'); add('social_posts', 'music_id'); add('social_posts', 'music_title');
}

/** "Tue 19:30, Sun 11:00" → [{ dow: 2, h: 19, m: 30 }, …]; throws on anything it can't read. */
export function parseSlots(text) {
  const out = String(text || '').split(/[,;\n]+/).map((x) => x.trim()).filter(Boolean).map((x) => {
    const m = x.match(/^(mon|tue|wed|thu|fri|sat|sun)[a-z]*\.?\s+(\d{1,2})[:.](\d{2})$/i);
    if (!m || Number(m[2]) > 23 || Number(m[3]) > 59) throw new Error(`Can't read "${x}". Write slots like "Tue 19:30, Sun 11:00".`);
    return { dow: DAYS.findIndex((d) => d.toLowerCase() === m[1].slice(0, 3).toLowerCase()), h: Number(m[2]), m: Number(m[3]) };
  });
  if (out.length > 21) throw new Error('At most 21 slots a week (3 a day).');
  return out;
}

/** Minutes the time zone is ahead of UTC at that moment. */
const tzOffset = (ms, tz) => {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' })
    .formatToParts(new Date(ms)).map((x) => [x.type, x.value]));
  return (Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second) - ms) / 60000;
};
/** A wall-clock time in Stockholm ("2026-12-08", 19, 30) → a Date. */
export const homeTime = (ymd, h, m, tz = HOME_TZ) => {
  const [y, mo, d] = ymd.split('-').map(Number);
  const guess = Date.UTC(y, mo - 1, d, h, m);
  let t = guess - tzOffset(guess, tz) * 60000;
  t = guess - tzOffset(t, tz) * 60000;
  return new Date(t);
};

export function mountSocial(app, api, { db, wrap, requireRole, HttpError, str, normEmail, mailer, publicBase, meta, brain, now = () => new Date(),
  memberStats = () => '', trialDays = () => 0, appsLine = () => 'the web at pairmundo.com', stock = null, saveMedia = null, compose = composeCreative, composeVideo = composeReel, ads = null }) {
  ensureSocialSchema(db);
  const bad = (m) => new HttpError(400, m);
  const notFound = () => new HttpError(404, 'Not found.');
  const admin = requireRole('admin');
  const iso = (d = now()) => d.toISOString();
  const ymd = (d = now()) => new Intl.DateTimeFormat('en-CA', { timeZone: HOME_TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
  const localHour = () => Number(new Intl.DateTimeFormat('en-GB', { timeZone: HOME_TZ, hour: '2-digit', hourCycle: 'h23' }).format(now()));
  const weekdayHome = () => new Intl.DateTimeFormat('en-GB', { timeZone: HOME_TZ, weekday: 'short' }).format(now());
  const label = (d) => new Intl.DateTimeFormat('en-GB', { timeZone: HOME_TZ, weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(d);

  // ---------- settings ----------
  const get = (k, def = null) => db.prepare('SELECT value FROM social_settings WHERE key = ?').get(k)?.value ?? def;
  const set = (k, v) => db.prepare('INSERT INTO social_settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').run(k, v == null ? null : String(v));
  const event = (kind, body) => db.prepare('INSERT INTO social_events (kind, body) VALUES (?, ?)').run(kind, body);
  const mode = () => get('mode', 'approval'); // approval | auto | paused
  const slotsText = () => get('slots') || DEFAULT_SLOTS;
  const reelSlots = () => get('reel_slots') ?? DEFAULT_REEL_SLOTS;
  const storySlots = () => get('story_slots') ?? DEFAULT_STORY_SLOTS;
  const dmsOn = () => get('dms', '1') === '1';
  /** The languages Nova posts in (all of them unless Badji narrowed it down). */
  const languages = () => (get('languages') || Object.keys(LANGUAGES).join(',')).split(',').map((x) => x.trim()).filter((x) => LANGUAGES[x]);
  const where = (c) => (c.kind === 'dm' ? (c.platform === 'messenger' ? 'Messenger' : 'Instagram DM') : c.platform === 'instagram' ? 'Instagram comment' : 'Facebook comment');
  const notes = () => get('notes') || '';
  /** The lessons the agent follows now, one per line. */
  const playbook = () => db.prepare('SELECT playbook FROM social_lessons ORDER BY id DESC LIMIT 1').get()?.playbook || '';
  const notifyTo = () => get('notify_email') || process.env.SOCIAL_NOTIFY_EMAIL || process.env.OUTREACH_NOTIFY_EMAIL || process.env.PARTNERS_REPLY_TO || 'badji@pairmundo.com';
  const tellBadji = (subject, text) => Promise.resolve(mailer({ to: notifyTo(), subject: `[${SOCIAL_AGENT_NAME}] ${subject}`, text: `${text}\n\nOpen ${SOCIAL_AGENT_NAME}: ${publicBase()}/#/admin/social` }))
    .catch((e) => console.error('Social agent notice failed:', e.message));
  const pause = (why) => {
    if (mode() === 'paused') return;
    set('mode_before_pause', mode()); set('mode', 'paused'); set('paused_reason', why);
    event('paused', why);
    tellBadji('Paused', `${SOCIAL_AGENT_NAME} paused itself.\n\n${why}\n\nWhen it's fixed, press Resume in Admin${/Meta refused/.test(why) ? ', or wait: it carries on by itself once the token works' : ''}.`);
  };
  const resume = (by) => {
    set('mode', get('mode_before_pause') || 'approval'); set('paused_reason', null);
    db.prepare("UPDATE social_comments SET status = 'queued', error = NULL WHERE status = 'failed' AND action IN ('reply', 'hide')").run();
    event('mode', `Resumed by ${by}.`);
  };
  const failed = (e, what) => {
    if (e?.auth) pause(`Meta refused ${what}: ${e.message}. The Page token has probably expired or lost a permission: put a new one (a system user token never expires) in META_PAGE_TOKEN on Render. ${SOCIAL_AGENT_NAME} checks every 30 minutes and carries on by itself once it works.`);
  };

  // ---------- posts ----------
  const imageUrl = (image) => (/^https?:\/\//.test(image) ? image : `${publicBase()}/media/social/${mediaFile(image)}`);
  const formatOf = (image) => libraryItem(image)?.format || (/\.mp4(\?|$)/i.test(image) ? 'reel' : 'post');
  const libraryItem = (key) => LIBRARY.find((x) => x.key === key) || null;
  /** Library media Badji said not to use again ("Don't use this again" on a post). */
  const retired = () => { try { return JSON.parse(get('retired_media') || '[]'); } catch { return []; } };
  const usable = () => usableLibrary({ now: new Date(now()), retired: retired() });
  const trackedLink = (id) => `${publicBase()}/?src=social-fb-${id}`;
  const fill = (caption, id) => String(caption || '').replaceAll('{link}', trackedLink(id));
  const post = (id) => db.prepare('SELECT * FROM social_posts WHERE id = ?').get(id);
  const sourceKey = (p) => `social-fb-${p.id}`;
  const signupsFor = (src) => db.prepare('SELECT (SELECT COUNT(*) FROM users WHERE source = ?) + (SELECT COUNT(*) FROM waitlist WHERE source = ?) n').get(src, src).n;

  /** The free posting slots from now to `days` ahead, at least 2 hours out so there's time to approve them. */
  const freeSlots = (days = 9) => {
    const slots = [...parseSlots(slotsText()).map((x) => ({ ...x, format: 'post' })), ...parseSlots(reelSlots()).map((x) => ({ ...x, format: 'reel' })),
      ...parseSlots(storySlots()).map((x) => ({ ...x, format: 'story' }))];
    const taken = new Set(db.prepare("SELECT planned_for, format FROM social_posts WHERE status <> 'skipped'").all().map((r) => `${r.format}|${r.planned_for}`));
    const out = [];
    for (let i = 0; i < days; i++) {
      const d = new Date(now().getTime() + i * 86400000);
      const day = ymd(d);
      const dow = DAYS.indexOf(new Intl.DateTimeFormat('en-GB', { timeZone: HOME_TZ, weekday: 'short' }).format(d));
      for (const s of slots.filter((x) => x.dow === dow)) {
        const at = homeTime(day, s.h, s.m);
        if (at.getTime() < now().getTime() + 2 * 3600 * 1000 || taken.has(`${s.format}|${at.toISOString()}`)) continue;
        out.push({ id: `${s.format}@${at.toISOString()}`, at: at.toISOString(), format: s.format, label: label(at) });
      }
    }
    return out.sort((a, b) => a.at.localeCompare(b.at));
  };
  const sources = () => db.prepare("SELECT * FROM social_posts WHERE status IN ('published', 'partial') ORDER BY planned_for DESC LIMIT 20").all()
    .map((p) => `${p.image} (${p.audience}, ${p.lang}) "${p.theme}": ${signupsFor(sourceKey(p))} sign-ups`).join('; ');

  /** Writes posts for the free slots ahead. In approval mode they wait for Badji; on auto they're queued. */
  const stockOn = () => !!(stock && saveMedia);
  /** Prints the headline and line on the photo and saves it where Meta can fetch it. Returns its public address. */
  const stockVideoOn = () => stockOn() && !!stock.searchVideos;
  const render = async ({ src, headline, subline, lang, format }) => {
    const file = await stock.download(src);
    const reel = format === 'reel';
    const buf = reel ? await composeVideo({ video: file, headline, subline, lang }) : await compose({ photo: file, headline, subline, lang, format });
    const url = await saveMedia(`social-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}.${reel ? 'mp4' : 'jpg'}`, buf);
    return /^https?:\/\//.test(url) ? url : `${publicBase()}${url}`;
  };
  /** Finds stock photos for the query, lets Claude pick one by looking at them, and makes the branded picture. */
  const stockCreative = async ({ query, headline, subline, lang, audience, format }) => {
    const candidates = format === 'reel' ? await stock.searchVideos(query, { count: 6 }) : await stock.search(query, { orientation: 'portrait', count: 8 });
    if (!candidates.length) throw new Error(`no stock ${format === 'reel' ? 'videos' : 'photos'} for "${query}"`);
    let pick = null;
    try { pick = await brain.pickStock({ candidates, query, headline, audience, format }); } catch { pick = { pick: candidates[0].id }; }
    const c = candidates.find((x) => x.id === pick?.pick);
    if (!c) throw new Error(`none of the photos for "${query}" fit`);
    const image = await render({ src: c.src, headline, subline, lang, format });
    return { image, stock_src: c.src, stock_credit: `${c.photographer || 'A photographer'} on ${c.source || 'Pexels'}${c.page_url ? ` · ${c.page_url}` : ''}` };
  };
  const plan = async (days = 9) => {
    const slots = freeSlots(days);
    if (!slots.length) return { added: 0 };
    const recent = db.prepare("SELECT planned_for, image, theme FROM social_posts WHERE status <> 'skipped' ORDER BY planned_for DESC LIMIT 12").all()
      .map((r) => ({ date: r.planned_for.slice(0, 10), image: r.image, theme: r.theme || '' }));
    // Countries Nova advertises in need family posts in a language people there read, so those languages are planned too.
    const adMarkets = ads && adsBudget() ? countryShares().map((x) => ({ ...x, langs: ['en', ...(COUNTRY_LANGS[x.country] || [])] })) : [];
    const r = await brain.planWeek({ slots, recent, stats: memberStats(), sources: sources(), notes: notes(), trialDays: trialDays(), apps: appsLine(), playbook: playbook(),
      languages: [...new Set([...languages(), ...adMarkets.flatMap((m) => m.langs).filter((l) => LANGUAGES[l])])], stock: stockOn(), stockVideo: stockVideoOn(), library: usable(), today: ymd(), performance: performance(), music: musicOn(),
      adMarkets });
    const ok = new Set(usable().map((x) => x.key));
    let added = 0;
    for (const p of r?.posts || []) {
      const slot = slots.find((x) => x.id === p.slot);
      // The media must exist and be of the slot's format (or a stock photo for a post or Story); feed posts and Reels
      // need both captions, Stories none.
      const isStock = p.image === 'stock' && stockOn() && (slot?.format !== 'reel' || stockVideoOn()) && p.stock_query && p.headline;
      if (!slot || (!isStock && (!ok.has(p.image) || libraryItem(p.image)?.format !== slot.format))) continue;
      if (slot.format !== 'story' && (!p.caption_facebook || !p.caption_instagram)) continue;
      if (db.prepare("SELECT 1 FROM social_posts WHERE planned_for = ? AND format = ? AND status <> 'skipped'").get(slot.at, slot.format)) continue;
      const fb = slot.format === 'story' ? '' : p.caption_facebook.slice(0, 5000); const ig = slot.format === 'story' ? '' : p.caption_instagram.slice(0, 2200);
      let made = { image: p.image, stock_src: null, stock_credit: null };
      if (isStock) {
        try { made = await stockCreative({ query: p.stock_query, headline: str(p.headline, 120), subline: str(p.subline, 200), lang: p.lang, audience: p.audience, format: slot.format }); }
        catch (e) { event('error', `Stock photo for ${slot.label}: ${e.message}. That slot stays free.`); continue; }
      }
      const tune = slot.format === 'reel' ? await chooseMusic({ query: p.music_query, theme: p.theme, caption: ig, audience: p.audience }) : null;
      db.prepare(`INSERT INTO social_posts (planned_for, format, lang, audience, theme, image, caption_fb, caption_ig, status, caption_fb_orig, caption_ig_orig, image_orig, stock_src, stock_credit, headline, subline, music_id, music_title)
        VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`)
        .run(slot.at, slot.format, p.lang, p.audience, str(p.theme, 200), made.image, fb, ig, mode() === 'auto' ? 'queued' : 'draft', fb, ig, made.image, made.stock_src, made.stock_credit,
          isStock ? str(p.headline, 120) : null, isStock ? str(p.subline, 200) : null, tune?.id || null, tune?.title || null);
      added++;
    }
    if (added) event('plan', `Planned ${added} post${added === 1 ? '' : 's'}${mode() === 'auto' ? '' : ', waiting for your OK'}.`);
    return { added };
  };

  // ---------- music ----------
  const musicOn = () => !!(meta?.searchMusic && meta.igUserId);
  /** A track from Instagram's licensed music for a Reel: searched by mood, plus what's trending, and picked by the brain. */
  const chooseMusic = async ({ query, theme, caption, audience }) => {
    if (!musicOn()) return null;
    try {
      const found = [...await meta.searchMusic(str(query, 100) || 'upbeat feel good'), ...await meta.searchMusic('').catch(() => [])];
      const tracks = [...new Map(found.map((t) => [t.id, t])).values()].slice(0, 30);
      if (!tracks.length) return null;
      const r = await brain.pickMusic({ tracks, theme, caption, audience });
      const t = tracks.find((x) => x.id === String(r?.pick || ''));
      return t ? { id: t.id, title: [t.title, t.artist].filter(Boolean).join(' · ') } : null;
    } catch (e) { event('error', `Music for a Reel: ${e.message}. It goes out with its own sound.`); return null; }
  };

  const publish = async (p) => {
    const platforms = [['facebook', true], ['instagram', !!meta.igUserId]].filter(([, on]) => on).map(([k]) => k);
    const done = {}; const errors = [];
    for (const pl of platforms) {
      if (pl === 'facebook' && p.fb_id) continue;
      if (pl === 'instagram' && p.ig_id) continue;
      try {
        const format = p.format || 'post';
        const r = pl === 'facebook' ? await meta.publishFacebook({ caption: fill(p.caption_fb, p.id), imageUrl: imageUrl(p.image), format })
          : await meta.publishInstagram({ caption: fill(p.caption_ig, p.id), imageUrl: imageUrl(p.image), format, audioId: format === 'reel' ? p.music_id : null })
            .catch(async (e) => {
              // Instagram can withdraw a track: the Reel still goes out, with its own sound.
              if (!(format === 'reel' && p.music_id) || e?.auth) throw e;
              event('error', `Instagram refused the music "${p.music_title}" (${e.message}), so the Reel went out without it.`);
              return meta.publishInstagram({ caption: fill(p.caption_ig, p.id), imageUrl: imageUrl(p.image), format });
            });
        Object.assign(done, pl === 'facebook' ? { fb_id: r.id, fb_url: r.url } : { ig_id: r.id, ig_url: r.url });
      } catch (e) { errors.push(`${pl}: ${e.message}`); failed(e, `the ${pl} post`); }
    }
    const fresh = { ...p, ...done };
    const ok = [fresh.fb_id, meta.igUserId ? fresh.ig_id : 'n/a'].filter(Boolean).length;
    const status = errors.length === 0 ? 'published' : ok ? 'partial' : 'failed';
    db.prepare('UPDATE social_posts SET status = ?, fb_id = ?, fb_url = ?, ig_id = ?, ig_url = ?, error = ?, published_at = ? WHERE id = ?')
      .run(status, fresh.fb_id || null, fresh.fb_url || null, fresh.ig_id || null, fresh.ig_url || null, errors.join('; ') || null, status === 'failed' ? null : iso(), p.id);
    event(status === 'published' ? 'post' : 'error', status === 'published' ? `Posted "${p.theme || p.image}".` : `Post "${p.theme || p.image}" ${status}: ${errors.join('; ')}`);
    if (status !== 'published' && mode() !== 'paused') tellBadji(`A post ${status === 'partial' ? 'only partly went out' : 'failed'}`, `"${p.theme || p.image}" at ${label(new Date(p.planned_for))}:\n${errors.join('\n')}`);
    return status;
  };

  /** Posts whose time has come: published (queued), or skipped (drafts nobody approved, or far too late). */
  const postDue = async () => {
    const t = iso();
    for (const p of db.prepare("SELECT * FROM social_posts WHERE status = 'draft' AND planned_for <= ?").all(t)) {
      db.prepare("UPDATE social_posts SET status = 'skipped', reason = 'Not approved before its time' WHERE id = ?").run(p.id);
      event('skip', `Skipped "${p.theme || p.image}": it wasn't approved before ${label(new Date(p.planned_for))}.`);
    }
    if (!meta || mode() === 'paused') return;
    for (const p of db.prepare("SELECT * FROM social_posts WHERE status = 'queued' AND planned_for <= ? ORDER BY planned_for").all(t)) {
      if (now().getTime() - Date.parse(p.planned_for) > LATE_MS) {
        db.prepare("UPDATE social_posts SET status = 'skipped', reason = 'Missed its time by more than 6 hours' WHERE id = ?").run(p.id);
        continue;
      }
      await publish(p);
      if (mode() === 'paused') return;
    }
  };

  // ---------- comments ----------
  const comment = (id) => db.prepare('SELECT * FROM social_comments WHERE id = ?').get(id);
  const replyDelay = () => Number(process.env.SOCIAL_REPLY_DELAY_MS ?? 3 * 60000);
  const threadOf = (c) => {
    const root = c.parent_id || c.external_id;
    const rows = c.kind === 'dm' ? db.prepare("SELECT * FROM social_comments WHERE kind = 'dm' AND thread_id = ? AND id <> ? ORDER BY commented_at, id").all(c.thread_id, c.id ?? -1)
      : db.prepare('SELECT * FROM social_comments WHERE (external_id = ? OR parent_id = ?) AND id <> ? ORDER BY commented_at, id').all(root, root, c.id ?? -1);
    return rows
      .map((x) => `${x.author}: ${x.text}${x.status === 'sent' && x.reply_text ? `\nPairMundo: ${x.reply_text}` : ''}`).join('\n').slice(-4000);
  };
  const repliesSince = (ms) => db.prepare("SELECT COUNT(*) n FROM social_comments WHERE status = 'sent' AND done_at >= ?").get(new Date(now().getTime() - ms).toISOString()).n;
  const repliesToPersonToday = (c) => db.prepare("SELECT COUNT(*) n FROM social_comments WHERE status IN ('sent', 'queued') AND platform = ? AND author_id = ? AND created_at >= datetime('now', '-1 day')").get(c.platform, c.author_id).n;

  const pollComments = async () => {
    if (!meta) return { added: 0 };
    let list = [];
    const sourcesToRead = [['Facebook comments', () => meta.facebookComments()], ['Instagram comments', () => meta.instagramComments()]];
    if (dmsOn() && meta.directMessages) sourcesToRead.push(['private messages', () => meta.directMessages()]);
    for (const [what, fn] of sourcesToRead) {
      try { list = list.concat(await fn()); } catch (e) { event('error', `Reading ${what}: ${e.message}`); failed(e, `reading ${what}`); }
    }
    // The first time, everything already there is history: the agent only answers what comes after it started.
    const first = !get('comments_from');
    if (first) set('comments_from', iso());
    const from = get('comments_from');
    const fresh = list.filter((c) => !db.prepare('SELECT 1 FROM social_comments WHERE external_id = ?').get(c.id))
      .sort((a, b) => String(a.at).localeCompare(String(b.at)));
    // Several new messages in one conversation get one answer, to the latest; the earlier ones are its context.
    const lastInThread = new Map();
    for (const c of fresh) if (c.kind === 'dm') lastInThread.set(c.thread_id, c.id);
    let added = 0; const held = [];
    for (const c of fresh) {
      const row = { kind: c.kind === 'dm' ? 'dm' : 'comment', thread_id: c.thread_id || null, platform: c.platform, external_id: c.id, post_external_id: c.post_id ?? null, post_text: String(c.post_text || '').slice(0, 2000), post_url: c.post_url ?? null, parent_id: c.parent_id ?? null,
        author: str(c.author, 120), author_id: c.author_id ?? null, text: String(c.text || '').slice(0, 4000), commented_at: c.at ?? null };
      const insert = (f) => db.prepare(`INSERT INTO social_comments (${Object.keys(f).join(', ')}) VALUES (${Object.keys(f).map(() => '?').join(', ')})`).run(...Object.values(f)).lastInsertRowid;
      if (first || (c.at && Date.parse(c.at) < Date.parse(from))) { insert({ ...row, status: 'ignored', reason: 'From before the agent started' }); continue; }
      if (row.kind === 'dm' && lastInThread.get(c.thread_id) !== c.id) { insert({ ...row, status: 'ignored', reason: 'Answered together with their next message' }); continue; }
      let d;
      try { d = await brain.handleComment({ comment: row, post: row.post_text, earlier: threadOf(row), trialDays: trialDays(), apps: appsLine(), notes: notes(), playbook: playbook(), channel: row.kind }); }
      catch (e) { d = { category: 'other', summary: row.text.slice(0, 120), action: 'escalate', reply_text: '', reason: `Couldn't decide: ${e.message}` }; }
      let { action } = d;
      let reason = d.reason || '';
      if (row.kind === 'dm' && action === 'hide') action = 'ignore'; // DMs can't be hidden
      if (action === 'reply' && !String(d.reply_text || '').trim()) { action = 'escalate'; reason = 'No reply was written.'; }
      if (action === 'reply' && c.author_id && repliesToPersonToday(row) >= MAX_REPLIES_PERSON_DAY) { action = 'escalate'; reason = `Already answered this person ${MAX_REPLIES_PERSON_DAY} times today.`; }
      const status = action === 'ignore' ? 'ignored' : action === 'escalate' ? 'held' : mode() === 'auto' ? 'queued' : 'draft';
      const id = insert({ ...row, category: d.category, summary: str(d.summary, 300), reason: str(reason, 300), action, reply_text: String(d.reply_text || '').slice(0, 2000), reply_orig: String(d.reply_text || '').slice(0, 2000), status,
        send_after: status === 'queued' ? new Date(now().getTime() + replyDelay()).toISOString() : null });
      added++;
      if (status === 'held') held.push(comment(id));
    }
    if (held.length) {
      tellBadji(`${held.length} message${held.length === 1 ? '' : 's'} need${held.length === 1 ? 's' : ''} you`, held.map((h) => `${where(h)}, ${h.author}: "${h.text}"\nWhy it's yours: ${h.reason || h.category}${h.reply_text ? `\nSuggested reply: ${h.reply_text}` : ''}${h.post_url ? `\n${h.post_url}` : ''}`).join('\n\n'));
    }
    if (added) event('comments', `${added} new comment${added === 1 ? '' : 's'}${held.length ? `, ${held.length} for you` : ''}.`);
    return { added };
  };

  const act = async (c) => {
    try {
      if (c.kind === 'dm') {
        // Meta only lets a Page answer within 24 hours of the person's last message.
        if (c.commented_at && now().getTime() - Date.parse(c.commented_at) > 23.5 * 3600 * 1000) {
          db.prepare("UPDATE social_comments SET status = 'held', reason = 'Too late to answer from here: Meta allows replies within 24 hours. Answer in the Meta Business Suite inbox.' WHERE id = ?").run(c.id);
          return false;
        }
        const r = await meta.sendMessage(c.author_id, c.reply_text);
        db.prepare("UPDATE social_comments SET status = 'sent', reply_id = ?, done_at = ?, error = NULL WHERE id = ?").run(r.id || null, iso(), c.id);
      } else if (c.action === 'hide') {
        await meta.hide(c.platform, c.external_id);
        db.prepare("UPDATE social_comments SET status = 'hidden', done_at = ?, error = NULL WHERE id = ?").run(iso(), c.id);
      } else {
        const r = await meta.reply(c.platform, c.parent_id || c.external_id, c.reply_text);
        db.prepare("UPDATE social_comments SET status = 'sent', reply_id = ?, done_at = ?, error = NULL WHERE id = ?").run(r.id || null, iso(), c.id);
      }
      return true;
    } catch (e) {
      // A DM Meta won't let the app send (no Advanced Access yet, or the window closed) is one message for Badji, not a reason to pause.
      if (c.kind === 'dm' && e?.code !== 190) {
        db.prepare("UPDATE social_comments SET status = 'held', error = ?, reason = 'Meta refused to send this reply from here. Answer it in the Meta Business Suite inbox.' WHERE id = ?").run(String(e.message).slice(0, 500), c.id);
        return false;
      }
      db.prepare("UPDATE social_comments SET status = 'failed', error = ? WHERE id = ?").run(String(e.message).slice(0, 500), c.id);
      failed(e, c.kind === 'dm' ? 'a private reply' : c.action === 'hide' ? 'hiding a comment' : 'a comment reply');
      return false;
    }
  };
  const replyDue = async () => {
    if (!meta || mode() === 'paused') return;
    const cap = Number(get('replies_per_hour')) || MAX_REPLIES_HOUR;
    for (const c of db.prepare("SELECT * FROM social_comments WHERE status = 'queued' AND (send_after IS NULL OR send_after <= ?) ORDER BY id").all(iso())) {
      if (c.action === 'reply' && repliesSince(3600 * 1000) >= cap) break;
      await act(c);
      if (mode() === 'paused') return;
    }
  };

  // ---------- self-improvement ----------
  /** Likes, comments and shares for posts of the last 6 weeks, refreshed at most twice a day. */
  const refreshMetrics = async () => {
    if (!meta) return 0;
    let n = 0;
    const rows = db.prepare(`SELECT * FROM social_posts WHERE status IN ('published', 'partial') AND published_at >= ? AND (metrics_at IS NULL OR metrics_at < ?)`)
      .all(new Date(now().getTime() - 42 * 86400000).toISOString(), new Date(now().getTime() - 12 * 3600000).toISOString());
    for (const p of rows) {
      const m = {};
      for (const [pl, id] of [['facebook', p.fb_id], ['instagram', p.ig_id]]) {
        if (!id) continue;
        try { m[pl] = await meta.postMetrics(pl, id); } catch (e) { failed(e, 'post results'); }
      }
      db.prepare('UPDATE social_posts SET metrics = ?, metrics_at = ? WHERE id = ?').run(JSON.stringify(m), iso(), p.id);
      n++;
    }
    return n;
  };
  const metricsOf = (p) => { try { return JSON.parse(p.metrics || '{}') || {}; } catch { return {}; } };
  const score = (m) => ['facebook', 'instagram'].reduce((t, k) => t + (m[k] ? (m[k].likes || 0) + 2 * (m[k].comments || 0) + 3 * (m[k].shares || 0) + 3 * (m[k].saves || 0) : 0), 0);
  const reachOf = (m) => ['facebook', 'instagram'].reduce((t, k) => t + (m[k]?.reach || 0), 0);
  /**
   * What did best and worst in the last 8 weeks, for the planner: single posts, and averages by format, language,
   * audience, media and posting time. Sign-ups count 10 points each, so posts that bring members win.
   */
  const performance = () => {
    const since = new Date(now().getTime() - 56 * 86400000).toISOString();
    const rows = db.prepare("SELECT * FROM social_posts WHERE status IN ('published', 'partial') AND published_at >= ? AND metrics IS NOT NULL").all(since)
      .map((p) => { const m = metricsOf(p); const signups = signupsFor(sourceKey(p)); return { ...p, m, signups, pts: score(m) + 10 * signups, reach: reachOf(m) }; });
    if (!rows.length) return '';
    const when = (p) => { const d = new Date(p.planned_for); return `${new Intl.DateTimeFormat('en-GB', { timeZone: HOME_TZ, weekday: 'short' }).format(d)} ${new Intl.DateTimeFormat('en-GB', { timeZone: HOME_TZ, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(d)}`; };
    const line = (p) => `${p.pts} pts${p.reach ? `, reach ${p.reach}` : ''}${p.m.instagram?.views ? `, ${p.m.instagram.views} views` : ''}: ${p.format} ${p.lang} ${p.audience} ${p.stock_src ? 'stock photo' : p.image}, ${when(p)}${p.music_title ? `, music "${p.music_title}"` : ''}, "${p.theme}"`;
    const sorted = [...rows].sort((a, b) => b.pts - a.pts);
    const avg = (key) => {
      const g = {};
      for (const p of rows) { const k = key(p); if (!k) continue; (g[k] ||= []).push(p.pts); }
      return Object.entries(g).map(([k, v]) => [k, Math.round(v.reduce((a, b) => a + b, 0) / v.length), v.length]).sort((a, b) => b[1] - a[1]).map(([k, a, n]) => `${k} ${a} (${n})`).join(', ');
    };
    return [`Best: ${sorted.slice(0, 5).map(line).join(' | ')}`, rows.length > 5 ? `Weakest: ${sorted.slice(-3).map(line).join(' | ')}` : '',
      `Average points (posts) by format: ${avg((p) => p.format)}`, `by language: ${avg((p) => p.lang)}`, `by audience: ${avg((p) => p.audience)}`,
      `by media: ${avg((p) => (p.stock_src ? 'stock photos' : p.image))}`, `by posting time: ${avg(when)}`].filter(Boolean).join('\n');
  };
  const clip = (x, n = 400) => String(x || '').replace(/\s+/g, ' ').slice(0, n);
  /**
   * The weekly self-review (Mondays): post results, sign-ups per post and Badji's edits go to Claude, which rewrites
   * the playbook the agent follows when it writes posts and answers comments. Badji gets what it learned by email.
   */
  const learn = async () => {
    await refreshMetrics();
    const since = new Date(now().getTime() - 42 * 86400000).toISOString();
    const rows = db.prepare("SELECT * FROM social_posts WHERE status IN ('published', 'partial') AND planned_for >= ? ORDER BY planned_for").all(since);
    const postRows = rows.map((p) => ({ ...p, m: metricsOf(p), signups: signupsFor(sourceKey(p)) })).map((p) => ({ ...p, score: score(p.m) }));
    const posts = postRows.map((p) => `- ${label(new Date(p.planned_for))}, ${p.image} (${p.audience}, ${p.lang}) "${p.theme}": ${['facebook', 'instagram'].map((k) => (p.m[k] ? `${k} ${p.m[k].likes} likes, ${p.m[k].comments} comments, ${p.m[k].shares} shares${p.m[k].saves != null ? `, ${p.m[k].saves} saves` : ''}${p.m[k].reach ? `, reach ${p.m[k].reach}` : ''}${p.m[k].views ? `, ${p.m[k].views} views` : ''}` : null)).filter(Boolean).join('; ') || 'no results yet'}; ${p.signups} sign-ups. Caption: ${clip(p.caption_fb, 300)}`).join('\n');
    const edits = [
      ...db.prepare("SELECT * FROM social_posts WHERE created_at >= datetime('now', '-8 days') AND origin = 'agent' AND status <> 'draft'").all()
        .filter((p) => p.caption_fb_orig && (p.caption_fb !== p.caption_fb_orig || p.caption_ig !== p.caption_ig_orig || p.image !== p.image_orig || p.reason === 'Skipped by the admin'))
        .map((p) => (p.reason === 'Skipped by the admin' ? `- Post rejected: "${clip(p.caption_fb_orig, 300)}" (picture ${p.image_orig})`
          : `- Post edited.${p.image !== p.image_orig ? ` Picture ${p.image_orig} → ${p.image}.` : ''}${p.caption_fb !== p.caption_fb_orig ? ` Facebook before: "${clip(p.caption_fb_orig)}" after: "${clip(p.caption_fb)}"` : ''}${p.caption_ig !== p.caption_ig_orig ? ` Instagram before: "${clip(p.caption_ig_orig)}" after: "${clip(p.caption_ig)}"` : ''}`)),
      ...db.prepare("SELECT * FROM social_posts WHERE created_at >= datetime('now', '-8 days') AND origin = 'admin'").all().map((p) => `- Badji wrote his own post: "${clip(p.caption_fb, 300)}"`),
      ...db.prepare("SELECT * FROM social_comments WHERE created_at >= datetime('now', '-8 days') AND reply_orig IS NOT NULL AND reply_orig <> '' AND ((status = 'sent' AND reply_text <> reply_orig) OR reason IN ('Skipped by the admin', 'Answered by Badji'))").all()
        .map((c) => (c.status === 'sent' ? `- Reply edited. Comment: "${clip(c.text, 200)}" Yours: "${clip(c.reply_orig, 250)}" His: "${clip(c.reply_text, 250)}"` : `- Reply not used (${c.reason}). Comment: "${clip(c.text, 200)}" Yours: "${clip(c.reply_orig, 250)}"`)),
    ].join('\n');
    const cs = Object.fromEntries(db.prepare("SELECT category, COUNT(*) n FROM social_comments WHERE created_at >= datetime('now', '-28 days') AND category IS NOT NULL GROUP BY category").all().map((r) => [r.category, r.n]));
    const comments = Object.entries(cs).map(([k, v]) => `${v} ${k}`).join(', ') || 'none';
    if (!postRows.length && !edits) { event('learn', 'Weekly review: nothing to learn from yet.'); return { skipped: true }; }
    const r = await brain.learn({ playbook: playbook(), posts, edits, comments, slots: `Feed posts: ${slotsText()}; Reels: ${reelSlots() || 'none'}; Stories: ${storySlots() || 'none'}`, notes: notes(), postRows });
    const lines = (r?.playbook || []).map((x) => String(x).trim().replace(/^[-•*]\s*/, '')).filter(Boolean).slice(0, 15);
    if (!lines.length) return { skipped: true };
    db.prepare("INSERT INTO social_lessons (playbook, summary, slot_advice, by) VALUES (?, ?, ?, 'agent')").run(lines.map((x) => `- ${x}`).join('\n'), str(r.summary, 3000), str(r.slot_advice, 500) || null);
    event('learn', 'Weekly review done: the playbook is updated.');
    const applied = tuneItself(r);
    tellBadji('What I learned this week', `Hi Badji,\n\n${r.summary}${r.slot_advice ? `\n\nPosting times: ${r.slot_advice}` : ''}${applied.length ? `\n\n${mode() === 'auto' ? 'Changes I made myself' : 'Changes I suggest (I make them myself in "Let it run on its own" mode)'}:\n${applied.map((x) => `- ${x}`).join('\n')}` : ''}${adsSummary() ? `\n\n${adsSummary()}` : ''}\n\nMy playbook now:\n${lines.map((x) => `- ${x}`).join('\n')}\n\nYou can change it in Admin > Social agent > Settings.`);
    return { playbook: lines, summary: r.summary };
  };

  /**
   * Acts on the weekly review: retires media that keeps underperforming and moves posting times. In "on its own"
   * mode it makes the changes itself; otherwise it only lists them for Badji. Returns what changed (or would).
   */
  const tuneItself = (r) => {
    const out = []; const apply = mode() === 'auto';
    const lib = usable();
    const keep = (k) => { const f = libraryItem(k)?.format; return lib.filter((x) => x.format === f && x.key !== k).length >= 3; };
    const toRetire = [...new Set((r?.retire_media || []).map(String))].filter((k) => libraryItem(k) && lib.some((x) => x.key === k) && keep(k)).slice(0, 3);
    if (toRetire.length) {
      if (apply) set('retired_media', JSON.stringify([...retired(), ...toRetire]));
      out.push(`Stop using ${toRetire.join(', ')}: they kept doing worst. (Settings > "Use again" undoes it.)`);
    }
    for (const [k, key, what] of [['posts', 'slots', 'Feed posts'], ['reels', 'reel_slots', 'Reels'], ['stories', 'story_slots', 'Stories']]) {
      const v = str(r?.slots?.[k], 400);
      if (!v) continue;
      let parsed; try { parsed = parseSlots(v); } catch { continue; }
      const nowCount = parseSlots({ slots: slotsText, reel_slots: reelSlots, story_slots: storySlots }[key]()).length;
      if (!parsed.length || Math.abs(parsed.length - nowCount) > 1) continue;
      if (apply) set(key, v);
      out.push(`${what} at ${v}.`);
    }
    if (apply && out.length) event('learn', `Tuned itself: ${out.join(' ')}`);
    return out;
  };

  // ---------- ads ----------
  // Nova boosts its own best posts with a hard monthly cap. Each boost runs BOOST_DAYS and has an end time at Meta, so
  // it stops by itself even if PairMundo is down. The cap counts everything the ad account spent this month.
  const BOOST_DAYS = 5; const MAX_BOOSTS = 2;
  const adsBudget = () => Math.max(0, Number(get('ads_budget')) || 0);
  // Badji's countries, optionally with a share of the budget each, like "DE 70, SE 30". Without shares they split evenly.
  const countryShares = () => {
    const out = [];
    for (const part of String(get('ads_family_countries') ?? 'SE').split(',')) {
      const m = part.trim().toUpperCase().match(/^([A-Z]{2})(?:[\s:=]+(\d+(?:\.\d+)?)%?)?$/);
      if (m && !out.some((x) => x.country === m[1])) out.push({ country: m[1], weight: m[2] == null ? null : Number(m[2]) });
    }
    if (!out.length) out.push({ country: 'SE', weight: null });
    const given = out.filter((x) => x.weight != null); const rest = out.length - given.length;
    const left = Math.max(0, 100 - given.reduce((t, x) => t + x.weight, 0));
    for (const x of out) if (x.weight == null) x.weight = given.length ? (rest ? left / rest : 0) : 100 / out.length;
    const total = out.reduce((t, x) => t + x.weight, 0) || 1;
    return out.map((x) => ({ country: x.country, share: x.weight / total }));
  };
  const sharesText = () => countryShares().map((x) => `${x.country} ${Math.round(x.share * 100)}%`).join(', ');
  // Which post languages people in a country read: its own, plus English.
  const COUNTRY_LANGS = { SE: ['sv'], DE: ['de'], AT: ['de'], CH: ['de', 'fr'], NO: ['no'], DK: ['da'], NL: ['nl'], BE: ['nl', 'fr'], FR: ['fr'], ES: ['es'], PT: ['pt'], FI: ['sv'] };
  const readsIn = (country, lang) => !lang || lang === 'en' || (COUNTRY_LANGS[country] || []).includes(lang);
  /** Countries in the order the next boost should go: the one furthest below its share of this month's boost money first. */
  const countryQueue = () => {
    const shares = countryShares();
    const month = new Date(now().getTime()); const since = new Date(Date.UTC(month.getUTCFullYear(), month.getUTCMonth(), 1)).toISOString();
    const committed = Object.fromEntries(shares.map((x) => [x.country, 0]));
    for (const a of adRows(`status <> 'failed' AND started_at >= '${since}' AND country IS NOT NULL`)) {
      if (a.country in committed) committed[a.country] += a.status === 'active' ? a.daily * BOOST_DAYS : a.spend;
    }
    const total = Object.values(committed).reduce((t, n) => t + n, 0);
    return shares.map((x) => ({ ...x, gap: x.share - (total ? committed[x.country] / total : 0) })).filter((x) => x.share > 0).sort((a, b) => b.gap - a.gap);
  };
  const adRows = (where = "status = 'active'") => db.prepare(`SELECT * FROM social_ads WHERE ${where} ORDER BY started_at DESC`).all();
  const money = (n, cur = get('ads_currency') || 'SEK') => `${Math.round(n)} ${cur}`;
  const endAd = (a, status, reason) => db.prepare('UPDATE social_ads SET status = ?, reason = ?, updated_at = ? WHERE id = ?').run(status, reason, iso(), a.id);
  /** Brings spend, clicks and sign-ups of running boosts up to date, and marks finished ones. */
  const refreshAds = async () => {
    for (const a of adRows()) {
      try {
        const r = await ads.results(a.campaign_id);
        const p = post(a.post_id);
        db.prepare('UPDATE social_ads SET spend = ?, clicks = ?, impressions = ?, reach = ?, signups = ?, updated_at = ? WHERE id = ?')
          .run(r.spend, r.clicks, r.impressions, r.reach, Math.max(0, (p ? signupsFor(sourceKey(p)) : 0) - a.signups_start), iso(), a.id);
      } catch (e) { event('error', `Ad results: ${e.message}`); }
      if (Date.parse(a.ends_at) <= now().getTime()) endAd(a, 'ended', 'Ran its days');
    }
  };
  /**
   * Once a day: stop boosts that clearly don't work, then boost the best recent post if the month's budget allows a
   * whole boost on top of what's already spent and promised. Returns what it did.
   */
  const runAds = async () => {
    if (!ads) return { off: true };
    if (!get('ads_currency')) { try { set('ads_currency', (await ads.account()).currency); } catch (e) { event('error', `Ad account: ${e.message}`); return { error: e.message }; } }
    await refreshAds();
    const budget = adsBudget(); const done = [];
    if (!budget) {
      for (const a of adRows()) { try { await ads.stop(a.campaign_id); } catch { /* ends by itself */ } endAd(a, 'stopped', 'Ad budget set to 0'); done.push(`stopped ${a.id}`); }
      return { off: true, done };
    }
    // Weak boosts: no clicks after a day's budget, or clicks at more than twice the usual price after two days' budget.
    const past = adRows("status <> 'failed' AND clicks > 0").map((a) => a.spend / a.clicks).sort((x, y) => x - y);
    const usualCpc = past.length >= 3 ? past[Math.floor(past.length / 2)] : null;
    for (const a of adRows()) {
      const weak = (a.spend >= a.daily && !a.clicks) || (usualCpc && a.spend >= 2 * a.daily && a.clicks && a.spend / a.clicks > 2 * usualCpc);
      if (!weak) continue;
      try { await ads.stop(a.campaign_id); endAd(a, 'stopped', a.clicks ? 'Clicks cost too much' : 'No clicks'); done.push(`stopped ${a.id}`); event('ads', `Stopped a weak boost (${a.clicks} clicks for ${money(a.spend)}).`); }
      catch (e) { event('error', `Stopping an ad: ${e.message}`); }
    }
    if (mode() === 'paused' || adRows().length >= MAX_BOOSTS) return { done };
    let spent;
    try { spent = await ads.spentThisMonth(); } catch (e) { event('error', `Ad spend: ${e.message}`); return { done }; }
    set('ads_spent_month', spent);
    const promised = adRows().reduce((t, a) => t + a.daily * Math.max(0, (Date.parse(a.ends_at) - now().getTime()) / 86400000), 0);
    const daily = Math.max(1, Math.floor(budget / (BOOST_DAYS * 4)));
    if (spent + promised + daily * BOOST_DAYS > budget) return { done, waiting: 'budget' };
    // Only host families pay, so only family posts are boosted, to parents: the best of the last 2 weeks (at least a day
    // old, so it has results) that wasn't boosted yet.
    // Each boost runs in one country, so cost per sign-up can be compared between them. The country furthest below its
    // share of the budget goes first, with a post in a language people there read.
    const boosted = new Set(adRows('1 = 1').map((a) => a.post_id));
    const candidates = db.prepare("SELECT * FROM social_posts WHERE status IN ('published', 'partial') AND fb_id IS NOT NULL AND format <> 'story' AND audience = 'family' AND published_at BETWEEN ? AND ?")
      .all(new Date(now().getTime() - 14 * 86400000).toISOString(), new Date(now().getTime() - 86400000).toISOString())
      .filter((p) => !boosted.has(p.id)).map((p) => ({ ...p, pts: score(metricsOf(p)) + 10 * signupsFor(sourceKey(p)) }))
      .filter((p) => p.pts > 0).sort((a, b) => b.pts - a.pts);
    let best = null; let country = null; const missed = [];
    for (const q of countryQueue()) {
      best = candidates.find((p) => readsIn(q.country, p.lang));
      if (best) { country = q.country; break; }
      missed.push(q.country);
    }
    if (missed.length) {
      const key = `ads_missed_${missed.join('_')}`;
      if (get(key) !== ymd()) { set(key, ymd()); event('ads', `No recent family post in a language ${missed.join(' or ')} reads, so ${best ? `this boost goes to ${country} instead` : 'nothing was boosted'}. Nova will plan some.`); }
    }
    if (!best) return { done, waiting: 'posts' };
    const ends = new Date(now().getTime() + BOOST_DAYS * 86400000);
    const defaults = [country];
    // The audience: designed for this post, learning from how earlier audiences did, then looked up at Meta.
    let audience = null; let note = 'Broad: your countries only.';
    try {
      const past = adRows("status <> 'failed' AND targeting IS NOT NULL").slice(0, 10).map((a) => `- ${a.targeting}: ${money(a.spend)}, ${a.clicks} clicks${a.clicks ? ` (${money(a.spend / a.clicks)} each)` : ''}, ${a.signups} sign-ups`).join('\n');
      const want = await brain.planAudience({ post: best, stats: memberStats(), past, defaults });
      // Only places Badji allows: the planner can narrow his country list, not leave it.
      const countries = (want.countries || []).map((x) => String(x).toUpperCase()).filter((x) => defaults.includes(x));
      audience = await ads.resolveTargeting({ countries: countries.length ? countries : defaults, cities: want.cities || [], languages: want.languages || [], interests: want.interests || [] });
      audience.cities = audience.cities.filter((c) => defaults.some((d) => c.name.endsWith(`, ${d}`)));
      audience.age_min = Math.max(18, Math.min(60, Number(want.age_min) || 25)); audience.age_max = Math.max(audience.age_min + 5, Math.min(65, Number(want.age_max) || 55));
      note = [audience.cities.length ? audience.cities.map((c) => c.name).join(', ') : audience.countries.join(', '), `ages ${audience.age_min} to ${audience.age_max}`,
        audience.locales.length ? `speaks ${audience.locales.map((l) => l.name).join(' or ')}` : '', audience.interests.length ? `interests: ${audience.interests.map((x) => x.name).join(', ')}` : ''].filter(Boolean).join('; ')
        + (want.reason ? `. Why: ${str(want.reason, 200)}` : '');
    } catch (e) { event('error', `Designing the ad audience: ${e.message}. Using your countries only.`); audience = null; }
    try {
      const ids = await ads.boost({ postId: best.fb_id, name: `Nova: ${String(best.theme || best.image).slice(0, 60)}`, dailyMinor: daily * 100, endTime: ends.toISOString(),
        countries: defaults, ageMin: 25, ageMax: 55, audience });
      if (ids.used && ids.used !== 'precise') note = `Broad: your countries only (${ids.used.replace(/^broad \(|\)$/g, '')})`;
      db.prepare('INSERT INTO social_ads (post_id, campaign_id, adset_id, ad_id, daily, currency, started_at, ends_at, signups_start, targeting, country, updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)')
        .run(best.id, ids.campaign_id, ids.adset_id, ids.ad_id, daily, get('ads_currency'), iso(), ends.toISOString(), signupsFor(sourceKey(best)), str(note, 1000), country, iso());
      event('ads', `Boosting "${best.theme || best.image}" in ${country} for ${BOOST_DAYS} days at ${money(daily)} a day. Audience: ${note}`);
      done.push(`boosted ${best.id}`);
    } catch (e) {
      db.prepare("INSERT INTO social_ads (post_id, daily, currency, status, started_at, ends_at, reason, country, updated_at) VALUES (?,?,?,'failed',?,?,?,?,?)")
        .run(best.id, daily, get('ads_currency'), iso(), iso(), str(e.message, 300), country, iso());
      event('error', `Boosting a post failed: ${e.message}`);
      if (e?.auth) tellBadji('Nova couldn\'t run an ad', `Meta refused: ${e.message}\n\nCheck META_ADS_TOKEN and that the system user has the ad account and the Page.`);
    }
    return { done };
  };
  /** Spend, clicks and sign-ups per country, for comparing cost per sign-up. */
  const countryBreakdown = (rows) => {
    const m = new Map();
    for (const a of rows) {
      const c = a.country || '?'; const x = m.get(c) || { country: c, boosts: 0, spend: 0, clicks: 0, signups: 0 };
      x.boosts += 1; x.spend += a.spend; x.clicks += a.clicks; x.signups += a.signups; m.set(c, x);
    }
    return [...m.values()].sort((a, b) => b.spend - a.spend);
  };
  /** One paragraph on this month's ads for the emails. */
  const adsSummary = () => {
    if (!ads || !adsBudget()) return '';
    const since = new Date(now().getTime() - 31 * 86400000).toISOString();
    const rows = adRows(`status <> 'failed' AND started_at >= '${since}'`);
    const spend = rows.reduce((t, a) => t + a.spend, 0); const clicks = rows.reduce((t, a) => t + a.clicks, 0); const signups = rows.reduce((t, a) => t + a.signups, 0);
    const byCountry = countryBreakdown(rows);
    return `Ads: ${money(Number(get('ads_spent_month')) || 0)} of ${money(adsBudget())} spent this month (split ${sharesText()}). Boosts in the last 31 days: ${rows.length}, ${money(spend)}, ${clicks} clicks${clicks ? ` (${money(spend / clicks)} each)` : ''}, ${signups} sign-ups${signups ? ` (${money(spend / signups)} each)` : ''}.${byCountry.length > 1 ? ` By country: ${byCountry.map((c) => `${c.country} ${money(c.spend)}, ${c.signups} sign-ups${c.signups ? ` (${money(c.spend / c.signups)} each)` : ''}`).join('; ')}.` : ''}`;
  };

  // ---------- daily summary ----------
  const digest = async () => {
    const since = new Date(now().getTime() - 86400000).toISOString();
    const posted = db.prepare("SELECT * FROM social_posts WHERE status IN ('published', 'partial') AND published_at >= ?").all(since);
    const answered = db.prepare("SELECT COUNT(*) n FROM social_comments WHERE status = 'sent' AND done_at >= ?").get(since).n;
    const hidden = db.prepare("SELECT COUNT(*) n FROM social_comments WHERE status = 'hidden' AND done_at >= ?").get(since).n;
    const skipped = db.prepare("SELECT * FROM social_posts WHERE status = 'skipped' AND reason = 'Not approved before its time' AND planned_for >= ?").all(since);
    const w = waiting();
    if (!posted.length && !answered && !hidden && !skipped.length && !w.total) return 'Nothing to report.';
    const lines = [
      posted.length ? `Posted: ${posted.map((p) => `"${p.theme || p.image}"${p.fb_url ? ` ${p.fb_url}` : ''}`).join('; ')}` : 'Nothing posted today.',
      `Comments: ${answered} answered, ${hidden} hidden as spam.`,
      skipped.length ? `Skipped because nobody approved them in time: ${skipped.map((p) => `"${p.theme || p.image}"`).join('; ')}` : '',
      adsSummary(),
      w.total ? `Waiting for you: ${w.held} comment${w.held === 1 ? '' : 's'} only you should answer, ${w.posts} post${w.posts === 1 ? '' : 's'} and ${w.drafts} repl${w.drafts === 1 ? 'y' : 'ies'} to approve${w.failed ? `, ${w.failed} that failed` : ''}.` : 'Nothing waits for you.',
    ].filter(Boolean);
    const text = `Hi Badji,\n\nHere's today on PairMundo's Facebook Page and Instagram.\n\n${lines.join('\n\n')}`;
    await tellBadji(`Today: ${posted.length} post${posted.length === 1 ? '' : 's'}, ${answered} repl${answered === 1 ? 'y' : 'ies'}`, text);
    return text;
  };

  // ---------- the clock ----------
  let running = false;
  const once = async (key, fn) => { if (get(key) === ymd()) return; set(key, ymd()); try { await fn(); } catch (e) { event('error', `${key}: ${e.message}`); } };
  /** One run. index.js calls it every 2 minutes. */
  const tick = async () => {
    if (running || process.env.SOCIAL_OFF) return;
    running = true;
    try {
      // Paused because Meta refused the token: every 30 minutes, check whether a new one works and carry on by itself.
      if (meta && mode() === 'paused' && /Meta refused/.test(get('paused_reason') || '') && now().getTime() - Date.parse(get('token_retry_at') || 0) >= 30 * 60000) {
        set('token_retry_at', iso());
        try { set('meta_check', JSON.stringify({ ...(await meta.verify()), at: iso() })); resume('itself: the Meta token works again'); tellBadji('Running again', `${SOCIAL_AGENT_NAME} checked the Meta token, it works again, so it carried on by itself.`); } catch { /* still refused */ }
      }
      // Once a day: warn a week before the Meta token runs out, so it never stops by surprise.
      if (meta?.tokenExpiry) await once('token_check_on', async () => {
        const at = await meta.tokenExpiry();
        set('token_expires_at', at == null ? null : at ? new Date(at).toISOString() : 'never');
        if (at && at - now().getTime() < 7 * 86400000 && get('token_warned_for') !== String(at)) {
          set('token_warned_for', String(at));
          tellBadji('The Meta token runs out soon', `META_PAGE_TOKEN stops working on ${new Date(at).toUTCString()}. Make a token that never expires (a system user token from Business settings → System users → Generate token) and put it in META_PAGE_TOKEN on Render. ${SOCIAL_AGENT_NAME} picks it up by itself.`);
        }
      });
      if (mode() !== 'paused') {
        // Fridays it plans the week ahead; and whenever nothing is planned for the next 3 days, it plans at once.
        const soon = db.prepare("SELECT COUNT(*) n FROM social_posts WHERE status IN ('draft', 'queued') AND planned_for > ? AND planned_for <= ?")
          .get(iso(), new Date(now().getTime() + 3 * 86400000).toISOString()).n;
        // Mondays it reviews last week and updates its playbook first.
        if (weekdayHome() === 'Mon' && localHour() >= 8) await once('learn_on', () => learn());
        if (weekdayHome() === 'Fri' && localHour() >= 9) await once('plan_fri_on', () => plan());
        else if (!soon && localHour() >= 7) await once('plan_on', () => plan());
      }
      try { await postDue(); } catch (e) { event('error', `Posting: ${e.message}`); }
      if (meta && mode() !== 'paused' && now().getTime() - Date.parse(get('comments_at') || 0) >= COMMENTS_EVERY_MS) {
        set('comments_at', iso());
        try { await pollComments(); } catch (e) { event('error', `Comments: ${e.message}`); }
      }
      try { await replyDue(); } catch (e) { event('error', `Replies: ${e.message}`); }
      if (ads && localHour() >= 10) await once('ads_on', () => runAds());
      if (localHour() >= 18) await once('digest_on', () => digest());
    } finally { running = false; }
  };

  // ---------- admin ----------
  const thumbOf = (image) => (/^https?:\/\//.test(image) ? image : `/media/social/${mediaFile(image)}`);
  const postView = (p) => ({ ...p, format: p.format || 'post', image_url: imageUrl(p.image), thumb: thumbOf(p.image), when: label(new Date(p.planned_for)), link: trackedLink(p.id),
    caption_fb_final: fill(p.caption_fb, p.id), metrics: metricsOf(p), signups: ['published', 'partial'].includes(p.status) ? signupsFor(sourceKey(p)) : null });
  const waiting = () => {
    const n = (q, ...a) => db.prepare(q).get(...a).n;
    const posts = n("SELECT COUNT(*) n FROM social_posts WHERE status = 'draft'");
    const held = n("SELECT COUNT(*) n FROM social_comments WHERE status = 'held'");
    const drafts = n("SELECT COUNT(*) n FROM social_comments WHERE status = 'draft'");
    const failedN = n("SELECT COUNT(*) n FROM social_posts WHERE status IN ('failed', 'partial') AND planned_for >= datetime('now', '-3 days')") + n("SELECT COUNT(*) n FROM social_comments WHERE status = 'failed'");
    return { posts, held, drafts, failed: failedN, total: posts + held + drafts + failedN };
  };
  const status = () => ({
    name: SOCIAL_AGENT_NAME, ai: !!brain.ai, mode: mode(), paused_reason: get('paused_reason'), token_expires_at: get('token_expires_at'), mode_before_pause: get('mode_before_pause'),
    meta: meta ? { page_id: meta.pageId, instagram: !!meta.igUserId, checked: JSON.parse(get('meta_check') || 'null') } : null,
    languages: languages(), all_languages: LANGUAGES, stock: stockOn(),
    slots: slotsText(), reel_slots: reelSlots(), story_slots: storySlots(), dms: dmsOn(), notes: notes(), notify_email: notifyTo(), replies_per_hour: Number(get('replies_per_hour')) || MAX_REPLIES_HOUR,
    waiting: waiting(),
    upcoming: db.prepare("SELECT * FROM social_posts WHERE status IN ('draft', 'queued', 'failed', 'partial') AND planned_for >= ? ORDER BY planned_for").all(new Date(now().getTime() - LATE_MS).toISOString()).map(postView),
    past: db.prepare("SELECT * FROM social_posts WHERE status IN ('published', 'partial', 'skipped', 'failed') AND planned_for < ? ORDER BY planned_for DESC LIMIT 30").all(iso()).map(postView),
    comments_waiting: db.prepare("SELECT * FROM social_comments WHERE status IN ('held', 'draft', 'failed') ORDER BY status = 'held' DESC, id").all(),
    comments_recent: db.prepare("SELECT * FROM social_comments WHERE status IN ('sent', 'hidden', 'ignored', 'skipped') AND reason IS NOT 'From before the agent started' ORDER BY id DESC LIMIT 40").all(),
    playbook: playbook(),
    lessons: db.prepare('SELECT id, summary, slot_advice, by, created_at FROM social_lessons ORDER BY id DESC LIMIT 8').all(),
    library: LIBRARY.map((x) => ({ ...x, url: imageUrl(x.key), thumb: thumbOf(x.key) })), retired: retired(),
    ads: ads ? { budget: adsBudget(), currency: get('ads_currency') || null, spent_month: Number(get('ads_spent_month')) || 0, family_countries: sharesText(),
      by_country: countryBreakdown(adRows(`status <> 'failed' AND started_at >= '${new Date(now().getTime() - 31 * 86400000).toISOString()}'`)),
      boost_days: BOOST_DAYS,
      boosts: db.prepare('SELECT a.*, p.theme, p.image, p.fb_url FROM social_ads a LEFT JOIN social_posts p ON p.id = a.post_id ORDER BY a.id DESC LIMIT 20').all() } : null,
    events: db.prepare('SELECT kind, body, created_at FROM social_events ORDER BY id DESC LIMIT 25').all(),
  });
  api.get('/admin/social', admin, wrap(() => status()));
  api.post('/admin/social/ads/:id', admin, wrap(async (req) => {
    const a = db.prepare('SELECT * FROM social_ads WHERE id = ?').get(Number(req.params.id));
    if (!a) throw notFound();
    if (a.status !== 'active') throw bad('That ad isn\'t running.');
    await ads.stop(a.campaign_id);
    endAd(a, 'stopped', `Stopped by ${req.user.name || 'the admin'}`);
    return status();
  }));
  api.post('/admin/social/settings', admin, wrap((req) => {
    const b = req.body || {};
    if (typeof b.unretire === 'string') set('retired_media', JSON.stringify(retired().filter((k) => k !== b.unretire)));
    if (b.mode === 'resume') resume(req.user.name || 'the admin');
    else if ('mode' in b) {
      if (!['approval', 'auto', 'paused'].includes(b.mode)) throw bad('Mode is approval, auto or paused.');
      set('mode', b.mode);
      if (b.mode !== 'paused') set('paused_reason', null);
      if (b.mode === 'auto') {
        // Everything already approved-in-waiting goes; escalations still wait.
        db.prepare("UPDATE social_posts SET status = 'queued' WHERE status = 'draft' AND planned_for > ?").run(iso());
        db.prepare("UPDATE social_comments SET status = 'queued' WHERE status = 'draft'").run();
      }
      event('mode', `Mode set to ${b.mode} by ${req.user.name || 'the admin'}.`);
    }
    if ('slots' in b) {
      const v = str(b.slots, 400) || DEFAULT_SLOTS;
      try { parseSlots(v); } catch (e) { throw bad(e.message); }
      set('slots', v);
    }
    // Reels and Stories may be empty: then it makes none.
    for (const k of ['reel_slots', 'story_slots']) {
      if (!(k in b)) continue;
      const v = str(b[k], 400) || '';
      try { parseSlots(v); } catch (e) { throw bad(e.message); }
      set(k, v);
    }
    if ('languages' in b) {
      const list = (Array.isArray(b.languages) ? b.languages : String(b.languages || '').split(',')).map((x) => String(x).trim()).filter((x) => LANGUAGES[x]);
      if (!list.length) throw bad('Pick at least one language.');
      set('languages', [...new Set(list)].join(','));
    }
    if ('dms' in b) set('dms', b.dms === true || b.dms === '1' || b.dms === 'on' ? '1' : '0');
    if ('notes' in b) set('notes', String(b.notes || '').trim().slice(0, 2000) || null);
    if ('notify_email' in b) { const e = normEmail(b.notify_email); if (e && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e)) throw bad('Enter a valid email.'); set('notify_email', e || null); }
    if ('ads_budget' in b) {
      const n = Number(b.ads_budget || 0);
      if (!Number.isFinite(n) || n < 0 || n > 1000000) throw bad('Enter a monthly ad budget, or 0 for no ads.');
      set('ads_budget', Math.round(n));
      event('ads', `${req.user.name || 'The admin'} set the monthly ad budget to ${money(n)}.`);
    }
    if ('ads_family_countries' in b) {
      // "DE 70, SE 30", "DE:70%, SE:30" or just "SE, DE" (an even split).
      const parts = String(b.ads_family_countries || '').split(',').map((x) => x.trim().toUpperCase()).filter(Boolean)
        .map((x) => x.match(/^([A-Z]{2})(?:[\s:=]+(\d+(?:\.\d+)?)\s*%?)?$/));
      if (!parts.length || parts.some((m) => !m)) throw bad('Countries are two-letter codes, with a share of the budget if you like: "DE 70, SE 30".');
      const sum = parts.reduce((t, m) => t + (m[2] ? Number(m[2]) : 0), 0);
      if (sum > 100.5) throw bad('The shares add up to more than 100%.');
      if (parts.every((m) => m[2]) && Math.abs(sum - 100) > 0.5) throw bad('The shares should add up to 100%.');
      const seen = new Set(); const out = [];
      for (const m of parts) if (!seen.has(m[1])) { seen.add(m[1]); out.push(m[2] ? `${m[1]} ${Number(m[2])}` : m[1]); }
      set('ads_family_countries', out.join(','));
      event('ads', `${req.user.name || 'The admin'} set the ad countries to ${sharesText()}.`);
    }
    if ('replies_per_hour' in b) {
      const n = Number(b.replies_per_hour);
      if (!Number.isInteger(n) || n < 1 || n > 60) throw bad('Replies an hour is 1 to 60.');
      set('replies_per_hour', n);
    }
    return status();
  }));
  const readWhen = (v) => {
    const m = String(v || '').match(/^(\d{4}-\d{2}-\d{2})[T ](\d{2}):(\d{2})/);
    if (!m) throw bad('Pick a date and time.');
    return homeTime(m[1], Number(m[2]), Number(m[3])).toISOString();
  };
  const readImage = (v) => {
    const x = String(v || '').trim();
    if (LIBRARY_KEYS.includes(x) || /^https:\/\/\S+\.(jpe?g|mp4)(\?\S*)?$/i.test(x)) return x;
    throw bad('Pick something from the library, or give an https link to a JPEG or MP4.');
  };
  api.post('/admin/social/posts', admin, wrap((req) => {
    const b = req.body || {};
    const image = readImage(b.image);
    const when = readWhen(b.planned_for);
    const format = formatOf(image);
    const fb = String(b.caption_fb || '').trim(); const ig = String(b.caption_ig || '').trim() || fb;
    if (!fb && format !== 'story') throw bad('Write the caption.');
    const lib = libraryItem(image);
    const id = db.prepare("INSERT INTO social_posts (planned_for, format, lang, audience, theme, image, caption_fb, caption_ig, status, origin) VALUES (?,?,?,?,?,?,?,?,'queued','admin')")
      .run(when, format, lib?.lang || null, lib?.audience || null, str(b.theme, 200) || 'Your own post', image, fb.slice(0, 5000), ig.slice(0, 2200)).lastInsertRowid;
    event('plan', `${req.user.name || 'The admin'} added a post for ${label(new Date(when))}.`);
    return postView(post(id));
  }));
  api.post('/admin/social/posts/:id', admin, wrap(async (req) => {
    const p = post(Number(req.params.id));
    if (!p) throw notFound();
    const b = req.body || {};
    const action = b.action;
    if (action === 'posted_by_hand') {
      db.prepare("UPDATE social_posts SET status = 'published', published_at = ?, reason = 'Posted by hand' WHERE id = ?").run(iso(), p.id);
      return postView(post(p.id));
    }
    if (!['draft', 'queued', 'failed', 'partial'].includes(p.status)) throw bad('That post already went out or was dropped.');
    const fields = {};
    if (typeof b.caption_fb === 'string') fields.caption_fb = b.caption_fb.trim().slice(0, 5000);
    if (typeof b.caption_ig === 'string') fields.caption_ig = b.caption_ig.trim().slice(0, 2200);
    // New words for a stock picture: print them on the same photo again.
    const head = typeof b.headline === 'string' ? str(b.headline, 120) : null; const subl = typeof b.subline === 'string' ? str(b.subline, 200) : null;
    if (p.stock_src && (!b.image || b.image === p.image) && ((head && head !== p.headline) || (subl != null && subl !== (p.subline || '')))) {
      if (!stockOn()) throw bad('Stock photos are off: set PIXABAY_API_KEY (or PEXELS_API_KEY).');
      fields.headline = head || p.headline; fields.subline = subl ?? p.subline;
      fields.image = await render({ src: p.stock_src, headline: fields.headline, subline: fields.subline, lang: p.lang || 'en', format: p.format || 'post' });
    }
    if (b.image && b.image !== p.image) { fields.image = readImage(b.image); fields.format = formatOf(fields.image); fields.stock_src = null; fields.headline = null; fields.subline = null; fields.stock_credit = null; }
    if (b.planned_for) fields.planned_for = readWhen(b.planned_for);
    const keys = Object.keys(fields);
    if (keys.length) db.prepare(`UPDATE social_posts SET ${keys.map((k) => `${k} = ?`).join(', ')} WHERE id = ?`).run(...keys.map((k) => fields[k]), p.id);
    if (action === 'skip' || action === 'retire') {
      db.prepare("UPDATE social_posts SET status = 'skipped', reason = ? WHERE id = ?").run(action === 'retire' ? 'Skipped, and its media retired, by the admin' : 'Skipped by the admin', p.id);
      if (action === 'retire' && libraryItem(p.image) && !retired().includes(p.image)) {
        set('retired_media', JSON.stringify([...retired(), p.image]));
        event('plan', `${req.user?.name || 'The admin'} retired ${p.image}: Nova won't use it again.`);
      }
    }
    else if (action === 'approve') db.prepare("UPDATE social_posts SET status = 'queued', error = NULL WHERE id = ?").run(p.id);
    else if (action === 'publish') {
      if (!meta) throw bad('Meta is not connected yet, so post it by hand and press "I posted it".');
      db.prepare("UPDATE social_posts SET status = 'queued', planned_for = ?, error = NULL WHERE id = ?").run(iso(), p.id);
      await publish(post(p.id));
    } else if (!['save', 'skip', 'retire'].includes(action)) throw bad('Choose approve, publish, save or skip.');
    return postView(post(p.id));
  }));
  api.post('/admin/social/comments/:id', admin, wrap(async (req) => {
    const c = comment(Number(req.params.id));
    if (!c) throw notFound();
    if (!['draft', 'held', 'failed', 'queued'].includes(c.status)) throw bad('That comment was already handled.');
    const b = req.body || {};
    const text = typeof b.reply_text === 'string' ? b.reply_text.trim().slice(0, 2000) : c.reply_text;
    if (b.action === 'skip' || b.action === 'handled') {
      db.prepare("UPDATE social_comments SET status = 'skipped', reason = ?, done_at = ? WHERE id = ?").run(b.action === 'handled' ? 'Answered by Badji' : 'Skipped by the admin', iso(), c.id);
    } else if (b.action === 'save') db.prepare('UPDATE social_comments SET reply_text = ? WHERE id = ?').run(text, c.id);
    else if (b.action === 'send' || b.action === 'hide') {
      if (b.action === 'send' && !text) throw bad('Write the reply.');
      if (!meta) throw bad('Meta is not connected yet.');
      db.prepare("UPDATE social_comments SET action = ?, reply_text = ?, status = 'queued', send_after = NULL WHERE id = ?").run(b.action === 'hide' ? 'hide' : 'reply', text, c.id);
      await act(comment(c.id));
    } else throw bad('Choose send, hide, save, skip or handled.');
    return comment(c.id);
  }));
  api.post('/admin/social/approve-all', admin, wrap(() => ({
    posts: db.prepare("UPDATE social_posts SET status = 'queued' WHERE status = 'draft' AND planned_for > ?").run(iso()).changes,
    comments: db.prepare("UPDATE social_comments SET status = 'queued', send_after = NULL WHERE status = 'draft'").run().changes,
  })));
  // Badji's own version of the playbook: kept as the newest, and the next review starts from it.
  api.post('/admin/social/playbook', admin, wrap((req) => {
    const lines = String(req.body?.playbook || '').split('\n').map((x) => x.trim().replace(/^[-•*]\s*/, '')).filter(Boolean).slice(0, 30);
    db.prepare("INSERT INTO social_lessons (playbook, summary, by) VALUES (?, ?, ?)").run(lines.map((x) => `- ${x}`).join('\n'), lines.length ? 'Edited by hand.' : 'Cleared by hand.', req.user.name || 'admin');
    event('learn', `${req.user.name || 'The admin'} edited the playbook.`);
    return { playbook: playbook() };
  }));
  const runJob = async (job) => {
    if (job === 'learn') { const r = await learn(); return r.skipped ? { skipped: true } : r; }
    if (job === 'plan') return plan();
    if (job === 'ads') { if (!ads) throw bad('Ads are off: set META_AD_ACCOUNT_ID and META_ADS_TOKEN on Render.'); return runAds(); }
    if (job === 'comments') { if (!meta) throw bad('Meta is not connected yet.'); return pollComments(); }
    if (job === 'digest') return { text: await digest() };
    if (job === 'tick') { await tick(); return { ok: true }; }
    if (job === 'test') {
      if (!meta) throw bad('Meta is not connected yet: set META_PAGE_ID and META_PAGE_TOKEN (and META_IG_USER_ID for Instagram) on Render.');
      try {
        const r = await meta.verify();
        set('meta_check', JSON.stringify({ ...r, at: iso() }));
        if (mode() === 'paused' && /Meta refused/.test(get('paused_reason') || '')) resume('a successful Meta check');
        return r;
      } catch (e) { throw bad(`Meta refused: ${e.message}`); }
    }
    throw bad('Unknown job.');
  };
  api.post('/admin/social/run', admin, wrap((req) => runJob(req.body?.job)));

  return { tick, runJob, learn, refreshMetrics, playbook, plan, postDue, pollComments, replyDue, digest, status, waiting, runAds };
}
