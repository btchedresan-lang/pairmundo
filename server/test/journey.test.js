import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../server/db.js';
import { createApp } from '../server/app.js';
import { hashPassword } from '../server/auth.js';
import { DICT } from '../server/i18n.js';

let server; let base; let db; let app;
const outbox = [];
before(async () => {
  process.env.AUTH_RATE_LIMIT = '1000';
  process.env.UPLOAD_DIR = (await import('node:fs')).mkdtempSync((await import('node:os')).tmpdir() + '/aupair-journey-');
  db = openDb(':memory:');
  app = createApp(db, { mailer: async (m) => { outbox.push(m); }, pusher: async (m) => m.map(() => ({ status: 'ok' })),
    moderator: async () => ({ verdict: 'allow', category: 'none', note: '' }) });
  await new Promise((r) => { server = app.listen(0, r); });
  base = `http://127.0.0.1:${server.address().port}/api`;
});
after(() => server.close());

const call = async (token, method, path, body) => {
  const res = await fetch(base + path, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined });
  return { status: res.status, body: await res.json().catch(() => null) };
};
const login = async (email) => (await call(null, 'POST', '/auth/login', { email, password: 'password123' })).body.token;
const user = (email, role, name, country, extra = {}) => {
  const cols = { email, password_hash: hashPassword('password123'), role, name, country, email_verified: 1, ...extra };
  const id = Number(db.prepare(`INSERT INTO users (${Object.keys(cols).join(',')}) VALUES (${Object.keys(cols).map(() => '?').join(',')})`).run(...Object.values(cols)).lastInsertRowid);
  if (role === 'aupair') db.prepare("INSERT INTO aupair_profiles (user_id, birth_date, nationality) VALUES (?, '2003-01-01', 'ES')").run(id);
  if (role === 'family') db.prepare('INSERT INTO family_profiles (user_id) VALUES (?)').run(id);
  return id;
};
const mailTo = (to) => outbox.filter((m) => m.to === to);
const notes = (id) => db.prepare('SELECT text, link FROM notifications WHERE user_id = ? ORDER BY id').all(id).map((n) => n.text);
const match = (a, b) => db.prepare("INSERT INTO match_requests (from_user, to_user, status, responded_at) VALUES (?, ?, 'accepted', datetime('now'))").run(a, b);

