import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { openDb } from '../server/db.js';
import { createApp } from '../server/app.js';
import { hashPassword } from '../server/auth.js';
import { parseIcsBusy, meetingIcs, zoned, homeStamp } from '../server/meetings.js';

// Calls with partners held in PairMundo: the booking page, the pipeline moves, the room and the emails, with a
// pretend clock, mailbox, video service and Google Calendar.
let server; let base; let db; let app;
let clock = new Date('2026-12-09T08:00:00Z'); // Wednesday, 09:00 in Stockholm
const outbox = []; const sent = []; const decisions = [];
const mailbox = {
  address: 'badji@getpairmundo.com',
  async send(m) { const messageId = `<m${sent.length + 1}@getpairmundo.com>`; sent.push({ ...m, messageId }); return { messageId }; },
  async fetchNew() { return []; },
  async verify() { return true; },
};
const rooms = [];
const video = { provider: 'daily', async createRoom() { const u = `https://pm.daily.co/r${rooms.length + 1}`; rooms.push(u); return u; }, async joinUrl(room, name) { return `${room}?t=${encodeURIComponent(name)}`; } };
// Badji's Google Calendar: busy on Thursday 10 Dec, 10:00 to 11:00 Stockholm time.
const ICS = ['BEGIN:VCALENDAR', 'BEGIN:VEVENT', 'UID:a', 'DTSTART;TZID=Europe/Stockholm:20261210T100000', 'DTEND;TZID=Europe/Stockholm:20261210T110000', 'SUMMARY:Dentist', 'END:VEVENT', 'END:VCALENDAR'].join('\r\n');
const brain = { ai: true, async handleReply(x) { decisions.push(x); return { category: 'interested', summary: '', action: 'none', reply_text: '', image: 'swipe-match-chat.jpg', resume_on: '', new_contact_email: '', escalate_reason: '', stage: '', onepager: { headline: '', intro: '', points: [], terms: [], next_step: '' }, callsheet: '' }; } };

before(async () => {
  process.env.AUTH_RATE_LIMIT = '1000';
  process.env.PUBLIC_URL = 'https://pairmundo.test';
  process.env.UPLOAD_DIR = mkdtempSync(`${tmpdir()}/meet-`);
  process.env.MEET_BUSY_ICS_URL = 'https://calendar.google.test/basic.ics';
  db = openDb(':memory:');
  app = createApp(db, { mailer: async (m) => { outbox.push(m); }, pusher: async (msgs) => msgs.map(() => ({ status: 'ok' })), moderator: async () => ({ verdict: 'allow', category: 'none', note: '' }),
    outreachMailbox: mailbox, outreachBrain: brain, video, now: () => clock, meetingsFetch: async () => new Response(ICS) });
  await new Promise((r) => { server = app.listen(0, r); });
  base = `http://127.0.0.1:${server.address().port}`;
});
after(() => { server.close(); delete process.env.PUBLIC_URL; delete process.env.MEET_BUSY_ICS_URL; });

const call = async (token, method, path, body) => {
  const res = await fetch(`${base}/api${path}`, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: body ? JSON.stringify(body) : undefined });
  return { status: res.status, body: await res.json().catch(() => null) };
};
const lead = (id) => db.prepare('SELECT * FROM partner_leads WHERE id = ?').get(id);
const newLead = (name, email, stage = 'replied') => {
  const id = Number(db.prepare('INSERT INTO partner_leads (name, email, stage, country) VALUES (?, ?, ?, ?)').run(name, email, stage, 'ES').lastInsertRowid);
  const token = `tok${id}xyz`;
  db.prepare("INSERT INTO outreach_threads (lead_id, email, purpose, token, status) VALUES (?, ?, 'prospect', ?, 'replied')").run(id, email, token);
  return { id, token };
};
const at = (y, mo, d, h, mi = 0) => zoned(y, mo, d, h, mi).toISOString();

