import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { openDb } from '../server/db.js';
import { createApp } from '../server/app.js';
import { hashPassword } from '../server/auth.js';
import { findContacts, redactContacts, REDACTED } from '../server/contacts.js';

test('finds phone numbers, emails, links and handles, also hidden ones', () => {
  for (const t of ['Call me on +34 612 345 678', 'whatsapp me', 'my number is 0612345678', '06 12 34 56 78', '(555) 123-4567', '+49 151 2345678',
    'maria.lopez@gmail.com', 'maria at gmail dot com', 'maria (at) hotmail (dot) com', 'maria [at] web [dot] de', 'maria at gmail', 'maria @ gmail . com',
    'insta: maria_92', 'IG @maria.lopez', 'my tiktok is maria.lopez92', 'My Instagram is @mari', 'follow me @mari_92', 'Telegram: mari99', 'snap - mari99',
    'www.maria.com', 'https://instagram.com/maria', 'see linktr.ee/maria', 'maria-lopez.com', 'mysite.de/about', 'wa.me/34612345678',
    'zero six one two three four five six seven eight', 'cero seis uno dos tres cuatro cinco seis siete']) {
    assert.ok(findContacts(t).length, `should find contact details in: ${t}`);
  }
});

test('leaves ordinary profile text alone: ages, years, dates, prices, missing spaces', () => {
  for (const t of ['I am 23 years old and have 2 kids aged 3, 5 and 7.', 'I worked from 2019 - 2023 as a nanny.', 'Available 15.01.2027 - 31.05.2027', 'Born 12 03 1998',
    'Pocket money €300 a month, 30 hours/week', 'I love Instagram photography and Facebook groups', 'I love kids.To be honest I am fun.It is great.My family is big.',
    'e.g. cooking, i.e. baking, Node.js', 'I work at web design and live at Orange street', 'Facebook is great', 'Meet me @ 5pm', '2018/2019/2020 summers',
    'Our address: Calle 12, 28001 Madrid', 'Salary 1.200.000 COP', 'From 2026-01-15 to 2026-12-31', 'I can stay 12 months from 01/09/2027', 'IMO the best', 'call me Mia',
    'Otto and Uno are our two dogs', 'In 2024 I spent 6 months in Spain, 2025 3 months in France', 'contact me here on PairMundo']) {
    assert.deepEqual(findContacts(t), [], t);
  }
  assert.equal(redactContacts('Text me +34 612 345 678 or maria at gmail dot com. Insta: mari_92'), `Text me ${REDACTED} or ${REDACTED}. ${REDACTED}`);
});

let server; let base; let db; let app; let photoVerdict = { verdict: 'allow', category: 'none', note: '', contact_details: false, contact_text: '' };
const outbox = [];
before(async () => {
  process.env.AUTH_RATE_LIMIT = '1000';
  process.env.INVITE_GAP_MS = '0';
  process.env.UPLOAD_DIR = mkdtempSync(tmpdir() + '/aupair-contacts-');
  db = openDb(':memory:');
  app = createApp(db, { mailer: async (m) => { outbox.push(m); }, pusher: async (msgs) => msgs.map(() => ({ status: 'ok' })),
    moderator: async () => photoVerdict });
  await new Promise((r) => { server = app.listen(0, r); });
  base = `http://127.0.0.1:${server.address().port}/api`;
});
after(() => server.close());

const call = async (token, method, path, body) => {
  const res = await fetch(base + path, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined });
  const t = await res.text();
  try { return { status: res.status, body: JSON.parse(t) }; } catch { return { status: res.status, body: t }; }
};
const login = async (email) => (await call(null, 'POST', '/auth/login', { email, password: 'password123' })).body.token;
const user = (email, role, name, extra = {}) => {
  const cols = { email, password_hash: hashPassword('password123'), role, name, country: 'SE', email_verified: 1, ...extra };
  const id = Number(db.prepare(`INSERT INTO users (${Object.keys(cols).join(',')}) VALUES (${Object.keys(cols).map(() => '?').join(',')})`).run(...Object.values(cols)).lastInsertRowid);
  if (role === 'aupair') db.prepare('INSERT INTO aupair_profiles (user_id) VALUES (?)').run(id);
  if (role === 'family') db.prepare('INSERT INTO family_profiles (user_id) VALUES (?)').run(id);
  return id;
};
const jpeg = `data:image/jpeg;base64,${Buffer.from('ffd8ffe000104a46494600', 'hex').toString('base64')}`;

const waitFor = async (f) => { for (let i = 0; i < 100 && !f(); i++) await new Promise((r) => setTimeout(r, 20)); };
const ago = (min) => new Date(Date.now() - min * 60000).toISOString().replace('T', ' ').slice(0, 19);

