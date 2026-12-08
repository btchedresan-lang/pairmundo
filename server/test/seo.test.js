import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../server/db.js';
import { createApp } from '../server/app.js';

let server; let base;
before(async () => {
  process.env.UPLOAD_DIR = (await import('node:fs')).mkdtempSync((await import('node:os')).tmpdir() + '/aupair-seo-');
  const db = openDb(':memory:');
  const app = createApp(db, { mailer: async () => {} });
  await new Promise((r) => { server = app.listen(0, r); });
  base = `http://127.0.0.1:${server.address().port}`;
});
after(() => server.close());
const get = async (p) => { const r = await fetch(base + p); return { status: r.status, type: r.headers.get('content-type'), text: await r.text() }; };

test('seo: robots.txt and sitemap.xml are real files, not the app page', async () => {
  const robots = await get('/robots.txt');
  assert.match(robots.type, /text\/plain/);
  assert.match(robots.text, /Sitemap: https:\/\/pairmundo\.com\/sitemap\.xml/);
  const map = await get('/sitemap.xml');
  assert.match(map.type, /xml/);
  for (const p of ['/about', '/sv/om-pairmundo', '/au-pair-app/sweden', '/sv/au-pair-app/sverige', '/au-pair-app/germany', '/au-pair-app/united-states']) assert.ok(map.text.includes(`<loc>https://pairmundo.com${p}</loc>`), p);
  assert.match(map.text, /hreflang="sv" href="https:\/\/pairmundo\.com\/sv\/au-pair-app\/sverige"/);
});

test('seo: each country has its own page with its rules, and Sweden has a Swedish one linked both ways', async () => {
  const de = await get('/au-pair-app/germany');
  assert.equal(de.status, 200);
  assert.match(de.text, /<title>Au pair app Germany/);
  assert.match(de.text, /<link rel="canonical" href="https:\/\/pairmundo\.com\/au-pair-app\/germany">/);
  assert.doesNotMatch(de.text, /hreflang/); // no translation yet, so no alternates
  const se = await get('/au-pair-app/sweden');
  assert.match(se.text, /hreflang="sv" href="https:\/\/pairmundo\.com\/sv\/au-pair-app\/sverige"/);
  const sv = await get('/sv/au-pair-app/sverige');
  assert.match(sv.text, /<html lang="sv">/);
  assert.match(sv.text, /Au pair-appen för värdfamiljer och au pairer i Sverige/);
  assert.match(sv.text, /hreflang="en" href="https:\/\/pairmundo\.com\/au-pair-app\/sweden"/);
  assert.match(sv.text, /"@type":"FAQPage"/);
  assert.doesNotMatch(sv.text + se.text, /10[  ,.]?000 kr|500 kr/);
  assert.equal((await get('/au-pair-app/atlantis')).status, 200); // unknown country falls through to the app page
});

test('seo: About pages and the home page tell Google what PairMundo is', async () => {
  const about = await get('/about');
  assert.match(about.text, /<h1>About PairMundo<\/h1>/);
  assert.match(about.text, /"@type":"AboutPage"/);
  assert.match((await get('/sv/om-pairmundo')).text, /<h1>Om PairMundo<\/h1>/);
  const home = await get('/');
  assert.match(home.text, /<title>PairMundo · The au pair app/);
  assert.match(home.text, /"@type":"Organization"/);
  assert.match(home.text, /href="\/au-pair-app"/);
});
