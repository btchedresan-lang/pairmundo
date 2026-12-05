import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import sharp from 'sharp';
import { openDb } from '../server/db.js';
import { createApp } from '../server/app.js';
import { hashPassword } from '../server/auth.js';
import { composeCreative, createStock } from '../server/social-stock.js';

// Nova with stock photos: a pretend Pexels, a pretend Claude, and the real picture maker.
let server; let base; let db; let app; let admin;
const clock = new Date('2026-12-07T10:00:00Z'); // Monday 11:00 in Stockholm
const saved = []; const picks = []; const plans = [];
let photo;
const stock = {
  async search(query) { return [1, 2, 3].map((i) => ({ id: `p${i}`, src: `https://images.pexels.test/${i}.jpg`, thumb: `https://images.pexels.test/${i}-small.jpg`, alt: `${query} ${i}`, photographer: `Photographer ${i}`, page_url: `https://www.pexels.com/photo/${i}` })); },
  async download() { return photo; },
};
const brain = {
  ai: true,
  async planWeek(x) {
    plans.push(x);
    const post = x.slots.find((s) => s.format === 'post');
    const story = x.slots.find((s) => s.format === 'story');
    const reel = x.slots.find((s) => s.format === 'reel');
    const empty = { stock_query: '', headline: '', subline: '' };
    return { posts: [
      { slot: post.id, image: 'stock', lang: 'de', audience: 'family', theme: 'Kita', caption_facebook: 'Noch kein Kita-Platz? 👶 {link}', caption_instagram: 'Noch kein Kita-Platz? Link in Bio', stock_query: 'au pair toddler park', headline: 'Noch kein Kita-Platz?', subline: 'Eine Au-pair hilft zu Hause.' },
      { slot: story.id, image: 'stock', lang: 'es', audience: 'aupair', theme: 'Año', caption_facebook: '', caption_instagram: '', stock_query: 'young woman travel', headline: '¿Un año en el extranjero?', subline: 'Gratis para au pairs.' },
      // A Reel can't be a stock photo: refused, and the slot stays free.
      { slot: reel.id, image: 'stock', lang: 'en', audience: 'family', theme: 'x', caption_facebook: 'x', caption_instagram: 'x', stock_query: 'x', headline: 'x', subline: '' },
      ...x.slots.filter((s) => s.format === 'post').slice(1).map((s) => ({ slot: s.id, image: 'welcome', lang: 'en', audience: 'both', theme: 'Hi', caption_facebook: 'Hi {link}', caption_instagram: 'Hi', ...empty })),
    ] };
  },
  async pickStock({ candidates }) { picks.push(candidates.map((c) => c.id)); return { pick: 'p2', reason: 'Warm light' }; },
  async handleComment() { return { category: 'other', summary: '', action: 'ignore', reply_text: '', reason: '' }; },
};

before(async () => {
  photo = await sharp({ create: { width: 1600, height: 2000, channels: 3, background: '#88aacc' } }).jpeg().toBuffer();
  process.env.AUTH_RATE_LIMIT = '1000';
  process.env.PUBLIC_URL = 'https://pairmundo.test';
  process.env.OUTREACH_OFF = '1';
  process.env.UPLOAD_DIR = mkdtempSync(`${tmpdir()}/stock-`);
  db = openDb(':memory:');
  app = createApp(db, { mailer: async () => {}, pusher: async (msgs) => msgs.map(() => ({ status: 'ok' })), moderator: async () => ({ verdict: 'allow', category: 'none', note: '' }),
    socialMeta: null, socialBrain: brain, socialStock: stock, now: () => clock,
    storage: { kind: 'test', owns: () => false, async save(name, buf) { saved.push({ name, buf }); return `/uploads/${name}`; }, async remove() {} } });
  await new Promise((r) => { server = app.listen(0, r); });
  base = `http://127.0.0.1:${server.address().port}`;
  db.prepare("INSERT INTO users (email, password_hash, role, name, country, email_verified) VALUES ('admin@test.io', ?, 'admin', 'Admin', 'SE', 1)").run(hashPassword('password123'));
  const res = await fetch(`${base}/api/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: 'admin@test.io', password: 'password123' }) });
  admin = (await res.json()).token;
});
after(() => { server.close(); for (const k of ['PUBLIC_URL', 'OUTREACH_OFF']) delete process.env[k]; });
const call = async (method, path, body) => {
  const res = await fetch(`${base}/api${path}`, { method, headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${admin}` }, body: body ? JSON.stringify(body) : undefined });
  return { status: res.status, body: await res.json().catch(() => null) };
};

test('the branded picture: right size for a post and a Story, with any language on it', async () => {
  const post = await sharp(await composeCreative({ photo, headline: 'Noch kein Kita-Platz? Eine Au-pair, die sich wie Familie anfühlt', subline: 'Größer, schöner, ÅÄÖ ñ ç ã', lang: 'de' })).metadata();
  assert.deepEqual([post.width, post.height, post.format], [1080, 1350, 'jpeg']);
  const story = await sharp(await composeCreative({ photo, headline: '¿Un año en el extranjero?', lang: 'es', format: 'story' })).metadata();
  assert.deepEqual([story.width, story.height], [1080, 1920]);
  assert.equal(createStock({ key: '' }), null);
});

