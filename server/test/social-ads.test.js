import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { openDb } from '../server/db.js';
import { createApp } from '../server/app.js';
import { hashPassword } from '../server/auth.js';
import { createAds } from '../server/social-ads.js';
import { MetaError } from '../server/social-meta.js';

// Nova's ads: the Marketing API client against a pretend Meta, and the daily logic with a pretend ad account.
test('the ads client: resolves the audience by name, boosts a post with it, and falls back to broad if Meta refuses it', async () => {
  const calls = [];
  let refuse = false;
  const fetchImpl = async (url, opts = {}) => {
    const u = new URL(url); const body = opts.body ? Object.fromEntries(new URLSearchParams(opts.body)) : null;
    const path = u.pathname.split('/').slice(2).join('/'); const q = Object.fromEntries(u.searchParams);
    calls.push({ method: opts.method || 'GET', path, q, body });
    let r = {};
    if (path === 'search') r = { data: q.type === 'adgeolocation' ? (q.q === 'Atlantis' ? [] : [{ key: '123', name: q.q, country_code: 'SE' }]) : q.type === 'adlocale' ? [{ key: 6, name: 'English (All)' }] : [{ id: '600', name: q.q }] };
    else if (path.endsWith('/campaigns')) r = { id: 'c1' };
    else if (path.endsWith('/adsets')) { if (refuse && body.targeting.includes('flexible_spec')) return { ok: false, status: 400, json: async () => ({ error: { message: 'Invalid interest', code: 100 } }) }; r = { id: 's1' }; }
    else if (path.endsWith('/adcreatives')) r = { id: 'cr1' };
    else if (path.endsWith('/ads')) r = { id: 'a1' };
    else if (path === 'c1/insights') r = { data: [{ spend: '120.5', impressions: '9000', reach: '7000', actions: [{ action_type: 'link_click', value: '64' }] }] };
    return { ok: true, status: 200, json: async () => r };
  };
  const ads = createAds({ adAccountId: '999', token: 't', pageId: '1379', igUserId: '17841', fetchImpl });
  assert.equal(createAds({ adAccountId: '', token: 't', pageId: '1' }), null);
  const aud = await ads.resolveTargeting({ countries: ['se'], cities: ['Stockholm, SE', 'Atlantis'], languages: ['English'], interests: ['Au pair'] });
  assert.deepEqual(aud, { countries: ['SE'], cities: [{ key: '123', name: 'Stockholm, SE' }], locales: [{ key: 6, name: 'English (All)' }], interests: [{ id: '600', name: 'Au pair' }], dropped: ['Atlantis'] });
  const r = await ads.boost({ postId: '1379_55', name: 'Nova: x', dailyMinor: 5000, endTime: '2026-12-10T10:00:00Z', countries: ['SE'], employment: false, audience: { ...aud, age_min: 28, age_max: 50 } });
  assert.deepEqual(r, { campaign_id: 'c1', adset_id: 's1', ad_id: 'a1', used: 'precise' });
  const camp = calls.find((c) => c.path === 'act_999/campaigns').body;
  assert.equal(camp.special_ad_categories, '[]'); assert.equal(camp.objective, 'OUTCOME_TRAFFIC');
  const t = JSON.parse(calls.find((c) => c.path === 'act_999/adsets').body.targeting);
  assert.deepEqual(t, { geo_locations: { cities: [{ key: '123', radius: 15, distance_unit: 'kilometer' }], countries: ['SE'] }, age_min: 28, age_max: 50, locales: [6], flexible_spec: [{ interests: [{ id: '600', name: 'Au pair' }] }] });
  assert.equal(calls.find((c) => c.path === 'act_999/adcreatives').body.object_story_id, '1379_55');

  // An Employment ad: declared, no ages, and a refused audience falls back to the broad one.
  calls.length = 0; refuse = true;
  const e = await ads.boost({ postId: '55', name: 'Nova: y', dailyMinor: 5000, endTime: '2026-12-10T10:00:00Z', countries: ['ES', 'BR'], employment: true, audience: { ...aud } });
  assert.match(e.used, /^broad \(Meta refused the precise audience: Invalid interest\)/);
  assert.equal(calls.find((c) => c.path === 'act_999/campaigns').body.special_ad_categories, '["EMPLOYMENT"]');
  const sets = calls.filter((c) => c.path === 'act_999/adsets').map((c) => JSON.parse(c.body.targeting));
  assert.equal(sets[0].geo_locations.cities[0].radius, 25);
  assert.ok(!('age_min' in sets[0]) && !('age_min' in sets[1]));
  assert.deepEqual(sets[1], { geo_locations: { countries: ['ES', 'BR'] } });
  assert.equal(calls.find((c) => c.path === 'act_999/adcreatives').body.object_story_id, '1379_55');
  assert.deepEqual(await ads.results('c1'), { spend: 120.5, impressions: 9000, reach: 7000, clicks: 64 });
});

