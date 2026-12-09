import express from 'express';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { createHash, randomBytes, randomInt, timingSafeEqual } from 'node:crypto';
import { json, tx } from './db.js';
import { hashPassword, verifyPassword, createSession, sessionMiddleware, requireAuth, requireRole, rateLimit } from './auth.js';
import { scoreMatch, checkCompliance, ageOn } from './matching.js';
import { LEGACY_CRITERIA, PROGRAMS, REVIEW_CRITERIA, familyDocuments, reviewScore, placementTaskList, visaRoute } from './programs.js';
import { buildAgreement, buildHostLetter, cleanTerms, defaultTerms, REQUIRED_TERMS } from './agreement.js';
import { DEMO_LOGINS, isDemoEmail } from './demo.js';
import { createMailer, withMedia, welcomeEmail, agencyFamilyInviteEmail, agencyUpdateEmail, agencyUploadOfferEmail, agencyLeadEmail, agencyNetworkInviteEmail, ambassadorInviteEmail, codeEmail, launchEmail, accountInviteEmail, profileInviteEmail, referenceEmail, teamInviteEmail, waitlistEmail } from './mailer.js';
import { mountPipeline } from './pipeline.js';
import { mountMeetings } from './meetings.js';
import { mountOutreach } from './outreach.js';
import { createGmailMailbox } from './outreach-mail.js';
import { createBrain } from './outreach-brain.js';
import { mountSocial } from './social-agent.js';
import { createMeta } from './social-meta.js';
import { createSocialBrain } from './social-brain.js';
import { createStock } from './social-stock.js';
import { createAds } from './social-ads.js';
import { mountHiring } from './hiring.js';
import { mountNearby } from './nearby.js';
import { createJourney } from './journey.js';
import { mountCommunity } from './community.js';
import { mountGuide, placementJourney } from './guide.js';
import { countryName, pickLang, t as translate } from './i18n.js';
import { createCheckout, createIdentity, verifyWebhook } from './identity.js';
import { createRevenueCat, storeName, webhookAuthorized } from './revenuecat.js';
import { createPusher, isPushToken } from './push.js';
import { createStorage } from './storage.js';
import { createModerator } from './moderation.js';
import { findContacts, redactContacts, scanProfile, KIND_LABEL, PROFILE_TEXT_FIELDS } from './contacts.js';
import { createBackups } from './backup.js';
import { createVideo, CALL_HOURS } from './video.js';
import { createPayouts } from './payouts.js';
import { createBilling } from './billing.js';
import { mountPartners, PARTNER_OF } from './partners.js';
import { createSocial, SocialError, socialProviders } from './social.js';
import { createGeo } from './geo.js';
import { mountSeo } from './seo.js';

const PUBLIC_DIR = join(dirname(fileURLToPath(import.meta.url)), '..', 'public');
const MAX_PHOTOS = 6;
const PHOTO_TYPES = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };
const MAX_PHOTO_BYTES = 5 * 1024 * 1024;
/** Emails are matched without case or spaces, so "Me@x.com " and "me@x.com" are the same account. */
export const normEmail = (e) => String(e || '').trim().toLowerCase();

const AP_JSON = ['languages', 'preferred_countries', 'age_groups', 'skills', 'traits', 'hobbies', 'certificates'];
const LEVELS = ['native', 'C2', 'C1', 'B2', 'B1', 'A2', 'A1'];
// Picked from fixed lists in the apps, so only short keys are stored.
const KEY_LISTS = ['traits', 'hobbies'];
const FAM_JSON = ['children', 'languages', 'required_languages', 'preferred_nationalities'];
const AP_FIELDS = ['birth_date', 'nationality', 'gender', 'childcare_years', 'drivers_license', 'non_smoker', 'ok_with_pets', 'available_from', 'duration_months', 'education', 'bio', 'video_url', 'visible', 'goal', 'ideal_family', ...AP_JSON];
const FAM_FIELDS = ['start_date', 'duration_months', 'weekly_hours', 'pocket_money', 'needs_driver', 'has_pets', 'smoking_household', 'private_room', 'bio', 'visible', ...FAM_JSON];
const USER_FIELDS = ['name', 'country', 'city'];
// Asked during family onboarding: "Would you also use PairMundo to find a babysitter?" Private: only the family and admins see it.
const SITTER_ANSWERS = ['yes', 'maybe', 'no'];
// Checklist steps a partner offer can sit on, found from the step's title.
const PARTNER_SLOTS = { insurance: /insurance/i, travel: /^Book travel$/, language: /language course|Swedish course|French classes/i, arrival: /^Arrival and local registration$/,
  sponsor: /designated au pair sponsor|recognised au pair agency/i };
const REFERRAL_STATUSES = ['referred', 'in_process', 'started', 'not_going'];
const taskSlot = (title) => Object.keys(PARTNER_SLOTS).find((k) => PARTNER_SLOTS[k].test(title)) || null;
// Reviews become visible once both sides have reviewed, or 14 days after the placement ends.
const REVIEW_REVEAL_DAYS = 14;
const CODE_MINUTES = 30;
const CODE_MAX_ATTEMPTS = 5;

/** The Family Pass: what families buy to message au pairs, as 1 or 3 months paid once. */
// amount/currency are the website price (Stripe). product_id is the one-off (consumable) in-app product set up in
// App Store Connect, Google Play and RevenueCat; the stores charge their own listed price.
export const PASS_PLANS = [
  { id: 'month', days: 30, price: '€39', amount: 3900, currency: 'eur', product_id: 'family_pass_30', ios_product_id: 'family_pass_1m', name: 'PairMundo Family Pass (1 month)' },
  { id: 'quarter', days: 90, price: '€79', amount: 7900, currency: 'eur', product_id: 'family_pass_90', name: 'PairMundo Family Pass (3 months)' },
  { id: 'half', days: 180, price: '€119', amount: 11900, currency: 'eur', product_id: 'family_pass_180', name: 'PairMundo Family Pass (6 months)' },
];
// The 3-month pass is the default, and what app versions from before the 1-month pass show.
export const FAMILY_PASS = PASS_PLANS[1];
const passPlan = (key, value) => PASS_PLANS.find((p) => p[key] === value);
// Apple never lets a deleted product ID be reused, so a plan can have a different ID on the App Store.
const planFor = (product) => PASS_PLANS.find((p) => p.product_id === product || p.ios_product_id === product);
/** The Rematch Guarantee: paid once, it covers one placement. If the placement is cancelled before the stay starts or
 *  within cover_days of the start date, the family gets pass_days of the Family Pass free to find the next au pair. */
export const REMATCH = { id: 'rematch', price: '€29', amount: 2900, currency: 'eur', product_id: 'rematch_guarantee', name: 'PairMundo Rematch Guarantee', cover_days: 183, pass_days: 90 };
/** What an ambassador earns for people who join with their referral code, in US cents (ambassadors are paid in
 *  dollars, whatever the Family Pass costs). Au pair profile rewards count only once the au pair's ID is verified,
 *  and stop at the monthly cap, because a profile alone is easy to fake. */
/** How many au pairs with a live profile each partner agency aims for. */
export const AGENCY_AUPAIR_GOAL = 50;
export const AMBASSADOR_REWARDS = { currency: 'usd', profile: 200, profile_monthly_cap: 10000, pass: 1500, placement: 4000 };

/** Certificates an au pair adds themselves: one per kind, with a short note such as "IELTS 7.0" or "Red Cross, 2026". */
const cleanCerts = (list) => {
  const seen = new Set();
  return list.filter((c) => c && /^[a-z_]{1,24}$/.test(c.kind) && !seen.has(c.kind) && seen.add(c.kind))
    .slice(0, 10).map((c) => ({ kind: c.kind, detail: str(c.detail, 80) || null }));
};
/** Au pair languages as [{code, level}], with the level on the CEFR scale (or native). */
const cleanLangs = (list) => {
  const seen = new Set();
  return list.filter((l) => l && /^[a-z]{2,3}$/.test(l.code) && !seen.has(l.code) && seen.add(l.code))
    .slice(0, 12).map((l) => ({ code: l.code, level: LEVELS.includes(l.level) ? l.level : 'B2' }));
};

class HttpError extends Error {
  constructor(status, message, code) { super(message); this.status = status; this.code = code; }
}
const bad = (msg) => new HttpError(400, msg);
const notFound = (msg = 'Not found.') => new HttpError(404, msg);
const forbidden = (msg = 'Not allowed.') => new HttpError(403, msg);

/** node:sqlite only binds numbers, strings, null and buffers. */
const sql = (v) => (v === undefined ? null : typeof v === 'boolean' ? Number(v) : v);
// What the apps get for a chat message. A call message says whether its call is still open, never the room address itself.
const MSG_COLS = `id, sender_id, body, created_at, read_at, call_url IS NOT NULL AS is_call,
  (call_url IS NOT NULL AND created_at > datetime('now', '-${CALL_HOURS} hours')) AS call_open`;
const str = (v, max = 5000) => (v == null ? null : String(v).trim().slice(0, max));
const isDate = (v) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v));

export function seedPrograms(db) {
  // Seed rows are refreshed on every start so corrections reach existing databases, unless an admin has edited the row.
  const cols = ['name', 'currency', 'visa', 'min_age', 'max_age', 'max_weekly_hours', 'max_daily_hours', 'min_pocket_money', 'pocket_money_note',
    'min_months', 'max_months', 'agency_required', 'family_obligations', 'notes', 'official_source', 'last_reviewed', 'status', 'status_note', 'eu_eea_only'];
  const ins = db.prepare(`INSERT INTO country_programs (code, ${cols.join(', ')}) VALUES (?${', ?'.repeat(cols.length)})
    ON CONFLICT(code) DO UPDATE SET ${cols.map((c) => `${c} = excluded.${c}`).join(', ')} WHERE admin_edited = 0`);
  for (const p of PROGRAMS) {
    ins.run(p.code, p.name, p.currency, p.visa, p.min_age, p.max_age, p.max_weekly_hours, sql(p.max_daily_hours),
      sql(p.min_pocket_money), p.pocket_money_note, p.min_months, p.max_months, p.agency_required,
      json.str(p.family_obligations), p.notes, p.official_source, '2026-10', p.status || 'open', sql(p.status_note), p.eu_eea_only || 0);
  }
}

export function createApp(db, { mailer = createMailer(), pusher = createPusher(), storage, identity = createIdentity(), checkout = createCheckout(), revenuecat = createRevenueCat(), backups = createBackups(db), moderator = createModerator(), video = createVideo(), payouts = createPayouts(), billing = createBilling(), social = createSocial(), geo, outreachMailbox = createGmailMailbox(), outreachBrain = createBrain(), outreachResolveMx, socialMeta = createMeta(), socialBrain = createSocialBrain(), socialStock = createStock(), socialAds = createAds(), meetingsFetch, now } = {}) {
  const UPLOAD_DIR = process.env.UPLOAD_DIR || 'data/uploads';
  // Demo accounts' addresses don't exist, so nothing is sent to them.
  const sendMail = mailer;
  mailer = (m) => (isDemoEmail(m?.to) ? Promise.resolve({ skipped: 'demo' }) : sendMail(m));
  storage ??= createStorage({ dir: UPLOAD_DIR });
  seedPrograms(db);
  const app = express();
  app.disable('x-powered-by');
  // Behind a hosting proxy (Render, Railway, ...) this makes req.ip the visitor's address, so rate limits apply per person.
  if (process.env.NODE_ENV === 'production' || process.env.TRUST_PROXY) app.set('trust proxy', 1);
  // Stripe signs the exact bytes it sends, so this route reads the raw body before the JSON parser below.
  app.post('/api/stripe/webhook', express.raw({ type: '*/*', limit: '200kb' }), (req, res) => stripeWebhook(req, res));
  app.use('/api/me/photos', express.json({ limit: '8mb' }));
  app.use('/api/me/certificates', express.json({ limit: '8mb' }));
  // Job applications carry a CV.
  app.use('/api/jobs', express.json({ limit: '6mb' }));
  app.use(express.json({ limit: '200kb' }));
  // The mobile app talks to this API with a Bearer token. Native apps ignore CORS; this lets its web preview work too.
  const corsOrigin = process.env.CORS_ORIGIN || '*';
  app.use('/api', (req, res, next) => {
    res.set('Access-Control-Allow-Origin', corsOrigin);
    res.set('Access-Control-Allow-Headers', 'Authorization, Content-Type');
    res.set('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
    if (req.method === 'OPTIONS') return res.sendStatus(204);
    next();
  });
  app.use((_req, res, next) => {
    res.set('X-Content-Type-Options', 'nosniff');
    res.set('Referrer-Policy', 'same-origin');
    next();
  });
  app.use(sessionMiddleware(db));
  // Remember which language each person's app uses, so their notifications and emails match it.
  app.use((req, res, next) => {
    const lang = req.user && pickLang(req.get('accept-language'));
    if (lang && lang !== req.user.lang) { db.prepare('UPDATE users SET lang = ? WHERE id = ?').run(lang, req.user.id); req.user.lang = lang; }
    next();
  });

  // ---------- helpers ----------
  const getProgram = (code) => {
    const p = db.prepare('SELECT * FROM country_programs WHERE code = ?').get(code ?? '');
    if (p) p.family_obligations = json.parse(p.family_obligations);
    return p;
  };

  const photosOf = (u) => { const ph = json.parse(u.photos); return ph.length ? ph : u.photo_url ? [u.photo_url] : []; };
  /** "Maria García López" → "Maria G.": the name other members see. */
  const shortName = (name) => {
    const w = String(name || '').trim().split(/\s+/);
    return w.length < 2 ? w[0] : `${w[0]} ${Array.from(w[w.length - 1])[0].toLocaleUpperCase()}.`;
  };
  /** The full name is for the person themselves, admins, and the other side of a confirmed placement (contracts and visa papers need it). */
  const seesFullName = (viewer, u) => !!viewer && (viewer.id === u.id || viewer.role === 'admin'
    || !!db.prepare(`SELECT 1 FROM placements WHERE status IN ('confirmed', 'active', 'completed') AND fee_hold = 0
        AND ((aupair_id = ? AND family_id = ?) OR (aupair_id = ? AND family_id = ?))`).get(viewer.id, u.id, u.id, viewer.id));
  /** The partner agency an au pair joined with, shown on their profile so families know who prepared them. */
  const agencyOf = (u) => (u.role === 'aupair' && u.ref_code
    ? db.prepare("SELECT name FROM ambassadors WHERE code = ? AND kind = 'agency' AND active = 1").get(u.ref_code)?.name ?? null : null);
  /** The partner agency whose space a family or au pair belongs to, if any. */
  const agencySpace = (u) => (u?.ref_code && ['aupair', 'family'].includes(u.role)
    ? db.prepare("SELECT * FROM ambassadors WHERE code = ? AND kind = 'agency' AND active = 1").get(u.ref_code) ?? null : null);
  /** Partner agencies that take new families in this family's country, for families not yet in an agency's space. */
  const agenciesForFamily = (u) => {
    if (u?.role !== 'family' || !u.country || agencySpace(u)) return [];
    return db.prepare(`SELECT a.id, a.code, a.name, a.website, a.network_about,
        (SELECT r.code FROM agency_referrals r WHERE r.ambassador_id = a.id AND r.user_id = ? AND r.created_at >= datetime('now', '-12 months')) referral
      FROM ambassadors a WHERE a.kind = 'agency' AND a.active = 1 AND a.demo = 0 AND a.takes_families = 1 AND a.country = ? AND a.user_id IS NOT NULL ORDER BY a.name`)
      .all(u.id, u.country).map((a) => ({ code: a.code, name: a.name, website: a.website || null, about: a.network_about || null, requested: !!a.referral }));
  };
  // The agency network: agencies find each other, work together and show memberships like IAPA. Off until AGENCY_NETWORK=on.
  const agencyNetworkOn = () => process.env.AGENCY_NETWORK === 'on';
  /** The agencies an agency works with, whose families and au pairs can meet its own. */
  const partnersOf = (a) => (a && agencyNetworkOn() ? db.prepare(`SELECT x.* FROM agency_partnerships p
      JOIN ambassadors x ON x.id = CASE WHEN p.from_id = ? THEN p.to_id ELSE p.from_id END
      WHERE p.status = 'accepted' AND ? IN (p.from_id, p.to_id) AND x.kind = 'agency' AND x.active = 1`).all(a.id, a.id) : []);
  const partnered = (a, b) => !!a && !!b && partnersOf(a).some((x) => x.id === b.id);
  /** Memberships PairMundo checked, shown as badges. */
  const agencyBadges = (ambassadorId) => db.prepare("SELECT org, org_name FROM agency_affiliations WHERE ambassador_id = ? AND status = 'verified' ORDER BY id")
    .all(ambassadorId);
  /** The agency's criteria for au pairs from the whole app, or null when its families see only its own au pairs. */
  const criteriaOf = (a, k = 'aupair_criteria') => { if (!a?.[k]) return null; try { return JSON.parse(a[k]); } catch { return null; } };
  /** Whether a family fits the criteria an agency set for who its shared au pairs are shown to. No criteria: every family. */
  const fitsFamily = (p, u, c) => {
    if (!c) return true;
    if (!p || c.only_own) return false;
    if (c.countries?.length && !c.countries.includes(u.country)) return false;
    if (c.verified && !u.id_verified) return false;
    if (c.private_room && !p.private_room) return false;
    if (c.non_smoking && p.smoking_household) return false;
    if (c.max_weekly_hours && !(p.weekly_hours != null && p.weekly_hours <= c.max_weekly_hours)) return false;
    return true;
  };
  /** Whether an au pair's profile fits an agency's criteria. Language levels count from A1 up to native. */
  const fitsCriteria = (p, u, c) => {
    if (!c) return true;
    if (!p || c.only_own) return false;
    const rank = (l) => LEVELS.length - LEVELS.indexOf(l);
    if (c.nationalities?.length && !c.nationalities.includes(p.nationality)) return false;
    if (c.min_age && !(p.age != null && p.age >= c.min_age)) return false;
    if (c.max_age && !(p.age != null && p.age <= c.max_age)) return false;
    if (c.verified && !u.id_verified) return false;
    if (c.drivers_license && !p.drivers_license) return false;
    if (c.min_childcare_years && !(Number(p.childcare_years) >= c.min_childcare_years)) return false;
    return (c.languages || []).every((need) => (p.languages || []).some((l) => l.code === need.code && (!need.level || (LEVELS.includes(l.level) && rank(l.level) >= rank(need.level)))));
  };
  /** Who may see whom across agency spaces. By default everyone sees everyone. An agency can limit which au pairs
   *  outside its loop its families see (aupair_criteria) and which families outside its loop see its au pairs
   *  (family_criteria); {only_own: true} means none. Its own members and its partner agencies' always meet.
   *  The older closed network keeps a space to itself, except for au pairs it shares and au pairs that fit its criteria. */
  const closedApart = (a, b) => {
    // Demo accounts for app store review live in their own world (server/demo.js).
    if (!!a.demo !== !!b.demo) return true;
    const sa = agencySpace(a), sb = agencySpace(b);
    if (sa?.id === sb?.id || partnered(sa, sb)) return false;
    const blocks = (u, s, other) => {
      if (!s || u.role === other.role) return false;
      if (u.role === 'family') {
        const c = criteriaOf(s);
        if (c) return !fitsCriteria(getProfile(other), other, c);
        return !!s.closed_network;
      }
      if (s.closed_network && !s.share_aupairs) return true;
      const c = criteriaOf(s, 'family_criteria');
      return !!c && !fitsFamily(getProfile(other), other, c);
    };
    return blocks(a, sa, b) || blocks(b, sb, a);
  };
  // A placement whose agency fee isn't paid yet (fee_hold) doesn't unlock contact details or full names until it is.
  const confirmedPlacementBetween = (a, b) => !!db.prepare(`SELECT 1 FROM placements WHERE status IN ('confirmed', 'active', 'completed') AND fee_hold = 0
    AND ((aupair_id = ? AND family_id = ?) OR (aupair_id = ? AND family_id = ?))`).get(a, b, b, a);
  const heldPlacementBetween = (a, b) => db.prepare(`SELECT * FROM placements WHERE status = 'confirmed' AND fee_hold = 1
    AND ((aupair_id = ? AND family_id = ?) OR (aupair_id = ? AND family_id = ?))`).get(a, b, b, a);
  // Phone numbers, emails, links and social handles, so they can be hidden in an agency's chats.
  const HIDDEN = '[hidden until your agency confirms the placement]';
  const hideContacts = (text) => text
    .replace(/[\w.+-]+@[\w-]+(\.[\w-]+)+/g, HIDDEN)
    .replace(/\b(?:https?:\/\/|www\.)\S+/gi, HIDDEN)
    // 8 or more digits, but not a date like 2027-01-15
    .replace(/\+?\d[\d\s().-]{6,}\d/g, (m) => (m.replace(/\D/g, '').length >= 8 && !/^\d{4}-\d{2}-\d{2}$/.test(m) ? HIDDEN : m))
    .replace(/(^|\s)@[A-Za-z0-9_.]{3,}/g, (m, pre) => pre + HIDDEN)
    .replace(/\b(?:whats\s?app|telegram|insta(?:gram)?|snap(?:chat)?)\b/gi, HIDDEN);
  /** A message between two members, with contact details hidden if either side's agency asks for that and they haven't
   *  confirmed a placement together. Each hidden message is flagged to the agency. */
  const agencySafeText = (sender, other, text) => {
    if (!text) return text;
    const spaces = [agencySpace(sender), agencySpace(other)].filter((a) => a?.mask_contacts);
    if (!spaces.length || confirmedPlacementBetween(sender.id, other.id)) return text;
    const safe = hideContacts(text);
    if (safe !== text) for (const a of new Map(spaces.map((x) => [x.id, x])).values()) {
      db.prepare("INSERT INTO agency_flags (ambassador_id, user_id, user_name, kind) VALUES (?,?,?,'contact')").run(a.id, sender.id, shortName(sender.name));
    }
    return safe;
  };
  // Where a family is with its agency. A family the agency hasn't moved yet is an enquiry.
  const FAMILY_STAGES = ['enquiry', 'approved', 'matching', 'matched', 'placed', 'finished', 'not_going'];
  const familyStage = (fam, a = agencySpace(fam)) => {
    const row = a ? db.prepare('SELECT * FROM agency_family_stages WHERE family_id = ? AND ambassador_id = ?').get(fam.id, a.id) : null;
    return { stage: row?.stage ?? 'enquiry', fee_paid: !!row?.fee_paid, note: row?.note ?? null, updated_at: row?.updated_at ?? null };
  };
  /** A family whose agency approves families first, and hasn't approved this one yet. */
  const awaitingAgency = (u) => {
    if (u?.role !== 'family') return null;
    const a = agencySpace(u);
    return a?.approve_families && ['enquiry', 'not_going'].includes(familyStage(u, a).stage) ? a : null;
  };
  const mustBeApproved = (u) => {
    const a = awaitingAgency(u);
    if (a) throw new HttpError(403, 'Your agency approves your account first. They will be in touch soon.', 'agency_approval');
  };
  /** Records when a family and an au pair in the same agency space, or in two partner agencies' spaces, first matched.
   *  With partners, both agencies get the record, each naming the other. */
  const logIntroduction = (x, y, how) => {
    const [fam, ap] = x.role === 'family' ? [x, y] : [y, x];
    if (fam.role !== 'family' || ap.role !== 'aupair') return;
    const fa = agencySpace(fam), aa = agencySpace(ap);
    if (!fa || !aa || (fa.id !== aa.id && !partnered(fa, aa))) return;
    const log = db.prepare('INSERT OR IGNORE INTO agency_introductions (ambassador_id, family_id, aupair_id, family_name, aupair_name, how, partner_name) VALUES (?,?,?,?,?,?,?)');
    if (fa.id === aa.id) log.run(fa.id, fam.id, ap.id, fam.name, ap.name, how, null);
    else for (const [a, other] of [[fa, aa], [aa, fa]]) log.run(a.id, fam.id, ap.id, fam.name, ap.name, how, other.name);
  };
  /** A member as `viewer` may see them. With no viewer, only the short name is shown. */
  const publicUser = (u, viewer = null) => u && ({
    id: u.id, role: u.role, name: seesFullName(viewer, u) ? u.name : shortName(u.name), country: u.country, city: u.city, photo_url: photosOf(u)[0] || null, photos: photosOf(u),
    verification: { id: !!u.id_verified, references: !!u.references_checked, background: !!u.background_checked },
    agency: agencyOf(u),
    // The memberships of the agency that prepared an au pair, like IAPA.
    ...(agencyNetworkOn() && agencyOf(u) ? { agency_badges: agencyBadges(agencySpace(u).id).map((b) => b.org_name) } : {}),
    member_since: u.created_at, last_active_at: u.last_active_at,
  });

  const getProfile = (user) => {
    if (user.role === 'aupair') {
      const p = db.prepare('SELECT * FROM aupair_profiles WHERE user_id = ?').get(user.id);
      if (!p) return null;
      for (const k of AP_JSON) p[k] = json.parse(p[k]);
      p.age = ageOn(p.birth_date);
      const checked = new Set(db.prepare("SELECT kind FROM certificate_proofs WHERE user_id = ? AND status = 'verified'").all(user.id).map((r) => r.kind));
      p.certificates = p.certificates.map((c) => ({ ...c, verified: checked.has(c.kind) }));
      return p;
    }
    if (user.role === 'family') {
      const p = db.prepare('SELECT * FROM family_profiles WHERE user_id = ?').get(user.id);
      if (!p) return null;
      for (const k of FAM_JSON) p[k] = json.parse(p[k]);
      delete p.wants_sitter;
      return p;
    }
    return null;
  };
  /** The member's own profile, with the private answers others must not see. */
  const ownProfile = (user) => {
    const p = getProfile(user);
    if (p && user.role === 'family') p.wants_sitter = db.prepare('SELECT wants_sitter FROM family_profiles WHERE user_id = ?').get(user.id)?.wants_sitter ?? null;
    return p;
  };

  const visibleReviewsSql = `r.hidden = 0 AND (
      EXISTS (SELECT 1 FROM reviews r2 WHERE r2.placement_id = r.placement_id AND r2.reviewer_id = r.reviewee_id)
      OR date(p.end_date, '+${REVIEW_REVEAL_DAYS} days') <= date('now'))`;

  // A profile's score is the average of its review scores; each factor's average is shown under it, current factors first.
  const ratingSummary = (userId) => {
    const rows = db.prepare(`SELECT r.overall, r.score, r.criteria FROM reviews r JOIN placements p ON p.id = r.placement_id
                             WHERE r.reviewee_id = ? AND ${visibleReviewsSql}`).all(userId);
    if (!rows.length) return { avg: null, count: 0, criteria: {} };
    const crit = {};
    for (const r of rows) {
      for (const [k, v] of Object.entries(json.parse(r.criteria, {}))) {
        (crit[LEGACY_CRITERIA[k] || k] ||= []).push(v);
      }
    }
    const avg = (a) => Math.round((a.reduce((s, x) => s + x, 0) / a.length) * 10) / 10;
    const order = [...new Set([...REVIEW_CRITERIA.aupair, ...REVIEW_CRITERIA.family])];
    const rank = (k) => (order.includes(k) ? order.indexOf(k) : order.length);
    return {
      avg: avg(rows.map((r) => r.score ?? r.overall)),
      count: rows.length,
      criteria: Object.fromEntries(Object.keys(crit).sort((a, b) => rank(a) - rank(b)).map((k) => [k, avg(crit[k])])),
    };
  };

  /** Sends a push notification to every phone the user is signed in on. Never blocks or fails the request. */
  const push = (userId, body, link = null, title = 'PairMundo') => {
    const tokens = db.prepare('SELECT token FROM push_tokens WHERE user_id = ?').all(userId).map((r) => r.token);
    if (!tokens.length) return;
    const messages = tokens.map((to) => ({ to, title, body, sound: 'default', data: { link } }));
    Promise.resolve().then(() => pusher(messages)).then((tickets) => {
      // Forget phones that uninstalled the app or turned notifications off.
      (tickets || []).forEach((t, i) => {
        if (t?.details?.error === 'DeviceNotRegistered') db.prepare('DELETE FROM push_tokens WHERE token = ?').run(tokens[i]);
      });
    }).catch((e) => console.error('Push failed:', e.message));
  };
  /** Tell someone about something, in their language. text is English with {placeholders} filled from vars. */
  const notify = (userId, kind, english, vars, link = null) => {
    const text = translate(db.prepare('SELECT lang FROM users WHERE id = ?').get(userId)?.lang, english, vars);
    db.prepare('INSERT INTO notifications (user_id, kind, text, link) VALUES (?,?,?,?)').run(userId, kind, text, link);
    push(userId, text, link);
  };

  const getUser = (id) => db.prepare('SELECT * FROM users WHERE id = ?').get(Number(id));

  const acceptedRequestBetween = (a, b) => db.prepare(`SELECT id FROM match_requests WHERE status = 'accepted'
      AND ((from_user = ? AND to_user = ?) OR (from_user = ? AND to_user = ?))`).get(a, b, b, a);

  const conversationFor = (a, b, create = false) => {
    const [x, y] = a < b ? [a, b] : [b, a];
    let c = db.prepare('SELECT * FROM conversations WHERE user_a = ? AND user_b = ?').get(x, y);
    if (!c && create) {
      db.prepare('INSERT INTO conversations (user_a, user_b) VALUES (?, ?)').run(x, y);
      c = db.prepare('SELECT * FROM conversations WHERE user_a = ? AND user_b = ?').get(x, y);
    }
    return c;
  };

  /** Accept a pending request: opens the conversation and carries the intro message into it. */
  const acceptRequest = (r, how = 'match') => tx(db, () => {
    db.prepare("UPDATE match_requests SET status = 'accepted', responded_at = datetime('now') WHERE id = ?").run(r.id);
    logIntroduction(getUser(r.from_user), getUser(r.to_user), how);
    const c = conversationFor(r.from_user, r.to_user, true);
    if (r.message) db.prepare('INSERT INTO messages (conversation_id, sender_id, body, created_at) VALUES (?,?,?,?)')
      .run(c.id, r.from_user, r.message, r.created_at);
    return c;
  });

  // ---------- blocking ----------
  /** SQL condition: neither side has blocked the other. Bind the viewer's id twice. */
  const notBlocked = (col) => `NOT EXISTS (SELECT 1 FROM blocks b WHERE (b.user_id = ? AND b.target_id = ${col}) OR (b.target_id = ? AND b.user_id = ${col}))`;
  const blockedBetween = (a, b) => !!db.prepare('SELECT 1 FROM blocks WHERE (user_id = ? AND target_id = ?) OR (user_id = ? AND target_id = ?)').get(a, b, b, a);

  // ---------- email codes ----------
  const hashCode = (code) => createHash('sha256').update(String(code)).digest('hex');
  const issueCode = (user, purpose) => {
    const code = String(randomInt(0, 1000000)).padStart(6, '0');
    const expires = new Date(Date.now() + CODE_MINUTES * 60000).toISOString();
    db.prepare(`INSERT INTO email_codes (user_id, purpose, code_hash, expires_at, attempts) VALUES (?,?,?,?,0)
      ON CONFLICT(user_id, purpose) DO UPDATE SET code_hash = excluded.code_hash, expires_at = excluded.expires_at, attempts = 0`)
      .run(user.id, purpose, hashCode(code), expires);
    Promise.resolve(mailer({ to: user.email, ...codeEmail(purpose, code, user.lang) })).catch((e) => console.error('Email failed:', e.message));
  };
  /** Checks a code and uses it up. Wrong guesses count; after a few the code stops working. */
  const useCode = (userId, purpose, code) => {
    const row = db.prepare('SELECT * FROM email_codes WHERE user_id = ? AND purpose = ?').get(userId, purpose);
    if (!row || row.expires_at < new Date().toISOString()) throw bad('That code has expired. Ask for a new one.');
    if (row.attempts >= CODE_MAX_ATTEMPTS) throw bad('Too many wrong tries. Ask for a new code.');
    const ok = timingSafeEqual(Buffer.from(row.code_hash, 'hex'), Buffer.from(hashCode(String(code || '').trim()), 'hex'));
    if (!ok) {
      db.prepare('UPDATE email_codes SET attempts = attempts + 1 WHERE user_id = ? AND purpose = ?').run(userId, purpose);
      throw bad('That code is not right. Check the email and try again.');
    }
    db.prepare('DELETE FROM email_codes WHERE user_id = ? AND purpose = ?').run(userId, purpose);
  };
  /** Liking, messaging and proposing placements need a confirmed email. */
  const mustBeVerified = (user) => {
    if (user.role !== 'admin' && !user.email_verified) throw new HttpError(403, 'Confirm your email first. We sent you a 6-digit code.', 'email_unverified');
  };
  /** What a member still needs before others see them in Discover and before they can like: a photo and a few words. */
  const profileGaps = (user) => {
    if (!['aupair', 'family'].includes(user.role)) return [];
    const bio = db.prepare(`SELECT bio FROM ${user.role === 'aupair' ? 'aupair_profiles' : 'family_profiles'} WHERE user_id = ?`).get(user.id)?.bio;
    return [...(photosOf(user).length ? [] : ['photo']), ...(String(bio ?? '').trim() ? [] : ['bio'])];
  };
  /** Liking and contacting someone need a confirmed email and a profile they can like back. */
  const mustBeReady = (user) => {
    mustBeVerified(user);
    if (profileGaps(user).length) throw new HttpError(403, 'Add a photo and a few words about you first, so they can like you back.', 'profile_incomplete');
  };

  const wrap = (fn) => (req, res, next) => {
    try {
      const out = fn(req, res);
      const send = (v) => { if (v !== undefined && !res.headersSent) res.json(v); };
      if (typeof out?.then === 'function') out.then(send, next); else send(out);
    } catch (e) { next(e); }
  };

  const api = express.Router();

  const authLimit = rateLimit({ windowMs: 60000, max: Number(process.env.AUTH_RATE_LIMIT || 30) });

  // ---------- ambassadors ----------
  // Ambassadors share a link (pairmundo.com/?ref=CODE) or a code people type at sign-up. Rewards are recorded as they
  // happen, so the monthly payout is just a sum, and paying out marks them paid.
  const referralCode = (v) => { const c = String(v ?? '').trim().toUpperCase(); return /^[A-Z0-9][A-Z0-9-]{2,23}$/.test(c) ? c : null; };
  // The training agency's code (demo = 1) can't be used to sign up or join: its members are demo accounts only.
  const ambassadorByCode = (code) => (code ? db.prepare('SELECT * FROM ambassadors WHERE code = ? AND active = 1 AND demo = 0').get(code) : undefined);
  const referralLink = (a) => `${publicBase()}/?ref=${encodeURIComponent(a.code)}`;
  const monthParam = (v) => (/^\d{4}-(0[1-9]|1[0-2])$/.test(v || '') ? v : null);
  /** Records a reward for whoever referred userId. Each person earns their ambassador each kind of reward once. */
  const addReward = (userId, kind, amount, note = null) => {
    const u = getUser(userId);
    const a = u?.ref_code ? db.prepare('SELECT * FROM ambassadors WHERE code = ?').get(u.ref_code) : null;
    // Ambassadors earn once they accepted the agreement. Partner agencies tag their au pairs and earn only when the admin
    // switched it on for them; flyer distributors are paid per flyer instead.
    if (!a?.active || !partners.earns(a) || a.user_id === u.id || u.suspended || u.demo || u.test_account) return;
    if (kind === 'profile') {
      const used = db.prepare("SELECT COALESCE(SUM(amount_cents), 0) n FROM referral_rewards WHERE ambassador_id = ? AND kind = 'profile' AND created_at >= datetime('now', 'start of month')").get(a.id).n;
      amount = Math.max(0, Math.min(amount, AMBASSADOR_REWARDS.profile_monthly_cap - used));
    }
    db.prepare('INSERT OR IGNORE INTO referral_rewards (ambassador_id, user_id, kind, amount_cents, note) VALUES (?,?,?,?,?)').run(a.id, u.id, kind, Math.round(amount), note);
  };
  /** An au pair's profile counts once it has what families look at (a photo, about me, nationality, age, languages and
   *  dates) and their ID is verified. */
  const checkProfileReward = (userId) => {
    const u = getUser(userId);
    if (u?.role === 'family') return checkFamilyOnboarded(u);
    if (u?.role !== 'aupair' || !u.ref_code || !u.email_verified || !u.id_verified) return;
    if (profileComplete(u)) addReward(u.id, 'profile', AMBASSADOR_REWARDS.profile, 'Au pair profile complete');
  };
  /** A family counts as onboarded once its email is confirmed, it has a photo and a few words about itself, and its ID
   *  is verified. That is what a Family Growth Lead is paid a fixed amount for, whether or not the family later pays. */
  const familyOnboarded = (u) => !!(u?.role === 'family' && u.email_verified && u.id_verified && photosOf(u).length
    && String(db.prepare('SELECT bio FROM family_profiles WHERE user_id = ?').get(u.id)?.bio || '').trim());
  const checkFamilyOnboarded = (u) => { if (u.ref_code && familyOnboarded(u)) growthPay?.creditOnboard(u.id); };
  const profileComplete = (u) => {
    const p = db.prepare('SELECT * FROM aupair_profiles WHERE user_id = ?').get(u.id);
    return !!(photosOf(u).length && p?.bio && p.nationality && p.birth_date && json.parse(p.languages).length && p.available_from);
  };
  /** The people who joined with an ambassador's code and how far each has got, so the ambassador knows whom to nudge.
   *  Only the short name other members see anyway, never contact details. */
  const ambassadorPeople = (a) => {
    const rewarded = (uid, kind) => !!db.prepare('SELECT 1 FROM referral_rewards WHERE ambassador_id = ? AND user_id = ? AND kind = ?').get(a.id, uid, kind);
    return db.prepare("SELECT * FROM users WHERE ref_code = ? AND id IS NOT ? AND role IN ('aupair', 'family') AND suspended = 0 ORDER BY created_at DESC, id DESC LIMIT 300")
      .all(a.code, a.user_id).map((u) => ({
        name: shortName(u.name), role: u.role, country: u.country, joined: String(u.created_at).slice(0, 10), email_confirmed: !!u.email_verified,
        ...(u.role === 'aupair'
          ? { profile_complete: profileComplete(u), id_verified: !!u.id_verified, counted: rewarded(u.id, 'profile') }
          : { pass: rewarded(u.id, 'pass') }),
      }));
  };
  /** What an ambassador's code brought in, for one month (YYYY-MM) or all time. owed_cents is everything not paid yet. */
  const ambassadorStats = (a, month = null) => {
    const when = month ? " AND strftime('%Y-%m', created_at) = ?" : '';
    const m = month ? [month] : [];
    const people = db.prepare(`SELECT SUM(role = 'aupair') aupairs, SUM(role = 'family') families FROM users
      WHERE ref_code = ? AND id IS NOT ? AND demo = ? AND test_account = 0 AND suspended = 0${when}`).get(a.code, a.user_id, a.demo ? 1 : 0, ...m);
    const r = db.prepare(`SELECT SUM(kind = 'profile') profiles, SUM(kind = 'pass') passes, SUM(kind = 'placement') placements,
      COALESCE(SUM(amount_cents), 0) earned_cents FROM referral_rewards WHERE ambassador_id = ?${when}`).get(a.id, ...m);
    return {
      waitlist: db.prepare(`SELECT COUNT(*) n FROM waitlist WHERE ref_code = ?${when}`).get(a.code, ...m).n,
      aupairs: people.aupairs || 0, families: people.families || 0,
      profiles: r.profiles || 0, passes: r.passes || 0, placements: r.placements || 0, earned_cents: r.earned_cents,
      owed_cents: db.prepare('SELECT COALESCE(SUM(amount_cents), 0) n FROM referral_rewards WHERE ambassador_id = ? AND paid_at IS NULL').get(a.id).n,
    };
  };
  // Both count real members only (not suspended or test accounts); the staff training agency (demo) counts its demo members.
  /** What a partner agency's code brought in, for one month (YYYY-MM, by when the au pair joined) or all time. */
  const agencyStats = (a, month = null) => {
    const when = month ? " AND strftime('%Y-%m', u.created_at) = ?" : '';
    const r = db.prepare(`SELECT COUNT(*) aupairs,
        SUM((json_array_length(coalesce(u.photos, '[]')) > 0 OR u.photo_url IS NOT NULL) AND trim(coalesce(p.bio, '')) <> '') profiles,
        SUM(u.id_verified) verified,
        SUM(EXISTS (SELECT 1 FROM placements pl WHERE pl.aupair_id = u.id AND pl.status IN ('confirmed', 'active', 'completed'))) placements
      FROM users u LEFT JOIN aupair_profiles p ON p.user_id = u.id WHERE u.ref_code = ? AND u.role = 'aupair' AND u.id IS NOT ?
        AND u.demo = ? AND u.test_account = 0 AND u.suspended = 0${when}`)
      .get(a.code, a.user_id, a.demo ? 1 : 0, ...(month ? [month] : []));
    return { aupairs: r.aupairs || 0, profiles: r.profiles || 0, verified: r.verified || 0, placements: r.placements || 0 };
  };
  // ---------- flyer distributors ----------
  // Someone who delivers flyers to mailboxes, under the ambassador umbrella but paid differently: each delivery session
  // (area, flyers, date) earns flyer_rate per flyer, and every family who joins through one of that distributor's areas
  // within bonus_days of a session there earns family_bonus on its own. Amounts are in öre. The distributor sends their
  // own count from their page and it earns once the admin approves it; the admin can also log a session directly.
  const areasOf = (a) => (Array.isArray(a.areas) ? a.areas : json.parse(a.areas, []));
  // door-nacka → Nacka, as the website shows it.
  const areaLabel = (src) => ({ taby: 'Täby', saltsjobaden: 'Saltsjöbaden' })[src.replace(/^door-/, '')] || src.replace(/^door-/, '').replace(/^./, (c) => c.toUpperCase());
  const krText = (ore) => `${(ore / 100).toFixed(2).replace(/\.00$/, '')} kr`;
  /** Records the family bonuses a distributor's sessions have brought in so far. Safe to run any time: each family's
   *  email counts once, the first time it shows up on the waitlist or as a family account. */
  const syncFlyerBonuses = (a) => {
    if (a.kind !== 'distributor' || !a.active) return;
    const families = db.prepare(`INSERT OR IGNORE INTO flyer_bonuses (ambassador_id, session_id, email, area, amount_ore, joined_at)
      SELECT ?, ?, email, ?, ?, MIN(created_at) FROM (
        SELECT lower(trim(email)) email, source, created_at FROM waitlist WHERE coalesce(role, '') <> 'aupair'
        UNION ALL SELECT lower(trim(email)), source, created_at FROM users WHERE role = 'family' AND NOT suspended AND NOT demo AND NOT test_account)
      WHERE source = ? AND created_at >= ? AND created_at < datetime(?, ?) GROUP BY email`);
    const areas = areasOf(a);
    for (const s of db.prepare("SELECT * FROM flyer_sessions WHERE ambassador_id = ? AND status = 'approved' ORDER BY delivered_on, id").all(a.id)) {
      if (areas.includes(s.area)) families.run(a.id, s.id, s.area, a.family_bonus, s.area, s.delivered_on, s.delivered_on, `+${a.bonus_days} days`);
    }
  };
  /** A distributor's approved sessions, flyers, families and pay, for one month (YYYY-MM) or all time. owed_ore is
   *  everything approved and not paid yet; pending counts what still waits for the admin's approval. */
  const distributorStats = (a, month = null) => {
    syncFlyerBonuses(a);
    const s = db.prepare(`SELECT COUNT(*) sessions, COALESCE(SUM(flyers), 0) flyers, COALESCE(SUM(amount_ore), 0) n FROM flyer_sessions
      WHERE ambassador_id = ? AND status = 'approved'${month ? " AND substr(delivered_on, 1, 7) = ?" : ''}`).get(a.id, ...(month ? [month] : []));
    const p = db.prepare(`SELECT COUNT(*) sessions, COALESCE(SUM(flyers), 0) flyers, COALESCE(SUM(amount_ore), 0) n FROM flyer_sessions
      WHERE ambassador_id = ? AND status = 'pending'`).get(a.id);
    const b = db.prepare(`SELECT COUNT(*) families, COALESCE(SUM(amount_ore), 0) n FROM flyer_bonuses
      WHERE ambassador_id = ?${month ? " AND strftime('%Y-%m', joined_at) = ?" : ''}`).get(a.id, ...(month ? [month] : []));
    const owed = (t, w = '') => db.prepare(`SELECT COALESCE(SUM(amount_ore), 0) n FROM ${t} WHERE ambassador_id = ? AND paid_at IS NULL${w}`).get(a.id).n;
    return { sessions: s.sessions, flyers: s.flyers, families: b.families, flyers_ore: s.n, bonus_ore: b.n, earned_ore: s.n + b.n,
      owed_ore: owed('flyer_sessions', " AND status = 'approved'") + owed('flyer_bonuses'),
      pending: { sessions: p.sessions, flyers: p.flyers, amount_ore: p.n } };
  };
  // ---------- automatic flyer payouts (Stripe Connect, see payouts.js) ----------
  // Once a distributor has set up their Stripe account, everything approved and not paid yet is sent to it: right
  // after the admin approves a count, when their account becomes ready, when the admin presses Pay now, and every hour
  // (which picks up family bonuses and retries a payout that failed, say because the Stripe balance was short).
  /** Sends a distributor everything they're owed. Returns the payout, or null when there's nothing to send or no account. */
  // Flyer pay is in kronor: it needs FLYER_PAYOUTS=stripe, not just PARTNER_PAYOUTS (a test's stand-in has no flag).
  const flyerPayouts = () => !!payouts && payouts.flyers !== false;
  const payDistributor = async (amb, { notifyFailure = true } = {}) => {
    const a = db.prepare('SELECT * FROM ambassadors WHERE id = ?').get(amb.id);
    if (!flyerPayouts() || a?.kind !== 'distributor' || !a.stripe_account || !a.payouts_ready) return null;
    syncFlyerBonuses(a);
    // A payout left half-sent (the server stopped mid-transfer) is sent again first, under the same key, so Stripe
    // makes it once either way.
    const stuck = db.prepare("SELECT id, amount_ore amount FROM flyer_payouts WHERE ambassador_id = ? AND status = 'sending' AND created_at < datetime('now', '-15 minutes') ORDER BY id LIMIT 1").get(a.id);
    // Otherwise claim the rows first, so a second call while this transfer is on its way can't send them again.
    const p = stuck || tx(db, () => {
      const owed = db.prepare("SELECT COALESCE(SUM(amount_ore), 0) n FROM flyer_sessions WHERE ambassador_id = ? AND status = 'approved' AND paid_at IS NULL AND payout_id IS NULL").get(a.id).n
        + db.prepare('SELECT COALESCE(SUM(amount_ore), 0) n FROM flyer_bonuses WHERE ambassador_id = ? AND paid_at IS NULL AND payout_id IS NULL').get(a.id).n;
      if (owed <= 0) return null;
      const id = Number(db.prepare('INSERT INTO flyer_payouts (ambassador_id, amount_ore, currency) VALUES (?,?,?)').run(a.id, owed, payouts.currency).lastInsertRowid);
      db.prepare("UPDATE flyer_sessions SET payout_id = ? WHERE ambassador_id = ? AND status = 'approved' AND paid_at IS NULL AND payout_id IS NULL").run(id, a.id);
      db.prepare('UPDATE flyer_bonuses SET payout_id = ? WHERE ambassador_id = ? AND paid_at IS NULL AND payout_id IS NULL').run(id, a.id);
      return { id, amount: owed };
    });
    if (!p) return null;
    try {
      const transferId = await payouts.transfer({ accountId: a.stripe_account, amount: p.amount, key: `flyer-payout-${p.id}`,
        description: `PairMundo flyer deliveries (${a.code})`, metadata: { ambassador_id: String(a.id), payout_id: String(p.id) } });
      tx(db, () => {
        db.prepare("UPDATE flyer_payouts SET status = 'paid', transfer_id = ? WHERE id = ?").run(transferId, p.id);
        for (const t of ['flyer_sessions', 'flyer_bonuses']) db.prepare(`UPDATE ${t} SET paid_at = datetime('now') WHERE payout_id = ?`).run(p.id);
      });
      if (a.user_id) notify(a.user_id, 'ambassador', 'PairMundo paid you {amount} for your flyer deliveries. Thank you!', { amount: krText(p.amount) }, '#/ambassador');
      return { id: p.id, status: 'paid', amount_ore: p.amount };
    } catch (e) {
      console.error(`Flyer payout ${p.id} failed:`, e.message);
      tx(db, () => {
        db.prepare("UPDATE flyer_payouts SET status = 'failed', error = ? WHERE id = ?").run(String(e.message).slice(0, 500), p.id);
        for (const t of ['flyer_sessions', 'flyer_bonuses']) db.prepare(`UPDATE ${t} SET payout_id = NULL WHERE payout_id = ?`).run(p.id);
      });
      if (notifyFailure) {
        for (const adm of db.prepare("SELECT id FROM users WHERE role = 'admin'").all()) {
          notify(adm.id, 'ambassador', "Couldn't pay {name} {amount} automatically: {error}", { name: a.name, amount: krText(p.amount), error: String(e.message).slice(0, 200) }, `#/admin/ambassadors/${a.id}`);
        }
      }
      return { id: p.id, status: 'failed', amount_ore: p.amount, error: e.message };
    }
  };
  /** Asks Stripe whether a distributor's account can take transfers yet. */
  const refreshPayoutAccount = async (a) => {
    if (!payouts || !a.stripe_account || a.payouts_ready) return !!a.payouts_ready;
    const ready = await payouts.ready(a.stripe_account).catch((e) => { console.error('Stripe account check failed:', e.message); return false; });
    if (ready) db.prepare('UPDATE ambassadors SET payouts_ready = 1 WHERE id = ?').run(a.id);
    return ready;
  };
  const payoutInfo = (a) => ({ enabled: flyerPayouts(), started: !!a.stripe_account, ready: !!a.payouts_ready });
  // Self-serve agencies and ambassadors: sign-up, extra logins, the agreement, reward payouts and agency billing.
  const partners = mountPartners(api, { db, tx, json, wrap, requireAuth, requireRole, HttpError, str, normEmail, notify, publicBase: () => publicBase(), payouts, billing,
    referralCode, getUser, refreshPayoutAccount: (a) => refreshPayoutAccount(a), AMBASSADOR_REWARDS });
  // Hourly: pay every ready distributor what's owed, quietly (the admin hears about a failure at most once a day each).
  app.sendRewardPayouts = () => partners.sendRewardPayouts();
  app.sendFlyerPayouts = async () => {
    if (!flyerPayouts()) return;
    for (const a of db.prepare("SELECT * FROM ambassadors WHERE kind = 'distributor' AND active = 1 AND stripe_account IS NOT NULL").all()) {
      if (!a.payouts_ready && !(await refreshPayoutAccount(a))) continue;
      const failedToday = db.prepare("SELECT 1 FROM flyer_payouts WHERE ambassador_id = ? AND status = 'failed' AND created_at >= datetime('now', '-1 day')").get(a.id);
      await payDistributor(a, { notifyFailure: !failedToday });
    }
  };
  /** Checks a delivery session someone sends (the admin or the distributor) against the distributor's areas. */
  const flyerSessionFields = (a, body) => {
    if (a.kind !== 'distributor') throw bad('Only flyer distributors have delivery sessions.');
    const area = String(body?.area ?? '').trim().toLowerCase();
    if (!areasOf(a).includes(area)) throw bad('Choose one of their areas.');
    const flyers = Number(body?.flyers);
    if (!Number.isInteger(flyers) || flyers < 1 || flyers > 100000) throw bad('Flyers is a whole number, like 500.');
    const day = String(body?.delivered_on ?? '');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || Number.isNaN(Date.parse(day)) || day > new Date().toISOString().slice(0, 10)) throw bad('Enter the day they delivered, not in the future.');
    return { area, flyers, day, note: str(body?.note, 300) || null };
  };
  /** A distributor's sessions, newest first, each with how many families it brought in. */
  const flyerSessions = (a) => db.prepare(`SELECT s.*, (SELECT COUNT(*) FROM flyer_bonuses b WHERE b.session_id = s.id) families
    FROM flyer_sessions s WHERE s.ambassador_id = ? ORDER BY s.delivered_on DESC, s.id DESC LIMIT 500`).all(a.id);
  // An agency earns no rewards, so its done profiles are counted from the profiles themselves.
  const statsOf = (a, month) => (a.kind === 'distributor' ? distributorStats(a, month)
    : a.kind === 'agency' && !a.earns_rewards ? { ...ambassadorStats(a, month), profiles: agencyStats(a, month).profiles } : ambassadorStats(a, month));

  const adminAmbassador = (id, month = null, detail = true) => {
    const a = db.prepare('SELECT a.*, COALESCE(u.email, a.invite_email) account_email FROM ambassadors a LEFT JOIN users u ON u.id = a.user_id WHERE a.id = ?').get(Number(id));
    if (!a) throw notFound();
    return {
      ...a, active: !!a.active, link: referralLink(a), areas: areasOf(a), stats: statsOf(a, month), ...partners.adminView(a),
      gifts: db.prepare('SELECT COUNT(*) saved, COUNT(redeemed_at) redeemed FROM ref_gifts WHERE ambassador_id = ?').get(a.id),
      ...(detail ? {
        referrals: db.prepare('SELECT id, name, role, country, created_at, suspended FROM users WHERE ref_code = ? ORDER BY created_at DESC, id DESC LIMIT 500').all(a.code),
        rewards: db.prepare('SELECT r.*, u.name user_name FROM referral_rewards r LEFT JOIN users u ON u.id = r.user_id WHERE r.ambassador_id = ? ORDER BY r.created_at DESC, r.id DESC LIMIT 500').all(a.id),
        ...(a.kind === 'distributor' ? {
          payouts: { ...payoutInfo(a), history: db.prepare('SELECT * FROM flyer_payouts WHERE ambassador_id = ? ORDER BY created_at DESC, id DESC LIMIT 100').all(a.id) },
          sessions: flyerSessions(a),
          bonuses: db.prepare(`SELECT b.*, u.id user_id, u.name user_name FROM flyer_bonuses b LEFT JOIN users u ON lower(trim(u.email)) = b.email
            WHERE b.ambassador_id = ? ORDER BY b.joined_at DESC, b.id DESC LIMIT 500`).all(a.id),
        } : {}),
      } : {}),
    };
  };

  // The website and app show who invited someone, so they can tell the code is right.
  api.get('/referral/:code', authLimit, wrap((req) => {
    const a = ambassadorByCode(referralCode(req.params.code));
    if (!a) throw notFound('That referral code is not valid. Check it, or leave it empty.');
    // An agency is known by its full name; an ambassador by their first name.
    return { code: a.code, name: a.kind === 'agency' ? a.name : a.name.split(/\s+/)[0], kind: a.kind };
  }));

  // ---------- auth ----------

  // ---------- waitlist ----------
  // Anyone can ask to hear when the apps launch. Joining twice changes nothing, and the answer is the same either
  // way, so the form can't be used to find out who is on the list.
  api.post('/waitlist', authLimit, wrap(async (req) => {
    const email = normEmail(req.body?.email);
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) || email.length > 254) throw bad('Enter a valid email.');
    const role = ['aupair', 'family'].includes(req.body?.role) ? req.body.role : null;
    const country = /^[A-Za-z]{2}$/.test(req.body?.country || '') ? req.body.country.toUpperCase() : null;
    const lang = pickLang(req.get('accept-language')) || 'en';
    // Flyers and ads link to pairmundo.com/?src=<name>, so the admin can see which ones bring people in.
    const source = /^[a-z0-9][a-z0-9-]{0,39}$/i.test(req.body?.source || '') ? req.body.source.toLowerCase() : null;
    const refCode = ambassadorByCode(referralCode(req.body?.ref_code))?.code ?? null;
    const token = randomBytes(18).toString('base64url');
    const added = db.prepare('INSERT OR IGNORE INTO waitlist (email, role, country, lang, source, ref_code, token) VALUES (?,?,?,?,?,?,?)').run(email, role, country, lang, source, refCode, token).changes;
    // A family on the waitlist before launch keeps an early family bonus spot for when they sign up.
    const early = added && role === 'family' && claimEarlyBonus(email);
    if (added) {
      // The sign-up page for their role (au pair or family), with their email filled in.
      const signup = `${publicBase()}/#/register?${role ? `role=${role}&` : ''}email=${encodeURIComponent(email)}`;
      // Links whichever app is already out, with a picture of the app on top (plain text stays for mail apps without HTML).
      const apps = { android: liveStoreUrl(process.env.PLAY_STORE_URL), ios: liveStoreUrl(process.env.APP_STORE_URL) };
      const mail = withMedia(waitlistEmail(lang, `${publicBase()}/api/waitlist/leave?t=${token}`, early ? earlyDays() : 0, signup, apps),
        { image: 'swipe-match-chat.jpg', alt: 'Swipe, match and chat on PairMundo', base: publicBase(), lang });
      try { await mailer({ to: email, ...mail }); } catch (e) { console.error('Waitlist email failed:', e.message); }
    }
    return { ok: true };
  }));
  api.get('/waitlist/leave', wrap((req, res) => {
    const w = db.prepare('SELECT email FROM waitlist WHERE token = ?').get(String(req.query.t || ''));
    const gone = w ? db.prepare('DELETE FROM waitlist WHERE email = ?').run(w.email).changes : 0;
    // Leaving the list frees an early family bonus spot that no account has taken up yet.
    if (w) db.prepare('DELETE FROM early_bonus WHERE email = ? AND user_id IS NULL AND redeemed_at IS NULL').run(w.email);
    // ...and ends an invite to finish a profile that was never opened, so its link stops working.
    if (w) db.prepare('DELETE FROM account_invites WHERE email = ? AND claimed_at IS NULL').run(w.email);
    const lang = pickLang(req.get('accept-language')) || 'en';
    res.type('html').send(`<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/legal.css"><main><h1>PairMundo</h1><p>${
      translate(lang, gone ? "You're off the list. We won't email you about the launch." : 'This link was already used, or the address is not on the list.')}</p><p><a href="/">pairmundo.com</a></p></main>`);
  }));

  /**
   * Makes a member account and what comes with it: an empty profile, and for families the trial, early bonus and
   * ambassador gift days. verified is set when the person already proved the email (a reference link they opened).
   */
  const createMember = ({ email, password, role, name, country, city, lang, source, ambassador, verified = false }) => {
    const partner = role === 'agency' || role === 'ambassador';
    const user = tx(db, () => {
      const r = db.prepare('INSERT INTO users (email, password_hash, role, name, country, city, lang, source, ref_code, email_verified) VALUES (?,?,?,?,?,?,?,?,?,?)')
        .run(email, hashPassword(String(password)), role, str(name, 120), str(country, 2)?.toUpperCase() ?? null, str(city, 120), lang,
          source, ambassador?.code ?? null, verified ? 1 : 0);
      const id = Number(r.lastInsertRowid);
      if (!partner) db.prepare(`INSERT INTO ${role === 'aupair' ? 'aupair_profiles' : 'family_profiles'} (user_id) VALUES (?)`).run(id);
      return getUser(id);
    });
    // New families can get a free trial of the Family Pass (FAMILY_TRIAL_DAYS, off unless set).
    if (role === 'family' && trialDays()) grantPass(user.id, 'trial', `signup-${user.id}`, trialDays(), { quiet: true });
    // Families who sign up before launch (or kept a spot from the waitlist) get the early family bonus, while spots last.
    if (role === 'family') claimEarlyBonus(email, user.id);
    // A family who came with an ambassador's code that gives gift days gets them saved, unless they have the early bonus.
    if (role === 'family') claimGift(email, user.id, ambassador);
    return user;
  };

  /**
   * The ambassador or agency a new au pair or family belongs to without typing a code: someone who joined the
   * waitlist from an ambassador's link or a flyer keeps that ambassador, so a referral made before launch still
   * counts, and a family an agency invited by email joins that agency, even without the link.
   */
  const carriedReferral = (email, role) => {
    const waited = db.prepare('SELECT ref_code FROM waitlist WHERE email = ?').get(email);
    const invitedBy = ['family', 'aupair'].includes(role) ? db.prepare(`SELECT x.code FROM agency_family_invites i JOIN ambassadors x ON x.id = i.ambassador_id
      WHERE i.email = ? AND i.user_id IS NULL AND x.active = 1 ORDER BY i.id DESC LIMIT 1`).get(email) : null;
    return ambassadorByCode(waited?.ref_code) ?? ambassadorByCode(invitedBy?.code);
  };

  api.post('/auth/register', authLimit, wrap((req, res) => {
    const { password, role, name, country, city } = req.body || {};
    const email = normEmail(req.body?.email);
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw bad('Enter a valid email.');
    if (!password || String(password).length < 8) throw bad('Password must be at least 8 characters.');
    // A partner agency, or an ambassador who is neither an au pair nor a family, signs up for an account with no
    // profile, and gets its code straight away (see partners.js).
    if (!['aupair', 'family', 'agency', 'ambassador'].includes(role)) throw bad('Choose au pair or host family.');
    const partner = role === 'agency' || role === 'ambassador';
    if (!str(name)) throw bad('Name is required.');
    if (!partner && (findContacts(name).length || findContacts(city).length)) throw bad("Contact details aren't allowed on PairMundo profiles. Please enter just your name and city.");
    // An ambassador's referral code, typed in or carried over from their link.
    let ambassador = str(req.body?.ref_code) && !partner ? ambassadorByCode(referralCode(req.body.ref_code)) : null;
    if (str(req.body?.ref_code) && !partner && !ambassador) throw bad('That referral code is not valid. Check it, or leave it empty.');
    const waited = db.prepare('SELECT source, ref_code FROM waitlist WHERE email = ?').get(email);
    if (!partner) ambassador ??= carriedReferral(email, role);
    const source = str(req.body?.source, 60)?.toLowerCase() ?? waited?.source ?? null;
    if (db.prepare('SELECT 1 FROM users WHERE lower(trim(email)) = ?').get(email)) throw new HttpError(409, 'An account with this email already exists.');
    const partnerFields = partner ? partners.signupFields(req.body, role, email) : null;
    const user = createMember({ email, password, role, name, country, city, lang: pickLang(req.get('accept-language')), source, ambassador });
    if (['family', 'aupair'].includes(role)) db.prepare('UPDATE agency_family_invites SET user_id = ? WHERE email = ? AND user_id IS NULL').run(user.id, email);
    const partnerStatus = partner ? partners.afterSignup(user, partnerFields, partnerLinked) : undefined;
    issueCode(user, 'verify');
    const s = createSession(db, user.id);
    setCookie(res, s.token);
    res.status(201);
    return { user: { ...publicUser(user, user), email: user.email, email_verified: false }, token: s.token, ...(partner ? { partner: partnerStatus } : {}) };
  }));

  // ---------- finishing a profile started from the waitlist ----------
  // An admin turns waitlist spots into profiles: each person gets a personal link (see /admin/account-invites). The
  // account is only made when they open it, add their name and choose a password, so until then nothing about them
  // can be seen, liked or matched. Opening the link proves the email, so there's no code to type.
  const hashToken = (tok) => createHash('sha256').update(String(tok || '')).digest('hex');
  const openInvite = (tok) => {
    const i = db.prepare(`SELECT i.*, w.role, w.country, w.lang, w.source FROM account_invites i JOIN waitlist w ON w.email = i.email
      WHERE i.token_hash = ? AND i.claimed_at IS NULL AND i.expires_at > datetime('now')`).get(hashToken(tok));
    if (!i || db.prepare('SELECT 1 FROM users WHERE lower(trim(email)) = ?').get(i.email)) throw notFound('This link has expired or was already used. Sign in, or create your account.');
    return i;
  };
  api.get('/auth/claim/:token', authLimit, wrap((req) => {
    const i = openInvite(req.params.token);
    return { email: i.email, role: i.role, country: i.country };
  }));
  api.post('/auth/claim/:token', authLimit, wrap((req, res) => {
    const i = openInvite(req.params.token);
    const { password, name, city } = req.body || {};
    const role = i.role || req.body?.role;
    if (!['aupair', 'family'].includes(role)) throw bad('Choose au pair or host family.');
    if (!str(name)) throw bad('Name is required.');
    if (!password || String(password).length < 8) throw bad('Password must be at least 8 characters.');
    const country = /^[A-Za-z]{2}$/.test(req.body?.country || '') ? req.body.country : i.country;
    if (!country) throw bad('Choose the country you live in.');
    const user = createMember({ email: i.email, password, role, name, country, city, lang: i.lang || pickLang(req.get('accept-language')),
      source: i.source, ambassador: carriedReferral(i.email, role), verified: true });
    db.prepare("UPDATE account_invites SET claimed_at = datetime('now'), user_id = ? WHERE email = ?").run(user.id, i.email);
    db.prepare('UPDATE agency_family_invites SET user_id = ? WHERE email = ? AND user_id IS NULL').run(user.id, i.email);
    claimInvite(user); welcome(user);
    const s = createSession(db, user.id);
    setCookie(res, s.token);
    res.status(201);
    return { user: { ...publicUser(user, user), email: user.email, email_verified: true }, token: s.token };
  }));

  api.post('/auth/login', authLimit, wrap((req, res) => {
    const { email, password } = req.body || {};
    const user = db.prepare('SELECT * FROM users WHERE lower(trim(email)) = ?').get(normEmail(email));
    if (!user || !verifyPassword(String(password || ''), user.password_hash)) throw new HttpError(401, 'Wrong email or password.');
    if (liftIfDue(user).suspended) throw forbidden('This account is suspended. Contact support.');
    const s = createSession(db, user.id);
    setCookie(res, s.token);
    return { user: { ...publicUser(user, user), email: user.email, email_verified: !!user.email_verified }, token: s.token };
  }));

  // ---------- Sign in with Apple or Google ----------
  // The phone sends the ID token Apple or Google gave it. A known person (by that provider's ID, or by the same
  // verified email) is signed in. Someone new is asked once whether they are a family or an au pair, and their name,
  // then gets an account with the email already confirmed, so there is no code to type.
  api.get('/auth/providers', wrap(() => ({ providers: socialProviders() })));
  api.post('/auth/social', authLimit, wrap(async (req, res) => {
    const { provider, id_token: idToken, role } = req.body || {};
    let claims;
    try { claims = await social(provider, idToken); } catch (e) { throw e instanceof SocialError ? bad(e.message) : e; }
    let user = getUser(db.prepare('SELECT user_id FROM social_logins WHERE provider = ? AND sub = ?').get(provider, claims.sub)?.user_id);
    const email = claims.email && claims.email_verified ? normEmail(claims.email) : null;
    if (!user && !email) throw bad("We couldn't get a confirmed email from that sign-in. Use your email and a password instead.");
    if (!user) user = db.prepare('SELECT * FROM users WHERE lower(trim(email)) = ?').get(email);
    const done = (u, status = 200) => {
      db.prepare('INSERT OR IGNORE INTO social_logins (provider, sub, user_id) VALUES (?,?,?)').run(provider, claims.sub, u.id);
      const s = createSession(db, u.id);
      setCookie(res, s.token);
      res.status(status);
      return { user: { ...publicUser(u, u), email: u.email, email_verified: !!u.email_verified }, token: s.token };
    };
    if (user) {
      if (liftIfDue(user).suspended) throw forbidden('This account is suspended. Contact support.');
      // Apple or Google confirmed the address, so there's no code to type.
      if (!user.email_verified && email && normEmail(user.email) === email) {
        db.prepare('UPDATE users SET email_verified = 1 WHERE id = ?').run(user.id);
        checkProfileReward(user.id); claimInvite(user); welcome(user);
        user = getUser(user.id);
      }
      return done(user);
    }
    // Someone new: the app asks whether they are a family or an au pair, and their name, then sends the token again.
    const name = str(req.body?.name, 120);
    if (!['aupair', 'family'].includes(role) || !name) return { needs_profile: true, email };
    let ambassador = str(req.body?.ref_code) ? ambassadorByCode(referralCode(req.body.ref_code)) : null;
    if (str(req.body?.ref_code) && !ambassador) throw bad('That referral code is not valid. Check it, or leave it empty.');
    ambassador ??= carriedReferral(email, role);
    const waited = db.prepare('SELECT source FROM waitlist WHERE email = ?').get(email);
    const created = createMember({ email, password: randomBytes(24).toString('base64url'), role, name, country: req.body?.country, city: req.body?.city,
      lang: pickLang(req.get('accept-language')), source: waited?.source ?? provider, ambassador, verified: true });
    db.prepare('UPDATE agency_family_invites SET user_id = ? WHERE email = ? AND user_id IS NULL').run(created.id, email);
    claimInvite(created); welcome(created);
    return done(created, 201);
  }));

  api.post('/auth/verify-email', requireAuth, authLimit, wrap((req) => {
    if (req.user.email_verified) return { ok: true };
    useCode(req.user.id, 'verify', req.body?.code);
    db.prepare('UPDATE users SET email_verified = 1 WHERE id = ?').run(req.user.id);
    checkProfileReward(req.user.id);
    claimInvite(req.user); welcome(req.user);
    return { ok: true };
  }));

  api.post('/auth/resend-verification', requireAuth, authLimit, wrap((req) => {
    if (!req.user.email_verified) issueCode(req.user, 'verify');
    return { ok: true };
  }));

  // Always answers the same way, so nobody can use it to find out which emails have accounts.
  api.post('/auth/forgot', authLimit, wrap((req) => {
    const user = db.prepare('SELECT * FROM users WHERE lower(trim(email)) = ?').get(normEmail(req.body?.email));
    if (user && !user.suspended) issueCode(user, 'reset');
    return { ok: true };
  }));

  api.post('/auth/reset', authLimit, wrap((req, res) => {
    const { email, code, password } = req.body || {};
    if (!password || String(password).length < 8) throw bad('Password must be at least 8 characters.');
    const user = db.prepare('SELECT * FROM users WHERE lower(trim(email)) = ?').get(normEmail(email));
    if (!user || user.suspended) throw bad('That code has expired. Ask for a new one.');
    useCode(user.id, 'reset', code);
    tx(db, () => {
      // Getting the code by email also proves the address.
      db.prepare('UPDATE users SET password_hash = ?, email_verified = 1 WHERE id = ?').run(hashPassword(String(password)), user.id);
      db.prepare('DELETE FROM sessions WHERE user_id = ?').run(user.id);
    });
    claimInvite(user); welcome(user);
    const s = createSession(db, user.id);
    setCookie(res, s.token);
    return { user: { ...publicUser(user, user), email: user.email, email_verified: true }, token: s.token };
  }));

  api.post('/auth/logout', wrap((req, res) => {
    // The app sends its push token so this phone stops getting notifications for the account.
    if (req.user && isPushToken(req.body?.push_token)) db.prepare('DELETE FROM push_tokens WHERE token = ? AND user_id = ?').run(req.body.push_token, req.user.id);
    if (req.sessionToken) db.prepare('DELETE FROM sessions WHERE token = ?').run(req.sessionToken);
    res.set('Set-Cookie', 'sid=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0');
    return { ok: true };
  }));

  // ---------- me / profile ----------
  api.get('/me', requireAuth, wrap((req) => {
    const u = req.user;
    return {
      user: { ...publicUser(u, u), email: u.email, email_verified: !!u.email_verified, news_emails: u.news_emails !== 0 },
      profile: ownProfile(u),
      profile_missing: profileGaps(u),
      pass: passView(u),
      rating: ratingSummary(u.id),
      ambassador: db.prepare(`SELECT code, kind FROM ambassadors WHERE ${PARTNER_OF} AND active = 1 ORDER BY user_id = ? DESC LIMIT 1`).get(u.id, u.id, u.id) ?? null,
      // An agency account that asked to join its agency's existing code, and waits for an answer.
      ...(u.role === 'agency' ? { partner_pending: (({ agency, code } = {}) => (agency ? { agency, code } : null))(partners.pendingLogin(u.id)) } : {}),
      // A Community Manager's city, for their page.
      ...(u.role === 'ambassador' ? { community: (({ city, country } = {}) => (city ? { city, country } : null))(community.managerOf(u) ?? {}) } : {}),
      // Whether agencies can find partner agencies and show memberships (AGENCY_NETWORK=on).
      ...(['agency', 'admin'].includes(u.role) ? { agency_network: agencyNetworkOn() } : {}),
      // Whether they joined with a referral or agency code (an au pair without one can still add their agency's).
      has_code: !!u.ref_code,
      // Partner agencies in the family's country that take new families through PairMundo.
      ...(u.role === 'family' ? { partner_agencies: agenciesForFamily(u), my_agency: agencySpace(u)?.name ?? null } : {}),
      // They asked to hear when someone new joins (Discover's empty deck).
      new_member_alert: !!db.prepare('SELECT 1 FROM new_member_alerts WHERE user_id = ?').get(u.id),
      counts: {
        notifications: db.prepare('SELECT COUNT(*) n FROM notifications WHERE user_id = ? AND read = 0').get(u.id).n,
        requests: db.prepare("SELECT COUNT(*) n FROM match_requests WHERE to_user = ? AND status = 'pending'").get(u.id).n,
        messages: db.prepare(`SELECT COUNT(*) n FROM messages m JOIN conversations c ON c.id = m.conversation_id
                   WHERE (c.user_a = ? OR c.user_b = ?) AND m.sender_id != ? AND m.read_at IS NULL`).get(u.id, u.id, u.id).n,
      },
    };
  }));

  api.put('/me', requireAuth, wrap((req) => {
    const body = req.body || {};
    const u = req.user;
    // Contact details aren't allowed in profiles; refused before anything is saved.
    if (['aupair', 'family'].includes(u.role)) refuseContacts(u, contactFieldsOf(body));
    tx(db, () => {
      // News emails from PairMundo (the admin's messages), on or off.
      if ('news_emails' in body) db.prepare('UPDATE users SET news_emails = ? WHERE id = ?').run(body.news_emails ? 1 : 0, u.id);
      const userSets = USER_FIELDS.filter((k) => k in body);
      if (userSets.length) {
        const vals = userSets.map((k) => (k === 'country' ? str(body[k], 2)?.toUpperCase() : str(body[k], 300)));
        if (userSets.includes('name') && !vals[userSets.indexOf('name')]) throw bad('Name is required.');
        db.prepare(`UPDATE users SET ${userSets.map((k) => `${k} = ?`).join(', ')} WHERE id = ?`).run(...vals, u.id);
      }
      const p = body.profile || {};
      const [table, fields, jsonFields] = u.role === 'aupair' ? ['aupair_profiles', AP_FIELDS, AP_JSON]
        : u.role === 'family' ? ['family_profiles', FAM_FIELDS, FAM_JSON] : [null, [], []];
      if (!table) return;
      if (u.role === 'family' && 'wants_sitter' in p) {
        if (p.wants_sitter !== null && !SITTER_ANSWERS.includes(p.wants_sitter)) throw bad('Answer yes, maybe or no.');
        db.prepare('UPDATE family_profiles SET wants_sitter = ? WHERE user_id = ?').run(p.wants_sitter, u.id);
      }
      const sets = fields.filter((k) => k in p);
      for (const k of ['birth_date', 'available_from', 'start_date']) {
        if (k in p && p[k] && !isDate(p[k])) throw bad(`${k} must be YYYY-MM-DD.`);
      }
      if (sets.length) {
        const list = (k) => (Array.isArray(p[k]) ? p[k] : []);
        const vals = sets.map((k) => (KEY_LISTS.includes(k) ? json.str([...new Set(list(k).filter((v) => /^[a-z_]{1,24}$/.test(v)))].slice(0, 12))
          : k === 'certificates' ? json.str(cleanCerts(list(k)))
          : k === 'languages' && u.role === 'aupair' ? json.str(cleanLangs(list(k)))
          : jsonFields.includes(k) ? json.str(list(k))
          : ['goal', 'ideal_family'].includes(k) ? str(p[k], 400)
          : typeof p[k] === 'string' ? str(p[k]) : sql(p[k])));
        const oldCerts = table === 'aupair_profiles' && sets.includes('certificates')
          ? json.parse(db.prepare('SELECT certificates FROM aupair_profiles WHERE user_id = ?').get(u.id)?.certificates) : null;
        db.prepare(`UPDATE ${table} SET ${sets.map((k) => `${k} = ?`).join(', ')} WHERE user_id = ?`).run(...vals, u.id);
        // A checked certificate stays checked only while it says the same thing.
        if (oldCerts) {
          const now = json.parse(vals[sets.indexOf('certificates')]);
          for (const c of oldCerts) {
            const same = now.find((n) => n.kind === c.kind);
            if (!same || (same.detail || null) !== (c.detail || null)) db.prepare('DELETE FROM certificate_proofs WHERE user_id = ? AND kind = ?').run(u.id, c.kind);
          }
        }
      }
    });
    checkProfileReward(u.id);
    const fresh = getUser(u.id);
    return { user: publicUser(fresh, fresh), profile: ownProfile(fresh) };
  }));

  // Deletes the account and everything tied to it. Placements and reviews with the other person go too.
  // Only the person can delete their own account. Nobody deletes, moves or takes away anyone else's: when an agency
  // deletes its account, its families and au pairs keep theirs, with their matches, messages, placements and reviews,
  // and its space closes so they use PairMundo like everyone else (no approval to wait for, no hidden contacts).
  // The admin uses it too, for members who keep putting contact details in their profile after a warning.
  const deleteAccount = (u) => {
    const photos = photosOf(u).filter(storage.owns);
    const spaces = u.role === 'agency' ? db.prepare("SELECT * FROM ambassadors WHERE user_id = ? AND kind = 'agency'").all(u.id) : [];
    const members = spaces.filter((a) => a.active && !db.prepare("SELECT 1 FROM partner_logins WHERE ambassador_id = ? AND status = 'active' AND user_id != ?").get(a.id, u.id)).flatMap((a) => db.prepare("SELECT id FROM users WHERE ref_code = ? AND role IN ('aupair', 'family')").all(a.code)
      .map((m) => ({ id: m.id, agency: a.name })));
    tx(db, () => {
      const mine = 'SELECT id FROM placements WHERE aupair_id = ? OR family_id = ?';
      const reviews = `SELECT id FROM reviews WHERE reviewer_id = ? OR reviewee_id = ? OR placement_id IN (${mine})`;
      db.prepare(`DELETE FROM reports WHERE reporter_id = ? OR target_user_id = ? OR review_id IN (${reviews})`).run(u.id, u.id, u.id, u.id, u.id, u.id);
      db.prepare(`DELETE FROM reviews WHERE id IN (${reviews})`).run(u.id, u.id, u.id, u.id);
      // Only placements the person is part of go. One they only set up for others stays, credited to the family.
      db.prepare('UPDATE placements SET created_by = family_id WHERE created_by = ? AND aupair_id != ? AND family_id != ?').run(u.id, u.id, u.id);
      db.prepare('DELETE FROM placements WHERE aupair_id = ? OR family_id = ?').run(u.id, u.id);
      // The agency's code stays (its members keep pointing at it). Another login the agency approved takes it over;
      // with none, its space closes.
      for (const a of spaces) {
        const next = db.prepare("SELECT * FROM partner_logins WHERE ambassador_id = ? AND status = 'active' AND user_id != ? ORDER BY id LIMIT 1").get(a.id, u.id);
        if (next) { db.prepare('UPDATE ambassadors SET user_id = ? WHERE id = ?').run(next.user_id, a.id); db.prepare('DELETE FROM partner_logins WHERE id = ?').run(next.id); }
        else db.prepare('UPDATE ambassadors SET active = 0, user_id = NULL WHERE id = ?').run(a.id);
      }
      // A used early family bonus stays recorded by email, so a new account can't get it again.
      db.prepare('DELETE FROM early_bonus WHERE user_id = ? AND redeemed_at IS NULL').run(u.id);
      db.prepare('DELETE FROM ref_gifts WHERE user_id = ? AND redeemed_at IS NULL').run(u.id);
      db.prepare('DELETE FROM users WHERE id = ?').run(u.id);
    });
    for (const p of photos) storage.remove(p);
    for (const m of members) notify(m.id, 'agency', '{agency} left PairMundo. Your account, matches, messages and placements stay yours.', { agency: m.agency }, '#/discover');
  };
  api.delete('/me', requireAuth, wrap((req, res) => {
    const u = req.user;
    if (u.role === 'admin') throw forbidden('Admin accounts cannot be deleted here.');
    if (!verifyPassword(String(req.body?.password || ''), u.password_hash)) throw new HttpError(401, 'Wrong password.');
    deleteAccount(u);
    res.set('Set-Cookie', 'sid=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0');
    return { ok: true };
  }));

  // ---------- public profiles ----------
  api.get('/users/:id', requireAuth, wrap((req) => {
    const u = getUser(req.params.id);
    if (!u || u.role === 'admin' || (u.suspended && req.user.role !== 'admin')) throw notFound('Profile not found.');
    const iBlocked = !!db.prepare('SELECT 1 FROM blocks WHERE user_id = ? AND target_id = ?').get(req.user.id, u.id);
    if (!iBlocked && blockedBetween(req.user.id, u.id)) throw notFound('Profile not found.');
    if (req.user.role !== 'admin' && req.user.id !== u.id && closedApart(req.user, u)) throw notFound('Profile not found.');
    const reviews = db.prepare(`SELECT r.id, r.overall, r.score, r.criteria, r.comment, r.response, r.created_at,
          p.start_date, p.end_date, p.country, ru.id reviewer_id, ru.name reviewer_name, ru.role reviewer_role
        FROM reviews r JOIN placements p ON p.id = r.placement_id JOIN users ru ON ru.id = r.reviewer_id
        WHERE r.reviewee_id = ? AND ${visibleReviewsSql} ORDER BY r.created_at DESC`).all(u.id)
      .map((r) => ({ ...r, reviewer_name: shortName(r.reviewer_name), criteria: json.parse(r.criteria, {}) }));
    const me = req.user;
    let match = null; let visa = null;
    if (me.role !== u.role && me.role !== 'admin') {
      const [ap, fam] = me.role === 'aupair' ? [me, u] : [u, me];
      const apProfile = getProfile(ap); const famProfile = getProfile(fam); const program = getProgram(fam.country);
      match = scoreMatch({ user: ap, profile: apProfile }, { user: fam, profile: famProfile }, program, ratingSummary(ap.id), req.user.lang);
      // What the visa takes, before anyone matches or pays. Where only an agency can sponsor it, the partner agencies for that country.
      visa = visaRoute(program, apProfile?.nationality, famProfile?.start_date);
      if (visa?.kind === 'sponsor') visa.agencies = referralAgencies(fam.country, me.role);
    }
    const req_ = db.prepare(`SELECT id, from_user, status FROM match_requests WHERE
        ((from_user = ? AND to_user = ?) OR (from_user = ? AND to_user = ?)) ORDER BY id DESC LIMIT 1`).get(me.id, u.id, u.id, me.id);
    return {
      user: publicUser(u, me),
      profile: getProfile(u),
      rating: ratingSummary(u.id),
      reviews,
      references: u.role === 'aupair' ? confirmedReferences(u.id) : [],
      placements_completed: db.prepare(`SELECT COUNT(*) n FROM placements WHERE status = 'completed' AND (aupair_id = ? OR family_id = ?)`).get(u.id, u.id).n,
      match,
      visa,
      // Who liked you is part of the Family Pass.
      request: req_ && !(req_.status === 'pending' && req_.from_user === u.id && needsPass(me)) ? req_ : null,
      favorite: !!db.prepare('SELECT 1 FROM favorites WHERE user_id = ? AND target_id = ?').get(me.id, u.id),
      blocked: iBlocked,
    };
  }));

  // ---------- references ----------
  // An au pair enters the email of a family they looked after children for. PairMundo emails the family a link; the
  // family makes a free account with that email (opening the link proves it) and answers a short form, so every review
  // comes from a real, signed-in person and the family is on PairMundo afterwards. These past-family references are
  // separate from placement reviews, which only the two sides of a PairMundo placement can leave.
  // A confirmed reference turns on the "References" badge.
  const MAX_REFERENCES = 5;
  const refAnswers = (r) => json.parse(r.answers, null);
  const firstName = (name) => String(name || '').split(/\s+/)[0];
  const myReference = (r) => ({ id: r.id, name: r.name, email: r.email, relation: r.relation, status: r.status, created_at: r.created_at, responded_at: r.responded_at });
  // verified: answered from a PairMundo account on the invited email. References answered before accounts were needed show without it.
  const shownReference = (r) => ({ id: r.id, name: firstName(r.reviewer_name || r.name), relation: r.relation, responded_at: r.responded_at,
    verified: !!r.reviewer_id, ...refAnswers(r) });
  const confirmedReferences = (userId) => db.prepare(`SELECT rc.*, ru.name reviewer_name FROM reference_checks rc LEFT JOIN users ru ON ru.id = rc.reviewer_id
      WHERE rc.user_id = ? AND rc.status = 'confirmed' ORDER BY rc.responded_at DESC`).all(userId).map(shownReference);
  const accountFor = (email) => db.prepare('SELECT * FROM users WHERE lower(trim(email)) = ?').get(normEmail(email));

  api.get('/me/references', requireRole('aupair'), wrap((req) => ({
    references: db.prepare('SELECT * FROM reference_checks WHERE user_id = ? ORDER BY id DESC').all(req.user.id).map(myReference),
  })));
  api.post('/me/references', requireRole('aupair'), authLimit, wrap(async (req) => {
    const u = req.user;
    // Only the email is needed; the family gives their name when they make their account.
    const name = str(req.body?.name, 80) ?? '';
    const email = normEmail(req.body?.email);
    const relation = str(req.body?.relation, 120);
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) || email.length > 254) throw bad('Enter a valid email.');
    if (email === normEmail(u.email)) throw bad('A reference has to be someone else.');
    if (db.prepare("SELECT 1 FROM reference_checks WHERE user_id = ? AND email = ? AND status != 'declined'").get(u.id, email)) throw bad('You already asked this person.');
    if (db.prepare("SELECT COUNT(*) n FROM reference_checks WHERE user_id = ? AND status != 'declined'").get(u.id).n >= MAX_REFERENCES) throw bad('You can have up to 5 references.');
    const token = randomBytes(18).toString('base64url');
    const id = Number(db.prepare('INSERT INTO reference_checks (user_id, name, email, relation, token) VALUES (?,?,?,?,?)').run(u.id, name, email, relation, token).lastInsertRowid);
    const { subject, text } = referenceEmail(u.lang, { aupair: u.name, link: `${publicBase()}/#/reference/${token}` });
    try { await mailer({ to: email, subject, text }); } catch (e) { console.error('Reference email failed:', e.message); }
    return { reference: myReference(db.prepare('SELECT * FROM reference_checks WHERE id = ?').get(id)) };
  }));
  api.delete('/me/references/:id', requireRole('aupair'), wrap((req) => {
    db.prepare('DELETE FROM reference_checks WHERE id = ? AND user_id = ?').run(Number(req.params.id), req.user.id);
    const left = db.prepare("SELECT COUNT(*) n FROM reference_checks WHERE user_id = ? AND status = 'confirmed'").get(req.user.id).n;
    if (!left) db.prepare('UPDATE users SET references_checked = 0 WHERE id = ?').run(req.user.id);
    return { ok: true };
  }));
  // The page the family opens from their email. The link is the key to the invitation and proves they get mail at
  // that address; answering takes an account on the same email.
  const referenceByToken = (token) => {
    const r = db.prepare('SELECT * FROM reference_checks WHERE token = ?').get(String(token || ''));
    if (!r) throw notFound('This link is not valid any more.');
    return r;
  };
  const isInvited = (user, r) => !!user && normEmail(user.email) === r.email;
  api.get('/references/:token', wrap((req) => {
    const r = referenceByToken(req.params.token);
    const u = getUser(r.user_id);
    return { aupair: { name: u.name, first_name: firstName(u.name), photo_url: photosOf(u)[0] || null }, name: r.name, relation: r.relation, status: r.status,
      email: r.email, has_account: !!accountFor(r.email), signed_in: isInvited(req.user, r) };
  }));
  // A family without an account makes one here: a host family account on the invited email, already confirmed.
  // It happens before the questions, so a family who stops halfway still has their account.
  api.post('/references/:token/account', authLimit, wrap((req, res) => {
    const r = referenceByToken(req.params.token);
    if (r.status !== 'sent') throw new HttpError(409, 'You already answered. Thank you!');
    const { password, name, country } = req.body || {};
    if (!str(name)) throw bad('Name is required.');
    if (!password || String(password).length < 8) throw bad('Password must be at least 8 characters.');
    if (accountFor(r.email)) throw new HttpError(409, 'You already have a PairMundo account. Sign in to leave your review.');
    const waited = db.prepare('SELECT ref_code FROM waitlist WHERE email = ?').get(r.email);
    const user = createMember({ email: r.email, password, role: 'family', name, country, lang: pickLang(req.get('accept-language')),
      source: 'reference', ambassador: ambassadorByCode(waited?.ref_code), verified: true });
    claimInvite(user); welcome(user);
    const s = createSession(db, user.id);
    setCookie(res, s.token);
    res.status(201);
    return { user: { ...publicUser(user, user), email: user.email, email_verified: true }, token: s.token };
  }));
  api.post('/references/:token', authLimit, wrap((req) => {
    const r = referenceByToken(req.params.token);
    if (r.status !== 'sent') throw new HttpError(409, 'You already answered. Thank you!');
    const b = req.body || {};
    if (b.knows === false) {
      db.prepare("UPDATE reference_checks SET status = 'declined', responded_at = datetime('now') WHERE id = ?").run(r.id);
      return { ok: true, status: 'declined' };
    }
    if (!req.user) throw new HttpError(401, 'Make your free account or sign in to send your review.');
    if (!isInvited(req.user, r)) throw forbidden('Sign in with the email this invitation was sent to.');
    const months = Math.round(Number(b.months));
    const rating = Math.round(Number(b.rating));
    if (!(months >= 1 && months <= 240)) throw bad('Say for how many months.');
    if (!(rating >= 1 && rating <= 5)) throw bad('Choose a rating from 1 to 5.');
    if (typeof b.recommend !== 'boolean') throw bad('Say whether you would recommend them.');
    const answers = { months, rating, recommend: b.recommend, comment: str(b.comment, 600) || null,
      age_groups: (Array.isArray(b.age_groups) ? b.age_groups : []).filter((g) => ['infant', 'toddler', 'school', 'teen'].includes(g)) };
    tx(db, () => {
      db.prepare(`UPDATE reference_checks SET status = 'confirmed', answers = ?, reviewer_id = ?, name = CASE WHEN name = '' THEN ? ELSE name END,
          responded_at = datetime('now') WHERE id = ?`).run(json.str(answers), req.user.id, req.user.name, r.id);
      db.prepare('UPDATE users SET references_checked = 1 WHERE id = ?').run(r.user_id);
      // Opening the emailed link proves the address, like a code would.
      if (!req.user.email_verified) db.prepare('UPDATE users SET email_verified = 1 WHERE id = ?').run(req.user.id);
    });
    notify(r.user_id, 'verification', '{name} confirmed your reference. Families can now see it on your profile.', { name: firstName(req.user.name) }, '#/profile');
    return { ok: true, status: 'confirmed' };
  }));

  api.post('/users/:id/block', requireAuth, wrap((req) => {
    const t = getUser(req.params.id);
    if (!t || t.id === req.user.id || t.role === 'admin') throw notFound();
    const me = req.user.id;
    tx(db, () => {
      db.prepare('INSERT OR IGNORE INTO blocks (user_id, target_id) VALUES (?, ?)').run(me, t.id);
      db.prepare(`UPDATE match_requests SET status = 'declined', responded_at = datetime('now') WHERE status = 'pending'
          AND ((from_user = ? AND to_user = ?) OR (from_user = ? AND to_user = ?))`).run(me, t.id, t.id, me);
      const c = conversationFor(me, t.id);
      if (c) db.prepare("UPDATE messages SET read_at = datetime('now') WHERE conversation_id = ? AND sender_id = ? AND read_at IS NULL").run(c.id, t.id);
      const reason = str(req.body?.reason, 2000);
      if (reason) db.prepare('INSERT INTO reports (reporter_id, target_user_id, reason) VALUES (?,?,?)').run(me, t.id, reason);
    });
    return { ok: true };
  }));

  api.delete('/users/:id/block', requireAuth, wrap((req) => {
    db.prepare('DELETE FROM blocks WHERE user_id = ? AND target_id = ?').run(req.user.id, Number(req.params.id));
    return { ok: true };
  }));

  api.get('/blocks', requireAuth, wrap((req) => ({
    blocked: db.prepare('SELECT u.* FROM blocks b JOIN users u ON u.id = b.target_id WHERE b.user_id = ? ORDER BY b.created_at DESC')
      .all(req.user.id).map((u) => publicUser(u, req.user)),
  })));

  // ---------- certificate checks ----------
  // An au pair sends a photo or PDF of a certificate; an admin compares it with what the profile says and marks it
  // checked or not. The file is only for that check, so it is deleted as soon as an admin decides.
  const PROOF_TYPES = { 'image/jpeg': 'ffd8ff', 'image/png': '89504e47', 'image/webp': '52494646', 'application/pdf': '25504446' };
  api.get('/me/certificates', requireRole('aupair'), wrap((req) => ({
    proofs: db.prepare('SELECT kind, status, note, created_at, reviewed_at FROM certificate_proofs WHERE user_id = ?').all(req.user.id),
  })));
  api.post('/me/certificates/:kind/proof', requireRole('aupair'), wrap((req) => {
    const kind = String(req.params.kind);
    const certs = json.parse(db.prepare('SELECT certificates FROM aupair_profiles WHERE user_id = ?').get(req.user.id)?.certificates);
    if (!certs.some((c) => c.kind === kind)) throw bad('Add this certificate to your profile and save it first.');
    const m = /^data:(image\/(?:jpeg|png|webp)|application\/pdf);base64,([A-Za-z0-9+/=]+)$/.exec(String(req.body?.data_url || ''));
    if (!m) throw bad('Upload a photo (JPEG, PNG or WebP) or a PDF.');
    const buf = Buffer.from(m[2], 'base64');
    if (buf.length > MAX_PHOTO_BYTES) throw bad('Files must be under 5 MB.');
    const real = Object.entries(PROOF_TYPES).find(([, sig]) => buf.subarray(0, 4).toString('hex').startsWith(sig.slice(0, 8)))?.[0];
    if (!real || (real === 'image/webp' && buf.subarray(8, 12).toString() !== 'WEBP')) throw bad('That file is not a valid image or PDF.');
    db.prepare(`INSERT INTO certificate_proofs (user_id, kind, mime, data, status) VALUES (?,?,?,?,'pending')
      ON CONFLICT(user_id, kind) DO UPDATE SET mime = excluded.mime, data = excluded.data, status = 'pending', note = NULL, created_at = datetime('now'), reviewed_at = NULL`)
      .run(req.user.id, kind, real, buf);
    return { proof: db.prepare('SELECT kind, status, note, created_at FROM certificate_proofs WHERE user_id = ? AND kind = ?').get(req.user.id, kind) };
  }));
  api.get('/admin/certificates', requireRole('admin'), wrap(() => ({
    proofs: db.prepare(`SELECT c.user_id, c.kind, c.mime, c.status, c.created_at, u.name, u.email, p.certificates FROM certificate_proofs c
        JOIN users u ON u.id = c.user_id JOIN aupair_profiles p ON p.user_id = c.user_id WHERE c.status = 'pending' ORDER BY c.created_at`).all()
      .map(({ certificates, ...r }) => ({ ...r, detail: json.parse(certificates).find((x) => x.kind === r.kind)?.detail || null })),
  })));
  api.get('/admin/certificates/:userId/:kind/file', requireRole('admin'), (req, res) => {
    const r = db.prepare('SELECT mime, data FROM certificate_proofs WHERE user_id = ? AND kind = ?').get(Number(req.params.userId), String(req.params.kind));
    if (!r?.data) return res.status(404).json({ error: 'Not found.' });
    res.set({ 'Content-Type': r.mime, 'Cache-Control': 'no-store', 'Content-Disposition': 'inline' }).send(Buffer.from(r.data));
  });
  api.post('/admin/certificates/:userId/:kind', requireRole('admin'), wrap((req) => {
    const status = req.body?.status;
    if (!['verified', 'rejected'].includes(status)) throw bad('Choose verified or rejected.');
    const userId = Number(req.params.userId);
    const kind = String(req.params.kind);
    const done = db.prepare(`UPDATE certificate_proofs SET status = ?, note = ?, data = NULL, mime = NULL, reviewed_at = datetime('now')
      WHERE user_id = ? AND kind = ? AND status = 'pending'`).run(status, str(req.body?.note, 300), userId, kind).changes;
    if (!done) throw notFound();
    if (status === 'verified') notify(userId, 'verification', 'PairMundo checked one of your certificates. It now shows a ✔ on your profile.', {}, '#/profile');
    else notify(userId, 'verification', "We couldn't confirm one of your certificates. Open your profile to see why and send a clearer copy.", {}, '#/profile');
    return { ok: true };
  }));

  // ---------- search & matching ----------
  const findCandidates = (me, q, discover = false) => {
    const waiting = awaitingAgency(me);
    if (waiting) return { total: 0, results: [], awaiting_agency: waiting.name };
    const myProfile = getProfile(me);
    const lockLikes = needsPass(me);
    const targetRole = me.role === 'family' ? 'aupair' : 'family';
    const table = targetRole === 'aupair' ? 'aupair_profiles' : 'family_profiles';
    // Profiles without a photo or a description stay out of other people's results until they add them.
    const where = ['u.role = ?', 'u.suspended = 0', 'p.visible = 1', notBlocked('u.id'),
      "(json_array_length(coalesce(u.photos, '[]')) > 0 OR u.photo_url IS NOT NULL)", "trim(coalesce(p.bio, '')) <> ''"];
    const params = [targetRole, me.id, me.id];
    // A closed agency space: its members only meet each other, and nobody outside sees them.
    // Partner agencies share their spaces, so their members count as in.
    // Who may see whom across agency spaces is closedApart's call, applied to each row below.
    if (q.country) { where.push('u.country = ?'); params.push(String(q.country).toUpperCase()); }
    if (q.nationality && targetRole === 'aupair') { where.push('p.nationality = ?'); params.push(String(q.nationality).toUpperCase()); }
    if (q.verified === '1') where.push('u.id_verified = 1');
    if (q.driver === '1' && targetRole === 'aupair') where.push('p.drivers_license = 1');
    // "Find an au pair near you": only au pairs who let families nearby find them (Nearby), in or around the family's city.
    const near = q.near === '1' && targetRole === 'aupair' ? nearby.nearFamily(me) : undefined;
    if (near === null) return { total: 0, results: [], near_needs_city: true };
    if (q.cpr === '1' && targetRole === 'aupair') where.push("EXISTS (SELECT 1 FROM json_each(p.certificates) WHERE json_extract(value, '$.kind') IN ('cpr', 'first_aid'))");
    if (discover) {
      // Hide anyone already swiped on, liked, or matched with; keep people who liked me so I can like them back.
      where.push(`u.id NOT IN (SELECT target_id FROM swipes WHERE user_id = ?)`, `u.id NOT IN (SELECT to_user FROM match_requests WHERE from_user = ? AND status IN ('pending','accepted'))`,
        `u.id NOT IN (SELECT from_user FROM match_requests WHERE to_user = ? AND status = 'accepted')`);
      params.push(me.id, me.id, me.id);
    }
    // Names match from the start only, so a search can't confirm someone's hidden last name.
    if (q.q) { where.push('(u.name LIKE ? OR p.bio LIKE ? OR u.city LIKE ?)'); const like = `%${q.q}%`; params.push(`${q.q}%`, like, like); }
    let rows = db.prepare(`SELECT u.* FROM users u JOIN ${table} p ON p.user_id = u.id WHERE ${where.join(' AND ')}`).all(...params);
    rows = rows.filter((u) => !closedApart(me, u));
    if (near) rows = rows.filter((u) => near(u.id));

    let results = rows.map((u) => {
      const profile = getProfile(u);
      const rating = ratingSummary(u.id);
      const [ap, fam] = me.role === 'aupair'
        ? [{ user: me, profile: myProfile }, { user: u, profile }]
        : [{ user: u, profile }, { user: me, profile: myProfile }];
      const match = scoreMatch(ap, fam, getProgram(fam.user.country), ratingSummary(ap.user.id), me.lang);
      const likesYou = !!db.prepare("SELECT 1 FROM match_requests WHERE from_user = ? AND to_user = ? AND status = 'pending'").get(u.id, me.id);
      return { user: publicUser(u, me), profile, rating, match, likes_you: likesYou && !lockLikes, ...(near ? { near: near(u.id) } : {}) };
    });

    if (q.language) {
      const lang = String(q.language).toLowerCase();
      results = results.filter((r) => targetRole === 'aupair'
        ? r.profile.languages.some((l) => l.code === lang)
        : r.profile.languages.includes(lang) || r.profile.required_languages.includes(lang));
    }
    if (q.min_rating) results = results.filter((r) => (r.rating.avg ?? 0) >= Number(q.min_rating));
    if (q.min_age && targetRole === 'aupair') results = results.filter((r) => r.profile.age != null && r.profile.age >= Number(q.min_age));
    if (q.max_age && targetRole === 'aupair') results = results.filter((r) => r.profile.age != null && r.profile.age <= Number(q.max_age));
    if (q.available_by && targetRole === 'aupair') results = results.filter((r) => !r.profile.available_from || r.profile.available_from <= q.available_by);

    const sort = q.sort || 'match';
    const byNum = (f) => (a, b) => (f(b) ?? -1) - (f(a) ?? -1);
    results.sort(sort === 'rating' ? byNum((r) => r.rating.avg)
      : sort === 'recent' ? (a, b) => String(b.user.last_active_at).localeCompare(String(a.user.last_active_at))
        : byNum((r) => r.match.score));
    const limit = Math.min(Number(q.limit) || 50, 100);
    return { total: results.length, results: results.slice(0, limit) };
  };

  api.get('/search', requireRole('aupair', 'family'), wrap((req) => findCandidates(req.user, req.query)));
  api.get('/discover', requireRole('aupair', 'family'), wrap((req) => findCandidates(req.user, { ...req.query, limit: req.query.limit || 20 }, true)));

  // ---------- swiping ----------
  api.post('/swipe', requireRole('aupair', 'family'), wrap((req) => {
    const me = req.user;
    const { target_id, direction, message } = req.body || {};
    if (!['like', 'pass', 'super'].includes(direction)) throw bad('Swipe left (pass), right (like) or up (super like).');
    const t = getUser(target_id);
    if (!t || t.suspended || t.role === me.role || t.role === 'admin') throw bad('You can only swipe on the other side (au pair ↔ host family).');
    if (blockedBetween(me.id, t.id) || closedApart(me, t)) throw notFound('Profile not found.');
    if (direction !== 'pass') { mustBeReady(me); mustBeApproved(me); }
    if (direction !== 'pass') refuseChat(me, t, str(message, 2000), 'In a like note');
    db.prepare('INSERT OR REPLACE INTO swipes (user_id, target_id, direction) VALUES (?,?,?)').run(me.id, t.id, direction);
    const theirs = db.prepare("SELECT * FROM match_requests WHERE from_user = ? AND to_user = ? AND status = 'pending'").get(t.id, me.id);
    if (direction === 'pass') {
      if (theirs) db.prepare("UPDATE match_requests SET status = 'declined', responded_at = datetime('now') WHERE id = ?").run(theirs.id);
      return { matched: false };
    }
    if (theirs) {
      const c = acceptRequest(theirs);
      notify(t.id, 'match', "It's a match! {name} liked you back.", { name: shortName(me.name) }, `#/messages/${c.id}`);
      journeyStep(() => journey.matched(me.id, t.id));
      return { matched: true, conversation_id: c.id, other: publicUser(t, me) };
    }
    const mine = db.prepare("SELECT id FROM match_requests WHERE from_user = ? AND to_user = ? AND status IN ('pending','accepted')").get(me.id, t.id);
    if (!mine) {
      db.prepare('INSERT INTO match_requests (from_user, to_user, message) VALUES (?, ?, ?)').run(me.id, t.id, agencySafeText(me, t, str(message, 2000)));
      notify(t.id, 'like', direction === 'super' ? '{name} super liked you! ⭐' : 'Someone new liked you. See who in Likes.', { name: shortName(me.name) }, '#/likes');
    }
    return { matched: false };
  }));

  api.post('/swipe/undo', requireRole('aupair', 'family'), wrap((req) => {
    const me = req.user;
    const last = db.prepare('SELECT * FROM swipes WHERE user_id = ? ORDER BY created_at DESC, rowid DESC LIMIT 1').get(me.id);
    if (!last) throw bad('Nothing to undo.');
    if (db.prepare("SELECT 1 FROM match_requests WHERE status = 'accepted' AND ((from_user = ? AND to_user = ?) OR (from_user = ? AND to_user = ?))").get(me.id, last.target_id, last.target_id, me.id)) {
      throw bad('You already matched with them, so this swipe can\'t be undone.');
    }
    tx(db, () => {
      db.prepare('DELETE FROM swipes WHERE user_id = ? AND target_id = ?').run(me.id, last.target_id);
      db.prepare("DELETE FROM match_requests WHERE from_user = ? AND to_user = ? AND status = 'pending'").run(me.id, last.target_id);
      // A pass on someone who liked me declined their like; restore it.
      db.prepare("UPDATE match_requests SET status = 'pending', responded_at = NULL WHERE from_user = ? AND to_user = ? AND status = 'declined'").run(last.target_id, me.id);
    });
    const t = getUser(last.target_id);
    return { user: publicUser(t, me) };
  }));

  api.delete('/swipes/passes', requireRole('aupair', 'family'), wrap((req) => {
    const r = db.prepare("DELETE FROM swipes WHERE user_id = ? AND direction = 'pass'").run(req.user.id);
    return { cleared: r.changes };
  }));

  api.get('/likes', requireRole('aupair', 'family'), wrap((req) => {
    const me = req.user;
    const rows = db.prepare(`SELECT r.id request_id, r.message, r.created_at, u.* FROM match_requests r JOIN users u ON u.id = r.from_user
        WHERE r.to_user = ? AND r.status = 'pending' AND u.suspended = 0 AND ${notBlocked('u.id')} ORDER BY r.created_at DESC`).all(me.id, me.id, me.id);
    // Without the Family Pass, a family sees how many people liked them, but not who.
    if (needsPass(me)) return { likes: [], locked: true, count: rows.length };
    const myProfile = getProfile(me);
    return {
      likes: rows.map((u) => {
        const profile = getProfile(u);
        const [ap, fam] = me.role === 'aupair' ? [{ user: me, profile: myProfile }, { user: u, profile }] : [{ user: u, profile }, { user: me, profile: myProfile }];
        const sw = db.prepare('SELECT direction FROM swipes WHERE user_id = ? AND target_id = ?').get(u.id, me.id);
        return { request_id: u.request_id, message: u.message, created_at: u.created_at, super: sw?.direction === 'super',
          user: publicUser(u, req.user), profile, rating: ratingSummary(u.id), match: scoreMatch(ap, fam, getProgram(fam.user.country), ratingSummary(ap.user.id), req.user.lang) };
      }),
    };
  }));

  // ---------- push notifications ----------
  // Family Pass: families pay to message au pairs and to see who liked them; au pairs are always free.
  // It only applies with FAMILY_PASS=on, so nobody is locked out before payments are set up.
  // The app review logins always behave as if it were on, so Apple's reviewer finds the paywall and the in-app
  // purchases even while everything is free for real members.
  const reviewLogin = (u) => !!u?.demo && Object.values(DEMO_LOGINS).includes(String(u.email || '').toLowerCase());
  const passRequired = (u) => process.env.FAMILY_PASS === 'on' || reviewLogin(u);
  const trialDays = () => { const n = Math.floor(Number(process.env.FAMILY_TRIAL_DAYS)); return n > 0 && n <= 90 ? n : 0; };
  const activePass = (userId) => db.prepare("SELECT * FROM passes WHERE user_id = ? AND ends_at > datetime('now') ORDER BY ends_at DESC LIMIT 1").get(userId);
  // A family in an agency space that covers the pass pays the agency instead, so PairMundo doesn't charge them.
  const needsPass = (u) => passRequired(u) && u.role === 'family' && !activePass(u.id) && !partners.coversPass(agencySpace(u));
  const passView = (u) => {
    const p = activePass(u.id);
    return { required: passRequired(u) && u.role === 'family', active: !!p, trial: p?.source === 'trial', early: p?.source === 'early', early_bonus: earlyView(u), gift_active: p?.source === 'gift', gift: giftView(u), ends_at: p?.ends_at ?? null, days: FAMILY_PASS.days, price: FAMILY_PASS.price, web_checkout: !!checkout, product_id: FAMILY_PASS.product_id,
      plans: PASS_PLANS.map(({ id, days, price, product_id, ios_product_id }) => ({ id, days, price, product_id, ios_product_id })), rematch: u.role === 'family' ? rematchView(u.id) : null };
  };
  // ---------- Rematch Guarantee ----------
  const openPlacementSql = "family_id = ? AND (status = 'confirmed' OR (status = 'active' AND date('now') < date(start_date, ?)))";
  /** The guarantee that still protects a family: one waiting for a placement, or one on a placement that can still end early. */
  const liveGuarantee = (userId) => db.prepare(`SELECT g.* FROM rematch_guarantees g LEFT JOIN placements p ON p.id = g.placement_id
      WHERE g.user_id = ? AND g.claimed_at IS NULL AND g.refunded_at IS NULL
        AND (g.placement_id IS NULL OR p.status = 'confirmed' OR (p.status = 'active' AND date('now') < date(p.start_date, ?)))
      ORDER BY g.id LIMIT 1`).get(userId, `+${REMATCH.cover_days} days`);
  /** Puts a family's waiting guarantee on their open placement that has no cover yet, if there is one. */
  const attachGuarantee = (userId) => {
    const g = db.prepare('SELECT id FROM rematch_guarantees WHERE user_id = ? AND placement_id IS NULL AND claimed_at IS NULL AND refunded_at IS NULL ORDER BY id LIMIT 1').get(userId);
    if (!g) return;
    const p = db.prepare(`SELECT id FROM placements WHERE ${openPlacementSql}
        AND id NOT IN (SELECT placement_id FROM rematch_guarantees WHERE placement_id IS NOT NULL) ORDER BY start_date LIMIT 1`).get(userId, `+${REMATCH.cover_days} days`);
    if (p) db.prepare('UPDATE rematch_guarantees SET placement_id = ? WHERE id = ?').run(p.id, g.id);
  };
  const rematchView = (userId) => {
    const g = liveGuarantee(userId);
    const claimed = db.prepare('SELECT claimed_at FROM rematch_guarantees WHERE user_id = ? AND claimed_at IS NOT NULL ORDER BY claimed_at DESC LIMIT 1').get(userId);
    return { price: REMATCH.price, product_id: REMATCH.product_id, pass_days: REMATCH.pass_days, cover_months: Math.round(REMATCH.cover_days / 30.5),
      active: !!g, placement_id: g?.placement_id ?? null, can_buy: !g, last_claimed_at: claimed?.claimed_at ?? null };
  };
  /** Records a bought guarantee. A purchase already counted (same source and ref) is ignored. */
  const grantRematch = (userId, source, ref = null) => {
    if (ref && db.prepare('SELECT 1 FROM rematch_guarantees WHERE source = ? AND ref = ?').get(source, ref)) return false;
    db.prepare('INSERT INTO rematch_guarantees (user_id, source, ref) VALUES (?,?,?)').run(userId, source, ref);
    attachGuarantee(userId);
    return true;
  };
  /** A covered placement ended early: the family gets their free pass, once. */
  const claimRematch = (p, from) => {
    if (!(from === 'confirmed' || (from === 'active' && db.prepare("SELECT date('now') < date(?, ?) ok").get(p.start_date, `+${REMATCH.cover_days} days`).ok))) return;
    const g = db.prepare('SELECT * FROM rematch_guarantees WHERE placement_id = ? AND claimed_at IS NULL AND refunded_at IS NULL').get(p.id);
    if (!g) return;
    db.prepare("UPDATE rematch_guarantees SET claimed_at = datetime('now') WHERE id = ?").run(g.id);
    grantPass(p.family_id, 'rematch', `rematch-${g.id}`, REMATCH.pass_days, { quiet: true });
    notify(p.family_id, 'pass', 'Your Rematch Guarantee gave you {days} free days of the Family Pass to find your next au pair.', { days: REMATCH.pass_days }, '#/discover');
  };
  // Family growth pay in Partnerships (pipeline.js), set once the pipeline is mounted.
  let growthPay = null;
  /** Adds a pass, starting when the current one ends. A purchase already counted (same source and ref) is ignored. */
  const grantPass = (userId, source, ref = null, days = FAMILY_PASS.days, { quiet = false } = {}) => {
    if (ref && db.prepare('SELECT 1 FROM passes WHERE source = ? AND ref = ?').get(source, ref)) return false;
    const start = activePass(userId)?.ends_at ?? db.prepare("SELECT datetime('now') d").get().d;
    const passId = db.prepare("INSERT INTO passes (user_id, source, ref, starts_at, ends_at) VALUES (?,?,?,?, datetime(?, ?))").run(userId, source, ref, start, start, `+${Number(days)} days`).lastInsertRowid;
    // A family's first paid pass earns their ambassador a reward. Trials, the early family bonus, gift days, free days
    // from an admin and a Rematch Guarantee pass don't count.
    const plan = !['trial', 'early', 'gift', 'admin', 'rematch'].includes(source) && passPlan('days', Number(days));
    if (plan) addReward(userId, 'pass', AMBASSADOR_REWARDS.pass, `First Family Pass (${plan.price})`);
    if (plan) growthPay?.creditPass(userId, passId, plan.amount, plan.price);
    if (!quiet) notify(userId, 'pass', 'Your Family Pass is active. You can now message au pairs and see who liked you.', {}, '#/likes');
    return true;
  };
  // Early family bonus: on top of the free trial, the first EARLY_FAMILY_CAP families (500 unless set; 0 turns it off)
  // who sign up, or join the waitlist as a family, before LAUNCH_DATE get EARLY_FAMILY_DAYS (30) free days of the pass.
  // They choose when to use them, until 12 months after launch. Without LAUNCH_DATE it is still before launch.
  const EARLY_REDEEM_MONTHS = 12;
  const envInt = (name, fallback, max) => {
    const v = process.env[name]; if (v == null || v === '') return fallback;
    const n = Math.floor(Number(v)); return n >= 0 && n <= max ? n : fallback;
  };
  const earlyCap = () => envInt('EARLY_FAMILY_CAP', 500, 100000);
  const earlyDays = () => envInt('EARLY_FAMILY_DAYS', 30, 365);
  const launchDate = () => { const d = String(process.env.LAUNCH_DATE || '').trim(); return /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(Date.parse(d)) ? d : null; };
  const launched = () => !!launchDate() && Date.now() >= Date.parse(`${launchDate()}T00:00:00Z`);
  /** The moment the bonus can no longer be used: 12 months after launch, or null while there is no launch date. */
  const earlyEnds = () => { if (!launchDate()) return null; const d = new Date(`${launchDate()}T00:00:00Z`); d.setUTCMonth(d.getUTCMonth() + EARLY_REDEEM_MONTHS); return d; };
  const earlyOffer = () => {
    const cap = earlyCap(), days = earlyDays();
    const taken = db.prepare('SELECT COUNT(*) n FROM early_bonus').get().n;
    return { open: cap > 0 && days > 0 && !launched() && taken < cap, days, cap, taken, spots_left: Math.max(0, cap - taken), launch_date: launchDate() };
  };
  /** Saves an early family bonus spot for this email while the offer is open. A spot already saved stays. */
  const claimEarlyBonus = (email, userId = null) => {
    if (db.prepare('SELECT 1 FROM early_bonus WHERE email = ?').get(email)) {
      if (userId) db.prepare('UPDATE early_bonus SET user_id = ? WHERE email = ? AND user_id IS NULL').run(userId, email);
      return true;
    }
    if (!earlyOffer().open) return false;
    db.prepare('INSERT INTO early_bonus (email, user_id) VALUES (?,?)').run(email, userId);
    return true;
  };
  // Families who signed up or joined the waitlist before the bonus existed count as early too, oldest first.
  {
    const o = earlyOffer();
    if (o.open) db.prepare(`INSERT OR IGNORE INTO early_bonus (email, user_id, created_at)
      SELECT email, MAX(user_id), MIN(created_at) c FROM (
        SELECT lower(trim(email)) email, id user_id, created_at FROM users WHERE role = 'family'
        UNION ALL SELECT email, NULL, created_at FROM waitlist WHERE role = 'family')
      WHERE email NOT IN (SELECT email FROM early_bonus) GROUP BY email ORDER BY c LIMIT ?`).run(o.spots_left);
  }
  const earlyBonusOf = (u) => (u.role !== 'family' ? null
    : db.prepare('SELECT * FROM early_bonus WHERE user_id = ? OR (user_id IS NULL AND email = ?) ORDER BY user_id IS NULL LIMIT 1').get(u.id, normEmail(u.email)));
  /** A family's early family bonus as the app shows it, or null if they don't have one. */
  const earlyView = (u) => {
    const b = earlyBonusOf(u);
    if (!b || !earlyDays()) return null;
    const ends = earlyEnds();
    const expired = !!ends && Date.now() >= ends.getTime();
    return { days: earlyDays(), redeemed: !!b.redeemed_at, redeemed_at: b.redeemed_at, use_by: ends ? new Date(ends.getTime() - 86400000).toISOString().slice(0, 10) : null,
      expired, can_redeem: !b.redeemed_at && !expired && passRequired() };
  };
  // How many spots are left, for the website and the waitlist.
  api.get('/early-family-offer', wrap(() => { const { open, days, cap, spots_left, launch_date } = earlyOffer(); return { open, days, cap, spots_left, launch_date }; }));
  // Store links for the landing page. Each store's badge shows once its URL is set on Render (PLAY_STORE_URL,
  // APP_STORE_URL); a store without one stays "coming soon". Set APP_STORE_URL only once the iPhone app is live.
  const liveStoreUrl = (v) => { const u = String(v || '').trim(); return /^https:\/\//.test(u) ? u : null; };
  api.get('/apps', wrap(() => ({ android: liveStoreUrl(process.env.PLAY_STORE_URL), ios: liveStoreUrl(process.env.APP_STORE_URL), launch_date: launchDate() })));
  // The family picks when to use their bonus. The days start now, or when the pass they have ends.
  api.post('/family-pass/early-bonus', requireAuth, wrap((req) => {
    const u = req.user;
    if (u.role !== 'family') throw forbidden('Only families need the Family Pass.');
    const b = earlyBonusOf(u);
    const v = earlyView(u);
    if (!b || !v) throw notFound('This account has no early family bonus.');
    if (b.redeemed_at) throw new HttpError(409, 'You have already used your early family bonus.');
    if (v.expired) throw new HttpError(410, 'The time to use the early family bonus has passed.');
    if (!passRequired()) throw new HttpError(409, 'Everything is free right now, so your free days stay saved for later.');
    tx(db, () => {
      db.prepare("UPDATE early_bonus SET redeemed_at = datetime('now'), user_id = ? WHERE email = ?").run(u.id, b.email);
      grantPass(u.id, 'early', `early-${u.id}`, v.days, { quiet: true });
    });
    return passView(u);
  }));
  // Gift days: an ambassador's code can come with free days of the pass (ambassadors.gift_days), say from a real estate
  // office to the families it sends. They are saved when the family signs up, and the family starts them whenever they
  // choose, within 12 months. A family with the early family bonus keeps just that, so nobody gets both.
  const GIFT_REDEEM_MONTHS = 12;
  /** Saves the gift from the code a family signed up with. One per email, and none on top of an early family bonus. */
  const claimGift = (email, userId, a) => {
    if (!a?.gift_days || db.prepare('SELECT 1 FROM early_bonus WHERE email = ?').get(email)) return false;
    return !!db.prepare('INSERT OR IGNORE INTO ref_gifts (email, user_id, ambassador_id, days) VALUES (?,?,?,?)').run(email, userId, a.id, a.gift_days).changes;
  };
  const giftOf = (u) => (u.role !== 'family' ? null
    : db.prepare(`SELECT g.*, a.name from_name FROM ref_gifts g LEFT JOIN ambassadors a ON a.id = g.ambassador_id
      WHERE g.user_id = ? OR (g.user_id IS NULL AND g.email = ?) ORDER BY g.user_id IS NULL LIMIT 1`).get(u.id, normEmail(u.email)));
  /** A family's gift as the app shows it, or null if they don't have one. */
  const giftView = (u) => {
    const g = giftOf(u);
    if (!g) return null;
    const ends = new Date(`${g.created_at.replace(' ', 'T')}Z`); ends.setUTCMonth(ends.getUTCMonth() + GIFT_REDEEM_MONTHS);
    const expired = Date.now() >= ends.getTime();
    return { days: g.days, from: g.from_name ?? 'PairMundo', redeemed: !!g.redeemed_at, redeemed_at: g.redeemed_at, use_by: new Date(ends.getTime() - 86400000).toISOString().slice(0, 10),
      expired, can_redeem: !g.redeemed_at && !expired && passRequired() };
  };
  // The family picks when to use their gift. The days start now, or when the pass they have ends.
  api.post('/family-pass/gift', requireAuth, wrap((req) => {
    const u = req.user;
    if (u.role !== 'family') throw forbidden('Only families need the Family Pass.');
    const g = giftOf(u);
    const v = giftView(u);
    if (!g || !v) throw notFound('This account has no gift of free days.');
    if (g.redeemed_at) throw new HttpError(409, 'You have already used your gift of free days.');
    if (v.expired) throw new HttpError(410, 'The time to use this gift of free days has passed.');
    if (!passRequired()) throw new HttpError(409, 'Everything is free right now, so your free days stay saved for later.');
    tx(db, () => {
      db.prepare("UPDATE ref_gifts SET redeemed_at = datetime('now'), user_id = ? WHERE email = ?").run(u.id, g.email);
      grantPass(u.id, 'gift', `gift-${u.id}`, g.days, { quiet: true });
    });
    return passView(u);
  }));
  // Reminders as a family's pass runs out: a few days before, on the last day, and once just after it ends.
  // Sent in the app, by push and by email. Renewing moves the end date, so the reminders start over for the new one.
  const PASS_REMINDERS = {
    soon: 'Your Family Pass ends in {days} days. Renew it to keep messaging au pairs.',
    last_day: 'Your Family Pass ends within 24 hours. Renew it to keep messaging au pairs.',
    ended: 'Your Family Pass has ended. Get a new one to keep messaging au pairs and see who liked you.',
    ended_early: 'Your Family Pass has ended. You still have {free} free days saved for signing up early. Use them whenever you are ready.',
    ended_gift: 'Your Family Pass has ended. You still have {free} free days saved, a gift from {from}. Use them whenever you are ready.',
  };
  const sendPassReminders = () => {
    if (!passRequired()) return 0;
    // Each family's last pass (later passes start when earlier ones end), from 2 days ago to 3 days ahead.
    const rows = db.prepare(`SELECT p.user_id, MAX(p.ends_at) ends_at FROM passes p JOIN users u ON u.id = p.user_id
      WHERE u.role = 'family' AND u.suspended = 0 GROUP BY p.user_id
      HAVING MAX(p.ends_at) > datetime('now', '-2 days') AND MAX(p.ends_at) <= datetime('now', '+3 days')`).all();
    let sent = 0;
    for (const r of rows) {
      const left = Date.parse(r.ends_at.replace(' ', 'T') + 'Z') - Date.now();
      const kind = left <= 0 ? 'ended' : left <= 86400000 ? 'last_day' : 'soon';
      if (!db.prepare('INSERT OR IGNORE INTO pass_reminders (user_id, ends_at, kind) VALUES (?,?,?)').run(r.user_id, r.ends_at, kind).changes) continue;
      const u = getUser(r.user_id);
      // A family who still has their early family bonus, or gift days, is reminded that they're there.
      const early = earlyView(u), gift = giftView(u);
      const message = kind !== 'ended' ? PASS_REMINDERS[kind] : early?.can_redeem ? PASS_REMINDERS.ended_early : gift?.can_redeem ? PASS_REMINDERS.ended_gift : PASS_REMINDERS.ended;
      const vars = { days: Math.ceil(left / 86400000), free: early?.can_redeem ? early.days : gift?.days, from: gift?.from };
      notify(r.user_id, 'pass', message, vars, '#/family-pass');
      const subject = translate(u.lang, message, vars);
      const text = `${subject}\n\n${translate(u.lang, 'Renew it in the app, or on the website: {link}', { link: `${publicBase()}/#/family-pass` })}`;
      Promise.resolve(mailer({ to: u.email, subject, text })).catch((e) => console.error('Pass reminder email failed:', e.message));
      sent++;
    }
    return sent;
  };
  app.sendPassReminders = sendPassReminders;

  // Families usually replace their au pair every 12 months, and finding the next one takes about 3 months.
  // So about 3 months before an au pair's stay ends, nudge the family to start looking again. A family with no
  // placement in the app gets the nudge about 9 months after their last pass ended, when they most likely found someone.
  const SEARCH_NUDGES = {
    placement: "{name}'s stay with you ends on {date}. Finding your next au pair usually takes about 3 months, so now is a good time to start looking.",
    pass: 'If your au pair year ends in the next few months, now is a good time to start looking for your next au pair. It usually takes about 3 months.',
  };
  const sendSearchNudges = () => {
    const due = [
      // Confirmed or running stays ending in 60 to 90 days, the family's latest one only.
      ...db.prepare(`SELECT p.family_id user_id, 'placement:' || p.id anchor, 'placement' kind, p.end_date, a.name FROM placements p
        JOIN users a ON a.id = p.aupair_id
        WHERE p.status IN ('confirmed', 'active') AND date(p.end_date) BETWEEN date('now', '+60 days') AND date('now', '+90 days')
          AND p.end_date = (SELECT MAX(end_date) FROM placements WHERE family_id = p.family_id AND status != 'cancelled')`).all(),
      // Families whose last pass ended 9 to 10 months ago, with no pass now and no stay in the app after it.
      ...db.prepare(`SELECT user_id, 'pass:' || ends_at anchor, 'pass' kind FROM (SELECT user_id, MAX(ends_at) ends_at FROM passes GROUP BY user_id) last
        WHERE ends_at BETWEEN datetime('now', '-300 days') AND datetime('now', '-270 days')
          AND NOT EXISTS (SELECT 1 FROM placements pl WHERE pl.family_id = last.user_id AND pl.status != 'cancelled' AND pl.end_date >= date(last.ends_at))`).all(),
    ];
    let sent = 0;
    for (const r of due) {
      const u = getUser(r.user_id);
      if (!u || u.role !== 'family' || u.suspended) continue;
      if (!db.prepare('INSERT OR IGNORE INTO search_nudges (user_id, anchor) VALUES (?,?)').run(r.user_id, r.anchor).changes) continue;
      let date = r.end_date;
      try { date = new Intl.DateTimeFormat(u.lang || 'en', { dateStyle: 'long', timeZone: 'UTC' }).format(new Date(`${r.end_date}T00:00:00Z`)); } catch { /* keep YYYY-MM-DD */ }
      const vars = { name: String(r.name || '').split(/\s+/)[0], date };
      notify(r.user_id, 'search', SEARCH_NUDGES[r.kind], vars, '#/discover');
      const subject = translate(u.lang, 'Time to find your next au pair');
      const text = `${translate(u.lang, SEARCH_NUDGES[r.kind], vars)}\n\n${translate(u.lang, 'Start looking in the app, or on the website: {link}', { link: `${publicBase()}/#/discover` })}`;
      Promise.resolve(mailer({ to: u.email, subject, text })).catch((e) => console.error('Search nudge email failed:', e.message));
      sent++;
    }
    return sent;
  };
  app.sendSearchNudges = sendSearchNudges;

  // "Tell me when someone new joins": while membership is small, people run out of profiles in Discover. They can ask
  // to hear when someone new they could like shows up, at most once a day, until they turn it off.
  api.put('/me/new-member-alerts', requireAuth, wrap((req) => {
    if (!['aupair', 'family'].includes(req.user.role)) throw forbidden();
    if (req.body?.on) db.prepare("INSERT INTO new_member_alerts (user_id) VALUES (?) ON CONFLICT(user_id) DO UPDATE SET since = datetime('now')").run(req.user.id);
    else db.prepare('DELETE FROM new_member_alerts WHERE user_id = ?').run(req.user.id);
    return { on: !!req.body?.on };
  }));
  const sendNewMemberAlerts = () => {
    let sent = 0;
    const due = db.prepare(`SELECT a.user_id, max(a.since, coalesce(a.last_sent_at, a.since)) after FROM new_member_alerts a
      WHERE a.last_sent_at IS NULL OR a.last_sent_at <= datetime('now', '-1 day')`).all();
    for (const r of due) {
      const me = getUser(r.user_id);
      if (!me || me.suspended || !['aupair', 'family'].includes(me.role)) continue;
      // Only people who joined since the last alert and who would show in their Discover right now.
      const fresh = new Set(db.prepare('SELECT id FROM users WHERE role = ? AND created_at > ?').all(me.role === 'family' ? 'aupair' : 'family', r.after).map((u) => u.id));
      if (!fresh.size) continue;
      let found = findCandidates(me, {}, true).results.filter((c) => fresh.has(c.user.id));
      // An au pair hears about families in the countries they'd like to go to, or anywhere if they left that empty.
      const want = me.role === 'aupair' ? getProfile(me).preferred_countries || [] : [];
      if (want.length) found = found.filter((c) => want.includes(c.user.country));
      if (!found.length) continue;
      const n = found.length;
      const text = me.role === 'family'
        ? (n === 1 ? 'A new au pair just joined PairMundo. Take a look!' : '{n} new au pairs joined PairMundo. Take a look!')
        : (n === 1 ? 'A new host family just joined PairMundo. Take a look!' : '{n} new host families joined PairMundo. Take a look!');
      notify(me.id, 'search', text, { n }, '#/discover');
      db.prepare("UPDATE new_member_alerts SET last_sent_at = datetime('now') WHERE user_id = ?").run(me.id);
      sent++;
    }
    return sent;
  };
  app.sendNewMemberAlerts = sendNewMemberAlerts;

  // New accounts still missing a photo or bio can't be liked, so nudge them 2 days and 7 days after they sign up, in
  // the app, by push and by email. Only accounts from the last 30 days, so old accounts aren't suddenly emailed.
  const PROFILE_NUDGES = {
    family: 'Au pairs can only like families with a photo and a few words. Add yours to your profile; it takes about 5 minutes.',
    aupair: 'Families can only like au pairs with a photo and a few words. Add yours to your profile; it takes about 5 minutes.',
  };
  const sendProfileNudges = () => {
    const rows = db.prepare(`SELECT * FROM users WHERE role IN ('family', 'aupair') AND suspended = 0 AND email_verified = 1
      AND created_at <= datetime('now', '-2 days') AND created_at > datetime('now', '-30 days')`).all();
    let sent = 0;
    for (const u of rows) {
      if (!profileGaps(u).length) continue;
      const kind = Date.parse(u.created_at.replace(' ', 'T') + 'Z') <= Date.now() - 7 * 86400000 ? 'day7' : 'day2';
      // One nudge per kind; an account first seen after day 7 gets only the day-7 one.
      if (kind === 'day2' && db.prepare("SELECT 1 FROM profile_nudges WHERE user_id = ? AND kind IN ('day2', 'day7')").get(u.id)) continue;
      if (!db.prepare('INSERT OR IGNORE INTO profile_nudges (user_id, kind) VALUES (?,?)').run(u.id, kind).changes) continue;
      const message = PROFILE_NUDGES[u.role];
      notify(u.id, 'profile', message, {}, '#/profile');
      const subject = translate(u.lang, message);
      const text = `${subject}\n\n${translate(u.lang, 'Finish your profile here: {link}', { link: `${publicBase()}/#/profile` })}`;
      Promise.resolve(mailer({ to: u.email, subject, text })).catch((e) => console.error('Profile nudge email failed:', e.message));
      sent++;
    }
    return sent;
  };
  app.sendProfileNudges = sendProfileNudges;

  // Au pairs with a finished profile who haven't verified their ID get a reminder 3 days after signing up, and a last
  // one a week after that, in the app, by push and by email. Verified profiles are the ones families message first,
  // and an ambassador's reward only counts once the ID is verified. Not while a check is being processed.
  const ID_NUDGE = "Families trust and message verified au pairs first. Verify your ID in Account and safety; it takes about 2 minutes with your passport or ID card and a selfie.";
  const sendIdNudges = () => {
    if (!identity) return 0;
    const rows = db.prepare(`SELECT * FROM users u WHERE role = 'aupair' AND suspended = 0 AND email_verified = 1 AND id_verified = 0
      AND created_at <= datetime('now', '-3 days')
      AND NOT EXISTS (SELECT 1 FROM id_checks c WHERE c.user_id = u.id AND c.status IN ('processing', 'verified'))`).all();
    let sent = 0;
    for (const u of rows) {
      if (!profileComplete(u)) continue;
      const last = db.prepare("SELECT kind, sent_at FROM profile_nudges WHERE user_id = ? AND kind IN ('id1', 'id2') ORDER BY sent_at DESC, kind DESC LIMIT 1").get(u.id);
      if (last?.kind === 'id2') continue;
      if (last && Date.parse(last.sent_at.replace(' ', 'T') + 'Z') > Date.now() - 7 * 86400000) continue;
      if (!db.prepare('INSERT OR IGNORE INTO profile_nudges (user_id, kind) VALUES (?,?)').run(u.id, last ? 'id2' : 'id1').changes) continue;
      notify(u.id, 'profile', ID_NUDGE, {}, '#/account');
      const subject = translate(u.lang, 'One last step: verify your ID');
      const text = `${translate(u.lang, ID_NUDGE)}\n\n${translate(u.lang, 'Verify your ID here: {link}', { link: `${publicBase()}/#/account` })}`;
      Promise.resolve(mailer({ to: u.email, subject, text })).catch((e) => console.error('ID nudge email failed:', e.message));
      sent++;
    }
    return sent;
  };
  app.sendIdNudges = sendIdNudges;

  // Unread chat messages by email (Badji, 19 Nov 2026: families said au pairs weren't replying). A new message only
  // reaches a phone with the app and notifications on, so people on the website never knew a family wrote. Every few
  // minutes: anyone with a message unread for 30 minutes gets one email naming who wrote, at most one every 12 hours,
  // so a busy chat doesn't flood them. Each message is emailed about once. Only messages from the last 14 days, and never
  // to suspended, demo or unconfirmed accounts, or between people who blocked each other.
  const UNREAD_ALERT_GAP_HOURS = 12;
  const sendUnreadMessageAlerts = () => {
    const rows = db.prepare(`SELECT m.id, m.conversation_id, m.sender_id, m.body, m.call_url,
        CASE WHEN c.user_a = m.sender_id THEN c.user_b ELSE c.user_a END AS to_id
      FROM messages m JOIN conversations c ON c.id = m.conversation_id
      WHERE m.read_at IS NULL AND m.alerted_at IS NULL
        AND m.created_at <= datetime('now', '-30 minutes') AND m.created_at > datetime('now', '-14 days')
      ORDER BY m.id`).all();
    const byUser = new Map();
    for (const r of rows) (byUser.get(r.to_id) || byUser.set(r.to_id, []).get(r.to_id)).push(r);
    const mark = db.prepare("UPDATE messages SET alerted_at = datetime('now') WHERE id = ?");
    let sent = 0;
    for (const [toId, msgs] of byUser) {
      const u = getUser(toId);
      const live = msgs.filter((m) => !blockedBetween(toId, m.sender_id));
      if (!u || u.suspended || u.demo || !u.email_verified || isDemoEmail(u.email) || !live.length) { msgs.forEach((m) => mark.run(m.id)); continue; }
      if (u.chat_alert_at && Date.parse(u.chat_alert_at.replace(' ', 'T') + 'Z') > Date.now() - UNREAD_ALERT_GAP_HOURS * 3600000) continue;
      msgs.forEach((m) => mark.run(m.id));
      db.prepare("UPDATE users SET chat_alert_at = datetime('now') WHERE id = ?").run(u.id);
      const senders = [...new Set(live.map((m) => m.sender_id))].map((id) => shortName(getUser(id)?.name) || 'PairMundo');
      const last = live[live.length - 1];
      const lang = u.lang || 'en';
      const link = `${publicBase()}/#/messages/${last.conversation_id}`;
      const v = { name: firstName(u.name) || translate(lang, 'there'), sender: senders[0], count: senders.length - 1 };
      const subject = senders.length === 1 ? translate(lang, '{sender} sent you a message on PairMundo', v)
        : translate(lang, '{sender} and {count} more sent you messages on PairMundo', v);
      const quote = last.call_url ? '📹' : `“${last.body.length > 200 ? `${last.body.slice(0, 199)}…` : last.body}”`;
      const text = [
        translate(lang, senders.length === 1 ? 'Hi {name}! {sender} wrote to you on PairMundo and is waiting for your reply:' : 'Hi {name}! {sender} and {count} more wrote to you on PairMundo and are waiting for your reply. The latest:', v),
        quote,
        translate(lang, 'A quick reply is the best first impression, even just "Thanks, I\'ll get back to you tomorrow!" Reply here: {link}', { link }),
        translate(lang, 'Tip: get the PairMundo app and allow notifications, so new messages reach your phone right away.'),
      ].join('\n\n');
      Promise.resolve(mailer(withMedia({ to: u.email, subject, text }, { image: 'swipe-match-chat.jpg', alt: 'PairMundo', base: publicBase(), lang,
        cta: { label: translate(lang, 'Reply now'), link } }))).catch((e) => console.error('Unread message email failed:', e.message));
      sent++;
    }
    return sent;
  };
  app.sendUnreadMessageAlerts = sendUnreadMessageAlerts;
  const mustHavePass = (u) => {
    if (needsPass(u)) throw new HttpError(402, 'Get the Family Pass to message au pairs.', 'pass_required');
  };
  api.get('/family-pass', requireAuth, wrap((req) => passView(req.user)));
  const publicBase = () => (process.env.PUBLIC_URL || 'https://pairmundo.com').replace(/\/$/, '');
  // Paying on the website goes through Stripe Checkout. The webhook grants the pass; the page also checks on return.
  api.post('/family-pass/checkout', requireAuth, wrap(async (req) => {
    if (!checkout) throw new HttpError(503, 'Payments are coming soon.');
    if (req.user.role !== 'family') throw forbidden('Only families need the Family Pass.');
    const plan = req.body?.plan === REMATCH.id ? REMATCH : passPlan('id', req.body?.plan) || FAMILY_PASS;
    if (plan === REMATCH && liveGuarantee(req.user.id)) throw new HttpError(409, 'You already have a Rematch Guarantee.');
    const s = await checkout.start(req.user, {
      amount: plan.amount, currency: plan.currency, name: plan.name, plan: plan.id,
      successUrl: `${publicBase()}/#/family-pass?paid={CHECKOUT_SESSION_ID}`, cancelUrl: `${publicBase()}/#/family-pass`,
    });
    return { url: s.url };
  }));
  /** A paid Stripe Checkout session: a pass of the plan bought, or a Rematch Guarantee. */
  const fulfilStripe = (userId, sessionId, planId) => (planId === REMATCH.id ? grantRematch(userId, 'stripe', sessionId)
    : grantPass(userId, 'stripe', sessionId, (passPlan('id', planId) || FAMILY_PASS).days));
  api.post('/family-pass/checkout/:id', requireAuth, wrap(async (req) => {
    if (!checkout) throw new HttpError(503, 'Payments are coming soon.');
    let r;
    try { r = await checkout.result(req.params.id); } catch { throw notFound(); }
    if (r.userId !== req.user.id) throw notFound();
    if (r.paid) fulfilStripe(req.user.id, req.params.id, r.plan);
    return { paid: r.paid, plan: r.plan, pass: passView(req.user) };
  }));
  // Apple and Google purchases, checked with RevenueCat. The app calls this after buying and for "Restore purchases";
  // RevenueCat's webhook below does the same thing in the background.
  api.post('/family-pass/sync', requireAuth, wrap(async (req) => {
    if (!revenuecat) { console.error('Family Pass sync called but REVENUECAT_SECRET_KEY is not set: app purchases cannot start a pass.'); throw new HttpError(503, 'Payments are coming soon.'); }
    if (req.user.role !== 'family') throw forbidden('Only families need the Family Pass.');
    let list;
    try { list = await revenuecat.purchases(String(req.user.id)); }
    catch (e) { console.error('RevenueCat check failed:', e.message); throw new HttpError(502, 'We could not check your purchase. Try again in a moment.'); }
    // A purchase older than its own pass that was never counted would only add days nobody expects.
    let added = 0;
    for (const p of list) {
      const plan = planFor(p.product);
      if (plan && (!p.purchasedAt || Date.parse(p.purchasedAt) > Date.now() - plan.days * 86400000) && grantPass(req.user.id, p.store, p.ref, plan.days)) added++;
      if (p.product === REMATCH.product_id && (!p.purchasedAt || Date.parse(p.purchasedAt) > Date.now() - REMATCH.cover_days * 86400000) && grantRematch(req.user.id, p.store, p.ref)) added++;
    }
    return { added, pass: passView(req.user) };
  }));
  // The app reports a failed in-app purchase here, so it shows in the server logs with the store's own error.
  api.post('/family-pass/purchase-error', requireAuth, wrap((req) => {
    const b = req.body || {};
    const f = (k, n = 200) => String(b[k] ?? '').slice(0, n);
    console.error(`In-app purchase failed: user ${req.user.id}${req.user.demo ? ' (demo)' : ''}, stage ${f('stage', 20)}, product ${f('product_id', 60)}, `
      + `${f('platform', 10)} ${f('os_version', 20)}, app ${f('app_version', 20)}, code ${f('code', 20)}: ${f('message', 300)}${b.underlying ? ` (${f('underlying', 300)})` : ''}`);
    return { ok: true };
  }));
  api.post('/revenuecat/webhook', wrap((req) => {
    if (!webhookAuthorized(req.get('authorization'))) throw new HttpError(401, 'Not allowed.');
    const e = req.body?.event || {};
    const u = getUser(Number(e.app_user_id));
    const plan = planFor(e.product_id);
    if (u?.role === 'family' && e.product_id === REMATCH.product_id && e.transaction_id) {
      const ref = String(e.transaction_id);
      if (e.type === 'NON_RENEWING_PURCHASE') grantRematch(u.id, storeName(e.store), ref);
      // A refunded guarantee stops covering; a free pass it already gave stays.
      if (e.type === 'CANCELLATION' || e.type === 'REFUND') db.prepare("UPDATE rematch_guarantees SET refunded_at = datetime('now') WHERE user_id = ? AND source = ? AND ref = ?").run(u.id, storeName(e.store), ref);
      return { received: true };
    }
    if (!u || u.role !== 'family' || !plan || !e.transaction_id) return { received: true };
    const ref = String(e.transaction_id);
    if (e.type === 'NON_RENEWING_PURCHASE') grantPass(u.id, storeName(e.store), ref, plan.days);
    // A refund ends that pass now (or cancels it if it hadn't started); other passes keep their dates.
    if (e.type === 'CANCELLATION' || e.type === 'REFUND') {
      db.prepare("UPDATE passes SET starts_at = MIN(starts_at, datetime('now')), ends_at = MIN(ends_at, datetime('now')) WHERE user_id = ? AND source = ? AND ref = ?").run(u.id, storeName(e.store), ref);
    }
    return { received: true };
  }));

  // ID check (Stripe Identity). Each check costs money, so a person can start only a few a day.
  const ID_CHECKS_PER_DAY = 3;
  const idCheckDone = (userId, sessionId, status, error = null) => {
    db.prepare("UPDATE id_checks SET status = ?, error = ?, updated_at = datetime('now') WHERE session_id = ? AND user_id = ?").run(status, error, sessionId, userId);
    const u = getUser(userId);
    if (status === 'verified' && u && !u.id_verified) {
      db.prepare('UPDATE users SET id_verified = 1 WHERE id = ?').run(userId);
      notify(userId, 'verification', 'Your ID is verified. Your profile now shows the ID verified badge.', {}, '#/profile');
      checkProfileReward(userId);
    }
  };
  const latestIdCheck = (userId) => db.prepare('SELECT * FROM id_checks WHERE user_id = ? ORDER BY created_at DESC, rowid DESC LIMIT 1').get(userId);
  const idCheckView = (u, c) => ({ available: !!identity, verified: !!u.id_verified, status: u.id_verified ? 'verified' : c?.status || 'none', error: c?.error || null });

  api.get('/me/id-check', requireAuth, wrap(async (req) => {
    let c = latestIdCheck(req.user.id);
    // Ask Stripe for news in case its webhook hasn't arrived (or isn't set up).
    if (identity && c && ['requires_input', 'processing'].includes(c.status) && !req.user.id_verified) {
      try { const s = await identity.status(c.session_id); if (s.status !== c.status || s.error !== c.error) idCheckDone(req.user.id, c.session_id, s.status, s.error); } catch (e) { console.error('ID check status failed:', e.message); }
      c = latestIdCheck(req.user.id);
    }
    return idCheckView(getUser(req.user.id), c);
  }));
  api.post('/me/id-check', requireAuth, wrap(async (req) => {
    if (!identity) throw new HttpError(503, "ID check isn't available yet.");
    if (req.user.id_verified) throw new HttpError(409, 'Your ID is already verified.');
    const today = db.prepare("SELECT COUNT(*) n FROM id_checks WHERE user_id = ? AND created_at > datetime('now', '-1 day')").get(req.user.id).n;
    if (today >= ID_CHECKS_PER_DAY) throw new HttpError(429, 'You have started several ID checks today. Try again tomorrow.');
    // The website gets people back to its own Account page; the apps use a page that points back to the app.
    let s;
    try { s = await identity.start(req.user, req.body?.from === 'web' ? `${publicBase()}/#/account` : `${publicBase()}/id-check-done`); }
    catch (e) {
      // Usually Stripe Identity isn't activated on the Stripe account yet; Stripe's reason is in the server log.
      console.error('ID check start failed:', e.message);
      throw new HttpError(503, "The ID check isn't working right now. Please try again later.");
    }
    db.prepare('INSERT INTO id_checks (session_id, user_id, status) VALUES (?,?,?)').run(s.id, req.user.id, s.status || 'requires_input');
    return { url: s.url };
  }));
  const stripeWebhook = (req, res) => {
    const event = verifyWebhook(Buffer.isBuffer(req.body) ? req.body.toString('utf8') : '', req.get('stripe-signature'), process.env.STRIPE_WEBHOOK_SECRET);
    if (!event) return res.status(400).json({ error: 'Bad signature.' });
    const s = event.data?.object;
    if (String(event.type).startsWith('identity.verification_session.') && s?.id) {
      const row = db.prepare('SELECT user_id FROM id_checks WHERE session_id = ?').get(s.id);
      if (row) idCheckDone(row.user_id, s.id, s.status, s.last_error?.code || null);
    }
    if (event.type === 'checkout.session.completed' && s?.id && s.metadata?.product === 'family_pass' && s.payment_status === 'paid') {
      const u = getUser(Number(s.metadata.user_id));
      if (u) fulfilStripe(u.id, s.id, s.metadata.plan);
    }
    // Agency plans: Stripe answers right away, and the agency's plan is updated in the background.
    partners.stripeEvent(event).catch((e) => console.error('Agency billing event failed:', e.message));
    res.json({ received: true });
  };

  api.post('/me/push-token', requireAuth, wrap((req) => {
    const token = String(req.body?.token || '');
    if (!isPushToken(token)) throw bad('That is not a push token.');
    // A phone belongs to whoever signed in last on it.
    db.prepare('INSERT INTO push_tokens (token, user_id) VALUES (?, ?) ON CONFLICT(token) DO UPDATE SET user_id = excluded.user_id').run(token, req.user.id);
    return { ok: true };
  }));

  // ---------- photos ----------
  const setPhotos = (userId, photos) => db.prepare('UPDATE users SET photos = ?, photo_url = ? WHERE id = ?').run(JSON.stringify(photos), photos[0] || null, userId);

  api.post('/me/photos', requireAuth, wrap(async (req, res) => {
    const m = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(String(req.body?.data_url || ''));
    if (!m) throw bad('Upload a JPEG, PNG or WebP image.');
    const buf = Buffer.from(m[2], 'base64');
    if (buf.length > MAX_PHOTO_BYTES) throw bad('Photos must be under 5 MB.');
    // Check magic bytes so the declared type can't lie.
    const sig = buf.subarray(0, 12).toString('hex');
    const real = sig.startsWith('ffd8ff') ? 'image/jpeg' : sig.startsWith('89504e47') ? 'image/png'
      : sig.startsWith('52494646') && sig.slice(16, 24) === '57454250' ? 'image/webp' : null;
    if (!real) throw bad('That file is not a valid image.');
    const keep = (list) => list.filter((p) => storage.owns(p) || p.startsWith('http'));
    if (keep(photosOf(getUser(req.user.id))).length >= MAX_PHOTOS) throw bad(`You can have up to ${MAX_PHOTOS} photos.`);
    const check = moderator ? await moderator(buf, real) : null;
    if (check?.verdict === 'reject') {
      console.log(`Photo rejected for user ${req.user.id}: ${check.category}`);
      throw bad("This photo can't be used on PairMundo. Please choose a different one.");
    }
    if (check?.contact_details && ['aupair', 'family'].includes(req.user.role)) {
      const outcome = contactOffense(req.user, 'photo', [`A photo showing “${check.contact_text || check.note || 'contact details'}”`], 'blocked');
      throw refusal(req.user, outcome, translate(req.user.lang || 'en', PHOTO_REFUSED, { what: String(check.contact_text || '').slice(0, 80) || translate(req.user.lang || 'en', 'contact details') }));
    }
    // Children may appear only with their parents' permission (see the Terms); the app asks, then uploads again.
    if (check?.category === 'child_in_photo' && req.body?.child_permission !== true) {
      throw new HttpError(400, "This photo shows children. Please confirm you are their parent or guardian, or have their parents' permission, to post it.", 'child_permission');
    }
    const url = await storage.save(`${req.user.id}-${randomBytes(8).toString('hex')}.${PHOTO_TYPES[real]}`, buf, real);
    if (check?.verdict === 'review') {
      // Goes live, and admins get a report to look at. Filed by the first admin, since nobody reported it.
      const admin = db.prepare("SELECT id FROM users WHERE role = 'admin' ORDER BY id LIMIT 1").get();
      db.prepare('INSERT INTO reports (reporter_id, target_user_id, reason) VALUES (?,?,?)')
        .run(admin?.id ?? req.user.id, req.user.id, `Automatic photo check (${check.category}): ${check.note} Photo: ${url}`);
    }
    // Checked already, so the admin's contact scan skips it.
    if (check && !check.failed) db.prepare('INSERT OR IGNORE INTO contact_photo_scans (url, user_id, found) VALUES (?,?,0)').run(url, req.user.id);
    // Read the list again after the upload, in case another upload finished meanwhile.
    const photos = [...keep(photosOf(getUser(req.user.id))), url];
    setPhotos(req.user.id, photos);
    checkProfileReward(req.user.id);
    res.status(201);
    return { photos };
  }));

  api.put('/me/photos', requireAuth, wrap((req) => {
    // Reorder or remove: body.photos must be a subset of the current photos.
    const current = photosOf(getUser(req.user.id));
    const next = Array.isArray(req.body?.photos) ? req.body.photos.filter((p, i, a) => current.includes(p) && a.indexOf(p) === i) : null;
    if (!next) throw bad('Send the photo list.');
    for (const p of current.filter((x) => !next.includes(x))) storage.remove(p);
    setPhotos(req.user.id, next);
    return { photos: next };
  }));


  // ---------- contact details (profiles, photos and chat) ----------
  // Members talk through PairMundo, so contact details (phone numbers, emails, links, social or messaging handles)
  // aren't allowed in profiles, photos or chats, and enforcement runs by itself with no admin input (Badji, 2 Dec 2026).
  // - Saving profile text, uploading a photo or sending a chat message, like note, hello or meetup message with contact
  //   details is refused. Chats between two people who confirmed a placement together are exempt.
  // - runContactScan (at start-up, then hourly) checks every profile's text and every photo not checked yet,
  //   replaces what it finds with "[contact removed]" and removes flagged photos.
  // - First offence (refused or found): a warning in the app, by notification and by email, from Badji.
  // - Later offences climb CONTACT_LADDER (Badji, 2 Dec 2026): 2nd a 2-week suspension, 3rd and 4th 4 weeks each,
  //   5th a permanent ban (the account stays suspended, so its email can't sign up again). users.contact_level is the
  //   number of offences so far, contact_level_at when the last one was sanctioned. Suspensions end by themselves.
  //   In the CONTACT_COOLOFF_MIN (15) minutes after a warning or the end of a suspension, two more refusals are free,
  //   so someone fixing their profile isn't sanctioned for one slip.
  // - Admin → Contact details is a log, with Lift (ends a suspension or ban now) and Delete account.
  // Demo and test accounts are only refused, never warned or suspended.
  const CONTACT_LADDER = { 2: 14, 3: 28, 4: 28, 5: 'ban' };
  const CONTACT_COOLOFF_MIN = 15;
  const nextStep = (level) => { const n = CONTACT_LADDER[Math.min(level + 1, 5)]; return n === 'ban' ? 'a permanent ban' : `a ${n / 7}-week suspension`; };
  const CONTACT_REFUSED = "Contact details aren't allowed on PairMundo. Please remove {what} from {field} and save again.";
  const CHAT_HELD = "Your placement is confirmed. Contact details unlock as soon as the agency has finished its part, and we'll let you both know. Please send this again then.";
  const CHAT_REFUSED = "Contact details can't be shared in messages on PairMundo until you have confirmed a placement together. Please remove {what} and send it again.";
  const PHOTO_REFUSED = "This photo shows contact details ({what}). PairMundo profiles can't show phone numbers, emails, links or social media handles. Please choose a different photo.";
  const SUSPENDED_NOW = 'Your account has been suspended for sharing contact details again. Check your email.';
  const admins = () => db.prepare("SELECT id FROM users WHERE role = 'admin'").all();
  const exempt = (u) => !['aupair', 'family'].includes(u.role) || !!u.demo || !!u.test_account;
  const sqlTime = (s) => Date.parse(`${String(s).replace(' ', 'T')}${/Z|[+-]\d\d:?\d\d$/.test(s) ? '' : 'Z'}`);
  const dayName = (d) => d.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });

  const CONTACT_IMAGE = 'keep-it-on-pairmundo.jpg';
  const CONTACT_WARNING_SUBJECT = 'Please keep contact details off PairMundo';
  const contactWarningText = (u, { how, items }) => `Hi ${firstName(u.name) || 'there'},

${how === 'removed' ? 'We found contact details in your PairMundo profile and removed them:' : 'You just tried to share contact details on PairMundo, and we blocked it:'}
${items.map((r) => `• ${r}`).join('\n')}

To keep everyone safe, families and au pairs get to know each other through PairMundo. Profiles, photos and messages can't carry phone numbers, email addresses, links or social media handles. Once you have confirmed a placement together, you can share your details in the chat.

Your profile is still live. Please don't try again: next time, your account will be suspended for 2 weeks, then for 4 weeks, and after that it will be banned for good.

Thanks for understanding,
Badji
PairMundo`;
  const contactMail = (u, subject, text, cta = true) => withMedia({ to: u.email, subject, text },
    { image: CONTACT_IMAGE, alt: 'Chat safely on PairMundo: no phone numbers, emails or social handles in profiles or messages', base: publicBase(), lang: 'en',
      cta: cta ? { label: 'Open PairMundo', link: `${publicBase()}/#/profile` } : null });
  const warningDetail = (s) => { const d = json.parse(s.detail, []); return Array.isArray(d) ? { how: 'removed', items: d } : d; };

  // Warning emails go one at a time, a little apart, like the admin's news emails.
  const warningJob = { running: false, error: null };
  const drainWarnings = async () => {
    if (warningJob.running) return;
    warningJob.running = true; warningJob.error = null;
    try {
      for (;;) {
        const s = db.prepare("SELECT * FROM contact_strikes WHERE kind = 'warning' AND email_status = 'pending' ORDER BY id LIMIT 1").get();
        if (!s) break;
        const u = getUser(s.user_id);
        const set = (v) => db.prepare('UPDATE contact_strikes SET email_status = ? WHERE id = ?').run(v, s.id);
        if (!u?.email_verified) { set('skipped'); continue; }
        try { await mailer(contactMail(u, CONTACT_WARNING_SUBJECT, contactWarningText(u, warningDetail(s)))); set('sent'); }
        catch (e) { set('failed'); warningJob.error = String(e.message).slice(0, 300); console.error('Contact warning email failed:', e.message); break; }
        await new Promise((res) => setTimeout(res, Number(process.env.INVITE_GAP_MS ?? 600)));
      }
    } finally { warningJob.running = false; }
  };
  const warn = (u, source, detail) => {
    db.prepare("INSERT INTO contact_strikes (user_id, kind, source, detail, email_status) VALUES (?, 'warning', ?, ?, 'pending')").run(u.id, source, JSON.stringify(detail));
    // The card at the top of the app, kept out of the admin's "Message users" history.
    const mid = Number(db.prepare('INSERT INTO admin_messages (subject, text, link, image, audience, email, sent) VALUES (?,?,?,?,?,?,?)')
      .run(CONTACT_WARNING_SUBJECT, contactWarningText(u, detail), '#/profile', CONTACT_IMAGE, JSON.stringify({ contact_warning: true, user_id: u.id }), 1, 1).lastInsertRowid);
    db.prepare('INSERT INTO admin_message_recipients (message_id, user_id) VALUES (?,?)').run(mid, u.id);
    notify(u.id, 'moderation', detail.how === 'removed'
      ? 'We removed contact details from your profile. Please read our message: doing it again gets your account suspended.'
      : 'Contact details are not allowed on PairMundo. Please read our message: doing it again gets your account suspended.', {}, '#/profile');
    db.prepare("UPDATE users SET contact_level = 1, contact_level_at = datetime('now') WHERE id = ?").run(u.id);
    drainWarnings();
  };
  /** The sanction for offence number `level` (2 and up): a suspension that ends by itself, or a ban. */
  const sanction = (u, level, items) => {
    const step = CONTACT_LADDER[Math.min(level, 5)];
    const ban = step === 'ban';
    db.prepare(`UPDATE users SET suspended = 1, contact_level = ?, contact_level_at = datetime('now'), contact_suspended_at = datetime('now'),
      contact_suspended_until = ${ban ? 'NULL' : "datetime('now', ?)"} WHERE id = ?`).run(...(ban ? [level, u.id] : [level, `+${step} days`, u.id]));
    db.prepare('DELETE FROM sessions WHERE user_id = ?').run(u.id);
    const until = ban ? null : dayName(new Date(Date.now() + step * 86400000));
    for (const a of admins()) {
      notify(a.id, 'moderation', ban ? "{name}'s account is banned: offence {n} for sharing contact details." : "{name}'s account is suspended until {date}: offence {n} for sharing contact details.",
        { name: u.name, n: level, date: until }, '#/admin/contacts');
    }
    if (u.email_verified) {
      mailer(contactMail(u, ban ? 'Your PairMundo account is banned' : 'Your PairMundo account is suspended', `Hi ${firstName(u.name) || 'there'},

Contact details aren't allowed on PairMundo, and you shared them again:
${items.map((r) => `• ${r}`).join('\n')}

${ban ? 'This was your fifth time, so your account is now banned for good. You can no longer sign in, and this email address can\'t be used for a new account.'
    : `This is offence number ${level}, so your account is suspended until ${until}. You can't sign in or be seen until then; after that it opens again by itself. Next time it will be ${nextStep(level)}.`}

If you think this is a mistake, reply to this email.

Badji
PairMundo`, false)).catch((e) => console.error('Suspension email failed:', e.message));
    }
    return ban ? 'banned' : 'suspended';
  };
  /** Ends a contact-details suspension whose time is up. Returns the user as it is now. */
  const liftIfDue = (u) => {
    if (!u?.suspended || !u.contact_suspended_until || sqlTime(u.contact_suspended_until) > Date.now()) return u;
    db.prepare("UPDATE users SET suspended = 0, contact_suspended_until = NULL, contact_suspended_at = NULL, contact_level_at = datetime('now') WHERE id = ?").run(u.id);
    notify(u.id, 'moderation', 'Your account is open again. Please keep contact details off PairMundo: next time it will be {next}.', { next: nextStep(u.contact_level) }, '#/profile');
    return getUser(u.id);
  };
  const runContactLifts = () => {
    const due = db.prepare("SELECT * FROM users WHERE suspended = 1 AND contact_suspended_until IS NOT NULL AND contact_suspended_until <= datetime('now')").all();
    for (const u of due) liftIfDue(u);
    return due.length;
  };
  /** One offence. The first is a warning; later ones climb the ladder. Returns 'warning' | 'suspended' | 'banned' | 'attempt'. */
  const contactOffense = (user, source, items, how) => {
    const u = liftIfDue(getUser(user.id));
    if (!u) return 'attempt';
    const attempt = () => db.prepare("INSERT INTO contact_strikes (user_id, kind, source, detail) VALUES (?, 'attempt', ?, ?)").run(u.id, source, items.join(' · ').slice(0, 500));
    if (exempt(u)) { attempt(); return 'attempt'; }
    if (!u.contact_level) { warn(u, source, { how, items }); return 'warning'; }
    attempt();
    if (u.suspended) return 'attempt';
    const since = db.prepare("SELECT COUNT(*) n FROM contact_strikes WHERE user_id = ? AND kind = 'attempt' AND created_at >= ?").get(u.id, u.contact_level_at).n;
    if (sqlTime(u.contact_level_at) > Date.now() - CONTACT_COOLOFF_MIN * 60000 && since < 3) return 'attempt';
    return sanction(u, u.contact_level + 1, items);
  };
  const what = (lang, hits) => [...new Set(hits.map((h) => translate(lang, KIND_LABEL[h.kind])))].join(', ') + ` (“${hits[0].match}”)`;
  const refusal = (u, outcome, message) => (['suspended', 'banned'].includes(outcome) ? new HttpError(403, translate(u.lang || 'en', SUSPENDED_NOW), 'suspended') : new HttpError(400, message, 'contact_details'));
  /** Throws if what a member is about to save in their profile has contact details. */
  const refuseContacts = (u, fields) => {
    for (const [field, text] of fields) {
      const hits = findContacts(text);
      if (!hits.length) continue;
      const lang = u.lang || 'en';
      const outcome = contactOffense(u, 'text', [`${PROFILE_TEXT_FIELDS[field] || field}: ${hits.map((h) => h.match).join(', ')}`], 'blocked');
      throw refusal(u, outcome, translate(lang, CONTACT_REFUSED, { what: what(lang, hits), field: `“${translate(lang, PROFILE_TEXT_FIELDS[field] || field)}”` }));
    }
  };
  /** Throws if a message from one member to another (or to a meetup's group chat, other = null) has contact details. */
  const refuseChat = (sender, other, text, where = 'In a message') => {
    if (!text || !['aupair', 'family'].includes(sender.role) || other?.role === 'admin') return;
    if (other && confirmedPlacementBetween(sender.id, other.id)) return;
    const hits = findContacts(text);
    if (!hits.length) return;
    const lang = sender.lang || 'en';
    // Confirmed, but the agency's fee is still being paid: no offence, they just wait a little.
    if (other && heldPlacementBetween(sender.id, other.id)) throw bad(translate(lang, CHAT_HELD));
    // An agency that hides contact details in its space hears about each try, as before.
    const spaces = [agencySpace(sender), other && agencySpace(other)].filter((a) => a?.mask_contacts);
    for (const a of new Map(spaces.map((x) => [x.id, x])).values()) {
      db.prepare("INSERT INTO agency_flags (ambassador_id, user_id, user_name, kind) VALUES (?,?,?,'contact')").run(a.id, sender.id, shortName(sender.name));
    }
    const outcome = contactOffense(sender, 'chat', [`${where}: ${hits.map((h) => h.match).join(', ')}`], 'blocked');
    throw refusal(sender, outcome, translate(lang, CHAT_REFUSED, { what: what(lang, hits) }));
  };
  /** The text a PUT /me body would save, as [field, text] pairs. */
  const contactFieldsOf = (body) => {
    const p = body?.profile || {};
    const out = ['name', 'city'].filter((k) => typeof body?.[k] === 'string').map((k) => [k, body[k]]);
    for (const k of ['bio', 'education', 'goal', 'ideal_family']) if (typeof p[k] === 'string') out.push([k, p[k]]);
    if (Array.isArray(p.certificates)) out.push(['certificates', p.certificates.map((c) => (typeof c?.detail === 'string' ? c.detail : '')).join('\n')]);
    return out;
  };
  const profileRow = (u) => (u.role === 'aupair' ? db.prepare('SELECT * FROM aupair_profiles WHERE user_id = ?').get(u.id)
    : u.role === 'family' ? db.prepare('SELECT * FROM family_profiles WHERE user_id = ?').get(u.id) : null);
  const MEMBERS = "role IN ('aupair', 'family') AND demo = 0 AND test_account = 0 AND suspended = 0";

  /** Replaces contact details in a member's profile text and removes their flagged photos. Returns what was removed. */
  const cleanProfile = (u) => {
    const removed = []; const photos = [];
    tx(db, () => {
      const p = profileRow(u);
      const table = u.role === 'aupair' ? 'aupair_profiles' : 'family_profiles';
      for (const f of scanProfile(u, p)) {
        removed.push(`${f.label}: ${f.hits.map((h) => h.match).join(', ')}`);
        if (f.field === 'name' || f.field === 'city') {
          const v = redactContacts(u[f.field]).replace(/\s*\[contact removed\]\s*/g, ' ').replace(/\s+/g, ' ').trim();
          db.prepare(`UPDATE users SET ${f.field} = ? WHERE id = ?`).run(f.field === 'name' ? v || 'Member' : v || null, u.id);
        } else if (f.field === 'certificates') {
          const certs = json.parse(p.certificates, []).map((c) => (c?.detail ? { ...c, detail: redactContacts(c.detail) } : c));
          db.prepare('UPDATE aupair_profiles SET certificates = ? WHERE user_id = ?').run(JSON.stringify(certs), u.id);
        } else {
          db.prepare(`UPDATE ${table} SET ${f.field} = ? WHERE user_id = ?`).run(redactContacts(p[f.field]), u.id);
        }
      }
      const flagged = db.prepare("SELECT * FROM contact_photo_scans WHERE user_id = ? AND found = 1 AND status = 'open'").all(u.id);
      if (flagged.length) {
        const current = photosOf(getUser(u.id));
        const gone = new Set(flagged.map((f) => f.url));
        setPhotos(u.id, current.filter((x) => !gone.has(x)));
        for (const f of flagged) {
          db.prepare("UPDATE contact_photo_scans SET status = 'removed' WHERE url = ?").run(f.url);
          if (current.includes(f.url)) { photos.push(f.url); removed.push(`A photo${f.note ? ` showing “${f.note}”` : ''}`); }
        }
      }
    });
    for (const url of photos) storage.remove(url);
    return { removed, photo: photos.length > 0 };
  };

  // Every member's photo not checked yet goes through the photo check, one at a time (needs ANTHROPIC_API_KEY).
  const photoScan = { running: false, done: 0, total: 0, found: 0, failed: 0, error: null, started_at: null, finished_at: null };
  const runPhotoScan = async () => {
    if (photoScan.running || !moderator) return;
    const todo = db.prepare(`SELECT id, photos, photo_url FROM users WHERE ${MEMBERS}`).all()
      .flatMap((u) => photosOf(u).filter((p) => storage.owns(p)).map((url) => ({ user_id: u.id, url })))
      .filter((p) => !db.prepare('SELECT 1 FROM contact_photo_scans WHERE url = ?').get(p.url));
    Object.assign(photoScan, { running: true, done: 0, total: todo.length, found: 0, failed: 0, error: null, started_at: new Date().toISOString(), finished_at: null });
    try {
      for (const p of todo) {
        try {
          const { buf, type } = await storage.read(p.url);
          const check = await moderator(buf, type);
          if (check.failed) { photoScan.failed++; photoScan.error = 'The photo check failed for some photos; they are tried again next hour.'; continue; }
          const found = check.contact_details ? 1 : 0;
          db.prepare('INSERT OR REPLACE INTO contact_photo_scans (url, user_id, found, note) VALUES (?,?,?,?)')
            .run(p.url, p.user_id, found, found ? String(check.contact_text || check.note || '').slice(0, 300) : null);
          photoScan.found += found;
        } catch (e) { photoScan.failed++; photoScan.error = String(e.message).slice(0, 200); }
        finally { photoScan.done++; }
      }
    } finally { photoScan.running = false; photoScan.finished_at = new Date().toISOString(); }
  };
  /** The automatic scan: profile text, then photos; cleans what it finds and warns (or suspends) each member once. */
  const lastScan = { at: null, cleaned: 0, warned: 0, suspended: 0, running: false };
  const runContactScan = async () => {
    if (lastScan.running) return lastScan;
    lastScan.running = true;
    try {
      await runPhotoScan();
      const flaggedPhotos = new Set(db.prepare("SELECT DISTINCT user_id FROM contact_photo_scans WHERE found = 1 AND status = 'open'").all().map((r) => r.user_id));
      let cleaned = 0; let warned = 0; let suspended = 0;
      for (const u of db.prepare(`SELECT * FROM users WHERE ${MEMBERS}`).all()) {
        if (!flaggedPhotos.has(u.id) && !scanProfile(u, profileRow(u)).length) continue;
        const { removed, photo } = cleanProfile(u);
        if (!removed.length) continue;
        cleaned++;
        const outcome = contactOffense(u, photo ? 'photo' : 'text', removed, 'removed');
        if (outcome === 'warning') warned++; else if (['suspended', 'banned'].includes(outcome)) suspended++;
      }
      Object.assign(lastScan, { at: new Date().toISOString(), cleaned, warned, suspended });
      if (cleaned) console.log(`Contact scan: cleaned ${cleaned} profiles, warned ${warned}, suspended ${suspended}.`);
    } finally { lastScan.running = false; }
    return lastScan;
  };
  const deleteForContacts = async (u) => {
    deleteAccount(u);
    console.log(`Deleted account ${u.id} (contact details).`);
  };
  app.runContactScan = runContactScan;
  app.runContactLifts = runContactLifts;

  // The admin's log, with overrides.
  const memberView = (u) => ({ id: u.id, name: u.name, role: u.role, country: u.country, email: u.email });
  api.get('/admin/contacts', requireRole('admin'), wrap(() => ({
    auto: { photo_check: !!moderator, ladder: CONTACT_LADDER, last_scan: { ...lastScan }, photo_scan: { ...photoScan } },
    suspended: db.prepare('SELECT * FROM users WHERE suspended = 1 AND contact_suspended_at IS NOT NULL ORDER BY contact_suspended_at DESC').all()
      .map((u) => ({ user: memberView(u), level: u.contact_level, suspended_at: u.contact_suspended_at, until: u.contact_suspended_until, banned: !u.contact_suspended_until,
        attempts: db.prepare("SELECT source, detail, created_at FROM contact_strikes WHERE user_id = ? AND kind = 'attempt' ORDER BY id DESC LIMIT 5").all(u.id) })),
    warned: db.prepare(`SELECT s.created_at, s.source, s.email_status, s.detail, u.id, u.name, u.role, u.country FROM contact_strikes s JOIN users u ON u.id = s.user_id
        WHERE s.kind = 'warning' ORDER BY s.id DESC LIMIT 100`).all().map((w) => ({ ...w, detail: warningDetail(w) })),
    attempts: db.prepare(`SELECT s.created_at, s.source, s.detail, u.id, u.name, u.role FROM contact_strikes s JOIN users u ON u.id = s.user_id
        WHERE s.kind = 'attempt' ORDER BY s.id DESC LIMIT 100`).all(),
    email_job: { ...warningJob },
  })));
  api.post('/admin/contacts/scan', requireRole('admin'), wrap(async () => runContactScan()));
  api.post('/admin/contacts/emails/resume', requireRole('admin'), wrap(() => { drainWarnings(); return { ok: true }; }));
  // Ends a suspension or ban for contact details now. Their offences stay counted, so the next one climbs the ladder.
  api.post('/admin/contacts/:id/restore', requireRole('admin'), wrap((req) => {
    const u = getUser(req.params.id);
    if (!u?.contact_suspended_at) throw notFound();
    db.prepare("UPDATE users SET suspended = 0, contact_suspended_at = NULL, contact_suspended_until = NULL, contact_level_at = datetime('now') WHERE id = ?").run(u.id);
    return { ok: true };
  }));
  api.post('/admin/contacts/:id/delete', requireRole('admin'), wrap(async (req) => {
    const u = getUser(req.params.id);
    if (!u?.contact_suspended_at) throw notFound();
    if (req.body?.confirm !== true) throw bad('Confirm the deletion.');
    await deleteForContacts(u);
    return { ok: true, deleted: u.name };
  }));

  // ---------- favorites ----------
  api.get('/favorites', requireAuth, wrap((req) => ({
    results: db.prepare('SELECT u.* FROM favorites f JOIN users u ON u.id = f.target_id WHERE f.user_id = ? ORDER BY f.created_at DESC')
      .all(req.user.id).map((u) => ({ user: publicUser(u, req.user), rating: ratingSummary(u.id) })),
  })));
  api.post('/favorites/:id', requireAuth, wrap((req) => {
    const t = getUser(req.params.id);
    if (!t || t.id === req.user.id) throw notFound();
    db.prepare('INSERT OR IGNORE INTO favorites (user_id, target_id) VALUES (?, ?)').run(req.user.id, t.id);
    return { ok: true };
  }));
  api.delete('/favorites/:id', requireAuth, wrap((req) => {
    db.prepare('DELETE FROM favorites WHERE user_id = ? AND target_id = ?').run(req.user.id, Number(req.params.id));
    return { ok: true };
  }));

  // ---------- match requests ----------
  api.post('/requests', requireRole('aupair', 'family'), wrap((req, res) => {
    const to = getUser(req.body?.to_user);
    if (!to || to.suspended || to.role === req.user.role || to.role === 'admin') throw bad('You can only contact the other side (au pair ↔ host family).');
    if (blockedBetween(req.user.id, to.id) || closedApart(req.user, to)) throw notFound('Profile not found.');
    mustBeReady(req.user);
    mustBeApproved(req.user);
    const open = db.prepare(`SELECT id FROM match_requests WHERE status IN ('pending','accepted')
        AND ((from_user = ? AND to_user = ?) OR (from_user = ? AND to_user = ?))`).get(req.user.id, to.id, to.id, req.user.id);
    if (open) throw new HttpError(409, 'You already have an open request with this person.');
    refuseChat(req.user, to, str(req.body?.message, 2000), 'In a match request');
    const r = db.prepare('INSERT INTO match_requests (from_user, to_user, message) VALUES (?, ?, ?)')
      .run(req.user.id, to.id, agencySafeText(req.user, to, str(req.body?.message, 2000)));
    notify(to.id, 'request', '{name} is interested in matching with you.', { name: shortName(req.user.name) }, '#/requests');
    journeyStep(() => journey.requested({ from_user: req.user.id, to_user: to.id }));
    res.status(201);
    return { id: Number(r.lastInsertRowid) };
  }));

  api.get('/requests', requireAuth, wrap((req) => {
    const rows = db.prepare(`SELECT r.*, fu.name from_name, fu.role from_role, fu.country from_country, fu.photo_url from_photo,
          tu.name to_name, tu.role to_role, tu.country to_country, tu.photo_url to_photo
        FROM match_requests r JOIN users fu ON fu.id = r.from_user JOIN users tu ON tu.id = r.to_user
        WHERE r.from_user = ? OR r.to_user = ? ORDER BY r.created_at DESC`).all(req.user.id, req.user.id)
      .map((r) => (r.from_user === req.user.id ? { ...r, to_name: shortName(r.to_name) } : { ...r, from_name: shortName(r.from_name) }));
    return {
      // Pending likes stay hidden without the Family Pass, as on the Likes screen.
      incoming: rows.filter((r) => r.to_user === req.user.id && !(r.status === 'pending' && needsPass(req.user))),
      outgoing: rows.filter((r) => r.from_user === req.user.id),
    };
  }));

  api.post('/requests/:id/respond', requireAuth, wrap((req) => {
    const r = db.prepare('SELECT * FROM match_requests WHERE id = ?').get(Number(req.params.id));
    if (!r) throw notFound();
    const action = req.body?.action;
    const me = req.user.id;
    if (r.status !== 'pending') throw bad('This request was already answered.');
    if (action === 'withdraw') {
      if (r.from_user !== me) throw forbidden();
      db.prepare("UPDATE match_requests SET status = 'withdrawn', responded_at = datetime('now') WHERE id = ?").run(r.id);
    } else if (action === 'accept' || action === 'decline') {
      if (r.to_user !== me) throw forbidden();
      if (action === 'accept') mustBeReady(req.user);
      const status = action === 'accept' ? 'accepted' : 'declined';
      if (status === 'accepted') acceptRequest(r, 'request');
      else db.prepare("UPDATE match_requests SET status = 'declined', responded_at = datetime('now') WHERE id = ?").run(r.id);
      db.prepare('INSERT OR REPLACE INTO swipes (user_id, target_id, direction) VALUES (?,?,?)').run(me, r.from_user, status === 'accepted' ? 'like' : 'pass');
      if (status === 'accepted') notify(r.from_user, 'match', "It's a match! {name} liked you back.", { name: shortName(req.user.name) }, '#/matches');
      if (status === 'accepted') journeyStep(() => journey.matched(r.from_user, r.to_user));
    } else throw bad('Unknown action.');
    return { ok: true };
  }));

  // ---------- messaging ----------
  api.get('/conversations', requireAuth, wrap((req) => {
    const me = req.user.id;
    return {
      conversations: db.prepare(`SELECT c.id, CASE WHEN c.user_a = ? THEN c.user_b ELSE c.user_a END other_id,
            (SELECT body FROM messages WHERE conversation_id = c.id ORDER BY id DESC LIMIT 1) last_body,
            (SELECT created_at FROM messages WHERE conversation_id = c.id ORDER BY id DESC LIMIT 1) last_at,
            (SELECT COUNT(*) FROM messages WHERE conversation_id = c.id AND sender_id != ? AND read_at IS NULL) unread
          FROM conversations c WHERE c.user_a = ? OR c.user_b = ? ORDER BY COALESCE(last_at, c.created_at) DESC`)
        .all(me, me, me, me).filter((c) => !blockedBetween(me, c.other_id)).map((c) => ({ ...c, other: publicUser(getUser(c.other_id), req.user) })),
    };
  }));

  api.post('/conversations', requireAuth, wrap((req) => {
    const other = getUser(req.body?.user_id);
    if (!other || other.id === req.user.id || blockedBetween(req.user.id, other.id)) throw notFound();
    mustBeVerified(req.user);
    // Safety: messaging opens only after a match request is accepted (admins can always reach users).
    if (req.user.role !== 'admin' && other.role !== 'admin' && !acceptedRequestBetween(req.user.id, other.id)) {
      throw forbidden('Send a match request first; messaging opens once it is accepted.');
    }
    return { id: conversationFor(req.user.id, other.id, true).id };
  }));

  const myConversation = (req) => {
    const c = db.prepare('SELECT * FROM conversations WHERE id = ?').get(Number(req.params.id));
    if (!c || (c.user_a !== req.user.id && c.user_b !== req.user.id)) throw notFound();
    if (blockedBetween(c.user_a, c.user_b)) throw notFound();
    return c;
  };

  api.get('/conversations/:id/messages', requireAuth, wrap((req) => {
    const c = myConversation(req);
    const after = Number(req.query.after) || 0;
    db.prepare("UPDATE messages SET read_at = datetime('now') WHERE conversation_id = ? AND sender_id != ? AND read_at IS NULL").run(c.id, req.user.id);
    const otherId = c.user_a === req.user.id ? c.user_b : c.user_a;
    return {
      other: publicUser(getUser(otherId), req.user),
      messages: db.prepare(`SELECT ${MSG_COLS} FROM messages WHERE conversation_id = ? AND id > ? ORDER BY id`).all(c.id, after),
    };
  }));

  api.post('/conversations/:id/messages', requireAuth, wrap((req, res) => {
    const c = myConversation(req);
    mustBeVerified(req.user);
    const other = getUser(c.user_a === req.user.id ? c.user_b : c.user_a);
    // The Family Pass is for messaging au pairs; families who met through Nearby chat with each other for free.
    if (other?.role !== req.user.role) mustHavePass(req.user);
    const raw = str(req.body?.body, 4000);
    if (!raw) throw bad('Message is empty.');
    refuseChat(req.user, other, raw);
    const body = agencySafeText(req.user, other, raw);
    const r = db.prepare('INSERT INTO messages (conversation_id, sender_id, body) VALUES (?,?,?)').run(c.id, req.user.id, body);
    push(c.user_a === req.user.id ? c.user_b : c.user_a, body.length > 140 ? `${body.slice(0, 139)}…` : body, `#/messages/${c.id}`, shortName(req.user.name));
    res.status(201);
    return db.prepare(`SELECT ${MSG_COLS} FROM messages WHERE id = ?`).get(Number(r.lastInsertRowid));
  }));

  // ---------- video calls ----------
  // Starting a call posts a call message in the chat; both people join from it while it is open.
  const openCall = (c) => db.prepare(`SELECT ${MSG_COLS} FROM messages WHERE conversation_id = ? AND call_url IS NOT NULL
    AND created_at > datetime('now', ?) ORDER BY id DESC LIMIT 1`).get(c.id, `-${CALL_HOURS} hours`);
  api.post('/conversations/:id/calls', requireAuth, wrap(async (req, res) => {
    const c = myConversation(req);
    mustBeVerified(req.user);
    mustHavePass(req.user);
    const existing = openCall(c);
    if (existing) return existing;
    const url = await video.createRoom();
    const r = db.prepare('INSERT INTO messages (conversation_id, sender_id, body, call_url) VALUES (?,?,?,?)').run(c.id, req.user.id, '📹 Video call', url);
    const other = getUser(c.user_a === req.user.id ? c.user_b : c.user_a);
    push(other.id, translate(other.lang, '{name} started a video call. Tap to join.', { name: shortName(req.user.name) }), `#/messages/${c.id}`, shortName(req.user.name));
    res.status(201);
    return db.prepare(`SELECT ${MSG_COLS} FROM messages WHERE id = ?`).get(Number(r.lastInsertRowid));
  }));
  api.post('/conversations/:id/calls/:messageId/join', requireAuth, wrap(async (req) => {
    const c = myConversation(req);
    const m = db.prepare('SELECT * FROM messages WHERE id = ? AND conversation_id = ? AND call_url IS NOT NULL').get(Number(req.params.messageId), c.id);
    if (!m) throw notFound();
    if (openCall(c)?.id !== m.id) throw new HttpError(410, 'This call has ended. Start a new one.');
    const url = await video.joinUrl(m.call_url, shortName(req.user.name));
    // Private Daily rooms open inside the phone app. Jitsi rooms open in the browser, since Jitsi's sign-in doesn't work inside an app.
    return { url, in_app: /^https:\/\/[^/]+\.daily\.co\//.test(url) };
  }));

  // ---------- programs & compliance ----------
  api.get('/programs', wrap(() => ({
    programs: db.prepare('SELECT * FROM country_programs ORDER BY name').all()
      .map((p) => ({ ...p, family_obligations: json.parse(p.family_obligations) })),
    review_criteria: REVIEW_CRITERIA,
  })));
  api.get('/programs/:code', wrap((req) => {
    const p = getProgram(String(req.params.code).toUpperCase());
    if (!p) throw notFound('No program on file for this country.');
    return p;
  }));
  api.put('/programs/:code', requireRole('admin'), wrap((req) => {
    const code = String(req.params.code).toUpperCase();
    const b = req.body || {};
    const fields = ['name', 'currency', 'visa', 'min_age', 'max_age', 'max_weekly_hours', 'max_daily_hours', 'min_pocket_money',
      'pocket_money_note', 'min_months', 'max_months', 'agency_required', 'notes', 'official_source', 'status', 'status_note', 'eu_eea_only'];
    if ('status' in b && !['open', 'paused', 'closed'].includes(b.status)) throw bad('Status must be open, paused or closed.');
    if (!getProgram(code)) {
      if (!b.name || !b.currency || !b.visa || b.min_age == null || b.max_age == null || b.max_weekly_hours == null) throw bad('New programs need name, currency, visa, ages and max weekly hours.');
      db.prepare('INSERT INTO country_programs (code, name, currency, visa, min_age, max_age, max_weekly_hours) VALUES (?,?,?,?,?,?,?)')
        .run(code, b.name, b.currency, b.visa, b.min_age, b.max_age, b.max_weekly_hours);
    }
    const sets = fields.filter((k) => k in b);
    const vals = sets.map((k) => sql(b[k] === '' ? null : b[k]));
    if ('family_obligations' in b) { sets.push('family_obligations'); vals.push(json.str(b.family_obligations)); }
    sets.push('last_reviewed', 'admin_edited'); vals.push(new Date().toISOString().slice(0, 7), 1);
    db.prepare(`UPDATE country_programs SET ${sets.map((k) => `${k} = ?`).join(', ')} WHERE code = ?`).run(...vals, code);
    return getProgram(code);
  }));

  // ---------- placements ----------
  const placementParties = (other, me) => {
    if (!other || other.role === me.role || other.role === 'admin') throw bad('A placement is between one au pair and one host family.');
    return me.role === 'aupair' ? { ap: me, fam: other } : { ap: other, fam: me };
  };

  api.post('/compliance/check', requireAuth, wrap((req) => {
    const b = req.body || {};
    const other = getUser(b.other_user_id);
    const { ap, fam } = placementParties(other, req.user);
    const apProfile = getProfile(ap);
    return checkCompliance(getProgram(fam.country), { ...b, birth_date: apProfile?.birth_date, nationality: apProfile?.nationality }, req.user.lang);
  }));

  // The matching journey (journey.js): emails and reminders at every step, for both sides, their agencies and the admins.
  const journey = createJourney({ db, notify, mailer: (m) => mailer(m), translate, publicBase: () => publicBase(), getUser, shortName, getProgram, needsPass: (u) => needsPass(u) });
  /** A journey step never fails the request it follows. */
  const journeyStep = (fn) => { try { fn(); } catch (e) { console.error('Journey step failed:', e.message); } };
  app.sendJourneyReminders = () => journey.sendReminders();

  api.post('/placements', requireRole('aupair', 'family'), wrap((req, res) => {
    const b = req.body || {};
    const other = getUser(b.other_user_id);
    const { ap, fam } = placementParties(other, req.user);
    mustBeVerified(req.user);
    if (blockedBetween(ap.id, fam.id)) throw notFound();
    if (!acceptedRequestBetween(ap.id, fam.id)) throw forbidden('You need an accepted match request before proposing a placement.');
    if (!isDate(b.start_date) || !isDate(b.end_date)) throw bad('Start and end dates are required (YYYY-MM-DD).');
    const weekly = Number(b.weekly_hours); const money = Number(b.pocket_money);
    if (!(weekly > 0) || !(money >= 0)) throw bad('Weekly hours and pocket money are required.');
    const open = db.prepare(`SELECT 1 FROM placements WHERE aupair_id = ? AND family_id = ? AND status IN ('proposed','confirmed','active')`).get(ap.id, fam.id);
    if (open) throw new HttpError(409, 'There is already an open placement between you.');
    const program = getProgram(fam.country);
    const compliance = checkCompliance(program, { birth_date: getProfile(ap)?.birth_date, nationality: getProfile(ap)?.nationality, start_date: b.start_date, end_date: b.end_date, weekly_hours: weekly, pocket_money: money }, req.user.lang);
    if (!compliance.ok) { res.status(422); return { error: 'This placement breaks the country program rules.', compliance }; }
    const id = tx(db, () => {
      const r = db.prepare(`INSERT INTO placements (aupair_id, family_id, country, start_date, end_date, weekly_hours, pocket_money,
          aupair_confirmed, family_confirmed, created_by) VALUES (?,?,?,?,?,?,?,?,?,?)`)
        .run(ap.id, fam.id, fam.country || '', b.start_date, b.end_date, weekly, money,
          req.user.role === 'aupair' ? 1 : 0, req.user.role === 'family' ? 1 : 0, req.user.id);
      const pid = Number(r.lastInsertRowid);
      const ins = db.prepare('INSERT INTO placement_tasks (placement_id, title, owner, due_date, sort, link) VALUES (?,?,?,?,?,?)');
      placementTaskList(program, getProfile(ap)?.nationality, b.start_date, b.end_date).forEach((t, i) => ins.run(pid, t.title, t.owner, t.due_date, i, t.link));
      return pid;
    });
    notify(other.id, 'placement', '{name} proposed a placement. Review and confirm it.', { name: shortName(req.user.name) }, `#/placements/${id}`);
    journeyStep(() => journey.proposed(db.prepare('SELECT * FROM placements WHERE id = ?').get(id), req.user));
    res.status(201);
    return { id, compliance };
  }));

  const loadPlacement = (req) => {
    const p = db.prepare('SELECT * FROM placements WHERE id = ?').get(Number(req.params.id));
    if (!p || (req.user.role !== 'admin' && p.aupair_id !== req.user.id && p.family_id !== req.user.id)) throw notFound();
    return p;
  };
  const rematchCover = (placementId) => {
    const g = db.prepare('SELECT claimed_at FROM rematch_guarantees WHERE placement_id = ? AND refunded_at IS NULL').get(placementId);
    return { covered: !!g, claimed: !!g?.claimed_at };
  };
  const placementView = (p, me) => {
    const ap = getUser(p.aupair_id); const fam = getUser(p.family_id);
    const program = getProgram(p.country);
    const myReview = db.prepare('SELECT * FROM reviews WHERE placement_id = ? AND reviewer_id = ?').get(p.id, me.id);
    return {
      ...p,
      aupair: publicUser(ap, me), family: publicUser(fam, me),
      program: program ? { code: program.code, name: program.name, currency: program.currency, visa: program.visa } : null,
      compliance: checkCompliance(program, { ...p, birth_date: getProfile(ap)?.birth_date, nationality: getProfile(ap)?.nationality }, me.lang),
      tasks: withOffers(db.prepare('SELECT * FROM placement_tasks WHERE placement_id = ? ORDER BY sort').all(p.id), p.country, me.role),
      agreement: agreementStatus(p),
      // How many of the family's visa documents are ready, once the placement is confirmed.
      documents: AGREEMENT_OPEN.includes(p.status) ? {
        done: db.prepare('SELECT COUNT(*) n FROM placement_documents WHERE placement_id = ?').get(p.id).n,
        total: familyDocuments(program, getProfile(ap)?.nationality).length } : null,
      my_review: myReview ? { ...myReview, criteria: json.parse(myReview.criteria, {}) } : null,
      can_review: me.role !== 'admin' && ['active', 'completed'].includes(p.status) && !myReview,
      review_criteria: REVIEW_CRITERIA[me.id === p.aupair_id ? 'family' : 'aupair'],
      // Only the family sees whether their Rematch Guarantee covers this placement.
      rematch: me.id === p.family_id ? rematchCover(p.id) : null,
      // Confirmed, waiting for the agency's fee before contact details unlock.
      contacts_locked: p.status === 'confirmed' && !!p.fee_hold,
      // Where the placement is and what this person does next (guide.js).
      journey: [p.aupair_id, p.family_id].includes(me.id) ? journeyFor(p, me, me.lang || 'en') : null,
    };
  };
  /** The step-by-step view of a placement for one of its two people. */
  const journeyFor = (p, me, lang) => {
    const side = me.id === p.aupair_id ? 'aupair' : 'family';
    const other = getUser(side === 'aupair' ? p.family_id : p.aupair_id);
    const program = getProgram(p.country);
    return placementJourney(p, { side, other: shortName(other?.name), lang, agreement: agreementStatus(p),
      documents: AGREEMENT_OPEN.includes(p.status) ? { done: db.prepare('SELECT COUNT(*) n FROM placement_documents WHERE placement_id = ?').get(p.id).n,
        total: familyDocuments(program, getProfile(getUser(p.aupair_id))?.nationality).length } : null,
      tasks: db.prepare('SELECT owner, due_date, done FROM placement_tasks WHERE placement_id = ?').all(p.id),
      my_review: db.prepare('SELECT 1 FROM reviews WHERE placement_id = ? AND reviewer_id = ?').get(p.id, me.id) });
  };

  // ---------- partner offers ----------
  const offerRow = (o) => ({ ...o, countries: json.parse(o.countries, []), active: !!o.active });
  /** Adds the active partner offers for each checklist step, matched by step, host country and who is looking. */
  const withOffers = (tasks, country, role) => {
    const offers = db.prepare('SELECT * FROM partner_offers WHERE active = 1 ORDER BY id').all().map(offerRow)
      .filter((o) => (!o.countries.length || o.countries.includes(country)) && (role === 'admin' || o.audience === 'both' || o.audience === role));
    return tasks.map((t) => {
      const slot = taskSlot(t.title);
      return { ...t, offers: slot ? offers.filter((o) => o.slot === slot).map(({ id, name, blurb, lead_email }) => ({ id, name, blurb, referral: !!lead_email })) : [] };
    });
  };
  /** Partner agencies that take referrals for a host country, e.g. J-1 sponsors for the US. */
  const referralAgencies = (country, role) => db.prepare("SELECT * FROM partner_offers WHERE active = 1 AND slot = 'sponsor' AND lead_email IS NOT NULL ORDER BY id").all()
    .map(offerRow).filter((o) => (!o.countries.length || o.countries.includes(country)) && (o.audience === 'both' || o.audience === role))
    .map(({ id, name, blurb }) => ({ id, name, blurb, referral: true }));
  const cleanOffer = (b, old = {}) => {
    const o = { ...old, ...b };
    const name = str(o.name, 80); const url = str(o.url, 1000); const slot = o.slot;
    if (!name) throw bad('Name is required.');
    if (!url || !/^https:\/\/[^\s]+$/.test(url)) throw bad('The link must start with https://');
    if (!(slot in PARTNER_SLOTS)) throw bad('Choose a checklist step.');
    const audience = ['aupair', 'family', 'both'].includes(o.audience) ? o.audience : 'both';
    const countries = (Array.isArray(o.countries) ? o.countries : String(o.countries || '').split(','))
      .map((c) => String(c).trim().toUpperCase()).filter((c) => /^[A-Z]{2}$/.test(c));
    const lead = str(o.lead_email, 254) || null;
    if (lead && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(lead)) throw bad('Enter a valid email.');
    return [name, slot, url, str(o.blurb, 200) || null, json.str([...new Set(countries)]), audience, o.active === false || o.active === 0 ? 0 : 1, lead];
  };
  // People leave through this link, so every click is counted. Works without signing in (the phone app opens it in the browser).
  api.get('/partner-offers/:id/go', wrap((req, res) => {
    const o = db.prepare('SELECT * FROM partner_offers WHERE id = ? AND active = 1').get(Number(req.params.id));
    if (!o) throw notFound();
    db.prepare('INSERT INTO partner_clicks (offer_id, user_id) VALUES (?, ?)').run(o.id, req.user?.id ?? null);
    res.redirect(302, o.url);
  }));
  // Public list for the "Our partners" page: who we work with, never the links' tracking codes.
  api.get('/partners', wrap(() => ({
    partners: db.prepare('SELECT name, slot, blurb FROM partner_offers WHERE active = 1 GROUP BY name, slot ORDER BY slot, name').all(),
  })));
  api.get('/admin/partner-offers', requireRole('admin'), wrap(() => ({
    slots: Object.keys(PARTNER_SLOTS),
    offers: db.prepare(`SELECT o.*,
        (SELECT COUNT(*) FROM partner_clicks c WHERE c.offer_id = o.id) clicks,
        (SELECT COUNT(*) FROM partner_clicks c WHERE c.offer_id = o.id AND c.created_at >= datetime('now', 'start of month')) clicks_this_month
      FROM partner_offers o ORDER BY o.active DESC, o.slot, o.name`).all().map(offerRow),
  })));
  api.post('/admin/partner-offers', requireRole('admin'), wrap((req) => {
    const r = db.prepare('INSERT INTO partner_offers (name, slot, url, blurb, countries, audience, active, lead_email) VALUES (?,?,?,?,?,?,?,?)').run(...cleanOffer(req.body || {}));
    return offerRow(db.prepare('SELECT * FROM partner_offers WHERE id = ?').get(r.lastInsertRowid));
  }));
  api.put('/admin/partner-offers/:id', requireRole('admin'), wrap((req) => {
    const old = db.prepare('SELECT * FROM partner_offers WHERE id = ?').get(Number(req.params.id));
    if (!old) throw notFound();
    db.prepare('UPDATE partner_offers SET name = ?, slot = ?, url = ?, blurb = ?, countries = ?, audience = ?, active = ?, lead_email = ? WHERE id = ?')
      .run(...cleanOffer(req.body || {}, offerRow(old)), old.id);
    return offerRow(db.prepare('SELECT * FROM partner_offers WHERE id = ?').get(old.id));
  }));
  api.delete('/admin/partner-offers/:id', requireRole('admin'), wrap((req) => {
    db.prepare('DELETE FROM partner_offers WHERE id = ?').run(Number(req.params.id));
    return { ok: true };
  }));

  // ---------- partner agency referrals ----------
  // "Get help from a partner agency": with the person's consent, their details go to the agency with a referral code.
  // The referral counts as started when a placement of theirs on PairMundo starts, or when the agency reports it.
  api.post('/partner-offers/:id/refer', requireRole('aupair', 'family'), wrap((req, res) => {
    const o = db.prepare('SELECT * FROM partner_offers WHERE id = ? AND active = 1 AND lead_email IS NOT NULL').get(Number(req.params.id));
    if (!o) throw notFound();
    if (req.body?.consent !== true) throw bad('Agree to share your details with the agency first.');
    const me = req.user;
    // One referral per person and agency for 12 months.
    const old = db.prepare("SELECT * FROM agency_referrals WHERE user_id = ? AND offer_id = ? AND created_at >= datetime('now', '-12 months')").get(me.id, o.id);
    if (old) return { code: old.code, agency: o.name, already: true };
    const placement = req.body?.placement_id ? db.prepare('SELECT * FROM placements WHERE id = ? AND (aupair_id = ? OR family_id = ?)').get(Number(req.body.placement_id), me.id, me.id) : null;
    const hostCountry = placement?.country || (me.role === 'family' ? me.country : json.parse(o.countries, [])[0]) || null;
    const code = `PM-${randomBytes(4).toString('hex').toUpperCase()}`;
    db.prepare('INSERT INTO agency_referrals (offer_id, agency, user_id, host_country, code) VALUES (?,?,?,?,?)').run(o.id, o.name, me.id, hostCountry, code);
    const profile = getProfile(me);
    const lead = { agency: o.name, code, name: me.name, email: me.email, role: me.role, lives_in: me.country ? countryName('en-GB', me.country, me.country) : '',
      nationality: profile?.nationality ? countryName('en-GB', profile.nationality, profile.nationality) : '',
      host_country: hostCountry ? countryName('en-GB', hostCountry, hostCountry) : '',
      dates: placement ? `${placement.start_date} to ${placement.end_date}` : profile?.start_date || profile?.available_from || '' };
    Promise.resolve(mailer({ to: o.lead_email, ...agencyLeadEmail(lead) })).catch((e) => console.error('Email failed:', e.message));
    res.status(201);
    return { code, agency: o.name };
  }));
  api.get('/admin/referrals', requireRole('admin'), wrap(() => ({
    statuses: REFERRAL_STATUSES,
    referrals: db.prepare(`SELECT r.*, u.name user_name, u.email user_email, u.role user_role FROM agency_referrals r
      LEFT JOIN users u ON u.id = r.user_id ORDER BY r.id DESC`).all(),
  })));
  api.put('/admin/referrals/:id', requireRole('admin'), wrap((req) => {
    const status = req.body?.status;
    if (!REFERRAL_STATUSES.includes(status)) throw bad('Choose a status.');
    const r = db.prepare(`UPDATE agency_referrals SET status = ?, started_at = CASE WHEN ? = 'started' THEN COALESCE(started_at, datetime('now')) ELSE NULL END
      WHERE id = ?`).run(status, status, Number(req.params.id));
    if (!r.changes) throw notFound();
    return db.prepare('SELECT * FROM agency_referrals WHERE id = ?').get(Number(req.params.id));
  }));

  // ---------- au pair agreement ----------
  const AGREEMENT_OPEN = ['confirmed', 'active', 'completed'];
  const agreementRow = (p) => db.prepare('SELECT * FROM placement_agreements WHERE placement_id = ?').get(p.id);
  const agreementStatus = (p) => {
    if (!AGREEMENT_OPEN.includes(p.status)) return null;
    const a = agreementRow(p);
    return { aupair_signed_at: a?.aupair_signed_at || null, family_signed_at: a?.family_signed_at || null };
  };
  const agreementView = (p, me, lang) => {
    const a = agreementRow(p);
    const terms = { ...defaultTerms(p.country), ...json.parse(a?.terms, {}) };
    const ap = getUser(p.aupair_id); const fam = getUser(p.family_id);
    const program = getProgram(p.country);
    const nat = getProfile(ap)?.nationality;
    const signed = (side) => (a?.[`${side}_signed_at`] ? { name: a[`${side}_signed_name`], at: a[`${side}_signed_at`] } : null);
    return {
      placement_id: p.id, status: p.status, terms,
      missing: REQUIRED_TERMS.filter((k) => terms[k] == null),
      signatures: { aupair: signed('aupair'), family: signed('family') },
      my_side: me.id === p.aupair_id ? 'aupair' : me.id === p.family_id ? 'family' : null,
      editable: me.role !== 'admin' && ['confirmed', 'active'].includes(p.status),
      sections: buildAgreement({ placement: p, program, aupair: ap, family: fam, terms,
        countryName: regionName(lang, p.country), nationalityName: nat ? regionName(lang, nat) : '' }),
    };
  };
  const loadAgreementPlacement = (req) => {
    const p = loadPlacement(req);
    if (!AGREEMENT_OPEN.includes(p.status)) throw bad('The agreement opens once both of you have confirmed the placement.');
    return p;
  };
  // Country names in the reader's language, English included.
  const regionName = (lang, code) => countryName(lang === 'en' ? 'en-GB' : lang, code, code);
  const reqLang = (req) => pickLang(req.get('accept-language')) || req.user.lang || 'en';

  api.get('/placements/:id/agreement', requireAuth, wrap((req) => agreementView(loadAgreementPlacement(req), req.user, reqLang(req))));

  api.put('/placements/:id/agreement', requireRole('aupair', 'family'), wrap((req) => {
    const p = loadAgreementPlacement(req);
    if (!['confirmed', 'active'].includes(p.status)) throw bad('This agreement can no longer be changed.');
    const a = agreementRow(p);
    const terms = cleanTerms(req.body?.terms || {}, { ...defaultTerms(p.country), ...json.parse(a?.terms, {}) }, bad);
    const wasSigned = a?.aupair_signed_at || a?.family_signed_at;
    // New terms need both signatures again.
    db.prepare(`INSERT INTO placement_agreements (placement_id, terms) VALUES (?, ?)
      ON CONFLICT(placement_id) DO UPDATE SET terms = excluded.terms, aupair_signed_name = NULL, aupair_signed_at = NULL,
        family_signed_name = NULL, family_signed_at = NULL, updated_at = datetime('now')`).run(p.id, json.str(terms));
    const other = req.user.id === p.aupair_id ? p.family_id : p.aupair_id;
    if (wasSigned) {
      db.prepare("UPDATE placement_tasks SET done = 0 WHERE placement_id = ? AND title = 'Sign au pair agreement / contract'").run(p.id);
      notify(other, 'placement', '{name} changed the au pair agreement. Read it again and sign it.', { name: shortName(req.user.name) }, `#/placements/${p.id}/agreement`);
      journeyStep(() => journey.agreement(p, req.user, 'changed'));
    }
    return agreementView(p, req.user, reqLang(req));
  }));

  api.post('/placements/:id/agreement/sign', requireRole('aupair', 'family'), wrap((req) => {
    const p = loadAgreementPlacement(req);
    if (!['confirmed', 'active'].includes(p.status)) throw bad('This agreement can no longer be changed.');
    const name = str(req.body?.name, 120);
    if (!name || name.length < 2) throw bad('Type your full name to sign.');
    const view = agreementView(p, req.user, reqLang(req));
    if (view.missing.length) throw bad('Fill in the days off, paid holiday and notice period before signing.');
    const side = req.user.id === p.aupair_id ? 'aupair' : 'family';
    if (view.signatures[side]) throw new HttpError(409, 'You have already signed this agreement.');
    db.prepare(`INSERT INTO placement_agreements (placement_id, terms) VALUES (?, ?) ON CONFLICT(placement_id) DO NOTHING`).run(p.id, json.str(view.terms));
    db.prepare(`UPDATE placement_agreements SET ${side}_signed_name = ?, ${side}_signed_at = datetime('now') WHERE placement_id = ?`).run(name, p.id);
    const a = agreementRow(p);
    const other = side === 'aupair' ? p.family_id : p.aupair_id;
    if (a.aupair_signed_at && a.family_signed_at) {
      db.prepare("UPDATE placement_tasks SET done = 1 WHERE placement_id = ? AND title = 'Sign au pair agreement / contract'").run(p.id);
      notify(other, 'placement', 'Your au pair agreement is signed by both of you. Next: work through your checklist.', {}, `#/placements/${p.id}`);
      journeyStep(() => journey.agreement(p, req.user, 'done'));
    } else {
      notify(other, 'placement', '{name} signed the au pair agreement. Read it and sign it too.', { name: shortName(req.user.name) }, `#/placements/${p.id}/agreement`);
      journeyStep(() => journey.agreement(p, req.user, 'signed'));
    }
    return agreementView(p, req.user, reqLang(req));
  }));

  // ---------- visa documents ----------
  // What the family hands in for the au pair's visa, with the invitation letter written from the placement.
  const documentsView = (p, me, lang) => {
    const ap = getUser(p.aupair_id); const fam = getUser(p.family_id);
    const program = getProgram(p.country);
    const nat = getProfile(ap)?.nationality;
    const done = new Set(db.prepare('SELECT doc_key FROM placement_documents WHERE placement_id = ?').all(p.id).map((r) => r.doc_key));
    const route = visaRoute(program, nat, p.start_date);
    if (route?.kind === 'sponsor') route.agencies = referralAgencies(p.country, me.role === 'admin' ? 'family' : me.role);
    return {
      placement_id: p.id, status: p.status, country: p.country, route,
      editable: me.id === p.family_id && ['confirmed', 'active'].includes(p.status),
      documents: familyDocuments(program, nat).map((d) => ({ ...d, done: done.has(d.key) })),
      address: p.host_address || '',
      letter: buildHostLetter({ placement: p, program, aupair: ap, family: fam, address: p.host_address,
        countryName: regionName(lang, p.country), nationalityName: nat ? regionName(lang, nat) : '' }),
      family_name: fam.name,
    };
  };
  api.get('/placements/:id/documents', requireAuth, wrap((req) => documentsView(loadAgreementPlacement(req), req.user, reqLang(req))));
  api.put('/placements/:id/documents', requireRole('family'), wrap((req) => {
    const p = loadAgreementPlacement(req);
    if (p.family_id !== req.user.id || !['confirmed', 'active'].includes(p.status)) throw bad('These documents can no longer be changed.');
    const b = req.body || {};
    if (b.address !== undefined) db.prepare('UPDATE placements SET host_address = ? WHERE id = ?').run(str(b.address, 300) || null, p.id);
    if (b.doc !== undefined) {
      const keys = familyDocuments(getProgram(p.country), getProfile(getUser(p.aupair_id))?.nationality).map((d) => d.key);
      if (!keys.includes(b.doc)) throw bad('Choose a document from the list.');
      if (b.done) db.prepare('INSERT INTO placement_documents (placement_id, doc_key) VALUES (?, ?) ON CONFLICT DO NOTHING').run(p.id, b.doc);
      else db.prepare('DELETE FROM placement_documents WHERE placement_id = ? AND doc_key = ?').run(p.id, b.doc);
    }
    return documentsView(db.prepare('SELECT * FROM placements WHERE id = ?').get(p.id), req.user, reqLang(req));
  }));

  api.get('/placements', requireAuth, wrap((req) => {
    const rows = req.user.role === 'admin'
      ? db.prepare('SELECT * FROM placements ORDER BY created_at DESC').all()
      : db.prepare('SELECT * FROM placements WHERE aupair_id = ? OR family_id = ? ORDER BY created_at DESC').all(req.user.id, req.user.id);
    return {
      placements: rows.map((p) => ({ ...p, aupair: publicUser(getUser(p.aupair_id), req.user), family: publicUser(getUser(p.family_id), req.user),
        tasks_done: db.prepare('SELECT COUNT(*) n FROM placement_tasks WHERE placement_id = ? AND done = 1').get(p.id).n,
        tasks_total: db.prepare('SELECT COUNT(*) n FROM placement_tasks WHERE placement_id = ?').get(p.id).n })),
    };
  }));

  api.get('/placements/:id', requireAuth, wrap((req) => placementView(loadPlacement(req), req.user)));

  api.post('/placements/:id/confirm', requireRole('aupair', 'family'), wrap((req) => {
    const p = loadPlacement(req);
    if (p.status !== 'proposed') throw bad('Only proposed placements can be confirmed.');
    const col = req.user.id === p.aupair_id ? 'aupair_confirmed' : 'family_confirmed';
    db.prepare(`UPDATE placements SET ${col} = 1 WHERE id = ?`).run(p.id);
    const fresh = db.prepare('SELECT * FROM placements WHERE id = ?').get(p.id);
    if (fresh.aupair_confirmed && fresh.family_confirmed) {
      // An agency fee due on this placement is collected before contact details unlock (partners.placementFees).
      db.prepare("UPDATE placements SET status = 'confirmed', status_at = datetime('now'), fee_hold = ? WHERE id = ?").run(partners.holdsContacts(p) ? 1 : 0, p.id);
      attachGuarantee(p.family_id);
      // Both sides said yes: the agencies' fees for this placement are due.
      partners.placementFees(p).catch((e) => console.error('Agency placement fee failed:', e.message));
      for (const uid of [p.aupair_id, p.family_id]) notify(uid, 'placement', 'Your placement is confirmed. Next: read and sign the au pair agreement together.', {}, `#/placements/${p.id}/agreement`);
      journeyStep(() => journey.confirmed(p));
    }
    return placementView(db.prepare('SELECT * FROM placements WHERE id = ?').get(p.id), req.user);
  }));

  const TRANSITIONS = { proposed: ['cancelled'], confirmed: ['active', 'cancelled'], active: ['completed', 'cancelled'] };
  api.post('/placements/:id/status', requireAuth, wrap((req) => {
    const p = loadPlacement(req);
    const next = req.body?.status;
    if (!(TRANSITIONS[p.status] || []).includes(next)) throw bad(`Cannot move a ${p.status} placement to ${next}.`);
    db.prepare("UPDATE placements SET status = ?, status_at = datetime('now') WHERE id = ?").run(next, p.id);
    const other = req.user.id === p.aupair_id ? p.family_id : p.aupair_id;
    journeyStep(() => journey.status(p, next, req.user));
    notify(other, 'placement', next === 'cancelled' ? 'Your placement was cancelled.' : `Your placement is now ${next}.`, {}, `#/placements/${p.id}`);
    if (next === 'cancelled') claimRematch(p, p.status);
    // Called off before the stay started: no agency fee for it.
    if (next === 'cancelled' && p.status === 'confirmed') partners.placementCancelled(p).catch((e) => console.error('Agency fee cancel failed:', e.message));
    // The stay has started: whoever an ambassador brought in, on either side, earns them the placement reward.
    if (next === 'active') for (const uid of [p.aupair_id, p.family_id]) addReward(uid, 'placement', AMBASSADOR_REWARDS.placement, `Placement ${p.id}`);
    if (next === 'active') growthPay?.creditStart(p);
    // Placements confirmed before agency fees were charged at confirmation are charged when the stay starts (once).
    if (next === 'active') partners.placementFees(p).catch((e) => console.error('Agency placement fee failed:', e.message));
    // So does a partner agency referral of either side, for the agency's referral fee.
    if (next === 'active') {
      db.prepare(`UPDATE agency_referrals SET status = 'started', started_at = datetime('now')
        WHERE user_id IN (?, ?) AND status IN ('referred', 'in_process') AND created_at >= datetime('now', '-12 months')`).run(p.aupair_id, p.family_id);
    }
    if (next === 'completed') {
      for (const uid of [p.aupair_id, p.family_id]) notify(uid, 'review', 'Your placement ended. Leave a review to help the community.', {}, `#/placements/${p.id}`);
    }
    return placementView(db.prepare('SELECT * FROM placements WHERE id = ?').get(p.id), req.user);
  }));

  api.patch('/placements/:id/tasks/:taskId', requireAuth, wrap((req) => {
    const p = loadPlacement(req);
    const r = db.prepare('UPDATE placement_tasks SET done = ? WHERE id = ? AND placement_id = ?').run(req.body?.done ? 1 : 0, Number(req.params.taskId), p.id);
    if (!r.changes) throw notFound();
    return { ok: true };
  }));

  // ---------- reviews ----------
  api.post('/placements/:id/review', requireRole('aupair', 'family'), wrap((req, res) => {
    const p = loadPlacement(req);
    if (!['active', 'completed'].includes(p.status)) throw bad('Reviews open once the placement has started.');
    const b = req.body || {};
    const revieweeIsAupair = req.user.id === p.family_id;
    const factors = REVIEW_CRITERIA[revieweeIsAupair ? 'aupair' : 'family'];
    const criteria = {};
    for (const k of factors) {
      if (b.criteria?.[k] == null) continue;
      const v = Number(b.criteria[k]);
      if (!Number.isInteger(v) || v < 1 || v > 5) throw bad(`${k} must be 1 to 5.`);
      criteria[k] = v;
    }
    // The score comes from the factors, so every factor needs a rating. App versions from before factors were
    // required still send their own overall rating with some factors; that is kept as it was.
    let score = null;
    let overall;
    if (Object.keys(criteria).length === factors.length) {
      score = reviewScore(criteria);
      overall = Math.min(5, Math.max(1, Math.round(score)));
    } else if (b.overall != null) {
      overall = Number(b.overall);
      if (!Number.isInteger(overall) || overall < 1 || overall > 5) throw bad('Overall rating must be 1 to 5 stars.');
    } else throw bad('Rate every part of the stay from 1 to 5 stars.');
    if (db.prepare('SELECT 1 FROM reviews WHERE placement_id = ? AND reviewer_id = ?').get(p.id, req.user.id)) throw new HttpError(409, 'You already reviewed this placement.');
    const reviewee = revieweeIsAupair ? p.aupair_id : p.family_id;
    const r = db.prepare('INSERT INTO reviews (placement_id, reviewer_id, reviewee_id, overall, score, criteria, comment) VALUES (?,?,?,?,?,?,?)')
      .run(p.id, req.user.id, reviewee, overall, score, JSON.stringify(criteria), str(b.comment, 3000));
    notify(reviewee, 'review', '{name} left you a review. It appears once you review them too, or {days} days after the placement ends.', { name: shortName(req.user.name), days: REVIEW_REVEAL_DAYS }, `#/placements/${p.id}`);
    res.status(201);
    return { id: Number(r.lastInsertRowid), score: score ?? overall };
  }));

  api.post('/reviews/:id/response', requireAuth, wrap((req) => {
    const r = db.prepare('SELECT * FROM reviews WHERE id = ?').get(Number(req.params.id));
    if (!r || r.reviewee_id !== req.user.id) throw notFound();
    if (r.response) throw bad('You already responded to this review.');
    const text = str(req.body?.response, 1500);
    if (!text) throw bad('Response is empty.');
    db.prepare('UPDATE reviews SET response = ? WHERE id = ?').run(text, r.id);
    return { ok: true };
  }));

  // ---------- reports & notifications ----------
  api.post('/reports', requireAuth, wrap((req, res) => {
    const b = req.body || {};
    const reason = str(b.reason, 2000);
    if (!reason) throw bad('Tell us what happened.');
    if (!b.target_user_id && !b.review_id) throw bad('Nothing to report.');
    db.prepare('INSERT INTO reports (reporter_id, target_user_id, review_id, reason) VALUES (?,?,?,?)')
      .run(req.user.id, sql(b.target_user_id ? Number(b.target_user_id) : null), sql(b.review_id ? Number(b.review_id) : null), reason);
    res.status(201);
    return { ok: true };
  }));

  api.get('/notifications', requireAuth, wrap((req) => ({
    notifications: db.prepare('SELECT * FROM notifications WHERE user_id = ? ORDER BY id DESC LIMIT 50').all(req.user.id),
  })));
  api.post('/notifications/read', requireAuth, wrap((req) => {
    db.prepare('UPDATE notifications SET read = 1 WHERE user_id = ?').run(req.user.id);
    return { ok: true };
  }));

  // An au pair who signed up without their agency's code can add it later. It can't be changed once set, because the
  // code also decides which ambassador or agency they count for.
  api.post('/me/agency', requireRole('aupair', 'family'), wrap((req) => {
    const a = ambassadorByCode(referralCode(req.body?.code));
    if (!a || a.kind !== 'agency') throw bad('That agency code is not valid. Check it with your agency.');
    if (req.user.ref_code) throw bad('Your account is already linked to a code.');
    db.prepare('UPDATE users SET ref_code = ? WHERE id = ?').run(a.code, req.user.id);
    return { agency: a.name };
  }));

  // ---------- introductions to partner agencies ----------
  // A family asks PairMundo for an agency's help: with their consent, the agency gets their details, and a family who
  // has no code yet joins the agency's space (where the agency may approve them first). Counts as a family PairMundo
  // introduced: the referral is marked started when their placement starts, for the agency's per-start fee.
  api.post('/me/partner-agencies/:code', requireRole('family'), wrap((req, res) => {
    const me = req.user;
    const a = db.prepare("SELECT * FROM ambassadors WHERE code = ? AND kind = 'agency' AND active = 1 AND takes_families = 1 AND user_id IS NOT NULL")
      .get(referralCode(req.params.code));
    if (!a || a.country !== me.country) throw notFound('That agency is not taking new families in your country.');
    if (req.body?.consent !== true) throw bad('Agree to share your details with the agency first.');
    const space = agencySpace(me);
    if (space && space.id !== a.id) throw bad('Your account already belongs to an agency on PairMundo.');
    const old = db.prepare("SELECT code FROM agency_referrals WHERE ambassador_id = ? AND user_id = ? AND created_at >= datetime('now', '-12 months')").get(a.id, me.id);
    if (old) return { code: old.code, agency: a.name, joined: !!space, already: true };
    const code = `PM-${randomBytes(4).toString('hex').toUpperCase()}`;
    const joined = !me.ref_code;
    tx(db, () => {
      db.prepare('INSERT INTO agency_referrals (offer_id, ambassador_id, agency, user_id, host_country, code) VALUES (NULL,?,?,?,?,?)').run(a.id, a.name, me.id, me.country, code);
      if (joined) db.prepare('UPDATE users SET ref_code = ? WHERE id = ?').run(a.code, me.id);
    });
    const to = db.prepare('SELECT email FROM users WHERE id = ?').get(a.user_id)?.email;
    const profile = getProfile(me);
    if (to) {
      Promise.resolve(mailer({ to, ...agencyLeadEmail({ agency: a.name, code, name: me.name, email: me.email, role: 'family',
        lives_in: [me.city, me.country ? countryName('en-GB', me.country, me.country) : ''].filter(Boolean).join(', '),
        host_country: me.country ? countryName('en-GB', me.country, me.country) : '', dates: profile?.start_date || '', joined }) }))
        .catch((e) => console.error('Email failed:', e.message));
    }
    notify(a.user_id, 'agency', joined ? 'PairMundo introduced a new family: {name}. They joined your space.' : 'PairMundo introduced a new family: {name}. We emailed you their details.', { name: me.name }, '#/agency');
    res.status(201);
    return { code, agency: a.name, joined };
  }));

  // ---------- an agency's families ----------
  const myAgency = (req) => {
    const a = req.user.role === 'agency' ? db.prepare(`SELECT * FROM ambassadors WHERE ${PARTNER_OF} AND kind = 'agency' AND active = 1`).get(req.user.id, req.user.id) : null;
    if (!a) throw forbidden('Only a partner agency account linked to its code can do this.');
    return a;
  };
  const agencyFamily = (a, u) => {
    const placement = db.prepare(`SELECT p.status, p.start_date, au.name aupair_name FROM placements p JOIN users au ON au.id = p.aupair_id
      WHERE p.family_id = ? ORDER BY p.created_at DESC, p.id DESC LIMIT 1`).get(u.id);
    return { id: u.id, name: u.name, email: u.email, city: u.city, country: u.country, joined: u.created_at, id_verified: !!u.id_verified,
      matches: db.prepare("SELECT COUNT(*) n FROM match_requests WHERE status = 'accepted' AND (from_user = ? OR to_user = ?)").get(u.id, u.id).n,
      placement: placement ?? null, ...familyStage(u, a),
      // Families who asked PairMundo for the agency's help, rather than joining with the agency's own link or invite.
      introduced: !!db.prepare('SELECT 1 FROM agency_referrals WHERE ambassador_id = ? AND user_id = ?').get(a.id, u.id) };
  };
  // The agency's criteria for au pairs from the whole app that its families may also see. null turns it off.
  api.post('/agency/criteria', requireRole('agency'), wrap((req) => {
    const a = myAgency(req);
    const b = req.body?.criteria;
    if (b == null) { db.prepare('UPDATE ambassadors SET aupair_criteria = NULL WHERE id = ?').run(a.id); return { aupair_criteria: null }; }
    const num = (v, lo, hi, label) => {
      if (v == null || v === '') return null;
      const n = Number(v); if (!Number.isFinite(n) || n < lo || n > hi) throw bad(`${label} must be between ${lo} and ${hi}.`); return n;
    };
    const codes = (Array.isArray(b.nationalities) ? b.nationalities : []).map((c) => String(c).trim().toUpperCase()).filter((c) => /^[A-Z]{2}$/.test(c));
    const langs = (Array.isArray(b.languages) ? b.languages : []).map((l) => ({ code: String(l?.code || '').trim().toLowerCase(), level: LEVELS.includes(l?.level) ? l.level : null }))
      .filter((l) => /^[a-z]{2,3}$/.test(l.code)).slice(0, 5);
    if (b.only_own) { db.prepare('UPDATE ambassadors SET aupair_criteria = ? WHERE id = ?').run('{"only_own":true}', a.id); return { aupair_criteria: { only_own: true } }; }
    const c = { nationalities: [...new Set(codes)].slice(0, 100), min_age: num(b.min_age, 17, 40, 'Minimum age'), max_age: num(b.max_age, 17, 40, 'Maximum age'),
      languages: langs, verified: !!b.verified, drivers_license: !!b.drivers_license, min_childcare_years: num(b.min_childcare_years, 0, 20, 'Childcare experience') };
    if (c.min_age && c.max_age && c.min_age > c.max_age) throw bad('The minimum age is above the maximum age.');
    db.prepare('UPDATE ambassadors SET aupair_criteria = ? WHERE id = ?').run(JSON.stringify(c), a.id);
    return { aupair_criteria: c };
  }));
  // Which families outside its loop the agency's shared au pairs are shown to. null: every family.
  api.post('/agency/family-criteria', requireRole('agency'), wrap((req) => {
    const a = myAgency(req);
    const b = req.body?.criteria;
    if (b == null) { db.prepare('UPDATE ambassadors SET family_criteria = NULL WHERE id = ?').run(a.id); return { family_criteria: null }; }
    if (b.only_own) { db.prepare('UPDATE ambassadors SET family_criteria = ? WHERE id = ?').run('{"only_own":true}', a.id); return { family_criteria: { only_own: true } }; }
    const hours = b.max_weekly_hours == null || b.max_weekly_hours === '' ? null : Number(b.max_weekly_hours);
    if (hours != null && !(hours >= 10 && hours <= 60)) throw bad('Weekly hours must be between 10 and 60.');
    const c = { countries: [...new Set((Array.isArray(b.countries) ? b.countries : []).map((x) => String(x).trim().toUpperCase()).filter((x) => /^[A-Z]{2}$/.test(x)))].slice(0, 100),
      verified: !!b.verified, private_room: !!b.private_room, non_smoking: !!b.non_smoking, max_weekly_hours: hours };
    db.prepare('UPDATE ambassadors SET family_criteria = ? WHERE id = ?').run(JSON.stringify(c), a.id);
    return { family_criteria: c };
  }));
  /**
   * Records an agency's invitation of one family or au pair and emails it (later, by the queue). Used by the agency
   * itself and by the admin, who can upload an agency's list for it. Returns false if this email was already invited.
   */
  const inviteQueue = [];
  let inviteQueueBusy = false;
  const drainInvites = async () => {
    if (inviteQueueBusy) return;
    inviteQueueBusy = true;
    // One at a time, a little apart, so a long list stays under the mail service's rate limit.
    while (inviteQueue.length) {
      const m = inviteQueue.shift();
      try { await mailer(m); } catch (e) { console.error('Email failed:', e.message); }
      if (inviteQueue.length) await new Promise((r) => setTimeout(r, Number(process.env.INVITE_GAP_MS ?? 600)));
    }
    inviteQueueBusy = false;
  };
  const inviteForAgency = (a, { email, name, message, role }) => {
    if (db.prepare('SELECT 1 FROM agency_family_invites WHERE ambassador_id = ? AND email = ?').get(a.id, email)) return false;
    name = str(name, 120) || null;
    message = str(message, 1000) || null;
    role = role === 'aupair' ? 'aupair' : 'family';
    db.prepare('INSERT INTO agency_family_invites (ambassador_id, email, name, message, role) VALUES (?,?,?,?,?)').run(a.id, email, name, message, role);
    // The training agency's invitations are listed but never emailed, so nobody outside joins the demo by mistake.
    if (a.demo) return true;
    const link = `${referralLink(a)}#/register?role=${role}&email=${encodeURIComponent(email)}`;
    inviteQueue.push({ to: email, ...withMedia(agencyFamilyInviteEmail({ from: a.name, name, message, link, email, role }),
      { image: role === 'aupair' ? 'hero-aupair.jpg' : 'hero-family.jpg', alt: 'Profiles in the PairMundo app', base: publicBase(),
        cta: { label: 'Create my free account', link } }) });
    drainInvites();
    return true;
  };
  // Families and au pairs the agency invited by email, and whether they joined.
  api.get('/agency/family-invites', requireRole('agency'), wrap((req) => {
    const a = myAgency(req);
    return { invites: db.prepare(`SELECT i.email, i.name, i.role, i.created_at, i.user_id IS NOT NULL joined FROM agency_family_invites i
      WHERE i.ambassador_id = ? ORDER BY i.created_at DESC, i.id DESC LIMIT 500`).all(a.id).map((i) => ({ ...i, joined: !!i.joined })) };
  }));
  // Everyone an agency brought in, in one list: people it invited by email (signed up or not) and people who joined with
  // its code or links, each with how far they got, so the agency knows whom to follow up with.
  api.get('/agency/contacts', requireRole('agency'), wrap((req) => {
    const a = myAgency(req);
    const invites = db.prepare('SELECT * FROM agency_family_invites WHERE ambassador_id = ? ORDER BY created_at DESC, id DESC LIMIT 1000').all(a.id);
    const invitedBy = new Map(invites.filter((i) => i.user_id).map((i) => [i.user_id, i]));
    const members = db.prepare(`SELECT u.*, coalesce(ap.bio, fp.bio) bio FROM users u LEFT JOIN aupair_profiles ap ON ap.user_id = u.id LEFT JOIN family_profiles fp ON fp.user_id = u.id
      WHERE u.ref_code = ? AND u.role IN ('aupair', 'family') AND u.suspended = 0 AND u.demo = ? ORDER BY u.created_at DESC LIMIT 1000`).all(a.code, a.demo ? 1 : 0);
    const placed = (id) => !!db.prepare("SELECT 1 FROM placements WHERE (aupair_id = ? OR family_id = ?) AND status IN ('confirmed', 'active', 'completed')").get(id, id);
    const live = (u) => !!((photosOf(u).length || u.photo_url) && String(u.bio || '').trim());
    const contacts = [
      ...members.map((u) => {
        const i = invitedBy.get(u.id);
        const status = placed(u.id) ? 'placed' : u.id_verified ? 'verified' : live(u) ? 'live' : u.email_verified ? 'confirmed' : 'signed_up';
        return { name: u.name, email: u.email, role: u.role, method: i ? 'email' : 'code', date: (i?.created_at || u.created_at), joined: u.created_at, status };
      }),
      ...invites.filter((i) => !i.user_id || !members.some((m) => m.id === i.user_id))
        .map((i) => ({ name: i.name || null, email: i.email, role: i.role, method: 'email', date: i.created_at, joined: null, status: 'invited' })),
    ].sort((x, y) => String(y.date).localeCompare(String(x.date)));
    const aupairsLive = contacts.filter((c) => c.role === 'aupair' && ['live', 'verified', 'placed'].includes(c.status)).length;
    return { goal: AGENCY_AUPAIR_GOAL, aupairs_live: aupairsLive, contacts };
  }));
  // The agency invites one of its families or au pairs by email. They join the agency when they sign up with that email.
  api.post('/agency/family-invites', requireRole('agency'), wrap((req) => {
    const a = myAgency(req);
    const email = normEmail(req.body?.email);
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw bad('Enter a valid email.');
    if (db.prepare("SELECT COUNT(*) n FROM agency_family_invites WHERE ambassador_id = ? AND created_at > datetime('now', '-1 day')").get(a.id).n >= 50) {
      throw new HttpError(429, 'You can send up to 50 invitations a day. Try again tomorrow.');
    }
    const sent = inviteForAgency(a, { email, name: req.body?.name, message: req.body?.message, role: req.body?.role });
    return sent ? { invited: true } : { invited: true, already: true };
  }));
  // Every family who joined with the agency's code, with where they are and the agency's own notes.
  api.get('/agency/families', requireRole('agency'), wrap((req) => {
    const a = myAgency(req);
    const families = db.prepare("SELECT * FROM users WHERE ref_code = ? AND role = 'family' ORDER BY created_at DESC, id DESC LIMIT 1000").all(a.code).map((u) => agencyFamily(a, u));
    return { stages: FAMILY_STAGES, approve_families: !!a.approve_families, families };
  }));
  api.post('/agency/families/:id', requireRole('agency'), wrap((req) => {
    const a = myAgency(req);
    const u = getUser(req.params.id);
    if (!u || u.role !== 'family' || agencySpace(u)?.id !== a.id) throw notFound();
    const cur = familyStage(u, a);
    const b = req.body || {};
    const stage = 'stage' in b ? String(b.stage) : cur.stage;
    if (!FAMILY_STAGES.includes(stage)) throw bad('Unknown stage.');
    const feePaid = 'fee_paid' in b ? (b.fee_paid ? 1 : 0) : Number(cur.fee_paid);
    const note = 'note' in b ? str(b.note, 2000) || null : cur.note;
    db.prepare(`INSERT INTO agency_family_stages (family_id, ambassador_id, stage, fee_paid, note) VALUES (?,?,?,?,?)
      ON CONFLICT (family_id) DO UPDATE SET ambassador_id = excluded.ambassador_id, stage = excluded.stage, fee_paid = excluded.fee_paid, note = excluded.note, updated_at = datetime('now')`)
      .run(u.id, a.id, stage, feePaid, note);
    if (a.approve_families && ['enquiry', 'not_going'].includes(cur.stage) && !['enquiry', 'not_going'].includes(stage)) {
      notify(u.id, 'agency', '{agency} approved your account. You can meet their au pairs now.', { agency: a.name }, '#/discover');
    }
    return agencyFamily(a, u);
  }));

  // ---------- the agency network ----------
  // Agencies find agencies to work with (a sending agency that prepares au pairs and a host agency that finds families),
  // ask them to partner up or invite them to PairMundo, and show memberships like IAPA once PairMundo checked them.
  const NETWORK_SIDES = ['sending', 'host', 'both'];
  // Organisations an agency can be a member of: the badge, the full name, and where to check it.
  const AFFILIATIONS = {
    iapa: ['IAPA', 'International Au Pair Association', 'https://www.iapa.org'],
    wyse: ['WYSE', 'WYSE Travel Confederation', 'https://www.wysetc.org'],
    alliance: ['Alliance', 'Alliance for International Exchange', 'https://www.alliance-exchange.org'],
    bapaa: ['BAPAA', 'British Au Pair Agencies Association', 'https://www.bapaa.org.uk'],
    ral: ['RAL Au pair', 'Gütegemeinschaft Au pair e.V. (RAL quality mark)', 'https://www.guetegemeinschaft-aupair.de'],
  };
  const networkAgency = (req) => {
    if (!agencyNetworkOn()) throw notFound();
    return myAgency(req);
  };
  /** The partnership between two agencies, whichever of them asked. There is at most one row per pair. */
  const partnershipBetween = (a, b) => db.prepare('SELECT * FROM agency_partnerships WHERE (from_id = ? AND to_id = ?) OR (from_id = ? AND to_id = ?)').get(a, b, b, a);
  const marketsOf = (a) => new Set([a.country, ...json.parse(a.network_countries)].filter(Boolean));
  /** How well another agency fits: one sends au pairs and the other hosts them, and they share countries. */
  const networkFit = (me, a) => {
    const complements = !!me.network_side && !!a.network_side && (me.network_side !== a.network_side || me.network_side === 'both');
    const mine = marketsOf(me);
    const countries = [...marketsOf(a)].filter((c) => mine.has(c));
    return { score: (complements ? 2 : 0) + countries.length, complements, countries };
  };
  const networkCard = (me, a) => ({ id: a.id, name: a.name, country: a.country, side: a.network_side, countries: json.parse(a.network_countries),
    about: a.network_about, website: a.website, listed: !!a.network_listed,
    badges: agencyBadges(a.id).map((b) => b.org_name),
    aupairs: db.prepare("SELECT COUNT(*) n FROM users WHERE ref_code = ? AND role = 'aupair'").get(a.code).n,
    families: db.prepare("SELECT COUNT(*) n FROM users WHERE ref_code = ? AND role = 'family'").get(a.code).n,
    fit: networkFit(me, a) });
  /** A partnership as one side sees it. */
  const partnershipView = (me, p) => {
    const other = db.prepare('SELECT * FROM ambassadors WHERE id = ?').get(p.from_id === me.id ? p.to_id : p.from_id);
    return { id: p.id, status: p.status, incoming: p.to_id === me.id, message: p.message, created_at: p.created_at, responded_at: p.responded_at,
      agency: networkCard(me, other) };
  };
  const notifyAgency = (a, english, vars) => { if (a.user_id) notify(a.user_id, 'agency', english, vars, '#/agency/network'); };
  /** Asks another agency to partner up. An open request the other way is accepted instead. */
  const askPartner = (me, other, message) => {
    const p = partnershipBetween(me.id, other.id);
    if (p?.status === 'accepted') return p;
    if (p?.status === 'pending' && p.to_id === me.id) return answerPartner(me, p, 'accept');
    if (p?.status === 'pending') return p;
    if (p?.status === 'declined' && p.from_id === me.id && db.prepare("SELECT 1 FROM agency_partnerships WHERE id = ? AND responded_at > datetime('now', '-30 days')").get(p.id)) {
      throw bad('They said no to working together recently. You can ask again 30 days after they answered.');
    }
    if (p) db.prepare("UPDATE agency_partnerships SET from_id = ?, to_id = ?, status = 'pending', message = ?, created_at = datetime('now'), responded_at = NULL WHERE id = ?").run(me.id, other.id, message, p.id);
    else db.prepare('INSERT INTO agency_partnerships (from_id, to_id, message) VALUES (?,?,?)').run(me.id, other.id, message);
    notifyAgency(other, '{agency} would like to work with your agency on PairMundo.', { agency: me.name });
    return partnershipBetween(me.id, other.id);
  };
  const answerPartner = (me, p, action) => {
    const other = db.prepare('SELECT * FROM ambassadors WHERE id = ?').get(p.from_id === me.id ? p.to_id : p.from_id);
    if (action === 'accept' || action === 'decline') {
      if (p.status !== 'pending' || p.to_id !== me.id) throw bad('Only the agency that was asked can answer.');
      db.prepare("UPDATE agency_partnerships SET status = ?, responded_at = datetime('now') WHERE id = ?").run(action === 'accept' ? 'accepted' : 'declined', p.id);
      if (action === 'accept') notifyAgency(other, '{agency} accepted. Your families and au pairs can now meet theirs.', { agency: me.name });
    } else if (action === 'end') {
      // Taking back a request deletes it; ending a partnership stops the shared space for new matches.
      if (p.status === 'pending' && p.from_id === me.id) db.prepare('DELETE FROM agency_partnerships WHERE id = ?').run(p.id);
      else if (p.status === 'accepted') {
        db.prepare("UPDATE agency_partnerships SET status = 'ended', responded_at = datetime('now') WHERE id = ?").run(p.id);
        notifyAgency(other, '{agency} stopped working with your agency on PairMundo. Placements you already agreed stay as they are.', { agency: me.name });
      } else throw bad('There is nothing to end.');
    } else throw bad('Choose accept, decline or end.');
    return db.prepare('SELECT * FROM agency_partnerships WHERE id = ?').get(p.id);
  };
  /** An agency someone invited has joined: each invite becomes a partnership request from the agency that sent it. */
  const claimAgencyInvites = (userId, code) => {
    if (!agencyNetworkOn()) return;
    const a = db.prepare("SELECT * FROM ambassadors WHERE code = ? AND kind = 'agency'").get(code);
    const email = normEmail(getUser(userId)?.email);
    if (!a) return;
    for (const inv of db.prepare('SELECT * FROM agency_invites WHERE email = ? AND joined_id IS NULL').all(email)) {
      db.prepare('UPDATE agency_invites SET joined_id = ? WHERE id = ?').run(a.id, inv.id);
      const from = db.prepare("SELECT * FROM ambassadors WHERE id = ? AND kind = 'agency' AND active = 1").get(inv.from_id);
      if (from && from.id !== a.id) askPartner(from, a, inv.message);
    }
  };
  /** Placements between one of an agency's members and one of a partner agency's. */
  const sharedPlacements = (a, partners) => {
    if (!partners.length) return [];
    const byCode = new Map(partners.map((x) => [x.code.toUpperCase(), x]));
    const marks = partners.map(() => '?').join(',');
    const codes = partners.map((x) => x.code);
    return db.prepare(`SELECT p.id, p.status, p.start_date, f.name family_name, f.ref_code family_code, au.name aupair_name, au.ref_code aupair_code
        FROM placements p JOIN users f ON f.id = p.family_id JOIN users au ON au.id = p.aupair_id
        WHERE (f.ref_code = ? AND au.ref_code IN (${marks})) OR (au.ref_code = ? AND f.ref_code IN (${marks}))
        ORDER BY p.created_at DESC, p.id DESC LIMIT 200`).all(a.code, ...codes, a.code, ...codes)
      .map((r) => {
        const ours = r.family_code?.toUpperCase() === a.code.toUpperCase() ? 'family' : 'aupair';
        const partner = byCode.get((ours === 'family' ? r.aupair_code : r.family_code).toUpperCase());
        return { id: r.id, status: r.status, start_date: r.start_date, ours, partner: partner?.name ?? null,
          // The agency's own member by full name; the partner's by first name, as members see each other.
          family_name: ours === 'family' ? r.family_name : shortName(r.family_name), aupair_name: ours === 'aupair' ? r.aupair_name : shortName(r.aupair_name) };
      });
  };
  const affiliationView = (x) => ({ id: x.id, org: x.org, org_name: x.org_name, member_ref: x.member_ref, proof_url: x.proof_url, status: x.status, note: x.note,
    created_at: x.created_at, checked_at: x.checked_at });

  // The agency's network page: its directory listing, other agencies sorted by how well they fit, partners, invites,
  // placements made together and its memberships.
  api.get('/agency/network', requireRole('agency'), wrap((req) => {
    const a = networkAgency(req);
    const rows = db.prepare('SELECT * FROM agency_partnerships WHERE ? IN (from_id, to_id) AND status IN (\'pending\', \'accepted\') ORDER BY created_at DESC').all(a.id);
    const related = new Map(rows.map((p) => [p.from_id === a.id ? p.to_id : p.from_id, p]));
    const agencies = db.prepare(`SELECT * FROM ambassadors WHERE kind = 'agency' AND active = 1 AND demo = 0 AND network_listed = 1 AND user_id IS NOT NULL AND id != ?`).all(a.id)
      .map((x) => ({ ...networkCard(a, x), partnership: related.has(x.id) ? { id: related.get(x.id).id, status: related.get(x.id).status, incoming: related.get(x.id).to_id === a.id } : null }))
      .sort((x, y) => y.fit.score - x.fit.score || x.name.localeCompare(y.name));
    return {
      profile: { listed: !!a.network_listed, side: a.network_side, countries: json.parse(a.network_countries), about: a.network_about, website: a.website, country: a.country },
      sides: NETWORK_SIDES,
      orgs: Object.fromEntries(Object.entries(AFFILIATIONS).map(([k, [badge, name, site]]) => [k, { badge, name, site }])),
      agencies,
      partnerships: rows.map((p) => partnershipView(a, p)),
      invites: db.prepare(`SELECT i.email, i.agency_name, i.created_at, x.name joined_as FROM agency_invites i LEFT JOIN ambassadors x ON x.id = i.joined_id
        WHERE i.from_id = ? ORDER BY i.created_at DESC, i.id DESC LIMIT 100`).all(a.id),
      placements: sharedPlacements(a, partnersOf(a)),
      affiliations: db.prepare('SELECT * FROM agency_affiliations WHERE ambassador_id = ? ORDER BY id').all(a.id).map(affiliationView),
    };
  }));
  api.put('/agency/network/profile', requireRole('agency'), wrap((req) => {
    const a = networkAgency(req);
    const b = req.body || {};
    const side = 'side' in b ? (b.side || null) : a.network_side;
    if (side && !NETWORK_SIDES.includes(side)) throw bad('Choose sending, host or both.');
    let countries = json.parse(a.network_countries);
    if ('countries' in b) {
      countries = [...new Set((Array.isArray(b.countries) ? b.countries : String(b.countries ?? '').split(/[\s,]+/)).map((c) => String(c).trim().toUpperCase()).filter(Boolean))];
      if (countries.length > 40 || countries.some((c) => !/^[A-Z]{2}$/.test(c))) throw bad('Countries are two-letter codes, like IS or PH, up to 40.');
    }
    let website = 'website' in b ? str(b.website, 200) || null : a.website;
    if (website && !/^https?:\/\//i.test(website)) website = `https://${website}`;
    if (website && !/^https?:\/\/[^\s/]+\.[^\s]+$/i.test(website)) throw bad('Enter a valid website.');
    const listed = 'listed' in b ? (b.listed ? 1 : 0) : a.network_listed;
    if (listed && !side) throw bad('Choose whether you send au pairs, host them or both before you list your agency.');
    db.prepare('UPDATE ambassadors SET network_listed = ?, network_side = ?, network_countries = ?, network_about = ?, website = ? WHERE id = ?')
      .run(listed, side, JSON.stringify(countries), 'about' in b ? str(b.about, 600) || null : a.network_about, website, a.id);
    return { ok: true };
  }));
  // Asks a listed agency to work together.
  api.post('/agency/partners', requireRole('agency'), wrap((req) => {
    const a = networkAgency(req);
    const other = db.prepare("SELECT * FROM ambassadors WHERE id = ? AND kind = 'agency' AND active = 1 AND demo = 0 AND user_id IS NOT NULL").get(Number(req.body?.agency_id));
    // An unlisted agency can only be reached by answering its own request.
    if (!other || other.id === a.id || (!other.network_listed && !partnershipBetween(a.id, other.id))) throw notFound('Agency not found.');
    return partnershipView(a, askPartner(a, other, str(req.body?.message, 1000) || null));
  }));
  api.post('/agency/partners/:id', requireRole('agency'), wrap((req) => {
    const a = networkAgency(req);
    const p = db.prepare('SELECT * FROM agency_partnerships WHERE id = ? AND ? IN (from_id, to_id)').get(Number(req.params.id), a.id);
    if (!p) throw notFound();
    const after = answerPartner(a, p, String(req.body?.action || ''));
    return after ? partnershipView(a, after) : { ok: true };
  }));
  // Invites an agency that isn't on PairMundo yet. Once it joins, it gets a partnership request from this agency.
  api.post('/agency/invites', requireRole('agency'), wrap((req) => {
    const a = networkAgency(req);
    const email = normEmail(req.body?.email);
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw bad('Enter a valid email.');
    const name = str(req.body?.name, 120);
    if (!name) throw bad("Enter the agency's name.");
    const existing = db.prepare("SELECT x.* FROM ambassadors x JOIN users u ON u.id = x.user_id WHERE lower(trim(u.email)) = ? AND x.kind = 'agency' AND x.active = 1").get(email);
    if (existing?.id === a.id) throw bad("That's your own agency.");
    if (existing) return { joined: true, partnership: partnershipView(a, askPartner(a, existing, str(req.body?.message, 1000) || null)) };
    if (db.prepare("SELECT COUNT(*) n FROM agency_invites WHERE from_id = ? AND created_at > datetime('now', '-1 day')").get(a.id).n >= 20) {
      throw new HttpError(429, 'You can invite up to 20 agencies a day. Try again tomorrow.');
    }
    if (db.prepare('SELECT 1 FROM agency_invites WHERE from_id = ? AND email = ?').get(a.id, email)) return { invited: true, already: true };
    const message = str(req.body?.message, 1000) || null;
    db.prepare('INSERT INTO agency_invites (from_id, email, agency_name, message) VALUES (?,?,?,?)').run(a.id, email, name, message);
    const signup = `${publicBase()}/#/agency-signup?email=${encodeURIComponent(email)}`;
    Promise.resolve(mailer({ to: email, ...agencyNetworkInviteEmail({ from: a.name, name, message, signup, email }) })).catch((e) => console.error('Email failed:', e.message));
    return { invited: true };
  }));
  // Memberships the agency claims. PairMundo checks each one before it shows as a badge.
  api.post('/agency/affiliations', requireRole('agency'), wrap((req) => {
    const a = networkAgency(req);
    const b = req.body || {};
    const org = String(b.org || '');
    if (!AFFILIATIONS[org] && org !== 'other') throw bad('Choose an organisation.');
    const orgName = org === 'other' ? str(b.org_name, 80) : AFFILIATIONS[org][0];
    if (!orgName) throw bad("Enter the organisation's name.");
    let proof = str(b.proof_url, 300) || null;
    if (proof && !/^https?:\/\//i.test(proof)) proof = `https://${proof}`;
    if (proof && !/^https?:\/\/[^\s/]+\.[^\s]+$/i.test(proof)) throw bad('Enter a valid link.');
    if (db.prepare("SELECT 1 FROM agency_affiliations WHERE ambassador_id = ? AND lower(org_name) = lower(?) AND status != 'rejected'").get(a.id, orgName)) throw bad('You already added that membership.');
    if (db.prepare('SELECT COUNT(*) n FROM agency_affiliations WHERE ambassador_id = ?').get(a.id).n >= 10) throw bad('You can add up to 10 memberships.');
    const r = db.prepare('INSERT INTO agency_affiliations (ambassador_id, org, org_name, member_ref, proof_url) VALUES (?,?,?,?,?)')
      .run(a.id, org, orgName, str(b.member_ref, 80) || null, proof);
    for (const adm of db.prepare("SELECT id FROM users WHERE role = 'admin'").all()) {
      notify(adm.id, 'agency', '{agency} says it is a member of {org}. Check it under Affiliations.', { agency: a.name, org: orgName }, '#/admin/affiliations');
    }
    return affiliationView(db.prepare('SELECT * FROM agency_affiliations WHERE id = ?').get(Number(r.lastInsertRowid)));
  }));
  api.delete('/agency/affiliations/:id', requireRole('agency'), wrap((req) => {
    const a = networkAgency(req);
    if (!db.prepare('DELETE FROM agency_affiliations WHERE id = ? AND ambassador_id = ?').run(Number(req.params.id), a.id).changes) throw notFound();
    return { ok: true };
  }));
  api.get('/admin/affiliations', requireRole('admin'), wrap(() => {
    if (!agencyNetworkOn()) throw notFound();
    return { orgs: Object.fromEntries(Object.entries(AFFILIATIONS).map(([k, [badge, name, site]]) => [k, { badge, name, site }])),
      affiliations: db.prepare(`SELECT f.*, x.name agency, x.country, x.website FROM agency_affiliations f JOIN ambassadors x ON x.id = f.ambassador_id
        ORDER BY f.status = 'pending' DESC, f.created_at DESC LIMIT 300`).all() };
  }));
  api.post('/admin/affiliations/:id', requireRole('admin'), wrap((req) => {
    if (!agencyNetworkOn()) throw notFound();
    const status = req.body?.status;
    if (!['verified', 'rejected'].includes(status)) throw bad('Choose verified or rejected.');
    const f = db.prepare('SELECT * FROM agency_affiliations WHERE id = ?').get(Number(req.params.id));
    if (!f) throw notFound();
    db.prepare("UPDATE agency_affiliations SET status = ?, note = ?, checked_at = datetime('now') WHERE id = ?").run(status, status === 'rejected' ? str(req.body?.note, 300) || null : null, f.id);
    const a = db.prepare('SELECT * FROM ambassadors WHERE id = ?').get(f.ambassador_id);
    if (status === 'verified') notifyAgency(a, 'PairMundo checked your {org} membership. Its badge now shows on your agency and your au pairs\' profiles.', { org: f.org_name });
    else notifyAgency(a, "We couldn't confirm your {org} membership. Open your partner page to see why.", { org: f.org_name });
    return { ok: true };
  }));

  // An ambassador's own numbers, shown in their app.
  api.get('/me/ambassador', requireAuth, wrap(async (req) => {
    let a = partners.partnerOf(req.user.id);
    if (!a) throw notFound();
    // Back from Stripe's set-up page: see whether their payout account is ready, and pay what's owed if it is.
    if (a.stripe_account && !a.payouts_ready && await refreshPayoutAccount(a)) {
      if (a.kind === 'distributor') await payDistributor(a); else await partners.payRewards(a);
      a = db.prepare('SELECT * FROM ambassadors WHERE id = ?').get(a.id);
    }
    const own = partners.ownView(a, req.user);
    // A partner agency sees how its au pairs are doing, and its rewards only if the admin switched them on for it.
    if (a.kind === 'agency') {
      return { kind: 'agency', code: a.code, name: a.name, link: referralLink(a), links: raceLinks(a), goal: AGENCY_AUPAIR_GOAL, network: agencyNetworkOn(), ...own,
        ...(own.earns ? { earnings: { this_month: ambassadorStats(a, new Date().toISOString().slice(0, 7)), total: ambassadorStats(a) } } : {}),
        this_month: agencyStats(a, new Date().toISOString().slice(0, 7)), total: agencyStats(a),
        space: { closed_network: !!a.closed_network, mask_contacts: !!a.mask_contacts, covers_pass: partners.coversPass(a), approve_families: !!a.approve_families,
          share_aupairs: !!a.share_aupairs, pilot_until: a.pilot_until ?? null, loop: !!a.closed_network || (!!a.covers_pass && !!a.mask_contacts), aupair_criteria: criteriaOf(a), family_criteria: criteriaOf(a, 'family_criteria'),
          aupairs: db.prepare("SELECT COUNT(*) n FROM users WHERE ref_code = ? AND role = 'aupair'").get(a.code).n,
          families: db.prepare("SELECT COUNT(*) n FROM users WHERE ref_code = ? AND role = 'family'").get(a.code).n },
        introductions: db.prepare('SELECT family_name, aupair_name, how, partner_name, created_at FROM agency_introductions WHERE ambassador_id = ? ORDER BY created_at DESC, id DESC LIMIT 200').all(a.id),
        flags: db.prepare('SELECT user_name, kind, created_at FROM agency_flags WHERE ambassador_id = ? ORDER BY created_at DESC, id DESC LIMIT 100').all(a.id),
        race: raceFor(a) };
    }
    // A flyer distributor sees their sessions and pay. Which families joined stays with the admin.
    if (a.kind === 'distributor') {
      return { kind: 'distributor', code: a.code, name: a.name, areas: areasOf(a), payouts: payoutInfo(a),
        rates: { flyer_ore: a.flyer_rate, family_ore: a.family_bonus, bonus_days: a.bonus_days },
        this_month: distributorStats(a, new Date().toISOString().slice(0, 7)), total: distributorStats(a),
        sessions: flyerSessions(a).map(({ id, area, flyers, amount_ore, delivered_on, families, paid_at, status, review_note }) => ({ id, area, flyers, amount_ore, delivered_on, families, paid: !!paid_at,
          status, review_note: status === 'rejected' ? review_note : null })) };
    }
    return { kind: 'ambassador', code: a.code, name: a.name, link: referralLink(a), ...own, rewards: AMBASSADOR_REWARDS,
      this_month: ambassadorStats(a, new Date().toISOString().slice(0, 7)), total: ambassadorStats(a), people: ambassadorPeople(a) };
  }));
  // A flyer distributor sends how many flyers they delivered, where and when. It waits for the admin's approval and
  // earns their current rate per flyer once approved.
  const myDistributor = (req) => {
    const a = db.prepare(`SELECT * FROM ambassadors WHERE ${PARTNER_OF} AND active = 1 AND kind = 'distributor'`).get(req.user.id, req.user.id);
    if (!a) throw notFound();
    return a;
  };
  api.post('/me/ambassador/sessions', requireAuth, wrap((req, res) => {
    const a = myDistributor(req);
    const f = flyerSessionFields(a, req.body);
    if (db.prepare("SELECT COUNT(*) n FROM flyer_sessions WHERE ambassador_id = ? AND status = 'pending'").get(a.id).n >= 50) {
      throw bad('You have 50 counts waiting for approval. Send more once some are approved.');
    }
    const r = db.prepare("INSERT INTO flyer_sessions (ambassador_id, area, flyers, rate_ore, amount_ore, delivered_on, note, status, submitted_by) VALUES (?,?,?,?,?,?,?,'pending',?)")
      .run(a.id, f.area, f.flyers, a.flyer_rate, f.flyers * a.flyer_rate, f.day, f.note, req.user.id);
    for (const adm of db.prepare("SELECT id FROM users WHERE role = 'admin'").all()) {
      notify(adm.id, 'ambassador', '{name} sent a flyer count to approve: {flyers} flyers in {area}.', { name: a.name, flyers: f.flyers, area: areaLabel(f.area) }, `#/admin/ambassadors/${a.id}`);
    }
    res.status(201);
    return { ok: true, id: Number(r.lastInsertRowid) };
  }));
  // A distributor, or an ambassador or agency that earns rewards, sets up where their pay goes: Stripe's own page
  // takes their bank details and ID.
  api.post('/me/ambassador/payouts', requireAuth, wrap(async (req) => {
    const a = partners.payee(req.user);
    if (!payouts || (a.kind === 'distributor' && !flyerPayouts())) throw bad('Automatic payouts are not switched on yet.');
    let account = a.stripe_account;
    if (!account) {
      account = await payouts.createAccount({ email: req.user.email, country: a.country || req.user.country, name: a.name, ambassadorId: a.id,
        what: a.kind === 'distributor' ? 'Flyer delivery' : 'Referrals' });
      db.prepare('UPDATE ambassadors SET stripe_account = ?, payouts_ready = 0 WHERE id = ?').run(account, a.id);
    }
    const back = `${publicBase()}/#/${a.kind === 'agency' ? 'agency' : 'ambassador'}`;
    return { url: await payouts.onboardingLink(account, { refreshUrl: back, returnUrl: back }) };
  }));
  // A count sent by mistake can be taken back while it still waits for approval.
  api.delete('/me/ambassador/sessions/:sid', requireAuth, wrap((req) => {
    const a = myDistributor(req);
    const s = db.prepare('SELECT * FROM flyer_sessions WHERE id = ? AND ambassador_id = ?').get(Number(req.params.sid), a.id);
    if (!s) throw notFound();
    if (s.status !== 'pending') throw bad('Only counts waiting for approval can be taken back.');
    db.prepare('DELETE FROM flyer_sessions WHERE id = ?').run(s.id);
    return { ok: true };
  }));

  // ---------- admin ----------
  // A leading ' stops spreadsheet apps from running a cell that starts like a formula.
  const csvCell = (v) => { if (v == null) return ''; let s = String(v); if (/^[=+\-@]/.test(s)) s = `'${s}`; return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  const pipelineApi = mountPipeline(api, { db, wrap, requireRole, HttpError, str, isDate, normEmail, csvCell, mailer, publicBase, hashPassword, notify, teamInviteEmail });
  const { addTeamMember } = pipelineApi;
  growthPay = pipelineApi;
  // The outreach agent: prospecting, replies and partner care up to a booked call (outreach.js).
  const outreach = mountOutreach(app, api, { db, wrap, requireRole, HttpError, str, normEmail, mailer, publicBase, notify, mailbox: outreachMailbox, brain: outreachBrain,
    syncPipeline: () => pipelineApi.syncActivations(),
    ...(now ? { now } : {}), ...(outreachResolveMx ? { resolveMx: outreachResolveMx } : {}), settleWaitingAccounts: () => partners.settleAllSuggested(), agencyStats: (a) => agencyStats(a), pendingLogins: () => partners.pendingLogins() });
  app.runOutreach = outreach.tick;
  app.outreach = outreach;
  // Calls with partners, booked and held in PairMundo instead of Google Meet (meetings.js).
  const meetings = mountMeetings(app, api, { db, wrap, requireRole, HttpError, str, normEmail, mailer, publicBase, video, outreach, ...(now ? { now } : {}), ...(meetingsFetch ? { fetchImpl: meetingsFetch } : {}) });
  app.runMeetings = meetings.tick;
  app.meetings = meetings;
  // The social agent: posts on PairMundo's Facebook Page and Instagram and answers their comments (social-agent.js).
  const socialAgent = mountSocial(app, api, { db, wrap, requireRole, HttpError, str, normEmail, mailer, publicBase, meta: socialMeta, brain: socialBrain, ...(now ? { now } : {}),
    stock: socialStock, ads: socialAds, saveMedia: (name, buf) => storage.save(name, buf, /\.mp4$/.test(name) ? 'video/mp4' : 'image/jpeg'),
    trialDays: () => trialDays(),
    appsLine: () => [liveStoreUrl(process.env.PLAY_STORE_URL) ? 'Android (Google Play)' : null, liveStoreUrl(process.env.APP_STORE_URL) ? 'iPhone (App Store)' : 'iPhone coming soon', 'the web at pairmundo.com'].filter(Boolean).join(', '),
    memberStats: () => {
      const r = db.prepare(`SELECT COALESCE(SUM(role = 'aupair'), 0) aupairs, COALESCE(SUM(role = 'family'), 0) families, COUNT(DISTINCT CASE WHEN role = 'aupair' THEN country END) countries
        FROM users WHERE role IN ('aupair', 'family') AND demo = 0 AND test_account = 0 AND suspended = 0`).get();
      const top = db.prepare(`SELECT country, role, COUNT(*) n FROM users WHERE role IN ('aupair', 'family') AND demo = 0 AND test_account = 0 AND suspended = 0 AND country IS NOT NULL
        GROUP BY country, role ORDER BY n DESC LIMIT 12`).all().map((x) => `${x.country} ${x.role === 'aupair' ? 'au pairs' : 'families'} ${x.n}`).join(', ');
      return `${r.aupairs} au pairs from ${r.countries} countries and ${r.families} host families have joined so far.${top ? ` Biggest groups: ${top}.` : ''}`;
    } });
  app.runSocial = socialAgent.tick;
  app.socialAgent = socialAgent;
  mountHiring(api, { db, wrap, requireRole, rateLimit, HttpError, str, normEmail, mailer, publicBase, notify, video, addTeamMember });
  const community = mountCommunity(api, { db, wrap, requireAuth, requireRole, HttpError, str, normEmail, hashPassword, mailer, withMedia, publicBase, notify, csvCell, shortName });
  const nearby = mountNearby(api, { db, wrap, requireAuth, requireRole, HttpError, str, tx, notify, publicUser, getUser, getProfile, blockedBetween, closedApart,
    conversationFor, mustBeReady, mustBeVerified, agencySpace, shortName, photosOf, publicBase, refuseChat, communityManagerOf: community.managerOf, logCommunity: community.logActivity, geo: geo || createGeo(db) });
  // The in-app guide: next steps per role, the first-run walkthrough, and the next-step card in the app.
  const guide = mountGuide(api, { db, wrap, requireAuth, profileGaps, passView, identityOn: () => !!identity, community, pickLang, journeyFor });
  // Hourly: ask people who checked in at a meetup that ended to rate it.
  app.sendRatingRequests = () => nearby.askForRatings();
  api.get('/admin/waitlist', requireRole('admin'), wrap(() => ({
    total: db.prepare('SELECT COUNT(*) n FROM waitlist').get().n,
    by_role: db.prepare('SELECT role, COUNT(*) n FROM waitlist GROUP BY role ORDER BY n DESC').all(),
    by_country: db.prepare('SELECT country, COUNT(*) n FROM waitlist GROUP BY country ORDER BY n DESC').all(),
    by_source: db.prepare('SELECT source, COUNT(*) n FROM waitlist GROUP BY source ORDER BY n DESC').all(),
    people: db.prepare('SELECT email, role, country, lang, source, created_at FROM waitlist ORDER BY created_at DESC, rowid DESC LIMIT 500').all(),
    signups_by_source: db.prepare("SELECT source, SUM(role = 'family') families, SUM(role = 'aupair') aupairs FROM users WHERE role != 'admin' GROUP BY source ORDER BY COUNT(*) DESC").all(),
    early_bonus: { ...earlyOffer(), accounts: db.prepare('SELECT COUNT(*) n FROM early_bonus WHERE user_id IS NOT NULL').get().n,
      redeemed: db.prepare('SELECT COUNT(*) n FROM early_bonus WHERE redeemed_at IS NOT NULL').get().n, use_by: earlyUseBy() },
    gifts: db.prepare('SELECT COUNT(*) saved, COUNT(redeemed_at) redeemed FROM ref_gifts').get(),
  })));
  // The whole list as a spreadsheet file, for emailing everyone at launch.
  api.get('/admin/waitlist.csv', requireRole('admin'), (req, res) => {
    const rows = db.prepare('SELECT email, role, country, lang, source, ref_code, created_at FROM waitlist ORDER BY created_at').all();
    res.set('Content-Disposition', 'attachment; filename="pairmundo-waitlist.csv"').type('text/csv')
      .send(['email,role,country,language,source,referral code,joined', ...rows.map((r) => [r.email, r.role, r.country, r.lang, r.source, r.ref_code, r.created_at].map(csvCell).join(','))].join('\n') + '\n');
  });

  // Launch day: an admin presses "Send launch email" and everyone hears the apps are out, in their language.
  // That is everyone on the waitlist plus every confirmed account (not admins, not suspended), once per email.
  // Each press sends up to `limit` emails one after another (Resend's free plan allows 100 a day), stops at the first
  // failure, and the next press carries on with whoever hasn't had it yet.
  // ---------- sends set up ahead of time ----------
  const futureTime = (v) => {
    const d = new Date(String(v || ''));
    if (Number.isNaN(d.getTime())) throw bad('Pick a date and time.');
    if (d.getTime() < Date.now() - 60000) throw bad('That time has already passed.');
    if (d.getTime() > Date.now() + 60 * 86400000) throw bad('Pick a time within the next 60 days.');
    return d;
  };
  const scheduledList = (kind) => db.prepare(`SELECT id, kind, payload, run_at, status, result, created_at FROM scheduled_sends
      WHERE kind = ? AND (status = 'scheduled' OR created_at >= datetime('now', '-14 days')) ORDER BY run_at DESC LIMIT 20`).all(kind)
    .map((r) => ({ ...r, payload: json.parse(r.payload, {}) }));
  api.post('/admin/scheduled/:id/cancel', requireRole('admin'), wrap((req) => {
    const n = db.prepare("UPDATE scheduled_sends SET status = 'cancelled' WHERE id = ? AND status = 'scheduled'").run(Number(req.params.id)).changes;
    if (!n) throw bad('Nothing scheduled with that number (it may have gone out already).');
    return { ok: true };
  }));
  // Until the iPhone app is out, iPhone users are sent to the website, which does everything the app does.
  const storeLinks = () => [['iPhone (App Store)', process.env.APP_STORE_URL], ['Android (Google Play)', process.env.PLAY_STORE_URL || 'https://play.google.com/store/apps/details?id=com.pairmundo.app'],
    process.env.APP_STORE_URL ? null : ['iPhone (on the web until the app is out)', `${publicBase()}/#/register`]]
    .filter((x) => x && x[1]);
  const launchRecipients = () => {
    const sent = new Set(db.prepare('SELECT email FROM launch_emails').all().map((r) => r.email));
    const seen = new Set();
    const out = [];
    for (const u of db.prepare("SELECT * FROM users WHERE role != 'admin' AND suspended = 0 AND email_verified = 1 AND demo = 0 ORDER BY created_at, id").all()) {
      const email = normEmail(u.email);
      if (seen.has(email)) continue;
      seen.add(email);
      out.push({ email, kind: 'account', user: u, role: u.role, lang: u.lang, done: sent.has(email) });
    }
    for (const w of db.prepare('SELECT * FROM waitlist ORDER BY created_at, rowid').all()) {
      if (seen.has(w.email)) continue;
      seen.add(w.email);
      out.push({ email: w.email, kind: 'waitlist', role: w.role, lang: w.lang, token: w.token, done: sent.has(w.email) });
    }
    return out;
  };
  const earlyUseBy = () => (earlyEnds() ? new Date(earlyEnds().getTime() - 86400000).toISOString().slice(0, 10) : null);
  /** The free days a family can still use, for the reminder in their email, or null. */
  const launchEarly = (r) => {
    if (r.kind === 'account') { const v = earlyView(r.user); return v && !v.redeemed && !v.expired ? v : null; }
    if (r.role !== 'family' || !earlyDays()) return null;
    const b = db.prepare('SELECT redeemed_at FROM early_bonus WHERE email = ?').get(r.email);
    const ends = earlyEnds();
    return b && !b.redeemed_at && !(ends && Date.now() >= ends.getTime()) ? { days: earlyDays(), use_by: earlyUseBy() } : null;
  };
  const launchEmailFor = (r, early = launchEarly(r)) => {
    const lang = r.lang || 'en';
    let useBy = early?.use_by || null;
    if (useBy) try { useBy = new Date(`${useBy}T00:00:00Z`).toLocaleDateString(lang, { dateStyle: 'long', timeZone: 'UTC' }); } catch { /* keep the ISO date */ }
    const links = storeLinks();
    return withMedia(launchEmail(lang, { kind: r.kind, role: r.role, email: r.email, links, earlyDays: early?.days || 0, useBy,
      leaveUrl: r.token ? `${publicBase()}/api/waitlist/leave?t=${r.token}` : null }),
    { image: 'launch-day.jpg', alt: 'PairMundo is live: swipe, match, welcome your au pair', base: publicBase(), lang,
      cta: links[0] ? { label: translate(lang, 'Get the app'), link: links[0][1] } : null });
  };
  const launchJob = { running: false, sent: 0, error: null, finished_at: null };
  const launchStatus = () => {
    const all = launchRecipients();
    const left = all.filter((r) => !r.done);
    const count = (f) => all.filter(f).length;
    return { total: all.length, sent: all.length - left.length, remaining: left.length, launch_date: launchDate(), too_early: !!launchDate() && !launched(),
      scheduled: scheduledList('launch_email'),
      store_links: storeLinks(), app_store_missing: !process.env.APP_STORE_URL,
      breakdown: { families_with_account: count((r) => r.kind === 'account' && r.role === 'family'), aupairs_with_account: count((r) => r.kind === 'account' && r.role === 'aupair'),
        waitlist_families: count((r) => r.kind === 'waitlist' && r.role === 'family'), waitlist_aupairs: count((r) => r.kind === 'waitlist' && r.role === 'aupair'),
        waitlist_other: count((r) => r.kind === 'waitlist' && !['family', 'aupair'].includes(r.role)) },
      job: { ...launchJob } };
  };
  // What each kind of person will get, in English, so the admin can read it before sending.
  const launchSamples = () => {
    const early = earlyDays() ? { days: earlyDays(), use_by: earlyUseBy() } : null;
    return [
      ['Family with an account and unused early free days', { kind: 'account', role: 'family' }, early],
      ['Family on the waitlist with early free days', { kind: 'waitlist', role: 'family', token: '…' }, early],
      ['Au pair with an account', { kind: 'account', role: 'aupair' }, null],
      ['Au pair on the waitlist', { kind: 'waitlist', role: 'aupair', token: '…' }, null],
      ['On the waitlist without saying family or au pair', { kind: 'waitlist', role: null, token: '…' }, null],
    ].map(([label, r, e]) => ({ label, ...launchEmailFor({ email: 'name@example.com', lang: 'en', ...r }, e) }));
  };
  const runLaunchEmails = async (limit) => {
    const gap = envInt('LAUNCH_EMAIL_GAP_MS', 600, 60000);
    launchJob.running = true; launchJob.sent = 0; launchJob.error = null; launchJob.finished_at = null;
    try {
      for (const r of launchRecipients().filter((x) => !x.done).slice(0, limit)) {
        // Someone could leave the list or be suspended while this runs.
        if (r.kind === 'waitlist' && !db.prepare('SELECT 1 FROM waitlist WHERE email = ?').get(r.email)) continue;
        if (r.kind === 'account' && !db.prepare('SELECT 1 FROM users WHERE id = ? AND suspended = 0').get(r.user.id)) continue;
        try {
          await mailer({ to: r.email, ...launchEmailFor(r) });
        } catch (e) {
          launchJob.error = `Stopped at ${r.email}: ${e.message}`;
          console.error('Launch email failed:', e.message);
          break;
        }
        db.prepare('INSERT OR IGNORE INTO launch_emails (email) VALUES (?)').run(r.email);
        launchJob.sent++;
        if (gap) await new Promise((res) => setTimeout(res, gap));
      }
    } finally {
      launchJob.running = false; launchJob.finished_at = new Date().toISOString();
    }
  };
  api.get('/admin/launch-email', requireRole('admin'), wrap(() => ({ ...launchStatus(), samples: launchSamples() })));
  api.post('/admin/launch-email/test', requireRole('admin'), wrap(async (req) => {
    for (const s of launchSamples()) await mailer({ to: req.user.email, subject: `[Test: ${s.label}] ${s.subject}`, text: s.text, html: s.html });
    return { ok: true, to: req.user.email, count: launchSamples().length };
  }));
  // Launch email ahead of time: it starts by itself at the chosen time (from launch day on). If the mail service stops
  // it (for example a daily limit), it carries on a day later, until everyone has it or after 14 tries.
  api.post('/admin/launch-email/schedule', requireRole('admin'), wrap((req) => {
    const at = futureTime(req.body?.at);
    if (launchDate() && at.getTime() < Date.parse(`${launchDate()}T00:00:00Z`)) throw bad(`Pick a time on or after launch day (${launchDate()}).`);
    const limit = Math.min(Math.max(Math.floor(Number(req.body?.limit)) || 5000, 1), 5000);
    const id = Number(db.prepare("INSERT INTO scheduled_sends (kind, payload, run_at, created_by) VALUES ('launch_email', ?, ?, ?)")
      .run(JSON.stringify({ limit, tries: 0 }), at.toISOString(), req.user.id).lastInsertRowid);
    return { id, run_at: at.toISOString(), ...launchStatus() };
  }));
  api.post('/admin/launch-email/send', requireRole('admin'), wrap((req) => {
    if (launchDate() && !launched()) throw new HttpError(409, `It isn't launch day yet (LAUNCH_DATE is ${launchDate()}). The email says the apps are out, so it can only go out from then.`);
    if (launchJob.running) throw new HttpError(409, 'The launch email is already sending.');
    const limit = Math.min(Math.max(Math.floor(Number(req.body?.limit)) || 100, 1), 5000);
    app.launchEmailRun = runLaunchEmails(limit).catch((e) => { launchJob.error = e.message; console.error('Launch email failed:', e); });
    return launchStatus();
  }));

  // Before launch: families on the waitlist can already make their profile on the website, so an admin can invite
  // those without an account to do it now, then remind them once (PROFILE_REMINDER_DAYS, 5 unless set, after the
  // invite). Each press sends up to `limit` emails; nobody gets the same kind twice, and anyone who has signed up since
  // is skipped.
  const reminderDays = () => envInt('PROFILE_REMINDER_DAYS', 5, 60);
  const inviteRecipients = (kind) => db.prepare(`SELECT w.* FROM waitlist w WHERE w.role = 'family'
      AND NOT EXISTS (SELECT 1 FROM users u WHERE lower(trim(u.email)) = w.email)
      AND NOT EXISTS (SELECT 1 FROM profile_invites i WHERE i.email = w.email AND i.kind = ?)
      AND NOT EXISTS (SELECT 1 FROM account_invites a WHERE a.email = w.email)
      ${kind === 'reminder' ? "AND EXISTS (SELECT 1 FROM profile_invites i WHERE i.email = w.email AND i.kind = 'invite' AND i.sent_at <= datetime('now', ?))" : ''}
    ORDER BY w.created_at, w.rowid`).all(...(kind === 'reminder' ? [kind, `-${reminderDays()} days`] : [kind]));
  const inviteEmailFor = (w, kind) => {
    const b = earlyDays() && db.prepare('SELECT redeemed_at FROM early_bonus WHERE email = ?').get(w.email);
    const signupUrl = `${publicBase()}/#/register?role=family&email=${encodeURIComponent(w.email)}`;
    return withMedia(profileInviteEmail(w.lang || 'en', { kind, email: w.email, earlyDays: b && !b.redeemed_at ? earlyDays() : 0,
      signupUrl, leaveUrl: `${publicBase()}/api/waitlist/leave?t=${w.token}` }),
    { image: 'hero-family.jpg', alt: 'Au pair profiles in the PairMundo app', base: publicBase(), lang: w.lang || 'en',
      cta: { label: translate(w.lang || 'en', 'Make our family profile'), link: signupUrl } });
  };
  const inviteStatus = () => {
    const n = (sql, ...a) => db.prepare(sql).get(...a).n;
    const families = db.prepare("SELECT * FROM users WHERE role = 'family' AND suspended = 0 AND demo = 0").all();
    const onList = new Set(db.prepare("SELECT email FROM waitlist WHERE role = 'family'").all().map((r) => r.email));
    const fromList = families.filter((u) => onList.has(normEmail(u.email)));
    return {
      waitlist_families: onList.size,
      waitlist_signed_up: fromList.length,
      waitlist_profiles_done: fromList.filter((u) => !profileGaps(u).length).length,
      family_accounts: families.length,
      family_profiles_done: families.filter((u) => !profileGaps(u).length).length,
      invited: n("SELECT COUNT(*) n FROM profile_invites WHERE kind = 'invite'"),
      reminded: n("SELECT COUNT(*) n FROM profile_invites WHERE kind = 'reminder'"),
      invite_ready: inviteRecipients('invite').length,
      reminder_ready: inviteRecipients('reminder').length,
      reminder_days: reminderDays(),
      samples: ['invite', 'reminder'].map((kind) => ({ kind, ...inviteEmailFor({ email: 'name@example.com', lang: 'en', token: '…' }, kind) })),
    };
  };
  api.get('/admin/profile-invites', requireRole('admin'), wrap(() => inviteStatus()));
  api.post('/admin/profile-invites/send', requireRole('admin'), wrap(async (req) => {
    const kind = req.body?.kind === 'reminder' ? 'reminder' : 'invite';
    const limit = Math.min(Math.max(Math.floor(Number(req.body?.limit)) || 100, 1), 1000);
    let sent = 0; let error = null;
    for (const w of inviteRecipients(kind).slice(0, limit)) {
      try { await mailer({ to: w.email, ...inviteEmailFor(w, kind) }); } catch (e) { error = `Stopped at ${w.email}: ${e.message}`; console.error('Profile invite failed:', e.message); break; }
      db.prepare('INSERT OR IGNORE INTO profile_invites (email, kind) VALUES (?,?)').run(w.email, kind);
      sent++;
    }
    return { ...inviteStatus(), sent, error };
  }));
  api.post('/admin/profile-invites/test', requireRole('admin'), wrap(async (req) => {
    const { samples } = inviteStatus();
    for (const m of samples) await mailer({ to: req.user.email, subject: `[Test: ${m.kind}] ${m.subject}`, text: m.text, html: m.html });
    return { ok: true, to: req.user.email, count: samples.length };
  }));

  // Turning the waitlist into profiles: everyone on the waitlist with no account gets a personal link to finish the
  // profile we start from what they told us (role, country, language, the flyer or ambassador that brought them,
  // a family's early free days). The account is made only when they open the link and choose a password, so nobody
  // is visible or matchable before that. One reminder with a fresh link goes out PROFILE_REMINDER_DAYS after the
  // invite. Links work for ACCOUNT_INVITE_DAYS (30 unless set). Nothing goes out until an admin presses a button.
  const accountLinkDays = () => envInt('ACCOUNT_INVITE_DAYS', 30, 365);
  const noAccount = 'NOT EXISTS (SELECT 1 FROM users u WHERE lower(trim(u.email)) = w.email)';
  const accountRecipients = (kind) => (kind === 'reminder'
    ? db.prepare(`SELECT w.* FROM waitlist w JOIN account_invites a ON a.email = w.email WHERE ${noAccount}
        AND a.claimed_at IS NULL AND a.reminded_at IS NULL AND a.invited_at <= datetime('now', ?) ORDER BY a.invited_at, w.rowid`).all(`-${reminderDays()} days`)
    : db.prepare(`SELECT w.* FROM waitlist w WHERE ${noAccount}
        AND NOT EXISTS (SELECT 1 FROM account_invites a WHERE a.email = w.email) ORDER BY w.created_at, w.rowid`).all());
  const accountEmailFor = (w, kind, token) => {
    const b = w.role === 'family' && earlyDays() && db.prepare('SELECT redeemed_at FROM early_bonus WHERE email = ?').get(w.email);
    return accountInviteEmail(w.lang || 'en', { kind, role: w.role, email: w.email, linkDays: accountLinkDays(), earlyDays: b && !b.redeemed_at ? earlyDays() : 0,
      link: `${publicBase()}/#/claim/${token}`, leaveUrl: `${publicBase()}/api/waitlist/leave?t=${w.token}`, assetBase: publicBase() });
  };
  const accountStatus = () => {
    const n = (sql, ...a) => db.prepare(sql).get(...a).n;
    const ready = accountRecipients('invite');
    const byRole = (r) => ready.filter((w) => (w.role || null) === r).length;
    return {
      waitlist: n('SELECT COUNT(*) n FROM waitlist'),
      waitlist_with_account: n(`SELECT COUNT(*) n FROM waitlist w WHERE NOT ${noAccount}`),
      invited: n('SELECT COUNT(*) n FROM account_invites'),
      reminded: n('SELECT COUNT(*) n FROM account_invites WHERE reminded_at IS NOT NULL'),
      finished: n('SELECT COUNT(*) n FROM account_invites WHERE claimed_at IS NOT NULL'),
      expired: n("SELECT COUNT(*) n FROM account_invites WHERE claimed_at IS NULL AND expires_at <= datetime('now')"),
      invite_ready: ready.length,
      invite_ready_by_role: { family: byRole('family'), aupair: byRole('aupair'), unknown: byRole(null) },
      reminder_ready: accountRecipients('reminder').length,
      reminder_days: reminderDays(),
      link_days: accountLinkDays(),
      samples: [['invite', 'family'], ['invite', 'aupair'], ['invite', null], ['reminder', 'family']]
        .map(([kind, role]) => ({ kind, role, ...accountEmailFor({ email: 'name@example.com', lang: 'en', token: '…', role }, kind, '…') })),
    };
  };
  api.get('/admin/account-invites', requireRole('admin'), wrap(() => accountStatus()));
  api.post('/admin/account-invites/send', requireRole('admin'), wrap(async (req) => {
    const kind = req.body?.kind === 'reminder' ? 'reminder' : 'invite';
    const limit = Math.min(Math.max(Math.floor(Number(req.body?.limit)) || 100, 1), 1000);
    let sent = 0; let error = null;
    for (const w of accountRecipients(kind).slice(0, limit)) {
      // A new token every time: only its hash is kept, and a reminder makes the first link stop working.
      const token = randomBytes(24).toString('base64url');
      const expires = `+${accountLinkDays()} days`;
      try { await mailer({ to: w.email, ...accountEmailFor(w, kind, token) }); } catch (e) { error = `Stopped at ${w.email}: ${e.message}`; console.error('Account invite failed:', e.message); break; }
      if (kind === 'reminder') db.prepare("UPDATE account_invites SET token_hash = ?, expires_at = datetime('now', ?), reminded_at = datetime('now') WHERE email = ?").run(hashToken(token), expires, w.email);
      else db.prepare("INSERT INTO account_invites (email, token_hash, expires_at) VALUES (?, ?, datetime('now', ?))").run(w.email, hashToken(token), expires);
      sent++;
    }
    return { ...accountStatus(), sent, error };
  }));
  api.post('/admin/account-invites/test', requireRole('admin'), wrap(async (req) => {
    const { samples } = accountStatus();
    for (const m of samples) await mailer({ to: req.user.email, subject: `[Test: ${m.kind}, ${m.role || 'role not given'}] ${m.subject}`, text: m.text, html: m.html });
    return { ok: true, to: req.user.email, count: samples.length };
  }));

  // Ambassadors: create them, see what each code brought in, and record payouts.
  const ambassadorFields = (body, a = {}) => {
    const name = 'name' in body ? str(body.name, 120) : a.name;
    if (!name) throw bad('Name is required.');
    let userId = a.user_id ?? null;
    let inviteEmail = a.invite_email ?? null;
    if ('account_email' in body) {
      const email = normEmail(body.account_email);
      if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw bad('Enter a valid email.');
      const user = email ? db.prepare('SELECT id, role FROM users WHERE lower(trim(email)) = ?').get(email) : null;
      if (user?.role === 'admin') throw bad('That email belongs to an admin account.');
      // No account with that email yet: they're invited to create one, and it's linked when they confirm the email.
      userId = user?.id ?? null;
      inviteEmail = email && !user ? email : null;
    }
    const text = (k, max) => (k in body ? str(body[k], max) || null : a[k] ?? null);
    // Free days of the pass for families who sign up with the code. Families already signed up keep what they got.
    const giftDays = 'gift_days' in body ? Number(body.gift_days || 0) : Number(a.gift_days ?? 0);
    if (!Number.isInteger(giftDays) || giftDays < 0 || giftDays > 365) throw bad('Gift days are a whole number from 0 to 365.');
    // A distributor's pay is entered in kronor and kept in öre.
    const kr = (k, label) => {
      if (!(k in body)) return Number(a[k] ?? (k === 'flyer_rate' ? 100 : 5000));
      const n = Math.round(Number(String(body[k]).replace(',', '.')) * 100);
      if (!Number.isFinite(n) || n < 0 || n > 1000000) throw bad(`${label} is an amount in kronor, like 1 or 0.50.`);
      return n;
    };
    const bonusDays = 'bonus_days' in body ? Number(body.bonus_days) : Number(a.bonus_days ?? 28);
    if (!Number.isInteger(bonusDays) || bonusDays < 0 || bonusDays > 365) throw bad('The bonus period is a whole number of days, from 0 to 365.');
    let areas = a.areas ?? [];
    if ('areas' in body) {
      areas = [...new Set((Array.isArray(body.areas) ? body.areas : String(body.areas ?? '').split(/[\s,]+/)).map((x) => String(x).trim().toLowerCase()).filter(Boolean))];
      if (areas.some((x) => !/^[a-z0-9][a-z0-9-]{0,39}$/.test(x))) throw bad('Areas are flyer sources like door-nacka, separated by commas.');
    }
    const kind = 'kind' in body ? (['agency', 'distributor'].includes(body.kind) ? body.kind : 'ambassador') : a.kind ?? 'ambassador';
    if (kind === 'agency' && userId && db.prepare('SELECT role FROM users WHERE id = ?').get(userId)?.role !== 'agency') {
      throw bad('That email belongs to an au pair or family account. The agency needs its own agency account with another email.');
    }
    const side = 'works_as' in body ? (['sending', 'host', 'both'].includes(body.works_as) ? body.works_as : null) : a.network_side ?? null;
    let site = a.website ?? null;
    if ('website' in body) {
      site = str(body.website, 200) || null;
      if (site && !/^https?:\/\//i.test(site)) site = `https://${site}`;
    }
    return { name, country: text('country', 2)?.toUpperCase() ?? null, contact: text('contact', 200), notes: text('notes', 2000), user_id: userId,
      contact_name: text('contact_name', 120), phone: text('phone', 40), website: site, network_side: side,
      earns_rewards: 'earns_rewards' in body ? (body.earns_rewards ? 1 : 0) : Number(a.earns_rewards ?? 0),
      active: 'active' in body ? (body.active ? 1 : 0) : Number(a.active ?? 1), gift_days: giftDays, kind, invite_email: inviteEmail,
      flyer_rate: kr('flyer_rate', 'Pay per flyer'), family_bonus: kr('family_bonus', 'Pay per family'), bonus_days: bonusDays, areas: JSON.stringify(areas),
      ...Object.fromEntries(['closed_network', 'mask_contacts', 'covers_pass', 'approve_families', 'share_aupairs', 'takes_families'].map((k) => [k, k in body ? (body[k] ? 1 : 0) : Number(a[k] ?? 0)])),
      pilot_until: 'pilot_until' in body ? (/^\d{4}-\d{2}-\d{2}$/.test(String(body.pilot_until ?? '')) ? String(body.pilot_until) : null) : a.pilot_until ?? null };
  };
  /** Emails someone without an account an invite to create one, so they can see their code's numbers. */
  const sendAmbassadorInvite = (a) => {
    // Agencies and ambassadors have their own sign-up pages; the au pair and family one would make the wrong account.
    const page = a.kind === 'agency' ? 'agency-signup' : `ambassador-signup${a.kind === 'distributor' ? '?for=flyers&' : '?'}`;
    const signup = `${publicBase()}/#/${page}${a.kind === 'agency' ? '?' : ''}email=${encodeURIComponent(a.invite_email)}`;
    Promise.resolve(mailer({ to: a.invite_email, ...withMedia(ambassadorInviteEmail({ ...a, link: referralLink(a), signup, email: a.invite_email }),
      a.kind === 'agency' ? { image: 'agency-profile-guide.jpg', alt: 'PairMundo profile guide for agencies', placement: 'bottom', base: publicBase(), link: `${publicBase()}/media/PairMundo-profile-guide-for-agencies.pdf`, caption: 'Open the full guide (PDF)' }
        : { image: 'swipe-match-chat.jpg', alt: 'Swipe, match and chat in the PairMundo app', placement: 'bottom', base: publicBase() }) }))
      .catch((e) => console.error('Email failed:', e.message));
  };
  /**
   * The onboarding email, sent once per account as soon as its email is confirmed: by the code, by a reset code, or
   * straight away when Apple, Google, a reference link or a waitlist link proved it. Each kind of account gets its own
   * next steps (welcomeEmail). Staff accounts (admins, partner managers) and Community Managers get their own welcome
   * when they're added, and demo or test accounts get none.
   */
  const welcome = (user) => {
    const u = getUser(user.id);
    if (!u?.email_verified || u.welcomed_at || u.demo || u.test_account || !['aupair', 'family', 'agency', 'ambassador'].includes(u.role)) return;
    if (!db.prepare("UPDATE users SET welcomed_at = datetime('now') WHERE id = ? AND welcomed_at IS NULL").run(u.id).changes) return;
    const a = ['agency', 'ambassador'].includes(u.role)
      ? db.prepare(`SELECT code, kind, contact_name FROM ambassadors WHERE ${PARTNER_OF} AND active = 1 ORDER BY user_id = ? DESC LIMIT 1`).get(u.id, u.id, u.id) : null;
    const pending = u.role === 'agency' && !a ? partners.pendingLogin(u.id) : null;
    const mail = welcomeEmail(u.lang || 'en', { role: u.role, kind: a?.kind, name: u.name, contact: a?.contact_name, code: a?.code ?? null,
      agency: pending?.agency ?? null, status: pending ? 'joining' : null, base: publicBase() });
    Promise.resolve(mailer({ to: u.email, ...mail, ...(['agency', 'ambassador'].includes(u.role) ? { replyTo: PARTNER_REPLY_TO() } : {}) }))
      .catch((e) => console.error('Welcome email failed:', e.message));
  };
  /** Links an account to the code it was invited to, once its email is confirmed. */
  const claimInvite = (user) => {
    const a = db.prepare('SELECT id, code, kind FROM ambassadors WHERE user_id IS NULL AND invite_email = ?').get(normEmail(user.email));
    // An au pair or family who signed up with the agency's email is not the agency's account.
    if (!a || (a.kind === 'agency' && user.role !== 'agency')) return;
    db.prepare('UPDATE ambassadors SET user_id = ?, invite_email = NULL WHERE id = ?').run(user.id, a.id);
    partnerLinked(user.id, a.code);
  };
  /** Tells an agency or ambassador account that its code is ready, the first time it is linked to one. */
  const partnerLinked = (userId, code) => {
    const role = getUser(userId)?.role;
    if (role === 'agency') notify(userId, 'agency', 'Your agency code {code} is ready. Share it with your au pairs.', { code }, '#/agency');
    if (role === 'agency') claimAgencyInvites(userId, code);
    const kind = db.prepare('SELECT kind FROM ambassadors WHERE code = ?').get(code)?.kind;
    if (role === 'ambassador' && kind === 'distributor') notify(userId, 'ambassador', 'Your flyer delivery page is ready. Your sessions and pay show there.', {}, '#/ambassador');
    else if (role === 'ambassador') notify(userId, 'ambassador', 'Your ambassador code {code} is ready. Share it to start earning.', { code }, '#/ambassador');
  };
  partners.setPartnerLinked(partnerLinked);
  api.get('/admin/ambassadors', requireRole('admin'), wrap((req) => {
    const month = monthParam(req.query.month);
    return { month, rewards: AMBASSADOR_REWARDS,
      // Agency and ambassador accounts without a code (from before sign-up made one), each with a suggestion.
      partner_accounts: partners.waitingAccounts(),
      // People who asked to sign in to an agency that's already on PairMundo.
      pending_logins: partners.pendingLogins(),
      ambassadors: db.prepare('SELECT id FROM ambassadors ORDER BY active DESC, created_at DESC, id DESC').all().map((a) => adminAmbassador(a.id, month, false)),
      // Flyer counts distributors sent that wait for the admin's approval, oldest first.
      pending_sessions: db.prepare(`SELECT s.id, s.ambassador_id, a.name, a.code, s.area, s.flyers, s.rate_ore, s.amount_ore, s.delivered_on, s.note, s.created_at
        FROM flyer_sessions s JOIN ambassadors a ON a.id = s.ambassador_id WHERE s.status = 'pending' ORDER BY s.created_at, s.id`).all() };
  }));
  api.post('/admin/ambassadors', requireRole('admin'), wrap((req, res) => {
    const code = referralCode(req.body?.code);
    if (!code) throw bad('A code is 3 to 24 letters, numbers or dashes, like ANACO.');
    const f = ambassadorFields(req.body);
    // Linking an account that made its own code at sign-up replaces that code, while nobody has used it.
    if (f.user_id) partners.releaseAutoCode(f.user_id);
    if (db.prepare('SELECT 1 FROM ambassadors WHERE code = ?').get(code)) throw new HttpError(409, 'That code is already taken.');
    // Added by the admin, so already reviewed. An ambassador added here signed the agreement on paper.
    const r = db.prepare(`INSERT INTO ambassadors (code, name, country, contact, notes, user_id, active, gift_days, kind, invite_email, flyer_rate, family_bonus, bonus_days, areas, closed_network, mask_contacts, covers_pass, approve_families, share_aupairs, pilot_until, takes_families,
        contact_name, phone, website, network_side, earns_rewards, reviewed_at, agreed_at, agreement) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,datetime('now'),?,?)`)
      .run(code, f.name, f.country, f.contact, f.notes, f.user_id, f.active, f.gift_days, f.kind, f.invite_email, f.flyer_rate, f.family_bonus, f.bonus_days, f.areas, f.closed_network, f.mask_contacts, f.covers_pass, f.approve_families, f.share_aupairs, f.pilot_until, f.takes_families,
        f.contact_name, f.phone, f.website, f.network_side, f.earns_rewards, f.kind === 'ambassador' ? new Date().toISOString().replace('T', ' ').slice(0, 19) : null, f.kind === 'ambassador' ? 'Added by the admin (agreement signed on paper)' : null);
    if (f.user_id) partnerLinked(f.user_id, code);
    if (f.invite_email) sendAmbassadorInvite({ ...f, code });
    res.status(201);
    return adminAmbassador(r.lastInsertRowid);
  }));
  api.get('/admin/ambassadors/:id', requireRole('admin'), wrap((req) => adminAmbassador(req.params.id, monthParam(req.query.month))));
  // The code can't change: the people who joined with it keep pointing at it.
  api.post('/admin/ambassadors/:id', requireRole('admin'), wrap((req) => {
    const a = adminAmbassador(req.params.id, null, false);
    const f = ambassadorFields(req.body || {}, a);
    if (f.user_id && f.user_id !== a.user_id) partners.releaseAutoCode(f.user_id);
    db.prepare('UPDATE ambassadors SET name = ?, country = ?, contact = ?, notes = ?, user_id = ?, active = ?, gift_days = ?, kind = ?, invite_email = ?, flyer_rate = ?, family_bonus = ?, bonus_days = ?, areas = ?, closed_network = ?, mask_contacts = ?, covers_pass = ?, approve_families = ?, share_aupairs = ?, pilot_until = ?, takes_families = ?, contact_name = ?, phone = ?, website = ?, network_side = ?, earns_rewards = ? WHERE id = ?')
      .run(f.name, f.country, f.contact, f.notes, f.user_id, f.active, f.gift_days, f.kind, f.invite_email, f.flyer_rate, f.family_bonus, f.bonus_days, f.areas, f.closed_network, f.mask_contacts, f.covers_pass, f.approve_families, f.share_aupairs, f.pilot_until, f.takes_families, f.contact_name, f.phone, f.website, f.network_side, f.earns_rewards, a.id);
    if (f.user_id && f.user_id !== a.user_id) partnerLinked(f.user_id, a.code);
    // Saving the form again doesn't re-send; a new email (or ?resend=1) does.
    if (f.invite_email && (f.invite_email !== a.invite_email || req.query.resend)) sendAmbassadorInvite({ ...f, code: a.code });
    return adminAmbassador(a.id);
  }));
  // After paying an ambassador, mark what they earned up to the end of that month (or everything) as paid.
  api.post('/admin/ambassadors/:id/paid', requireRole('admin'), wrap((req) => {
    const a = adminAmbassador(req.params.id, null, false);
    const month = monthParam(req.body?.month);
    const m = month ? [month] : [];
    const mark = (table, when, w = '') => db.prepare(`UPDATE ${table} SET paid_at = datetime('now') WHERE ambassador_id = ? AND paid_at IS NULL${w}${month ? ` AND ${when} <= ?` : ''}`).run(a.id, ...m).changes;
    const owedBefore = a.kind === 'distributor' ? distributorStats(a).owed_ore : 0;
    // Counts still waiting for approval (or turned down) aren't paid with the rest.
    const marked = mark('referral_rewards', "strftime('%Y-%m', created_at)", ' AND payout_id IS NULL') + mark('flyer_sessions', 'substr(delivered_on, 1, 7)', " AND status = 'approved' AND payout_id IS NULL") + mark('flyer_bonuses', "strftime('%Y-%m', joined_at)", ' AND payout_id IS NULL');
    const out = adminAmbassador(a.id);
    // A distributor hears that their pay went out, with how much.
    const paidOre = owedBefore - (a.kind === 'distributor' ? out.stats.owed_ore : 0);
    if (a.kind === 'distributor' && a.user_id && paidOre > 0) {
      notify(a.user_id, 'ambassador', 'PairMundo paid you {amount} for your flyer deliveries. Thank you!', { amount: krText(paidOre) }, '#/ambassador');
    }
    return { marked, ...out };
  }));
  // A flyer distributor's delivery session: the admin logs it after spot-checking a few streets, and it earns the
  // distributor's current rate per flyer.
  api.post('/admin/ambassadors/:id/sessions', requireRole('admin'), wrap((req, res) => {
    const a = adminAmbassador(req.params.id, null, false);
    const f = flyerSessionFields(a, req.body);
    db.prepare("INSERT INTO flyer_sessions (ambassador_id, area, flyers, rate_ore, amount_ore, delivered_on, note, reviewed_at) VALUES (?,?,?,?,?,?,?,datetime('now'))")
      .run(a.id, f.area, f.flyers, a.flyer_rate, f.flyers * a.flyer_rate, f.day, f.note);
    res.status(201);
    return adminAmbassador(a.id);
  }));
  // A count the distributor sent: the admin approves it (correcting the number of flyers if the spot-check found
  // fewer), and it earns the rate it was sent at and is owed until the next payout; or turns it down with a reason.
  api.post('/admin/ambassadors/:id/sessions/:sid/review', requireRole('admin'), wrap(async (req) => {
    const a = adminAmbassador(req.params.id, null, false);
    const s = db.prepare('SELECT * FROM flyer_sessions WHERE id = ? AND ambassador_id = ?').get(Number(req.params.sid), a.id);
    if (!s) throw notFound();
    if (s.status !== 'pending') throw bad('That count was already reviewed.');
    const decision = req.body?.decision;
    if (decision === 'approve') {
      const flyers = req.body?.flyers == null || req.body.flyers === '' ? s.flyers : Number(req.body.flyers);
      if (!Number.isInteger(flyers) || flyers < 1 || flyers > s.flyers) throw bad('Approve a whole number of flyers, at most the number they sent.');
      db.prepare("UPDATE flyer_sessions SET status = 'approved', flyers = ?, amount_ore = ?, reviewed_at = datetime('now') WHERE id = ?").run(flyers, flyers * s.rate_ore, s.id);
      if (a.user_id) {
        notify(a.user_id, 'ambassador', 'Your count of {flyers} flyers in {area} was approved. {amount} is added to your pay.',
          { flyers, area: areaLabel(s.area), amount: krText(flyers * s.rate_ore) }, '#/ambassador');
      }
    } else if (decision === 'reject') {
      const note = str(req.body?.note, 300);
      if (!note) throw bad('Say why, so they know what to fix.');
      db.prepare("UPDATE flyer_sessions SET status = 'rejected', review_note = ?, reviewed_at = datetime('now') WHERE id = ?").run(note, s.id);
      if (a.user_id) notify(a.user_id, 'ambassador', "Your count of {flyers} flyers in {area} wasn't approved. Open your page to see why.", { flyers: s.flyers, area: areaLabel(s.area) }, '#/ambassador');
    } else throw bad('Approve or reject it.');
    // With automatic payouts on and their account set up, the approved pay goes out right away.
    const payout = decision === 'approve' && (await refreshPayoutAccount(a)) ? await payDistributor(a) : null;
    return { payout, ...adminAmbassador(a.id) };
  }));
  // Send a distributor what they're owed now (family bonuses, or a payout that failed), instead of waiting for the hour.
  api.post('/admin/ambassadors/:id/payout', requireRole('admin'), wrap(async (req) => {
    const a = adminAmbassador(req.params.id, null, false);
    if (!flyerPayouts()) throw bad('Automatic payouts are off. Set FLYER_PAYOUTS=stripe on the server (see DEPLOY.md).');
    if (!a.stripe_account) throw bad("They haven't set up their payout account yet. They do it from their pay page.");
    if (!(await refreshPayoutAccount(a))) throw bad("Their payout account isn't ready yet: Stripe is still waiting for their details.");
    const payout = await payDistributor(a);
    if (!payout) throw bad('Nothing is owed to them right now.');
    return { payout, ...adminAmbassador(a.id) };
  }));
  // A session logged by mistake can go, until it's paid. Families it brought in move to another session in the same
  // area if there is one, or drop out.
  api.delete('/admin/ambassadors/:id/sessions/:sid', requireRole('admin'), wrap((req) => {
    const a = adminAmbassador(req.params.id, null, false);
    const s = db.prepare('SELECT * FROM flyer_sessions WHERE id = ? AND ambassador_id = ?').get(Number(req.params.sid), a.id);
    if (!s) throw notFound();
    if (s.paid_at) throw bad('That session is already paid.');
    db.prepare('DELETE FROM flyer_bonuses WHERE session_id = ? AND paid_at IS NULL').run(s.id);
    db.prepare('DELETE FROM flyer_sessions WHERE id = ?').run(s.id);
    return adminAmbassador(a.id);
  }));
  // The monthly payout sheet: one row per ambassador.
  api.get('/admin/ambassadors.csv', requireRole('admin'), (req, res) => {
    const month = monthParam(req.query.month);
    const usd = (c) => (c / 100).toFixed(2);
    // Flyer distributors are paid in kronor, from their own page.
    const rows = db.prepare("SELECT * FROM ambassadors WHERE kind <> 'distributor' ORDER BY code").all().map((a) => {
      const s = ambassadorStats(a, month);
      return [a.code, a.name, a.country, a.contact, a.active ? 'yes' : 'no', s.waitlist, s.aupairs, s.families, s.profiles, s.passes, s.placements, usd(s.earned_cents), usd(s.owed_cents)];
    });
    res.set('Content-Disposition', `attachment; filename="pairmundo-ambassadors-${month || 'all-time'}.csv"`).type('text/csv')
      .send([`code,name,country,contact,active,waitlist,au pairs,families,au pair profiles,family passes,placements,earned ${month || 'all time'} (USD),owed now (USD)`,
        ...rows.map((r) => r.map(csvCell).join(','))].join('\n') + '\n');
  });
  api.get('/admin/backup', requireRole('admin'), wrap(() => backups.status()));
  api.post('/admin/backup', requireRole('admin'), wrap(async () => {
    if (!backups.enabled) throw bad(backups.status().problem);
    try { await backups.run(); } catch (e) { throw bad(`Backup failed: ${e.message}`); }
    return backups.status();
  }));
  // Who counts as a real member in admin numbers: not demo (app store review, staff training), not a team test account
  // the admin marked, and not suspended. Real members are then split by how far they got: signed up, confirmed their
  // email, and a complete profile (a photo and a few words, the same as needed to like anyone).
  const REAL = "u.role IN ('aupair', 'family') AND u.demo = 0 AND u.test_account = 0 AND u.suspended = 0";
  const FAKE_IDS = '(SELECT id FROM users WHERE demo = 1 OR test_account = 1)';
  const HAS_PHOTO = "(json_array_length(coalesce(u.photos, '[]')) > 0 OR u.photo_url IS NOT NULL)";
  const HAS_BIO = `trim(coalesce(CASE u.role WHEN 'aupair' THEN (SELECT bio FROM aupair_profiles WHERE user_id = u.id)
    ELSE (SELECT bio FROM family_profiles WHERE user_id = u.id) END, '')) <> ''`;
  const STAGES = `COUNT(*) signed_up, COALESCE(SUM(u.email_verified = 1), 0) confirmed,
    COALESCE(SUM(u.email_verified = 1 AND ${HAS_PHOTO} AND ${HAS_BIO}), 0) complete`;
  api.get('/admin/stats', requireRole('admin'), wrap(() => {
    const n = (q, ...a) => db.prepare(q).get(...a).n;
    const stages = (role) => db.prepare(`SELECT ${STAGES} FROM users u WHERE ${REAL} AND u.role = ?`).get(role);
    return {
      aupairs: stages('aupair'),
      families: stages('family'),
      left_out: {
        suspended: n("SELECT COUNT(*) n FROM users WHERE role IN ('aupair', 'family') AND demo = 0 AND test_account = 0 AND suspended = 1"),
        test: n("SELECT COUNT(*) n FROM users WHERE role != 'admin' AND test_account = 1 AND demo = 0"),
        demo: n("SELECT COUNT(*) n FROM users WHERE role != 'admin' AND demo = 1"),
      },
      pending_verification: n(`SELECT COUNT(*) n FROM users u WHERE ${REAL} AND u.email_verified = 1 AND u.id_verified = 0`),
      pending_certificates: n("SELECT COUNT(*) n FROM certificate_proofs WHERE status = 'pending'"),
      // The outreach agent: what waits for Badji (held = money, contracts, odd cases) and drafts to approve.
      outreach_held: n("SELECT COUNT(*) n FROM outreach_messages WHERE direction = 'out' AND status = 'held'"),
      outreach_waiting: n("SELECT COUNT(*) n FROM outreach_messages WHERE direction = 'out' AND status IN ('held', 'draft', 'failed')"),
      // The social agent: posts and comment replies waiting for an OK, and comments only Badji should answer.
      social_waiting: socialAgent.waiting().total,
      open_requests: n(`SELECT COUNT(*) n FROM match_requests WHERE status = 'pending' AND from_user NOT IN ${FAKE_IDS} AND to_user NOT IN ${FAKE_IDS}`),
      matches: n(`SELECT COUNT(*) n FROM match_requests WHERE status = 'accepted' AND from_user NOT IN ${FAKE_IDS} AND to_user NOT IN ${FAKE_IDS}`),
      placements_active: n(`SELECT COUNT(*) n FROM placements WHERE status IN ('confirmed','active') AND family_id NOT IN ${FAKE_IDS} AND aupair_id NOT IN ${FAKE_IDS}`),
      placements_completed: n(`SELECT COUNT(*) n FROM placements WHERE status = 'completed' AND family_id NOT IN ${FAKE_IDS} AND aupair_id NOT IN ${FAKE_IDS}`),
      reviews: n(`SELECT COUNT(*) n FROM reviews WHERE reviewer_id NOT IN ${FAKE_IDS} AND reviewee_id NOT IN ${FAKE_IDS}`),
      open_reports: n("SELECT COUNT(*) n FROM reports WHERE status = 'open'"),
      contact_suspended: db.prepare('SELECT COUNT(*) n FROM users WHERE suspended = 1 AND contact_suspended_at IS NOT NULL').get().n,
      waitlist: n('SELECT COUNT(*) n FROM waitlist'),
      sitter_interest: Object.fromEntries([...SITTER_ANSWERS, null].map((a) => [a ?? 'unanswered',
        n(`SELECT COUNT(*) n FROM users u JOIN family_profiles f ON f.user_id = u.id WHERE ${REAL} AND u.role = 'family' AND f.wants_sitter ${a ? '= ?' : 'IS NULL'}`, ...(a ? [a] : []))])),
      by_country: db.prepare(`SELECT u.country, u.role, ${STAGES} FROM users u WHERE ${REAL} GROUP BY u.country, u.role ORDER BY signed_up DESC`).all(),
    };
  }));
  api.get('/admin/users', requireRole('admin'), wrap((req) => {
    const like = `%${req.query.q || ''}%`;
    return {
      // Demo accounts (app store review, staff training) are hidden unless the admin asks for them (?demo=1).
      users: db.prepare(`SELECT * FROM users WHERE role != 'admin' AND (name LIKE ? OR email LIKE ?)${req.query.demo === '1' ? '' : ' AND demo = 0'} ORDER BY created_at DESC LIMIT 200`).all(like, like)
        .map((u) => ({ ...publicUser(u, req.user), email: u.email, suspended: !!u.suspended, demo: !!u.demo, test_account: !!u.test_account, email_verified: !!u.email_verified,
          rating: ratingSummary(u.id), source: u.source, pass_ends_at: u.role === 'family' ? activePass(u.id)?.ends_at ?? null : undefined })),
      demo_hidden: req.query.demo === '1' ? 0 : db.prepare("SELECT COUNT(*) n FROM users WHERE role != 'admin' AND demo = 1").get().n,
    };
  }));
  api.post('/admin/users/:id', requireRole('admin'), wrap((req) => {
    const u = getUser(req.params.id);
    if (!u || u.role === 'admin') throw notFound();
    const map = { id_verified: 'id_verified', references_checked: 'references_checked', background_checked: 'background_checked', suspended: 'suspended', test_account: 'test_account' };
    const sets = Object.keys(map).filter((k) => k in (req.body || {}));
    // An admin can give a family a free pass (for example to test, or as a goodwill gesture).
    const passDays = Number(req.body?.grant_pass_days);
    if (passDays > 0 && passDays <= 400 && u.role === 'family') { grantPass(u.id, 'admin', null, passDays); if (!sets.length) return { ...publicUser(getUser(u.id), req.user), pass: passView(u) }; }
    if (!sets.length) throw bad('Nothing to change.');
    db.prepare(`UPDATE users SET ${sets.map((k) => `${map[k]} = ?`).join(', ')} WHERE id = ?`).run(...sets.map((k) => (req.body[k] ? 1 : 0)), u.id);
    if (req.body.suspended) db.prepare('DELETE FROM sessions WHERE user_id = ?').run(u.id);
    // Lifting a suspension by hand also ends a contact-details suspension or ban.
    if ('suspended' in req.body && !req.body.suspended) db.prepare('UPDATE users SET contact_suspended_at = NULL, contact_suspended_until = NULL WHERE id = ?').run(u.id);
    if (sets.some((k) => !['suspended', 'test_account'].includes(k) && req.body[k])) notify(u.id, 'verification', 'Your profile has a new verification badge.', {}, '#/profile');
    if (req.body.id_verified) checkProfileReward(u.id);
    const after = getUser(u.id);
    return { ...publicUser(after, req.user), suspended: !!after.suspended, test_account: !!after.test_account };
  }));
  api.get('/admin/reports', requireRole('admin'), wrap(() => ({
    reports: db.prepare(`SELECT rp.*, ru.name reporter_name, tu.name target_name, rv.comment review_comment, rv.hidden review_hidden,
          mt.title meetup_title, mt.status meetup_status
        FROM reports rp JOIN users ru ON ru.id = rp.reporter_id LEFT JOIN users tu ON tu.id = rp.target_user_id
        LEFT JOIN reviews rv ON rv.id = rp.review_id LEFT JOIN meetups mt ON mt.id = rp.meetup_id ORDER BY rp.status = 'open' DESC, rp.created_at DESC`).all(),
  })));
  api.post('/admin/reports/:id', requireRole('admin'), wrap((req) => {
    const rp = db.prepare('SELECT * FROM reports WHERE id = ?').get(Number(req.params.id));
    if (!rp) throw notFound();
    const status = req.body?.status;
    if (!['open', 'resolved', 'dismissed'].includes(status)) throw bad('Unknown status.');
    tx(db, () => {
      db.prepare('UPDATE reports SET status = ? WHERE id = ?').run(status, rp.id);
      if (rp.review_id && 'hide_review' in req.body) db.prepare('UPDATE reviews SET hidden = ? WHERE id = ?').run(req.body.hide_review ? 1 : 0, rp.review_id);
      if (rp.meetup_id && 'hide_meetup' in req.body) db.prepare('UPDATE meetups SET status = ? WHERE id = ?').run(req.body.hide_meetup ? 'hidden' : 'open', rp.meetup_id);
    });
    return { ok: true };
  }));

  // The agency page update email to every active agency (first sent in November 2026, now for agencies who joined since):
  // the admin sees who gets it and the text, then sends it once.
  const agencyUpdateMail = (a) => {
    const to = (a.user_id && db.prepare('SELECT email FROM users WHERE id = ?').get(a.user_id)?.email) || a.invite_email || null;
    const link = a.user_id ? `${publicBase()}/#/agency` : `${publicBase()}/#/agency-signup?email=${encodeURIComponent(to || '')}`;
    return { to, ...withMedia(agencyUpdateEmail({ name: a.name, link, code: a.user_id ? a.code : null }), { image: 'agency-profile-guide.jpg', alt: 'PairMundo profile guide for agencies', placement: 'bottom', base: publicBase(), link: `${publicBase()}/media/PairMundo-profile-guide-for-agencies.pdf`, caption: 'Open the full guide (PDF)' }) };
  };
  const agencyUpdatePending = () => db.prepare("SELECT * FROM ambassadors WHERE kind = 'agency' AND active = 1 AND demo = 0 AND update_emailed_at IS NULL ORDER BY name").all();
  api.get('/admin/agency-update', requireRole('admin'), wrap(() => {
    const rows = agencyUpdatePending().map((a) => ({ id: a.id, code: a.code, name: a.name, ...agencyUpdateMail(a) }));
    const sample = rows.find((r) => r.to);
    return { recipients: rows.map(({ id, code, name, to }) => ({ id, code, name, to })),
      sample: sample ? { to: sample.to, subject: sample.subject, text: sample.text, html: sample.html, attachment: '/media/PairMundo-profile-guide-for-agencies.pdf' } : null };
  }));
  api.post('/admin/agency-update', requireRole('admin'), wrap(() => {
    let sent = 0;
    const missing = [];
    for (const a of agencyUpdatePending()) {
      const m = agencyUpdateMail(a);
      if (!m.to) { missing.push(a.name); continue; }
      db.prepare("UPDATE ambassadors SET update_emailed_at = datetime('now') WHERE id = ?").run(a.id);
      Promise.resolve(mailer(m)).catch((e) => console.error('Email failed:', e.message));
      sent++;
    }
    return { sent, missing };
  }));

  // ---------- agencies that are short of au pairs ----------
  // Every partner agency is meant to have at least NUDGE_TARGET au pairs on PairMundo. The admin sees the
  // active ones with fewer than NUDGE_BELOW and writes to each from their own mailbox, offering to upload the agency's
  // list for it once, for free, and then pastes that list on the agency's page (POST /admin/ambassadors/:id/invites):
  // everyone on it gets the agency's invitation, tagged to its code.
  const NUDGE_BELOW = 10;
  const NUDGE_TARGET = 50;
  api.get('/admin/agency-nudge', requireRole('admin'), wrap(() => {
    const rows = db.prepare(`SELECT a.*, u.email account_email,
        (SELECT COUNT(*) FROM users m WHERE m.ref_code = a.code AND m.role = 'aupair' AND m.demo = 0 AND m.test_account = 0 AND m.suspended = 0 AND m.id IS NOT a.user_id) aupairs,
        (SELECT COUNT(*) FROM users m WHERE m.ref_code = a.code AND m.role = 'family' AND m.demo = 0 AND m.test_account = 0 AND m.suspended = 0 AND m.id IS NOT a.user_id) families,
        (SELECT COUNT(*) FROM agency_family_invites i WHERE i.ambassador_id = a.id) invited,
        (SELECT COUNT(*) FROM waitlist w WHERE w.ref_code = a.code) waitlist
      FROM ambassadors a LEFT JOIN users u ON u.id = a.user_id WHERE a.kind = 'agency' AND a.active = 1 AND a.demo = 0 ORDER BY a.created_at, a.name`).all();
    const short = rows.filter((a) => a.aupairs < NUDGE_BELOW).sort((x, y) => x.aupairs - y.aupairs);
    return { agencies: rows.length, below: NUDGE_BELOW, target: NUDGE_TARGET, one_pager: '/media/PairMundo-we-upload-your-au-pairs.pdf', reply_to: PARTNER_REPLY_TO(), short: short.map((a) => {
      const to = a.account_email || a.invite_email || null;
      const signup = a.user_id ? null : `${publicBase()}/#/agency-signup${to ? `?email=${encodeURIComponent(to)}` : ''}`;
      return { id: a.id, code: a.code, name: a.name, country: a.country, created_at: a.created_at, account: !!a.user_id, email: to, emailed_at: a.nudge_emailed_at,
        aupairs: a.aupairs, families: a.families, invited: a.invited, waitlist: a.waitlist,
        ...nudgeMedia(agencyUploadOfferEmail({ name: a.name, code: a.code, signup, aupairs: a.aupairs, target: NUDGE_TARGET, onePager: `${publicBase()}/media/PairMundo-we-upload-your-au-pairs.pdf` })) };
    }) };
  }));
  // Sends the offer from PairMundo's server, as the admin previewed (and maybe edited) it: from Badji's name, with the
  // one-pager attached and replies going to Badji's own inbox (PARTNERS_REPLY_TO).
  const PARTNER_REPLY_TO = () => process.env.PARTNERS_REPLY_TO || 'badji@pairmundo.com';
  // The one-pager on how the free upload works, embedded under the words and opening the PDF.
  const nudgeMedia = (mail) => withMedia(mail, { image: 'we-upload-your-au-pairs.jpg', alt: "We'll put your au pairs on PairMundo for you: how it works",
    placement: 'bottom', base: publicBase(), link: `${publicBase()}/media/PairMundo-we-upload-your-au-pairs.pdf`, caption: 'Open the one-pager (PDF)' });
  // What the agency will see, for the admin's preview, with any edits they made.
  api.post('/admin/agency-nudge/preview', requireRole('admin'), wrap((req) => ({
    html: nudgeMedia({ subject: str(req.body?.subject, 200) || '', text: typeof req.body?.text === 'string' ? req.body.text.slice(0, 10000) : '' }).html })));
  api.post('/admin/agency-nudge/:id/send', requireRole('admin'), wrap(async (req) => {
    const a = db.prepare("SELECT a.*, u.email account_email FROM ambassadors a LEFT JOIN users u ON u.id = a.user_id WHERE a.id = ? AND a.kind = 'agency'").get(Number(req.params.id));
    if (!a) throw notFound();
    const to = a.account_email || a.invite_email;
    if (!to) throw bad('This agency has no email yet. Add one under the agency first.');
    const subject = str(req.body?.subject, 200);
    const text = typeof req.body?.text === 'string' ? req.body.text.trim().slice(0, 10000) : '';
    if (!subject || !text) throw bad('The email needs a subject and a message.');
    await mailer({ to, replyTo: PARTNER_REPLY_TO(), fromName: 'Badji from PairMundo', ...nudgeMedia({ subject, text }) });
    db.prepare("UPDATE ambassadors SET nudge_emailed_at = datetime('now') WHERE id = ?").run(a.id);
    return { sent: true, to, reply_to: PARTNER_REPLY_TO() };
  }));
  // The admin uploads an agency's list: one person per line, with an email, an optional name, and "au pair" or
  // "family" (otherwise the default role). Each one gets the agency's invitation, as if the agency had sent it.
  api.post('/admin/ambassadors/:id/invites', requireRole('admin'), wrap((req) => {
    const a = db.prepare("SELECT * FROM ambassadors WHERE id = ? AND kind = 'agency'").get(Number(req.params.id));
    if (!a) throw notFound();
    const lines = String(req.body?.list || '').split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    if (!lines.length) throw bad('Paste at least one line with an email.');
    if (lines.length > 1000) throw bad('Up to 1,000 lines at a time.');
    const fallback = req.body?.role === 'aupair' ? 'aupair' : 'family';
    let invited = 0; let already = 0; const skipped = [];
    for (const line of lines) {
      const email = normEmail(line.match(/[^\s,;<>"']+@[^\s,;<>"']+\.[^\s,;<>"']+/)?.[0] || '');
      if (!email) { skipped.push(line); continue; }
      const rest = line.replace(/[^\s,;<>"']+@[^\s,;<>"']+\.[^\s,;<>"']+/, ' ');
      const role = /au[\s-]?pair/i.test(rest) ? 'aupair' : /famil|host/i.test(rest) ? 'family' : fallback;
      const name = rest.replace(/au[\s-]?pairs?|host\s*famil(y|ies)|famil(y|ies)/ig, ' ').replace(/[\t,;<>"']+/g, ' ').replace(/\s+/g, ' ').trim() || null;
      if (inviteForAgency(a, { email, name, role })) invited++; else already++;
    }
    return { invited, already, skipped };
  }));

  // ---------- the Founding Partner Race (4 to 23 November 2026) ----------
  // Partner agencies race to get the most finished au pair profiles live before launch. Once the admin announces it,
  // every agency sees it on its agency page with its own code, links, count and place, and gets a notification.
  const RACE = { starts: '2026-11-04', spotlight_by: '2026-11-13', ends: '2026-11-23', launch: '2026-11-24', goal: 10, top: 3 };
  // The one-pagers made for single agencies, by code. Everyone else gets the general one.
  const RACE_ONE_PAGERS = { YAIJ: 'YAIJ', ALPHA: 'Alpha-Academy', AUPAIRBELGIUM: 'Au-Pair-Belgium' };
  const raceAnnounced = () => !!db.prepare("SELECT 1 FROM ambassadors WHERE kind = 'agency' AND race_notified_at IS NOT NULL").get();
  const raceLive = () => new Date().toISOString().slice(0, 10) <= RACE.ends;
  /** Every active agency's finished profiles, most first. */
  const raceStandings = () => db.prepare("SELECT * FROM ambassadors WHERE kind = 'agency' AND active = 1 AND demo = 0").all()
    .map((x) => ({ id: x.id, name: x.name, profiles: agencyStats(x).profiles })).sort((x, y) => y.profiles - x.profiles);
  const raceLinks = (a) => ({ aupair: `${publicBase()}/?ref=${encodeURIComponent(a.code)}#/register?role=aupair`,
    family: `${publicBase()}/?ref=${encodeURIComponent(a.code)}#/register?role=family` });
  /** What an agency sees of the race: its count, its place and how many more profiles it needs for the top 3. */
  const raceFor = (a) => {
    if (!raceAnnounced() || !raceLive()) return null;
    const all = raceStandings();
    const profiles = all.find((x) => x.id === a.id)?.profiles ?? agencyStats(a).profiles;
    const rank = 1 + all.filter((x) => x.profiles > profiles).length;
    const third = all.filter((x) => x.id !== a.id)[RACE.top - 1]?.profiles ?? 0;
    return { ...RACE, profiles, rank, agencies: all.length, to_top: rank <= RACE.top ? 0 : third - profiles + 1,
      // Host agencies in a Closed Loop pilot also win 3 extra free months; sending agencies are free already.
      extra_months: !!a.closed_network || (!!a.covers_pass && !!a.mask_contacts),
      links: raceLinks(a), one_pager: `/media/race/PairMundo-Founding-Partner-Race${RACE_ONE_PAGERS[a.code] ? `-${RACE_ONE_PAGERS[a.code]}` : ''}.pdf` };
  };
  const RACE_NOTE = '🏁 The Founding Partner Race is on! Get 10 au pair profiles live with your code {code} by Friday 13 November for a spotlight on our Instagram and Facebook. The top 3 agencies on 23 November are in our launch ads. See where you stand.';
  api.get('/admin/agency-race', requireRole('admin'), wrap(() => {
    const standings = raceStandings();
    const rows = db.prepare("SELECT a.*, u.email account_email FROM ambassadors a LEFT JOIN users u ON u.id = a.user_id WHERE a.kind = 'agency' AND a.active = 1 AND a.demo = 0 ORDER BY a.name").all();
    return { ...RACE, live: raceLive(), announced: raceAnnounced(),
      sample: translate('en', RACE_NOTE, { code: '[their code]' }),
      recipients: rows.map((a) => ({ id: a.id, code: a.code, name: a.name, account: !!a.user_id, email: a.account_email || a.invite_email || null,
        notified_at: a.race_notified_at, profiles: standings.find((x) => x.id === a.id)?.profiles ?? 0 })) };
  }));
  // Tells every agency with an account that hasn't been told yet. Agencies that get an account later can be told by sending again.
  api.post('/admin/agency-race', requireRole('admin'), wrap(() => {
    if (!raceLive()) throw bad('The race is over.');
    const pending = db.prepare("SELECT * FROM ambassadors WHERE kind = 'agency' AND active = 1 AND demo = 0 AND user_id IS NOT NULL AND race_notified_at IS NULL ORDER BY name").all();
    tx(db, () => {
      for (const a of pending) {
        db.prepare("UPDATE ambassadors SET race_notified_at = datetime('now') WHERE id = ?").run(a.id);
        notify(a.user_id, 'agency', RACE_NOTE, { code: a.code }, '#/agency');
      }
    });
    const skipped = db.prepare("SELECT name FROM ambassadors WHERE kind = 'agency' AND active = 1 AND demo = 0 AND user_id IS NULL ORDER BY name").all().map((r) => r.name);
    return { sent: pending.length, agencies: pending.map((a) => a.name), skipped };
  }));

  // ---------- short notes to agencies in the app ----------
  // The admin writes a note (e.g. "Families in Stockholm are looking for European au pairs"), ticks the agencies
  // with an account it is for, and each gets it in its notifications (bell) and as a push, linking to its agency page.
  // {code} in the note becomes the agency's own code. Sending agencies and those working both ways are ticked by default.
  const ANNOUNCE_SAMPLE = '🇸🇪 Host families in Stockholm (Danderyd, Täby, Lidingö, Bromma, Nacka) are looking for European au pairs. Invite your European candidates with your code {code}, or reply to Badji with a list and we\'ll invite them for you.';
  const announceable = () => db.prepare(`SELECT a.*, u.email account_email FROM ambassadors a JOIN users u ON u.id = a.user_id
    WHERE a.kind = 'agency' AND a.active = 1 AND a.demo = 0 ORDER BY a.name`).all();
  api.get('/admin/agency-announce', requireRole('admin'), wrap(() => ({
    sample: ANNOUNCE_SAMPLE,
    agencies: announceable().map((a) => ({ id: a.id, code: a.code, name: a.name, country: a.country, email: a.account_email,
      side: a.network_side || null, suggested: a.network_side !== 'host' })),
    history: db.prepare('SELECT id, text, agencies, sent, created_at FROM agency_announcements ORDER BY id DESC LIMIT 10').all()
      .map((h) => ({ ...h, agencies: json.parse(h.agencies) })),
  })));
  api.post('/admin/agency-announce', requireRole('admin'), wrap((req) => {
    const text = str(req.body?.text, 400);
    if (!text || text.length < 10) throw bad('Write a note of at least 10 characters.');
    const ids = new Set((Array.isArray(req.body?.ids) ? req.body.ids : []).map(Number));
    const to = announceable().filter((a) => ids.has(a.id));
    if (!to.length) throw bad('Pick at least one agency with an account.');
    tx(db, () => {
      for (const a of to) notify(a.user_id, 'agency', text, { code: a.code }, '#/agency');
      db.prepare('INSERT INTO agency_announcements (text, agencies, sent, created_by) VALUES (?,?,?,?)')
        .run(text, JSON.stringify(to.map((a) => a.name)), to.length, req.user.id);
    });
    return { sent: to.length, agencies: to.map((a) => a.name) };
  }));

  // ---------- messages from the admin to members ----------
  // The admin writes a message, picks who it is for (families, au pairs, agencies, ambassadors, narrowed by country,
  // city or the agency code they joined with, or named people by email) and presses Send. Each person gets it in their
  // notifications (bell), as a push on their phone and as a card at the top of the app until they close it. Ticking
  // "Also email it" sends it by email too, with a picture, a button and an unsubscribe link; people who unsubscribed or
  // turned news emails off in Account don't get the email. Demo and suspended accounts never get anything.
  // {name} in the message becomes each person's first name. Nothing goes out until the admin presses Send.
  const MESSAGE_ROLES = { family: 'Host families', aupair: 'Au pairs', agency: 'Agencies', ambassador: 'Ambassadors' };
  const MESSAGE_IMAGES = ['swipe-match-chat.jpg', 'spot-our-ads-christmas.jpg', 'hero-family.jpg', 'hero-aupair.jpg', 'sweden-families-want-european-aupairs.jpg', 'agency-profile-guide.jpg', 'we-upload-your-au-pairs.jpg', 'launch-day.jpg', 'community-meetups.jpg', 'nearby-map.jpg', 'hiring-family-growth-lead.jpg'];
  const MESSAGE_SAMPLE = 'Hi {name}! 🎄 Our Christmas challenge is on: spot a PairMundo ad around town this December, snap a photo and share it with us. The best spots win a prize.\n\nBadji';
  const newsLink = (link) => {
    const l = str(link, 500);
    if (!l) return null;
    if (/^#\/[\w\-/?=&%.]*$/.test(l)) return l;
    if (/^https:\/\/[^\s<>"']+$/.test(l)) return l;
    throw bad('The link must be an app page like #/discover or a web address starting with https://.');
  };
  const absoluteLink = (l) => (l?.startsWith('#') ? `${publicBase()}/${l}` : l);
  const personalize = (text, u) => text.replace(/\{name\}/g, firstName(u.name) || translate(u.lang || 'en', 'there'));
  /** Who a message would go to. audience: { roles, country, city, agency } or { people: "emails, one per line" }. */
  const messageAudience = (a = {}) => {
    const base = "u.role != 'admin' AND u.suspended = 0 AND u.demo = 0";
    if (typeof a.people === 'string' && a.people.trim()) {
      const wanted = [...new Set((a.people.match(/[^\s,;<>"']+@[^\s,;<>"']+\.[^\s,;<>"']+/g) || []).map(normEmail))].slice(0, 500);
      if (!wanted.length) return { users: [], missing: [] };
      const users = db.prepare(`SELECT u.* FROM users u WHERE ${base} AND u.email IN (${wanted.map(() => '?').join(',')}) ORDER BY u.name`).all(...wanted)
        .filter((u) => !isDemoEmail(u.email));
      const found = new Set(users.map((u) => normEmail(u.email)));
      return { users, missing: wanted.filter((e) => !found.has(e)) };
    }
    const roles = (Array.isArray(a.roles) ? a.roles : []).filter((r) => r in MESSAGE_ROLES);
    if (!roles.length) return { users: [], missing: [] };
    const where = [base, `u.role IN (${roles.map(() => '?').join(',')})`]; const params = [...roles];
    const country = str(a.country, 2)?.toUpperCase();
    if (country) { where.push('u.country = ?'); params.push(country); }
    const city = str(a.city, 80);
    if (city) { where.push('u.city LIKE ?'); params.push(`%${city}%`); }
    const agency = str(a.agency, 40)?.toUpperCase();
    if (agency) { where.push('upper(u.ref_code) = ?'); params.push(agency); }
    const users = db.prepare(`SELECT u.* FROM users u WHERE ${where.join(' AND ')} ORDER BY u.created_at, u.id`).all(...params)
      .filter((u) => !isDemoEmail(u.email));
    return { users, missing: [] };
  };
  const audienceSummary = ({ users, missing }) => ({
    count: users.length,
    by_role: Object.fromEntries(Object.keys(MESSAGE_ROLES).map((r) => [r, users.filter((u) => u.role === r).length]).filter(([, n]) => n)),
    emailable: users.filter((u) => u.email_verified && u.news_emails !== 0).length,
    opted_out: users.filter((u) => u.news_emails === 0).length,
    with_phone: users.filter((u) => db.prepare('SELECT 1 FROM push_tokens WHERE user_id = ?').get(u.id)).length,
    sample: users.slice(0, 12).map((u) => ({ id: u.id, name: u.name, role: u.role, country: u.country })),
    missing,
  });
  const newsToken = (u) => {
    if (u.news_token) return u.news_token;
    const t = randomBytes(18).toString('base64url');
    db.prepare('UPDATE users SET news_token = ? WHERE id = ?').run(t, u.id);
    return t;
  };
  const newsEmail = (m, u) => {
    const lang = u.lang || 'en';
    const text = `${personalize(m.text, u)}${m.link ? `\n\n${absoluteLink(m.link)}` : ''}\n\n${translate(lang, "Don't want news emails from PairMundo? Unsubscribe here: {url}", { url: `${publicBase()}/api/news/unsubscribe?t=${newsToken(u)}` })}`;
    return withMedia({ to: u.email, subject: m.subject || 'News from PairMundo', text },
      { image: m.image || MESSAGE_IMAGES[0], alt: 'PairMundo', base: publicBase(), lang,
        cta: { label: translate(lang, 'Open PairMundo'), link: absoluteLink(m.link) || publicBase() } });
  };
  // Emails go one at a time, a little apart, so a long list stays under the mail service's rate limit. The first
  // failure (often the daily limit) stops the batch; "Email the rest" carries on with whoever is still pending.
  const newsJob = { running: false, error: null };
  const drainNews = async () => {
    if (newsJob.running) return;
    newsJob.running = true; newsJob.error = null;
    try {
      for (;;) {
        const r = db.prepare("SELECT r.message_id, r.user_id FROM admin_message_recipients r WHERE r.email_status = 'pending' ORDER BY r.message_id, r.user_id LIMIT 1").get();
        if (!r) break;
        const m = db.prepare('SELECT * FROM admin_messages WHERE id = ?').get(r.message_id);
        const u = getUser(r.user_id);
        const set = (s) => db.prepare('UPDATE admin_message_recipients SET email_status = ? WHERE message_id = ? AND user_id = ?').run(s, r.message_id, r.user_id);
        if (!u || u.news_emails === 0 || !u.email_verified) { set(u?.news_emails === 0 ? 'opted_out' : 'skipped'); continue; }
        try { await mailer(newsEmail(m, u)); set('sent'); } catch (e) { newsJob.error = String(e.message).slice(0, 300); console.error('News email failed:', e.message); break; }
        await new Promise((res) => setTimeout(res, Number(process.env.INVITE_GAP_MS ?? 600)));
      }
    } finally { newsJob.running = false; }
  };
  const messageHistory = () => db.prepare(`SELECT m.id, m.subject, m.text, m.link, m.audience, m.email, m.sent, m.created_at,
      (SELECT COUNT(*) FROM admin_message_recipients r WHERE r.message_id = m.id AND r.seen_at IS NOT NULL) seen,
      (SELECT COUNT(*) FROM admin_message_recipients r WHERE r.message_id = m.id AND r.email_status = 'sent') emailed,
      (SELECT COUNT(*) FROM admin_message_recipients r WHERE r.message_id = m.id AND r.email_status = 'pending') email_pending
    FROM admin_messages m WHERE m.audience NOT LIKE '%"contact_warning"%' ORDER BY m.id DESC LIMIT 20`).all().map((h) => ({ ...h, audience: json.parse(h.audience, {}) }));
  const readMessage = (body) => {
    const text = str(body?.text, 1500);
    if (!text || text.length < 10) throw bad('Write a message of at least 10 characters.');
    const email = !!body?.email;
    const subject = str(body?.subject, 120);
    if (email && !subject) throw bad('Give the email a subject.');
    const image = MESSAGE_IMAGES.includes(body?.image) ? body.image : MESSAGE_IMAGES[0];
    return { text, subject, email, image, link: newsLink(body?.link) };
  };
  api.get('/admin/messages', requireRole('admin'), wrap(() => ({
    sample: MESSAGE_SAMPLE, roles: MESSAGE_ROLES, images: MESSAGE_IMAGES.map((f) => ({ file: f, url: `/media/email/${f}` })),
    countries: db.prepare("SELECT country, COUNT(*) n FROM users WHERE role != 'admin' AND demo = 0 AND country IS NOT NULL GROUP BY country ORDER BY n DESC").all(),
    agencies: db.prepare("SELECT code, name FROM ambassadors WHERE kind = 'agency' AND active = 1 AND demo = 0 ORDER BY name").all(),
    history: messageHistory(), job: { ...newsJob }, scheduled: scheduledList('message'),
  })));
  api.post('/admin/messages/preview', requireRole('admin'), wrap((req) => audienceSummary(messageAudience(req.body?.audience))));
  // Sends the message to the admin alone (in the app and by email), to check it before everyone gets it.
  api.post('/admin/messages/test', requireRole('admin'), wrap(async (req) => {
    const m = readMessage(req.body);
    notify(req.user.id, 'news', personalize(m.text, req.user), {}, m.link);
    await mailer(newsEmail(m, req.user));
    return { to: req.user.email };
  }));
  api.post('/admin/messages', requireRole('admin'), wrap((req) => {
    const m = readMessage(req.body);
    const audience = req.body?.audience || {};
    const { users } = messageAudience(audience);
    if (!users.length) throw bad('Nobody matches who you picked.');
    if (req.body?.send_at) {
      const at = futureTime(req.body.send_at);
      const id = Number(db.prepare("INSERT INTO scheduled_sends (kind, payload, run_at, created_by) VALUES ('message', ?, ?, ?)")
        .run(JSON.stringify({ ...m, audience }), at.toISOString(), req.user.id).lastInsertRowid);
      return { scheduled: id, run_at: at.toISOString(), count: users.length };
    }
    return sendMessageNow(m, audience, req.user.id);
  }));
  const sendMessageNow = (m, audience, by) => {
    const { users } = messageAudience(audience);
    if (!users.length) return { id: null, sent: 0, emailing: 0, opted_out: 0 };
    const saved = { ...audience, people: typeof audience.people === 'string' ? `${users.length} named` : undefined };
    const id = tx(db, () => {
      const mid = Number(db.prepare('INSERT INTO admin_messages (subject, text, link, image, audience, email, sent, created_by) VALUES (?,?,?,?,?,?,?,?)')
        .run(m.subject, m.text, m.link, m.image, JSON.stringify(saved), m.email ? 1 : 0, users.length, by).lastInsertRowid);
      for (const u of users) {
        const status = !m.email ? null : u.news_emails === 0 ? 'opted_out' : u.email_verified ? 'pending' : 'skipped';
        db.prepare('INSERT INTO admin_message_recipients (message_id, user_id, email_status) VALUES (?,?,?)').run(mid, u.id, status);
        notify(u.id, 'news', personalize(m.text, u), {}, m.link);
      }
      return mid;
    });
    if (m.email) drainNews();
    const n = (s) => db.prepare('SELECT COUNT(*) n FROM admin_message_recipients WHERE message_id = ? AND email_status = ?').get(id, s).n;
    return { id, sent: users.length, emailing: n('pending'), opted_out: n('opted_out') };
  };
  // Carries on with emails that are still waiting, e.g. after the mail service's daily limit.
  api.post('/admin/messages/resume', requireRole('admin'), wrap(() => {
    drainNews();
    return { pending: db.prepare("SELECT COUNT(*) n FROM admin_message_recipients WHERE email_status = 'pending'").get().n };
  }));

  // The newest message from PairMundo this member hasn't closed yet, shown as a card at the top of the app.
  // Without one, au pairs and families get their next step from the guide (guide.js) in the same card, so the app
  // already in the stores shows it. The website has its own getting-started card and asks with ?guide=0.
  api.get('/news', requireAuth, wrap((req) => {
    const m = db.prepare(`SELECT m.* FROM admin_messages m JOIN admin_message_recipients r ON r.message_id = m.id
      WHERE r.user_id = ? AND r.seen_at IS NULL AND m.created_at >= datetime('now', '-30 days') ORDER BY m.id DESC LIMIT 1`).get(req.user.id);
    if (m) return { news: { id: m.id, title: m.subject || null, text: personalize(m.text, req.user), link: m.link, created_at: m.created_at } };
    return { news: req.query.guide === '0' ? null : guide.newsFor(req.user) };
  }));
  api.post('/news/:id/seen', requireAuth, wrap((req) => {
    const step = /^step-([a-z0-9_]+)$/.exec(req.params.id);
    if (step) { guide.snooze(req.user, step[1]); return { ok: true }; }
    db.prepare("UPDATE admin_message_recipients SET seen_at = datetime('now') WHERE message_id = ? AND user_id = ? AND seen_at IS NULL").run(Number(req.params.id), req.user.id);
    return { ok: true };
  }));
  api.get('/news/unsubscribe', wrap((req, res) => {
    const t = String(req.query.t || '');
    const u = t ? db.prepare('SELECT id FROM users WHERE news_token = ?').get(t) : null;
    if (u) db.prepare('UPDATE users SET news_emails = 0 WHERE id = ?').run(u.id);
    const lang = pickLang(req.get('accept-language')) || 'en';
    res.type('html').send(`<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/legal.css"><main><h1>PairMundo</h1><p>${
      translate(lang, u ? "You're unsubscribed. We won't send you news emails. You still get emails about your account, and you can turn news back on in Account and safety." : 'This link is not valid.')}</p><p><a href="/">pairmundo.com</a></p></main>`);
  }));

  app.use('/api', api);
  app.use('/api', (_req, res) => res.status(404).json({ error: 'Not found.' }));
  app.use('/uploads', (_req, res, next) => { res.set('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'"); next(); },
    express.static(UPLOAD_DIR, { maxAge: '7d', fallthrough: false }));
  mountSeo(app, { db, publicBase }); // robots.txt, sitemap.xml, /about and the au pair pages per country
  app.use(express.static(PUBLIC_DIR, { extensions: ['html'] })); // /privacy and /terms
  app.get(/^\/(?!api).*/, (_req, res) => res.sendFile(join(PUBLIC_DIR, 'index.html')));

  app.use((err, _req, res, _next) => {
    if (err instanceof HttpError || (err.status && err.status < 500)) return res.status(err.status).json({ error: err.message, ...(err.code ? { code: err.code } : {}) });
    if (err.type === 'entity.parse.failed') return res.status(400).json({ error: 'Invalid JSON.' });
    console.error(err);
    res.status(500).json({ error: 'Something went wrong.' });
  });

  /** Sends whatever was scheduled for now or earlier. index.js calls it every minute. */
  const runScheduled = async () => {
    const due = db.prepare("SELECT * FROM scheduled_sends WHERE status = 'scheduled' AND run_at <= ? ORDER BY run_at, id").all(new Date().toISOString());
    for (const job of due) {
      // Claim it first, so two ticks never send the same thing twice.
      if (!db.prepare("UPDATE scheduled_sends SET status = 'running' WHERE id = ? AND status = 'scheduled'").run(job.id).changes) continue;
      const p = json.parse(job.payload, {});
      const finish = (status, result) => db.prepare('UPDATE scheduled_sends SET status = ?, result = ? WHERE id = ?').run(status, result, job.id);
      try {
        if (job.kind === 'message') {
          const r = sendMessageNow(p, p.audience || {}, job.created_by);
          finish('done', `Sent to ${r.sent}${r.emailing ? `, emailing ${r.emailing}` : ''}`);
        } else if (job.kind === 'launch_email') {
          if (launchDate() && !launched()) { db.prepare("UPDATE scheduled_sends SET status = 'scheduled', run_at = ? WHERE id = ?").run(`${launchDate()}T00:00:00.000Z`, job.id); continue; }
          if (launchJob.running) { db.prepare("UPDATE scheduled_sends SET status = 'scheduled', run_at = ? WHERE id = ?").run(new Date(Date.now() + 5 * 60000).toISOString(), job.id); continue; }
          await runLaunchEmails(p.limit || 5000);
          const left = launchStatus().remaining;
          const tries = (p.tries || 0) + 1;
          if (left && tries < 14) {
            db.prepare('INSERT INTO scheduled_sends (kind, payload, run_at, created_by) VALUES (?,?,?,?)')
              .run('launch_email', JSON.stringify({ ...p, tries }), new Date(Date.now() + 86400000).toISOString(), job.created_by);
          }
          finish(launchJob.error ? 'failed' : 'done', `${launchJob.sent} sent${launchJob.error ? `; ${launchJob.error}` : ''}${left ? `; ${left} left${tries < 14 ? ', carrying on in 24 hours' : ''}` : ''}`);
        } else finish('failed', `Unknown kind ${job.kind}`);
      } catch (e) {
        console.error('Scheduled send failed:', e.message);
        finish('failed', String(e.message).slice(0, 300));
      }
    }
  };
  app.runScheduled = runScheduled;
  return app;
}

function setCookie(res, token) {
  const secure = process.env.NODE_ENV === 'production' ? '; Secure' : '';
  res.set('Set-Cookie', `sid=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${30 * 86400}${secure}`);
}