test('Google Calendar busy times: single, time-zoned, weekly with exceptions, all-day, cancelled and free', () => {
  const ics = ['BEGIN:VCALENDAR',
    'BEGIN:VEVENT', 'UID:1', 'DTSTART:20261210T080000Z', 'DTEND:20261210T090000Z', 'END:VEVENT',
    'BEGIN:VEVENT', 'UID:2', 'DTSTART;TZID=America/New_York:20261210T090000', 'DURATION:PT30M', 'END:VEVENT',
    'BEGIN:VEVENT', 'UID:3', 'DTSTART;TZID=Europe/Stockholm:20261207T130000', 'DTEND;TZID=Europe/Stockholm:20261207T140000', 'RRULE:FREQ=WEEKLY;BYDAY=MO,WE', 'EXDATE;TZID=Europe/Stockholm:20261209T130000', 'END:VEVENT',
    'BEGIN:VEVENT', 'UID:3', 'RECURRENCE-ID;TZID=Europe/Stockholm:20261214T130000', 'DTSTART;TZID=Europe/Stockholm:20261214T150000', 'DTEND;TZID=Europe/Stockholm:20261214T160000', 'END:VEVENT',
    'BEGIN:VEVENT', 'UID:4', 'DTSTART;VALUE=DATE:20261224', 'DTEND;VALUE=DATE:20261225', 'END:VEVENT',
    'BEGIN:VEVENT', 'UID:5', 'DTSTART:20261211T080000Z', 'DTEND:20261211T090000Z', 'STATUS:CANCELLED', 'END:VEVENT',
    'BEGIN:VEVENT', 'UID:6', 'DTSTART:20261211T100000Z', 'DTEND:20261211T110000Z', 'TRANSP:TRANSPARENT', 'END:VEVENT',
    'END:VCALENDAR'].join('\r\n');
  const busy = parseIcsBusy(ics, Date.parse('2026-12-01T00:00:00Z'), Date.parse('2026-12-31T00:00:00Z'));
  const starts = busy.map((b) => new Date(b.start).toISOString()).sort();
  assert.ok(starts.includes('2026-12-10T08:00:00.000Z'));
  assert.ok(starts.includes('2026-12-10T14:00:00.000Z'), 'New York 9:00 is 14:00 UTC');
  assert.ok(starts.includes(at(2026, 12, 7, 13)), 'the weekly meeting on Monday');
  assert.ok(!starts.includes(at(2026, 12, 9, 13)), 'the Wednesday taken out with EXDATE');
  assert.ok(starts.includes(at(2026, 12, 16, 13)), 'it repeats the week after');
  assert.ok(!starts.includes(at(2026, 12, 14, 13)) && starts.includes(at(2026, 12, 14, 15)), 'a moved occurrence is at its new time');
  assert.ok(starts.includes(at(2026, 12, 24, 0)), 'all-day events block the day');
  assert.ok(!starts.includes('2026-12-11T08:00:00.000Z') && !starts.includes('2026-12-11T10:00:00.000Z'), 'cancelled and free events don\'t block');
});

test('the invite file has the room link and the right time', () => {
  const ics = meetingIcs({ m: { code: 'abc', starts_at: '2026-12-10T09:30:00.000Z', minutes: 15, name: 'Ana', email: 'ana@x.test', org: 'Agency' }, roomUrl: 'https://pairmundo.test/meet/abc', organizer: 'badji@getpairmundo.com' });
  assert.match(ics, /DTSTART:20261210T093000Z/);
  assert.match(ics, /DTEND:20261210T094500Z/);
  assert.match(ics, /LOCATION:https:\/\/pairmundo\.test\/meet\/abc/);
  assert.match(ics, /ATTENDEE;CN=Ana/);
  assert.equal(homeStamp(new Date('2026-12-10T09:30:00Z')), '2026-12-10 10:30');
});

test('Mundi links the partner\'s own booking page on PairMundo instead of Google', async () => {
  assert.equal(app.outreach.calendar({ token: 'abc' }), 'https://pairmundo.test/meet/book/abc');
  const page = await fetch(`${base}/meet/book/nope`);
  assert.equal(page.status, 404);
});

