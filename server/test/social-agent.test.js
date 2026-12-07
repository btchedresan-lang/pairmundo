import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { openDb } from '../server/db.js';
import { createApp } from '../server/app.js';
import { hashPassword } from '../server/auth.js';
import { parseSlots, homeTime } from '../server/social-agent.js';
import { fallbackSocialBrain, LIBRARY_KEYS, usableLibrary } from '../server/social-brain.js';
import { createMeta, MetaError } from '../server/social-meta.js';

// The social agent with a pretend Meta and a pretend Claude, and a clock we move by hand.
let server; let base; let db; let app; let admin;
let clock = new Date('2026-12-07T10:00:00Z'); // Monday 11:00 in Stockholm
const outbox = [];
const published = []; const replies = []; const hidden = [];
let fbComments = []; let igComments = [];
let failWith = null;
const meta = {
  pageId: 'page1', igUserId: 'ig1',
  async verify() { return { page: 'PairMundo', instagram: 'pairmundo' }; },
  async publishFacebook(x) { if (failWith) throw failWith; published.push({ platform: 'facebook', ...x }); return { id: `fb${published.length}`, url: `https://facebook.com/p/${published.length}` }; },
  async publishInstagram(x) { if (failWith) throw failWith; published.push({ platform: 'instagram', ...x }); return { id: `ig${published.length}`, url: null }; },
  async facebookComments() { return fbComments; },
  async instagramComments() { return igComments; },
  async reply(platform, id, message) { if (failWith) throw failWith; replies.push({ platform, id, message }); return { id: `r${replies.length}` }; },
  async hide(platform, id) { hidden.push({ platform, id }); return { ok: true }; },
  async postMetrics(platform) { return platform === 'facebook' ? { likes: 12, comments: 3, shares: 2 } : { likes: 40, comments: 5, shares: 0 }; },
};
const learned = [];
const seenPlaybook = [];
const planned = [];
const brain = {
  ai: true,
  async planWeek({ slots, playbook }) {
    planned.push(slots); seenPlaybook.push(playbook);
    const feed = slots.filter((x) => x.format === 'post');
    return { posts: [...feed.map((s, i) => ({ slot: s.id, image: i % 2 ? 'little-ones' : 'references-sv', lang: i % 2 ? 'en' : 'sv', audience: 'family', theme: `Post ${i + 1}`,
      caption_facebook: `Caption ${i + 1} 🏡\n\n👉 {link}`, caption_instagram: `Caption ${i + 1}\n\nLink in bio\n\n#aupair` })),
    ...slots.filter((x) => x.format === 'reel').map((x) => ({ slot: x.id, image: 'reels/trust-en', lang: 'en', audience: 'family', theme: 'Trust reel', caption_facebook: 'Would you hand your keys to a stranger? 🔑 {link}', caption_instagram: 'Would you? 🔑 Link in bio' })),
    ...slots.filter((x) => x.format === 'story').map((x, i) => ({ slot: x.id, image: i ? 'stories/agreement-sv' : 'little-ones', lang: 'sv', audience: 'both', theme: 'Story', caption_facebook: '', caption_instagram: '' })),
    { slot: 'not-a-slot', image: 'welcome', lang: 'en', audience: 'both', theme: 'x', caption_facebook: 'x', caption_instagram: 'x' },
    { slot: slots[0].id, image: 'made-up-picture', lang: 'en', audience: 'both', theme: 'x', caption_facebook: 'x', caption_instagram: 'x' }] };
  },
  async learn(x) { learned.push(x); return { playbook: ['Swedish family posts with real photos do best', '- Keep replies under 2 sentences'], summary: 'The references post brought 2 sign-ups.', slot_advice: 'Try Wednesday 20:00.' }; },
  async handleComment({ comment }) {
    if (/scam|crypto/i.test(comment.text)) return { category: 'spam', summary: 'Spam', action: 'hide', reply_text: '', reason: 'Spam link' };
    if (/terrible|complain/i.test(comment.text)) return { category: 'complaint', summary: 'Unhappy', action: 'escalate', reply_text: 'So sorry to hear that. Could you write to hello@pairmundo.com?', reason: 'A complaint' };
    if (/👍/.test(comment.text)) return { category: 'praise', summary: 'Thumbs up', action: 'ignore', reply_text: '', reason: '' };
    return { category: 'question', summary: 'Asks the price', action: 'reply', reply_text: 'Hi! It is free for au pairs 😊', reason: 'The facts answer it' };
  },
};