test('contact details are enforced automatically: scan cleans and warns, saves and messages are refused, a repeat suspends, deletion follows', async () => {
  user('admin@test.io', 'admin', 'Admin');
  const maria = user('maria@test.io', 'aupair', 'Maria Lopez');
  const anna = user('anna@test.io', 'family', 'Anna Svensson');
  const bo = user('bo@test.io', 'family', 'Bo Berg');
  const team = user('team@test.io', 'aupair', 'Team Tester', { test_account: 1 });
  // Profiles from before the rules: contact details in the text and in a photo; Bo's is fine.
  db.prepare("UPDATE aupair_profiles SET bio = 'Hi! I love kids. WhatsApp me +34 612 345 678', goal = 'Learn Swedish', certificates = ? WHERE user_id = ?")
    .run(JSON.stringify([{ kind: 'first_aid', detail: 'Red Cross, mail me at maria at gmail dot com' }]), maria);
  db.prepare("UPDATE family_profiles SET bio = 'We are a happy family in Lund.' WHERE user_id = ?").run(anna);
  db.prepare("UPDATE family_profiles SET bio = 'Kids are 3, 5 and 7. Pocket money 4000 SEK. Born 2019 - 2023.' WHERE user_id = ?").run(bo);
  db.prepare("UPDATE aupair_profiles SET bio = 'call 0612345678' WHERE user_id = ?").run(team);
  writeFileSync(`${process.env.UPLOAD_DIR}/annas.jpg`, Buffer.from('ffd8ffe000104a46494600', 'hex'));
  db.prepare('UPDATE users SET photos = ?, photo_url = ? WHERE id = ?').run(JSON.stringify(['/uploads/annas.jpg']), '/uploads/annas.jpg', anna);

  // The automatic scan: Maria's text and Anna's photo are cleaned and both are warned. Bo and the test account are left alone.
  photoVerdict = { verdict: 'allow', category: 'none', note: '', contact_details: true, contact_text: '+46 70 111 22 33' };
  const scan = await app.runContactScan();
  assert.deepEqual([scan.cleaned, scan.warned, scan.suspended], [2, 2, 0]);
  photoVerdict = { verdict: 'allow', category: 'none', note: '', contact_details: false, contact_text: '' };
  assert.equal(db.prepare('SELECT bio FROM aupair_profiles WHERE user_id = ?').get(maria).bio, `Hi! I love kids. ${REDACTED} me ${REDACTED}`);
  assert.match(db.prepare('SELECT certificates FROM aupair_profiles WHERE user_id = ?').get(maria).certificates, /Red Cross, mail me at \[contact removed\]/);
  assert.deepEqual(JSON.parse(db.prepare('SELECT photos FROM users WHERE id = ?').get(anna).photos), []);
  assert.match(db.prepare('SELECT bio FROM family_profiles WHERE user_id = ?').get(bo).bio, /2019 - 2023/);
  assert.equal(db.prepare('SELECT bio FROM aupair_profiles WHERE user_id = ?').get(team).bio, 'call 0612345678');
  const mt = await login('maria@test.io');
  const news = (await call(mt, 'GET', '/news')).body.news;
  assert.match(news.text, /We found contact details in your PairMundo profile and removed them/);
  assert.match(news.text, /next time, your account will be suspended and then deleted/);
  assert.match(news.text, /Badji\nPairMundo$/);
  await waitFor(() => outbox.length >= 2);
  const mail = outbox.find((m) => m.to === 'anna@test.io');
  assert.match(mail.text, /A photo showing “\+46 70 111 22 33”/);
  assert.match(mail.html, /keep-it-on-pairmundo\.jpg/);
  assert.equal((await app.runContactScan()).cleaned, 0, 'nothing left to clean');

  // Bo's first offence is a save: refused, nothing saved, and it is his warning.
  const bt = await login('bo@test.io');
  let r = await call(bt, 'PUT', '/me', { profile: { bio: 'Call me on 0612345678' } });
  assert.equal(r.status, 400);
  assert.match(r.body.error, /Contact details aren't allowed/);
  assert.match(db.prepare('SELECT bio FROM family_profiles WHERE user_id = ?').get(bo).bio, /Pocket money/);
  assert.equal(db.prepare("SELECT COUNT(*) n FROM contact_strikes WHERE user_id = ? AND kind = 'warning'").get(bo).n, 1);
  assert.match((await call(bt, 'GET', '/news')).body.news.text, /You just tried to share contact details on PairMundo, and we blocked it/);
  // Within the cool-off after a warning, a slip or two is only refused...
  assert.equal((await call(bt, 'PUT', '/me', { name: 'Bo insta: bo_92' })).status, 400);
  assert.equal((await call(bt, 'PUT', '/me', { profile: { goal: 'Find an au pair for 2027, 12 months' } })).status, 200);
  assert.equal(db.prepare('SELECT suspended FROM users WHERE id = ?').get(bo).suspended, 0);

  // Chat: refused before a placement, allowed once one is confirmed between them.
  db.prepare("INSERT INTO match_requests (from_user, to_user, status) VALUES (?, ?, 'accepted')").run(maria, anna);
  db.prepare('UPDATE users SET email_verified = 1 WHERE id IN (?, ?)').run(maria, anna);
  const at = await login('anna@test.io');
  const conv = (await call(at, 'POST', '/conversations', { user_id: maria })).body.id;
  // Anna's warning is over 15 minutes old, so a message with contact details now suspends her.
  db.prepare("UPDATE contact_strikes SET created_at = ? WHERE user_id = ? AND kind = 'warning'").run(ago(60), anna);
  db.prepare("INSERT INTO passes (user_id, source, starts_at, ends_at) VALUES (?, 'admin', datetime('now'), datetime('now', '+30 days'))").run(anna);
  r = await call(at, 'POST', `/conversations/${conv}/messages`, { body: 'Text me at anna.s@gmail.com' });
  assert.equal(r.status, 403);
  assert.match(r.body.error, /suspended/);
  assert.equal(db.prepare('SELECT COUNT(*) n FROM messages').get().n, 0);
  const annaRow = db.prepare('SELECT suspended, contact_suspended_at FROM users WHERE id = ?').get(anna);
  assert.equal(annaRow.suspended, 1);
  assert.ok(annaRow.contact_suspended_at);
  assert.equal((await call(at, 'GET', '/me')).status, 401, 'signed out');
  await waitFor(() => outbox.some((m) => m.to === 'anna@test.io' && /suspended/.test(m.subject)));
  assert.ok(db.prepare("SELECT 1 FROM notifications WHERE kind = 'moderation' AND link = '#/admin/contacts'").get());
  // Maria's message to Anna with a phone number is fine after a confirmed placement.
  db.prepare("UPDATE users SET suspended = 0 WHERE id = ?").run(anna);
  db.prepare("INSERT INTO placements (aupair_id, family_id, country, start_date, end_date, weekly_hours, pocket_money, status, created_by) VALUES (?, ?, 'SE', '2027-01-01', '2027-12-31', 25, 4000, 'confirmed', ?)").run(maria, anna, anna);
  assert.equal((await call(mt, 'POST', `/conversations/${conv}/messages`, { body: 'My number for the airport: +34 612 345 678' })).status, 201);
  db.prepare("UPDATE users SET suspended = 1 WHERE id = ?").run(anna);

  // The admin's log, and overrides.
  const admin = await login('admin@test.io');
  assert.equal((await call(mt, 'GET', '/admin/contacts')).status, 403);
  r = await call(admin, 'GET', '/admin/contacts');
  assert.deepEqual(r.body.suspended.map((s) => s.user.id), [anna]);
  assert.equal(r.body.warned.length, 3);
  assert.equal((await call(admin, 'GET', '/admin/stats')).body.contact_suspended, 1);
  assert.equal((await call(admin, 'POST', `/admin/contacts/${anna}/restore`)).status, 200);
  assert.deepEqual(Object.values(db.prepare('SELECT suspended, contact_suspended_at FROM users WHERE id = ?').get(anna)), [0, null]);

  // Deletion after the grace period, by the hourly job; not before.
  db.prepare("UPDATE users SET suspended = 1, contact_suspended_at = ? WHERE id = ?").run(ago(60), anna);
  assert.equal(await app.runContactDeletions(), 0);
  db.prepare("UPDATE users SET contact_suspended_at = ? WHERE id = ?").run(ago(8 * 24 * 60), anna);
  assert.equal(await app.runContactDeletions(), 1);
  assert.equal(db.prepare('SELECT 1 FROM users WHERE id = ?').get(anna), undefined);
  assert.ok(outbox.some((m) => m.to === 'anna@test.io' && /has been deleted/.test(m.subject)));

  // Photo uploads and sign-up are refused too.
  photoVerdict = { verdict: 'allow', category: 'none', note: '', contact_details: true, contact_text: '@mari_92' };
  r = await call(mt, 'POST', '/me/photos', { data_url: jpeg });
  assert.equal(r.status, 400);
  assert.match(r.body.error, /@mari_92/);
  photoVerdict = { verdict: 'allow', category: 'none', note: '', contact_details: false, contact_text: '' };
  assert.equal((await call(null, 'POST', '/auth/register', { email: 'x@test.io', password: 'password123', role: 'aupair', name: 'Eva +46 70 123 45 67', country: 'SE' })).status, 400);
});
