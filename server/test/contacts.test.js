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

let server; let base; let db; let photoVerdict = { verdict: 'allow', category: 'none', note: '', contact_details: false, contact_text: '' };
const outbox = [];
before(async () => {
  process.env.AUTH_RATE_LIMIT = '1000';
  process.env.INVITE_GAP_MS = '0';
  process.env.UPLOAD_DIR = mkdtempSync(tmpdir() + '/aupair-contacts-');
  db = openDb(':memory:');
  const app = createApp(db, { mailer: async (m) => { outbox.push(m); }, pusher: async (msgs) => msgs.map(() => ({ status: 'ok' })),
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

test('contact details: refused on save and upload, listed for the admin, removed with a warning, repeat offenders flagged', async () => {
  user('admin@test.io', 'admin', 'Admin');
  const maria = user('maria@test.io', 'aupair', 'Maria Lopez');
  const anna = user('anna@test.io', 'family', 'Anna Svensson');
  const bo = user('bo@test.io', 'family', 'Bo Berg');
  // Profiles from before the rules: contact details in the text and in a photo, and one false alarm.
  db.prepare("UPDATE aupair_profiles SET bio = 'Hi! I love kids. WhatsApp me +34 612 345 678', goal = 'Learn Swedish', certificates = ? WHERE user_id = ?")
    .run(JSON.stringify([{ kind: 'first_aid', detail: 'Red Cross, mail me at maria at gmail dot com' }]), maria);
  db.prepare("UPDATE family_profiles SET bio = 'We are a happy family in Lund. Our Instagram: svensson_family' WHERE user_id = ?").run(anna);
  db.prepare("UPDATE family_profiles SET bio = 'Kids are 3, 5 and 7. Pocket money 4000 SEK. Visit lund.se for the town' WHERE user_id = ?").run(bo);
  writeFileSync(`${process.env.UPLOAD_DIR}/annas.jpg`, Buffer.from('ffd8ffe000104a46494600', 'hex'));
  db.prepare('UPDATE users SET photos = ?, photo_url = ? WHERE id = ?').run(JSON.stringify(['/uploads/annas.jpg']), '/uploads/annas.jpg', anna);

  const admin = await login('admin@test.io');
  const mt = await login('maria@test.io');

  // New saves are refused, nothing is saved, and the attempt is recorded.
  let r = await call(mt, 'PUT', '/me', { profile: { bio: 'Call me on 0612345678' } });
  assert.equal(r.status, 400);
  assert.match(r.body.error, /Contact details aren't allowed/);
  assert.match(db.prepare('SELECT bio FROM aupair_profiles WHERE user_id = ?').get(maria).bio, /WhatsApp/, 'nothing saved');
  r = await call(mt, 'PUT', '/me', { name: 'Maria insta: mari_92' });
  assert.equal(r.status, 400);
  assert.equal((await call(mt, 'PUT', '/me', { profile: { goal: 'Learn Swedish in 2027 and stay 12 months' } })).status, 200);
  assert.equal(db.prepare("SELECT COUNT(*) n FROM contact_strikes WHERE user_id = ? AND kind = 'attempt'").get(maria).n, 2);
  // A photo showing contact details is refused too.
  photoVerdict = { verdict: 'allow', category: 'none', note: '', contact_details: true, contact_text: '@mari_92' };
  r = await call(mt, 'POST', '/me/photos', { data_url: jpeg });
  assert.equal(r.status, 400);
  assert.match(r.body.error, /@mari_92/);
  assert.equal(db.prepare("SELECT COUNT(*) n FROM contact_strikes WHERE user_id = ? AND source = 'photo'").get(maria).n, 1);
  photoVerdict = { verdict: 'allow', category: 'none', note: '', contact_details: false, contact_text: '' };
  assert.equal((await call(mt, 'POST', '/me/photos', { data_url: jpeg })).status, 201);
  // Signing up with contact details in the name is refused.
  assert.equal((await call(null, 'POST', '/auth/register', { email: 'x@test.io', password: 'password123', role: 'aupair', name: 'Eva +46 70 123 45 67', country: 'SE' })).status, 400);

  // The admin's list: text hits now, photos after the scan. Members only.
  assert.equal((await call(mt, 'GET', '/admin/contacts')).status, 403);
  r = await call(admin, 'GET', '/admin/contacts');
  assert.deepEqual(r.body.text.map((x) => x.user.id).sort(), [maria, anna, bo].sort());
  assert.deepEqual(r.body.text.find((x) => x.user.id === maria).fields.map((f) => f.field), ['bio', 'certificates']);
  assert.equal(r.body.photo_scan.unscanned, 1, "Anna's old photo; Maria's new one was checked on upload");
  photoVerdict = { verdict: 'allow', category: 'none', note: '', contact_details: true, contact_text: '+46 70 111 22 33' };
  await call(admin, 'POST', '/admin/contacts/photo-scan');
  for (let i = 0; i < 50 && (await call(admin, 'GET', '/admin/contacts')).body.photo_scan.running; i++) await new Promise((res) => setTimeout(res, 20));
  r = await call(admin, 'GET', '/admin/contacts');
  assert.deepEqual(r.body.photos.map((p) => [p.user.id, p.note]), [[anna, '+46 70 111 22 33']]);
  photoVerdict = { verdict: 'allow', category: 'none', note: '', contact_details: false, contact_text: '' };

  // Bo's hit is a town website the admin decides is fine: dismissed, it leaves the list.
  assert.equal((await call(admin, 'POST', '/admin/contacts/dismiss', { user_id: bo, field: 'bio' })).status, 200);
  r = await call(admin, 'GET', '/admin/contacts');
  assert.deepEqual(r.body.text.map((x) => x.user.id).sort(), [maria, anna].sort());

  // Remove and warn: text redacted, flagged photo removed, a card in the app, a notification and an email with a picture.
  r = await call(admin, 'POST', '/admin/contacts/warn', { user_ids: [maria, anna, bo] });
  assert.equal(r.body.warned, 2);
  assert.equal(db.prepare('SELECT bio FROM aupair_profiles WHERE user_id = ?').get(maria).bio, `Hi! I love kids. ${REDACTED} me ${REDACTED}`);
  assert.match(db.prepare('SELECT certificates FROM aupair_profiles WHERE user_id = ?').get(maria).certificates, /Red Cross, mail me at \[contact removed\]/);
  assert.equal(db.prepare('SELECT bio FROM family_profiles WHERE user_id = ?').get(anna).bio, `We are a happy family in Lund. Our ${REDACTED}`);
  assert.deepEqual(JSON.parse(db.prepare('SELECT photos FROM users WHERE id = ?').get(anna).photos), []);
  assert.match(db.prepare('SELECT bio FROM family_profiles WHERE user_id = ?').get(bo).bio, /lund\.se/, 'dismissed hit untouched');
  const news = (await call(mt, 'GET', '/news')).body.news;
  assert.match(news.text, /next time, your account will be deleted/);
  assert.match(news.text, /Badji\nPairMundo$/);
  for (let i = 0; i < 50 && outbox.length < 2; i++) await new Promise((res) => setTimeout(res, 20));
  const mail = outbox.find((m) => m.to === 'anna@test.io');
  assert.match(mail.text, /A photo showing “\+46 70 111 22 33”/);
  assert.match(mail.html, /keep-it-on-pairmundo\.jpg/);
  assert.equal((await call(admin, 'GET', '/admin/messages')).body.history.length, 0, "warnings stay out of the admin's message history");
  r = await call(admin, 'GET', '/admin/contacts');
  assert.deepEqual([r.body.text.length, r.body.photos.length, r.body.warned.length], [0, 0, 2]);

  // Maria tries again: refused, flagged to the admin, who can now delete the account. Anna (no new attempt) can't be deleted here.
  assert.equal((await call(mt, 'PUT', '/me', { profile: { bio: 'my snap - mari99' } })).status, 400);
  r = await call(admin, 'GET', '/admin/contacts');
  assert.deepEqual(r.body.offenders.map((o) => o.user.id), [maria]);
  assert.equal((await call(admin, 'GET', '/admin/stats')).body.contact_offenders, 1);
  assert.ok(db.prepare("SELECT 1 FROM notifications WHERE kind = 'moderation' AND link = '#/admin/contacts'").get());
  assert.equal((await call(admin, 'POST', `/admin/contacts/${anna}/delete`, { confirm: true })).status, 400);
  assert.equal((await call(admin, 'POST', `/admin/contacts/${maria}/delete`, {})).status, 400);
  assert.equal((await call(admin, 'POST', `/admin/contacts/${maria}/delete`, { confirm: true })).status, 200);
  assert.equal(db.prepare('SELECT 1 FROM users WHERE id = ?').get(maria), undefined);
  assert.ok(outbox.some((m) => m.to === 'maria@test.io' && /has been deleted/.test(m.subject)));
});