before(async () => {
  process.env.AUTH_RATE_LIMIT = '1000';
  process.env.PUBLIC_URL = 'https://pairmundo.test';
  process.env.SOCIAL_REPLY_DELAY_MS = '0';
  process.env.OUTREACH_OFF = '1';
  process.env.UPLOAD_DIR = mkdtempSync(`${tmpdir()}/social-`);
  db = openDb(':memory:');
  app = createApp(db, { mailer: async (m) => { outbox.push(m); }, pusher: async (msgs) => msgs.map(() => ({ status: 'ok' })),
    moderator: async () => ({ verdict: 'allow', category: 'none', note: '' }), socialMeta: meta, socialBrain: brain, now: () => clock });
  await new Promise((r) => { server = app.listen(0, r); });
  base = `http://127.0.0.1:${server.address().port}`;
  db.prepare("INSERT INTO users (email, password_hash, role, name, country, email_verified) VALUES ('admin@test.io', ?, 'admin', 'Admin', 'SE', 1)").run(hashPassword('password123'));
  const res = await fetch(`${base}/api/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: 'admin@test.io', password: 'password123' }) });
  admin = (await res.json()).token;
});
after(() => { server.close(); for (const k of ['PUBLIC_URL', 'SOCIAL_REPLY_DELAY_MS', 'OUTREACH_OFF']) delete process.env[k]; });

const call = async (method, path, body) => {
  const res = await fetch(`${base}/api${path}`, { method, headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${admin}` }, body: body ? JSON.stringify(body) : undefined });
  return { status: res.status, body: await res.json().catch(() => null) };
};
const posts = (format = 'post') => db.prepare('SELECT * FROM social_posts WHERE format = ? ORDER BY planned_for').all(format);
const comments = () => db.prepare('SELECT * FROM social_comments ORDER BY id').all();
const fb = (id, text, extra = {}) => ({ platform: 'facebook', id, post_id: 'page1_1', post_text: 'Caption 2', post_url: 'https://facebook.com/p/1', parent_id: null, author: 'Lena Berg', author_id: `u-${id}`, text, at: clock.toISOString(), ...extra });