test('booking a free time moves the partner to Meeting, emails both sides an invite, and blocks the slot', async () => {
  const { id, token } = newLead('Agencia Sol', 'ana@sol.test');
  const page = await (await fetch(`${base}/meet/book/${token}`)).text();
  assert.match(page, /Book a 15-minute call with Badji/);
  assert.match(page, /Agencia Sol/);
  const { body: free } = await call(null, 'GET', '/meet/slots');
  assert.ok(!free.slots.includes(at(2026, 12, 9, 10)), 'within 4 hours: not offered');
  assert.ok(free.slots.includes(at(2026, 12, 9, 14)));
  assert.ok(!free.slots.includes(at(2026, 12, 10, 10)) && !free.slots.includes(at(2026, 12, 10, 10, 30)), 'busy in Google Calendar');
  assert.ok(free.slots.includes(at(2026, 12, 10, 11)));
  assert.ok(!free.slots.some((s) => new Date(s).getUTCDay() === 6), 'no weekends');
  assert.ok(!free.slots.includes(at(2026, 12, 9, 17)), 'not after 17:00');

  const r = await call(null, 'POST', '/meet/book', { token, start: at(2026, 12, 10, 11), tz: 'Europe/Madrid', name: 'Ana Ruiz', email: 'ana@sol.test', org: 'Agencia Sol', topic: 'Pricing' });
  assert.equal(r.status, 201);
  const l = lead(id);
  assert.equal(l.stage, 'meeting');
  assert.equal(l.meeting_at, '2026-12-10 11:00');
  const toAna = sent.find((m) => m.to === 'ana@sol.test');
  assert.ok(toAna.icalEvent && /meet\//.test(toAna.icalEvent.content), 'a calendar invite');
  assert.match(toAna.text, /pairmundo\.test\/meet\/\w+/);
  assert.match(toAna.html, /meet-in-pairmundo\.jpg/, 'a picture of the room in the email');
  assert.match(toAna.text, /Badji/);
  assert.ok(outbox.some((m) => /Booked: Agencia Sol/.test(m.subject) && m.attachments?.[0]?.content.includes('BEGIN:VCALENDAR')), 'Badji gets the invite');
  assert.ok(db.prepare("SELECT 1 FROM partner_activity WHERE lead_id = ? AND kind = 'meeting'").get(id), 'in the history');
  const again = await call(null, 'POST', '/meet/book', { token, start: at(2026, 12, 10, 11), tz: 'Europe/Madrid', name: 'Someone', email: 'x@other.test' });
  assert.equal(again.status, 409);
  assert.ok(!(await call(null, 'GET', '/meet/slots')).body.slots.includes(at(2026, 12, 10, 11)));
});

test('the room opens 15 minutes before, runs in the page, and the host gets in any time', async () => {
  const m = db.prepare("SELECT * FROM partner_meetings WHERE email = 'ana@sol.test'").get();
  const page = await (await fetch(`${base}/meet/${m.code}`)).text();
  assert.match(page, /Your call with Badji/);
  assert.equal((await call(null, 'POST', `/meet/${m.code}/join`, { name: 'Ana' })).status, 425);
  db.prepare("INSERT INTO users (email, password_hash, role, name, email_verified) VALUES ('boss@pm.test', ?, 'admin', 'Badji', 1)").run(hashPassword('password123'));
  const admin = (await call(null, 'POST', '/auth/login', { email: 'boss@pm.test', password: 'password123' })).body.token;
  const early = await call(admin, 'POST', `/meet/${m.code}/join`, {});
  assert.equal(early.status, 200, 'the host can test the room the day before');
  assert.equal(early.body.embed, true);
  assert.match(early.body.url, /^https:\/\/pm\.daily\.co\/r1\?t=Badji/);
  clock = new Date(Date.parse(m.starts_at) - 10 * 60000);
  const guest = await call(null, 'POST', `/meet/${m.code}/join`, { name: 'Ana' });
  assert.equal(guest.status, 200);
  assert.match(guest.body.url, /r2\?t=Ana/, 'a fresh room: the one from the day before has expired');
  const host = await call(admin, 'POST', `/meet/${m.code}/join`, {});
  assert.match(host.body.url, /r2\?t=Badji/, 'both in the same room');
  const calls = await call(admin, 'GET', `/pipeline/leads/${m.lead_id}/meetings`);
  assert.equal(calls.body.meetings[0].upcoming, true);
  assert.match(calls.body.book_link, /\/meet\/book\/tok/);
  clock = new Date('2026-12-09T08:00:00Z');
});

test('a partner moves the call with their link, then cancels it, and the pipeline follows', async () => {
  const m = db.prepare("SELECT * FROM partner_meetings WHERE email = 'ana@sol.test'").get();
  const bad = await call(null, 'POST', `/meet/${m.code}/cancel`, { m: 'wrong' });
  assert.equal(bad.status, 403);
  const page = await (await fetch(`${base}/meet/${m.code}?m=${m.manage}`)).text();
  assert.match(page, /Pick a new time/);
  const moved = await call(null, 'POST', '/meet/book', { token: 'tok1xyz', start: at(2026, 12, 11, 9), tz: 'Europe/Madrid', name: 'Ana Ruiz', email: 'ana@sol.test', change: { code: m.code, m: m.manage } });
  assert.equal(moved.status, 201);
  assert.equal(moved.body.room, `/meet/${m.code}`, 'the same room link');
  assert.equal(lead(m.lead_id).meeting_at, '2026-12-11 09:00');
  assert.equal(lead(m.lead_id).stage, 'meeting');
  assert.ok(sent.some((s) => /New time for our call/.test(s.subject)));
  const c = await call(null, 'POST', `/meet/${m.code}/cancel`, { m: m.manage });
  assert.equal(c.status, 200);
  assert.equal(lead(m.lead_id).stage, 'replied');
  assert.equal(lead(m.lead_id).meeting_at, null);
  assert.ok(outbox.some((x) => /Canceled: /.test(x.subject) && /METHOD:CANCEL/.test(x.attachments[0].content)));
  assert.equal((await call(null, 'POST', `/meet/${m.code}/join`, {})).status, 410);
});

test('a lead without a conversation gets its own booking link; reminders go an hour before', async () => {
  const id = Number(db.prepare("INSERT INTO partner_leads (name, email, stage) VALUES ('Nordic Nannies', 'hej@nordic.test', 'contacted')").run().lastInsertRowid);
  const link = app.meetings.bookLink(lead(id));
  const token = link.split('/').pop();
  const r = await call(null, 'POST', '/meet/book', { token, start: at(2026, 12, 14, 9), tz: 'Europe/Stockholm', name: 'Eva', email: 'eva@nordic.test' });
  assert.equal(r.status, 201);
  assert.equal(lead(id).stage, 'meeting');
  const before = sent.length;
  clock = new Date(Date.parse(at(2026, 12, 14, 8, 15)));
  await app.runMeetings();
  await app.runMeetings();
  const reminders = sent.slice(before).filter((m) => m.to === 'eva@nordic.test');
  assert.equal(reminders.length, 1, 'once');
  assert.match(reminders[0].text, /meet\//);
  clock = new Date('2026-12-09T08:00:00Z');
});

test('the admin can change the call hours, and a partner that isn\'t in the pipeline still books', async () => {
  const admin = (await call(null, 'POST', '/auth/login', { email: 'boss@pm.test', password: 'password123' })).body.token;
  const s = await call(admin, 'POST', '/admin/meet', { days: [1, 2, 3, 4, 5], from: '13:00', to: '15:00' });
  assert.equal(s.status, 200);
  assert.ok(s.body.next_free.every((x) => { const h = new Date(x).toLocaleString('en-GB', { timeZone: 'Europe/Stockholm', hour: '2-digit', hourCycle: 'h23' }); return h >= '13' && h < '15'; }));
  const r = await call(null, 'POST', '/meet/book', { start: s.body.next_free[0], tz: 'Europe/Stockholm', name: 'New Person', email: 'new@unknown.test', org: 'Unknown Org' });
  assert.equal(r.status, 201);
  assert.ok(sent.some((m) => m.to === 'new@unknown.test' && !/Unsubscribe/.test(m.text)), 'no unsubscribe line without a conversation');
  assert.equal((await call(admin, 'POST', '/admin/meet', { from: '15:00', to: '13:00' })).status, 400);
});
