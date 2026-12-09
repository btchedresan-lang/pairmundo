// Calls with agencies and partners, held inside PairMundo instead of Google Meet.
//
//   Booking page   /meet/book/<token>   Partners pick a time from Badji's free slots (his call hours, minus calls already
//                                       booked and, when its secret iCal address is set, the busy times in his Google
//                                       Calendar). The token in Mundi's link says which partner it is, so the pipeline
//                                       moves to Meeting at once, without reading Google's emails.
//   Meeting room   /meet/<code>         A video call in the browser, no account or download. With DAILY_API_KEY the call
//                                       runs inside the page; without it, it opens a Jitsi room in a new tab.
//   Admin          the partner's page   Join the call, copy their booking link, or start a call now.
//
// Both sides get a calendar invite (.ics) with the room link, the partner gets a reminder an hour before, and a cancel
// or a new time moves the pipeline the same way a Google booking did.
import { randomBytes, timingSafeEqual } from 'node:crypto';
import { letter } from './outreach-mail.js';

export const HOME_TZ = 'Europe/Stockholm';
/** The call itself, and the space each booking holds in Badji's day. */
export const MEET_MINUTES = 15;
export const SLOT_STEP = 30;
const NOTICE_HOURS = 4;
const HORIZON_DAYS = 21;
/** The room opens this long before the call and stays open this long after it ends. */
const EARLY_MIN = 15;
const LATE_MIN = 60;
const REMIND_MIN = 60;
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
export const DEFAULT_HOURS = { days: [1, 2, 3, 4, 5], from: '09:00', to: '17:00' };

const esc = (x) => String(x ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const code = (n = 12) => randomBytes(n).toString('base64url');
const validEmail = (e) => /^[^@\s<>"]+@[^@\s<>"]+\.[a-z]{2,}$/i.test(String(e || ''));
const same = (a, b) => { const x = Buffer.from(String(a || '')); const y = Buffer.from(String(b || '')); return x.length === y.length && x.length > 0 && timingSafeEqual(x, y); };

// ---------- time zones ----------
const fmtCache = new Map();
const fmt = (tz) => {
  if (!fmtCache.has(tz)) fmtCache.set(tz, new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', weekday: 'short' }));
  return fmtCache.get(tz);
};
const validTz = (tz) => { try { fmt(tz); return true; } catch { return false; } };
/** The wall clock in a time zone: { y, mo, d, h, mi, s, wd }. */
export const wall = (date, tz = HOME_TZ) => {
  const p = Object.fromEntries(fmt(tz).formatToParts(date).map((x) => [x.type, x.value]));
  return { y: +p.year, mo: +p.month, d: +p.day, h: +p.hour % 24, mi: +p.minute, s: +p.second, wd: DAYS.indexOf(p.weekday) };
};
const offsetMs = (date, tz) => { const w = wall(date, tz); return Date.UTC(w.y, w.mo - 1, w.d, w.h, w.mi, w.s) - Math.floor(date.getTime() / 1000) * 1000; };
/** The moment a wall-clock time happens in a time zone. */
export const zoned = (y, mo, d, h = 0, mi = 0, tz = HOME_TZ) => {
  const guess = Date.UTC(y, mo - 1, d, h, mi);
  let t = guess - offsetMs(new Date(guess), tz);
  t = guess - offsetMs(new Date(t), tz);
  return new Date(t);
};
/** "YYYY-MM-DD HH:MM" in Stockholm time: how the pipeline writes meeting times. */
export const homeStamp = (date) => { const w = wall(date); const p = (n) => String(n).padStart(2, '0'); return `${w.y}-${p(w.mo)}-${p(w.d)} ${p(w.h)}:${p(w.mi)}`; };
const fromHomeStamp = (s) => { const m = String(s || '').match(/^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})/); return m ? zoned(+m[1], +m[2], +m[3], +m[4], +m[5]) : null; };
/** "Thu 10 Dec, 10:00" in a time zone. */
export const label = (date, tz = HOME_TZ) => new Intl.DateTimeFormat('en-GB', { timeZone: tz, weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(date).replace(' at ', ', ');
const tzName = (tz) => tz.split('/').pop().replace(/_/g, ' ');

// ---------- Google Calendar's busy times (its secret iCal address) ----------
const WD = { SU: 0, MO: 1, TU: 2, WE: 3, TH: 4, FR: 5, SA: 6 };
/** Busy intervals [{ start, end }] (ms) between from and to, from an iCalendar file: single events, daily and weekly
 *  repeats (with BYDAY, COUNT, UNTIL, INTERVAL, EXDATE and moved occurrences), monthly and yearly on the same date.
 *  Cancelled and "free" events are left out. */
export function parseIcsBusy(text, from, to) {
  const lines = String(text || '').replace(/\r?\n[ \t]/g, '').split(/\r?\n/);
  const events = []; let ev = null;
  for (const line of lines) {
    if (line === 'BEGIN:VEVENT') { ev = []; continue; }
    if (line === 'END:VEVENT') { if (ev) events.push(ev); ev = null; continue; }
    if (!ev) continue;
    const i = line.indexOf(':'); if (i < 0) continue;
    const [name, ...params] = line.slice(0, i).split(';');
    ev.push({ name: name.toUpperCase(), params: Object.fromEntries(params.map((p) => p.split('=')).map(([k, v]) => [k.toUpperCase(), (v || '').replace(/^"|"$/g, '')])), value: line.slice(i + 1).trim() });
  }
  const dt = (p) => {
    const m = p.value.match(/^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})?(Z)?)?/);
    if (!m) return null;
    const allDay = !m[4] || p.params.VALUE === 'DATE';
    const tz = m[7] ? 'UTC' : validTz(p.params.TZID || '') ? p.params.TZID : HOME_TZ;
    const w = { y: +m[1], mo: +m[2], d: +m[3], h: allDay ? 0 : +m[4], mi: allDay ? 0 : +m[5] };
    return { w, tz, allDay, at: zoned(w.y, w.mo, w.d, w.h, w.mi, tz).getTime() };
  };
  const dur = (v) => { const m = String(v || '').match(/^P(?:(\d+)W)?(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/); return m ? ((+m[1] || 0) * 7 * 86400 + (+m[2] || 0) * 86400 + (+m[3] || 0) * 3600 + (+m[4] || 0) * 60 + (+m[5] || 0)) * 1000 : 0; };
  const prop = (e, n) => e.find((p) => p.name === n);
  // Occurrences moved or cancelled one at a time come as their own events with a RECURRENCE-ID.
  const moved = new Map();
  for (const e of events) { const r = prop(e, 'RECURRENCE-ID'); const uid = prop(e, 'UID')?.value; if (r && uid) { const x = dt(r); if (x) (moved.get(uid) || moved.set(uid, new Set()).get(uid)).add(x.at); } }
  const out = [];
  const add = (s, len) => { if (s < to && s + len > from) out.push({ start: s, end: s + len }); };
  for (const e of events) {
    if (/^CANCELLED$/i.test(prop(e, 'STATUS')?.value || '') || /^TRANSPARENT$/i.test(prop(e, 'TRANSP')?.value || '')) continue;
    const start = prop(e, 'DTSTART') && dt(prop(e, 'DTSTART'));
    if (!start) continue;
    const endP = prop(e, 'DTEND') && dt(prop(e, 'DTEND'));
    const len = Math.max(endP ? endP.at - start.at : prop(e, 'DURATION') ? dur(prop(e, 'DURATION').value) : start.allDay ? 86400000 : 0, 0);
    const rule = prop(e, 'RRULE')?.value;
    if (!rule || prop(e, 'RECURRENCE-ID')) { add(start.at, len); continue; }
    const r = Object.fromEntries(rule.split(';').map((x) => x.split('=')).map(([k, v]) => [k.toUpperCase(), v]));
    const skip = new Set(moved.get(prop(e, 'UID')?.value) || []);
    for (const x of e.filter((p) => p.name === 'EXDATE')) for (const v of x.value.split(',')) { const d = dt({ value: v, params: x.params }); if (d) skip.add(d.at); }
    const until = r.UNTIL ? dt({ value: r.UNTIL, params: {} })?.at ?? Infinity : Infinity;
    const count = r.COUNT ? +r.COUNT : Infinity;
    const every = Math.max(+r.INTERVAL || 1, 1);
    const byDay = (r.BYDAY || '').split(',').map((x) => WD[x.slice(-2)]).filter((x) => x != null);
    const base = Date.UTC(start.w.y, start.w.mo - 1, start.w.d);
    const at = (dayMs) => { const d = new Date(dayMs); return zoned(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate(), start.w.h, start.w.mi, start.tz).getTime(); };
    let n = 0;
    const emit = (t) => { n++; if (t > until || n > count) return false; if (!skip.has(t)) add(t, len); return t < to; };
    if (r.FREQ === 'DAILY' || (r.FREQ === 'WEEKLY')) {
      const days = r.FREQ === 'WEEKLY' ? (byDay.length ? byDay : [new Date(base).getUTCDay()]) : null;
      const weekStart = base - new Date(base).getUTCDay() * 86400000;
      for (let k = 0; k < 3000; k++) {
        if (r.FREQ === 'DAILY') { if (!emit(at(base + k * every * 86400000))) break; continue; }
        let go = true;
        for (const wd of [...days].sort()) {
          const dayMs = weekStart + k * every * 7 * 86400000 + wd * 86400000;
          if (dayMs < base) continue;
          if (!emit(at(dayMs))) { go = false; break; }
        }
        if (!go) break;
      }
    } else if (r.FREQ === 'MONTHLY' || r.FREQ === 'YEARLY') {
      if (r.BYDAY || r.BYSETPOS) { add(start.at, len); continue; } // "second Tuesday" style repeats: only the first one
      for (let k = 0; k < 600; k++) {
        const m = r.FREQ === 'MONTHLY' ? start.w.mo - 1 + k * every : start.w.mo - 1;
        const y = r.FREQ === 'MONTHLY' ? start.w.y + Math.floor(m / 12) : start.w.y + k * every;
        const dayMs = Date.UTC(y, ((m % 12) + 12) % 12, start.w.d);
        if (new Date(dayMs).getUTCDate() !== start.w.d) continue; // the 31st in a short month
        if (!emit(at(dayMs))) break;
      }
    } else add(start.at, len);
  }
  return out;
}