test('posting slots: read in Stockholm time, summer and winter', () => {
  assert.deepEqual(parseSlots('Tue 19:30, sunday 11:00'), [{ dow: 2, h: 19, m: 30 }, { dow: 0, h: 11, m: 0 }]);
  assert.throws(() => parseSlots('Tuesday evening'), /Can't read/);
  assert.equal(homeTime('2026-12-08', 19, 30).toISOString(), '2026-12-08T18:30:00.000Z');
  assert.equal(homeTime('2026-07-07', 19, 30).toISOString(), '2026-07-07T17:30:00.000Z');
});

test('without Claude, the week is planned from the library with a tracked link and link in bio', async () => {
  const r = await fallbackSocialBrain.planWeek({ slots: [{ id: 'a', label: 'Tue' }, { id: 'b', label: 'Thu' }], recent: [] });
  assert.equal(r.posts.length, 2);
  for (const p of r.posts) {
    assert.ok(LIBRARY_KEYS.includes(p.image));
    assert.match(p.caption_facebook, /\{link\}/);
    assert.match(p.caption_instagram, /Link in bio|Länk i bion/);
    assert.match(p.caption_instagram, /#aupair/);
  }
  const spam = await fallbackSocialBrain.handleComment({ comment: { text: 'Earn $500 a day with crypto https://x.io' } });
  assert.equal(spam.action, 'hide');
  assert.equal((await fallbackSocialBrain.handleComment({ comment: { text: 'How much is it?' } })).action, 'escalate');
});

test('approval mode: it plans the free slots as drafts, and an unapproved post is skipped at its time', async () => {
  await app.runSocial();
  const p = posts();
  // Tue 8, Thu 10, Sun 13 and Tue 15 December; the made-up slot and picture are dropped.
  assert.deepEqual(p.map((x) => x.planned_for), ['2026-12-08T18:30:00.000Z', '2026-12-10T18:30:00.000Z', '2026-12-13T10:00:00.000Z', '2026-12-15T18:30:00.000Z']);
  assert.ok(p.every((x) => x.status === 'draft'));
  // Plus the Saturday Reel and the Wednesday and Friday Stories (Monday's is too close); a feed picture is refused for a Story.
  assert.deepEqual(posts('reel').map((x) => [x.planned_for, x.image]), [['2026-12-12T10:00:00.000Z', 'reels/trust-en']]);
  assert.deepEqual(posts('story').map((x) => [x.planned_for, x.image, x.caption_fb]), [['2026-12-11T11:00:00.000Z', 'stories/agreement-sv', ''], ['2026-12-14T11:00:00.000Z', 'stories/agreement-sv', '']]);
  db.prepare("UPDATE social_posts SET status = 'skipped', reason = 'test' WHERE format <> 'post'").run();
  const s = await call('GET', '/admin/social');
  assert.equal(s.body.waiting.posts, 4);
  assert.equal(s.body.upcoming[0].image_url, 'https://pairmundo.test/media/social/references-sv.jpg');
  assert.equal((await call('GET', '/admin/stats')).body.social_waiting, 4);
  // Running again plans nothing new.
  await app.socialAgent.plan();
  assert.equal(posts().length, 4);

  // Badji approves Tuesday's post and edits its caption; Thursday's he leaves.
  const tue = p[0];
  assert.equal((await call('POST', `/admin/social/posts/${tue.id}`, { action: 'approve', caption_fb: 'Edited 🏡\n\n👉 {link}' })).status, 200);
  clock = new Date('2026-12-08T18:31:00Z');
  await app.runSocial();
  assert.equal(published.length, 2);
  assert.deepEqual(published.map((x) => x.platform), ['facebook', 'instagram']);
  assert.equal(published[0].caption, `Edited 🏡\n\n👉 https://pairmundo.test/?src=social-fb-${tue.id}`);
  assert.equal(published[0].imageUrl, 'https://pairmundo.test/media/social/references-sv.jpg');
  assert.doesNotMatch(published[1].caption, /https?:/);
  const after1 = db.prepare('SELECT * FROM social_posts WHERE id = ?').get(tue.id);
  assert.equal(after1.status, 'published');
  assert.equal(after1.fb_url, 'https://facebook.com/p/1');

  clock = new Date('2026-12-10T18:40:00Z');
  await app.runSocial();
  assert.equal(published.length, 2, 'nothing unapproved goes out');
  assert.equal(db.prepare('SELECT status, reason FROM social_posts WHERE id = ?').get(p[1].id).reason, 'Not approved before its time');
});

test('comments: history is left alone, then questions get drafts, spam is hidden and complaints go to Badji', async () => {
  fbComments = [fb('old1', 'An old comment', { at: '2026-12-01T10:00:00Z' })];
  await app.socialAgent.pollComments();
  assert.equal(comments()[0].status, 'ignored');
  assert.equal(replies.length, 0);

  clock = new Date(clock.getTime() + 60000);
  fbComments.push(fb('c1', 'How much does it cost?'), fb('c2', 'Get rich with crypto scam.io'), fb('c3', 'This was terrible, I want to complain'), fb('c4', '👍'));
  igComments = [{ platform: 'instagram', id: 'i1', post_id: 'm1', post_text: 'Caption', post_url: null, parent_id: 'i0', author: 'anna', author_id: 'anna', text: 'Is it free for au pairs?', at: clock.toISOString() }];
  outbox.length = 0;
  await app.socialAgent.pollComments();
  const byId = Object.fromEntries(comments().map((c) => [c.external_id, c]));
  assert.equal(byId.c1.status, 'draft');
  assert.equal(byId.c2.status, 'draft');
  assert.equal(byId.c2.action, 'hide');
  assert.equal(byId.c3.status, 'held');
  assert.equal(byId.c4.status, 'ignored');
  assert.equal(byId.i1.status, 'draft');
  assert.equal(outbox.length, 1);
  assert.match(outbox[0].subject, /1 message needs you/);
  assert.match(outbox[0].text, /terrible/);
  assert.match(outbox[0].text, /Suggested reply/);

  // Polling again adds nothing.
  await app.socialAgent.pollComments();
  assert.equal(comments().length, 6);

  // Nothing goes out in approval mode until it's approved.
  await app.socialAgent.replyDue();
  assert.equal(replies.length, 0);
  const r = await call('POST', '/admin/social/approve-all');
  assert.equal(r.body.comments, 3);
  await app.socialAgent.replyDue();
  assert.deepEqual(replies.map((x) => x.id).sort(), ['c1', 'i0'], 'an Instagram reply to a reply goes under the first comment');
  assert.deepEqual(hidden, [{ platform: 'facebook', id: 'c2' }]);

  // Badji answers the complaint himself from the admin page.
  const sent = await call('POST', `/admin/social/comments/${byId.c3.id}`, { action: 'send', reply_text: 'Badji here: I am sorry. I sent you a message.' });
  assert.equal(sent.body.status, 'sent');
  assert.equal(replies.at(-1).message, 'Badji here: I am sorry. I sent you a message.');
});

test('on its own: approved drafts go, new replies go without a tap, and an expired token pauses it', async () => {
  await call('POST', '/admin/social/settings', { mode: 'auto' });
  assert.equal(db.prepare("SELECT COUNT(*) n FROM social_posts WHERE status = 'queued' AND format = 'post'").get().n, 2, 'future drafts are queued');
  clock = new Date(clock.getTime() + 60000);
  fbComments.push(fb('c5', 'Where do I sign up?'));
  await app.socialAgent.pollComments();
  await app.socialAgent.replyDue();
  assert.equal(replies.at(-1).id, 'c5');

  failWith = new MetaError('Error validating access token', { code: 190, status: 400 });
  outbox.length = 0;
  clock = new Date('2026-12-13T10:01:00Z');
  await app.socialAgent.postDue();
  const s = (await call('GET', '/admin/social')).body;
  assert.equal(s.mode, 'paused');
  assert.match(s.paused_reason, /META_PAGE_TOKEN/);
  assert.ok(outbox.some((m) => /Paused/.test(m.subject)));
  failWith = null;
  const t = await call('POST', '/admin/social/run', { job: 'test' });
  assert.equal(t.body.page, 'PairMundo');
  assert.equal((await call('GET', '/admin/social')).body.mode, 'auto', 'a good Meta check resumes it');

  // Paused again; once Badji puts a working token on Render, it carries on by itself within 30 minutes.
  failWith = new MetaError('Session has expired', { code: 190, status: 400 });
  await call('POST', '/admin/social/posts', { image: 'welcome', planned_for: '2026-12-13T11:05', caption_fb: 'Hej\n\n{link}' });
  clock = new Date('2026-12-13T10:06:00Z');
  await app.socialAgent.postDue();
  assert.equal((await call('GET', '/admin/social')).body.mode, 'paused');
  failWith = null; outbox.length = 0;
  clock = new Date('2026-12-13T10:40:00Z');
  await app.socialAgent.tick();
  assert.equal((await call('GET', '/admin/social')).body.mode, 'auto', 'a working token resumes it by itself');
  assert.ok(outbox.some((m) => /Running again/.test(m.subject)));
});

test('admin: own posts, slot settings and bad input', async () => {
  const bad = await call('POST', '/admin/social/settings', { slots: 'whenever' });
  assert.equal(bad.status, 400);
  assert.equal((await call('POST', '/admin/social/settings', { slots: 'Mon 12:00, Fri 18:00' })).body.slots, 'Mon 12:00, Fri 18:00');
  assert.equal((await call('POST', '/admin/social/posts', { image: 'http://x.io/a.jpg', planned_for: '2026-12-20T12:00', caption_fb: 'Hi' })).status, 400);
  const own = await call('POST', '/admin/social/posts', { image: 'welcome', planned_for: '2026-12-20T12:00', caption_fb: 'Our news 🎉\n\n👉 {link}' });
  assert.equal(own.status, 200);
  assert.equal(own.body.planned_for, '2026-12-20T11:00:00.000Z');
  assert.equal(own.body.caption_ig, 'Our news 🎉\n\n👉 {link}');
  assert.equal(own.body.status, 'queued');
});

test('the Meta client: posts a photo, waits for the Instagram container and reads comments without its own', async () => {
  const calls = [];
  const fetchImpl = async (url, opts = {}) => {
    const u = new URL(url); const body = opts.body ? Object.fromEntries(new URLSearchParams(opts.body)) : Object.fromEntries(u.searchParams);
    if (u.pathname.endsWith('/me')) return { ok: true, status: 200, json: async () => ({ id: 'page1' }) }; // a Page token
    calls.push({ method: opts.method || 'GET', path: u.pathname, body });
    const json = (x) => ({ ok: true, status: 200, json: async () => x });
    if (u.pathname.endsWith('/page1/photos')) return json({ id: 'ph1', post_id: 'page1_9' });
    if (u.pathname.endsWith('/ig1/media') && opts.method === 'POST') return json({ id: 'cont1' });
    if (u.pathname.endsWith('/cont1')) return json({ status_code: calls.filter((c) => c.path.endsWith('/cont1')).length > 1 ? 'FINISHED' : 'IN_PROGRESS' });
    if (u.pathname.endsWith('/ig1/media_publish')) return json({ id: 'igm1' });
    if (u.pathname.endsWith('/ig1') ) return json({ username: 'pairmundo' });
    if (u.pathname.endsWith('/page1/feed')) return json({ data: [{ id: 'page1_9', message: 'Hi', comments: { data: [{ id: 'k1', from: { id: 'u1', name: 'Lena' }, message: 'Nice', created_time: 't' }, { id: 'k2', from: { id: 'page1', name: 'PairMundo' }, message: 'Thanks', created_time: 't' }] } }] });
    if (u.pathname.endsWith('/bad')) return { ok: false, status: 400, json: async () => ({ error: { message: 'Invalid OAuth access token', code: 190 } }) };
    return json({});
  };
  const m = createMeta({ pageId: 'page1', pageToken: 'tok', igUserId: 'ig1', fetchImpl, sleep: async () => {} });
  assert.equal((await m.publishFacebook({ caption: 'Hello', imageUrl: 'https://x/a.jpg' })).id, 'page1_9');
  assert.equal(calls[0].body.url, 'https://x/a.jpg');
  assert.equal(calls[0].body.access_token, 'tok');
  assert.equal((await m.publishInstagram({ caption: 'Hello', imageUrl: 'https://x/a.jpg' })).id, 'igm1');
  assert.ok(calls.some((c) => c.path.endsWith('/ig1/media_publish') && c.body.creation_id === 'cont1'));
  const cs = await m.facebookComments();
  assert.deepEqual(cs.map((c) => c.id), ['k1']);
  await assert.rejects(() => m.hide('facebook', 'bad'), (e) => e instanceof MetaError && e.auth);
  assert.equal(createMeta({ pageId: '', pageToken: '' }), null);
});

test('self-improvement: the Monday review learns from results and Badji\'s edits, and the next plan follows it', async () => {
  // Someone signed up from the post Badji edited (Tuesday's).
  const tue = db.prepare("SELECT * FROM social_posts WHERE status = 'published' ORDER BY id LIMIT 1").get();
  db.prepare("INSERT INTO waitlist (email, role, source, token) VALUES ('w1@test.io', 'family', ?, 'tk1'), ('w2@test.io', 'family', ?, 'tk2')").run(`social-fb-${tue.id}`, `social-fb-${tue.id}`);
  outbox.length = 0;
  clock = new Date('2026-12-14T07:30:00Z'); // Monday 8:30
  await app.runSocial();
  assert.equal(learned.length, 1);
  const x = learned[0];
  assert.match(x.posts, /12 likes, 3 comments, 2 shares; .*2 sign-ups/);
  assert.match(x.edits, /Post edited\. Facebook before: "Caption 1 🏡 👉 \{link\}" after: "Edited 🏡 👉 \{link\}"/);
  assert.match(x.edits, /Reply not used \(Answered by Badji\)|Reply edited/);
  assert.match(x.edits, /Badji wrote his own post/);
  assert.match(x.comments, /question/);
  const s = (await call('GET', '/admin/social')).body;
  assert.equal(s.playbook, '- Swedish family posts with real photos do best\n- Keep replies under 2 sentences');
  assert.equal(s.lessons[0].slot_advice, 'Try Wednesday 20:00.');
  assert.ok(outbox.some((m) => /What I learned this week/.test(m.subject) && /references post brought 2 sign-ups/.test(m.text) && /Wednesday 20:00/.test(m.text)));
  assert.deepEqual(s.past.find((p) => p.id === tue.id).metrics.facebook, { likes: 12, comments: 3, shares: 2 });
  // Once a Monday.
  await app.runSocial();
  assert.equal(learned.length, 1);

  // The next plan gets the playbook; Badji's own edit becomes the newest version.
  await app.socialAgent.plan(14);
  assert.match(seenPlaybook.at(-1), /real photos do best/);
  const ed = await call('POST', '/admin/social/playbook', { playbook: 'Always mention Stockholm\n• Keep replies short' });
  assert.equal(ed.body.playbook, '- Always mention Stockholm\n- Keep replies short');
  assert.equal(app.socialAgent.playbook(), '- Always mention Stockholm\n- Keep replies short');
});

test('self-improvement without Claude: it notes the pictures that did best', async () => {
  const r = await fallbackSocialBrain.learn({ playbook: '- Old rule', postRows: [{ image: 'little-ones', signups: 0, score: 9 }, { image: 'references-sv', signups: 2, score: 1 }] });
  assert.deepEqual(r.playbook, ['- Old rule', 'Pictures that did best lately: references-sv, little-ones. Use them or similar ones more often.']);
});

test('Reels, Stories and DMs: the right media goes to each, and DMs are answered within 24 hours', async () => {
  published.length = 0; replies.length = 0;
  const sentDms = [];
  meta.sendMessage = async (to, text) => { sentDms.push({ to, text }); return { id: `dm${sentDms.length}` }; };
  let dms = [];
  meta.directMessages = async () => dms;
  await call('POST', '/admin/social/settings', { mode: 'auto' });
  const at = new Date(clock.getTime() + 3 * 3600 * 1000);
  const local = (d) => new Date(d).toLocaleString('sv-SE', { timeZone: 'Europe/Stockholm', hour12: false }).slice(0, 16).replace(' ', 'T');
  const reel = (await call('POST', '/admin/social/posts', { image: 'reels/trust-en', planned_for: local(at), caption_fb: 'Keys 🔑 {link}', caption_ig: 'Keys 🔑' })).body;
  const story = (await call('POST', '/admin/social/posts', { image: 'stories/references-en', planned_for: local(at) })).body;
  assert.equal(reel.format, 'reel');
  assert.equal(story.format, 'story');
  assert.equal(reel.image_url, 'https://pairmundo.test/media/social/reels/trust-en.mp4');
  clock = new Date(at.getTime() + 60000);
  await app.socialAgent.postDue();
  const byFormat = (f) => published.filter((x) => x.format === f).map((x) => x.platform).sort();
  assert.deepEqual(byFormat('reel'), ['facebook', 'instagram']);
  assert.deepEqual(byFormat('story'), ['facebook', 'instagram']);
  assert.equal(published.find((x) => x.format === 'story').imageUrl, 'https://pairmundo.test/media/social/stories/references-en.jpg');

  // Two new messages in one conversation get one answer; another person's spam is left alone.
  const t0 = clock.toISOString();
  dms = [{ platform: 'instagram', kind: 'dm', id: 'm1', thread_id: 't1', author: 'maria', author_id: 'igsid-1', text: 'Hi!', at: t0 },
    { platform: 'instagram', kind: 'dm', id: 'm2', thread_id: 't1', author: 'maria', author_id: 'igsid-1', text: 'How much does it cost?', at: new Date(clock.getTime() + 1000).toISOString() },
    { platform: 'messenger', kind: 'dm', id: 'm3', thread_id: 't2', author: 'Crypto King', author_id: 'psid-2', text: 'crypto scam', at: t0 }];
  clock = new Date(clock.getTime() + 2000);
  await app.socialAgent.pollComments();
  const rows = Object.fromEntries(db.prepare("SELECT * FROM social_comments WHERE kind = 'dm'").all().map((c) => [c.external_id, c]));
  assert.equal(rows.m1.status, 'ignored');
  assert.equal(rows.m2.status, 'queued');
  assert.equal(rows.m3.status, 'ignored', 'spam DMs are ignored, not hidden');
  await app.socialAgent.replyDue();
  assert.deepEqual(sentDms, [{ to: 'igsid-1', text: 'Hi! It is free for au pairs 😊' }]);

  // A message that waited more than a day can't be answered from here any more.
  dms.push({ platform: 'messenger', kind: 'dm', id: 'm4', thread_id: 't3', author: 'Per', author_id: 'psid-3', text: 'Do you have Swedish?', at: clock.toISOString() });
  await app.socialAgent.pollComments();
  await call('POST', '/admin/social/settings', { mode: 'approval' });
  db.prepare("UPDATE social_comments SET status = 'queued' WHERE external_id = 'm4'").run();
  clock = new Date(clock.getTime() + 25 * 3600 * 1000);
  await app.socialAgent.replyDue();
  const m4 = db.prepare("SELECT * FROM social_comments WHERE external_id = 'm4'").get();
  assert.equal(m4.status, 'held');
  assert.match(m4.reason, /24 hours/);
  assert.equal(sentDms.length, 1);
});

test('the Meta client: Reels upload by link, Stories go through an unpublished photo, DMs use the Send API', async () => {
  const calls = [];
  const fetchImpl = async (url, opts = {}) => {
    const u = new URL(url); const body = opts.body ? Object.fromEntries(new URLSearchParams(opts.body)) : Object.fromEntries(u.searchParams);
    if (u.pathname.endsWith('/me')) return { ok: true, status: 200, json: async () => ({ id: 'page1' }) }; // a Page token
    calls.push({ host: u.host, path: u.pathname, body, headers: opts.headers || {} });
    const json = (x) => ({ ok: true, status: 200, json: async () => x });
    if (u.pathname.endsWith('/page1/video_reels')) return json(body.upload_phase === 'start' ? { video_id: 'v1' } : { success: true });
    if (u.host === 'rupload.facebook.com') return json({ success: true });
    if (u.pathname.endsWith('/page1/photos')) return json({ id: 'ph9' });
    if (u.pathname.endsWith('/page1/photo_stories')) return json({ success: true, post_id: 'st1' });
    if (u.pathname.endsWith('/page1/messages')) return json({ recipient_id: 'r', message_id: 'mid1' });
    if (u.pathname.endsWith('/page1/conversations')) return json({ data: [{ id: 'c1', messages: { data: [{ id: 'x1', message: 'Hej', from: { id: 'psid9', name: 'Per' }, created_time: 't' }, { id: 'x2', message: 'Hi Per', from: { id: 'page1' }, created_time: 't' }] } }] });
    return json({ id: 'cont', status_code: 'FINISHED' });
  };
  const m = createMeta({ pageId: 'page1', pageToken: 'tok', fetchImpl, sleep: async () => {} });
  assert.deepEqual(await m.publishFacebook({ caption: 'Keys', imageUrl: 'https://x/r.mp4', format: 'reel' }), { id: 'v1', url: 'https://www.facebook.com/reel/v1' });
  const up = calls.find((c) => c.host === 'rupload.facebook.com');
  assert.equal(up.headers.file_url, 'https://x/r.mp4');
  assert.equal(up.headers.Authorization, 'OAuth tok');
  assert.deepEqual(calls.filter((c) => c.path.endsWith('video_reels')).map((c) => c.body.upload_phase), ['start', 'finish']);
  assert.equal(calls.at(-1).body.video_state, 'PUBLISHED');
  assert.equal((await m.publishFacebook({ caption: '', imageUrl: 'https://x/s.jpg', format: 'story' })).id, 'st1');
  assert.equal(calls.find((c) => c.path.endsWith('/page1/photos')).body.published, 'false');
  assert.deepEqual((await m.directMessages()).map((x) => [x.id, x.author_id, x.thread_id]), [['x1', 'psid9', 'c1']]);
  assert.equal((await m.sendMessage('psid9', 'Hej Per!')).id, 'mid1');
  const sent = calls.at(-1).body;
  assert.equal(JSON.parse(sent.recipient).id, 'psid9');
  assert.equal(JSON.parse(sent.message).text, 'Hej Per!');
  assert.equal(sent.messaging_type, 'RESPONSE');
});

test('a DM Meta refuses (no Advanced Access yet) goes to Badji without pausing the agent', async () => {
  meta.sendMessage = async () => { throw new MetaError('(#10) Cannot message users who are not admins, developers or testers of the app', { code: 10, status: 400 }); };
  meta.directMessages = async () => [{ platform: 'messenger', kind: 'dm', id: 'm9', thread_id: 't9', author: 'Eva', author_id: 'psid-9', text: 'Hello?', at: clock.toISOString() }];
  await call('POST', '/admin/social/settings', { mode: 'auto' });
  await app.socialAgent.pollComments();
  await app.socialAgent.replyDue();
  const m = db.prepare("SELECT * FROM social_comments WHERE external_id = 'm9'").get();
  assert.equal(m.status, 'held');
  assert.match(m.error, /#10/);
  assert.equal((await call('GET', '/admin/social')).body.mode, 'auto');
});

test('dated and retired media: past topical pieces drop out, and Badji can retire a picture or video for good', async () => {
  const keys = (o) => usableLibrary(o).map((x) => x.key);
  assert.ok(keys({ now: new Date('2026-11-20T12:00:00Z') }).includes('reels/grand-au-pair-en'));
  assert.ok(!keys({ now: new Date('2026-12-05T12:00:00Z') }).includes('reels/grand-au-pair-en'));
  assert.ok(!keys({ now: new Date('2026-11-20T12:00:00Z'), retired: ['reels/trust-en'] }).includes('reels/trust-en'));
  // Without Claude, a format with nothing left to use is simply not planned.
  const noReels = usableLibrary().filter((x) => x.format !== 'reel');
  const r = await fallbackSocialBrain.planWeek({ slots: [{ id: 'a', format: 'reel' }, { id: 'b', format: 'post' }], recent: [], library: noReels });
  assert.deepEqual(r.posts.map((p) => p.slot), ['b']);

  const own = (await call('POST', '/admin/social/posts', { image: 'reels/trust-en', planned_for: '2026-12-27T12:00', caption_fb: 'Keys 🔑 {link}', caption_ig: 'Keys 🔑' })).body;
  const gone = await call('POST', `/admin/social/posts/${own.id}`, { action: 'retire' });
  assert.equal(gone.body.status, 'skipped');
  assert.deepEqual((await call('GET', '/admin/social')).body.retired, ['reels/trust-en']);
  await call('POST', '/admin/social/settings', { unretire: 'reels/trust-en' });
  assert.deepEqual((await call('GET', '/admin/social')).body.retired, []);
});

test('Reel music, scoring and self-tuning: music from Instagram, a refused track falls back, and the review changes times and media itself', async () => {
  const searches = [];
  meta.searchMusic = async (q) => { searches.push(q); return q ? [{ id: 'a1', title: 'Sunny Steps', artist: 'Ola', trending: false }] : [{ id: 't1', title: 'Big Hit', artist: 'Mia', trending: true }]; };
  brain.pickMusic = async ({ tracks }) => ({ pick: tracks.find((t) => t.trending).id, reason: 'Trending and warm.' });
  await call('POST', '/admin/social/settings', { mode: 'auto' });
  db.prepare("DELETE FROM social_posts WHERE status IN ('draft', 'queued')").run();
  clock = new Date('2026-12-21T10:00:00Z');
  const plans = []; const orig = brain.planWeek;
  brain.planWeek = async (x) => { plans.push(x); return orig.call(brain, x); };
  await app.socialAgent.plan(9);
  brain.planWeek = orig;
  assert.equal(plans[0].music, true);
  assert.match(plans[0].performance, /Best: .*pts/);
  const reel = db.prepare("SELECT * FROM social_posts WHERE format = 'reel' AND status = 'queued' ORDER BY planned_for LIMIT 1").get();
  assert.deepEqual([reel.music_id, reel.music_title], ['t1', 'Big Hit · Mia']);
  assert.ok(searches.includes('upbeat feel good') && searches.includes(''));

  // Instagram refuses the track: the Reel still goes out, without it.
  published.length = 0;
  const pub = meta.publishInstagram;
  meta.publishInstagram = async (x) => { if (x.audioId) throw new MetaError('This audio is not available', { code: 100, status: 400 }); return pub.call(meta, x); };
  db.prepare("UPDATE social_posts SET status = 'skipped' WHERE status = 'queued' AND id <> ?").run(reel.id);
  clock = new Date(Date.parse(reel.planned_for) + 60000);
  await app.socialAgent.postDue();
  meta.publishInstagram = pub;
  assert.equal(db.prepare('SELECT status FROM social_posts WHERE id = ?').get(reel.id).status, 'published');
  assert.deepEqual(published.filter((x) => x.platform === 'instagram').map((x) => x.audioId ?? null), [null]);

  // The review retires a weak Reel and moves the feed times, by itself in auto mode.
  const learnBefore = brain.learn;
  brain.learn = async () => ({ playbook: ['Hooks first'], summary: 'Wednesday evenings work.', slot_advice: '', retire_media: ['reels/trust-en', 'made-up'], slots: { posts: 'Wed 20:00, Thu 19:30, Sun 11:00', reels: 'whenever', stories: '' } });
  outbox.length = 0;
  await app.socialAgent.learn();
  brain.learn = learnBefore;
  const s = (await call('GET', '/admin/social')).body;
  assert.deepEqual(s.retired, ['reels/trust-en']);
  assert.equal(s.slots, 'Wed 20:00, Thu 19:30, Sun 11:00');
  assert.ok(outbox.some((m) => /Changes I made myself/.test(m.text) && /reels\/trust-en/.test(m.text)));
  await call('POST', '/admin/social/settings', { unretire: 'reels/trust-en', mode: 'approval' });
});
