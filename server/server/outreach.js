// The outreach agent: it runs the partnerships funnel up to a booked call, and looks after the agencies already on
// PairMundo, so Badji only steps in for money, contracts and unusual cases.
//
//   Scouting (Mondays)        new agencies and partners from the web, skipping anyone already known
//   Outreach (weekdays)       a small daily batch of first emails, in each one's language, inside their office hours
//   Follow-ups                day 4 and day 10 after the first email, in the same thread, then it stops
//   Replies (every few min)   sorted and answered with the objection playbook; interested ones get the booking link, a
//                             tailored one-pager and a call sheet for Badji; unsubscribes stop at once
//   Partner care (Mondays)    every partner agency's numbers against the 50 au pair goal, waiting accounts settled,
//                             "Works as" filled in, quiet agencies nudged by email and in-app note
//   Daily summary             one email to Badji with what happened and anything waiting for him
//
// It starts in approval mode: everything it would send waits in Admin > Outreach agent for a tap. After 7 days it
// switches itself to running on its own (Badji can switch back). Escalations always wait for him.
// Sending is capped per day and ramps up over 3 weeks while the new mailbox warms up.
import { randomBytes } from 'node:crypto';
import { promises as dnsPromises } from 'node:dns';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { letter, MEDIA } from './outreach-mail.js';
import { fallbackBrain, MEETING_OUTCOMES } from './outreach-brain.js';
import { nameKey, siteHost } from './partners.js';

/** New emails a day (follow-ups and nudges included; answers to replies don't count) while the mailbox warms up. */
export const WARMUP = [[7, 5], [14, 10], [21, 20]];
export const FULL_CAP = 30;
export const MAX_CAP = 40;
/** Days after the first email when the two follow-ups go; a re-engagement email gets one, after REVIVE_GAP days. */
export const FOLLOW_UPS = [4, 10];
const REVIVE_GAP = 7;
/** The link under an email to the prospect's own one-pager, in their language. */
const ONEPAGER_CAPTION = { en: 'Your one-page overview', es: 'Tu resumen de una página', fr: 'Votre présentation en une page', de: 'Ihre Übersicht auf einer Seite', pt: 'O seu resumo de uma página',
  it: 'La vostra panoramica in una pagina', sv: 'Er översikt på en sida', nl: 'Uw overzicht op één pagina' };
/** Days without an answer before a conversation gets its one gentle chase. */
const CHASE_AFTER = 4;
/** At most one nudge per partner agency in this many days. */
export const NUDGE_EVERY = 14;
/** Regular check-ins with every onboarded agency: a welcome one a week after they join, then monthly, with a call offered every third time. */
export const CHECKIN_FIRST = 7;
export const CHECKIN_EVERY = 30;
const GOAL = 50;
const APPROVAL_DAYS = 7;
const HOME_TZ = 'Europe/Stockholm';
/** The agent's name, in Admin and in its notes to Badji. Agencies never see it: their emails are signed Badji. */
export const AGENT_NAME = process.env.OUTREACH_AGENT_NAME || 'Mundi';

const TZ = { SE: 'Europe/Stockholm', NO: 'Europe/Oslo', DK: 'Europe/Copenhagen', FI: 'Europe/Helsinki', IS: 'Atlantic/Reykjavik', DE: 'Europe/Berlin', AT: 'Europe/Vienna',
  CH: 'Europe/Zurich', NL: 'Europe/Amsterdam', BE: 'Europe/Brussels', LU: 'Europe/Luxembourg', FR: 'Europe/Paris', ES: 'Europe/Madrid', PT: 'Europe/Lisbon', IT: 'Europe/Rome',
  GB: 'Europe/London', IE: 'Europe/Dublin', PL: 'Europe/Warsaw', CZ: 'Europe/Prague', SK: 'Europe/Bratislava', HU: 'Europe/Budapest', RO: 'Europe/Bucharest', BG: 'Europe/Sofia',
  GR: 'Europe/Athens', HR: 'Europe/Zagreb', SI: 'Europe/Ljubljana', RS: 'Europe/Belgrade', AL: 'Europe/Tirane', UA: 'Europe/Kyiv', EE: 'Europe/Tallinn', LV: 'Europe/Riga',
  LT: 'Europe/Vilnius', TR: 'Europe/Istanbul', GE: 'Asia/Tbilisi', US: 'America/New_York', CA: 'America/Toronto', MX: 'America/Mexico_City', CO: 'America/Bogota',
  PE: 'America/Lima', EC: 'America/Guayaquil', CL: 'America/Santiago', AR: 'America/Argentina/Buenos_Aires', BR: 'America/Sao_Paulo', UY: 'America/Montevideo',
  PY: 'America/Asuncion', BO: 'America/La_Paz', VE: 'America/Caracas', CR: 'America/Costa_Rica', GT: 'America/Guatemala', DO: 'America/Santo_Domingo',
  ZA: 'Africa/Johannesburg', ZW: 'Africa/Harare', KE: 'Africa/Nairobi', UG: 'Africa/Kampala', TZ: 'Africa/Dar_es_Salaam', NG: 'Africa/Lagos', GH: 'Africa/Accra',
  CM: 'Africa/Douala', MA: 'Africa/Casablanca', TN: 'Africa/Tunis', EG: 'Africa/Cairo', PH: 'Asia/Manila', ID: 'Asia/Jakarta', TH: 'Asia/Bangkok', VN: 'Asia/Ho_Chi_Minh',
  JP: 'Asia/Tokyo', KR: 'Asia/Seoul', CN: 'Asia/Shanghai', TW: 'Asia/Taipei', IN: 'Asia/Kolkata', AU: 'Australia/Sydney', NZ: 'Pacific/Auckland' };
const LANG_BY_COUNTRY = { ES: 'es', MX: 'es', CO: 'es', PE: 'es', EC: 'es', CL: 'es', AR: 'es', UY: 'es', PY: 'es', BO: 'es', VE: 'es', CR: 'es', GT: 'es', DO: 'es',
  FR: 'fr', DE: 'de', AT: 'de', CH: 'de', BR: 'pt', PT: 'pt', IT: 'it', SE: 'sv' };
const FREEMAIL = new Set(['gmail.com', 'googlemail.com', 'yahoo.com', 'yahoo.es', 'yahoo.fr', 'hotmail.com', 'hotmail.es', 'hotmail.fr', 'outlook.com', 'live.com', 'icloud.com',
  'me.com', 'aol.com', 'gmx.de', 'gmx.net', 'web.de', 'proton.me', 'protonmail.com', 'mail.ru', 'yandex.ru', 't-online.de', 'orange.fr', 'free.fr', 'libero.it', 'uol.com.br']);
const REGIONS = ['Spain and Portugal', 'Germany, Austria and Switzerland', 'France and Belgium', 'Sweden, Norway, Denmark and Finland', 'Mexico, Colombia and Peru',
  'Poland, Czechia, Hungary and Romania', 'South Africa, Zimbabwe, Kenya and Uganda', 'the Philippines, Indonesia and Thailand', 'the United States and Canada',
  'Italy and the Netherlands', 'Brazil, Argentina and Chile', 'Ukraine, Georgia and Türkiye', 'the United Kingdom and Ireland', 'Australia and New Zealand'];