test('journey: a placement proposal reaches the other side by email, both agencies and the admins, and is reminded once per step', async () => {
  const admin = user('boss@test.io', 'admin', 'Admin', null);
  const agUser = user('agency@test.io', 'agency', 'Nordic Au Pairs', 'SE');
  db.prepare("INSERT INTO ambassadors (code, name, kind, user_id) VALUES ('NORDIC', 'Nordic Au Pairs', 'agency', ?)").run(agUser);
  const ap = user('effie@test.io', 'aupair', 'Effie Lopez', 'ES', { lang: 'es' });
  const fam = user('lotte@test.io', 'family', 'Charlotte Berg', 'DE', { ref_code: 'NORDIC' });
  match(fam, ap);
  const famT = await login('lotte@test.io');
  outbox.length = 0;

  const r = await call(famT, 'POST', '/placements', { other_user_id: ap, start_date: '2027-03-01', end_date: '2028-02-28', weekly_hours: 30, pocket_money: 300 });
  assert.equal(r.status, 201, JSON.stringify(r.body));
  const pid = r.body.id;

  // The au pair: designed email in Spanish, with the picture, the terms and a button to the placement.
  const [m] = mailTo('effie@test.io');
  assert.ok(m, 'the au pair is emailed');
  assert.match(m.subject, /propuesto una estancia/);
  assert.match(m.text, /Hola Effie|Effie/);
  assert.match(m.text, /30/);
  assert.match(m.text, new RegExp(`#/placements/${pid}`));
  assert.match(m.html, /placement-journey\.jpg/);
  assert.match(m.html, /Revisar la estancia/);
  // The proposer gets nothing by email; they did it.
  assert.equal(mailTo('lotte@test.io').length, 0);
  // The family's agency: in the app and a plain letter signed by Badji with the picture under it.
  assert.ok(notes(agUser).some((t) => /A placement was proposed: Effie L\. with Charlotte Berg/.test(t)));
  const [a] = mailTo('agency@test.io');
  assert.match(a.text, /^Hello Nordic Au Pairs team,/);
  assert.match(a.text, /Badji\nCo-founder & Partnerships, PairMundo$/);
  assert.doesNotMatch(a.text, /Tchedre/);
  assert.match(a.html, /placement-journey\.jpg/);
  // The admins see it in the app.
  assert.ok(notes(admin).some((t) => new RegExp(`Placement ${pid} proposed`).test(t)));

  // Day 3: the au pair is reminded once; running again sends nothing new.
  db.prepare("UPDATE placements SET created_at = datetime('now', '-3 days') WHERE id = ?").run(pid);
  outbox.length = 0;
  app.sendJourneyReminders();
  assert.equal(mailTo('effie@test.io').length, 1);
  assert.match(mailTo('effie@test.io')[0].subject, /Recordatorio/);
  assert.equal(mailTo('lotte@test.io').length, 0, 'the proposer hears only from day 5');
  app.sendJourneyReminders();
  assert.equal(mailTo('effie@test.io').length, 1, 'each reminder goes out once');

  // Day 6: the au pair again, the proposer and the agency hear it is waiting.
  db.prepare("UPDATE placements SET created_at = datetime('now', '-6 days') WHERE id = ?").run(pid);
  outbox.length = 0;
  app.sendJourneyReminders();
  assert.equal(mailTo('effie@test.io').length, 1);
  assert.match(mailTo('lotte@test.io')[0].text, /still waiting for an answer/);
  assert.match(mailTo('agency@test.io')[0].text, /still waiting for Effie L\. to confirm it/);

  // Day 10: the last reminder to the au pair, and the admins hear it is stuck.
  db.prepare("UPDATE placements SET created_at = datetime('now', '-10 days') WHERE id = ?").run(pid);
  outbox.length = 0;
  app.sendJourneyReminders();
  assert.equal(mailTo('effie@test.io').length, 1);
  assert.ok(notes(admin).some((t) => /has waited 10 days for Effie Lopez/.test(t)));
  app.sendJourneyReminders();
  assert.equal(mailTo('effie@test.io').length, 1);

  // She confirms: both hear what comes next, by email; the agency and the admins too.
  outbox.length = 0;
  const apT = await login('effie@test.io');
  assert.equal((await call(apT, 'POST', `/placements/${pid}/confirm`)).status, 200);
  assert.match(mailTo('effie@test.io')[0].subject, /confirmada/);
  assert.match(mailTo('lotte@test.io')[0].text, /Sign the au pair agreement together/);
  assert.ok(mailTo('agency@test.io').some((x) => /Placement confirmed/.test(x.subject)));
  assert.ok(notes(admin).some((t) => new RegExp(`Placement ${pid} confirmed`).test(t)));

  // Four days later, nobody has signed the agreement: both are reminded.
  db.prepare("UPDATE placements SET status_at = datetime('now', '-4 days') WHERE id = ?").run(pid);
  outbox.length = 0;
  app.sendJourneyReminders();
  assert.equal(mailTo('effie@test.io').length, 1);
  assert.match(mailTo('lotte@test.io')[0].subject, /sign your au pair agreement/);

  // Checklist steps due this week go out as one email per person.
  db.prepare("UPDATE placement_tasks SET due_date = date('now', '+3 days') WHERE placement_id = ?").run(pid);
  outbox.length = 0;
  app.sendJourneyReminders();
  assert.equal(mailTo('lotte@test.io').length, 1);
  assert.match(mailTo('lotte@test.io')[0].text, /•/);
  app.sendJourneyReminders();
  assert.equal(mailTo('lotte@test.io').length, 1, 'once per step');

  // The start date comes: both are asked to mark the stay started.
  db.prepare("UPDATE placements SET start_date = date('now') WHERE id = ?").run(pid);
  outbox.length = 0;
  app.sendJourneyReminders();
  assert.match(mailTo('lotte@test.io').at(-1).subject, /Has your au pair stay started/);

  // It starts and ends: the review request, then a reminder to whoever hasn't reviewed.
  assert.equal((await call(famT, 'POST', `/placements/${pid}/status`, { status: 'active' })).status, 200);
  assert.ok(notes(agUser).some((t) => /Placement started/.test(t)));
  outbox.length = 0;
  assert.equal((await call(famT, 'POST', `/placements/${pid}/status`, { status: 'completed' })).status, 200);
  assert.ok(mailTo('effie@test.io').some((x) => /reseña/.test(x.html)));
  db.prepare("UPDATE placements SET status_at = datetime('now', '-4 days') WHERE id = ?").run(pid);
  outbox.length = 0;
  app.sendJourneyReminders();
  assert.match(mailTo('lotte@test.io')[0].subject, /Leave a review for Effie L\./);
});

