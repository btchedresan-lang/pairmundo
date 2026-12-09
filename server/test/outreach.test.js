import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { openDb } from '../server/db.js';
import { createApp } from '../server/app.js';
import { hashPassword } from '../server/auth.js';
import { letter } from '../server/outreach-mail.js';
import { templateFirst, templateFollowUp } from '../server/outreach-brain.js';

// The outreach agent with a pretend mailbox and a pretend Claude, so every step can be checked without sending email.
let server; let base; let db; let app;
const outbox = []; // emails to Badji (the app mailer)
const sent = []; // emails the agent sent from its mailbox
const inbox = []; // replies waiting in its mailbox
let uid = 0;
const mailbox = {
  address: 'badji@getpairmundo.com',
  async send(m) { const messageId = `<m${sent.length + 1}@getpairmundo.com>`; sent.push({ ...m, messageId }); return { messageId }; },
  async fetchNew(after) { return inbox.filter((m) => m.uid > after); },
  async verify() { return true; },
};
const receive = (m) => inbox.push({ uid: ++uid, messageId: `<in${uid}@agency.test>`, fromName: '', references: [], auto: false, failedRecipients: '', ...m });
let nextDecision = null;
const decisions = [];
const brain = {
  ai: true,
  async firstEmail({ lead, revive }) { return { subject: `${revive ? 'Again' : 'Hello'} ${lead.name}`, text: `Hi ${lead.name} team,\n\nA short note in ${lead.lang}.\n\nWarm regards,\nBadji`, image: lead.kind === 'host' ? 'closed-loop-for-agencies.jpg' : 'pricing-for-agencies.jpg' }; },
  async followUp({ step, lead }) { return { subject: '', text: `Follow-up ${step}.\n\nWarm regards,\nBadji`, image: step === 1 ? 'pricing-for-agencies.jpg' : 'swipe-match-chat.jpg',
    onepager: step === 1 ? { headline: `More au pairs for ${lead.name}`, intro: 'Made for you.', points: [{ title: 'Free to list', text: 'No monthly fee.' }], terms: ['€100 per placement'], next_step: 'Reply with questions.' } : { headline: '', intro: '', points: [], terms: [], next_step: '' } }; },
  async handleReply(x) { decisions.push(x); const d = nextDecision; nextDecision = null; return d; },
  async nudge({ agency }) { return { subject: `How is ${agency.name} doing?`, text: 'Hi,\n\nShall we upload your au pairs for you?\n\nWarm regards,\nBadji', in_app_note: 'Send Badji your list and we invite them with {code}.', image: 'we-upload-your-au-pairs.jpg' }; },
  async checkin({ agency, welcome }) { return { subject: `Checking in, ${agency.name}`, text: `Hi,\n\n${welcome ? 'Welcome.' : 'How is it going?'}\n\nWarm regards,\nBadji`, in_app_note: 'Badji is checking in.', image: 'swipe-match-chat.jpg' }; },
  async findContact({ lead, tried }) {
    if (lead.name !== 'Bounce Agency') return null;
    return { emails: [{ email: 'old@bounce.test', source_url: 'x', who: '', where: 'own_website' }, { email: 'anna@nomail.test', source_url: 'https://bounce.test/team', who: 'Anna', where: 'own_website' },
      { email: 'anna@bounce.test', source_url: 'https://bounce.test/team', who: 'Anna, manager', where: 'own_website' }].filter((e) => !tried.includes(e.email)),
    contact_form: 'https://bounce.test/contact', other_channels: [{ type: 'linkedin', value: 'linkedin.com/company/bounce' }], notes: 'Checked the team page.' };
  },
  async scout() { return { leads: [{ name: 'Fresh Agency', website: 'https://fresh.test', email: 'hello@fresh.test', country: 'ES', kind: 'sending', lang: 'es', why: 'Active' }, { name: 'Known One', website: '', email: 'info@known.test', country: 'ES', kind: 'host', lang: 'es', why: '' }] }; },
};
const decision = (d) => ({ category: 'other', summary: '', pain_point: '', action: 'none', reply_text: '', image: 'swipe-match-chat.jpg', resume_on: '', new_contact_email: '', escalate_reason: '', stage: '', onepager: { headline: '', intro: '', points: [], terms: [], next_step: '' }, callsheet: '', ...d });

before(async () => {
  process.env.AUTH_RATE_LIMIT = '1000';
  process.env.OUTREACH_ANY_TIME = '1';
  process.env.OUTREACH_GAP_MS = '0';
  process.env.OUTREACH_REPLY_DELAY_MS = '0';
  process.env.PUBLIC_URL = 'https://pairmundo.test';
  const dir = mkdtempSync(`${tmpdir()}/outreach-`);
  process.env.UPLOAD_DIR = dir;
  process.env.OUTREACH_MASTER_FILE = `${dir}/master.json`;
  writeFileSync(process.env.OUTREACH_MASTER_FILE, JSON.stringify({
    leads: [
      ...Array.from({ length: 6 }, (_, i) => ({ name: `Agency ${i + 1}`, email: `info@agency${i + 1}.test`, country: 'ES', kind: i % 2 ? 'host' : 'sending', lang: 'es', stage: 'target' })),
      { name: 'October Agency', email: 'hola@october.test', country: 'MX', kind: 'sending', stage: 'contacted', contacted_at: '2026-10-20' },
      { name: 'Known One', email: 'info@known.test', country: 'ES', kind: 'host', stage: 'target' },
    ],
    suppress: [{ value: 'gone@optedout.test', reason: 'Opted out in October' }],
  }));
  db = openDb(':memory:');
  app = createApp(db, { mailer: async (m) => { outbox.push(m); }, pusher: async (msgs) => msgs.map(() => ({ status: 'ok' })),
    moderator: async () => ({ verdict: 'allow', category: 'none', note: '' }), outreachMailbox: mailbox, outreachBrain: brain, outreachResolveMx: async (d) => !/nomail\.test$/.test(d) });
  await new Promise((r) => { server = app.listen(0, r); });
  base = `http://127.0.0.1:${server.address().port}`;
});
after(() => { server.close(); for (const k of ['OUTREACH_ANY_TIME', 'OUTREACH_GAP_MS', 'OUTREACH_REPLY_DELAY_MS', 'OUTREACH_MASTER_FILE', 'PUBLIC_URL']) delete process.env[k]; });

