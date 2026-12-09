// The partnerships pipeline: every agency or partner PairMundo is courting, from first research to an active partner,
// with the next step for each, the commission partner managers earn, and their monthly pay. The admin and partner
// managers (staff with a partner_manager login) work it; managers see only this and their own pay.
import { randomBytes } from 'node:crypto';
import QRCode from 'qrcode';
import { withMedia } from './mailer.js';
import { nameKey, siteHost, FREE_MAIL } from './partners.js';
import { MATERIAL_KINDS, MATERIAL_LANGS, materialSvg, materialCaptions } from './materials.js';

export const LEAD_STAGES = ['target', 'contacted', 'replied', 'meeting', 'agreement', 'signed', 'active', 'declined'];
// Agencies, and the organisations that pass PairMundo on to their families: employers, relocation firms and schools.
export const LEAD_KINDS = ['host', 'sending', 'sponsor', 'employer', 'relocation', 'school', 'other'];
/** Free Family Pass days a partner code gives the families who join with it, unless the admin sets another number. */
export const PARTNER_GIFT_DAYS = 30;
/** Family Pass prices are in euros and team pay in US dollars: the pass share converts at this rate (EUR_USD to change). */
const eurToUsd = () => { const r = Number(process.env.EUR_USD); return r > 0.5 && r < 2 ? r : 1.08; };
const ACTIVITY_KINDS = ['note', 'email', 'reply', 'call', 'meeting'];
/** When a signed partner counts as activated: a sending agency once this many of its au pairs joined with its code; any
 *  other partner once a placement or referral of theirs starts. Commission counts if that happens within window_days. */
export const ACTIVATION = { sending_aupairs: 10, window_days: 183 };
/** Days without an answer before a step is due again. */
// Active partners are managed, not left alone: a check-in is due a month after the last contact with them.
const WAIT = { contacted: 7, agreement: 5, signed: 30, declined: 30, active: 30 };

const day = (d = new Date()) => d.toISOString().slice(0, 10);
/** Now as "YYYY-MM-DD HH:MM" in Stockholm time, the clock meeting times are written in. */
const nowLocal = (d = new Date()) => d.toLocaleString('sv-SE', { timeZone: 'Europe/Stockholm', hour12: false }).slice(0, 16);
/** A call that is still to come. A call that has passed (held or missed) is not in the meeting count until it is booked again. */
const upcoming = (l) => l.stage === 'meeting' && !!l.meeting_at && l.meeting_at.slice(0, 16) >= nowLocal();
const addDays = (n, from = new Date()) => day(new Date(from.getTime() + n * 86400000));
const daysSince = (t) => (t ? (Date.now() - Date.parse(t.length === 10 ? t : `${t.replace(' ', 'T')}Z`)) / 86400000 : Infinity);
const isMonth = (v) => /^\d{4}-(0[1-9]|1[0-2])$/.test(v || '');
const money = (v, label) => {
  const n = Math.round(Number(String(v ?? '').replace(',', '.')) * 100);
  if (!Number.isFinite(n) || n < -10000000 || n > 10000000) throw new Error(`${label} is an amount in dollars, like 40 or 12.50.`);
  return n;
};

/** Splits CSV text into rows of cells (quotes, commas or semicolons, and newlines inside quotes). */
export function parseCsv(text) {
  const src = String(text ?? '').replace(/^﻿/, '');
  const first = src.split(/\r?\n/, 1)[0];
  const sep = (first.match(/;/g) || []).length > (first.match(/,/g) || []).length ? ';' : first.includes('\t') && !first.includes(',') ? '\t' : ',';
  const rows = []; let row = []; let cell = ''; let quoted = false;
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (quoted) {
      if (c === '"' && src[i + 1] === '"') { cell += '"'; i++; } else if (c === '"') quoted = false; else cell += c;
    } else if (c === '"' && cell === '') quoted = true;
    else if (c === sep) { row.push(cell); cell = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && src[i + 1] === '\n') i++; row.push(cell); rows.push(row); row = []; cell = ''; }
    else cell += c;
  }
  if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
  return rows.filter((r) => r.some((x) => x.trim() !== ''));
}

/** Which lead field a spreadsheet column holds, from its header (the master sheet's and mail-merge headers included). */
const COLUMN = [
  ['name', /^(agency|agency name|name|organi[sz]ation|company|partner)$/],
  ['email', /^(e-?mail|email address|contact email)$/],
  ['country', /^(country|country code)$/],
  ['kind', /^(type|kind|agency type|side)$/],
  ['lang', /^(language|lang)$/],
  ['website', /^(website|web|url|site)$/],
  ['contact_name', /^(contact|contact name|contact person|first name)$/],
  ['phone', /^(phone|telephone|whatsapp)$/],
  ['source', /^(source|wave|list)$/],
  ['notes', /^(notes?|comments?)$/],
  ['stage', /^(stage|pipeline stage)$/],
  ['next_action', /^(next step|next action)$/],
];
/** A stage from a sheet: the stage itself or its label in the app ("To contact", "Agreement sent"). */
const STAGE_NAMES = { 'to contact': 'target', 'agreement sent': 'agreement' };
const stageOf = (v) => {
  const s = String(v ?? '').trim().toLowerCase();
  return LEAD_STAGES.includes(s) ? s : STAGE_NAMES[s] ?? null;
};
/** Country codes by English name, so a sheet can say "Germany" as well as "DE". */
const COUNTRY_BY_NAME = (() => {
  const names = new Intl.DisplayNames(['en'], { type: 'region' });
  const out = new Map([['usa', 'US'], ['uk', 'GB'], ['united states of america', 'US'], ['holland', 'NL']]);
  for (let a = 65; a <= 90; a++) for (let b = 65; b <= 90; b++) {
    const code = String.fromCharCode(a, b);
    try { const n = names.of(code); if (n && n !== code) out.set(n.toLowerCase(), code); } catch { /* not a region */ }
  }
  return out;
})();
const LANG_NAMES = { english: 'en', spanish: 'es', french: 'fr', german: 'de', italian: 'it', portuguese: 'pt', dutch: 'nl', swedish: 'sv', danish: 'da',
  norwegian: 'no', polish: 'pl', japanese: 'ja', chinese: 'zh', korean: 'ko', turkish: 'tr', czech: 'cs', romanian: 'ro', greek: 'el', finnish: 'fi' };