test('journey: waiting likes are summed up in one reminder, and suspended or old ones are left alone', () => {
  const ap = user('wait@test.io', 'aupair', 'Wait Ing', 'ES');
  const f1 = user('f1@test.io', 'family', 'One Fam', 'DE');
  const f2 = user('f2@test.io', 'family', 'Two Fam', 'DE');
  const f3 = user('f3@test.io', 'family', 'Old Fam', 'DE');
  db.prepare("INSERT INTO match_requests (from_user, to_user, created_at) VALUES (?, ?, datetime('now', '-3 days'))").run(f1, ap);
  db.prepare("INSERT INTO match_requests (from_user, to_user, created_at) VALUES (?, ?, datetime('now', '-3 days'))").run(f2, ap);
  db.prepare("INSERT INTO match_requests (from_user, to_user, created_at) VALUES (?, ?, datetime('now', '-60 days'))").run(f3, ap);
  outbox.length = 0;
  app.sendJourneyReminders();
  const mine = mailTo('wait@test.io');
  assert.equal(mine.length, 1);
  assert.match(mine[0].text, /3 people are interested/);
  assert.doesNotMatch(mine[0].text, /One Fam|Two Fam/, 'who liked them stays hidden');
  app.sendJourneyReminders();
  assert.equal(mailTo('wait@test.io').length, 1);

  db.prepare('UPDATE users SET suspended = 1 WHERE id = ?').run(ap);
  db.prepare("UPDATE match_requests SET created_at = datetime('now', '-7 days') WHERE to_user = ? AND from_user IN (?, ?)").run(ap, f1, f2);
  outbox.length = 0;
  app.sendJourneyReminders();
  assert.equal(mailTo('wait@test.io').length, 0);
});

test('journey: every member-facing text is translated', async () => {
  const src = (await import('node:fs')).readFileSync(new URL('../server/journey.js', import.meta.url), 'utf8');
  // Member texts are the [english, vars] pairs and notes; agency letters and admin notes stay in English.
  const memberTexts = [...src.matchAll(/\[\s*'([^']+)'/g), ...src.matchAll(/\[\s*"([^"]+)"/g)].map((x) => x[1])
    .filter((s) => / /.test(s) && !/^(SELECT|INSERT)/.test(s) && !/\{aupair\}|\{family\}|Badji|team,/.test(s));
  assert.ok(memberTexts.length > 30);
  for (const s of memberTexts) for (const l of ['es', 'fr', 'de', 'pt', 'sv']) assert.ok(DICT[s]?.[l], `missing ${l} for: ${s}`);
});