const call = async (token, method, path, body) => {
  const res = await fetch(`${base}/api${path}`, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: body ? JSON.stringify(body) : undefined });
  return { status: res.status, body: await res.json().catch(() => null) };
};
const user = (email, role, name) => Number(db.prepare("INSERT INTO users (email, password_hash, role, name, country, email_verified) VALUES (?,?,?,?, 'SE', 1)").run(email, hashPassword('password123'), role, name).lastInsertRowid);
const login = async (email) => (await call(null, 'POST', '/auth/login', { email, password: 'password123' })).body.token;
const lead = (email) => db.prepare('SELECT * FROM partner_leads WHERE email = ?').get(email);
const threadOf = (email) => db.prepare('SELECT * FROM outreach_threads WHERE email = ? ORDER BY id DESC').get(email);
const sendAll = async (n = 10) => { for (let i = 0; i < n; i++) await app.outreach.sendDue(); };
let admin;

test('information first: without Claude, the first email asks no meeting and follow-up 1 brings a one-pager', () => {
  const first = templateFirst({ name: 'Agency X', kind: 'sending' });
  assert.doesNotMatch(first.text, /call this week|have a 15-minute call/);
  assert.match(first.text, /overview/);
  const fu = templateFollowUp({ name: 'Agency X', step: 1, kind: 'host' });
  assert.match(fu.onepager.headline, /Agency X/);
  assert.equal(fu.image, 'closed-loop-for-agencies.jpg');
  assert.equal(templateFollowUp({ name: 'Agency X', step: 2 }).onepager, null);
});