export function mountPipeline(api, { db, wrap, requireRole, HttpError, str, isDate, normEmail, csvCell, mailer, publicBase, hashPassword, notify, teamInviteEmail }) {
  const bad = (m) => new HttpError(400, m);
  const notFound = () => new HttpError(404, 'Not found.');
  const staff = requireRole('admin', 'partner_manager');
  const admin = requireRole('admin');
  const isAdmin = (u) => u.role === 'admin';
  const countryCode = (v) => {
    const s = String(v ?? '').trim();
    if (!s) return null;
    if (/^[A-Za-z]{2}$/.test(s)) return s.toUpperCase();
    return COUNTRY_BY_NAME.get(s.toLowerCase()) ?? null;
  };
  const langCode = (v) => { const s = String(v ?? '').trim().toLowerCase(); return /^[a-z]{2}$/.test(s) ? s : LANG_NAMES[s] ?? null; };
  const kindOf = (v) => {
    const s = String(v ?? '').trim().toLowerCase();
    if (LEAD_KINDS.includes(s)) return s;
    if (/send|recruit|outgoing/.test(s)) return 'sending';
    if (/sponsor|j-?1/.test(s)) return 'sponsor';
    if (/host|incoming|placement/.test(s)) return 'host';
    if (/employer|company|corporate|hr\b/.test(s)) return 'employer';
    if (/relocation|expat|mobility/.test(s)) return 'relocation';
    if (/school|university|college/.test(s)) return 'school';
    return s ? 'other' : 'host';
  };

  const log = (leadId, userId, kind, body) => db.prepare('INSERT INTO partner_activity (lead_id, user_id, kind, body) VALUES (?,?,?,?)').run(leadId, userId, kind, body);
  const getLead = (id) => db.prepare('SELECT * FROM partner_leads WHERE id = ?').get(Number(id));
  const teamRow = (userId) => db.prepare('SELECT * FROM partner_team WHERE user_id = ?').get(userId);

  // ---------- family growth ----------
  // Families count for a team member when they joined with the member's own code, or with a partner code linked to one
  // of their leads. Pay comes from what really happened: each paid Family Pass, each placement that starts.
  const codeLink = (code) => `${publicBase()}/?ref=${encodeURIComponent(code)}`;
  const PAID = "source NOT IN ('trial', 'early', 'gift', 'admin', 'rematch')";
  /** Families who joined with any of these codes, and how many of them paid for a pass. */
  const familiesOf = (codes) => {
    if (!codes.length) return { joined: 0, paying: 0 };
    const q = codes.map(() => '?').join(',');
    const real = "role = 'family' AND demo = 0 AND test_account = 0";
    return { joined: db.prepare(`SELECT COUNT(*) n FROM users WHERE ref_code IN (${q}) AND ${real}`).get(...codes).n,
      paying: db.prepare(`SELECT COUNT(*) n FROM users u WHERE ref_code IN (${q}) AND ${real} AND EXISTS (SELECT 1 FROM passes p WHERE p.user_id = u.id AND p.${PAID})`).get(...codes).n };
  };
  /** The team member a family counts for, with their lead when it came through a partner, or null. */
  const growthOwner = (userId) => {
    const u = db.prepare('SELECT * FROM users WHERE id = ?').get(userId);
    if (!u?.ref_code || u.role !== 'family' || u.demo || u.test_account) return null;
    const code = db.prepare('SELECT * FROM ambassadors WHERE code = ?').get(u.ref_code);
    if (!code) return null;
    const lead = db.prepare("SELECT * FROM partner_leads WHERE ambassador_id = ? AND owner_id IS NOT NULL ORDER BY id LIMIT 1").get(code.id);
    const ownerId = lead?.owner_id ?? code.user_id;
    const t = ownerId ? db.prepare('SELECT * FROM partner_team WHERE user_id = ? AND active = 1').get(ownerId) : null;
    return t ? { t, lead, code, family: u } : null;
  };
  const addLine = (userId, leadId, kind, amount, note, ref, memberId) => db.prepare(
    'INSERT OR IGNORE INTO partner_commissions (user_id, lead_id, kind, amount_cents, note, ref, member_id) VALUES (?,?,?,?,?,?,?)')
    .run(userId, leadId, kind, amount, note, ref, memberId).changes;
  /** A family bought a pass (amount in euro cents): the share for whoever brought them, in the family's first months. */
  const creditPass = (userId, passId, eurCents, label) => {
    const g = growthOwner(userId);
    if (!g || !(g.t.pass_pct > 0) || !(eurCents > 0)) return;
    if (daysSince(g.family.created_at) > g.t.share_months * 30.44) return;
    const who = g.family.name ? g.family.name.split(/\s+/)[0] : 'A family';
    const amount = Math.round((eurCents * g.t.pass_pct / 100) * eurToUsd());
    if (!addLine(g.t.user_id, g.lead?.id ?? null, 'revenue', amount, `${g.t.pass_pct}% of a Family Pass (${label}): ${who}${g.lead ? `, via ${g.lead.name}` : ''}`, `pass:${passId}`, userId)) return;
    if (g.t.bonus_basis !== 'onboarded') checkBonus(g.t);
  };
  /** The monthly bonus: once this month's new paying (or onboarded) families reach the target. */
  const checkBonus = (t) => {
    if (!(t.bonus_families > 0 && t.bonus_cents > 0)) return;
    const month = day().slice(0, 7);
    const onboarded = t.bonus_basis === 'onboarded';
    const n = onboarded ? newOnboardedFamilies(t.user_id, month) : newPayingFamilies(t.user_id, month);
    if (n >= t.bonus_families) addLine(t.user_id, null, 'bonus', t.bonus_cents, `Monthly bonus: ${n} new ${onboarded ? 'onboarded' : 'paying'} families in ${month}`, `families:${month}`, null);
  };
  /** A family who joined with the team member's codes is onboarded (email confirmed, photo, about us, ID verified):
   *  the fixed amount, once per family, whether or not they go on to buy a pass. */
  const creditOnboard = (userId) => {
    const g = growthOwner(userId);
    if (!g || !(g.t.onboard_cents > 0)) return;
    const who = g.family.name ? g.family.name.split(/\s+/)[0] : 'A family';
    if (!addLine(g.t.user_id, g.lead?.id ?? null, 'bonus', g.t.onboard_cents, `Family onboarded: ${who}${g.lead ? `, via ${g.lead.name}` : ''}`, `onboard:${userId}`, userId)) return;
    if (g.t.bonus_basis === 'onboarded') checkBonus(g.t);
  };
  /** Families onboarded (their fixed amount was earned) in this month. */
  const newOnboardedFamilies = (userId, month) => db.prepare(`SELECT COUNT(*) n FROM partner_commissions
    WHERE user_id = ? AND ref LIKE 'onboard:%' AND strftime('%Y-%m', created_at) = ?`).get(userId, month).n;
  /** Families whose first credited pass was in this month. */
  const newPayingFamilies = (userId, month) => db.prepare(`SELECT COUNT(*) n FROM (SELECT member_id, MIN(created_at) first FROM partner_commissions
    WHERE user_id = ? AND ref LIKE 'pass:%' AND member_id IS NOT NULL GROUP BY member_id) WHERE strftime('%Y-%m', first) = ?`).get(userId, month).n;
  /** A placement started: the amount for whoever brought the family. */
  const creditStart = (placement) => {
    const g = growthOwner(placement.family_id);
    if (!g || !(g.t.start_cents > 0)) return;
    const who = g.family.name ? g.family.name.split(/\s+/)[0] : 'A family';
    addLine(g.t.user_id, g.lead?.id ?? null, 'bonus', g.t.start_cents, `Placement started: ${who}${g.lead ? `, via ${g.lead.name}` : ''}`, `start:${placement.id}`, placement.family_id);
  };
  /** A team member's families this month and overall, by partner code. */
  const growthView = (userId, month) => {
    const t = db.prepare('SELECT * FROM partner_team WHERE user_id = ?').get(userId);
    const own = db.prepare('SELECT id, code, name, gift_days FROM ambassadors WHERE user_id = ?').all(userId);
    const partnerCodes = db.prepare(`SELECT a.id, a.code, a.name, a.gift_days, l.id lead_id, l.name lead_name, l.stage FROM partner_leads l JOIN ambassadors a ON a.id = l.ambassador_id
      WHERE l.owner_id = ? ORDER BY l.name`).all(userId);
    const lineSum = (where, ...args) => db.prepare(`SELECT COALESCE(SUM(amount_cents), 0) n FROM partner_commissions WHERE user_id = ? AND ${where}`).get(userId, ...args).n;
    const row = (c, label) => {
      const f = familiesOf([c.code]);
      const leadWhere = c.lead_id ? 'lead_id = ?' : 'lead_id IS NULL';
      const leadArg = c.lead_id ? [c.lead_id] : [];
      return { code: c.code, name: label, lead_id: c.lead_id ?? null, stage: c.stage ?? null, gift_days: c.gift_days, link: codeLink(c.code),
        families_joined: f.joined, families_paying: f.paying,
        starts: db.prepare(`SELECT COUNT(*) n FROM placements p JOIN users u ON u.id = p.family_id WHERE u.ref_code = ? AND p.status IN ('active', 'completed')`).get(c.code).n,
        families_onboarded: db.prepare(`SELECT COUNT(*) n FROM partner_commissions c JOIN users u ON u.id = c.member_id WHERE c.user_id = ? AND c.ref LIKE 'onboard:%' AND u.ref_code = ?`).get(userId, c.code).n,
        earned_cents: lineSum(`(ref LIKE 'pass:%' OR ref LIKE 'start:%' OR ref LIKE 'onboard:%') AND ${leadWhere}`, ...leadArg),
        earned_month_cents: lineSum(`(ref LIKE 'pass:%' OR ref LIKE 'start:%' OR ref LIKE 'onboard:%') AND ${leadWhere} AND strftime('%Y-%m', created_at) = ?`, ...leadArg, month) };
    };
    return { month, rates: t ? { onboard_cents: t.onboard_cents, pass_pct: t.pass_pct, share_months: t.share_months, start_cents: t.start_cents, bonus_families: t.bonus_families, bonus_cents: t.bonus_cents, bonus_basis: t.bonus_basis } : null,
      new_paying_families: newPayingFamilies(userId, month), new_onboarded_families: newOnboardedFamilies(userId, month),
      starts: db.prepare("SELECT COUNT(*) n FROM partner_commissions WHERE user_id = ? AND ref LIKE 'start:%' AND strftime('%Y-%m', created_at) = ?").get(userId, month).n,
      earned_cents: lineSum("(ref LIKE 'pass:%' OR ref LIKE 'start:%' OR ref LIKE 'onboard:%' OR ref LIKE 'families:%') AND strftime('%Y-%m', created_at) = ?", month),
      codes: [...own.map((c) => row(c, 'Your own code')), ...partnerCodes.map((c) => row(c, c.lead_name))] };
  };

  /** How far a linked partner is toward activation, from what really happened in the app. */
  const progressOf = (l) => {
    const code = l.ambassador_id ? db.prepare('SELECT * FROM ambassadors WHERE id = ?').get(l.ambassador_id) : null;
    const aupairs = code ? db.prepare("SELECT COUNT(*) n FROM users WHERE ref_code = ? AND role = 'aupair' AND id IS NOT ?").get(code.code, code.user_id).n : 0;
    const placements = code ? db.prepare(`SELECT COUNT(*) n FROM placements p WHERE p.status IN ('active', 'completed')
      AND EXISTS (SELECT 1 FROM users u WHERE u.id IN (p.aupair_id, p.family_id) AND u.ref_code = ?)`).get(code.code).n : 0;
    const referrals = l.offer_id ? db.prepare("SELECT COUNT(*) n FROM agency_referrals WHERE offer_id = ? AND status = 'started'").get(l.offer_id).n : 0;
    const family = ['employer', 'relocation', 'school'].includes(l.kind);
    const families = code ? familiesOf([code.code]) : { joined: 0, paying: 0 };
    const active = l.kind === 'sending' ? aupairs >= ACTIVATION.sending_aupairs : family ? families.paying > 0 : placements + referrals > 0;
    return { code: code?.code ?? null, gift_days: code?.gift_days ?? null, link: code ? codeLink(code.code) : null, aupairs, placements, referrals, active,
      families_joined: families.joined, families_paying: families.paying,
      why: l.kind === 'sending' ? `${aupairs} of ${ACTIVATION.sending_aupairs} au pairs joined with code ${code?.code}`
        : family ? `a family who joined with code ${code?.code} bought a Family Pass`
          : `${placements + referrals} referred au pair${placements + referrals === 1 ? '' : 's'} started` };
  };

  /** Records a signed or activated commission for the lead's owner, once, at their rate today. Leads the admin found
   *  and handed over earn half. Nothing is payable until the admin approves it. */
  const earn = (l, kind) => {
    const t = l.owner_id ? teamRow(l.owner_id) : null;
    if (!t) return;
    const full = kind === 'signed' ? t.signed_cents : t.activated_cents;
    const creator = l.created_by ? db.prepare('SELECT role FROM users WHERE id = ?').get(l.created_by) : null;
    const half = creator?.role === 'admin' && l.created_by !== l.owner_id;
    db.prepare('INSERT OR IGNORE INTO partner_commissions (user_id, lead_id, kind, amount_cents, note) VALUES (?,?,?,?,?)')
      .run(l.owner_id, l.id, kind, half ? Math.round(full / 2) : full, `${kind === 'signed' ? 'Signed' : 'Activated'}: ${l.name}${half ? ' (half: lead from the admin)' : ''}`);
  };

  /** Every partner agency on PairMundo has a pipeline record, so the Signed and Active counts are complete:
   *  - a lead whose agency is on PairMundo (same email, work domain, website or name) is linked to it, and moved to
   *    signed if it was still earlier in the pipeline: creating the agency account is how agencies sign up;
   *  - an agency with no lead at all (onboarded before the pipeline, or under another email) gets one, at signed,
   *    and the activation check below moves it to active when its numbers say so. No commission: nobody worked it.
   *  Safe to run any time. */
  const syncSignups = () => {
    const agencies = db.prepare(`SELECT a.*, u.email owner_email FROM ambassadors a LEFT JOIN users u ON u.id = a.user_id
      WHERE a.kind = 'agency' AND a.demo = 0 AND a.active = 1 ORDER BY a.id`).all();
    if (!agencies.length) return [];
    const taken = new Set(db.prepare('SELECT ambassador_id FROM partner_leads WHERE ambassador_id IS NOT NULL').all().map((r) => r.ambassador_id));
    const mails = (x) => [x.owner_email, x.contact, x.invite_email].map((e) => String(e || '').toLowerCase().trim()).filter((e) => e.includes('@'));
    const done = [];
    // Leads already signed or active come first, so an agency is linked to the record Badji already moved by hand.
    for (const l of db.prepare(`SELECT * FROM partner_leads WHERE ambassador_id IS NULL
      ORDER BY CASE WHEN stage IN ('signed', 'active') THEN 0 ELSE 1 END, id`).all()) {
      const email = String(l.email || '').toLowerCase().trim();
      const dom = email.split('@')[1] || '';
      const work = dom && !FREE_MAIL.has(dom);
      const host = siteHost(l.website || '');
      const key = nameKey(l.name || '');
      const free = agencies.filter((a) => !taken.has(a.id));
      const a = (email && free.find((x) => mails(x).includes(email)))
        || (work && free.find((x) => mails(x).some((e) => e.endsWith(`@${dom}`))))
        || (host && free.find((x) => siteHost(x.website || '') === host))
        || (key.length >= 4 && free.find((x) => nameKey(x.name) === key));
      if (!a) continue;
      taken.add(a.id);
      if (['signed', 'active'].includes(l.stage)) {
        db.prepare("UPDATE partner_leads SET ambassador_id = ?, signed_at = COALESCE(signed_at, ?), updated_at = datetime('now') WHERE id = ?").run(a.id, a.created_at, l.id);
        log(l.id, null, 'stage', `Linked to its PairMundo agency account (code ${a.code}).`);
        continue;
      }
      db.prepare(`UPDATE partner_leads SET ambassador_id = ?, stage = 'signed', signed_at = COALESCE(signed_at, datetime('now')), next_action = NULL, next_action_on = NULL,
        updated_at = datetime('now') WHERE id = ?`).run(a.id, l.id);
      log(l.id, null, 'stage', `Signed up on PairMundo as an agency (code ${a.code}), so moved from ${l.stage} to signed.`);
      earn(getLead(l.id), 'signed');
      if (l.owner_id) notify(l.owner_id, 'pipeline', '{name} signed up on PairMundo.', { name: l.name }, `#/pipeline/lead/${l.id}`);
      done.push(l.name);
    }
    for (const a of agencies.filter((x) => !taken.has(x.id))) {
      const email = mails(a)[0] || null;
      const r = db.prepare(`INSERT INTO partner_leads (name, country, kind, website, email, source, stage, ambassador_id, signed_at, notes)
        VALUES (?, ?, ?, ?, ?, 'app', 'signed', ?, ?, ?)`)
        .run(a.name, a.country || null, a.network_side === 'sending' ? 'sending' : 'host', a.website || null,
          email && !db.prepare('SELECT 1 FROM partner_leads WHERE email = ?').get(email) ? email : null, a.id, a.created_at,
          'Added automatically: this agency is on PairMundo but had no pipeline record.');
      log(r.lastInsertRowid, null, 'stage', `Added to the pipeline from its PairMundo agency account (code ${a.code}).`);
      done.push(a.name);
    }
    return done;
  };

  /** Moves signed partners to active when the app shows they are, and records the commission. Safe to run any time. */
  const syncActivations = () => {
    syncSignups();
    for (const l of db.prepare("SELECT * FROM partner_leads WHERE stage = 'signed' AND (ambassador_id IS NOT NULL OR offer_id IS NOT NULL)").all()) {
      const p = progressOf(l);
      if (!p.active) continue;
      db.prepare("UPDATE partner_leads SET stage = 'active', activated_at = datetime('now'), updated_at = datetime('now'), next_action = NULL, next_action_on = NULL WHERE id = ?").run(l.id);
      log(l.id, null, 'stage', `Activated automatically: ${p.why}.`);
      if (daysSince(l.signed_at) <= ACTIVATION.window_days) earn(l, 'activated');
      if (l.owner_id) notify(l.owner_id, 'pipeline', '{name} is now an active partner.', { name: l.name }, `#/pipeline/lead/${l.id}`);
    }
  };

  /** The last time someone on the team was in touch with a lead (emails, calls, meetings, replies and notes). */
  const lastTouch = (l) => db.prepare("SELECT MAX(created_at) t FROM partner_activity WHERE lead_id = ? AND user_id IS NOT NULL AND kind <> 'stage'").get(l.id)?.t;

  /** The suggested next step for a lead, and whether it is due, from its stage and how long it has waited. */
  const suggest = (l) => {
    const type = { host: 'host agency', sending: 'sending agency', sponsor: 'sponsor', employer: 'employer', relocation: 'relocation firm', school: 'school', other: 'partner' }[l.kind];
    const family = ['employer', 'relocation', 'school'].includes(l.kind);
    const s = {
      target: ['Send the first email, using the template for this language and agency type.', true],
      contacted: [`Send the follow-up if they haven't replied (${WAIT.contacted} days after the first email).`, daysSince(l.contacted_at) >= WAIT.contacted],
      replied: [`Answer within a day: offer a 15-minute call and send the one-pager for a ${type}.`, true],
      meeting: l.meeting_at && l.meeting_at.slice(0, 10) < day()
        ? ['Log how the call went ("How did the call go?" on the partner\'s page): Mundi drafts the email after the call and plans the next step.', true]
        : l.meeting_at ? ['Prepare the call sheet: their pain points, the pitch and the objections to expect.', l.meeting_at.slice(0, 10) <= addDays(1)]
          : ['Book the call and add its date here.', true],
      agreement: ['Chase the signature, and offer to walk through the agreement on a call.', daysSince(l.updated_at) >= WAIT.agreement],
      signed: [l.kind === 'sending'
        ? `Onboard: share their code link and help their au pairs create profiles (${ACTIVATION.sending_aupairs} activate them).`
        : family ? 'Onboard: make their code, send them the QR code and the one-pager for their families, and check in until the first family joins.'
          : 'Onboard: set up their referral offer and check in until the first referred au pair starts.', daysSince(l.signed_at) >= WAIT.signed],
      active: [family ? 'Monthly check-in: how many of their families joined and bought a pass, and what would help more of them? Ask for introductions to similar organisations.'
        : 'Monthly check-in: how is it going, what is in the way, any au pairs or families to help with? Ask for introductions to other agencies.',
        daysSince([l.activated_at, lastTouch(l)].filter(Boolean).sort().at(-1)) >= WAIT.active],
      declined: [l.objection ? `Find a way around "${l.objection}": a new angle, tailored terms or a smaller first step.` : 'Note why they said no, then try a smaller first step.', daysSince(l.declined_at) >= WAIT.declined],
    }[l.stage];
    const due = (l.next_action_on && l.next_action_on <= day()) || (!l.next_action_on && s[1]);
    return { text: l.next_action || s[0], suggested: s[0], due: !!due };
  };

  const leadView = (l) => ({ ...l, onboarding_done: !!l.onboarding_done, next: suggest(l), upcoming: upcoming(l),
    owner_name: l.owner_id ? db.prepare('SELECT name FROM users WHERE id = ?').get(l.owner_id)?.name ?? null : null });

  /** Stage changes stamp when they happened, and only the admin, who signs agreements, can mark a partner signed. */
  const setStage = (l, stage, user) => {
    if (!LEAD_STAGES.includes(stage)) throw bad('Choose a stage.');
    if (stage === l.stage) return;
    if ((stage === 'signed' || stage === 'active' || l.stage === 'active' || l.stage === 'signed') && !isAdmin(user)) {
      throw new HttpError(403, 'Only the admin can mark a partner signed or active, or move one back.');
    }
    if (stage === 'signed' && (!l.agreement_url || !l.onboarding_done)) throw bad('Add the signed agreement and tick "Onboarding call done" first.');
    const stamp = { contacted: 'contacted_at', replied: 'replied_at', signed: 'signed_at', active: 'activated_at', declined: 'declined_at' }[stage];
    db.prepare(`UPDATE partner_leads SET stage = ?, ${stamp ? `${stamp} = COALESCE(${stamp}, datetime('now')),` : ''} next_action = NULL, next_action_on = ?, updated_at = datetime('now') WHERE id = ?`)
      .run(stage, stage === 'contacted' ? addDays(WAIT.contacted) : null, l.id);
    log(l.id, user.id, 'stage', `Moved from ${l.stage} to ${stage}.`);
    const now = getLead(l.id);
    if (stage === 'signed') earn(now, 'signed');
    if (stage === 'active') earn(now, 'activated');
  };

  const leadFields = (b, l = {}, user) => {
    const out = {};
    const text = (k, max = 300) => { if (k in b) out[k] = str(b[k], max) || null; };
    text('name', 200); text('website'); text('contact_name', 200); text('phone', 60); text('source', 60); text('next_action', 300);
    text('objection', 500); text('notes', 5000); text('agreement_url', 500);
    if ('name' in out && !out.name) throw bad('Name is required.');
    if ('email' in b) { out.email = normEmail(b.email) || null; if (out.email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(out.email)) throw bad('Enter a valid email.'); }
    if ('country' in b) out.country = countryCode(b.country);
    if ('lang' in b) out.lang = langCode(b.lang);
    if ('kind' in b) out.kind = kindOf(b.kind);
    if ('next_action_on' in b) { if (b.next_action_on && !isDate(b.next_action_on)) throw bad('The next step date is YYYY-MM-DD.'); out.next_action_on = b.next_action_on || null; }
    if ('meeting_at' in b) { const v = str(b.meeting_at, 20); if (v && Number.isNaN(Date.parse(v))) throw bad('Enter the meeting date and time.'); out.meeting_at = v ? v.replace('T', ' ') : null; }
    if ('onboarding_done' in b) out.onboarding_done = b.onboarding_done && b.onboarding_done !== 'false' ? 1 : 0;
    for (const k of ['ambassador_id', 'offer_id', 'owner_id']) {
      if (!(k in b)) continue;
      const v = b[k] === '' || b[k] == null ? null : Number(b[k]);
      if (k === 'owner_id' && !isAdmin(user) && v !== user.id && v !== l.owner_id) throw new HttpError(403, 'Only the admin can hand a lead to someone else.');
      const table = { ambassador_id: 'ambassadors', offer_id: 'partner_offers', owner_id: 'users' }[k];
      if (v != null && !db.prepare(`SELECT 1 FROM ${table} WHERE id = ?`).get(v)) throw bad('That link no longer exists.');
      out[k] = v;
    }
    return out;
  };

  // ---------- the pipeline ----------
  api.get('/pipeline', staff, wrap((req) => {
    syncActivations();
    const q = String(req.query.q ?? '').trim().toLowerCase();
    const stage = LEAD_STAGES.includes(req.query.stage) ? req.query.stage : null;
    const mine = req.query.owner === 'me' ? req.user.id : req.query.owner ? Number(req.query.owner) : null;
    const leads = db.prepare(`SELECT * FROM partner_leads WHERE 1 = 1${stage ? ' AND stage = ?' : ''}${mine ? ' AND owner_id = ?' : ''}
        ${q ? " AND (lower(name) LIKE ? OR lower(coalesce(email, '')) LIKE ? OR lower(coalesce(country, '')) = ?)" : ''}
        ORDER BY updated_at DESC, id DESC LIMIT 2000`)
      .all(...[stage, mine].filter((x) => x != null), ...(q ? [`%${q}%`, `%${q}%`, q] : [])).map(leadView)
      // The Meeting tile opens the calls still to come; the ones that passed stay under every stage and in Due today.
      .filter((l) => stage !== 'meeting' || l.upcoming);
    const counts = Object.fromEntries(LEAD_STAGES.map((s) => [s, 0]));
    for (const r of db.prepare("SELECT stage, COUNT(*) n FROM partner_leads WHERE stage <> 'meeting' GROUP BY stage").all()) counts[r.stage] = r.n;
    counts.meeting = db.prepare("SELECT * FROM partner_leads WHERE stage = 'meeting'").all().filter(upcoming).length;
    const due = db.prepare('SELECT * FROM partner_leads').all().map(leadView).filter((l) => l.next.due && (!mine || l.owner_id === mine))
      .sort((a, b) => LEAD_STAGES.indexOf(b.stage) - LEAD_STAGES.indexOf(a.stage)).slice(0, 200);
    return { stages: LEAD_STAGES, kinds: LEAD_KINDS, counts, leads, due, activation: ACTIVATION,
      team: db.prepare("SELECT id, name, role FROM users WHERE role = 'admin' OR id IN (SELECT user_id FROM partner_team WHERE active = 1) ORDER BY role, name").all(),
      codes: db.prepare("SELECT id, code, name FROM ambassadors WHERE kind = 'agency' OR id IN (SELECT ambassador_id FROM partner_leads) ORDER BY name").all(),
      offers: db.prepare('SELECT id, name FROM partner_offers ORDER BY name').all() };
  }));

  api.post('/pipeline/leads', staff, wrap((req, res) => {
    const f = leadFields(req.body || {}, {}, req.user);
    if (!f.name) throw bad('Name is required.');
    if (f.email && db.prepare('SELECT 1 FROM partner_leads WHERE email = ?').get(f.email)) throw new HttpError(409, 'A lead with this email is already in the pipeline.');
    f.owner_id = f.owner_id ?? (isAdmin(req.user) ? null : req.user.id);
    f.created_by = req.user.id;
    const keys = Object.keys(f);
    const r = db.prepare(`INSERT INTO partner_leads (${keys.join(', ')}) VALUES (${keys.map(() => '?').join(', ')})`).run(...keys.map((k) => f[k]));
    log(r.lastInsertRowid, req.user.id, 'stage', 'Added to the pipeline.');
    res.status(201);
    return leadView(getLead(r.lastInsertRowid));
  }));

  api.get('/pipeline/leads/:id', staff, wrap((req) => {
    syncActivations();
    const l = getLead(req.params.id);
    if (!l) throw notFound();
    return { ...leadView(l), progress: progressOf(l),
      activity: db.prepare('SELECT a.*, u.name user_name FROM partner_activity a LEFT JOIN users u ON u.id = a.user_id WHERE lead_id = ? ORDER BY a.created_at DESC, a.id DESC LIMIT 300').all(l.id),
      commissions: db.prepare(`SELECT c.*, u.name user_name FROM partner_commissions c JOIN users u ON u.id = c.user_id WHERE lead_id = ?${isAdmin(req.user) ? '' : ' AND c.user_id = ?'} ORDER BY c.id`)
        .all(l.id, ...(isAdmin(req.user) ? [] : [req.user.id])) };
  }));

  // A partner's own code: families who join with it get free pass days, and count for the lead's owner.
  const canWork = (l, user) => isAdmin(user) || l.owner_id === user.id;
  api.post('/pipeline/leads/:id/code', staff, wrap((req, res) => {
    const l = getLead(req.params.id);
    if (!l) throw notFound();
    if (!canWork(l, req.user)) throw new HttpError(403, 'Only the owner of this partner or the admin can make its code.');
    if (l.ambassador_id) throw new HttpError(409, 'This partner already has a code.');
    const base = l.name.normalize('NFD').replace(/[^A-Za-z0-9]/g, '').toUpperCase().slice(0, 10) || 'PARTNER';
    let code = base.length >= 3 ? base : `${base}PM`;
    for (let i = 2; db.prepare('SELECT 1 FROM ambassadors WHERE code = ?').get(code); i++) code = `${base}${i}`;
    const days = Number.isInteger(Number(req.body?.gift_days)) && Number(req.body.gift_days) >= 0 && Number(req.body.gift_days) <= 180 ? Number(req.body.gift_days) : PARTNER_GIFT_DAYS;
    // A partner code earns nothing itself (no agreement): it gives families free days and counts them for the team.
    const id = db.prepare("INSERT INTO ambassadors (code, name, country, contact, notes, gift_days, kind) VALUES (?,?,?,?,?,?, 'ambassador')")
      .run(code, l.name, l.country, l.email, `Partner code for ${l.name}, made in Partnerships`, days).lastInsertRowid;
    db.prepare("UPDATE partner_leads SET ambassador_id = ?, updated_at = datetime('now') WHERE id = ?").run(id, l.id);
    log(l.id, req.user.id, 'note', `Made their code ${code} (${days} free Family Pass days for their families).`);
    res.status(201);
    return { code, link: codeLink(code), gift_days: days, qr: `/api/pipeline/leads/${l.id}/qr.svg` };
  }));
  api.get('/pipeline/leads/:id/qr.svg', staff, wrap(async (req, res) => {
    const l = getLead(req.params.id);
    const code = l?.ambassador_id ? db.prepare('SELECT code FROM ambassadors WHERE id = ?').get(l.ambassador_id) : null;
    if (!code) throw notFound();
    const svg = await QRCode.toString(codeLink(code.code), { type: 'svg', margin: 2, errorCorrectionLevel: 'M' });
    res.type('image/svg+xml').set('Content-Disposition', `inline; filename="PairMundo-${code.code}.svg"`).send(svg);
  }));
  // ---------- my code and marketing materials ----------
  // A team member's own code (families they meet themselves) and the codes of their partners, each with a QR code and
  // materials they can print or post: a poster or flyer, a square post and a story, in English or Swedish.
  const myCodes = (user) => {
    const own = db.prepare('SELECT * FROM ambassadors WHERE user_id = ? AND active = 1 ORDER BY id').all(user.id)
      .map((a) => ({ code: a.code, name: 'Your own code', partner: null, gift_days: a.gift_days, lead_id: null }));
    const leads = db.prepare(`SELECT a.code, a.gift_days, l.id lead_id, l.name FROM partner_leads l JOIN ambassadors a ON a.id = l.ambassador_id
      WHERE ${isAdmin(user) ? '1' : 'l.owner_id = ?'} AND a.active = 1 ORDER BY l.name`).all(...(isAdmin(user) ? [] : [user.id]))
      .map((r) => ({ code: r.code, name: r.name, partner: r.name, gift_days: r.gift_days, lead_id: r.lead_id }));
    return [...own, ...leads].map((c) => ({ ...c, link: codeLink(c.code) }));
  };
  const codeFor = (user, code) => {
    const c = myCodes(user).find((x) => x.code === String(code || '').toUpperCase());
    if (!c) throw new HttpError(404, 'That code is not one of yours.');
    return c;
  };
  api.get('/pipeline/materials', staff, wrap((req) => {
    const codes = myCodes(req.user);
    return { codes: codes.map((c) => ({ ...c, captions: Object.fromEntries(Object.keys(MATERIAL_LANGS).map((l) => [l, materialCaptions(l, { code: c.code, link: c.link, giftDays: c.gift_days, partner: c.partner })])) })),
      kinds: Object.fromEntries(Object.entries(MATERIAL_KINDS).map(([k, v]) => [k, v.label])), langs: MATERIAL_LANGS,
      has_own: codes.some((c) => !c.lead_id) };
  }));
  // Makes the team member's own code once: families who join with it get free pass days and count for them.
  api.post('/pipeline/my-code', staff, wrap((req, res) => {
    if (db.prepare('SELECT 1 FROM ambassadors WHERE user_id = ? AND active = 1').get(req.user.id)) throw new HttpError(409, 'You already have your own code.');
    // A code they choose (3 to 12 letters or digits), or one from their first name.
    const wanted = String(req.body?.code || '').trim().toUpperCase();
    let code;
    if (wanted) {
      if (!/^[A-Z0-9]{3,12}$/.test(wanted)) throw bad('A code is 3 to 12 letters or digits.');
      if (db.prepare('SELECT 1 FROM ambassadors WHERE code = ?').get(wanted)) throw new HttpError(409, 'That code is taken. Try another.');
      code = wanted;
    } else {
      const base = String(req.user.name || '').split(/[\s-]+/)[0].normalize('NFD').replace(/[^A-Za-z0-9]/g, '').toUpperCase().slice(0, 8) || 'FAMILY';
      code = `${base}PM`;
      for (let i = 2; db.prepare('SELECT 1 FROM ambassadors WHERE code = ?').get(code); i++) code = `${base}PM${i}`;
    }
    // No agreement, so the code earns no ambassador rewards: the team member is paid through Partnerships instead.
    db.prepare("INSERT INTO ambassadors (code, name, country, contact, notes, gift_days, kind, user_id) VALUES (?,?,?,?,?,?, 'ambassador', ?)")
      .run(code, req.user.name, req.user.country || null, req.user.email, 'Own code of a team member, made in Partnerships', PARTNER_GIFT_DAYS, req.user.id);
    res.status(201);
    return { code, link: codeLink(code), gift_days: PARTNER_GIFT_DAYS };
  }));
  api.get('/pipeline/materials/:code/qr.svg', staff, wrap(async (req, res) => {
    const c = codeFor(req.user, req.params.code);
    const svg = await QRCode.toString(c.link, { type: 'svg', margin: 2, errorCorrectionLevel: 'M' });
    res.type('image/svg+xml').set('Content-Disposition', `${req.query.download ? 'attachment' : 'inline'}; filename="PairMundo-QR-${c.code}.svg"`).send(svg);
  }));
  api.get('/pipeline/materials/:code/:kind.svg', staff, wrap((req, res) => {
    const c = codeFor(req.user, req.params.code);
    const lang = MATERIAL_LANGS[req.query.lang] ? req.query.lang : 'en';
    const svg = materialSvg(req.params.kind, lang, { code: c.code, link: c.link, giftDays: c.gift_days, partner: c.partner });
    if (!svg) throw notFound();
    res.type('image/svg+xml').set('Cache-Control', 'private, max-age=300')
      .set('Content-Disposition', `${req.query.download ? 'attachment' : 'inline'}; filename="PairMundo-${req.params.kind}-${c.code}-${lang}.svg"`).send(svg);
  }));

  // Families brought in: by code, with what they earned. A manager sees their own; the admin picks whose.
  api.get('/pipeline/families', staff, wrap((req) => {
    const month = isMonth(req.query.month) ? req.query.month : day().slice(0, 7);
    const userId = isAdmin(req.user) ? Number(req.query.user) || null : req.user.id;
    const team = isAdmin(req.user) ? db.prepare('SELECT t.user_id, u.name FROM partner_team t JOIN users u ON u.id = t.user_id WHERE t.active = 1 ORDER BY u.name').all() : null;
    const who = userId ?? team?.[0]?.user_id ?? null;
    return { month, user_id: who, team, ...(who ? growthView(who, month) : { codes: [] }) };
  }));

  api.put('/pipeline/leads/:id', staff, wrap((req) => {
    const l = getLead(req.params.id);
    if (!l) throw notFound();
    const body = req.body || {};
    const f = leadFields(body, l, req.user);
    if (f.email && f.email !== l.email && db.prepare('SELECT 1 FROM partner_leads WHERE email = ? AND id <> ?').get(f.email, l.id)) throw new HttpError(409, 'Another lead has this email.');
    const keys = Object.keys(f);
    if (keys.length) db.prepare(`UPDATE partner_leads SET ${keys.map((k) => `${k} = ?`).join(', ')}, updated_at = datetime('now') WHERE id = ?`).run(...keys.map((k) => f[k]), l.id);
    if (f.meeting_at && f.meeting_at !== l.meeting_at) log(l.id, req.user.id, 'meeting', `Meeting set for ${f.meeting_at}.`);
    if (body.stage) setStage(getLead(l.id), body.stage, req.user);
    return leadView(getLead(l.id));
  }));

  api.delete('/pipeline/leads/:id', admin, wrap((req) => {
    const l = getLead(req.params.id);
    if (!l) throw notFound();
    if (db.prepare('SELECT 1 FROM partner_commissions WHERE lead_id = ? AND paid_at IS NOT NULL').get(l.id)) throw bad('A commission for this partner was paid, so it stays.');
    db.prepare('DELETE FROM partner_commissions WHERE lead_id = ?').run(l.id);
    db.prepare('DELETE FROM partner_leads WHERE id = ?').run(l.id);
    return { ok: true };
  }));

  // Logging what happened moves the lead along: a reply to a contacted lead makes it replied, a meeting makes it a meeting.
  api.post('/pipeline/leads/:id/activity', staff, wrap((req, res) => {
    const l = getLead(req.params.id);
    if (!l) throw notFound();
    const kind = ACTIVITY_KINDS.includes(req.body?.kind) ? req.body.kind : null;
    const body = str(req.body?.body, 3000);
    if (!kind || !body) throw bad('Choose what happened and write a line about it.');
    log(l.id, req.user.id, kind, body);
    db.prepare("UPDATE partner_leads SET updated_at = datetime('now') WHERE id = ?").run(l.id);
    if (kind === 'email' && l.stage === 'target') setStage(l, 'contacted', req.user);
    if (kind === 'reply' && ['target', 'contacted'].includes(l.stage)) setStage(l, 'replied', req.user);
    if (kind === 'meeting' && ['target', 'contacted', 'replied'].includes(l.stage)) setStage(l, 'meeting', req.user);
    res.status(201);
    return leadView(getLead(l.id));
  }));

  // After a mail-merge wave: mark the leads that got the email as contacted (follow-up due in a week), or hand them over.
  api.post('/pipeline/bulk', staff, wrap((req) => {
    const ids = (Array.isArray(req.body?.ids) ? req.body.ids : []).map(Number).filter(Number.isInteger).slice(0, 2000);
    if (!ids.length) throw bad('Select some leads first.');
    let changed = 0;
    for (const id of ids) {
      const l = getLead(id);
      if (!l) continue;
      if (req.body.stage) { if (l.stage !== req.body.stage) { setStage(l, req.body.stage, req.user); changed++; } }
      else if ('owner_id' in req.body) {
        const f = leadFields({ owner_id: req.body.owner_id }, l, req.user);
        db.prepare("UPDATE partner_leads SET owner_id = ?, updated_at = datetime('now') WHERE id = ?").run(f.owner_id, l.id);
        changed++;
      }
    }
    return { changed };
  }));

  // Paste or upload the master spreadsheet as CSV. Known emails are skipped (or, with update, get empty fields filled).
  api.post('/pipeline/import', staff, wrap((req) => {
    const rows = parseCsv(req.body?.csv);
    if (rows.length < 2) throw bad('Paste a CSV with a header row and at least one lead.');
    if (rows.length > 3001) throw bad('Import up to 3,000 leads at a time.');
    const header = rows[0].map((h) => h.trim().toLowerCase());
    const map = header.map((h) => COLUMN.find(([, re]) => re.test(h))?.[0] ?? null);
    if (!map.includes('name')) throw bad('The CSV needs a column called Agency or Name.');
    const source = str(req.body?.source, 60) || null;
    let added = 0; let skipped = 0; let updated = 0;
    const errors = [];
    rows.slice(1).forEach((r, i) => {
      const raw = Object.fromEntries(map.map((k, j) => [k, r[j]]).filter(([k, v]) => k && v != null && String(v).trim() !== ''));
      if (!raw.name) { skipped++; return; }
      let f;
      let stage = null;
      try {
        // A Stage column carries where each agency already is, so a hand-over keeps every open conversation in place.
        if (raw.stage) {
          stage = stageOf(raw.stage);
          if (!stage) throw bad(`"${raw.stage}" is not a stage.`);
          if (['signed', 'active'].includes(stage) && !isAdmin(req.user)) throw new HttpError(403, 'Only the admin can import signed or active partners.');
        }
        const { stage: _s, ...fields } = raw;
        f = leadFields({ ...fields, email: raw.email?.split(/[\s,;]+/)[0], source: raw.source ?? source }, {}, req.user);
      } catch (e) { errors.push(`Row ${i + 2}: ${e.message}`); skipped++; return; }
      const known = f.email ? db.prepare('SELECT * FROM partner_leads WHERE email = ?').get(f.email)
        : db.prepare('SELECT * FROM partner_leads WHERE lower(name) = lower(?) AND coalesce(country, \'\') = coalesce(?, \'\')').get(f.name, f.country ?? null);
      if (known) {
        const fill = Object.keys(f).filter((k) => f[k] != null && known[k] == null);
        if (req.body.update && fill.length) {
          db.prepare(`UPDATE partner_leads SET ${fill.map((k) => `${k} = ?`).join(', ')}, updated_at = datetime('now') WHERE id = ?`).run(...fill.map((k) => f[k]), known.id);
          updated++;
        } else skipped++;
        return;
      }
      f.owner_id = isAdmin(req.user) ? (req.body.owner_id ? Number(req.body.owner_id) : null) : req.user.id;
      f.created_by = req.user.id;
      if (stage && stage !== 'target') {
        // Imported partners are already where they are. They get no signed or activated date, so they don't count in
        // this week's report and earn no commission, and their next step (onboarding, a check-in) is due straight away.
        f.stage = stage; f.contacted_at = day();
        if (stage === 'contacted') f.next_action_on = addDays(WAIT.contacted);
      } else if (!stage && req.body.stage === 'contacted') { f.stage = 'contacted'; f.contacted_at = day(); f.next_action_on = addDays(WAIT.contacted); }
      const keys = Object.keys(f);
      const ins = db.prepare(`INSERT INTO partner_leads (${keys.join(', ')}) VALUES (${keys.map(() => '?').join(', ')})`).run(...keys.map((k) => f[k]));
      log(ins.lastInsertRowid, req.user.id, 'stage', `Imported${f.source ? ` from ${f.source}` : ''}.`);
      added++;
    });
    return { added, updated, skipped, errors: errors.slice(0, 20) };
  }));

  api.get('/pipeline.csv', staff, (req, res) => {
    const cols = ['id', 'name', 'country', 'kind', 'email', 'lang', 'website', 'contact_name', 'phone', 'source', 'stage', 'owner', 'next_action', 'next_action_on',
      'objection', 'contacted_at', 'replied_at', 'meeting_at', 'signed_at', 'activated_at', 'notes'];
    const rows = db.prepare('SELECT l.*, u.name owner FROM partner_leads l LEFT JOIN users u ON u.id = l.owner_id ORDER BY l.id').all();
    res.set('Content-Disposition', `attachment; filename="pairmundo-partners-${day()}.csv"`).type('text/csv')
      .send([cols.join(','), ...rows.map((r) => cols.map((c) => csvCell(r[c])).join(','))].join('\n') + '\n');
  });

  // ---------- the weekly report ----------
  /** What happened between two days (inclusive), for everyone or one owner: the Friday report, in numbers and words. */
  api.get('/pipeline/report', staff, wrap((req) => {
    const to = isDate(req.query.to) ? req.query.to : day();
    const from = isDate(req.query.from) ? req.query.from : addDays(-6, new Date(`${to}T00:00:00Z`));
    const owner = isAdmin(req.user) ? (req.query.owner ? Number(req.query.owner) : null) : req.user.id;
    const range = (col) => `date(${col}) BETWEEN ? AND ?`;
    const by = owner ? ' AND owner_id = ?' : '';
    const n = (col) => db.prepare(`SELECT COUNT(*) n FROM partner_leads WHERE ${range(col)}${by}`).get(from, to, ...(owner ? [owner] : [])).n;
    const acts = (kind) => db.prepare(`SELECT COUNT(*) n FROM partner_activity a JOIN partner_leads l ON l.id = a.lead_id WHERE a.kind = ? AND ${range('a.created_at')}${owner ? ' AND l.owner_id = ?' : ''}`)
      .get(kind, from, to, ...(owner ? [owner] : [])).n;
    const contacted = n('contacted_at'); const replied = n('replied_at');
    const nums = { added: n('created_at'), contacted, follow_ups: Math.max(0, acts('email')), replied, reply_rate: contacted ? Math.round((replied / contacted) * 100) : null,
      meetings: acts('meeting'), signed: n('signed_at'), activated: n('activated_at'), declined: n('declined_at') };
    const names = (col) => db.prepare(`SELECT name FROM partner_leads WHERE ${range(col)}${by} ORDER BY ${col}`).all(from, to, ...(owner ? [owner] : [])).map((r) => r.name);
    const stuck = db.prepare(`SELECT * FROM partner_leads WHERE stage IN ('replied', 'meeting', 'agreement', 'signed')${by}`).all(...(owner ? [owner] : [])).map(leadView).filter((l) => l.next.due);
    const text = [`Partnerships update, ${from} to ${to}`, '',
      `Emails: ${nums.contacted} first emails, ${nums.follow_ups} other emails logged. Replies: ${nums.replied}${nums.reply_rate != null ? ` (${nums.reply_rate}% of first emails this week)` : ''}.`,
      `Meetings: ${nums.meetings}. Signed: ${nums.signed}${nums.signed ? ` (${names('signed_at').join(', ')})` : ''}. Activated: ${nums.activated}${nums.activated ? ` (${names('activated_at').join(', ')})` : ''}. Declined: ${nums.declined}.`,
      '', stuck.length ? `Needs attention (${stuck.length}):\n${stuck.slice(0, 10).map((l) => `- ${l.name} (${l.stage}): ${l.next.text}`).join('\n')}` : 'Nothing overdue past the reply stage.'].join('\n');
    return { from, to, numbers: nums, text };
  }));

  // ---------- pay ----------
  /** One person's month: base, commission approved and still to approve, and whether it was paid. */
  const statement = (userId, month) => {
    const t = teamRow(userId);
    const lines = db.prepare(`SELECT c.*, l.name lead_name FROM partner_commissions c LEFT JOIN partner_leads l ON l.id = c.lead_id
      WHERE c.user_id = ? AND strftime('%Y-%m', c.created_at) = ? ORDER BY c.created_at, c.id`).all(userId, month);
    const base = db.prepare('SELECT * FROM partner_base_pay WHERE user_id = ? AND month = ?').get(userId, month);
    const approved = lines.filter((c) => c.approved_at).reduce((s, c) => s + c.amount_cents, 0);
    const pending = lines.filter((c) => !c.approved_at).reduce((s, c) => s + c.amount_cents, 0);
    const baseCents = base?.amount_cents ?? t?.base_cents ?? 0;
    const qStart = `${month.slice(0, 4)}-${String(Math.floor((Number(month.slice(5)) - 1) / 3) * 3 + 1).padStart(2, '0')}-01`;
    const quarterActivated = db.prepare("SELECT COUNT(*) n FROM partner_commissions WHERE user_id = ? AND kind = 'activated' AND date(created_at) >= ? AND strftime('%Y-%m', created_at) <= ?").get(userId, qStart, month).n;
    return { user_id: userId, name: db.prepare('SELECT name FROM users WHERE id = ?').get(userId)?.name, month, rates: t ?? null, lines,
      base_cents: baseCents, approved_cents: approved, pending_cents: pending, total_cents: baseCents + approved, base_paid: !!base,
      unpaid_cents: lines.filter((c) => c.approved_at && !c.paid_at).reduce((s, c) => s + c.amount_cents, 0) + (base ? 0 : baseCents),
      quarter_activated: quarterActivated };
  };

  api.get('/pipeline/pay', staff, wrap((req) => {
    syncActivations();
    const month = isMonth(req.query.month) ? req.query.month : day().slice(0, 7);
    const people = isAdmin(req.user) ? db.prepare('SELECT user_id FROM partner_team ORDER BY active DESC, created_at').all().map((r) => r.user_id) : [req.user.id];
    return { month, statements: people.map((id) => statement(id, month)),
      ...(isAdmin(req.user) ? {
        to_approve: db.prepare(`SELECT c.*, u.name user_name, l.name lead_name FROM partner_commissions c JOIN users u ON u.id = c.user_id
          LEFT JOIN partner_leads l ON l.id = c.lead_id WHERE c.approved_at IS NULL ORDER BY c.created_at`).all(),
        team: db.prepare('SELECT t.*, u.name, u.email, u.suspended FROM partner_team t JOIN users u ON u.id = t.user_id ORDER BY t.active DESC, u.name').all(),
      } : {}) };
  }));

  api.post('/pipeline/pay/approve', admin, wrap((req) => {
    const ids = (Array.isArray(req.body?.ids) ? req.body.ids : []).map(Number).filter(Number.isInteger);
    let approved = 0;
    for (const id of ids) approved += db.prepare("UPDATE partner_commissions SET approved_at = datetime('now') WHERE id = ? AND approved_at IS NULL").run(id).changes;
    return { approved };
  }));

  // Revenue share, the quarterly bonus or a correction: added by the admin, approved as it is added.
  api.post('/pipeline/pay/lines', admin, wrap((req, res) => {
    const b = req.body || {};
    const userId = Number(b.user_id);
    if (!teamRow(userId)) throw bad('Choose someone on the team.');
    const kind = ['revenue', 'bonus', 'adjustment'].includes(b.kind) ? b.kind : null;
    if (!kind) throw bad('Choose revenue share, bonus or adjustment.');
    let amount;
    try { amount = money(b.amount, 'The amount'); } catch (e) { throw bad(e.message); }
    if (!amount) throw bad('Enter an amount.');
    const leadId = b.lead_id ? Number(b.lead_id) : null;
    if (leadId && !getLead(leadId)) throw bad('That partner is not in the pipeline.');
    const r = db.prepare("INSERT INTO partner_commissions (user_id, lead_id, kind, amount_cents, note, approved_at) VALUES (?,?,?,?,?, datetime('now'))")
      .run(userId, leadId, kind, amount, str(b.note, 300) || null);
    res.status(201);
    return db.prepare('SELECT * FROM partner_commissions WHERE id = ?').get(r.lastInsertRowid);
  }));

  api.delete('/pipeline/pay/lines/:id', admin, wrap((req) => {
    const c = db.prepare('SELECT * FROM partner_commissions WHERE id = ?').get(Number(req.params.id));
    if (!c) throw notFound();
    if (c.paid_at) throw bad('That line is already paid.');
    db.prepare('DELETE FROM partner_commissions WHERE id = ?').run(c.id);
    return { ok: true };
  }));

  // After paying someone: records that month's base and marks approved commission up to the end of the month as paid.
  api.post('/pipeline/pay/paid', admin, wrap((req) => {
    const userId = Number(req.body?.user_id);
    const t = teamRow(userId);
    if (!t) throw bad('Choose someone on the team.');
    const month = isMonth(req.body?.month) ? req.body.month : null;
    if (!month) throw bad('Choose the month you paid.');
    db.prepare('INSERT OR IGNORE INTO partner_base_pay (user_id, month, amount_cents) VALUES (?,?,?)').run(userId, month, t.base_cents);
    const marked = db.prepare("UPDATE partner_commissions SET paid_at = datetime('now') WHERE user_id = ? AND approved_at IS NOT NULL AND paid_at IS NULL AND strftime('%Y-%m', created_at) <= ?").run(userId, month).changes;
    notify(userId, 'pipeline', 'Your pay for {month} has been sent.', { month }, '#/pipeline/pay');
    return { marked, ...statement(userId, month) };
  }));

  api.get('/pipeline/pay.csv', admin, (req, res) => {
    const month = isMonth(req.query.month) ? req.query.month : day().slice(0, 7);
    const usd = (c) => (c / 100).toFixed(2);
    const rows = db.prepare('SELECT user_id FROM partner_team ORDER BY created_at').all().map((r) => statement(r.user_id, month));
    res.set('Content-Disposition', `attachment; filename="pairmundo-partner-pay-${month}.csv"`).type('text/csv')
      .send(['name,month,base (USD),commission approved (USD),total (USD),still to approve (USD),base paid',
        ...rows.map((s) => [s.name, month, usd(s.base_cents), usd(s.approved_cents), usd(s.total_cents), usd(s.pending_cents), s.base_paid ? 'yes' : 'no'].map(csvCell).join(','))].join('\n') + '\n');
  });

  // ---------- the team ----------
  const rates = (b, t = {}) => {
    const out = {};
    try {
      for (const [k, label] of [['base_cents', 'Base'], ['signed_cents', 'Per signed partner'], ['activated_cents', 'Per activated partner']]) {
        const key = k.replace('_cents', '');
        out[k] = key in b && b[key] !== '' ? money(b[key], label) : t[k] ?? { base_cents: 40000, signed_cents: 4000, activated_cents: 8000 }[k];
        if (out[k] < 0) throw new Error(`${label} can't be negative.`);
      }
    } catch (e) { throw bad(e.message); }
    const pct = 'revshare_pct' in b && b.revshare_pct !== '' ? Number(b.revshare_pct) : t.revshare_pct ?? 7;
    if (!Number.isFinite(pct) || pct < 0 || pct > 100) throw bad('Revenue share is a percentage from 0 to 100.');
    // Family growth: a share of each Family Pass, an amount per placement started, and a monthly bonus at a number of new paying families.
    const num = (k, fallback, label, max) => {
      const v = k in b && b[k] !== '' ? Number(b[k]) : fallback;
      if (!Number.isFinite(v) || v < 0 || v > max) throw bad(`${label} must be a number from 0 to ${max}.`);
      return v;
    };
    const passPct = num('pass_pct', t.pass_pct ?? 0, 'Family Pass share', 100);
    const shareMonths = Math.round(num('share_months', t.share_months ?? 12, 'Months of pass share', 60));
    const bonusFamilies = Math.round(num('bonus_families', t.bonus_families ?? 0, 'Families for the monthly bonus', 100000));
    let startCents; let bonusCents; let onboardCents;
    try {
      onboardCents = 'onboard' in b && b.onboard !== '' ? money(b.onboard, 'Per family onboarded') : t.onboard_cents ?? 0;
      startCents = 'start' in b && b.start !== '' ? money(b.start, 'Per placement started') : t.start_cents ?? 0;
      bonusCents = 'bonus' in b && b.bonus !== '' ? money(b.bonus, 'Monthly bonus') : t.bonus_cents ?? 0;
    } catch (e) { throw bad(e.message); }
    if (startCents < 0 || bonusCents < 0 || onboardCents < 0) throw bad("Amounts can't be negative.");
    const basis = 'bonus_basis' in b && b.bonus_basis !== '' ? b.bonus_basis : t.bonus_basis ?? 'paying';
    if (!['paying', 'onboarded'].includes(basis)) throw bad('The bonus counts paying or onboarded families.');
    return { ...out, revshare_pct: pct, pass_pct: passPct, share_months: shareMonths, start_cents: startCents, bonus_families: bonusFamilies, bonus_cents: bonusCents,
      onboard_cents: onboardCents, bonus_basis: basis };
  };

  /** Adds a partner manager: an account that sees only the pipeline, and an email inviting them to set a password. */
  const addTeamMember = (b) => {
    const email = normEmail(b.email);
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw bad('Enter a valid email.');
    const name = str(b.name, 120);
    if (!name) throw bad('Name is required.');
    const r = rates(b);
    let user = db.prepare('SELECT * FROM users WHERE lower(trim(email)) = ?').get(email);
    if (user && user.role !== 'partner_manager') throw new HttpError(409, 'That email already has a member, agency or admin account. Use their work email.');
    if (!user) {
      const id = db.prepare("INSERT INTO users (email, password_hash, role, name, country, welcomed_at) VALUES (?,?, 'partner_manager', ?, ?, datetime('now'))")
        .run(email, hashPassword(randomBytes(24).toString('hex')), name, countryCode(b.country)).lastInsertRowid;
      user = db.prepare('SELECT * FROM users WHERE id = ?').get(id);
    }
    db.prepare(`INSERT INTO partner_team (user_id, base_cents, signed_cents, activated_cents, revshare_pct, pass_pct, share_months, start_cents, bonus_families, bonus_cents, onboard_cents, bonus_basis)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?)
      ON CONFLICT(user_id) DO UPDATE SET base_cents = excluded.base_cents, signed_cents = excluded.signed_cents, activated_cents = excluded.activated_cents,
      revshare_pct = excluded.revshare_pct, pass_pct = excluded.pass_pct, share_months = excluded.share_months, start_cents = excluded.start_cents,
      bonus_families = excluded.bonus_families, bonus_cents = excluded.bonus_cents, onboard_cents = excluded.onboard_cents, bonus_basis = excluded.bonus_basis, active = 1`)
      .run(user.id, r.base_cents, r.signed_cents, r.activated_cents, r.revshare_pct, r.pass_pct, r.share_months, r.start_cents, r.bonus_families, r.bonus_cents, r.onboard_cents, r.bonus_basis);
    db.prepare('UPDATE users SET suspended = 0 WHERE id = ?').run(user.id);
    Promise.resolve(mailer({ to: email, ...withMedia(teamInviteEmail({ name, email, link: `${publicBase()}/#/forgot` }),
      // What they'll be walking agencies through.
      { image: 'agency-profile-guide.jpg', alt: 'PairMundo profile guide for agencies', placement: 'bottom', base: publicBase(),
        link: `${publicBase()}/media/PairMundo-profile-guide-for-agencies.pdf`, caption: 'Open the full guide (PDF)' }) })).catch((e) => console.error('Email failed:', e.message));
    return { ...teamRow(user.id), name, email };
  };
  api.post('/pipeline/team', admin, wrap((req, res) => {
    const out = addTeamMember(req.body || {});
    res.status(201);
    return out;
  }));

  // Changing rates applies to what is earned from now on. Pausing someone signs them out and stops their login.
  api.put('/pipeline/team/:userId', admin, wrap((req) => {
    const t = teamRow(Number(req.params.userId));
    if (!t) throw notFound();
    const r = rates(req.body || {}, t);
    const active = 'active' in (req.body || {}) ? (req.body.active && req.body.active !== 'false' ? 1 : 0) : t.active;
    db.prepare('UPDATE partner_team SET base_cents = ?, signed_cents = ?, activated_cents = ?, revshare_pct = ?, pass_pct = ?, share_months = ?, start_cents = ?, bonus_families = ?, bonus_cents = ?, onboard_cents = ?, bonus_basis = ?, active = ? WHERE user_id = ?')
      .run(r.base_cents, r.signed_cents, r.activated_cents, r.revshare_pct, r.pass_pct, r.share_months, r.start_cents, r.bonus_families, r.bonus_cents, r.onboard_cents, r.bonus_basis, active, t.user_id);
    db.prepare('UPDATE users SET suspended = ? WHERE id = ?').run(active ? 0 : 1, t.user_id);
    if (!active) db.prepare('DELETE FROM sessions WHERE user_id = ?').run(t.user_id);
    return teamRow(t.user_id);
  }));

  return { syncActivations, syncSignups, suggest, addTeamMember, creditPass, creditStart, creditOnboard };
}