test('Pexels search: portrait photos with the photographer, sent with the key', async () => {
  let seen;
  const s = createStock({ key: 'k1', fetchImpl: async (url, opts) => { seen = { url, opts }; return { ok: true, json: async () => ({ photos: [{ id: 9, url: 'https://www.pexels.com/photo/9', photographer: 'Ana', alt: 'Au pair in park', src: { original: 'https://images.pexels.com/9.jpeg', medium: 'https://images.pexels.com/9-m.jpeg' } }] }) }; } });
  const r = await s.search('au pair park');
  assert.equal(seen.opts.headers.Authorization, 'k1');
  assert.match(seen.url, /orientation=portrait/);
  assert.deepEqual(r[0], { id: '9', src: 'https://images.pexels.com/9.jpeg?auto=compress&cs=tinysrgb&w=1600', thumb: 'https://images.pexels.com/9-m.jpeg', alt: 'Au pair in park', photographer: 'Ana', page_url: 'https://www.pexels.com/photo/9', source: 'Pexels' });
});

test('Pixabay search: vertical photos with the uploader, and both providers mixed when both keys are set', async () => {
  const urls = [];
  const fetchImpl = async (url) => { urls.push(url); return { ok: true, json: async () => (url.includes('pixabay')
    ? { hits: [{ id: 5, pageURL: 'https://pixabay.com/photos/5/', user: 'Bo', tags: 'family, kitchen', largeImageURL: 'https://pixabay.com/get/5_1280.jpg', webformatURL: 'https://pixabay.com/get/5_640.jpg' },
      { id: 6, user: 'Cy', largeImageURL: 'https://pixabay.com/get/6_1280.jpg' }] }
    : { photos: [{ id: 9, url: 'https://www.pexels.com/photo/9', photographer: 'Ana', src: { original: 'https://images.pexels.com/9.jpeg' } }] }) }; };
  const pb = createStock({ key: '', pixabayKey: 'pk', fetchImpl });
  assert.deepEqual(pb.providers, ['Pixabay']);
  const r = await pb.search('au pair family', { count: 2 });
  assert.match(urls[0], /key=pk/); assert.match(urls[0], /orientation=vertical/); assert.match(urls[0], /per_page=3/);
  assert.deepEqual(r[0], { id: 'pb5', src: 'https://pixabay.com/get/5_1280.jpg', thumb: 'https://pixabay.com/get/5_640.jpg', alt: 'family, kitchen', photographer: 'Bo', page_url: 'https://pixabay.com/photos/5/', source: 'Pixabay' });
  assert.equal(r.length, 2);
  const both = await createStock({ key: 'k1', pixabayKey: 'pk', fetchImpl }).search('x', { count: 4 });
  assert.deepEqual(both.map((p) => p.source), ['Pixabay', 'Pexels', 'Pixabay']);
  const oneDown = createStock({ key: 'k1', pixabayKey: 'pk', fetchImpl: async (url) => (url.includes('pixabay') ? { ok: false, status: 429 } : fetchImpl(url)) });
  assert.deepEqual((await oneDown.search('x')).map((p) => p.id), ['9']);
});

test('planning: every language is on offer, Claude picks the stock photo, and the words are printed on it', async () => {
  const r = await app.socialAgent.plan();
  assert.ok(r.added >= 3);
  assert.deepEqual(plans[0].languages, ['en', 'sv', 'de', 'fr', 'es', 'pt', 'nl', 'da', 'no']);
  assert.equal(plans[0].stock, true);
  assert.deepEqual(picks, [['p1', 'p2', 'p3'], ['p1', 'p2', 'p3']]);
  const de = db.prepare("SELECT * FROM social_posts WHERE lang = 'de'").get();
  assert.equal(de.format, 'post');
  assert.match(de.image, /^https:\/\/pairmundo\.test\/uploads\/social-.*\.jpg$/);
  assert.equal(de.stock_src, 'https://images.pexels.test/2.jpg');
  assert.equal(de.stock_credit, 'Photographer 2 on Pexels · https://www.pexels.com/photo/2');
  assert.equal(de.headline, 'Noch kein Kita-Platz?');
  const es = db.prepare("SELECT * FROM social_posts WHERE lang = 'es'").get();
  assert.equal(es.format, 'story');
  assert.equal((await sharp(saved[1].buf).metadata()).height, 1920);
  assert.equal(db.prepare("SELECT COUNT(*) n FROM social_posts WHERE format = 'reel'").get().n, 0);

  // Badji changes the headline: the same photo is printed again with the new words.
  const before = saved.length;
  const e = await call('POST', `/admin/social/posts/${de.id}`, { action: 'save', image: de.image, headline: 'Kein Kita-Platz in Sicht?', subline: de.subline });
  assert.equal(e.status, 200);
  assert.equal(saved.length, before + 1);
  assert.notEqual(e.body.image, de.image);
  assert.equal(e.body.headline, 'Kein Kita-Platz in Sicht?');
  // Saving with nothing changed doesn't make a new picture.
  await call('POST', `/admin/social/posts/${de.id}`, { action: 'save', image: e.body.image, headline: 'Kein Kita-Platz in Sicht?', subline: de.subline });
  assert.equal(saved.length, before + 1);
});

test('languages: Badji can narrow them down, never to none', async () => {
  assert.deepEqual((await call('POST', '/admin/social/settings', { languages: ['sv', 'de', 'xx'] })).body.languages, ['sv', 'de']);
  assert.equal((await call('POST', '/admin/social/settings', { languages: [] })).status, 400);
});