test('the letter: Georgia, a picture, the signature and a small working unsubscribe line', () => {
  const m = letter({ subject: 'Hi', body: 'Hi team,\n\nA note.\n\nWarm regards,\nBadji', image: 'pricing-for-agencies.jpg', base: 'https://pairmundo.test', lang: 'de', org: 'Agentur X',
    unsubscribeUrl: 'https://pairmundo.test/api/outreach/unsubscribe/abc', mailbox: 'badji@getpairmundo.com' });
  assert.match(m.html, /font-family:Georgia/);
  assert.doesNotMatch(m.html, /Helvetica|Segoe|Roboto/, 'Georgia everywhere');
  assert.match(m.html, /<img src="https:\/\/pairmundo\.test\/media\/email\/pricing-for-agencies\.jpg"/);
  assert.match(m.html, /font-size:10px[^"]*color:#8a8f9e/);
  assert.match(m.html, /Abmelden/);
  assert.match(m.html, />Badji</);
  assert.doesNotMatch(m.html, /Tchedre/);
  assert.equal(m.headers['List-Unsubscribe-Post'], 'List-Unsubscribe=One-Click');
  assert.match(m.text, /Abmelden: https:\/\/pairmundo\.test\/api\/outreach\/unsubscribe\/abc/);
});

test('approval mode: the day\'s first emails wait for an OK, then go out within the warm-up cap', async () => {
  user('admin@test.io', 'admin', 'Admin');
  admin = await login('admin@test.io');
  user('anna@test.io', 'family', 'Anna');
  assert.equal((await call(await login('anna@test.io'), 'GET', '/admin/outreach')).status, 403);

  await app.runOutreach();
  assert.equal(db.prepare('SELECT COUNT(*) n FROM partner_leads').get().n, 8, 'master list imported once');
  assert.ok(db.prepare("SELECT 1 FROM outreach_suppression WHERE value = 'gone@optedout.test'").get());
  let s = (await call(admin, 'GET', '/admin/outreach')).body;
  assert.equal(s.mode, 'approval');
  assert.equal(s.cap_today, 5, 'week 1 of the warm-up');
  // A few are written per run; run until today's 5 are drafted.
  for (let i = 0; i < 3; i++) await app.outreach.plan();
  s = (await call(admin, 'GET', '/admin/outreach')).body;
  assert.equal(s.waiting.length, 5);
  assert.ok(s.waiting.some((m) => m.kind === 'revive' && m.email === 'hola@october.test'), 'half the room for October leads');
  assert.equal(sent.length, 0, 'nothing goes without approval');

  // Badji edits one and approves them all.
  const first = s.waiting.find((m) => m.email === 'info@agency1.test');
  await call(admin, 'POST', `/admin/outreach/messages/${first.id}`, { action: 'save', subject: 'Edited subject', text: first.text });
  assert.equal((await call(admin, 'POST', '/admin/outreach/approve-all')).body.approved, 5);
  await sendAll();
  assert.equal(sent.length, 5);
  assert.equal(sent.find((m) => m.to === 'info@agency1.test').subject, 'Edited subject');
  assert.equal(lead('info@agency1.test').stage, 'contacted');
  assert.ok(sent.every((m) => m.html.includes('<img') && m.headers['List-Unsubscribe']));
  // The cap holds: no sixth email today.
  await app.outreach.plan(); await sendAll();
  assert.equal(sent.length, 5);
});

test('follow-ups on day 4 and day 10 go in the same thread, then it stops', async () => {
  await call(admin, 'POST', '/admin/outreach/settings', { mode: 'auto' });
  db.prepare("UPDATE outreach_settings SET value = '2026-01-01' WHERE key = 'started_on'").run(); // warmed up
  const t = threadOf('info@agency1.test');
  const ago = (d) => new Date(Date.now() - d * 86400000).toISOString();
  db.prepare('UPDATE outreach_threads SET first_sent_at = ? WHERE id = ?').run(ago(5), t.id);
  await app.outreach.plan(); await sendAll();
  const fu = sent.find((m) => m.to === 'info@agency1.test' && m.text.startsWith('Follow-up 1'));
  assert.ok(fu, 'first follow-up');
  assert.equal(fu.inReplyTo, t.root_message_id);
  assert.match(fu.subject, /^Re: Edited subject/);
  // Information first: the first follow-up brings a one-pager made for them, linked under the words.
  assert.match(fu.html, new RegExp(`partner-summary/${t.token}`));
  assert.match(fu.html, /Your one-page overview|översikt|resumen|présentation|Übersicht/);
  const page = await fetch(`${base}/partner-summary/${t.token}`);
  assert.match(await page.text(), /More au pairs for/);
  db.prepare('UPDATE outreach_threads SET first_sent_at = ? WHERE id = ?').run(ago(11), t.id);
  await app.outreach.plan(); await sendAll();
  assert.ok(sent.find((m) => m.to === 'info@agency1.test' && m.text.startsWith('Follow-up 2')));
  db.prepare('UPDATE outreach_threads SET first_sent_at = ? WHERE id = ?').run(ago(14), t.id);
  const before = sent.length;
  await app.outreach.plan(); await sendAll();
  assert.equal(threadOf('info@agency1.test').status, 'done');
  assert.equal(sent.filter((m) => m.to === 'info@agency1.test').length, 3, 'three emails in all');
  assert.ok(sent.length >= before);
});

test('an interested reply gets the booking link, a one-pager and a call sheet for Badji', async () => {
  const t = threadOf('info@agency2.test');
  nextDecision = decision({ category: 'interested', action: 'reply', summary: 'Wants to know more', pain_point: 'Families going around them',
    reply_text: 'Hi Ana,\n\nHappy to show you. Book a time here: https://calendar.app.google/A8wMGhvvt2y76HXQ8\n\nWarm regards,\nBadji', image: 'closed-loop-for-agencies.jpg',
    onepager: { headline: 'Keep your families with you', intro: 'For Agency 2.', points: [{ title: 'Closed Loop', text: 'Contact details hidden.' }], terms: ['3 months free'], next_step: 'A 15-minute call.' },
    callsheet: 'Who: Agency 2. Goal: start a pilot.' });
  receive({ from: 'info@agency2.test', subject: 'Re: Hello Agency 2', text: 'Sounds interesting, tell me more.', inReplyTo: t.root_message_id });
  await app.outreach.pollInbox();
  assert.match(decisions.at(-1).history, /Hello Agency 2/, 'Claude sees the thread');
  await sendAll();
  const answer = sent.at(-1);
  assert.equal(answer.to, 'info@agency2.test');
  assert.match(answer.text, /calendar\.app\.google/);
  assert.match(answer.html, /partner-summary\//, 'their one-pager is linked under the words');
  assert.equal(lead('info@agency2.test').stage, 'replied');
  assert.ok(outbox.some((m) => /is interested/.test(m.subject) && /start a pilot/.test(m.text)), 'Badji gets the call sheet');
  const page = await fetch(`${base}/partner-summary/${threadOf('info@agency2.test').token}`);
  assert.equal(page.status, 200);
  assert.match(await page.text(), /Keep your families with you/);
  // They book: the lead moves to meeting.
  nextDecision = decision({ category: 'booked', action: 'reply', stage: 'meeting', reply_text: 'Thank you, see you then.\n\nBadji' });
  receive({ from: 'info@agency2.test', subject: 'Booked', text: 'I booked Thursday.', inReplyTo: answer.messageId });
  await app.outreach.pollInbox();
  assert.equal(lead('info@agency2.test').stage, 'meeting');
});

test('unsubscribes, "stop" replies and bounces are never emailed again', async () => {
  // The link in the email.
  const t3 = threadOf('info@agency3.test');
  const page = await fetch(`${base}/api/outreach/unsubscribe/${t3.token}`);
  assert.match(await page.text(), /unsubscribed/);
  // Gmail's one-click unsubscribe.
  const t4 = threadOf('info@agency4.test');
  assert.equal((await fetch(`${base}/api/outreach/unsubscribe/${t4.token}`, { method: 'POST', body: 'List-Unsubscribe=One-Click' })).status, 200);
  // A reply asking to stop.
  const t5 = threadOf('info@agency5.test');
  nextDecision = decision({ category: 'unsubscribe', action: 'stop' });
  receive({ from: 'info@agency5.test', subject: 'Re', text: 'Please remove us.', inReplyTo: t5.root_message_id });
  // A bounce.
  receive({ from: 'mailer-daemon@googlemail.com', fromName: 'Mail Delivery Subsystem', subject: 'Delivery Status Notification (Failure)', text: 'Your message to hola@october.test could not be delivered.' });
  await app.outreach.pollInbox();
  for (const e of ['info@agency3.test', 'info@agency4.test', 'info@agency5.test', 'hola@october.test']) {
    assert.ok(db.prepare('SELECT 1 FROM outreach_suppression WHERE value = ?').get(e), `${e} is on the list`);
  }
  assert.equal(lead('info@agency3.test').stage, 'declined');
  // Follow-ups due for them are never sent.
  const before = sent.length;
  db.prepare("UPDATE outreach_threads SET first_sent_at = ?, status = 'active' WHERE email IN ('info@agency3.test', 'info@agency4.test')").run(new Date(Date.now() - 5 * 86400000).toISOString());
  await app.outreach.plan(); await sendAll();
  assert.equal(sent.slice(before).filter((m) => ['info@agency3.test', 'info@agency4.test'].includes(m.to)).length, 0);
});

test('money and contracts go to Badji with a suggested answer, and wait for him', async () => {
  const t = threadOf('info@agency6.test') || null;
  // Agency 6 hasn't been written to yet (cap); a reply from a known lead still finds its thread.
  nextDecision = decision({ category: 'question', action: 'escalate', summary: 'Asks for 50% off', escalate_reason: 'They ask for a different price.', reply_text: 'Hi,\n\nLet me check with my co-founder.\n\nBadji' });
  receive({ from: 'info@agency6.test', subject: 'Price', text: 'Could you do half price?', ...(t ? { inReplyTo: t.root_message_id } : {}) });
  await app.outreach.pollInbox();
  const s = (await call(admin, 'GET', '/admin/outreach')).body;
  const held = s.waiting.find((m) => m.status === 'held');
  assert.ok(held);
  assert.ok(outbox.some((m) => /Needs you/.test(m.subject) && /different price/.test(m.text)));
  const before = sent.length;
  await sendAll();
  assert.equal(sent.length, before, 'held until Badji decides');
  await call(admin, 'POST', `/admin/outreach/messages/${held.id}`, { action: 'send', text: 'Hi,\n\nWe can talk about it on a call.\n\nBadji' });
  assert.equal(sent.at(-1).to, 'info@agency6.test');
});

test('partner care: quiet agencies get one nudge by email and in-app note, at most every 14 days; scouting skips known ones', async () => {
  const owner = user('owner@partner.test', 'agency', 'Partner Owner');
  const aid = Number(db.prepare("INSERT INTO ambassadors (code, name, country, kind, user_id) VALUES ('PARTNERX', 'Partner X', 'ZW', 'agency', ?)").run(owner).lastInsertRowid);
  db.prepare("INSERT INTO partner_leads (name, kind, email, stage, ambassador_id) VALUES ('Partner X', 'sending', 'owner@partner.test', 'signed', ?)").run(aid);
  const r = await app.outreach.health();
  const row = r.rows.find((x) => x.code === 'PARTNERX');
  assert.ok(row.issues.some((i) => /none of their au pairs/.test(i)));
  assert.equal(db.prepare('SELECT network_side FROM ambassadors WHERE id = ?').get(aid).network_side, 'sending', '"Works as" filled in from the pipeline');
  assert.deepEqual(r.nudged, ['Partner X']);
  await sendAll();
  assert.equal(sent.at(-1).to, 'owner@partner.test');
  assert.match(sent.at(-1).html, /we-upload-your-au-pairs\.jpg/);
  assert.match(sent.at(-1).html, /as a PairMundo partner agency/);
  assert.ok(db.prepare("SELECT 1 FROM notifications WHERE user_id = ? AND text LIKE '%PARTNERX%'").get(owner), 'in-app note with their code');
  assert.deepEqual((await app.outreach.health()).nudged, [], 'not again within 14 days');
  // A partner agency's question is answered with its numbers in mind.
  nextDecision = decision({ category: 'question', action: 'reply', reply_text: 'Hi,\n\nYes, send me the list.\n\nBadji' });
  receive({ from: 'owner@partner.test', subject: 'Re: list', text: 'Can I send an Excel file?' });
  await app.outreach.pollInbox();
  assert.match(decisions.at(-1).stats, /0 au pairs joined with code PARTNERX/);
  // Regular check-ins: after a nudge, the next email is a check-in, not another push.
  db.prepare("UPDATE ambassadors SET nudge_emailed_at = datetime('now', '-15 days') WHERE id = ?").run(aid);
  db.prepare("UPDATE outreach_threads SET status = 'active', last_reply_at = NULL WHERE ambassador_id = ?").run(aid);
  const again = await app.outreach.health();
  assert.deepEqual(again.checked_in, ['Partner X']);
  await sendAll();
  assert.match(sent.at(-1).subject, /Checking in, Partner X/);
  // An agency that is on track still hears from us: a welcome check-in a week after joining.
  const owner2 = user('owner@steady.test', 'agency', 'Steady Owner');
  db.prepare("INSERT INTO ambassadors (code, name, country, kind, user_id, network_side, created_at) VALUES ('STEADY', 'Steady', 'ZW', 'agency', ?, 'sending', datetime('now', '-8 days'))").run(owner2);
  const r3 = await app.outreach.health();
  assert.ok(r3.checked_in.includes('Steady') || r3.nudged.includes('Steady'));

  const scouted = await app.outreach.scout();
  assert.deepEqual(scouted.added, ['Fresh Agency']);
  assert.equal(lead('hello@fresh.test').source, 'agent-scout');
});

test('the daily summary reaches Badji', async () => {
  const text = await app.outreach.digest();
  assert.match(text, /Sent: /);
  assert.ok(outbox.some((m) => /^\[Mundi\] Today/.test(m.subject)));
});

test('a refused login pauses Mundi; a good mailbox test resumes it and retries the failed email', async () => {
  await call(admin, 'POST', '/admin/outreach/settings', { mode: 'auto' });
  db.prepare("INSERT INTO partner_leads (name, kind, email, stage, country) VALUES ('Login Test Agency', 'sending', 'hi@logintest.test', 'target', 'SE')").run();
  await app.outreach.plan();
  const m = db.prepare("SELECT * FROM outreach_messages WHERE email = 'hi@logintest.test'").get();
  assert.equal(m.status, 'queued');
  db.prepare("UPDATE outreach_messages SET status = 'skipped' WHERE status = 'queued' AND id <> ?").run(m.id);
  const realSend = mailbox.send;
  mailbox.send = async () => { throw new Error('Invalid login: 534-5.7.9 Application-specific password required.'); };
  await app.outreach.sendDue();
  mailbox.send = realSend;
  let s = (await call(admin, 'GET', '/admin/outreach')).body;
  assert.equal(s.mode, 'paused');
  assert.equal(s.mode_before_pause, 'auto');
  assert.equal(db.prepare('SELECT status FROM outreach_messages WHERE id = ?').get(m.id).status, 'failed');
  const t = await call(admin, 'POST', '/admin/outreach/test');
  assert.equal(t.body.resumed, true);
  s = (await call(admin, 'GET', '/admin/outreach')).body;
  assert.equal(s.mode, 'auto', 'back to how it ran before');
  await sendAll();
  assert.ok(sent.some((x) => x.to === 'hi@logintest.test'), 'the failed email went out after all');
});

test('going back to approval in the first week keeps the planned switch to running on its own', async () => {
  const future = new Date(Date.now() + 5 * 86400000).toISOString().slice(0, 10);
  db.prepare("INSERT OR REPLACE INTO outreach_settings (key, value) VALUES ('auto_on', ?)").run(future);
  await call(admin, 'POST', '/admin/outreach/settings', { mode: 'approval' });
  let s = (await call(admin, 'GET', '/admin/outreach')).body;
  assert.equal(s.mode, 'approval');
  assert.equal(s.keep_approval, false);
  db.prepare("UPDATE outreach_settings SET value = '2026-01-01' WHERE key = 'auto_on'").run();
  await call(admin, 'POST', '/admin/outreach/settings', { mode: 'approval' });
  s = (await call(admin, 'GET', '/admin/outreach')).body;
  assert.equal(s.keep_approval, true, 'after the first week it means keep approving');
});

test('bounces: a temporary one is sent again the next day; a permanent one closes the conversation and Mundi finds another address', async () => {
  const { bounceKind } = await import('../server/outreach.js');
  assert.equal(bounceKind('Delivery Status Notification (Delay)', 'will retry'), 'soft');
  assert.equal(bounceKind('Undeliverable', '550 5.1.1 The email account does not exist'), 'hard');
  assert.equal(bounceKind('Mail delivery failed', '452 4.2.2 Mailbox full'), 'soft');
  await call(admin, 'POST', '/admin/outreach/settings', { mode: 'auto' });
  db.prepare("UPDATE outreach_messages SET status = 'skipped' WHERE status IN ('queued', 'draft')").run();
  const lid = Number(db.prepare("INSERT INTO partner_leads (name, kind, email, stage, country, website) VALUES ('Bounce Agency', 'sending', 'old@bounce.test', 'target', 'SE', 'https://www.bounce.test')").run().lastInsertRowid);
  db.prepare("INSERT INTO partner_leads (name, kind, email, stage, country, website) VALUES ('Soft Agency', 'sending', 'full@soft.test', 'target', 'SE', 'soft.test')").run();
  await app.outreach.plan(); await sendAll();
  assert.ok(sent.some((m) => m.to === 'old@bounce.test') && sent.some((m) => m.to === 'full@soft.test'));
  const soft = threadOf('full@soft.test');

  // Temporary: one retry tomorrow, not a follow-up, and the address stays usable.
  receive({ from: 'mailer-daemon@googlemail.com', fromName: 'Mail Delivery Subsystem', subject: 'Delivery Status Notification (Delay)', text: 'Delivery to full@soft.test has been delayed. 452 4.2.2 mailbox full. Will retry.', failedRecipients: 'full@soft.test' });
  // Permanent.
  receive({ from: 'mailer-daemon@googlemail.com', fromName: 'Mail Delivery Subsystem', subject: 'Delivery Status Notification (Failure)', text: "Your message wasn't delivered to old@bounce.test because the address couldn't be found. 550 5.1.1", failedRecipients: 'old@bounce.test' });
  await app.outreach.pollInbox();
  const retry = db.prepare("SELECT * FROM outreach_messages WHERE thread_id = ? AND status = 'queued'").get(soft.id);
  assert.ok(retry && retry.send_after > new Date().toISOString(), 'queued again for tomorrow');
  assert.equal(threadOf('full@soft.test').status, 'active');
  assert.equal(threadOf('old@bounce.test').status, 'bounced');
  assert.ok(db.prepare("SELECT 1 FROM outreach_suppression WHERE value = 'old@bounce.test'").get());

  const researchFor = async (name) => { for (let i = 0; i < 6; i++) { const x = await app.outreach.research(); if (!x || x.lead === name) return x; } return null; };
  // Research: skips the bounced address and a domain that can't receive mail, picks the manager.
  const r = await researchFor('Bounce Agency');
  assert.equal(r.found, 'anna@bounce.test');
  assert.equal(db.prepare('SELECT email FROM partner_leads WHERE id = ?').get(lid).email, 'anna@bounce.test');
  assert.ok(db.prepare("SELECT 1 FROM outreach_messages WHERE email = 'anna@bounce.test' AND kind = 'first'").get(), 'a first email to the new address');

  // That one bounces too: nothing published is left, so it tries common addresses on their own domain.
  await sendAll();
  receive({ from: 'mailer-daemon@googlemail.com', subject: 'Undeliverable: hello', text: '550 5.1.1 user unknown anna@bounce.test', failedRecipients: 'anna@bounce.test' });
  await app.outreach.pollInbox();
  const r2 = await researchFor('Bounce Agency');
  assert.equal(r2.found, 'info@bounce.test');
  // Two more bounces and it hands the lead to Badji with the other ways in.
  await sendAll();
  receive({ from: 'mailer-daemon@googlemail.com', subject: 'Undeliverable', text: '550 user unknown info@bounce.test', failedRecipients: 'info@bounce.test' });
  await app.outreach.pollInbox(); await researchFor('Bounce Agency'); await sendAll();
  receive({ from: 'mailer-daemon@googlemail.com', subject: 'Undeliverable', text: '550 user unknown contact@bounce.test', failedRecipients: 'contact@bounce.test' });
  await app.outreach.pollInbox();
  const last = await researchFor('Bounce Agency');
  assert.equal(last.found, null);
  assert.match(db.prepare('SELECT next_action FROM partner_leads WHERE id = ?').get(lid).next_action, /Couldn't reach by email after 4 addresses\. Try: contact form https:\/\/bounce\.test\/contact; linkedin/);
});

test('pipeline tracking: any reply is "replied"; a booked call moves them to meeting with its time; a cancel moves them back; a sign-up marks them signed', async () => {
  await call(admin, 'POST', '/admin/outreach/settings', { mode: 'auto' });
  db.prepare("UPDATE outreach_messages SET status = 'skipped' WHERE status IN ('queued', 'draft')").run();
  const lid = Number(db.prepare("INSERT INTO partner_leads (name, kind, email, stage, country, website) VALUES ('Omni Test Au Pair', 'sending', 'info@omnitest.test', 'target', 'NA', 'omnitest.test')").run().lastInsertRowid);
  await app.outreach.plan(); await sendAll();
  assert.equal(lead('info@omnitest.test').stage, 'contacted');
  // An objection is still a reply.
  nextDecision = decision({ category: 'objection', action: 'reply', reply_text: 'Hi Prys,\n\nFair point.\n\nBadji', summary: 'Worried about permits' });
  receive({ from: 'info@omnitest.test', fromName: 'Prys Tizora', subject: 'Re: hello', text: 'Hi, Prys Tizora here. What about permits?' });
  await app.outreach.pollInbox();
  assert.equal(lead('info@omnitest.test').stage, 'replied');

  // Booked from a personal Gmail address: matched by the name in their email.
  const booked = { from: 'badji@pairmundo.com', fromName: 'Badji T.', subject: 'Fwd: Appointment booked: 30 min with Badji (Prys Tizora) @ Wed Dec 9, 2026 9:30am - 10am (CET) (Badji T.)',
    text: '30 min with Badji (Prys Tizora)\nWednesday Dec 9, 2026 9:30am – 10am\n\nBooked by\nPrys Tizora\nprys.personal@gmail.com\n\nPowered by Google Calendar appointment scheduling.' };
  receive(booked);
  await app.outreach.pollInbox();
  let l = lead('info@omnitest.test');
  assert.equal(l.stage, 'meeting');
  assert.equal(l.meeting_at, '2026-12-09 09:30');
  assert.match(l.next_action, /Call with Prys Tizora on Wed Dec 9, 2026 9:30am - 10am \(CET\)/);
  assert.equal(threadOf('info@omnitest.test').status, 'meeting');
  assert.ok(db.prepare("SELECT 1 FROM partner_activity WHERE lead_id = ? AND body LIKE '%booked a call%'").get(lid));

  receive({ ...booked, subject: 'Appointment canceled: 30 min with Badji (Prys Tizora) @ Wed Dec 9, 2026 9:30am - 10am (CET)' });
  await app.outreach.pollInbox();
  l = lead('info@omnitest.test');
  assert.equal(l.stage, 'replied');
  assert.match(l.next_action, /canceled the call/);

  // An unknown booker goes to Badji instead of being guessed.
  receive({ ...booked, subject: 'Appointment booked: 30 min with Badji (Nobody Known) @ Thu Dec 10, 2026 2pm - 2:30pm (CET)', text: 'Booked by\nNobody Known\nnobody@gmail.com\n\nPowered by Google Calendar appointment scheduling.' });
  await app.outreach.pollInbox();
  assert.ok(outbox.some((m) => /Which partner is this call with/.test(m.subject)));

  // They sign up as an agency with their work domain: linked and signed, then active once the app says so.
  const owner = user('prys@omnitest.test', 'agency', 'Omni Test Au Pair');
  db.prepare("INSERT INTO ambassadors (code, name, country, kind, user_id, website) VALUES ('OMNITEST', 'Omni Test Au Pair', 'NA', 'agency', ?, 'https://www.omnitest.test')").run(owner);
  await call(admin, 'GET', '/pipeline');
  l = lead('info@omnitest.test');
  assert.equal(l.stage, 'signed');
  assert.ok(l.ambassador_id);
});

test('every agency on PairMundo is in the pipeline: unlinked ones get a record, hand-moved leads get linked, demo and paused ones stay out', async () => {
  const a1 = user('boss@oldtimers.test', 'agency', 'Old Timers Au Pair');
  db.prepare("INSERT INTO ambassadors (code, name, country, kind, user_id, network_side, created_at) VALUES ('OLDTIMERS', 'Old Timers Au Pair', 'SE', 'agency', ?, 'sending', '2026-03-01 10:00:00')").run(a1);
  // Badji moved this lead to signed by hand, but the agency signed up with a Gmail address under a slightly different name.
  db.prepare("INSERT INTO partner_leads (name, email, stage, website) VALUES ('Handmoved Agency AB', 'info@handmoved.test', 'signed', 'handmoved.test')").run();
  const a2 = user('handmoved.owner@gmail.com', 'agency', 'Handmoved');
  db.prepare("INSERT INTO ambassadors (code, name, kind, user_id, website) VALUES ('HANDMOVED', 'Handmoved', 'agency', ?, 'https://handmoved.test')").run(a2);
  db.prepare("INSERT INTO ambassadors (code, name, kind, invite_email) VALUES ('PENDINGINV', 'Pending Invite Agency', 'agency', 'hi@pendinginv.test')").run();
  db.prepare("INSERT INTO ambassadors (code, name, kind, demo) VALUES ('DEMOAG', 'Demo Agency', 'agency', 1)").run();
  db.prepare("INSERT INTO ambassadors (code, name, kind, active) VALUES ('PAUSEDAG', 'Paused Agency', 'agency', 0)").run();
  await call(admin, 'GET', '/pipeline');
  const byCode = (code) => db.prepare('SELECT l.* FROM partner_leads l JOIN ambassadors a ON a.id = l.ambassador_id WHERE a.code = ?').all(code);
  const old = byCode('OLDTIMERS');
  assert.equal(old.length, 1);
  assert.equal(old[0].stage, 'signed');
  assert.equal(old[0].kind, 'sending');
  assert.equal(old[0].signed_at, '2026-03-01 10:00:00');
  assert.equal(old[0].email, 'boss@oldtimers.test');
  assert.equal(byCode('HANDMOVED').length, 1);
  assert.equal(byCode('HANDMOVED')[0].name, 'Handmoved Agency AB');
  assert.equal(db.prepare("SELECT COUNT(*) n FROM partner_leads WHERE name = 'Handmoved'").get().n, 0);
  assert.equal(byCode('PENDINGINV').length, 1);
  assert.equal(byCode('DEMOAG').length, 0);
  assert.equal(byCode('PAUSEDAG').length, 0);
  // No agency without a record, and running it again adds nothing.
  const before = db.prepare('SELECT COUNT(*) n FROM partner_leads').get().n;
  await call(admin, 'GET', '/pipeline');
  assert.equal(db.prepare('SELECT COUNT(*) n FROM partner_leads').get().n, before);
  assert.equal(db.prepare("SELECT COUNT(*) n FROM ambassadors a WHERE a.kind = 'agency' AND a.demo = 0 AND a.active = 1 AND NOT EXISTS (SELECT 1 FROM partner_leads l WHERE l.ambassador_id = a.id)").get().n, 0);
});

test('bookings: an unmatched one is matched later once the partner is in the pipeline; canceling an older slot keeps the newer call', async () => {
  const before = outbox.length;
  const mk = (subject, extra = '') => ({ from: 'badji@pairmundo.com', fromName: 'Badji T.', subject,
    text: `Booked by\nProtest24 Office\ninfo@protest24.test\n${extra}\nPowered by Google Calendar appointment scheduling.` });
  receive(mk('Fwd: Appointment booked: 30 min with Badji (Protest24 Office) @ Fri Nov 27, 2026 12pm - 12:30pm (CET) (Badji T.)'));
  receive(mk('Fwd: Appointment booked: 30 min with Badji (Protest24 Office) @ Tue Dec 1, 2026 12:30pm - 1pm (CET) (Badji T.)'));
  receive(mk('Fwd: Appointment canceled: 30 min with Badji (Protest24 Office) @ Fri Nov 27, 2026 12pm - 12:30pm (CET) (badji@pairmundo.com)'));
  await app.outreach.pollInbox();
  const asks = outbox.slice(before).filter((m) => /Which partner is this call with/.test(m.subject));
  assert.equal(asks.length, 3);
  assert.ok(asks.every((m) => !/\(badji/.test(m.text || m.html || '')));
  // Badji adds them to the pipeline (or they sign up): the next hourly sync matches all three, in order, without asking again.
  db.prepare("INSERT INTO partner_leads (name, email, stage) VALUES ('Protest24', 'info@protest24.test', 'replied')").run();
  app.outreach.retryBookings();
  const l = lead('info@protest24.test');
  assert.equal(l.stage, 'meeting');
  assert.equal(l.meeting_at, '2026-12-01 12:30');
  assert.equal(outbox.length - before, 3);
  assert.equal(db.prepare("SELECT COUNT(*) n FROM outreach_messages WHERE kind = 'booking' AND thread_id IS NULL AND text LIKE '%protest24%'").get().n, 0);
  // An agency that signed up already stays signed when it books a call.
  const owner = user('desk@signedbooker.test', 'agency', 'Signed Booker');
  db.prepare("INSERT INTO ambassadors (code, name, kind, user_id) VALUES ('SIGNEDBK', 'Signed Booker', 'agency', ?)").run(owner);
  await call(admin, 'GET', '/pipeline');
  receive({ from: 'badji@pairmundo.com', subject: 'Appointment booked: 30 min with Badji (Desk) @ Thu Dec 10, 2026 2pm - 2:30pm (CET)', text: 'Booked by\nDesk\ndesk@signedbooker.test\n' });
  await app.outreach.pollInbox();
  const sb = db.prepare("SELECT l.* FROM partner_leads l JOIN ambassadors a ON a.id = l.ambassador_id WHERE a.code = 'SIGNEDBK'").get();
  assert.equal(sb.stage, 'signed');
  assert.equal(outbox.length - before, 3);
});

test('the Meeting count shows only calls still to come; a passed or missed call drops out until it is booked again', async () => {
  const ins = (name, at) => db.prepare("INSERT INTO partner_leads (name, stage, meeting_at) VALUES (?, 'meeting', ?)").run(name, at);
  const was = (await call(admin, 'GET', '/pipeline')).body.counts.meeting;
  ins('Future Call Agency', '2099-01-01 10:00');
  ins('Past Call Agency', '2020-01-01 10:00');
  ins('No Date Agency', null);
  const p = (await call(admin, 'GET', '/pipeline')).body;
  assert.equal(p.counts.meeting, was + 1);
  const list = (await call(admin, 'GET', '/pipeline?stage=meeting')).body.leads.map((l) => l.name);
  assert.ok(list.includes('Future Call Agency'));
  assert.ok(!list.includes('Past Call Agency') && !list.includes('No Date Agency'));
  assert.ok(p.leads.some((l) => l.name === 'Past Call Agency'));
});

test('after a call: Badji logs how it went in a few words, and Mundi plans the next step, moves the stage and drafts the email after the call', async () => {
  await call(admin, 'POST', '/admin/outreach/settings', { mode: 'auto' });
  const seen = [];
  brain.afterMeeting = async (x) => { seen.push(x); return { summary: 'Keen on the Closed Loop; wants the agreement.', pain_point: 'Families going around the agency', stage: 'agreement',
    next_action: 'Send the partner agreement to Prys.', next_action_on: '2099-01-02', tasks: ['Send the partner agreement'],
    email: { subject: 'Thank you for today', text: 'Hi Prys,\n\nThank you for the call.\n\nWarm regards,\nBadji', image: 'closed-loop-for-agencies.jpg' },
    onepager: { headline: 'The Closed Loop for OmniePres', intro: 'Made for you.', points: [{ title: 'No going around you', text: 'Contacts stay hidden.' }], terms: ['3 months free'], next_step: 'Sign the agreement.' } }; };
  const id = Number(db.prepare("INSERT INTO partner_leads (name, email, country, kind, stage, meeting_at, contact_name) VALUES ('Call Test Agency', 'prys@calltest.test', 'ES', 'host', 'meeting', ?, 'Prys')").run(new Date(Date.now() - 86400000).toISOString().slice(0, 10) + ' 09:30').lastInsertRowid);
  const digestBefore = await app.outreach.digest();
  assert.match(digestBefore, /Calls to log[\s\S]*Call Test Agency/);
  assert.equal((await call(admin, 'POST', `/pipeline/leads/${id}/meetings`, { outcome: 'great' })).status, 400, 'notes are needed');
  assert.equal((await call(admin, 'POST', `/pipeline/leads/${id}/meetings`, { outcome: 'maybe', notes: 'x' })).status, 400);
  const r = await call(admin, 'POST', `/pipeline/leads/${id}/meetings`, { outcome: 'great', notes: 'Loves the Closed Loop. Worried families go around them. Wants the agreement this week.' });
  assert.equal(r.status, 201);
  let m;
  for (let i = 0; i < 50; i++) { m = (await call(admin, 'GET', `/pipeline/leads/${id}/meetings`)).body.meetings[0]; if (m.status !== 'planning') break; await new Promise((res) => setTimeout(res, 20)); }
  assert.equal(m.status, 'planned');
  assert.match(seen[0].notes, /Closed Loop/);
  assert.equal(m.plan.next_action, 'Send the partner agreement to Prys.');
  assert.deepEqual(m.plan.tasks, ['Send the partner agreement']);
  assert.ok(m.plan.onepager.startsWith('/partner-summary/'));
  // Even when Mundi runs on its own, the email after a call waits for Badji: it confirms what he said.
  assert.equal(m.email.status, 'draft');
  assert.equal(m.email.kind, 'recap');
  const l = db.prepare('SELECT * FROM partner_leads WHERE id = ?').get(id);
  assert.equal(l.stage, 'agreement');
  assert.equal(l.next_action_on, '2099-01-02');
  assert.equal(l.objection, 'Families going around the agency');
  assert.match(l.notes, /Call \d{4}-\d{2}-\d{2} \(Went great/);
  const acts = db.prepare('SELECT kind, body FROM partner_activity WHERE lead_id = ?').all(id);
  assert.ok(acts.some((a) => a.kind === 'call' && /Loves the Closed Loop/.test(a.body)));
  assert.ok(acts.some((a) => /Planned after the call/.test(a.body)));
  assert.ok(outbox.some((x) => /After your call with Call Test Agency/.test(x.subject)));
  assert.doesNotMatch(await app.outreach.digest() || '', /Call Test Agency \(/, 'a logged call is no longer on the list to log');
  // One tap sends it, signed Badji, with the one-pager under the words.
  const before = sent.length;
  const s = await call(admin, 'POST', `/admin/outreach/messages/${m.email.id}`, { action: 'send', text: 'Hi Prys,\n\nThank you for the call today.\n\nWarm regards,\nBadji' });
  assert.equal(s.body.status, 'sent');
  assert.equal(sent.length, before + 1);
  assert.equal(sent.at(-1).to, 'prys@calltest.test');
  assert.equal(sent.at(-1).subject, 'Thank you for today');
  assert.match(sent.at(-1).html, /partner-summary/);
  delete brain.afterMeeting;
});

test('after a call: a no-show moves them back to replied; without Claude or an email address Mundi still plans and says so; managers only log their own partners', async () => {
  const id = Number(db.prepare("INSERT INTO partner_leads (name, kind, stage, meeting_at) VALUES ('No Show Agency', 'sending', 'meeting', '2020-01-01 09:30')").run().lastInsertRowid);
  const r = await call(admin, 'POST', `/pipeline/leads/${id}/meetings`, { outcome: 'no_show' });
  assert.equal(r.status, 201);
  for (let i = 0; i < 50 && db.prepare('SELECT status FROM partner_meetings WHERE id = ?').get(r.body.id).status === 'planning'; i++) await new Promise((res) => setTimeout(res, 20));
  const v = (await call(admin, 'GET', `/pipeline/leads/${id}/meetings`)).body.meetings[0];
  assert.equal(v.status, 'planned');
  assert.equal(v.email, null);
  assert.match(v.plan.no_email, /no email address/);
  assert.equal(db.prepare('SELECT stage FROM partner_leads WHERE id = ?').get(id).stage, 'replied');
  // A call logged on a partner who was only contacted makes it a meeting on the dashboard.
  const c = Number(db.prepare("INSERT INTO partner_leads (name, kind, stage) VALUES ('Contacted Agency', 'host', 'contacted')").run().lastInsertRowid);
  await call(admin, 'POST', `/pipeline/leads/${c}/meetings`, { outcome: 'later', notes: 'Busy season, call again in February.' });
  for (let i = 0; i < 50 && db.prepare("SELECT 1 FROM partner_meetings WHERE lead_id = ? AND status = 'planning'").get(c); i++) await new Promise((res) => setTimeout(res, 20));
  assert.equal(db.prepare('SELECT stage FROM partner_leads WHERE id = ?').get(c).stage, 'meeting');
  user('pm@test.io', 'partner_manager', 'Pat');
  const pm = await login('pm@test.io');
  assert.equal((await call(pm, 'POST', `/pipeline/leads/${c}/meetings`, { outcome: 'later', notes: 'x' })).status, 403);
});