// ---------- calendar invites ----------
const icsDate = (d) => new Date(d).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
const icsText = (s) => String(s ?? '').replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
const fold = (line) => { const out = []; let s = line; while (s.length > 74) { out.push(s.slice(0, 74)); s = ` ${s.slice(74)}`; } out.push(s); return out.join('\r\n'); };
export function meetingIcs({ m, roomUrl, organizer, method = 'REQUEST', host = 'pairmundo.com' }) {
  const start = new Date(m.starts_at);
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//PairMundo//Partner calls//EN', 'CALSCALE:GREGORIAN', `METHOD:${method}`, 'BEGIN:VEVENT',
    `UID:meet-${m.code}@${host}`, `SEQUENCE:${m.sequence || 0}`, `DTSTAMP:${icsDate(Date.now())}`, `DTSTART:${icsDate(start)}`, `DTEND:${icsDate(start.getTime() + m.minutes * 60000)}`,
    `SUMMARY:${icsText(`PairMundo call: ${m.org || m.name || 'partner'} and Badji`)}`,
    `DESCRIPTION:${icsText(`Join the video call on PairMundo (in your browser, no download or account): ${roomUrl}`)}`,
    `LOCATION:${icsText(roomUrl)}`, `URL:${roomUrl}`,
    ...(organizer ? [`ORGANIZER;CN=Badji (PairMundo):mailto:${organizer}`] : []),
    ...[m.email && [m.name || m.email, m.email]].filter(Boolean).map(([n, e]) => `ATTENDEE;CN=${icsText(n)};ROLE=REQ-PARTICIPANT;PARTSTAT=ACCEPTED;RSVP=FALSE:mailto:${e}`),
    `STATUS:${method === 'CANCEL' ? 'CANCELLED' : 'CONFIRMED'}`,
    'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:PairMundo call', 'TRIGGER:-PT10M', 'END:VALARM', 'END:VEVENT', 'END:VCALENDAR'];
  return `${lines.map(fold).join('\r\n')}\r\n`;
}

export function ensureMeetingSchema(db) {
  db.exec(`
CREATE TABLE IF NOT EXISTS partner_meetings (
  id INTEGER PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,              -- the room: /meet/<code>
  manage TEXT NOT NULL UNIQUE,            -- the partner's own key to move or cancel it
  lead_id INTEGER REFERENCES partner_leads(id) ON DELETE SET NULL,
  thread_id INTEGER REFERENCES outreach_threads(id) ON DELETE SET NULL,
  name TEXT, email TEXT COLLATE NOCASE, org TEXT, topic TEXT, tz TEXT,
  starts_at TEXT NOT NULL,                -- ISO, UTC
  minutes INTEGER NOT NULL DEFAULT 15,
  status TEXT NOT NULL DEFAULT 'booked',  -- booked | canceled
  sequence INTEGER NOT NULL DEFAULT 0,
  room_url TEXT, reminded_at TEXT, joined_at TEXT, host_joined_at TEXT, -- ISO times
  created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE INDEX IF NOT EXISTS partner_meetings_start ON partner_meetings(status, starts_at);
CREATE INDEX IF NOT EXISTS partner_meetings_lead ON partner_meetings(lead_id);
`);
  // The partner's own booking link, for leads Mundi isn't writing to (the admin copies it from their page).
  if (!db.prepare('PRAGMA table_info(partner_leads)').all().some((c) => c.name === 'book_token')) {
    db.exec('ALTER TABLE partner_leads ADD COLUMN book_token TEXT');
    db.exec('CREATE UNIQUE INDEX IF NOT EXISTS partner_leads_book_token ON partner_leads(book_token)');
  }
}

