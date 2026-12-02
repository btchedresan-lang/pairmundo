import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../server/db.js';
import { createApp } from '../server/app.js';
import { hashPassword } from '../server/auth.js';

let server; let base; let db;
const outbox = [];
before(async () => {
  process.env.AUTH_RATE_LIMIT = '1000';
  process.env.UPLOAD_DIR = (await import('node:fs')).mkdtempSync((await import('node:os')).tmpdir() + '/aupair-welcome-');
  db = openDb(':memory:');
  const app = createApp(db, { mailer: async (m) => { outbox.push(m); }, pusher: async (msgs) => msgs.map(() => ({ status: 'ok' })),
    moderator: async () => ({ verdict: 'allow', category: 'none', note: '' }) });
  await new Promise((r) => { server = app.listen(0, r); });
  base = `http://127.0.0.1:${server.address().port}/api`;
});
after(() => server.close());

const call = async (token, method, path, body, headers = {}) => {
  const res = await fetch(base + path, { method, headers: { 'Content-Type': 'application/json', ...headers, ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined });
  return { status: res.status, body: await res.json().catch(() => null) };
};
const settle = () => new Promise((done) => setImmediate(done));
const mails = (to) => outbox.filter((m) => m.to === to);
const welcomes = (to) => mails(to).filter((m) => /^Welcome to PairMundo|^Välkommen till PairMundo/.test(m.subject));
const code = (to) => [...mails(to)].reverse().find((m) => /\b\d{6}\b/.test(m.text)).text.match(/\b(\d{6})\b/)[1];
const signUp = async (body, headers) => {
  const r = await call(null, 'POST', '/auth/register', { password: 'password123', ...body }, headers);
  assert.equal(r.status, 201, JSON.stringify(r.body));
  await settle();
  return r.body;
};
const confirm = async (email, token) => {
  assert.equal((await call(token, 'POST', '/auth/verify-email', { code: code(email) })).status, 200);
  await settle();
};

test('welcome: an au pair gets the designed onboarding email once, after confirming the email, in their language', async () => {
  const email = 'ana@welcome.test';
  const r = await signUp({ email, role: 'aupair', name: 'Ana Lima', country: 'BR' }, { 'Accept-Language': 'sv-SE,sv;q=0.9' });
  assert.equal(welcomes(email).length, 0, 'only the code email before the address is confirmed');
  await confirm(email, r.token);
  const [w] = welcomes(email);
  assert.ok(w, 'welcome sent after confirming');
  assert.match(w.subject, /värdfamilj/);
  assert.match(w.text, /^Hej Ana!/);
  assert.match(w.text, /\/#\/profile/);
  assert.match(w.text, /Badji\n/);
  assert.doesNotMatch(w.text, /Tchedre/);
  // Designed: banner, the app pictures and a button, with the plain text as fallback.
  assert.match(w.html, /hero-aupair\.jpg/);
  assert.match(w.html, /swipe-match-chat\.jpg/);
  assert.match(w.html, /border-radius:999px/);
  // Confirming again, or a password reset, doesn't send it twice.
  await call(r.token, 'POST', '/auth/verify-email', { code: '000000' });
  await call(null, 'POST', '/auth/forgot', { email });
  await settle();
  await call(null, 'POST', '/auth/reset', { email, code: code(email), password: 'password456' });
  await settle();
  assert.equal(welcomes(email).length, 1);
});

test('welcome: a family gets the family version', async () => {
  const email = 'berg@welcome.test';
  const r = await signUp({ email, role: 'family', name: 'Familjen Berg', country: 'SE' });
  await confirm(email, r.token);
  const [w] = welcomes(email);
  assert.match(w.subject, /find your au pair/);
  assert.match(w.text, /photo of your family/);
  assert.match(w.html, /hero-family\.jpg/);
});

test('welcome: a self-serve agency gets a personal letter with its code, the guide and Badji\'s signature', async () => {
  const email = 'hello@sunny.test';
  const r = await signUp({ email, role: 'agency', name: 'Sunny Au Pairs', country: 'ES', works_as: 'host', code: 'SUNNY', contact_name: 'Marta Ruiz' });
  assert.equal(welcomes(email).length, 0);
  await confirm(email, r.token);
  const [w] = welcomes(email);
  assert.ok(w);
  assert.match(w.subject, /Sunny Au Pairs: your agency page is ready/);
  assert.match(w.text, /^Hello Marta,/);
  assert.match(w.text, /code SUNNY/);
  assert.match(w.text, /\?ref=SUNNY/);
  assert.match(w.text, /#\/agency/);
  assert.match(w.text, /Welcome aboard,\nBadji\nCo-founder & Partnerships, PairMundo$/);
  assert.equal(w.replyTo, 'badji@pairmundo.com');
  // A plain letter: no big button, the guide embedded under the words and the branded signature.
  assert.doesNotMatch(w.html, /&rarr;<\/a><\/td><\/tr><\/table>/);
  assert.match(w.html, /agency-profile-guide\.jpg/);
  assert.match(w.html, /signature-banner\.png/);
  assert.match(w.html, />Badji</);
});

test('welcome: an ambassador gets how to share their code', async () => {
  const email = 'lena@welcome.test';
  const r = await signUp({ email, role: 'ambassador', name: 'Lena Berg', country: 'SE', agree: true });
  await confirm(email, r.token);
  const [w] = welcomes(email);
  assert.ok(w);
  assert.match(w.text, /Your ambassador code is [A-Z0-9-]+\./);
  assert.match(w.text, /#\/ambassador/);
});

test('welcome: accounts from before and staff accounts get none', async () => {
  // Accounts that existed before the welcome email are marked as welcomed, so confirming later sends nothing.
  const oldId = Number(db.prepare("INSERT INTO users (email, password_hash, role, name, country, welcomed_at) VALUES ('old@welcome.test', ?, 'family', 'Old', 'SE', datetime('now'))")
    .run(hashPassword('password123')).lastInsertRowid);
  db.prepare("INSERT INTO family_profiles (user_id) VALUES (?)").run(oldId);
  const token = (await call(null, 'POST', '/auth/login', { email: 'old@welcome.test', password: 'password123' })).body.token;
  await call(token, 'POST', '/auth/resend-verification');
  await settle();
  await confirm('old@welcome.test', token);
  assert.equal(welcomes('old@welcome.test').length, 0);

  // Partner managers get their own welcome when they're added, not this one.
  db.prepare("INSERT INTO users (email, password_hash, role, name, email_verified) VALUES ('boss@welcome.test', ?, 'admin', 'Boss', 1)").run(hashPassword('password123'));
  const admin = (await call(null, 'POST', '/auth/login', { email: 'boss@welcome.test', password: 'password123' })).body.token;
  assert.equal((await call(admin, 'POST', '/pipeline/team', { email: 'pm@welcome.test', name: 'Pat Manager' })).status, 201);
  await settle();
  await call(null, 'POST', '/auth/forgot', { email: 'pm@welcome.test' });
  await settle();
  await call(null, 'POST', '/auth/reset', { email: 'pm@welcome.test', code: code('pm@welcome.test'), password: 'password456' });
  await settle();
  assert.equal(welcomes('pm@welcome.test').length, 0);
});