const COLD = ['first', 'revive', 'follow_up', 'nudge', 'checkin'];
/** Addresses Mundi tries for one organisation (the first one included) before it hands the lead to Badji. */
export const MAX_CONTACT_TRIES = 4;
/** Common business addresses, tried on the organisation's own domain only after no published address is left. */
const GUESS_LOCALS = ['info', 'contact', 'hello', 'office', 'kontakt', 'contacto'];
const RETRY = 'Retry after a temporary bounce';
/** Temporary bounces (a full mailbox, a delay, a server busy) get one retry; anything else is permanent. */
export const bounceKind = (subject, text) => {
  const x = `${subject}\n${text}`;
  if (/\(delay\)|delayed|will (?:retry|keep trying)|mailbox (?:is )?full|over quota|quota exceeded|insufficient storage|try again later|temporar(?:y|ily)/i.test(x)) return 'soft';
  if (/\b5\.\d{1,3}\.\d{1,3}\b|\b55[0-4]\b|user unknown|unknown user|does(?:n't| not) exist|no such (?:user|mailbox)|address rejected|recipient rejected|invalid recipient|mailbox unavailable|disabled|couldn't be found|wasn't found|not found/i.test(x)) return 'hard';
  if (/\b4\.\d{1,3}\.\d{1,3}\b|\b4[25]\d\b/.test(x)) return 'soft';
  return 'hard';
};
const defaultResolveMx = async (domain) => {
  try { return (await Promise.race([dnsPromises.resolveMx(domain), new Promise((_, no) => setTimeout(() => no(new Error('timeout')), 5000))])).length > 0; } catch { return false; }
};

const HERE = dirname(fileURLToPath(import.meta.url));
const esc = (x) => String(x ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const token = () => randomBytes(12).toString('base64url');
const domainOf = (email) => String(email || '').split('@')[1]?.toLowerCase() || '';
const validEmail = (e) => /^[^@\s<>"]+@[^@\s<>"]+\.[a-z]{2,}$/i.test(String(e || ''));

export function ensureOutreachSchema(db) {
  db.exec(`
CREATE TABLE IF NOT EXISTS outreach_settings (key TEXT PRIMARY KEY, value TEXT);
-- Never email these again: an address, or a whole domain when someone asks for their organisation.
CREATE TABLE IF NOT EXISTS outreach_suppression (
  id INTEGER PRIMARY KEY, value TEXT NOT NULL UNIQUE COLLATE NOCASE, kind TEXT NOT NULL DEFAULT 'email', reason TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')));
-- One conversation with one address: a prospect, a re-engagement of a lead first emailed in October, or a partner agency.
CREATE TABLE IF NOT EXISTS outreach_threads (
  id INTEGER PRIMARY KEY,
  lead_id INTEGER REFERENCES partner_leads(id) ON DELETE CASCADE,
  ambassador_id INTEGER REFERENCES ambassadors(id) ON DELETE CASCADE,
  email TEXT NOT NULL COLLATE NOCASE,
  purpose TEXT NOT NULL,                 -- prospect | revive | partner
  token TEXT NOT NULL UNIQUE,            -- the unsubscribe link and the one-pager page
  status TEXT NOT NULL DEFAULT 'active', -- active | replied | snoozed | escalated | meeting | waiting | closed | done | stopped | bounced
  step INTEGER NOT NULL DEFAULT 0,       -- cold emails sent in the sequence
  subject TEXT, root_message_id TEXT, last_message_id TEXT,
  first_sent_at TEXT, last_sent_at TEXT, last_reply_at TEXT, chased_at TEXT, resume_on TEXT,
  onepager TEXT, callsheet TEXT, note TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE INDEX IF NOT EXISTS outreach_threads_email ON outreach_threads(email);
CREATE TABLE IF NOT EXISTS outreach_messages (
  id INTEGER PRIMARY KEY,
  thread_id INTEGER REFERENCES outreach_threads(id) ON DELETE CASCADE,
  direction TEXT NOT NULL,               -- out | in
  kind TEXT NOT NULL,                    -- out: first | revive | follow_up | reply | nudge ; in: reply | auto | bounce | unmatched
  status TEXT NOT NULL,                  -- out: draft | queued | held | sent | skipped | failed ; in: received
  email TEXT, subject TEXT, text TEXT, image TEXT, note TEXT,
  category TEXT, summary TEXT, reason TEXT,
  message_id TEXT, send_after TEXT, sent_at TEXT, error TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE INDEX IF NOT EXISTS outreach_messages_status ON outreach_messages(status, direction);
CREATE INDEX IF NOT EXISTS outreach_messages_mid ON outreach_messages(message_id);
-- Badji's notes after a call with a partner, and what Mundi planned from them (JSON: summary, next step, tasks, the email).
CREATE TABLE IF NOT EXISTS partner_meetings (
  id INTEGER PRIMARY KEY,
  lead_id INTEGER NOT NULL REFERENCES partner_leads(id) ON DELETE CASCADE,
  user_id INTEGER,
  held_on TEXT NOT NULL,
  outcome TEXT NOT NULL,                 -- great | interested | later | no | no_show
  notes TEXT,
  status TEXT NOT NULL DEFAULT 'planning', -- planning | planned | failed
  plan TEXT, message_id INTEGER, error TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE INDEX IF NOT EXISTS partner_meetings_lead ON partner_meetings(lead_id);
CREATE TABLE IF NOT EXISTS outreach_events (id INTEGER PRIMARY KEY, kind TEXT NOT NULL, body TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT (datetime('now')));
`);
  // After a permanent bounce: when Mundi looked for another way in, and what it found that it hasn't tried yet (JSON).
  const cols = db.prepare('PRAGMA table_info(outreach_threads)').all().map((c) => c.name);
  if (!cols.includes('researched_at')) db.exec('ALTER TABLE outreach_threads ADD COLUMN researched_at TEXT');
  if (!cols.includes('leads_left')) db.exec('ALTER TABLE outreach_threads ADD COLUMN leads_left TEXT');
}

/**
 * Mounts the agent. Returns { tick, runJob } for index.js. Options:
 *   mailbox   createGmailMailbox() or a test double; null = draft only
 *   brain     createBrain() or a test double
 *   now       () => Date, for tests
 */
export function mountOutreach(app, api, { db, wrap, requireRole, HttpError, str, normEmail, mailer, publicBase, notify, mailbox, brain, now = () => new Date(),
  settleWaitingAccounts = null, agencyStats, pendingLogins = () => [], resolveMx = defaultResolveMx, syncPipeline = null }) {
  ensureOutreachSchema(db);
  const bad = (m) => new HttpError(400, m);
  const notFound = () => new HttpError(404, 'Not found.');
  const admin = requireRole('admin');
  const iso = (d = now()) => d.toISOString();
  const day = (d = now(), tz = HOME_TZ) => new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
  const addDays = (n, d = now()) => new Date(d.getTime() + n * 86400000);
  const daysBetween = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 86400000);

  // ---------- settings ----------
  const get = (k, def = null) => db.prepare('SELECT value FROM outreach_settings WHERE key = ?').get(k)?.value ?? def;
  const set = (k, v) => db.prepare('INSERT INTO outreach_settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').run(k, v == null ? null : String(v));
  const event = (kind, body) => db.prepare('INSERT INTO outreach_events (kind, body) VALUES (?, ?)').run(kind, body);
  /** The Google booking page, used only when calls in PairMundo are switched off. */
  const googleCalendar = () => get('calendar_url') || process.env.OUTREACH_CALENDAR_URL || 'https://calendar.app.google/A8wMGhvvt2y76HXQ8';
  /** Where a partner books a call: PairMundo's own booking page, with the conversation's token so the booking lands on the
   *  right partner at once (meetings.js), or Google's page when calls in PairMundo are switched off. */
  const calendar = (t = null) => (get('meet_in_app') !== '0' ? `${publicBase()}/meet/book${t?.token ? `/${t.token}` : ''}` : googleCalendar());
  const notifyTo = () => get('notify_email') || process.env.OUTREACH_NOTIFY_EMAIL || process.env.PARTNERS_REPLY_TO || 'badji@pairmundo.com';
  const mode = () => get('mode', 'approval'); // approval | auto | paused
  /** Today's cap: ramps up from the day the mailbox started sending. */
  const capToday = () => {
    const started = get('started_on');
    const age = started ? daysBetween(started, day()) : 0;
    const full = Math.min(Number(get('daily_cap')) || FULL_CAP, MAX_CAP);
    const step = WARMUP.find(([d]) => age < d);
    return step ? Math.min(step[1], full) : full;
  };
  const sentToday = () => db.prepare(`SELECT COUNT(*) n FROM outreach_messages WHERE direction = 'out' AND status = 'sent' AND kind IN (${COLD.map(() => '?').join(',')})
    AND sent_at >= ?`).get(...COLD, startOfDay()).n;
  // Midnight in Stockholm, as an ISO time.
  const startOfDay = () => { const d = now(); const local = new Date(d.toLocaleString('en-US', { timeZone: HOME_TZ })); return new Date(d.getTime() - (local.getHours() * 3600 + local.getMinutes() * 60 + local.getSeconds()) * 1000).toISOString(); };

  // ---------- do not contact ----------
  const suppressed = (email) => {
    const e = normEmail(email);
    if (!e) return true;
    return !!db.prepare("SELECT 1 FROM outreach_suppression WHERE (kind = 'email' AND value = ?) OR (kind = 'domain' AND value = ?)").get(e, domainOf(e));
  };
  const suppress = (value, reason, kind = 'email') => {
    const v = kind === 'domain' ? String(value).toLowerCase().replace(/^@/, '') : normEmail(value);
    if (!v) return;
    db.prepare('INSERT INTO outreach_suppression (value, kind, reason) VALUES (?,?,?) ON CONFLICT(value) DO NOTHING').run(v, kind, reason);
    // Anything still waiting to go to them is dropped.
    db.prepare(`UPDATE outreach_messages SET status = 'skipped', reason = 'On the do-not-contact list' WHERE direction = 'out' AND status IN ('draft', 'queued', 'held')
      AND (lower(email) = ? OR lower(email) LIKE ?)`).run(kind === 'email' ? v : '', kind === 'domain' ? `%@${v}` : '');
    db.prepare(`UPDATE outreach_threads SET status = 'stopped' WHERE ${kind === 'domain' ? 'lower(email) LIKE ?' : 'lower(email) = ?'}`).run(kind === 'domain' ? `%@${v}` : v);
  };

  // ---------- leads and threads ----------
  const leadLog = (leadId, kind, body) => { if (leadId) db.prepare('INSERT INTO partner_activity (lead_id, user_id, kind, body) VALUES (?, NULL, ?, ?)').run(leadId, kind, `🤖 ${AGENT_NAME}: ${body}`); };
  const leadOf = (t) => (t?.lead_id ? db.prepare('SELECT * FROM partner_leads WHERE id = ?').get(t.lead_id) : null);
  const agencyOf = (t) => (t?.ambassador_id ? db.prepare(`SELECT a.*, u.email account_email, u.lang user_lang, u.last_active_at FROM ambassadors a LEFT JOIN users u ON u.id = a.user_id WHERE a.id = ?`).get(t.ambassador_id) : null);
  const langOf = (x) => x?.lang || x?.user_lang || LANG_BY_COUNTRY[x?.country] || 'en';
  const setStage = (leadId, stage, extra = {}) => {
    if (!leadId) return;
    const l = db.prepare('SELECT * FROM partner_leads WHERE id = ?').get(leadId);
    if (!l) return;
    const order = ['target', 'contacted', 'replied', 'meeting', 'agreement', 'signed', 'active'];
    const forward = stage === 'declined' ? !['signed', 'active', 'agreement'].includes(l.stage) : order.indexOf(stage) > order.indexOf(l.stage);
    const stamp = { contacted: 'contacted_at', replied: 'replied_at', meeting: 'meeting_at', declined: 'declined_at' }[stage];
    const fields = { ...extra, ...(forward ? { stage, ...(stamp && !l[stamp] ? { [stamp]: stage === 'meeting' ? iso().slice(0, 16).replace('T', ' ') : day() } : {}) } : {}) };
    const keys = Object.keys(fields);
    if (keys.length) db.prepare(`UPDATE partner_leads SET ${keys.map((k) => `${k} = ?`).join(', ')}, updated_at = datetime('now') WHERE id = ?`).run(...keys.map((k) => fields[k]), leadId);
    if (forward) leadLog(leadId, 'stage', `Moved to ${stage}.`);
  };
  const newThread = ({ leadId = null, ambassadorId = null, email, purpose }) => db.prepare(`SELECT * FROM outreach_threads WHERE id = ?`)
    .get(db.prepare('INSERT INTO outreach_threads (lead_id, ambassador_id, email, purpose, token) VALUES (?,?,?,?,?)').run(leadId, ambassadorId, normEmail(email), purpose, token()).lastInsertRowid);
  const thread = (id) => db.prepare('SELECT * FROM outreach_threads WHERE id = ?').get(id);
  const updThread = (id, f) => { const k = Object.keys(f); db.prepare(`UPDATE outreach_threads SET ${k.map((x) => `${x} = ?`).join(', ')} WHERE id = ?`).run(...k.map((x) => f[x]), id); };
  /** Adds an email to send: waits for approval in approval mode, goes in the queue otherwise. Escalations always wait. */
  const addOut = (t, { kind, subject = null, text, image = null, note = null, status = null, sendAfter = null, reason = null, category = null, summary = null }) => {
    const st = status || (mode() === 'auto' ? 'queued' : 'draft');
    return Number(db.prepare(`INSERT INTO outreach_messages (thread_id, direction, kind, status, email, subject, text, image, note, send_after, reason, category, summary)
      VALUES (?, 'out', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(t.id, kind, st, t.email, subject, text, image, note, sendAfter, reason, category, summary).lastInsertRowid);
  };
  const pending = (t) => db.prepare("SELECT * FROM outreach_messages WHERE thread_id = ? AND direction = 'out' AND status IN ('draft', 'queued', 'held')").all(t.id);
  const historyOf = (t) => db.prepare("SELECT * FROM outreach_messages WHERE thread_id = ? AND (direction = 'in' OR status = 'sent') ORDER BY id").all(t.id)
    .map((m) => `[${m.direction === 'in' ? 'THEM' : 'BADJI'} ${(m.sent_at || m.created_at || '').slice(0, 10)}] ${m.subject ? `Subject: ${m.subject}\n` : ''}${m.text}`).join('\n\n---\n\n').slice(-15000);
  const knownEmails = () => new Set([
    ...db.prepare('SELECT lower(email) e FROM outreach_threads').all().map((r) => r.e),
    ...db.prepare("SELECT lower(u.email) e FROM ambassadors a JOIN users u ON u.id = a.user_id WHERE a.kind = 'agency'").all().map((r) => r.e),
    ...db.prepare("SELECT lower(invite_email) e FROM ambassadors WHERE invite_email IS NOT NULL").all().map((r) => r.e)]);

  // ---------- the window to send in ----------
  const localNow = (country) => {
    const tz = TZ[country] || HOME_TZ;
    const parts = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: tz, weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
      .formatToParts(now()).map((p) => [p.type, p.value]));
    return { weekday: !['Sat', 'Sun'].includes(parts.weekday), minutes: Number(parts.hour) * 60 + Number(parts.minute) };
  };
  const countryOf = (t) => leadOf(t)?.country || agencyOf(t)?.country || null;
  const inWindow = (t, kind) => {
    if (process.env.OUTREACH_ANY_TIME) return true;
    const l = localNow(countryOf(t));
    // Answers go out any day from 7:00 to 21:00 their time; new emails only on weekdays, 9:00 to 16:30.
    return kind === 'reply' ? l.minutes >= 7 * 60 && l.minutes < 21 * 60 : l.weekday && l.minutes >= 9 * 60 && l.minutes < 16 * 60 + 30;
  };
  const gapMs = () => Number(process.env.OUTREACH_GAP_MS ?? 4 * 60000);

  // ---------- sending ----------
  const render = (m, t) => {
    const lead = leadOf(t); const ag = agencyOf(t);
    const subject = m.subject || (t.subject ? (/^re:/i.test(t.subject) ? t.subject : `Re: ${t.subject}`) : 'PairMundo');
    // Answers and follow-ups show the prospect's own one-pager under the words, once there is one.
    const image = ['reply', 'follow_up', 'recap'].includes(m.kind) && t.onepager && m.image && MEDIA[m.image]
      ? { src: `/media/email/${m.image}`, alt: MEDIA[m.image].alt, link: `/partner-summary/${t.token}`, caption: ONEPAGER_CAPTION[langOf(lead || ag)] || ONEPAGER_CAPTION.en } : m.image || 'swipe-match-chat.jpg';
    return letter({ subject, body: m.text, image, base: publicBase(), lang: langOf(lead || ag), org: lead?.name || ag?.name, partner: t.purpose === 'partner',
      unsubscribeUrl: `${publicBase()}/api/outreach/unsubscribe/${t.token}`, mailbox: mailbox?.address });
  };
  const sendMessage = async (m) => {
    const t = thread(m.thread_id);
    if (m.email && suppressed(m.email)) { db.prepare("UPDATE outreach_messages SET status = 'skipped', reason = 'On the do-not-contact list' WHERE id = ?").run(m.id); return false; }
    if (m.email) {
      const mail = render(m, t);
      const retryOf = m.reason === RETRY ? Number(String(m.category || '').replace('retry:', '')) || 0 : 0;
      const refs = db.prepare(`SELECT message_id FROM outreach_messages WHERE thread_id = ? AND message_id IS NOT NULL ${retryOf ? 'AND id < ?' : ''} ORDER BY id`).all(t.id, ...(retryOf ? [retryOf] : [])).map((r) => r.message_id);
      const replyTo = retryOf ? refs.at(-1) || null : t.last_message_id || null;
      const { messageId } = await mailbox.send({ to: m.email, ...mail, inReplyTo: replyTo, references: refs });
      db.prepare("UPDATE outreach_messages SET status = 'sent', sent_at = ?, message_id = ?, subject = ?, error = NULL WHERE id = ?").run(iso(), messageId, mail.subject, m.id);
      const cold = ['first', 'revive', 'follow_up'].includes(m.kind) && !retryOf;
      updThread(t.id, { last_message_id: messageId, last_sent_at: iso(), ...(t.root_message_id ? {} : { root_message_id: messageId }), ...(t.subject && !['first', 'revive'].includes(m.kind) ? {} : { subject: mail.subject }),
        ...(cold ? { step: t.step + 1, ...(t.first_sent_at ? {} : { first_sent_at: iso() }) } : {}) });
      if (t.lead_id) {
        if (retryOf) { leadLog(t.lead_id, 'email', `Sent "${mail.subject}" again after a temporary bounce.`); return true; }
        if (cold && t.step === 0) setStage(t.lead_id, 'contacted', { next_action: `${AGENT_NAME} follows up on day 4 and day 10.`, next_action_on: day(addDays(FOLLOW_UPS[0])) });
        leadLog(t.lead_id, 'email', `Sent "${mail.subject}" (${m.kind.replace('_', '-')}).`);
      }
    } else db.prepare("UPDATE outreach_messages SET status = 'sent', sent_at = ? WHERE id = ?").run(iso(), m.id);
    if (m.kind === 'nudge' || m.kind === 'checkin') {
      const a = agencyOf(t);
      if (a) {
        db.prepare("UPDATE ambassadors SET nudge_emailed_at = datetime('now') WHERE id = ?").run(a.id);
        if (m.note && a.user_id) notify(a.user_id, 'agency', m.note, { code: a.code }, '#/agency');
      }
    }
    return true;
  };
  /** Sends what's due: every answer that's due, and at most one new email per run, spaced and capped. */
  const sendDue = async () => {
    if (!mailbox || mode() === 'paused') return 0;
    const due = db.prepare("SELECT * FROM outreach_messages WHERE direction = 'out' AND status = 'queued' AND (send_after IS NULL OR send_after <= ?) ORDER BY kind = 'reply' DESC, id").all(iso());
    let sent = 0; let coldSent = false;
    for (const m of due) {
      const t = thread(m.thread_id);
      if (!t || t.status === 'stopped') { db.prepare("UPDATE outreach_messages SET status = 'skipped', reason = 'Conversation stopped' WHERE id = ?").run(m.id); continue; }
      const cold = COLD.includes(m.kind);
      // A follow-up written before they answered is no longer right.
      if (cold && !['nudge', 'checkin'].includes(m.kind) && t.last_reply_at && t.last_reply_at > m.created_at.replace(' ', 'T')) {
        db.prepare("UPDATE outreach_messages SET status = 'skipped', reason = 'They replied first' WHERE id = ?").run(m.id); continue;
      }
      if (!inWindow(t, cold ? 'cold' : 'reply')) continue;
      if (cold) {
        if (coldSent || sentToday() >= capToday()) continue;
        const last = db.prepare(`SELECT max(sent_at) t FROM outreach_messages WHERE direction = 'out' AND status = 'sent' AND kind IN (${COLD.map(() => '?').join(',')})`).get(...COLD).t;
        if (last && Date.parse(iso()) - Date.parse(last) < gapMs()) continue;
      }
      try {
        if (await sendMessage(m)) { sent++; if (cold) coldSent = true; }
      } catch (e) {
        db.prepare("UPDATE outreach_messages SET status = 'failed', error = ? WHERE id = ?").run(String(e.message).slice(0, 500), m.id);
        event('error', `Sending to ${m.email} failed: ${e.message}`);
        // A refused login or a mail server outage would fail every email: stop and tell Badji.
        if (LOGIN_ERROR.test(e.message)) pause(`The mailbox refused the login (${e.message.slice(0, 120)}). Check OUTREACH_APP_PASSWORD.`);
        break;
      }
    }
    return sent;
  };

  // ---------- telling Badji ----------
  const tellBadji = (subject, text) => Promise.resolve(mailer({ to: notifyTo(), subject: `[${AGENT_NAME}] ${subject}`, text: `${text}\n\nOpen ${AGENT_NAME}: ${publicBase()}/#/admin/outreach` }))
    .catch((e) => console.error('Outreach notice failed:', e.message));
  const pause = (why) => {
    if (mode() === 'paused') return;
    set('mode_before_pause', mode()); set('mode', 'paused'); set('paused_reason', why);
    event('paused', why);
    tellBadji('Paused', `${AGENT_NAME} paused itself.\n\n${why}\n\nWhen it's fixed, press Resume in Admin.`);
  };
  // Back to how it ran before the pause (without counting as "keep approving"), and retry emails a refused login stopped.
  const LOGIN_ERROR = /auth|login|credentials|535|534/i;
  const resume = (by) => {
    if (mode() !== 'paused') return false;
    set('mode', get('mode_before_pause') || 'approval'); set('paused_reason', null);
    const retried = db.prepare("SELECT id, error FROM outreach_messages WHERE status = 'failed'").all().filter((m) => LOGIN_ERROR.test(m.error || ''));
    for (const m of retried) db.prepare("UPDATE outreach_messages SET status = 'queued', error = NULL WHERE id = ?").run(m.id);
    event('mode', `Resumed by ${by}${retried.length ? `; ${retried.length} email${retried.length === 1 ? '' : 's'} the login stopped will go out again` : ''}.`);
    return true;
  };
  // Too many bounces means a bad list or a mailbox in trouble: stop before it hurts the domain.
  const checkBounces = () => {
    const last = db.prepare("SELECT COUNT(*) n FROM (SELECT id FROM outreach_messages WHERE direction = 'out' AND status = 'sent' AND email IS NOT NULL ORDER BY id DESC LIMIT 60)").get().n;
    const bounces = db.prepare("SELECT COUNT(*) n FROM outreach_messages WHERE direction = 'in' AND kind = 'bounce' AND coalesce(category, '') <> 'soft_bounce' AND created_at >= datetime('now', '-14 days')").get().n;
    if (last >= 20 && bounces / last > 0.03) pause(`${bounces} of the last ${last} emails bounced (over 3%).`);
  };

  // ---------- reading replies ----------
  const findThread = (m) => {
    const ids = [m.inReplyTo, ...(m.references || [])].filter(Boolean);
    for (const id of ids) {
      const hit = db.prepare("SELECT thread_id FROM outreach_messages WHERE message_id = ? AND thread_id IS NOT NULL").get(id);
      if (hit) return thread(hit.thread_id);
    }
    const byEmail = db.prepare("SELECT * FROM outreach_threads WHERE lower(email) = ? ORDER BY id DESC").get(m.from);
    if (byEmail) return byEmail;
    // A partner agency writing in for the first time.
    const ag = db.prepare(`SELECT a.* FROM ambassadors a LEFT JOIN users u ON u.id = a.user_id WHERE a.kind = 'agency' AND (lower(u.email) = ? OR lower(a.invite_email) = ?)`).get(m.from, m.from);
    if (ag) return newThread({ ambassadorId: ag.id, email: m.from, purpose: 'partner' });
    const lead = db.prepare('SELECT * FROM partner_leads WHERE lower(email) = ?').get(m.from);
    if (lead) return newThread({ leadId: lead.id, email: m.from, purpose: 'prospect' });
    // A colleague at the same organisation answering for it.
    const dom = domainOf(m.from);
    if (dom && !FREEMAIL.has(dom)) {
      const same = db.prepare("SELECT * FROM outreach_threads WHERE lower(email) LIKE ? ORDER BY id DESC").get(`%@${dom}`);
      if (same) return newThread({ leadId: same.lead_id, ambassadorId: same.ambassador_id, email: m.from, purpose: same.purpose });
    }
    return null;
  };
  // ---------- meetings booked with Badji's booking link ----------
  // Google Calendar emails Badji when someone books, cancels or moves a time; a Gmail filter forwards those to Mundi.
  const isBooking = (m) => /^(?:(?:fwd?|wg|tr|rv|i):\s*)*(?:appointment (?:booked|canceled|cancelled)|updated appointment|appointment rescheduled|invitation:|updated invitation:|canceled event:|cancelled event:)/i.test(m.subject || '')
    && /booked by|appointment|calendar/i.test(m.text || '');
  const parseBooking = (m) => {
    const subject = String(m.subject || '').replace(/^(?:(?:fwd?|wg|tr|rv|i):\s*)+/i, '');
    const canceled = /cancel/i.test(subject);
    const by = String(m.text || '').match(/Booked by\s*\n+\s*([^\n]+?)\s*\n+\s*([^\s<>]+@[^\s<>]+)/i);
    const guests = [...new Set((m.text.match(/[^\s<>"'():;,]+@[^\s<>"'():;,]+\.[a-z]{2,}/gi) || []).map((e) => e.toLowerCase()))]
      .filter((e) => e !== mailbox?.address?.toLowerCase() && e !== notifyTo().toLowerCase() && !/google\.com$|pairmundo\.com$/.test(e));
    const name = by?.[1]?.trim() || subject.match(/\(([^()@]+)\)\s*@/)?.[1]?.trim() || '';
    const email = by?.[2]?.toLowerCase().replace(/[.,;]$/, '') || guests[0] || '';
    // "@ Wed Dec 9, 2026 9:30am - 10am (CET)"
    const when = subject.match(/@\s*(?:\w{3},?\s+)?(\w{3,9}\s+\d{1,2},?\s+\d{4})\s+(\d{1,2})(?::(\d{2}))?\s*(am|pm)/i);
    let at = null; let label = '';
    if (when) {
      const d = new Date(`${when[1].replace(',', '')} 12:00 UTC`);
      if (!Number.isNaN(d.getTime())) {
        let h = Number(when[2]) % 12; if (/pm/i.test(when[4])) h += 12;
        at = `${d.toISOString().slice(0, 10)} ${String(h).padStart(2, '0')}:${when[3] || '00'}`;
        label = subject.slice(subject.indexOf('@') + 1).replace(/\s*\((?:Badji|[^()]*@)[^()]*\)\s*$/i, '').trim() || at;
      }
    }
    return { canceled, name, email, guests, at, label };
  };
  /** A partner's conversation with Mundi, started (without any email going out) when there is none yet. */
  const threadForLead = (lead, email = null) => db.prepare('SELECT * FROM outreach_threads WHERE lead_id = ? ORDER BY id DESC').get(lead.id)
    || ((lead.email || email) ? newThread({ leadId: lead.id, ambassadorId: lead.ambassador_id ?? null, email: lead.email || email, purpose: lead.ambassador_id ? 'manage' : 'prospect' }) : null);
  /** The prospect a booking is for: by the booker's email, a colleague's work domain, or the booker's name in what we know about them. */
  const bookingThread = (b) => {
    for (const e of [b.email, ...b.guests].filter(Boolean)) {
      const t = db.prepare("SELECT * FROM outreach_threads WHERE lower(email) = ? ORDER BY id DESC").get(e);
      if (t) return t;
      const lead = db.prepare('SELECT * FROM partner_leads WHERE lower(email) = ?').get(e);
      if (lead) return db.prepare('SELECT * FROM outreach_threads WHERE lead_id = ? ORDER BY id DESC').get(lead.id) || newThread({ leadId: lead.id, email: e, purpose: 'prospect' });
      const dom = domainOf(e);
      if (dom && !FREEMAIL.has(dom)) {
        const same = db.prepare("SELECT * FROM outreach_threads WHERE lower(email) LIKE ? ORDER BY id DESC").get(`%@${dom}`);
        if (same) return same;
      }
    }
    // Not in Mundi's conversations: any partner in the pipeline, including agencies onboarded another way.
    const viaLead = (lead) => threadForLead(lead, b.email || b.guests[0]);
    for (const e of [b.email, ...b.guests].filter(Boolean)) {
      const dom = domainOf(e); const work = dom && !FREEMAIL.has(dom);
      const amb = db.prepare(`SELECT a.id FROM ambassadors a LEFT JOIN users u ON u.id = a.user_id WHERE a.kind = 'agency'
        AND (lower(u.email) = ? OR lower(a.contact) = ? OR lower(a.invite_email) = ?)`).get(e, e, e);
      const lead = (amb && db.prepare('SELECT * FROM partner_leads WHERE ambassador_id = ?').get(amb.id))
        || (work && db.prepare("SELECT * FROM partner_leads WHERE lower(email) LIKE ? ORDER BY id DESC").get(`%@${dom}`))
        || (work && db.prepare('SELECT * FROM partner_leads WHERE website IS NOT NULL').all().find((l) => siteHost(l.website) === dom));
      if (lead) return viaLead(lead);
    }
    const key = nameKey(b.name || '');
    if (key.length >= 5) {
      const named = db.prepare('SELECT * FROM partner_leads').all().filter((l) => { const k = nameKey(l.name || ''); return k.length >= 5 && (key.includes(k) || k.includes(key)); });
      if (named.length === 1) return viaLead(named[0]);
    }
    if (b.name && b.name.length >= 4) {
      const like = `%${b.name}%`;
      const hits = db.prepare(`SELECT DISTINCT t.* FROM outreach_threads t LEFT JOIN partner_leads l ON l.id = t.lead_id
        WHERE t.status NOT IN ('stopped', 'bounced') AND (l.contact_name LIKE ? OR l.notes LIKE ? OR t.callsheet LIKE ?
          OR EXISTS (SELECT 1 FROM outreach_messages m WHERE m.thread_id = t.id AND m.direction = 'in' AND m.text LIKE ?)) ORDER BY t.id DESC`).all(like, like, like, like);
      const leads = new Set(hits.map((h) => h.lead_id || `a${h.ambassador_id}`));
      if (leads.size === 1) return hits[0];
    }
    return null;
  };
  const handleBooking = async (m, record) => {
    const b = parseBooking(m);
    const t = bookingThread(b);
    record(t, 'booking', { category: b.canceled ? 'meeting_canceled' : 'meeting_booked', summary: `${b.canceled ? 'Canceled' : 'Booked'}: ${b.name || b.email || 'someone'}${b.label ? `, ${b.label}` : ''}` });
    applyBooking(b, t);
  };
  /** Bookings Mundi couldn't match yet are tried again (oldest first) as the pipeline fills in, without asking Badji again. */
  const retryBookings = () => {
    for (const r of db.prepare(`SELECT * FROM outreach_messages WHERE kind = 'booking' AND direction = 'in' AND thread_id IS NULL
      AND created_at >= datetime('now', '-60 days') ORDER BY id`).all()) {
      const b = parseBooking({ subject: r.subject, text: r.text || '' });
      const t = bookingThread(b);
      if (!t || !(leadOf(t)?.name || agencyOf(t)?.name)) continue;
      db.prepare('UPDATE outreach_messages SET thread_id = ? WHERE id = ?').run(t.id, r.id);
      applyBooking(b, t, true);
    }
  };
  const applyBooking = (b, t, retry = false) => {
    const lead = leadOf(t); const ag = agencyOf(t);
    const who = lead?.name || ag?.name;
    if (!t || !who) {
      if (retry) return;
      event('booking', `A call was ${b.canceled ? 'canceled' : 'booked'} by ${b.name || '?'} (${b.email || 'no email'}), but ${AGENT_NAME} couldn't tell which partner it is.`);
      tellBadji(`Which partner is this call with?`, `${b.name || 'Someone'} (${b.email || 'no email'}) ${b.canceled ? 'canceled' : 'booked'} a call${b.label ? ` for ${b.label}` : ''}, and I couldn't match them to a partner. Open them in Partnerships and set the stage by hand.`);
      return;
    }
    if (b.canceled) {
      updThread(t.id, { status: 'replied' });
      if (t.lead_id) {
        const moved = db.prepare(`UPDATE partner_leads SET stage = 'replied', meeting_at = NULL, next_action = ?, next_action_on = ?, updated_at = datetime('now')
          WHERE id = ? AND stage = 'meeting' AND (meeting_at IS NULL OR ? IS NULL OR meeting_at = ?)`)
          .run(`${b.name || 'They'} canceled the call${b.label ? ` (${b.label})` : ''}: offer a new time.`, day(), t.lead_id, b.at, b.at).changes;
        if (moved) leadLog(t.lead_id, 'stage', `${b.name || 'They'} canceled the call${b.label ? ` for ${b.label}` : ''}, so moved back to replied.`);
      }
      event('booking', `${who}: the call was canceled.`);
      return;
    }
    updThread(t.id, { status: 'meeting' });
    db.prepare("UPDATE outreach_messages SET status = 'skipped', reason = 'They booked a call' WHERE thread_id = ? AND direction = 'out' AND status IN ('draft', 'queued') AND kind IN ('follow_up', 'first', 'revive')").run(t.id);
    if (t.lead_id) {
      setStage(t.lead_id, 'meeting');
      db.prepare("UPDATE partner_leads SET meeting_at = COALESCE(?, meeting_at), next_action = ?, next_action_on = ?, contact_name = COALESCE(contact_name, ?), updated_at = datetime('now') WHERE id = ? AND stage = 'meeting'")
        .run(b.at, `Call with ${b.name || 'them'}${b.label ? ` on ${b.label}` : ''}. The call sheet is in the notes.`, b.at ? b.at.slice(0, 10) : day(), b.name || null, t.lead_id);
      leadLog(t.lead_id, 'meeting', `${b.name || 'They'}${b.email ? ` (${b.email})` : ''} booked a call${b.label ? ` for ${b.label}` : ''}.`);
    }
    event('booking', `${who} booked a call${b.label ? ` for ${b.label}` : ''}.`);
  };
  const isBounce = (m) => /mailer-daemon|postmaster|mail delivery/i.test(`${m.from} ${m.fromName}`) || /undeliverable|delivery status notification|returned mail|failure notice|delivery has failed|nicht zustellbar|non remis/i.test(m.subject);
  const statsLine = (a) => {
    const s = agencyStats(a);
    const fam = db.prepare("SELECT COUNT(*) n FROM users WHERE ref_code = ? AND role = 'family' AND demo = 0 AND test_account = 0").get(a.code).n;
    return { ...s, families: fam, line: `${s.aupairs} au pairs joined with code ${a.code} (goal ${GOAL}), ${s.profiles} with a finished profile, ${fam} families, ${s.placements} placements` };
  };
  const handleInbound = async (m) => {
    if (mailbox?.address && m.from === mailbox.address.toLowerCase()) return;
    if (m.messageId && db.prepare("SELECT 1 FROM outreach_messages WHERE message_id = ? AND direction = 'in'").get(m.messageId)) return;
    const record = (t, kind, extra = {}) => Number(db.prepare(`INSERT INTO outreach_messages (thread_id, direction, kind, status, email, subject, text, message_id, category, summary)
      VALUES (?, 'in', ?, 'received', ?, ?, ?, ?, ?, ?)`).run(t?.id ?? null, kind, m.from, m.subject, m.text.slice(0, 20000), m.messageId, extra.category ?? null, extra.summary ?? null).lastInsertRowid);
    if (isBooking(m)) { await handleBooking(m, record); return; }
    // Calendar answers to the invite for a call booked in PairMundo: the booking already moved the pipeline.
    if (/^(?:accepted|declined|tentative(?:ly accepted)?|angenommen|abgelehnt|accepté|refusé|aceptado|rechazado|accettato|aceito|accepterat|godkänd)\s*:/i.test(m.subject || '')) {
      record(findThread(m), 'auto', { category: 'calendar_reply', summary: m.subject }); return;
    }
    if (isBounce(m)) {
      const addrs = [...new Set([...(m.failedRecipients || '').split(/[\s,]+/), ...(m.text.match(/[^\s<>"'():;,]+@[^\s<>"'():;,]+\.[a-z]{2,}/gi) || [])].map((x) => x.toLowerCase()))];
      const t = addrs.map((a) => db.prepare("SELECT * FROM outreach_threads WHERE lower(email) = ? ORDER BY id DESC").get(a)).find(Boolean);
      let kind = bounceKind(m.subject, m.text);
      // A second temporary bounce for the same address counts as permanent.
      if (kind === 'soft' && t && db.prepare("SELECT 1 FROM outreach_messages WHERE thread_id = ? AND direction = 'in' AND kind = 'bounce' AND category = 'soft_bounce'").get(t.id)) kind = 'hard';
      record(t, 'bounce', { category: kind === 'soft' ? 'soft_bounce' : 'hard_bounce', summary: t ? `${kind === 'soft' ? 'Temporary bounce' : 'Bounced'}: ${t.email}` : 'A bounce for an address we could not match.' });
      if (t && kind === 'soft') {
        // Send the same email once more tomorrow.
        const last = db.prepare("SELECT * FROM outreach_messages WHERE thread_id = ? AND direction = 'out' AND status = 'sent' ORDER BY id DESC LIMIT 1").get(t.id);
        if (last) {
          db.prepare(`INSERT INTO outreach_messages (thread_id, direction, kind, status, email, subject, text, image, note, send_after, reason, category)
            VALUES (?, 'out', ?, 'queued', ?, ?, ?, ?, ?, ?, ?, ?)`).run(t.id, last.kind, last.email, last.subject, last.text, last.image, last.note, iso(addDays(1)), RETRY, `retry:${last.id}`);
          if (t.lead_id) leadLog(t.lead_id, 'note', `The email to ${t.email} bounced for a temporary reason (${m.subject}). ${AGENT_NAME} tries once more tomorrow.`);
        }
      } else if (t) {
        suppress(t.email, 'Bounced');
        updThread(t.id, { status: 'bounced', researched_at: null });
        if (t.lead_id) {
          leadLog(t.lead_id, 'note', `The email to ${t.email} bounced. ${AGENT_NAME} is looking for another way to reach them.`);
          db.prepare('UPDATE partner_leads SET next_action = ? WHERE id = ?').run(`Email bounced: ${AGENT_NAME} is looking for another address.`, t.lead_id);
        } else event('bounce', `The email to partner agency ${agencyOf(t)?.name || t.email} bounced (${t.email}). Update their email under Agencies.`);
      }
      checkBounces();
      return;
    }
    const t = findThread(m);
    if (!t) { record(null, 'unmatched', { category: 'unmatched', summary: `From ${m.from}: ${m.subject}` }); return; }
    const inId = record(t, m.auto ? 'auto' : 'reply');
    // Whatever was about to go out to them was written before this; drop the cold ones.
    db.prepare(`UPDATE outreach_messages SET status = 'skipped', reason = 'They wrote in' WHERE thread_id = ? AND direction = 'out' AND status IN ('draft', 'queued') AND kind IN ('first', 'revive', 'follow_up')`).run(t.id);
    if (m.auto) {
      // Out of office: push the next follow-up a week, and say nothing.
      updThread(t.id, { resume_on: day(addDays(7)) });
      db.prepare("UPDATE outreach_messages SET category = 'out_of_office', summary = 'Automatic reply' WHERE id = ?").run(inId);
      return;
    }
    updThread(t.id, { last_reply_at: iso(), status: t.status === 'stopped' ? 'stopped' : 'replied' });
    if (t.lead_id) { setStage(t.lead_id, 'replied'); leadLog(t.lead_id, 'reply', `${m.from} replied: "${m.subject}"`); }
    if (t.status === 'stopped') return;
    const lead = leadOf(t); const ag = agencyOf(t);
    const st = ag ? statsLine(ag) : null;
    const who = ag ? `${ag.name}, a partner agency already on PairMundo (code ${ag.code}, works as ${ag.network_side || 'not set'}, country ${ag.country || '?'})`
      : `${lead?.name || m.from} (${lead?.kind || 'unknown type'}, ${lead?.country || 'country unknown'}, website ${lead?.website || 'unknown'}). Notes: ${(lead?.notes || '').slice(0, 1500)}. Objections so far: ${lead?.objection || 'none'}`;
    let d;
    try { d = await brain.handleReply({ who, history: historyOf(t), inbound: m, calendar: calendar(t), stats: st?.line }); }
    catch (e) { d = { category: 'other', action: 'escalate', summary: `The agent could not read this reply (${e.message}).`, reply_text: '', image: 'swipe-match-chat.jpg', escalate_reason: 'The automatic answer failed.' }; }
    db.prepare('UPDATE outreach_messages SET category = ?, summary = ? WHERE id = ?').run(d.category, d.summary, inId);
    await applyDecision(t, d, m);
  };
  const applyDecision = async (t, d, m) => {
    const lead = leadOf(t);
    const name = lead?.name || agencyOf(t)?.name || t.email;
    if (d.pain_point && lead) db.prepare("UPDATE partner_leads SET objection = ? WHERE id = ? AND ? <> ''").run(d.pain_point.slice(0, 500), lead.id, d.category === 'objection' || d.category === 'decline' ? d.pain_point : '');
    if (d.category === 'unsubscribe' || d.action === 'stop') {
      suppress(t.email, 'Asked not to be contacted');
      setStage(t.lead_id, 'declined', { objection: 'Asked not to be contacted', next_action: null, next_action_on: null });
      event('unsubscribe', `${t.email} asked not to be contacted.`);
      return;
    }
    if (d.onepager?.headline) updThread(t.id, { onepager: JSON.stringify(d.onepager) });
    if (d.callsheet) updThread(t.id, { callsheet: d.callsheet });
    if (d.category === 'referral' && validEmail(d.new_contact_email) && !suppressed(d.new_contact_email) && !knownEmails().has(normEmail(d.new_contact_email))) {
      const id = db.prepare(`INSERT INTO partner_leads (name, country, kind, website, email, lang, source, notes) VALUES (?,?,?,?,?,?, 'agent-referral', ?)`)
        .run(lead?.name || name, lead?.country ?? null, lead?.kind ?? 'host', lead?.website ?? null, normEmail(d.new_contact_email), lead?.lang ?? null, `Referred by ${t.email}: ${d.summary}`).lastInsertRowid;
      leadLog(Number(id), 'note', `Referred by ${t.email}.`);
    }
    if (d.resume_on && /^\d{4}-\d{2}-\d{2}$/.test(d.resume_on)) updThread(t.id, { resume_on: d.resume_on, status: 'snoozed' });
    // Any real answer from them is a reply on the dashboard, whatever it says (a no is recorded as declined below).
    if (!['unsubscribe', 'out_of_office'].includes(d.category)) setStage(t.lead_id, 'replied');
    if (d.stage === 'meeting' || d.category === 'booked') { setStage(t.lead_id, 'meeting'); updThread(t.id, { status: 'meeting' }); }
    if (d.action === 'escalate') {
      addOut(t, { kind: 'reply', text: d.reply_text || '', image: d.image, status: 'held', reason: d.escalate_reason, category: d.category, summary: d.summary });
      updThread(t.id, { status: 'escalated' });
      event('escalated', `${name}: ${d.escalate_reason}`);
      tellBadji(`Needs you: ${name}`, `${name} (${t.email}) replied, and this one is yours: ${d.escalate_reason}\n\nWhat they said, in short: ${d.summary}\n\nTheir email:\n${m.text.slice(0, 3000)}\n\nThe agent suggests this answer (send it, change it, or answer yourself from the mailbox):\n\n${d.reply_text || '(no suggestion)'}`);
      return;
    }
    if (['reply', 'close', 'wait'].includes(d.action) && d.reply_text) {
      // Answers go out a little later, like a person reading their inbox.
      const delay = Number(process.env.OUTREACH_REPLY_DELAY_MS ?? (5 + Math.random() * 20) * 60000);
      addOut(t, { kind: 'reply', text: d.reply_text, image: d.image, sendAfter: new Date(now().getTime() + delay).toISOString(), category: d.category, summary: d.summary });
      if (mode() !== 'auto') tellBadji(`A reply to ${name} is waiting for your OK`, `${name} wrote: ${d.summary}\n\nThe agent's answer is ready to approve:\n\n${d.reply_text}`);
    }
    if (d.action === 'close' || (d.category === 'decline' && d.action !== 'reply')) {
      updThread(t.id, { status: 'closed' });
      setStage(t.lead_id, 'declined', { objection: d.pain_point?.slice(0, 500) || 'Said no after one reframe' });
    }
    if (['interested', 'question'].includes(d.category) && d.action === 'reply') {
      setStage(t.lead_id, 'replied', { next_action: 'Booking link sent: watch for the meeting.', next_action_on: day(addDays(CHASE_AFTER)) });
      if (d.callsheet) {
        if (lead) db.prepare('UPDATE partner_leads SET notes = trim(coalesce(notes, \'\') || ?) WHERE id = ?').run(`\n\nCall sheet (${AGENT_NAME}, ${day()}):\n${d.callsheet}`.slice(0, 5000), lead.id);
        tellBadji(`${name} is interested`, `${name} (${t.email}) is interested. ${AGENT_NAME} answered their questions${t.onepager || d.onepager?.headline ? ` with a one-pager made for them: ${publicBase()}/partner-summary/${t.token}` : ''}.\n\nCall sheet:\n\n${d.callsheet}`);
      }
    }
  };
  const pollInbox = async () => {
    if (!mailbox) return 0;
    const msgs = await mailbox.fetchNew(Number(get('last_uid', 0)));
    for (const m of msgs) {
      try { await handleInbound(m); } catch (e) { event('error', `Reading ${m.from}: ${e.message}`); }
      set('last_uid', Math.max(Number(get('last_uid', 0)), m.uid));
    }
    return msgs.length;
  };

  // ---------- after a call ----------
  // Badji logs how a call went in a few words (Partnerships > the partner); Mundi reads the notes with everything it knows
  // about them, sets the next step and its date, moves the stage, and drafts the email that follows the call. That email
  // always waits for his OK, since it confirms what he said on the call.
  const meetingPlanning = new Set();
  const meetingView = (x) => {
    const msg = x.message_id ? db.prepare('SELECT * FROM outreach_messages WHERE id = ?').get(x.message_id) : null;
    return { id: x.id, lead_id: x.lead_id, held_on: x.held_on, outcome: x.outcome, outcome_label: MEETING_OUTCOMES[x.outcome] || x.outcome, notes: x.notes, status: x.status,
      error: x.error, created_at: x.created_at, user_name: x.user_id ? db.prepare('SELECT name FROM users WHERE id = ?').get(x.user_id)?.name ?? null : null,
      plan: x.plan ? JSON.parse(x.plan) : null, email: msg ? messageView(msg) : null };
  };
  const isDay = (v) => /^\d{4}-\d{2}-\d{2}$/.test(String(v || '')) && !Number.isNaN(Date.parse(v));
  const planMeeting = async (id) => {
    if (meetingPlanning.has(id)) return null;
    meetingPlanning.add(id);
    try {
      const mt = db.prepare('SELECT * FROM partner_meetings WHERE id = ?').get(id);
      if (!mt || mt.status !== 'planning') return null;
      const lead = db.prepare('SELECT * FROM partner_leads WHERE id = ?').get(mt.lead_id);
      if (!lead) { db.prepare("UPDATE partner_meetings SET status = 'failed', error = 'The partner was deleted.' WHERE id = ?").run(id); return null; }
      let t = db.prepare('SELECT * FROM outreach_threads WHERE lead_id = ? ORDER BY id DESC').get(lead.id);
      const earlier = db.prepare('SELECT * FROM partner_meetings WHERE lead_id = ? AND id < ? ORDER BY id').all(lead.id, id)
        .map((x) => `${x.held_on} (${MEETING_OUTCOMES[x.outcome] || x.outcome}): ${x.notes || ''}`).join('\n');
      const input = { lead: { ...lead, lang: langOf(lead) }, outcome: mt.outcome, notes: mt.notes, heldOn: mt.held_on, today: day(), history: t ? historyOf(t) : '', earlier, calendar: calendar() };
      let p; let note = null;
      try { p = brain.afterMeeting ? await brain.afterMeeting(input) : null; } catch (e) { note = `Claude couldn't plan this one (${e.message}), so this is the plain version: check it before it goes.`; }
      if (!p) p = await fallbackBrain.afterMeeting(input);
      // What Mundi decided, applied to the pipeline.
      const nextOn = isDay(p.next_action_on) && p.next_action_on >= day() ? p.next_action_on : day(addDays(2));
      const fields = { next_action: str(p.next_action, 300) || null, next_action_on: nextOn };
      if (p.pain_point) fields.objection = String(p.pain_point).slice(0, 500);
      fields.notes = `${lead.notes ? `${lead.notes}\n\n` : ''}Call ${mt.held_on} (${MEETING_OUTCOMES[mt.outcome] || mt.outcome}): ${mt.notes || ''}`.slice(-5000);
      if (mt.outcome === 'no_show' && lead.stage === 'meeting') {
        // The call didn't happen: back to replied, so it isn't counted as a meeting until a new time is booked.
        db.prepare("UPDATE partner_leads SET stage = 'replied', updated_at = datetime('now') WHERE id = ?").run(lead.id);
        leadLog(lead.id, 'stage', "The call didn't happen, so moved back to replied until a new time is booked.");
      } else if (p.stage === 'declined') setStage(lead.id, 'declined');
      else if (p.stage === 'agreement' || p.stage === 'meeting') setStage(lead.id, p.stage);
      const keys = Object.keys(fields);
      db.prepare(`UPDATE partner_leads SET ${keys.map((k) => `${k} = ?`).join(', ')}, updated_at = datetime('now') WHERE id = ?`).run(...keys.map((k) => fields[k]), lead.id);
      // The email that follows the call, in the same thread when there is one.
      let msgId = null; let noEmail = null;
      if (!p.email?.text) noEmail = 'Mundi wrote no email for this one.';
      else if (!lead.email || !validEmail(lead.email)) noEmail = 'There is no email address for them: add one under Contact details and log again, or send it yourself.';
      else if (suppressed(lead.email)) noEmail = `${lead.email} is on the do-not-contact list, so there is no email.`;
      else {
        if (!t || normEmail(t.email) !== normEmail(lead.email) || t.status === 'bounced') t = newThread({ leadId: lead.id, email: lead.email, purpose: 'prospect' });
        // A call replaces whatever cold email was still waiting.
        db.prepare("UPDATE outreach_messages SET status = 'skipped', reason = 'Replaced by the email after the call' WHERE thread_id = ? AND direction = 'out' AND status IN ('draft', 'queued') AND kind IN ('first', 'revive', 'follow_up', 'recap')").run(t.id);
        updThread(t.id, { status: p.stage === 'declined' ? 'closed' : 'meeting', ...(p.onepager?.headline ? { onepager: JSON.stringify(p.onepager) } : {}), ...(t.subject ? {} : { subject: p.email.subject || null }) });
        t = thread(t.id);
        msgId = addOut(t, { kind: 'recap', subject: t.root_message_id ? null : (p.email.subject || null), text: p.email.text, image: MEDIA[p.email.image] ? p.email.image : 'swipe-match-chat.jpg',
          status: 'draft', category: 'meeting', summary: `After the call: ${p.summary || MEETING_OUTCOMES[mt.outcome]}` });
      }
      const plan = { summary: p.summary || '', next_action: fields.next_action, next_action_on: nextOn, stage: p.stage || '', tasks: (p.tasks || []).filter(Boolean).slice(0, 8),
        onepager: t?.onepager && p.onepager?.headline ? `/partner-summary/${t.token}` : null, no_email: noEmail, note, ai: !!brain.ai && !note };
      db.prepare("UPDATE partner_meetings SET status = 'planned', plan = ?, message_id = ?, error = NULL WHERE id = ?").run(JSON.stringify(plan), msgId, id);
      leadLog(lead.id, 'note', `Planned after the call: ${plan.next_action || 'next step set'} (due ${nextOn}).${msgId ? ' The email after the call is waiting for your OK.' : ''}${plan.tasks.length ? ` For you: ${plan.tasks.join('; ').replace(/\.+$/, '')}.` : ''}`);
      event('meeting', `${lead.name}: planned the next steps after the call.`);
      tellBadji(`After your call with ${lead.name}`, [`${plan.summary}`, '', `Next step: ${plan.next_action} (due ${nextOn}).`,
        plan.tasks.length ? `\nFor you:\n${plan.tasks.map((x) => `- ${x}`).join('\n')}` : '',
        msgId ? `\nThe email after the call is ready for your OK (Partnerships > ${lead.name}, or ${AGENT_NAME}):\n\n${p.email.text}` : noEmail ? `\n${noEmail}` : '',
        plan.onepager ? `\nTheir one-pager: ${publicBase()}${plan.onepager}` : '', `\nOpen ${lead.name}: ${publicBase()}/#/pipeline/lead/${lead.id}`].filter((x) => x !== '').join('\n'));
      return meetingView(db.prepare('SELECT * FROM partner_meetings WHERE id = ?').get(id));
    } catch (e) {
      db.prepare("UPDATE partner_meetings SET status = 'failed', error = ? WHERE id = ?").run(String(e.message).slice(0, 300), id);
      event('error', `Planning after a call: ${e.message}`);
      return null;
    } finally { meetingPlanning.delete(id); }
  };
  /** Calls that passed without notes, for the daily summary. */
  const callsToLog = () => db.prepare(`SELECT l.id, l.name, l.meeting_at FROM partner_leads l WHERE l.stage = 'meeting' AND l.meeting_at IS NOT NULL
      AND l.meeting_at >= datetime('now', '-14 days') AND NOT EXISTS (SELECT 1 FROM partner_meetings m WHERE m.lead_id = l.id AND m.created_at >= substr(l.meeting_at, 1, 10))`).all()
    .filter((l) => l.meeting_at.slice(0, 16) < new Date(now()).toLocaleString('sv-SE', { timeZone: HOME_TZ, hour12: false }).slice(0, 16));

  // ---------- planning the day ----------
  const leadOk = (l, known) => l.email && validEmail(l.email) && !suppressed(l.email) && !known.has(normEmail(l.email));
  const draftFirst = async (l, purpose) => {
    const t = newThread({ leadId: l.id, email: l.email, purpose });
    try {
      const pitch = (l.notes || '').match(/Pitch: ([^\n]+)/)?.[1] || null;
      const e = await brain.firstEmail({ lead: { ...l, lang: langOf(l) }, revive: purpose === 'revive', calendar: calendar(t), prepared: pitch });
      addOut(t, { kind: purpose === 'revive' ? 'revive' : 'first', subject: e.subject, text: e.text, image: MEDIA[e.image] ? e.image : 'swipe-match-chat.jpg' });
      updThread(t.id, { subject: e.subject });
    } catch (err) {
      db.prepare('DELETE FROM outreach_threads WHERE id = ?').run(t.id);
      throw err;
    }
  };
  const plan = async () => {
    const today = day();
    const known = knownEmails();
    // 1. Follow-ups that are due, in the same thread.
    const threads = db.prepare("SELECT * FROM outreach_threads WHERE status IN ('active', 'snoozed', 'replied') AND step > 0").all();
    for (const t of threads) {
      if (pending(t).length) continue;
      if (t.resume_on && t.resume_on > today) continue;
      const lead = leadOf(t);
      if (!lead && t.purpose !== 'partner') continue;
      const since = (t.first_sent_at || t.created_at).slice(0, 10);
      if (t.status === 'snoozed') {
        // They asked us to come back later: one check-in, then wait for them.
        await queueFollowUp(t, lead, 1); updThread(t.id, { status: 'waiting', resume_on: null }); continue;
      }
      if (t.status === 'replied') {
        // We answered and they went quiet: one gentle chase, then leave it.
        const lastOut = db.prepare("SELECT max(sent_at) s FROM outreach_messages WHERE thread_id = ? AND direction = 'out' AND status = 'sent'").get(t.id).s;
        if (!t.chased_at && lastOut && (!t.last_reply_at || lastOut > t.last_reply_at) && daysBetween(lastOut.slice(0, 10), today) >= CHASE_AFTER && t.purpose !== 'partner') {
          await queueFollowUp(t, lead, 1); updThread(t.id, { chased_at: iso(), status: 'waiting' });
        }
        continue;
      }
      const age = daysBetween(since, today);
      const steps = t.purpose === 'revive' ? [REVIVE_GAP] : t.purpose === 'partner' ? [] : FOLLOW_UPS;
      const next = steps[t.step - 1];
      if (next == null) {
        if (t.purpose !== 'partner' && age >= (steps.at(-1) ?? 0) + 3) {
          updThread(t.id, { status: 'done' });
          if (t.lead_id && !t.last_reply_at) {
            db.prepare("UPDATE partner_leads SET next_action = ?, next_action_on = NULL WHERE id = ? AND stage = 'contacted'").run(`No reply after ${t.step} emails. ${AGENT_NAME} has stopped; try another person or channel.`, t.lead_id);
            leadLog(t.lead_id, 'note', `No reply after ${t.step} emails, so ${AGENT_NAME} stopped writing.`);
          }
        }
        continue;
      }
      if (age >= next) await queueFollowUp(t, lead, t.purpose === 'revive' ? 2 : t.step);
    }
    // 2. New first emails up to today's cap, on weekdays.
    if (mode() === 'paused' || (!process.env.OUTREACH_ANY_TIME && ['Sat', 'Sun'].includes(new Intl.DateTimeFormat('en-GB', { timeZone: HOME_TZ, weekday: 'short' }).format(now())))) return;
    const waiting = db.prepare(`SELECT COUNT(*) n FROM outreach_messages WHERE direction = 'out' AND status IN ('draft', 'queued') AND kind IN (${COLD.map(() => '?').join(',')})`).get(...COLD).n;
    let room = capToday() - sentToday() - waiting;
    if (room <= 0) return;
    const fresh = db.prepare("SELECT * FROM partner_leads WHERE stage = 'target' AND email IS NOT NULL AND email <> '' AND (owner_id IS NULL OR owner_id IN (SELECT id FROM users WHERE role = 'admin')) ORDER BY coalesce(source, '') = 'agent-scout', created_at, id LIMIT 200").all().filter((l) => leadOk(l, known));
    const old = db.prepare(`SELECT * FROM partner_leads WHERE stage = 'contacted' AND replied_at IS NULL AND email IS NOT NULL AND email <> ''
      AND (contacted_at IS NULL OR contacted_at <= ?) AND (owner_id IS NULL OR owner_id IN (SELECT id FROM users WHERE role = 'admin')) ORDER BY contacted_at, id LIMIT 200`).all(day(addDays(-21))).filter((l) => leadOk(l, known));
    // Half the room for agencies first emailed in October without an answer, while there are any.
    const picks = [...old.slice(0, Math.floor(room / 2)), ...fresh].slice(0, room);
    if (picks.length < room) picks.push(...old.slice(Math.floor(room / 2), Math.floor(room / 2) + room - picks.length));
    // Writing takes a while: a few per run, the rest next run.
    for (const l of picks.slice(0, 3)) {
      try { await draftFirst(l, l.stage === 'contacted' ? 'revive' : 'prospect'); room--; } catch (e) { event('error', `Writing to ${l.name}: ${e.message}`); break; }
    }
  };
  const queueFollowUp = async (t, lead, step) => {
    const e = await brain.followUp({ lead: { ...(lead || agencyOf(t) || {}), lang: langOf(lead || agencyOf(t)) }, step, history: historyOf(t), calendar: calendar(t) });
    // Information first: the first follow-up brings a one-page overview made for them, unless they already have one.
    if (e.onepager?.headline && !t.onepager) updThread(t.id, { onepager: JSON.stringify(e.onepager) });
    addOut(t, { kind: 'follow_up', text: e.text, image: MEDIA[e.image] ? e.image : 'swipe-match-chat.jpg' });
  };

  // ---------- partner care ----------
  const health = async ({ nudge = true } = {}) => {
    const out = { settled: [], works_as: [], nudged: [], checked_in: [], logins: [], rows: [] };
    if (settleWaitingAccounts) {
      try { out.settled = settleWaitingAccounts() || []; } catch (e) { event('error', `Settling accounts: ${e.message}`); }
    }
    const agencies = db.prepare(`SELECT a.*, u.email account_email, u.lang user_lang, u.last_active_at FROM ambassadors a LEFT JOIN users u ON u.id = a.user_id
      WHERE a.kind = 'agency' AND a.active = 1 AND a.demo = 0 ORDER BY a.name`).all();
    for (const a of agencies) {
      // "Works as" from what we knew when we courted them.
      if (!a.network_side) {
        const lead = db.prepare("SELECT kind FROM partner_leads WHERE ambassador_id = ? AND kind IN ('sending', 'host') ORDER BY id LIMIT 1").get(a.id);
        if (lead) { db.prepare('UPDATE ambassadors SET network_side = ? WHERE id = ?').run(lead.kind, a.id); a.network_side = lead.kind; out.works_as.push(a.name); }
      }
      const s = statsLine(a);
      const recent = db.prepare("SELECT COUNT(*) n FROM users WHERE ref_code = ? AND role = 'aupair' AND demo = 0 AND test_account = 0 AND created_at >= datetime('now', '-14 days')").get(a.code).n;
      const quietDays = a.last_active_at ? Math.floor((Date.now() - Date.parse(`${a.last_active_at.replace(' ', 'T')}Z`)) / 86400000) : null;
      const issues = [];
      if (!a.user_id) issues.push('they have no account on PairMundo yet, so they cannot see their page and numbers (send the sign-up link)');
      if (s.aupairs === 0) issues.push(`none of their au pairs have joined yet (goal ${GOAL})`);
      else if (s.aupairs < GOAL) issues.push(`${s.aupairs} of the ${GOAL} au pairs we aim for`);
      if (s.aupairs > 0 && recent === 0) issues.push('no new au pairs in the last 14 days');
      if (s.aupairs - s.profiles >= 3) issues.push(`${s.aupairs - s.profiles} au pairs have not finished their profile (photo and a few lines), so families can't see them`);
      if (quietDays != null && quietDays >= 14) issues.push(`nobody from the agency has opened PairMundo for ${quietDays} days`);
      if (!a.network_side) issues.push('"Works as" is not set (sending, host or both)');
      out.rows.push({ id: a.id, name: a.name, code: a.code, country: a.country, account: !!a.user_id, side: a.network_side || null, aupairs: s.aupairs, profiles: s.profiles,
        families: s.families, placements: s.placements, new_14d: recent, last_seen_days: quietDays, issues, nudged_at: a.nudge_emailed_at });
      const row = out.rows.at(-1);
      // Every agency hears from us: a push when something needs it (at most every 14 days), otherwise a check-in a week
      // after joining and then monthly. nudge_emailed_at is the last time we wrote to them, whichever it was.
      const sinceLast = a.nudge_emailed_at ? daysBetween(a.nudge_emailed_at.slice(0, 10), day()) : null;
      const sinceJoin = daysBetween(String(a.created_at || day()).slice(0, 10), day());
      const onTrack = !issues.length || (s.aupairs >= GOAL && recent > 0 && (quietDays ?? 0) < 14);
      // Agencies that need a push alternate: a nudge, then a check-in (so it never feels like nagging).
      const lastKind = db.prepare("SELECT m.kind FROM outreach_messages m JOIN outreach_threads t ON t.id = m.thread_id WHERE t.ambassador_id = ? AND m.kind IN ('nudge', 'checkin') AND m.status = 'sent' ORDER BY m.id DESC LIMIT 1").get(a.id)?.kind;
      const kind = !onTrack ? (sinceLast == null || sinceLast >= NUDGE_EVERY ? (lastKind === 'nudge' ? 'checkin' : 'nudge') : null)
        : (sinceLast == null ? sinceJoin >= CHECKIN_FIRST : sinceLast >= CHECKIN_EVERY) ? 'checkin' : null;
      row.next = kind ? 'now' : sinceLast == null ? `in ${CHECKIN_FIRST - sinceJoin} d` : `in ${Math.max(1, (onTrack ? CHECKIN_EVERY : NUDGE_EVERY) - sinceLast)} d`;
      if (!nudge || !kind) continue;
      const to = a.account_email || a.invite_email;
      let th = db.prepare("SELECT * FROM outreach_threads WHERE ambassador_id = ? AND purpose = 'partner' ORDER BY id DESC").get(a.id);
      if (th && pending(th).some((m) => ['nudge', 'checkin'].includes(m.kind))) continue;
      if (to && suppressed(to)) continue;
      // An open conversation with them (a question we're answering, or one with Badji) beats a scheduled email.
      if (th && ['escalated', 'replied'].includes(th.status) && th.last_reply_at && daysBetween(th.last_reply_at.slice(0, 10), day()) < NUDGE_EVERY) continue;
      th ??= newThread({ ambassadorId: a.id, email: to || `agency-${a.id}@no-email.invalid`, purpose: 'partner' });
      let n = null;
      if (kind === 'nudge') {
        try { n = await brain.nudge({ agency: { ...a, lang: langOf(a) }, stats: s.line, issues, calendar: calendar(th) }); } catch (e) { event('error', `Nudge for ${a.name}: ${e.message}`); }
        n ??= fallbackNudge(a, s);
      } else {
        const done = db.prepare("SELECT COUNT(*) n FROM outreach_messages WHERE thread_id = ? AND kind = 'checkin' AND status = 'sent'").get(th.id).n;
        const args = { agency: { ...a, lang: langOf(a) }, stats: s.line, issues, calendar: calendar(th), welcome: sinceLast == null, offerCall: done % 3 === 2 || sinceLast == null, history: historyOf(th) };
        try { n = await brain.checkin(args); } catch (e) { event('error', `Check-in for ${a.name}: ${e.message}`); }
        n ??= fallbackCheckin(a, s, args, th);
      }
      const msg = { kind, subject: n.subject, text: n.text, image: MEDIA[n.image] ? n.image : kind === 'nudge' ? 'we-upload-your-au-pairs.jpg' : 'swipe-match-chat.jpg', note: (n.in_app_note || '').slice(0, 240) || null };
      if (!to) {
        // No email: only the in-app note, if they have an account.
        if (!a.user_id || !msg.note) continue;
        msg.text = msg.note;
      }
      const id = addOut(th, msg);
      if (!to) db.prepare('UPDATE outreach_messages SET email = NULL WHERE id = ?').run(id);
      (kind === 'nudge' ? out.nudged : out.checked_in).push(a.name);
    }
    // People waiting days for an agency to let them in: remind the agency.
    for (const l of pendingLogins()) {
      if (daysBetween(String(l.created_at).slice(0, 10), day()) < 3) continue;
      const owner = db.prepare('SELECT user_id FROM ambassadors WHERE id = ?').get(l.ambassador_id)?.user_id;
      if (owner) { notify(owner, 'agency', '{name} is waiting for you to approve their login to your agency page.', { name: l.name }, '#/agency'); out.logins.push(`${l.name} → ${l.agency}`); }
      else out.logins.push(`${l.name} → ${l.agency} (no agency account: approve it in Admin)`);
    }
    set('health', JSON.stringify({ at: iso(), ...out }));
    event('health', `Checked ${out.rows.length} agencies: ${out.nudged.length} nudged, ${out.checked_in.length} check-ins, ${out.settled.length} accounts settled, ${out.works_as.length} "Works as" set.`);
    return out;
  };
  const fallbackNudge = (a, s) => ({
    subject: s.aupairs ? `${a.name} on PairMundo: ${s.aupairs} au pairs so far` : `Let's get ${a.name}'s au pairs on PairMundo`,
    text: [`Hi ${a.contact_name ? a.contact_name.split(' ')[0] : `${a.name} team`},`,
      s.aupairs ? `${s.aupairs} au pairs have joined with your code ${a.code} so far, thank you. We aim for at least ${GOAL} from each partner agency, so families have plenty of your candidates to choose from.`
        : `Your agency is set up with the code ${a.code}, but none of your au pairs are on PairMundo yet, so the families signing up every day can't see them.`,
      "As a one-time free help, we'll upload them for you: send me a simple list with each au pair's name and email, and we invite everyone in your name, tagged to your agency. It takes you about 10 minutes.",
      'Could you send me your list this week?', 'Warm regards,\nBadji'].join('\n\n'),
    in_app_note: `Send Badji a list of your au pairs and we'll invite them for you with your code {code}. It's free and takes 10 minutes.`,
    image: 'we-upload-your-au-pairs.jpg',
  });

  const fallbackCheckin = (a, s, { welcome, offerCall }, th = null) => ({
    subject: welcome ? `Welcome to PairMundo, ${a.name}: how is it going?` : `${a.name} on PairMundo: a quick check-in`,
    text: [`Hi ${a.contact_name ? a.contact_name.split(' ')[0] : `${a.name} team`},`,
      welcome ? `It's been about a week since ${a.name} joined PairMundo, so I wanted to check in. How have the first days been, and is anything unclear?`
        : `A quick check-in from PairMundo. ${s.aupairs ? `${s.aupairs} au pairs have joined with your code ${a.code} so far${s.placements ? `, and ${s.placements} placements have started` : ''}. Thank you.` : `Your code ${a.code} is ready whenever your au pairs are.`}`,
      'Is there anything your au pairs or families keep asking about, or something that would make PairMundo more useful for you? Just reply here.',
      offerCall ? `If it's easier to talk, you can book a 15-minute catch-up with me here: ${calendar(th)}` : null,
      'Warm regards,\nBadji'].filter(Boolean).join('\n\n'),
    in_app_note: 'Badji is checking in: how is PairMundo working for you? Reply to his email or write to him anytime.',
    image: 'swipe-match-chat.jpg',
  });

  // ---------- scouting ----------
  const scout = async () => {
    const week = Math.floor(Date.parse(day()) / (7 * 86400000));
    const region = REGIONS[week % REGIONS.length];
    const leads = db.prepare('SELECT name, email, website FROM partner_leads').all();
    const ambs = db.prepare("SELECT name, website FROM ambassadors WHERE kind = 'agency'").all();
    const names = new Set([...leads, ...ambs].map((x) => nameKey(x.name)));
    const hosts = new Set([...leads, ...ambs].map((x) => siteHost(x.website)).filter(Boolean));
    const emails = new Set(leads.map((x) => normEmail(x.email)).filter(Boolean));
    const res = await brain.scout({ region, known: [...leads, ...ambs].map((x) => x.name) });
    const added = [];
    for (const x of res?.leads || []) {
      const email = normEmail(x.email);
      if (!x.name || !validEmail(email) || emails.has(email) || suppressed(email) || names.has(nameKey(x.name)) || (x.website && hosts.has(siteHost(x.website)))) continue;
      db.prepare(`INSERT INTO partner_leads (name, country, kind, website, email, lang, source, notes, stage) VALUES (?,?,?,?,?,?, 'agent-scout', ?, 'target')`)
        .run(String(x.name).slice(0, 200), /^[A-Z]{2}$/i.test(x.country) ? x.country.toUpperCase() : null, x.kind || 'host', x.website || null, email,
          /^[a-z]{2}$/i.test(x.lang) ? x.lang.toLowerCase() : null, `Found by ${AGENT_NAME} (${region}): ${x.why || ''}`.slice(0, 2000));
      emails.add(email); names.add(nameKey(x.name));
      added.push(x.name);
      if (added.length >= 15) break;
    }
    set('scout', JSON.stringify({ at: iso(), region, added }));
    event('scout', `Scouted ${region}: ${added.length} new (${added.join(', ') || 'none'}).`);
    return { region, added };
  };

  // ---------- the master list, once ----------
  const importMaster = () => {
    const file = process.env.OUTREACH_MASTER_FILE || join(HERE, 'outreach-data', 'master.json');
    if (get('master_imported') || !existsSync(file)) return 0;
    const data = JSON.parse(readFileSync(file, 'utf8'));
    for (const x of data.suppress || []) suppress(x.value, x.reason || 'From the master list');
    let added = 0;
    for (const r of data.leads || data) {
      const email = normEmail(r.email);
      if (!r.name || !validEmail(email) || db.prepare('SELECT 1 FROM partner_leads WHERE lower(email) = ?').get(email)) continue;
      db.prepare(`INSERT INTO partner_leads (name, country, kind, website, email, lang, source, notes, stage, contacted_at, contact_name) VALUES (?,?,?,?,?,?,?,?,?,?,?)`)
        .run(r.name, r.country || null, r.kind || 'host', r.website || null, email, r.lang || null, r.source || 'master list', r.notes || null, r.stage === 'contacted' ? 'contacted' : 'target',
          r.stage === 'contacted' ? (r.contacted_at || '2026-10-20') : null, r.contact_name || null);
      added++;
    }
    set('master_imported', iso());
    event('import', `Imported ${added} leads from the master list.`);
    return added;
  };

  // ---------- after a permanent bounce: find another way in ----------
  const hasMx = async (domain) => { if (!domain) return false; const k = `mx:${domain}`; const c = get(k); if (c) return c === '1'; const ok = await resolveMx(domain); set(k, ok ? '1' : '0'); return ok; };
  const research = async () => {
    const t = db.prepare("SELECT * FROM outreach_threads WHERE status = 'bounced' AND researched_at IS NULL AND lead_id IS NOT NULL ORDER BY id LIMIT 1").get();
    if (!t) return null;
    updThread(t.id, { researched_at: iso() });
    const lead = leadOf(t);
    if (!lead || ['declined', 'signed', 'active'].includes(lead.stage)) return null;
    const threads = db.prepare('SELECT * FROM outreach_threads WHERE lead_id = ? ORDER BY id').all(lead.id);
    const tried = [...new Set(threads.map((x) => normEmail(x.email)))];
    const known = knownEmails();
    // What earlier research found and hasn't been tried yet comes first; then a fresh search.
    let found = threads.flatMap((x) => { try { return JSON.parse(x.leads_left || '[]'); } catch { return []; } });
    let channels = { contact_form: '', other_channels: [], notes: '' };
    const fresh = async () => {
      if (!brain.findContact) return [];
      try {
        const r = await brain.findContact({ lead: { ...lead, lang: langOf(lead) }, bounced: t.email, tried });
        if (!r) return [];
        channels = { contact_form: r.contact_form || '', other_channels: r.other_channels || [], notes: r.notes || '' };
        return (r.emails || []).map((e) => ({ email: normEmail(e.email), source: e.source_url || e.where, who: e.who || '', where: e.where || 'other' }));
      } catch (e) { event('error', `Looking for another address for ${lead.name}: ${e.message}`); return []; }
    };
    const usable = async (list) => {
      const out = [];
      for (const c of list) {
        if (!c.email || !validEmail(c.email) || tried.includes(c.email) || suppressed(c.email) || known.has(c.email) || out.some((o) => o.email === c.email)) continue;
        if (!(await hasMx(domainOf(c.email)))) continue; // a domain that can't receive mail would only bounce again
        out.push(c);
      }
      return out;
    };
    let candidates = await usable(found);
    if (!candidates.length) candidates = await usable(await fresh());
    // Last resort: the usual business addresses on their own domain, if it receives mail.
    if (!candidates.length) {
      const dom = siteHost(lead.website || '') || (!FREEMAIL.has(domainOf(t.email)) ? domainOf(t.email) : '');
      if (dom && !FREEMAIL.has(dom)) candidates = await usable(GUESS_LOCALS.map((l) => ({ email: `${l}@${dom}`, source: `a common address on ${dom}`, who: '', where: 'guess' })));
    }
    const attempts = tried.length;
    if (!candidates.length || attempts >= MAX_CONTACT_TRIES) {
      // Hand it over with every other way in we know of (a fresh look if this round didn't search).
      if (!channels.contact_form && !channels.other_channels.length) await fresh();
      const ways = [channels.contact_form && `contact form ${channels.contact_form}`, ...channels.other_channels.map((c) => `${c.type} ${c.value}`)].filter(Boolean);
      const next = `Couldn't reach by email after ${attempts} address${attempts === 1 ? '' : 'es'}.${ways.length ? ` Try: ${ways.join('; ')}.` : ''}`;
      db.prepare('UPDATE partner_leads SET next_action = ? WHERE id = ?').run(next.slice(0, 480), lead.id);
      leadLog(lead.id, 'note', `${next}${channels.notes ? ` What I checked: ${channels.notes}` : ''}`);
      event('unreachable', `${lead.name}: ${next}`);
      return { lead: lead.name, found: null };
    }
    const [pick, ...rest] = candidates;
    updThread(t.id, { leads_left: JSON.stringify(rest.slice(0, 6)) });
    db.prepare('UPDATE partner_leads SET email = ?, next_action = ? WHERE id = ?').run(pick.email, `Writing to ${pick.email} after the old address bounced.`, lead.id);
    leadLog(lead.id, 'note', `Found ${pick.email}${pick.who ? ` (${pick.who})` : ''}${pick.where === 'guess' ? ', a common address on their own domain (it receives mail)' : ` on ${pick.source}`}. Writing to it.${channels.notes ? ` What I checked: ${channels.notes}` : ''}`);
    event('found_contact', `${lead.name}: ${t.email} bounced, now writing to ${pick.email}${pick.where === 'guess' ? ' (a common address on their domain)' : ''}.`);
    try { await draftFirst({ ...lead, email: pick.email }, t.purpose === 'revive' ? 'revive' : 'prospect'); } catch (e) { event('error', `Writing to ${pick.email}: ${e.message}`); }
    return { lead: lead.name, found: pick.email };
  };

  // ---------- daily summary ----------
  const digest = async () => {
    const since = get('digest_at') || iso(addDays(-1));
    const q = (sql, ...a) => db.prepare(sql).all(...a);
    const sent = q(`SELECT kind, COUNT(*) n FROM outreach_messages WHERE direction = 'out' AND status = 'sent' AND sent_at >= ? GROUP BY kind`, since);
    const replies = q(`SELECT m.category, m.summary, t.email FROM outreach_messages m LEFT JOIN outreach_threads t ON t.id = m.thread_id WHERE m.direction = 'in' AND m.created_at >= ? ORDER BY m.id`, since.replace('T', ' ').slice(0, 19));
    const held = q("SELECT m.summary, m.reason, t.email FROM outreach_messages m JOIN outreach_threads t ON t.id = m.thread_id WHERE m.status = 'held'");
    const drafts = q("SELECT COUNT(*) n FROM outreach_messages WHERE status = 'draft'")[0].n;
    const events = q('SELECT kind, body FROM outreach_events WHERE created_at >= ? ORDER BY id', since.replace('T', ' ').slice(0, 19));
    const count = (k) => sent.find((x) => x.kind === k)?.n || 0;
    const lines = [`Mode: ${mode()}${mode() === 'paused' ? ` (${get('paused_reason')})` : ''}. Today's cap: ${capToday()} new emails.`, '',
      `Sent: ${count('first')} first emails, ${count('revive')} re-engagements, ${count('follow_up')} follow-ups, ${count('reply')} answers, ${count('nudge')} partner nudges, ${count('checkin')} partner check-ins.`,
      (() => { const b = replies.filter((r) => /bounce/.test(r.category || '')); const found = events.filter((e) => e.kind === 'found_contact').length; const lost = events.filter((e) => e.kind === 'unreachable').length;
        return b.length || found || lost ? `Bounces: ${b.filter((r) => r.category !== 'soft_bounce').length} permanent, ${b.filter((r) => r.category === 'soft_bounce').length} temporary (sent again the next day). New addresses found: ${found}. Couldn't reach by email: ${lost}.` : ''; })(),
      `Replies: ${replies.filter((r) => !/bounce/.test(r.category || '')).length}${replies.length ? `\n${replies.map((r) => `- ${r.email || '?'}: ${r.category || 'new'}${r.summary ? `, ${r.summary}` : ''}`).join('\n')}` : ''}`,
      held.length ? `\nWaiting for you (${held.length}):\n${held.map((h) => `- ${h.email}: ${h.reason || h.summary}`).join('\n')}` : '',
      drafts ? `\n${drafts} email${drafts === 1 ? '' : 's'} waiting for your OK in Admin.` : '',
      (() => { const c = callsToLog(); return c.length ? `\nCalls to log (${c.length}): open the partner and fill in "How did the call go?", and ${AGENT_NAME} plans the rest.\n${c.map((l) => `- ${l.name} (${l.meeting_at}): ${publicBase()}/#/pipeline/lead/${l.id}`).join('\n')}` : ''; })(),
      events.length ? `\nAlso:\n${events.map((e) => `- ${e.body}`).join('\n')}` : ''].filter((x) => x !== '');
    set('digest_at', iso());
    if (!sent.length && !replies.length && !held.length && !drafts && !events.length && !callsToLog().length) return null;
    await tellBadji(`Today: ${sent.reduce((a, x) => a + x.n, 0)} sent, ${replies.filter((r) => !/bounce/.test(r.category || '')).length} replies${held.length ? `, ${held.length} need you` : ''}`, lines.join('\n'));
    return lines.join('\n');
  };

  // ---------- the clock ----------
  let running = false;
  const localHour = () => Number(new Intl.DateTimeFormat('en-GB', { timeZone: HOME_TZ, hour: '2-digit', hourCycle: 'h23' }).format(now()));
  const weekdayHome = () => new Intl.DateTimeFormat('en-GB', { timeZone: HOME_TZ, weekday: 'short' }).format(now());
  const once = async (key, fn) => { if (get(key) === day()) return; set(key, day()); try { await fn(); } catch (e) { event('error', `${key}: ${e.message}`); } };
  /** One run: read replies, plan, send. index.js calls it every 2 minutes. */
  const tick = async () => {
    if (running || process.env.OUTREACH_OFF) return;
    running = true;
    try {
      importMaster();
      if (mailbox && !get('started_on')) { set('started_on', day()); set('auto_on', day(addDays(APPROVAL_DAYS))); event('start', 'The mailbox is connected. Warm-up starts today, in approval mode.'); }
      // The approval period ends by itself, unless Badji chose to keep approving.
      if (mode() === 'approval' && get('auto_on') && day() >= get('auto_on') && get('keep_approval') !== '1') {
        set('mode', 'auto');
        db.prepare("UPDATE outreach_messages SET status = 'queued' WHERE status = 'draft'").run();
        event('mode', 'The approval period is over: the agent now sends on its own.');
        tellBadji('Now running on its own', `The 7-day approval period is over, so ${AGENT_NAME} now sends without waiting for you. Escalations still come to you. To keep approving everything, switch back to approval mode in Admin.`);
      }
      try { await pollInbox(); } catch (e) { event('error', `Reading the inbox: ${e.message}`); }
      if (weekdayHome() === 'Mon' && localHour() >= 7) {
        await once('health_on', () => health());
        if (brain.ai) await once('scout_on', () => scout());
      } else if (localHour() >= 7) await once('settle_on', async () => { if (settleWaitingAccounts) settleWaitingAccounts(); });
      // Agencies from the pipeline that signed up by themselves, and signed ones that are now active.
      await once(`sync_${localHour()}`, async () => { if (syncPipeline) syncPipeline(); retryBookings(); });
      if (mode() !== 'paused') {
        try { await research(); } catch (e) { event('error', `Bounce research: ${e.message}`); }
        await plan();
      }
      // Calls whose planning was cut short (a restart): plan them now.
      for (const m of db.prepare("SELECT id FROM partner_meetings WHERE status = 'planning' AND created_at <= datetime('now', '-3 minutes')").all()) await planMeeting(m.id);
      await sendDue();
      if (localHour() >= 17) await once('digest_on', () => digest());
    } finally { running = false; }
  };

  // ---------- public pages ----------
  const page = (title, body) => `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)}</title>
<style>body{margin:0;background:#f7f3ec;font-family:Georgia,'Times New Roman',serif;color:#2d3557}main{max-width:720px;margin:0 auto;padding:28px 18px 48px}
h1{color:#1f2a5c;font-size:30px;line-height:1.15;margin:8px 0 12px}h2{color:#1f2a5c;font-size:19px;margin:0 0 6px}p,li{font-size:17px;line-height:1.55}
.card{background:#fff;border-radius:14px;padding:18px 20px;margin:14px 0;box-shadow:0 1px 6px rgba(31,42,92,.08)}.logo{display:flex;align-items:center;gap:10px;font-size:20px;font-weight:bold;color:#3b5bdb}
.logo img{width:34px;height:34px;border-radius:9px}.grid{display:grid;grid-template-columns:1fr 1fr;gap:12px}@media(max-width:600px){.grid{grid-template-columns:1fr}}
.btn{display:inline-block;background:#3b5bdb;color:#fff;text-decoration:none;padding:13px 24px;border-radius:999px;font-size:17px;border:0;font-family:inherit;cursor:pointer}
.muted{color:#6b7286;font-size:14px}img.wide{width:100%;border-radius:12px;display:block}ul{padding-left:20px}</style></head>
<body><main><div class="logo"><img src="/media/email/icon.png" alt="">PairMundo</div>${body}</main></body></html>`;
  // One click from the email (and Gmail's one-click unsubscribe, which POSTs here) stops all email to that address.
  const unsubscribe = (req, res) => {
    const t = db.prepare('SELECT * FROM outreach_threads WHERE token = ?').get(String(req.params.token));
    if (!t) return res.status(404).type('html').send(page('Not found', '<h1>This link is not valid</h1><p>If you want us to stop emailing you, reply "unsubscribe" to any of our emails.</p>'));
    const whole = req.method === 'POST' && (req.query.all === '1' || req.body?.all === '1');
    suppress(t.email, 'Unsubscribed with the link');
    if (whole && !FREEMAIL.has(domainOf(t.email))) suppress(domainOf(t.email), `Whole organisation, asked by ${t.email}`, 'domain');
    setStage(t.lead_id, 'declined', { objection: 'Unsubscribed', next_action: null, next_action_on: null });
    event('unsubscribe', `${t.email} unsubscribed${whole ? ' for their whole organisation' : ''}.`);
    if (req.method === 'POST' && !req.query.page) return res.type('text').send('Unsubscribed.');
    const dom = domainOf(t.email);
    res.type('html').send(page('Unsubscribed', `<h1>You're unsubscribed</h1><p>We won't email <strong>${esc(t.email)}</strong> again. Sorry for the bother.</p>
      ${!whole && !FREEMAIL.has(dom) ? `<form method="post" action="/api/outreach/unsubscribe/${esc(t.token)}?all=1&page=1"><p>Should nobody at <strong>${esc(dom)}</strong> hear from us?</p><button class="btn" type="submit">Stop emails to everyone at ${esc(dom)}</button></form>` : whole ? `<p>Nobody at ${esc(dom)} will hear from us again.</p>` : ''}
      <p class="muted">PairMundo · pairmundo.com</p>`));
  };
  api.get('/outreach/unsubscribe/:token', unsubscribe);
  api.post('/outreach/unsubscribe/:token', unsubscribe);
  // The one-pager made for one prospect, linked from the email that answered them.
  app.get('/partner-summary/:token', (req, res) => {
    const t = db.prepare('SELECT * FROM outreach_threads WHERE token = ?').get(String(req.params.token));
    const o = t?.onepager ? JSON.parse(t.onepager) : null;
    if (!o) return res.status(404).type('html').send(page('Not found', '<h1>This page is not available</h1><p><a href="https://pairmundo.com">pairmundo.com</a></p>'));
    const name = leadOf(t)?.name || agencyOf(t)?.name || '';
    res.set('X-Robots-Tag', 'noindex').type('html').send(page(`PairMundo for ${name}`, `<p class="muted">Prepared for ${esc(name)}</p><h1>${esc(o.headline)}</h1><p>${esc(o.intro)}</p>
      <img class="wide" src="/media/email/swipe-match-chat.jpg" alt="Swipe, match and chat in the PairMundo app">
      <div class="grid">${(o.points || []).map((p) => `<div class="card"><h2>${esc(p.title)}</h2><p>${esc(p.text)}</p></div>`).join('')}</div>
      ${o.terms?.length ? `<div class="card"><h2>Terms for you</h2><ul>${o.terms.map((x) => `<li>${esc(x)}</li>`).join('')}</ul></div>` : ''}
      <div class="card"><h2>Next step</h2><p>${esc(o.next_step)}</p><p>Questions? Just reply to the email: Badji answers every one.</p><p><a class="btn" href="${esc(calendar(t))}">Or book a 15-minute call</a></p></div>
      <p class="muted">PairMundo · <a href="https://pairmundo.com">pairmundo.com</a></p>`));
  });

  // ---------- admin ----------
  const messageView = (m) => {
    const t = m.thread_id ? thread(m.thread_id) : null;
    const lead = leadOf(t); const ag = agencyOf(t);
    return { id: m.id, direction: m.direction, kind: m.kind, status: m.status, email: m.email, subject: m.subject || t?.subject || null, text: m.text, image: m.image, note: m.note,
      category: m.category, summary: m.summary, reason: m.reason, error: m.error, sent_at: m.sent_at, created_at: m.created_at, send_after: m.send_after,
      thread: t ? { id: t.id, status: t.status, purpose: t.purpose, step: t.step, onepager: t.onepager ? `/partner-summary/${t.token}` : null, callsheet: t.callsheet } : null,
      who: lead ? { kind: 'lead', id: lead.id, name: lead.name, country: lead.country, type: lead.kind } : ag ? { kind: 'agency', id: ag.id, name: ag.name, code: ag.code, country: ag.country } : null };
  };
  const status = () => {
    const counts = Object.fromEntries(db.prepare('SELECT status, COUNT(*) n FROM outreach_threads GROUP BY status').all().map((r) => [r.status, r.n]));
    return {
      name: AGENT_NAME, mailbox: mailbox?.address || null, ai: !!brain.ai, mode: mode(), paused_reason: get('paused_reason'), mode_before_pause: get('mode_before_pause'), started_on: get('started_on'), auto_on: get('auto_on'),
      keep_approval: get('keep_approval') === '1', cap_today: capToday(), sent_today: sentToday(), daily_cap: Number(get('daily_cap')) || FULL_CAP, max_cap: MAX_CAP,
      calendar_url: googleCalendar(), meet_in_app: get('meet_in_app') !== '0', notify_email: notifyTo(), threads: counts,
      leads_ready: db.prepare("SELECT COUNT(*) n FROM partner_leads WHERE stage = 'target' AND email IS NOT NULL AND email <> ''").get().n,
      waiting: db.prepare("SELECT * FROM outreach_messages WHERE direction = 'out' AND status IN ('held', 'draft', 'failed') ORDER BY status = 'held' DESC, kind = 'reply' DESC, id").all().map(messageView),
      queued: db.prepare("SELECT COUNT(*) n FROM outreach_messages WHERE direction = 'out' AND status = 'queued'").get().n,
      recent: db.prepare("SELECT * FROM outreach_messages WHERE status IN ('sent', 'received') ORDER BY id DESC LIMIT 40").all().map(messageView),
      suppression: db.prepare('SELECT id, value, kind, reason, created_at FROM outreach_suppression ORDER BY id DESC LIMIT 200').all(),
      health: JSON.parse(get('health') || 'null'), scout: JSON.parse(get('scout') || 'null'),
      events: db.prepare('SELECT kind, body, created_at FROM outreach_events ORDER BY id DESC LIMIT 25').all(),
    };
  };
  api.get('/admin/outreach', admin, wrap(() => status()));
  api.post('/admin/outreach/settings', admin, wrap((req) => {
    const b = req.body || {};
    if (b.mode === 'resume') resume(req.user.name || 'the admin');
    else if ('mode' in b) {
      if (!['approval', 'auto', 'paused'].includes(b.mode)) throw bad('Mode is approval, auto or paused.');
      set('mode', b.mode);
      if (b.mode !== 'paused') set('paused_reason', null);
      // Choosing approval during the first week keeps the planned switch to running on its own; choosing it after
      // that week means Badji wants to keep approving.
      const trial = get('auto_on') && day() < get('auto_on');
      set('keep_approval', b.mode === 'approval' && !trial ? '1' : '0');
      if (b.mode === 'auto') db.prepare("UPDATE outreach_messages SET status = 'queued' WHERE status = 'draft'").run();
      event('mode', `Mode set to ${b.mode} by ${req.user.name || 'the admin'}.`);
    }
    if ('daily_cap' in b) {
      const n = Number(b.daily_cap);
      if (!Number.isInteger(n) || n < 1 || n > MAX_CAP) throw bad(`The daily cap is 1 to ${MAX_CAP}.`);
      set('daily_cap', n);
    }
    if ('calendar_url' in b) {
      const u = str(b.calendar_url, 300);
      if (u && !/^https:\/\//.test(u)) throw bad('The booking link starts with https://');
      set('calendar_url', u || null);
    }
    if ('notify_email' in b) { const e = normEmail(b.notify_email); if (e && !validEmail(e)) throw bad('Enter a valid email.'); set('notify_email', e || null); }
    return status();
  }));
  api.post('/admin/outreach/test', admin, wrap(async () => {
    if (!mailbox) throw bad('The mailbox is not connected yet: set OUTREACH_EMAIL and OUTREACH_APP_PASSWORD on Render.');
    try { await mailbox.verify(); } catch (e) { throw bad(`The mailbox refused: ${e.message}`); }
    // The login works again: if that's why it paused, carry on by itself.
    const resumed = mode() === 'paused' && /refused the login/.test(get('paused_reason') || '') && resume('a successful mailbox test');
    const mail = letter({ subject: `Test from ${AGENT_NAME}, your outreach agent`, body: `Hi Badji,\n\nThis is how ${AGENT_NAME}'s emails look: Georgia, a picture under the words, your signature and a small unsubscribe line.\n\nWarm regards,\nBadji`,
      image: 'swipe-match-chat.jpg', base: publicBase(), unsubscribeUrl: `${publicBase()}/api/outreach/unsubscribe/test`, mailbox: mailbox.address, org: 'PairMundo' });
    await mailbox.send({ to: notifyTo(), ...mail });
    return { ok: true, to: notifyTo(), resumed: !!resumed };
  }));
  api.post('/admin/outreach/messages/:id', admin, wrap(async (req) => {
    const m = db.prepare("SELECT * FROM outreach_messages WHERE id = ? AND direction = 'out'").get(Number(req.params.id));
    if (!m) throw notFound();
    if (!['draft', 'held', 'failed', 'queued'].includes(m.status)) throw bad('That email was already sent or dropped.');
    const action = req.body?.action;
    const subject = 'subject' in (req.body || {}) ? str(req.body.subject, 200) : m.subject;
    const text = typeof req.body?.text === 'string' ? req.body.text.trim().slice(0, 10000) : m.text;
    if (action === 'skip') { db.prepare("UPDATE outreach_messages SET status = 'skipped', reason = 'Skipped by the admin' WHERE id = ?").run(m.id); }
    else if (action === 'approve' || action === 'send') {
      if (!text) throw bad('The email needs some text.');
      db.prepare("UPDATE outreach_messages SET status = 'queued', subject = ?, text = ?, send_after = NULL, error = NULL WHERE id = ?").run(subject, text, m.id);
      const t = thread(m.thread_id);
      if (m.status === 'held' && t) updThread(t.id, { status: 'replied' });
      if (t && m.kind === 'first' && subject) updThread(t.id, { subject });
      // An answer Badji approved goes now; new emails still wait for their window.
      if (action === 'send' && mailbox) { const fresh = db.prepare('SELECT * FROM outreach_messages WHERE id = ?').get(m.id); await sendMessage(fresh); }
    } else if (action === 'save') db.prepare('UPDATE outreach_messages SET subject = ?, text = ? WHERE id = ?').run(subject, text, m.id);
    else throw bad('Choose approve, send, save or skip.');
    return messageView(db.prepare('SELECT * FROM outreach_messages WHERE id = ?').get(m.id));
  }));
  api.post('/admin/outreach/approve-all', admin, wrap(() => ({ approved: db.prepare("UPDATE outreach_messages SET status = 'queued' WHERE status = 'draft'").run().changes })));
  api.post('/admin/outreach/threads/:id', admin, wrap((req) => {
    const t = thread(Number(req.params.id));
    if (!t) throw notFound();
    const action = req.body?.action;
    if (action === 'handled') {
      db.prepare("UPDATE outreach_messages SET status = 'skipped', reason = 'Handled by Badji' WHERE thread_id = ? AND status = 'held'").run(t.id);
      updThread(t.id, { status: 'waiting' });
    } else if (action === 'stop') { updThread(t.id, { status: 'stopped' }); db.prepare("UPDATE outreach_messages SET status = 'skipped', reason = 'Stopped by the admin' WHERE thread_id = ? AND status IN ('draft', 'queued', 'held')").run(t.id); }
    else if (action === 'meeting') { updThread(t.id, { status: 'meeting' }); setStage(t.lead_id, 'meeting'); }
    else throw bad('Choose handled, stop or meeting.');
    return { ok: true };
  }));
  api.post('/admin/outreach/suppression', admin, wrap((req) => {
    const v = String(req.body?.value || '').trim().toLowerCase();
    const kind = v.includes('@') && !v.startsWith('@') ? 'email' : 'domain';
    if (kind === 'email' ? !validEmail(v) : !/^@?[a-z0-9.-]+\.[a-z]{2,}$/.test(v)) throw bad('Enter an email address, or a domain like agency.com.');
    suppress(v, str(req.body?.reason, 200) || 'Added by the admin', kind);
    return { ok: true };
  }));
  api.delete('/admin/outreach/suppression/:id', admin, wrap((req) => ({ removed: db.prepare('DELETE FROM outreach_suppression WHERE id = ?').run(Number(req.params.id)).changes })));
  // Logging a call: a quick form on the partner's page. Mundi plans the rest in the background (a few seconds with Claude).
  const staff = requireRole('admin', 'partner_manager');
  const workableLead = (id, user) => {
    const l = db.prepare('SELECT * FROM partner_leads WHERE id = ?').get(Number(id));
    if (!l) throw notFound();
    if (user.role !== 'admin' && l.owner_id !== user.id) throw new HttpError(403, 'Only the owner of this partner or the admin can log its calls.');
    return l;
  };
  api.get('/pipeline/leads/:id/meetings', staff, wrap((req) => {
    const l = workableLead(req.params.id, req.user);
    return { outcomes: MEETING_OUTCOMES, ai: !!brain.ai, meetings: db.prepare('SELECT * FROM partner_meetings WHERE lead_id = ? ORDER BY held_on DESC, id DESC').all(l.id).map(meetingView) };
  }));
  api.post('/pipeline/leads/:id/meetings', staff, wrap((req, res) => {
    const l = workableLead(req.params.id, req.user);
    const b = req.body || {};
    const outcome = Object.hasOwn(MEETING_OUTCOMES, b.outcome) ? b.outcome : null;
    if (!outcome) throw bad('Choose how the call went.');
    const notes = str(b.notes, 5000);
    if (!notes && outcome !== 'no_show') throw bad('Write a few words about the call: what they said and what you agreed.');
    const heldOn = b.held_on ? String(b.held_on) : day();
    if (!isDay(heldOn) || heldOn > day()) throw bad('The call date is today or earlier.');
    const id = Number(db.prepare('INSERT INTO partner_meetings (lead_id, user_id, held_on, outcome, notes) VALUES (?,?,?,?,?)').run(l.id, req.user.id, heldOn, outcome, notes || null).lastInsertRowid);
    db.prepare('INSERT INTO partner_activity (lead_id, user_id, kind, body) VALUES (?,?,?,?)').run(l.id, req.user.id, 'call', `${MEETING_OUTCOMES[outcome]}${notes ? `: ${notes}` : '.'}`);
    // A call that happened is a meeting on the dashboard, even when it was never booked through the calendar.
    if (outcome !== 'no_show' && ['target', 'contacted', 'replied'].includes(l.stage)) setStage(l.id, 'meeting', { meeting_at: `${heldOn} 00:00` });
    planMeeting(id).catch(() => {});
    res.status(201);
    return meetingView(db.prepare('SELECT * FROM partner_meetings WHERE id = ?').get(id));
  }));
  api.post('/pipeline/meetings/:id/plan', staff, wrap(async (req) => {
    const mt = db.prepare('SELECT * FROM partner_meetings WHERE id = ?').get(Number(req.params.id));
    if (!mt) throw notFound();
    workableLead(mt.lead_id, req.user);
    if (mt.status === 'planned' && mt.message_id) {
      // Planning again: the earlier draft goes, a new one comes.
      db.prepare("UPDATE outreach_messages SET status = 'skipped', reason = 'Planned again' WHERE id = ? AND status IN ('draft', 'queued', 'held')").run(mt.message_id);
    }
    db.prepare("UPDATE partner_meetings SET status = 'planning', error = NULL WHERE id = ?").run(mt.id);
    return (await planMeeting(mt.id)) || meetingView(db.prepare('SELECT * FROM partner_meetings WHERE id = ?').get(mt.id));
  }));
  const runJob = async (job) => {
    if (job === 'health') return health();
    if (job === 'scout') { if (!brain.ai) throw bad('Scouting needs ANTHROPIC_API_KEY.'); return scout(); }
    if (job === 'digest') return { text: await digest() };
    if (job === 'tick') { await tick(); return { ok: true }; }
    throw bad('Unknown job.');
  };
  api.post('/admin/outreach/run', admin, wrap((req) => runJob(req.body?.job)));

  return { tick, runJob, health, scout, digest, plan, sendDue, pollInbox, status, research, retryBookings, planMeeting,
    // For the calls held in PairMundo (meetings.js).
    get, set, event, notifyTo, mailbox, applyBooking, bookingThread, threadForLead, calendar };
}