/**
 * Mounts the booking page, the meeting room and their API. outreach is mountOutreach()'s result (settings, the
 * mailbox, and the pipeline moves a booking makes). Returns { tick } for the scheduler: reminders an hour before.
 */
export function mountMeetings(app, api, { db, wrap, requireRole, HttpError, str, normEmail, mailer, publicBase, video, outreach, now = () => new Date(), fetchImpl = fetch }) {
  ensureMeetingSchema(db);
  const bad = (msg) => new HttpError(400, msg);
  const notFound = () => new HttpError(404, 'Not found.');
  const staff = requireRole('admin', 'partner_manager');
  const isStaff = (u) => !!u && ['admin', 'partner_manager'].includes(u.role);
  const { get, set } = outreach;

  // ---------- settings ----------
  const hours = () => { try { return { ...DEFAULT_HOURS, ...JSON.parse(get('meet_hours') || '{}') }; } catch { return DEFAULT_HOURS; } };
  const inApp = () => get('meet_in_app') !== '0';
  let busyCache = { url: null, at: 0, list: [], error: null };
  const calendarBusy = async (from, to) => {
    const url = get('meet_busy_ics') || process.env.MEET_BUSY_ICS_URL;
    if (!url) return [];
    if (busyCache.url !== url || Date.now() - busyCache.at > 10 * 60 * 1000) {
      try {
        const res = await fetchImpl(url, { signal: AbortSignal.timeout(8000) });
        if (!res.ok) throw new Error(`status ${res.status}`);
        busyCache = { url, at: Date.now(), list: parseIcsBusy(await res.text(), from - 86400000, from + (HORIZON_DAYS + 2) * 86400000), error: null };
      } catch (e) { busyCache = { ...busyCache, url, at: Date.now(), error: e.message }; }
    }
    return busyCache.list.filter((b) => b.start < to && b.end > from);
  };

  // ---------- free slots ----------
  const booked = () => db.prepare("SELECT * FROM partner_meetings WHERE status = 'booked' AND starts_at >= ?").all(new Date(now().getTime() - 86400000).toISOString());
  const slots = async ({ except = null } = {}) => {
    const t0 = now().getTime();
    const from = t0 + NOTICE_HOURS * 3600000; const to = t0 + HORIZON_DAYS * 86400000;
    const busy = [
      ...booked().filter((m) => m.id !== except).map((m) => ({ start: Date.parse(m.starts_at), end: Date.parse(m.starts_at) + SLOT_STEP * 60000 })),
      // Calls booked another way (Google's page, or typed in by hand) that the pipeline knows about.
      ...db.prepare("SELECT meeting_at FROM partner_leads WHERE stage = 'meeting' AND meeting_at IS NOT NULL").all()
        .map((l) => fromHomeStamp(l.meeting_at)).filter(Boolean).map((d) => ({ start: d.getTime(), end: d.getTime() + SLOT_STEP * 60000 })),
      ...(await calendarBusy(from, to)),
    ];
    const h = hours();
    const [fh, fm] = h.from.split(':').map(Number); const [th, tm] = h.to.split(':').map(Number);
    const out = [];
    const today = wall(new Date(t0));
    for (let k = 0; k <= HORIZON_DAYS; k++) {
      const d = new Date(Date.UTC(today.y, today.mo - 1, today.d + k));
      if (!h.days.includes(d.getUTCDay())) continue;
      for (let mins = fh * 60 + fm; mins + MEET_MINUTES <= th * 60 + tm; mins += SLOT_STEP) {
        const s = zoned(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate(), Math.floor(mins / 60), mins % 60).getTime();
        const e = s + SLOT_STEP * 60000;
        if (s < from || s > to) continue;
        if (busy.some((b) => b.start < e && b.end > s)) continue;
        out.push(new Date(s).toISOString());
      }
    }
    return out;
  };

  // ---------- who a booking is for ----------
  /** A booking token is a thread's (from Mundi's emails) or a lead's own (copied from the admin). */
  const byToken = (token) => {
    if (!token) return {};
    const t = db.prepare('SELECT * FROM outreach_threads WHERE token = ?').get(String(token));
    if (t) return { thread: t, lead: t.lead_id ? db.prepare('SELECT * FROM partner_leads WHERE id = ?').get(t.lead_id) : null, agency: t.ambassador_id ? db.prepare('SELECT * FROM ambassadors WHERE id = ?').get(t.ambassador_id) : null };
    const lead = db.prepare('SELECT * FROM partner_leads WHERE book_token = ?').get(String(token));
    return lead ? { lead } : {};
  };
  const bookLink = (lead) => {
    let tok = lead.book_token;
    if (!tok) { tok = `p${code(9)}`; db.prepare('UPDATE partner_leads SET book_token = ? WHERE id = ?').run(tok, lead.id); }
    return `${publicBase()}/meet/book/${tok}`;
  };
  const roomLink = (m) => `${publicBase()}/meet/${m.code}`;
  const manageLink = (m) => `${roomLink(m)}?m=${m.manage}`;
  const getMeeting = (c) => db.prepare('SELECT * FROM partner_meetings WHERE code = ?').get(String(c || ''));

  // ---------- emails ----------
  const mailbox = () => outreach.mailbox;
  const icsFor = (m, method = 'REQUEST') => meetingIcs({ m, roomUrl: roomLink(m), organizer: mailbox()?.address || outreach.notifyTo(), method, host: new URL(publicBase()).host });
  const logOut = (m, subject, text) => {
    if (!m.thread_id) return;
    db.prepare(`INSERT INTO outreach_messages (thread_id, direction, kind, status, email, subject, text, sent_at) VALUES (?, 'out', 'booking', 'sent', ?, ?, ?, ?)`)
      .run(m.thread_id, m.email, subject, text, now().toISOString());
  };
  const unsub = (m) => {
    const t = m.thread_id && db.prepare('SELECT token FROM outreach_threads WHERE id = ?').get(m.thread_id);
    return t ? `${publicBase()}/api/outreach/unsubscribe/${t.token}` : null;
  };
  /** A personal letter from Badji's mailbox (the room picture under the words, his signature), with the invite. */
  const toPartner = async (m, subject, body, method = 'REQUEST') => {
    if (!m.email) return;
    const mail = letter({ subject, body, base: publicBase(), mailbox: mailbox()?.address, org: m.org || 'your organisation', partner: true, unsubscribeUrl: unsub(m),
      image: { src: '/media/email/meet-in-pairmundo.jpg', alt: 'Your call with Badji happens in PairMundo: in your browser, no download', link: roomLink(m), caption: 'Open the meeting room' } });
    const ics = icsFor(m, method);
    try {
      if (mailbox()) await mailbox().send({ to: m.email, ...mail, icalEvent: { method, filename: 'invite.ics', content: ics } });
      else await mailer({ to: m.email, subject: mail.subject, text: mail.text, html: mail.html, fromName: 'Badji from PairMundo', replyTo: outreach.notifyTo(), attachments: [{ filename: 'invite.ics', content: ics }] });
      logOut(m, subject, mail.text);
    } catch (e) { outreach.event('error', `The call email to ${m.email} failed: ${e.message}`); }
  };
  /** Badji's copy, so the call sits in his own calendar too. */
  const toBadji = (m, subject, text, method = 'REQUEST') => Promise.resolve(mailer({ to: outreach.notifyTo(), subject, text: `${text}\n\nJoin: ${roomLink(m)}\nPartner page: ${publicBase()}/#/pipeline/lead/${m.lead_id || ''}`,
    attachments: [{ filename: method === 'CANCEL' ? 'cancel.ics' : 'invite.ics', content: icsFor(m, method) }] })).catch((e) => console.error('Meeting email failed:', e.message));

  const greet = (m) => `Hi ${(m.name || '').split(' ')[0] || 'there'},`;
  const confirm = async (m, moved = false) => {
    const tz = m.tz || HOME_TZ;
    const when = `${label(new Date(m.starts_at), tz)} (${tzName(tz)} time)`;
    await toPartner(m, moved ? `New time for our call: ${when}` : `Our call on ${label(new Date(m.starts_at), tz)}`,
      [greet(m), `${moved ? 'Our call is moved to' : 'Thank you for booking a call. See you on'} ${when}, for ${m.minutes} minutes.`,
        `It happens on PairMundo, in your browser: no download and no account. Open this link a few minutes before: ${roomLink(m)}`,
        `The invite is attached, so it's in your calendar. If the time stops working, you can pick another one or cancel here: ${manageLink(m)}`,
        'Warm regards,\nBadji'].join('\n\n'));
    toBadji(m, `📅 ${moved ? 'Moved' : 'Booked'}: ${m.org || m.name} on ${label(new Date(m.starts_at))}`,
      `${m.name || 'Someone'} (${m.email || 'no email'})${m.org ? ` from ${m.org}` : ''} ${moved ? 'moved the call to' : 'booked a call for'} ${label(new Date(m.starts_at))} (Stockholm time).${m.topic ? `\n\nThey'd like to cover: ${m.topic}` : ''}`);
  };

  // ---------- the pipeline ----------
  /** Moves the pipeline the way a Google booking did: Meeting, with the time, the call in the history and Mundi's cold emails stopped. */
  const toPipeline = (m, canceled = false, at = m.starts_at) => {
    const thread = m.thread_id ? db.prepare('SELECT * FROM outreach_threads WHERE id = ?').get(m.thread_id) : null;
    outreach.applyBooking({ canceled, name: m.name || '', email: m.email || '', guests: [], at: homeStamp(new Date(at)), label: `${label(new Date(at))} on PairMundo` }, thread);
  };
  /** The thread a booking belongs to: the token's, else matched by the booker's email, domain or name, else none. */
  const threadFor = ({ thread, lead }, b) => thread || (lead ? outreach.threadForLead(lead, b.email) : outreach.bookingThread({ name: b.name, email: b.email, guests: [], at: null, label: '' }));

  const create = async ({ startIso, name, email, org, topic, tz, who = {}, createdBy = null, notify = true }) => {
    const t = threadFor(who, { name, email });
    const leadId = who.lead?.id ?? t?.lead_id ?? null;
    const r = db.prepare(`INSERT INTO partner_meetings (code, manage, lead_id, thread_id, name, email, org, topic, tz, starts_at, minutes, created_by) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`)
      .run(code(), code(18), leadId, t?.id ?? null, name || null, email || null, org || null, topic || null, tz, startIso, MEET_MINUTES, createdBy);
    const m = db.prepare('SELECT * FROM partner_meetings WHERE id = ?').get(r.lastInsertRowid);
    if (t) toPipeline(m);
    else outreach.event('booking', `${name || email} booked a call on PairMundo for ${label(new Date(startIso))} but isn't in the pipeline yet.`);
    if (notify) await confirm(m);
    return m;
  };
  const cancel = async (m, by = 'They') => {
    db.prepare("UPDATE partner_meetings SET status = 'canceled', sequence = sequence + 1 WHERE id = ?").run(m.id);
    const c = { ...m, status: 'canceled', sequence: m.sequence + 1 };
    if (c.thread_id) toPipeline(c, true);
    return c;
  };

  // ---------- pages ----------
  const page = (title, body, script = '') => `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)}</title>
<meta name="robots" content="noindex"><link rel="icon" href="/media/email/icon.png">
<style>*{box-sizing:border-box}body{margin:0;background:#f7f3ec;font-family:Georgia,'Times New Roman',serif;color:#2d3557}main{max-width:760px;margin:0 auto;padding:24px 18px 48px}
h1{color:#1f2a5c;font-size:30px;line-height:1.15;margin:10px 0 8px}h2{color:#1f2a5c;font-size:19px;margin:0 0 8px}p{font-size:17px;line-height:1.55;margin:8px 0}
.card{background:#fff;border-radius:16px;padding:18px 20px;margin:14px 0;box-shadow:0 1px 6px rgba(31,42,92,.08)}.logo{display:flex;align-items:center;gap:10px;font-size:20px;font-weight:bold;color:#3b5bdb}
.logo img{width:34px;height:34px;border-radius:9px}.btn{display:inline-block;background:#3b5bdb;color:#fff;text-decoration:none;padding:13px 24px;border-radius:999px;font-size:17px;border:0;font-family:inherit;cursor:pointer}
.btn:disabled{opacity:.5;cursor:default}.btn.ghost{background:#fff;color:#3b5bdb;border:1.5px solid #3b5bdb}.muted{color:#6b7286;font-size:14px}.err{color:#b42318}
.days{display:flex;gap:8px;overflow-x:auto;padding:4px 2px 10px}.day{flex:0 0 auto;border:1.5px solid #d9def0;background:#fff;border-radius:12px;padding:8px 12px;font-family:inherit;font-size:15px;cursor:pointer;color:#2d3557;text-align:center}
.day.on{border-color:#3b5bdb;background:#eef2ff;color:#1f2a5c;font-weight:bold}.times{display:grid;grid-template-columns:repeat(auto-fill,minmax(92px,1fr));gap:8px}
.time{border:1.5px solid #3b5bdb;background:#fff;color:#3b5bdb;border-radius:10px;padding:10px 0;font-family:inherit;font-size:16px;cursor:pointer}.time.on{background:#3b5bdb;color:#fff}
label{display:block;font-size:14px;color:#6b7286;margin:10px 0 4px}input,textarea,select{width:100%;padding:11px 12px;border:1.5px solid #d9def0;border-radius:10px;font-family:inherit;font-size:16px;background:#fff;color:#2d3557}
.row{display:flex;gap:10px;flex-wrap:wrap;align-items:center}.pill{display:inline-flex;gap:6px;align-items:center;background:#fff7d6;border-radius:999px;padding:6px 12px;font-size:14px;color:#6b5300}
.stage{position:relative;background:#1f2a5c;border-radius:16px;overflow:hidden;height:min(72vh,640px)}.stage iframe{position:absolute;inset:0;width:100%;height:100%;border:0}
.hero{display:flex;gap:16px;align-items:center}.hero .badge{flex:0 0 64px;height:64px;border-radius:18px;background:#3b5bdb;color:#fff;display:flex;align-items:center;justify-content:center;font-size:32px}
main.wide{max-width:1100px}</style></head>
<body><main${/class="stage"/.test(body) ? ' class="wide"' : ''}><a class="logo" href="https://pairmundo.com" style="text-decoration:none"><img src="/media/email/icon.png" alt="">PairMundo</a>${body}</main>${script ? `<script>${script}</script>` : ''}</body></html>`;
  const json = (x) => JSON.stringify(x).replace(/</g, '\\u003c');

  const bookingPage = (req, res) => {
    const who = byToken(req.params.token);
    if (req.params.token && !who.thread && !who.lead) return res.status(404).type('html').send(page('Not found', '<h1>This booking link is not valid</h1><p>Reply to Badji\'s email and he\'ll send you a new one.</p>'));
    const change = req.query.change ? getMeeting(req.query.change) : null;
    const moving = change && same(change.manage, req.query.m) && change.status === 'booked' ? change : null;
    const org = who.lead?.name || who.agency?.name || moving?.org || '';
    const pre = { token: req.params.token || null, org, name: moving?.name || who.lead?.contact_name || who.agency?.contact_name || '', email: moving?.email || who.lead?.email || who.thread?.email || '',
      change: moving ? { code: moving.code, m: moving.manage, at: moving.starts_at } : null, minutes: MEET_MINUTES };
    res.set('X-Robots-Tag', 'noindex').type('html').send(page(`Book a call with Badji${org ? ` · ${org}` : ''}`, `
      <div class="hero" style="margin-top:14px"><div class="badge">📹</div><div>
        <h1>${moving ? 'Pick a new time for our call' : `Book a ${MEET_MINUTES}-minute call with Badji`}</h1>
        <p class="muted" style="font-size:16px">Co-founder &amp; Partnerships, PairMundo${org ? ` · for ${esc(org)}` : ''}</p></div></div>
      <div class="card"><p>The call happens <strong>right here on PairMundo</strong>, in your browser: no download, no account. You'll get a link and a calendar invite.</p>
        ${moving ? `<p class="pill">Now: <span id="nowAt"></span></p>` : ''}</div>
      <div class="card" id="pick"><h2>1. Choose a day and time</h2><p class="muted" id="tzLine"></p><div class="days" id="days"></div><div class="times" id="times"><p class="muted">Loading free times…</p></div></div>
      <form class="card" id="form" style="display:none"><h2>2. Your details</h2><p id="chosen" class="pill"></p>
        <div class="row"><div style="flex:1;min-width:220px"><label for="name">Your name</label><input id="name" name="name" required maxlength="80" autocomplete="name"></div>
        <div style="flex:1;min-width:220px"><label for="email">Your email</label><input id="email" name="email" type="email" required maxlength="160" autocomplete="email"></div></div>
        <label for="org">Organisation</label><input id="org" name="org" maxlength="120" autocomplete="organization">
        <label for="topic">Anything you'd like to cover? (optional)</label><textarea id="topic" name="topic" rows="2" maxlength="600"></textarea>
        <p class="err" id="err"></p><button class="btn" id="go">${moving ? 'Move the call' : 'Book the call'}</button></form>
      <div class="card" id="done" style="display:none"></div>
      <p class="muted">PairMundo · <a href="https://pairmundo.com">pairmundo.com</a></p>`, `
const P=${json(pre)};const tz=Intl.DateTimeFormat().resolvedOptions().timeZone||'Europe/Stockholm';
const fD=new Intl.DateTimeFormat(undefined,{weekday:'short',day:'numeric',month:'short'}),fT=new Intl.DateTimeFormat(undefined,{hour:'2-digit',minute:'2-digit'}),fL=new Intl.DateTimeFormat(undefined,{weekday:'long',day:'numeric',month:'long',hour:'2-digit',minute:'2-digit'});
const $=(id)=>document.getElementById(id);let pick=null;
$('tzLine').textContent='Times are in your time zone ('+tz.replace(/_/g,' ')+').';
if(P.change)$('nowAt').textContent=fL.format(new Date(P.change.at));
for(const k of ['name','email','org'])$(k).value=P[k]||'';
fetch('/api/meet/slots'+(P.change?'?change='+encodeURIComponent(P.change.code):'')).then(r=>r.json()).then(({slots})=>{
  const by={};for(const s of slots){const d=new Date(s);const k=d.toLocaleDateString('en-CA');(by[k]=by[k]||[]).push(d);}
  const keys=Object.keys(by).sort();if(!keys.length){$('times').innerHTML='<p>No free times in the next three weeks. Reply to Badji\\'s email and he\\'ll find one with you.</p>';return;}
  const showDay=(k)=>{document.querySelectorAll('.day').forEach(b=>b.classList.toggle('on',b.dataset.k===k));$('times').innerHTML='';
    for(const d of by[k]){const b=document.createElement('button');b.type='button';b.className='time';b.textContent=fT.format(d);b.onclick=()=>{pick=d;document.querySelectorAll('.time').forEach(x=>x.classList.remove('on'));b.classList.add('on');
      $('form').style.display='';$('chosen').textContent='📅 '+fL.format(d)+' · '+P.minutes+' min';$('form').scrollIntoView({behavior:'smooth',block:'start'});};$('times').appendChild(b);}};
  for(const k of keys){const b=document.createElement('button');b.type='button';b.className='day';b.dataset.k=k;b.innerHTML=fD.format(by[k][0]).replace(' ','<br>');b.onclick=()=>showDay(k);$('days').appendChild(b);}
  showDay(keys[0]);
}).catch(()=>{$('times').innerHTML='<p class="err">The free times could not load. Please refresh the page.</p>';});
$('form').onsubmit=async(e)=>{e.preventDefault();if(!pick)return;$('go').disabled=true;$('err').textContent='';
  try{const r=await fetch('/api/meet/book',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({token:P.token,start:pick.toISOString(),tz,name:$('name').value,email:$('email').value,org:$('org').value,topic:$('topic').value,change:P.change})});
    const b=await r.json();if(!r.ok)throw new Error(b.error||'Something went wrong.');
    $('pick').style.display='none';$('form').style.display='none';$('done').style.display='';
    $('done').innerHTML='<h2>✅ You\\'re booked</h2><p><strong>'+fL.format(pick)+'</strong>, '+P.minutes+' minutes with Badji.</p><p>We emailed the link and a calendar invite to <strong id="sentTo"></strong>. On the day, open the meeting room a few minutes before:</p><p><a class="btn" href="'+b.room+'">Open the meeting room</a></p><p class="muted"><a href="'+b.ics+'">Add to my calendar (.ics)</a></p>';
    $('sentTo').textContent=$('email').value;
  }catch(err){$('err').textContent=err.message;$('go').disabled=false;}};`));
  };
  app.get('/meet/book', bookingPage);
  app.get('/meet/book/:token', bookingPage);

  app.get('/meet/:code', (req, res, next) => {
    if (req.params.code === 'book') return next();
    const m = getMeeting(req.params.code);
    if (!m) return res.status(404).type('html').send(page('Not found', '<h1>This meeting link is not valid</h1><p>Check the link in your email, or reply to Badji.</p>'));
    const manage = same(m.manage, req.query.m);
    const isHost = isStaff(req.user);
    const book = m.thread_id ? db.prepare('SELECT token FROM outreach_threads WHERE id = ?').get(m.thread_id)?.token : m.lead_id ? db.prepare('SELECT book_token FROM partner_leads WHERE id = ?').get(m.lead_id)?.book_token : null;
    const info = { code: m.code, at: m.starts_at, minutes: m.minutes, status: m.status, name: isHost ? (req.user.name || 'Badji') : (m.name || ''), host: isHost,
      opens: Date.parse(m.starts_at) - EARLY_MIN * 60000, closes: Date.parse(m.starts_at) + (m.minutes + LATE_MIN) * 60000, manage: manage ? m.manage : null,
      rebook: `/meet/book/${book || ''}?change=${m.code}&m=${manage ? m.manage : ''}`, ics: `/api/meet/${m.code}/invite.ics` };
    res.set('X-Robots-Tag', 'noindex').type('html').send(page(`Call with ${isHost ? (m.org || m.name || 'a partner') : 'Badji'} · PairMundo`, `
      <div class="hero" style="margin-top:14px"><div class="badge">📹</div><div><h1>${isHost ? `Call with ${esc(m.org || m.name || 'a partner')}` : 'Your call with Badji'}</h1>
        <p class="muted" style="font-size:16px" id="when"></p></div></div>
      ${m.status === 'canceled' ? `<div class="card"><h2>This call was canceled</h2>${book ? `<p><a class="btn" href="/meet/book/${esc(book)}">Book a new time</a></p>` : '<p>Reply to Badji\'s email to find a new time.</p>'}</div>` : `
      <div class="card" id="lobby"><p id="state"></p>
        <div class="row" id="joinRow" style="display:none"><div style="flex:1;min-width:200px"><label for="nm">Your name, as others will see it</label><input id="nm" maxlength="60"></div>
          <div><label>&nbsp;</label><button class="btn" id="join">Join the call</button></div></div>
        <p class="muted">Allow your camera and microphone when your browser asks. Works on a phone too.</p><p class="err" id="err"></p></div>
      <div class="stage" id="stage" style="display:none"></div>
      ${manage ? `<div class="card"><h2>Need another time?</h2><div class="row"><a class="btn ghost" href="${esc(info.rebook)}">Pick a new time</a><button class="btn ghost" id="cancel">Cancel the call</button></div></div>` : ''}
      <p class="muted"><a href="${esc(info.ics)}">Add to my calendar (.ics)</a></p>`}
      <p class="muted">PairMundo · <a href="https://pairmundo.com">pairmundo.com</a></p>`, m.status === 'canceled' ? '' : `
const I=${json(info)};const $=(id)=>document.getElementById(id);
const fL=new Intl.DateTimeFormat(undefined,{weekday:'long',day:'numeric',month:'long',hour:'2-digit',minute:'2-digit'});
$('when').textContent=fL.format(new Date(I.at))+' · '+I.minutes+' minutes · in your browser, no download';$('nm').value=I.name;
const tick=()=>{const t=Date.now();const open=I.host||(t>=I.opens&&t<=I.closes);
  if(!open&&t>I.closes){$('state').textContent='This call has ended. Thank you!';$('joinRow').style.display='none';return;}
  if(!open){const mins=Math.ceil((I.opens-t)/60000);$('state').textContent='The room opens 15 minutes before the call'+(mins<=24*60?', in '+(mins>=60?Math.floor(mins/60)+' h '+(mins%60)+' min':mins+' min'):'')+'. Keep this page open, or come back with the link in your email.';$('joinRow').style.display='none';setTimeout(tick,30000);return;}
  $('state').textContent=I.host?'You join as the host. The partner sees you as '+I.name+'.':'The room is open. Badji will be with you at the time of the call.';$('joinRow').style.display='';};
tick();
$('join').onclick=async()=>{$('join').disabled=true;$('err').textContent='';
  try{const r=await fetch('/api/meet/'+I.code+'/join',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify({name:$('nm').value})});const b=await r.json();if(!r.ok)throw new Error(b.error||'The room could not open.');
    if(b.embed){$('lobby').style.display='none';const f=document.createElement('iframe');f.src=b.url;f.allow='camera; microphone; fullscreen; speaker; display-capture; autoplay; clipboard-write';f.title='Video call';$('stage').appendChild(f);$('stage').style.display='';$('stage').scrollIntoView({behavior:'smooth'});}
    else{window.open(b.url,'_blank','noopener');$('state').textContent='The call opened in a new tab. If nothing opened, use this link: ';const a=document.createElement('a');a.href=b.url;a.target='_blank';a.rel='noopener';a.textContent='open the call';$('state').appendChild(a);$('join').disabled=false;}
  }catch(e){$('err').textContent=e.message;$('join').disabled=false;}};
const c=$('cancel');if(c)c.onclick=async()=>{if(!confirm('Cancel this call?'))return;const r=await fetch('/api/meet/'+I.code+'/cancel',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({m:I.manage})});if(r.ok)location.reload();else $('err').textContent=(await r.json()).error||'It could not be canceled.';};`));
  });

  // ---------- public API ----------
  api.get('/meet/slots', wrap(async (req) => {
    const m = req.query.change ? getMeeting(req.query.change) : null;
    return { tz: HOME_TZ, minutes: MEET_MINUTES, slots: await slots({ except: m?.id }) };
  }));
  // Each address books at most a few calls a day, and the whole page a handful a minute.
  let recent = [];
  api.post('/meet/book', wrap(async (req, res) => {
    const b = req.body || {};
    recent = recent.filter((t) => t > Date.now() - 60000);
    if (recent.length >= 20) throw new HttpError(429, 'Too many bookings at once. Please try again in a minute.');
    const who = byToken(b.token);
    if (b.token && !who.thread && !who.lead) throw bad('This booking link is not valid.');
    const name = str(b.name, 80); const email = normEmail(b.email); const org = str(b.org, 120); const topic = str(b.topic, 600);
    if (!name) throw bad('Please enter your name.');
    if (!validEmail(email)) throw bad('Please enter a valid email, so we can send you the link.');
    const tz = validTz(String(b.tz || '')) ? String(b.tz) : HOME_TZ;
    const start = new Date(String(b.start || ''));
    if (Number.isNaN(start.getTime())) throw bad('Choose a time.');
    let old = null;
    if (b.change) { old = getMeeting(b.change.code); if (!old || !same(old.manage, b.change.m) || old.status !== 'booked') throw bad('That call can no longer be moved. Book a new time instead.'); }
    if (!(await slots({ except: old?.id })).includes(start.toISOString())) throw new HttpError(409, 'That time was just taken. Please choose another.');
    if (db.prepare("SELECT COUNT(*) n FROM partner_meetings WHERE lower(email) = ? AND created_at >= datetime('now', '-1 day')").get(email).n >= 5) throw new HttpError(429, 'You have booked several calls today. Reply to Badji\'s email if you need another.');
    recent.push(Date.now());
    let m;
    if (old) {
      // A new time keeps the same room link: the old time leaves the pipeline, the new one comes in.
      db.prepare('UPDATE partner_meetings SET starts_at = ?, tz = ?, name = ?, email = ?, org = COALESCE(?, org), topic = COALESCE(?, topic), sequence = sequence + 1, reminded_at = NULL WHERE id = ?')
        .run(start.toISOString(), tz, name, email, org || null, topic || null, old.id);
      m = db.prepare('SELECT * FROM partner_meetings WHERE id = ?').get(old.id);
      if (m.thread_id) { toPipeline(old, true); toPipeline(m); }
      await confirm(m, true);
    } else m = await create({ startIso: start.toISOString(), name, email, org: org || who.lead?.name || who.agency?.name, topic, tz, who });
    res.status(201);
    return { room: `/meet/${m.code}`, ics: `/api/meet/${m.code}/invite.ics`, at: m.starts_at };
  }));
  api.get('/meet/:code/invite.ics', (req, res) => {
    const m = getMeeting(req.params.code);
    if (!m) return res.status(404).json({ error: 'Not found.' });
    res.type('text/calendar').set('Content-Disposition', 'attachment; filename="pairmundo-call.ics"').send(icsFor(m, m.status === 'canceled' ? 'CANCEL' : 'PUBLISH'));
  });
  api.post('/meet/:code/join', wrap(async (req) => {
    const m = getMeeting(req.params.code);
    if (!m) throw notFound();
    if (m.status === 'canceled') throw new HttpError(410, 'This call was canceled.');
    const host = isStaff(req.user);
    const t = now().getTime(); const s = Date.parse(m.starts_at);
    if (!host && t < s - EARLY_MIN * 60000) throw new HttpError(425, 'The room opens 15 minutes before the call.');
    if (!host && t > s + (m.minutes + LATE_MIN) * 60000) throw new HttpError(410, 'This call has ended.');
    // One room per call, made when the first person comes in (a Daily room lasts two hours from then).
    let room = m.room_url;
    const stale = room && /\.daily\.co\//.test(room) && m.joined_at && Date.parse(m.joined_at) < t - 110 * 60000;
    if (!room || stale) {
      room = await video.createRoom();
      db.prepare('UPDATE partner_meetings SET room_url = ?, joined_at = ? WHERE id = ?').run(room, new Date(t).toISOString(), m.id);
    }
    const name = str(req.body?.name, 60) || (host ? req.user.name || 'Badji' : m.name || 'Guest');
    if (host) db.prepare('UPDATE partner_meetings SET host_joined_at = COALESCE(host_joined_at, ?) WHERE id = ?').run(new Date(t).toISOString(), m.id);
    const url = await video.joinUrl(room, name);
    // Daily's rooms run inside the page; public Jitsi rooms only allow a few minutes embedded, so they open in a new tab.
    return { url, embed: /^https:\/\/[^/]+\.daily\.co\//.test(url) };
  }));
  api.post('/meet/:code/cancel', wrap(async (req) => {
    const m = getMeeting(req.params.code);
    if (!m) throw notFound();
    if (!same(m.manage, req.body?.m) && !isStaff(req.user)) throw new HttpError(403, 'Use the link in your email to cancel.');
    if (m.status === 'canceled') return { ok: true };
    const c = await cancel(m);
    const tz = c.tz || HOME_TZ;
    if (isStaff(req.user)) await toPartner(c, `Our call on ${label(new Date(c.starts_at), tz)} is canceled`, [greet(c), `I'm sorry, I have to cancel our call on ${label(new Date(c.starts_at), tz)} (${tzName(tz)} time).`, 'I\'ll write to you with a new time. Thank you for understanding.', 'Warm regards,\nBadji'].join('\n\n'), 'CANCEL');
    else toBadji(c, `❌ Canceled: ${c.org || c.name} on ${label(new Date(c.starts_at))}`, `${c.name || 'They'} canceled the call on ${label(new Date(c.starts_at))} (Stockholm time). The pipeline is back at Replied with "offer a new time".`, 'CANCEL');
    return { ok: true };
  }));

  // ---------- admin ----------
  const view = (m) => ({ id: m.id, code: m.code, room: roomLink(m), starts_at: m.starts_at, minutes: m.minutes, status: m.status, name: m.name, email: m.email, org: m.org, topic: m.topic,
    tz: m.tz, host_joined_at: m.host_joined_at, upcoming: m.status === 'booked' && Date.parse(m.starts_at) + (m.minutes + LATE_MIN) * 60000 > now().getTime() });
  const leadFor = (req) => { const l = db.prepare('SELECT * FROM partner_leads WHERE id = ?').get(Number(req.params.id)); if (!l) throw notFound(); return l; };
  api.get('/pipeline/leads/:id/meetings', staff, wrap((req) => {
    const l = leadFor(req);
    const t = db.prepare("SELECT token FROM outreach_threads WHERE lead_id = ? AND status NOT IN ('stopped', 'bounced') ORDER BY id DESC").get(l.id);
    return { in_app: inApp(), video: video.provider, book_link: t ? `${publicBase()}/meet/book/${t.token}` : bookLink(l),
      meetings: db.prepare('SELECT * FROM partner_meetings WHERE lead_id = ? ORDER BY starts_at DESC LIMIT 20').all(l.id).map(view) };
  }));
  // A call booked by the team: now (to send the link in a chat) or at a time agreed by email, with the invite sent to them.
  api.post('/pipeline/leads/:id/meetings', staff, wrap(async (req, res) => {
    const l = leadFor(req);
    const b = req.body || {};
    const at = b.at ? fromHomeStamp(b.at) : now();
    if (!at) throw bad('Enter the date and time.');
    const email = normEmail(b.email) || l.email || null;
    const m = await create({ startIso: at.toISOString(), name: str(b.name, 80) || l.contact_name || l.name, email, org: l.name, tz: HOME_TZ, who: { lead: l }, createdBy: req.user.id, notify: !!b.at && !!email });
    res.status(201);
    return view(m);
  }));
  api.post('/pipeline/meetings/:code/cancel', staff, wrap(async (req) => {
    const m = getMeeting(req.params.code);
    if (!m) throw notFound();
    if (m.status !== 'canceled') {
      const c = await cancel(m);
      if (req.body?.tell !== false && c.email && Date.parse(c.starts_at) > now().getTime()) {
        const tz = c.tz || HOME_TZ;
        await toPartner(c, `Our call on ${label(new Date(c.starts_at), tz)} is canceled`, [greet(c), `I'm sorry, I have to cancel our call on ${label(new Date(c.starts_at), tz)} (${tzName(tz)} time).`, 'I\'ll write to you with a new time. Thank you for understanding.', 'Warm regards,\nBadji'].join('\n\n'), 'CANCEL');
      }
    }
    return view(getMeeting(m.code));
  }));
  const settingsView = async () => {
    const h = hours();
    return { in_app: inApp(), video: video.provider, hours: h, busy_ics: !!(get('meet_busy_ics') || process.env.MEET_BUSY_ICS_URL), busy_error: busyCache.error,
      book_link: `${publicBase()}/meet/book`, next_free: (await slots()).slice(0, 3) };
  };
  api.get('/admin/meet', requireRole('admin'), wrap(() => settingsView()));
  api.post('/admin/meet', requireRole('admin'), wrap(async (req) => {
    const b = req.body || {};
    if ('in_app' in b) set('meet_in_app', b.in_app ? '1' : '0');
    if ('days' in b || 'from' in b || 'to' in b) {
      const h = hours();
      const days = 'days' in b ? [...new Set([].concat(b.days).map(Number))].filter((d) => d >= 0 && d <= 6).sort() : h.days;
      const t = (v, def) => { const s = String(v ?? def); if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(s)) throw bad('Times are like 09:00.'); return s; };
      const from = t(b.from, h.from); const to = t(b.to, h.to);
      if (!days.length) throw bad('Choose at least one day.');
      if (to <= from) throw bad('The last time comes after the first.');
      set('meet_hours', JSON.stringify({ days, from, to }));
    }
    if ('busy_ics' in b) {
      const u = String(b.busy_ics || '').trim();
      if (u && !/^https:\/\/\S+$/.test(u)) throw bad('Paste the secret address in iCal format: it starts with https://');
      set('meet_busy_ics', u || null);
      busyCache = { url: null, at: 0, list: [], error: null };
    }
    return settingsView();
  }));

  // ---------- reminders ----------
  /** An hour before, the partner gets the link again (a call they forget is the most common way one is lost). */
  const tick = async () => {
    const t = now().getTime();
    const due = db.prepare("SELECT * FROM partner_meetings WHERE status = 'booked' AND reminded_at IS NULL AND email IS NOT NULL AND starts_at > ? AND starts_at <= ?")
      .all(new Date(t).toISOString(), new Date(t + REMIND_MIN * 60000).toISOString());
    for (const m of due) {
      // Only calls booked well before: a call booked for an hour from now needs no reminder.
      if (Date.parse(`${m.created_at.replace(' ', 'T')}Z`) > Date.parse(m.starts_at) - 3 * 3600000) { db.prepare("UPDATE partner_meetings SET reminded_at = datetime('now') WHERE id = ?").run(m.id); continue; }
      db.prepare("UPDATE partner_meetings SET reminded_at = datetime('now') WHERE id = ?").run(m.id);
      const tz = m.tz || HOME_TZ;
      const mail = letter({ subject: `Our call at ${label(new Date(m.starts_at), tz).split(', ')[1]} today`, base: publicBase(), mailbox: mailbox()?.address, partner: true, unsubscribeUrl: unsub(m),
        body: [greet(m), `A quick reminder: our call is at ${label(new Date(m.starts_at), tz).split(', ')[1]} (${tzName(tz)} time). Just open this link a couple of minutes before, in your browser: ${roomLink(m)}`, 'Talk soon,\nBadji'].join('\n\n'),
        image: { src: '/media/email/meet-in-pairmundo.jpg', alt: 'Your call with Badji happens in PairMundo', link: roomLink(m), caption: 'Open the meeting room' } });
      try {
        if (mailbox()) await mailbox().send({ to: m.email, ...mail });
        else await mailer({ to: m.email, subject: mail.subject, text: mail.text, html: mail.html, fromName: 'Badji from PairMundo', replyTo: outreach.notifyTo() });
        logOut(m, mail.subject, mail.text);
      } catch (e) { outreach.event('error', `The call reminder to ${m.email} failed: ${e.message}`); }
    }
  };

  return { tick, slots, bookLink, settings: settingsView };
}