let server; let base; let db; let app; let admin;
let clock = new Date('2026-12-07T09:30:00Z'); // Monday 10:30 in Stockholm
const boosts = []; const stopped = []; let spent = 0; let results = {}; const audiences = [];
const fakeAds = {
  async account() { return { name: 'PairMundo', currency: 'SEK', active: true }; },
  async resolveTargeting(x) { return { countries: x.countries, cities: x.cities.map((c, i) => ({ key: String(i), name: c })), locales: [], interests: x.interests.map((n, i) => ({ id: String(i), name: n })), dropped: [] }; },
  async boost(x) { boosts.push(x); return { campaign_id: `c${boosts.length}`, adset_id: 's', ad_id: 'a', used: 'precise' }; },
  async results(id) { return results[id] || { spend: 0, clicks: 0, impressions: 0, reach: 0 }; },
  async spentThisMonth() { return spent; },
  async stop(id) { stopped.push(id); },
};
const brain = {
  ai: true,
  async planWeek() { return { posts: [] }; },
  async handleComment() { return { category: 'other', summary: '', action: 'ignore', reply_text: '', reason: '' }; },
  async planAudience(x) { audiences.push(x); return { countries: ['SE', 'US'], cities: ['Stockholm, SE', 'Oslo, NO'], languages: [], interests: ['Working parent'], age_min: 30, age_max: 48, reason: 'Parents in Stockholm' }; },
};
before(async () => {
  process.env.AUTH_RATE_LIMIT = '1000'; process.env.PUBLIC_URL = 'https://pairmundo.test'; process.env.OUTREACH_OFF = '1';
  process.env.UPLOAD_DIR = mkdtempSync(`${tmpdir()}/ads-`);
  db = openDb(':memory:');
  const meta = { pageId: 'page1', igUserId: null, async verify() { return {}; }, async facebookComments() { return []; }, async instagramComments() { return []; }, async postMetrics() { return { likes: 0, comments: 0, shares: 0 }; } };
  app = createApp(db, { mailer: async () => {}, pusher: async (m) => m.map(() => ({ status: 'ok' })), moderator: async () => ({ verdict: 'allow', category: 'none', note: '' }),
    socialMeta: meta, socialBrain: brain, socialStock: null, socialAds: fakeAds, now: () => clock });
  await new Promise((r) => { server = app.listen(0, r); });
  base = `http://127.0.0.1:${server.address().port}`;
  db.prepare("INSERT INTO users (email, password_hash, role, name, country, email_verified) VALUES ('admin@test.io', ?, 'admin', 'Admin', 'SE', 1)").run(hashPassword('password123'));
  admin = (await (await fetch(`${base}/api/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: 'admin@test.io', password: 'password123' }) })).json()).token;
  const ins = db.prepare("INSERT INTO social_posts (planned_for, format, lang, audience, theme, image, caption_fb, caption_ig, status, fb_id, published_at, metrics) VALUES (?, 'post', ?, ?, ?, 'welcome', 'x', 'x', 'published', ?, ?, ?)");
  ins.run('2026-12-03T18:30:00Z', 'sv', 'family', 'Families in Stockholm', 'page1_1', '2026-12-03T18:30:00Z', JSON.stringify({ facebook: { likes: 40, comments: 6, shares: 3 } }));
  ins.run('2026-12-04T18:30:00Z', 'es', 'aupair', 'Spanish au pairs', 'page1_2', '2026-12-04T18:30:00Z', JSON.stringify({ facebook: { likes: 10, comments: 1, shares: 0 } }));
  ins.run('2026-12-08T09:00:00Z', 'en', 'family', 'Too new', 'page1_3', '2026-12-08T09:00:00Z', JSON.stringify({ facebook: { likes: 99, comments: 9, shares: 9 } }));
});
after(() => { server.close(); for (const k of ['PUBLIC_URL', 'OUTREACH_OFF']) delete process.env[k]; });
const call = async (method, path, body) => {
  const res = await fetch(`${base}/api${path}`, { method, headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${admin}` }, body: body ? JSON.stringify(body) : undefined });
  return { status: res.status, body: await res.json().catch(() => null) };
};

test('ads: nothing without a budget; then the best posts are boosted with a designed audience inside the cap, weak ones stopped', async () => {
  assert.deepEqual((await app.socialAgent.runAds()).off, true);
  assert.equal(boosts.length, 0);
  assert.equal((await call('POST', '/admin/social/settings', { ads_budget: 2000 })).status, 200);
  assert.equal((await call('POST', '/admin/social/settings', { ads_family_countries: 'Sweden' })).status, 400);

  await app.socialAgent.runAds();
  // The best post that's at least a day old: the Stockholm families post, 100 SEK a day (2000 / 20).
  assert.equal(boosts.length, 1);
  assert.deepEqual([boosts[0].postId, boosts[0].dailyMinor], ['page1_1', 10000]);
  // Its audience stays inside Badji's countries: the US and Oslo are dropped, ages come from the planner.
  assert.deepEqual(boosts[0].audience.cities.map((c) => c.name), ['Stockholm, SE']);
  assert.deepEqual(boosts[0].audience.countries, ['SE']);
  assert.deepEqual([boosts[0].audience.age_min, boosts[0].audience.age_max], [30, 48]);
  let s = (await call('GET', '/admin/social')).body.ads;
  assert.equal(s.budget, 2000); assert.equal(s.currency, 'SEK');
  assert.match(s.boosts[0].targeting, /Stockholm, SE; ages 30 to 48; interests: Working parent\. Why: Parents in Stockholm/);

  // Next day: the au pair post is never boosted (au pairs don't pay), and the newest family post is too new.
  clock = new Date('2026-12-08T09:30:00Z');
  await app.socialAgent.runAds();
  assert.equal(boosts.length, 1);
  // The day after, the new family post is boosted, and its audience is designed knowing how the first one did.
  clock = new Date('2026-12-09T09:30:00Z');
  await app.socialAgent.runAds();
  assert.equal(boosts.length, 2);
  assert.equal(boosts[1].postId, 'page1_3');
  assert.ok(!boosts.some((b) => b.employment));
  assert.match(audiences[1].past, /Stockholm, SE.*0 clicks/);

  // The first got clicks; the second spent a day's budget with none and is stopped.
  results = { c1: { spend: 150, clicks: 60, impressions: 9000, reach: 7000 }, c2: { spend: 110, clicks: 0, impressions: 3000, reach: 2500 } };
  clock = new Date('2026-12-10T09:30:00Z');
  spent = 1990;
  await app.socialAgent.runAds();
  assert.deepEqual(stopped, ['c2']);
  // The cap holds: 1990 spent + what c1 still has promised leaves no room for another 5-day boost.
  assert.equal(boosts.length, 2);
  s = (await call('GET', '/admin/social')).body.ads;
  assert.deepEqual(s.boosts.map((b) => b.status), ['stopped', 'active']);

  // Badji stops the other one by hand; budget 0 would stop everything.
  assert.equal((await call('POST', `/admin/social/ads/${s.boosts[1].id}`, { action: 'stop' })).status, 200);
  assert.deepEqual(stopped, ['c2', 'c1']);
});

test('ads: a 70/30 country split sends each boost to one country, in a language it reads, furthest below its share first', async () => {
  assert.equal((await call('POST', '/admin/social/settings', { ads_family_countries: 'DE 70, SE 40' })).status, 400);
  assert.equal((await call('POST', '/admin/social/settings', { ads_family_countries: 'de:70%, SE 30' })).status, 200);
  let s = (await call('GET', '/admin/social')).body.ads;
  assert.equal(s.family_countries, 'DE 70%, SE 30%');
  const ins = db.prepare("INSERT INTO social_posts (planned_for, format, lang, audience, theme, image, caption_fb, caption_ig, status, fb_id, published_at, metrics) VALUES (?, 'post', ?, 'family', ?, 'welcome', 'x', 'x', 'published', ?, ?, ?)");
  ins.run('2026-12-10T18:30:00Z', 'sv', 'Familjer i Täby', 'page1_4', '2026-12-10T18:30:00Z', JSON.stringify({ facebook: { likes: 80, comments: 9, shares: 5 } }));
  ins.run('2026-12-10T19:30:00Z', 'de', 'Familien in München', 'page1_5', '2026-12-10T19:30:00Z', JSON.stringify({ facebook: { likes: 20, comments: 2, shares: 1 } }));
  clock = new Date('2026-12-12T09:30:00Z'); spent = 0; results = {};
  // This month so far only Sweden had boosts, so Germany is furthest below its 70%: the German post goes, in DE only,
  // although the Swedish post scored higher (Germans don't read Swedish).
  await app.socialAgent.runAds();
  assert.equal(boosts.length, 3);
  assert.equal(boosts[2].postId, 'page1_5');
  assert.deepEqual(boosts[2].countries, ['DE']);
  assert.deepEqual(boosts[2].audience.countries, ['DE']);
  assert.deepEqual(audiences.at(-1).defaults, ['DE']);
  // Germany is still behind, but has no other post it can read, so the next boost goes to Sweden.
  clock = new Date('2026-12-13T09:30:00Z');
  await app.socialAgent.runAds();
  assert.equal(boosts.length, 4);
  assert.equal(boosts[3].postId, 'page1_4');
  assert.deepEqual(boosts[3].countries, ['SE']);
  s = (await call('GET', '/admin/social')).body.ads;
  assert.deepEqual(s.boosts.slice(0, 2).map((b) => b.country), ['SE', 'DE']);
});
