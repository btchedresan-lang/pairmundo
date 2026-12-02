// Hiring through PairMundo itself: a public job page with an application form, then the admin's applicant list with
// screening scores, a paid test task the candidate answers on PairMundo, an interview on PairMundo's video calls, and
// a Hire button that turns the candidate into a partner manager.
import { randomBytes } from 'node:crypto';
import { withMedia } from './mailer.js';

/** Open roles, shown at pairmundo.com/#/careers and #/jobs/<slug>. Set open to false to stop new applications.
 *  apply: 'full' (default: CV, screening questions, test task, interview), 'short' (contact details and the job's own
 *  questions) or 'signup' (no application: the page links to signup_url). pay is private: never sent to the public page.
 *  Every role belongs to one of our markets: country (or a list in countries) is where applicants must live, region
 *  how the page names it.
 *  A role open in several cities lists them in locations instead, and applicants pick one. */
/** Europe for remote roles: the EU, the EEA, Switzerland and the UK. */
const EUROPE = ['AT', 'BE', 'BG', 'HR', 'CY', 'CZ', 'DK', 'EE', 'FI', 'FR', 'DE', 'GR', 'HU', 'IE', 'IT', 'LV', 'LT', 'LU', 'MT', 'NL', 'PL', 'PT', 'RO', 'SK', 'SI', 'ES', 'SE', 'IS', 'LI', 'NO', 'CH', 'GB'];

export const JOBS = {
  // Revenue is families buying the Family Pass, so this role is measured on paid families. It started as a
  // Philippines-only agency partnerships role (old slug in JOB_ALIASES); agency outreach is now its secondary part.
  'family-growth-lead': {
    open: true,
    countries: EUROPE, region: 'Europe',
    title: 'Family Growth Lead',
    meta: 'Remote from Europe · Part-time (20 hours a week) · Base + commission on every paying family',
    about: 'PairMundo is an app where au pairs and host families find each other, with ID checks and two-way reviews. Families pay for a Family Pass to message matches and propose a placement; au pairs never pay. We launched in Sweden in November 2026 and are a small, early-stage US company.',
    role: 'You bring us paying host families. Most of the work is remote B2B in English: companies that offer childcare or au pairs as an employee benefit, relocation and expat firms, and international schools, who pass PairMundo on to the families they look after. You also reach families directly in our host markets, starting with Sweden, and keep our au pair agencies sending au pairs. You are measured on one number: new paying families each month.',
    tasks: [
      'Find companies whose people need childcare: employers who hire from abroad, relocation and expat firms, and international schools, starting in Sweden and then other European host countries such as Spain',
      'Email them, follow up, book 15-minute calls and run them in English',
      'Set each partner up with their own code (it gives their families free Family Pass days and tracks who joins) and the materials to share it',
      'Check that each partner\'s families sign up and buy a pass, and fix what gets in the way',
      'Reach host families directly where it works: expat and parents\' groups, school newsletters and local events',
      'Keep our au pair agencies active, so families always have au pairs to choose from (a smaller part of the role)',
      'Send a short Friday report: new paying families, placements started, and your pipeline',
    ],
    needs: [
      '2+ years in B2B sales, partnerships, business development or account management',
      'Excellent written and spoken English. Swedish, Spanish or another European language is a plus',
      'Comfortable with spreadsheets, CRMs, mail-merge tools and video calls',
      'About 20 hours a week, Monday to Friday, mostly on your own schedule. You are online for replies and calls 2 hours a day between 15:00 and 17:00 Central European Time',
      'You live in Europe and can invoice us as a freelancer or through your own company',
      'A plus: experience in HR, relocation, education, childcare or the au pair industry',
    ],
    hours_label: 'I can work about 20 hours a week, Monday to Friday, and be online 15:00 to 17:00 Central European Time',
    years_label: 'Years of B2B sales, partnerships or business development',
    campaign_question: 'Tell us about a time you brought in customers or partners: who you reached out to, how many, what came of it, and what you changed to do better.',
    objection_by: 'An HR manager',
    // Shown on the public page. The amounts stay private: the admin sees them on each applicant.
    pay_public: [
      'A monthly base, plus uncapped commission on every family you bring in who buys a Family Pass, and a bonus each time one of their au pairs starts',
      'We share the amounts once you apply. Freelance contract, fully remote, with a path to full time',
    ],
    pay: [
      'Base: US$400 to US$500 a month, depending on experience',
      'Commission: 25% of every Family Pass bought by families you bring in (through your partners\' codes or your own), for each family\'s first 12 months',
      'US$20 for each placement that starts with one of your families, and a US$250 bonus in any month with 40 or more new paying families',
      'Paid monthly. Freelance contract, fully remote, with a path to full time',
    ],
    objection: 'We already offer relocation support, so our employees don\'t need an au pair app.',
    test: [
      'Find 10 organisations in one European host country (Sweden or Spain) whose people could need an au pair: employers who hire from abroad, relocation firms or international schools. For each: name, website, who to contact (name and role), their email or LinkedIn, and why they fit.',
      'Write a personalised first email (under 150 words) to one of them, offering their families free Family Pass days through their own PairMundo code.',
      'They reply: "Thanks, but we already offer relocation support, and childcare is up to each family." Write your answer.',
    ],
    test_pay: 'US$30',
    sign_off: 'Badji\nCo-founder & Partnerships, PairMundo',
    // The pay the Hire button sets up in Partnerships (US$; the base can be changed there): paid on families, not partners signed.
    team_rates: { base: 400, signed: 0, activated: 0, revshare_pct: 0, pass_pct: 25, share_months: 12, start: 20, bonus_families: 40, bonus: 250 },
  },
  // Ambassadors sign themselves up: the job page explains the role and links to the ambassador sign-up.
  ambassador: {
    open: true,
    apply: 'signup',
    signup_url: '#/ambassador-signup',
    country: 'CO', region: 'Colombia',
    title: 'PairMundo Ambassador',
    meta: 'Colombia · Flexible, on your own time · Rewards for each person you bring',
    about: 'PairMundo is an app where au pairs and host families find each other, with ID checks and two-way reviews. We are a small, early-stage US company.',
    role: 'You live in Colombia and know future au pairs, or people thinking about it. You share your personal PairMundo link with them, and you earn a reward for each person who joins with it and gets going.',
    tasks: [
      'Share your personal link or code with au pairs, host families and the people around them',
      'Help the people you bring finish their profile, so they get matched faster',
      'Follow who joined with your code and what you earned on your own ambassador page',
    ],
    needs: [
      'You are connected to au pairs, host families, students, language schools or parents\' groups',
      'Active on social media, WhatsApp or community groups, or simply good at word of mouth',
      'Honest about what PairMundo is: no spam and no promises we can\'t keep',
    ],
    pay_public: [
      'A reward for each au pair who completes a verified profile, each family who buys a Family Pass, and each stay that starts with someone you brought',
      'Your page shows the exact rewards and what you have earned. No targets, no fees, stop anytime',
    ],
    sign_off: 'Badji\nCo-founder & Partnerships, PairMundo',
  },
  // Community Managers run one city's community each. Hiring one opens the admin's Community Managers form, prefilled.
  // The cities: Stockholm, our launch market, where the families are; and the biggest au pair sending cities in the
  // countries our research ranks highest for au pairs (Brazil, Colombia, Mexico, South Africa, the Philippines), where
  // our partner agencies recruit and future au pairs can meet, prepare and sign up together.
  'community-manager': {
    open: true,
    apply: 'short',
    hire: 'community',
    locations: [
      { city: 'Stockholm', country: 'SE' },
      { city: 'Bogotá', country: 'CO' },
      { city: 'São Paulo', country: 'BR' },
      { city: 'Mexico City', country: 'MX' },
      { city: 'Cape Town', country: 'ZA' },
      { city: 'Manila', country: 'PH' },
    ],
    title: 'Community Manager',
    meta: 'Stockholm, Bogotá, São Paulo, Mexico City, Cape Town or Manila · Part-time, evenings and weekends · Monthly retainer + pay per successful event',
    about: 'PairMundo is an app where au pairs and host families find each other, with ID checks and two-way reviews. Being an au pair can be lonely, and hosting one for the first time is a big step. We want every au pair and host family to have a community in their city. We are a small, early-stage company.',
    role: 'You run PairMundo\'s community in your city. You host friendly meetups in public places for au pairs, future au pairs and host families: coffees, picnics, language exchanges, playdates and info evenings. You welcome newcomers and keep people coming back. Ideally you were an au pair or a host family yourself.',
    tasks: [
      'Host 2 to 4 meetups a month in public places, from a weekly coffee to a monthly picnic or info evening',
      'Run events for au pairs, for host families, or both: playdates, "first time hosting" coffees, visa and contract Q&As',
      'Show your event\'s QR code at the door so people check in, and welcome the ones who are new',
      'Promote your events in local au pair and expat groups, language schools and parents\' groups',
      'Keep the city\'s community lively between events: answer questions, introduce people, share tips',
      'Tell us what au pairs and families in your city need, so we can improve the app',
    ],
    needs: [
      'You live in the city you apply for, and you are not a current au pair',
      'Prior au pair experience, or experience as a host family, is a big plus',
      'Warm, organised and reliable: people can count on your events happening',
      'Good English, plus the local language (Swedish, Spanish, Portuguese, Filipino or Afrikaans/isiZulu are all welcome)',
      'Active on social media and comfortable promoting events',
      'Free on some evenings and weekends',
    ],
    pay_public: [
      'A monthly retainer once you hold at least 2 events in the month (1 in your first month), plus pay for every successful event, up to 6 a month',
      'An event is successful when at least 5 people check in with its QR code, at least 2 of them are new, and it averages 4 stars or more',
      'A bonus for each newcomer at your successful events, and for each host family who checks in and then joins PairMundo with a Family Pass',
      'Amounts are in your local currency and set for your city; we share them once you apply. Independent contractor, starting with a 3-month trial',
    ],
    // Private: shared with the applicant for their city. Stockholm's are the starting point; the other cities are
    // set when we hire there, at local rates.
    pay: [
      'Stockholm: retainer 4,000 SEK a month (3,000 SEK during the 3-month trial), 1,000 SEK per successful event (up to 6 a month), 100 SEK per newcomer, 250 SEK per family who buys a Family Pass',
      'Other cities: the same structure at local rates, set in Admin, Community when hiring',
    ],
    questions: [
      { key: 'campaign_answer', label: 'Tell us about your au pair or host family experience, and any events or communities you have run.' },
      { key: 'objection_answer', label: 'Describe the first three meetups you would host in your city: what, where, and how you would get people to come.' },
    ],
    sign_off: 'Badji\nCo-founder & Partnerships, PairMundo',
  },
  // Flyer distributors apply with a short form. Hiring one opens the admin's flyer distributor form, prefilled.
  'flyer-distributor': {
    open: true,
    apply: 'short',
    hire: 'distributor',
    country: 'SE', region: 'Sweden',
    title: 'Flyer Distributor',
    meta: 'Stockholm area, Sweden · Flexible hours · Paid per flyer',
    about: 'PairMundo is an app where au pairs and host families find each other, with ID checks and two-way reviews. We are a small, early-stage US company.',
    role: 'You deliver PairMundo flyers door to door in the neighbourhoods we choose with you, so families nearby hear about us. You log nothing yourself: we add each delivery, and your page shows your sessions, the families who joined from your areas and your pay.',
    tasks: [
      'Collect flyers and deliver them to letterboxes in your agreed areas',
      'Tell us after each session where you went and how many flyers you delivered',
      'Respect "no advertising" signs and local rules',
    ],
    needs: [
      'You live in or near the Stockholm area',
      'Reliable, independent and happy to walk a few hours at a time',
      'A few free hours a week, on days that suit you',
    ],
    pay_public: [
      'Paid per flyer delivered, plus a bonus for each family who joins from your areas soon after a delivery',
      'We share the rates for your area once you apply. Paid monthly, as an independent contractor',
    ],
    questions: [
      { key: 'campaign_answer', label: 'Which city and neighbourhoods could you cover?' },
      { key: 'objection_answer', label: 'When are you free to deliver, and have you done flyer, newspaper or similar work before?' },
    ],
    sign_off: 'Badji\nCo-founder & Partnerships, PairMundo',
  },
};
/** Old links to renamed roles keep working. */
export const JOB_ALIASES = { 'partnerships-onboarding-manager': 'family-growth-lead' };

export const APPLICANT_STATUSES = ['new', 'shortlisted', 'test', 'interview', 'hired', 'rejected'];
const SCORES = ['english', 'research', 'objections', 'organisation', 'hours', 'cost'];
const CV_TYPES = { 'application/pdf': '25504446' };
const MAX_CV = 4 * 1024 * 1024;

export function mountHiring(api, { db, wrap, requireRole, rateLimit, HttpError, str, normEmail, mailer, publicBase, notify, video, addTeamMember }) {
  const bad = (m) => new HttpError(400, m);
  const notFound = () => new HttpError(404, 'Not found.');
  const admin = requireRole('admin');
  const applyLimit = rateLimit({ windowMs: 60 * 60000, max: Number(process.env.APPLY_RATE_LIMIT || 10) });
  // Every email to an applicant shows the app they would be working on.
  const send = (to, subject, text) => Promise.resolve(mailer(withMedia({ to, subject, text }, { image: 'swipe-match-chat.jpg', alt: 'Swipe, match and chat in the PairMundo app', base: publicBase() })))
    .catch((e) => console.error('Email failed:', e.message));
  const slugOf = (slug) => JOB_ALIASES[slug] || slug;
  const jobOf = (slug) => { const j = JOBS[slugOf(slug)]; if (!j) throw notFound(); return j; };
  // Applications to a renamed role move with it.
  for (const [from, to] of Object.entries(JOB_ALIASES)) db.prepare('UPDATE job_applications SET job = ? WHERE job = ?').run(to, from);
  const getApp = (id) => db.prepare('SELECT * FROM job_applications WHERE id = ?').get(Number(id));
  const byToken = (t) => (/^[a-f0-9]{32}$/.test(String(t)) ? db.prepare('SELECT * FROM job_applications WHERE token = ?').get(String(t)) : undefined);
  const parse = (s, d) => { try { return s ? JSON.parse(s) : d; } catch { return d; } };

  /** A quick first read of an application, before anyone opens it: what it is missing, and a 0-100 head start. */
  const screen = (a) => {
    const flags = [];
    // Short applications only have the job's own two questions to go on.
    if ((JOBS[a.job]?.apply || 'full') !== 'full') {
      if (!a.phone) flags.push('No phone number');
      if (String(a.campaign_answer ?? '').length < 20 || String(a.objection_answer ?? '').length < 20) flags.push('Short answers');
      return { flags, prescore: Math.max(0, 100 - flags.length * 25) };
    }
    if ((a.years_b2b ?? 0) < 2) flags.push('Less than 2 years of B2B outreach');
    if (!a.hours_ok) flags.push("Can't work the hours");
    if (!a.video_url) flags.push('No video');
    if (!a.has_cv) flags.push('No CV');
    if (String(a.campaign_answer ?? '').length < 120) flags.push('Short answer about their campaign');
    if (!/\d/.test(String(a.campaign_answer ?? ''))) flags.push('No numbers in their campaign answer');
    if (String(a.objection_answer ?? '').length < 80) flags.push('Short objection answer');
    const score = Math.max(0, 100 - flags.length * 15 + Math.min(a.years_b2b ?? 0, 6) * 2 + (/(spanish|español|espanol)/i.test(a.languages ?? '') ? 5 : 0));
    return { flags, prescore: Math.min(100, score) };
  };
  const view = (a, full = false) => {
    const { cv_data: _cv, token: _t, ...rest } = a;
    const scores = parse(a.scores, {});
    const total = SCORES.reduce((s, k) => s + (Number(scores[k]) || 0), 0);
    return { ...rest, has_cv: !!a.cv_mime, hours_ok: !!a.hours_ok, scores, score_total: total, ...screen({ ...a, has_cv: !!a.cv_mime }),
      ...(full ? { test_link: a.test_sent_at ? `${publicBase()}/#/jobs/test?t=${a.token}` : null, interview_link: a.interview_at ? `${publicBase()}/api/jobs/interview/${a.token}` : null } : {}) };
  };
  /** When a candidate may join their interview: from 15 minutes before to 2 hours after the start. */
  const callOpen = (a) => a.interview_at && Date.now() >= Date.parse(`${a.interview_at}Z`) - 15 * 60000 && Date.now() <= Date.parse(`${a.interview_at}Z`) + 120 * 60000;
  /** The interview's video room, made on the first join so that a Daily room's two hours start at the interview. */
  const roomFor = async (a) => {
    if (a.call_url && a.call_created_at && Date.now() - Date.parse(`${a.call_created_at}Z`) < 110 * 60000) return a.call_url;
    const url = await video.createRoom();
    db.prepare("UPDATE job_applications SET call_url = ?, call_created_at = datetime('now') WHERE id = ?").run(url, a.id);
    return url;
  };
  const utc = (t) => `${t.replace(' ', ' at ')} UTC`;
  const cet = (t) => new Date(`${t}Z`).toLocaleString('en-GB', { timeZone: 'Europe/Stockholm', weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });

  // ---------- public ----------
  // The careers page: every open role.
  api.get('/jobs', wrap(() => ({ jobs: Object.entries(JOBS).filter(([, j]) => j.open).map(([slug, j]) => ({ slug, title: j.title, meta: j.meta, role: j.role, apply: j.apply || 'full', country: j.country, countries: j.countries, region: j.region, locations: j.locations })) })));
  api.get('/jobs/:slug', wrap((req) => {
    const j = jobOf(req.params.slug);
    const { test: _test, pay: _pay, ...pub } = j;
    return { slug: slugOf(req.params.slug), ...pub, apply: j.apply || 'full' };
  }));

  api.post('/jobs/:slug/apply', applyLimit, wrap((req, res) => {
    const j = jobOf(req.params.slug);
    if (!j.open) throw bad('This role is closed to new applications.');
    const b = req.body || {};
    const email = normEmail(b.email);
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw bad('Enter a valid email.');
    const name = str(b.name, 120);
    if (!name) throw bad('Your name is required.');
    if (j.apply === 'signup') throw bad('This role has no application: sign up on the role\'s page instead.');
    const full = (j.apply || 'full') === 'full';
    // A role in several cities: the applicant picks one, and that sets their country.
    const location = j.locations ? j.locations.find((l) => `${l.city}, ${l.country}` === String(b.location ?? '')) : null;
    if (j.locations && !location) throw bad(`Pick the city you live in: ${j.locations.map((l) => l.city).join(', ')}.`);
    const country = location ? location.country : str(b.country, 2)?.toUpperCase() || null;
    if ((j.country && country !== j.country) || (j.countries && !j.countries.includes(country))) throw bad(`This role is only open to people living in ${j.region}.`);
    const years = full ? Number(b.years_b2b) : null;
    if (full && (!Number.isFinite(years) || years < 0 || years > 50)) throw bad('Enter your years of B2B outreach experience as a number.');
    const video = full ? str(b.video_url, 500) : null;
    if (video && !/^https:\/\/\S+$/.test(video)) throw bad('The video link should start with https://');
    const campaign = str(b.campaign_answer, 3000); const objection = str(b.objection_answer, 3000);
    if (!campaign || !objection) throw bad('Answer both questions.');
    if (!full && !str(b.phone, 60)) throw bad('Add a phone number we can reach you on.');
    let cv = null;
    if (full && b.cv) {
      const m = /^data:application\/pdf;base64,([A-Za-z0-9+/=]+)$/.exec(String(b.cv));
      if (!m) throw bad('Upload your CV as a PDF.');
      const buf = Buffer.from(m[1], 'base64');
      if (buf.length > MAX_CV) throw bad('Your CV must be under 4 MB.');
      if (!buf.subarray(0, 4).toString('hex').startsWith(CV_TYPES['application/pdf'])) throw bad('That file is not a valid PDF.');
      cv = buf;
    }
    if (db.prepare('SELECT 1 FROM job_applications WHERE job = ? AND email = ?').get(slugOf(req.params.slug), email)) throw new HttpError(409, "You've already applied with this email. We'll be in touch.");
    const r = db.prepare(`INSERT INTO job_applications (job, name, email, country, location, phone, linkedin, years_b2b, hours_ok, languages, video_url, campaign_answer, objection_answer, cv_mime, cv_data, token)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`).run(slugOf(req.params.slug), name, email, country, location ? location.city : null, str(b.phone, 60) || null,
      str(b.linkedin, 300) || null, years, b.hours_ok && b.hours_ok !== 'false' ? 1 : 0, str(b.languages, 200) || null, video || null, campaign, objection,
      cv ? 'application/pdf' : null, cv, randomBytes(16).toString('hex'));
    send(email, `We received your application: ${j.title}`, [`Hello ${name},`, '',
      full ? `Thank you for applying to be PairMundo's ${j.title}. We read every application and reply to shortlisted candidates within about a week, with a short paid test task.`
        : `Thank you for applying to be PairMundo's ${j.title}. We read every application and get back to you within about a week.`, '',
      j.sign_off].join('\n'));
    for (const a of db.prepare("SELECT id FROM users WHERE role = 'admin'").all()) notify(a.id, 'hiring', 'New application for {job}: {name}.', { job: j.title, name }, `#/pipeline/hiring/${r.lastInsertRowid}`);
    res.status(201);
    return { ok: true };
  }));

  // The candidate's test task, opened from the link in their email.
  api.get('/jobs/test/:token', wrap((req) => {
    const a = byToken(req.params.token);
    if (!a?.test_sent_at) throw notFound();
    const j = jobOf(a.job);
    return { name: a.name, title: j.title, test: j.test, test_pay: j.test_pay, answer: a.test_answer, submitted: !!a.test_submitted_at };
  }));
  api.post('/jobs/test/:token', applyLimit, wrap((req) => {
    const a = byToken(req.params.token);
    if (!a?.test_sent_at) throw notFound();
    if (a.test_submitted_at) throw bad("You've already sent your test task. Thank you!");
    const answer = str(req.body?.answer, 20000);
    if (!answer || answer.length < 200) throw bad('Answer all three parts before sending.');
    db.prepare("UPDATE job_applications SET test_answer = ?, test_submitted_at = datetime('now'), updated_at = datetime('now') WHERE id = ?").run(answer, a.id);
    for (const u of db.prepare("SELECT id FROM users WHERE role = 'admin'").all()) notify(u.id, 'hiring', '{name} sent their test task.', { name: a.name }, `#/pipeline/hiring/${a.id}`);
    return { ok: true };
  }));

  // The candidate's interview link: it opens PairMundo's video call around the interview time.
  api.get('/jobs/interview/:token', async (req, res, next) => {
    try {
      const a = byToken(req.params.token);
      if (!a?.interview_at) return res.status(404).type('html').send(page('This interview link is not valid.'));
      if (!callOpen(a)) return res.type('html').send(page(`Your interview is on ${cet(a.interview_at)} (Central European Time), ${utc(a.interview_at)}. This link opens the call from 15 minutes before.`));
      res.redirect(await video.joinUrl(await roomFor(a), a.name));
    } catch (e) { next(e); }
  });
  const page = (msg) => `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/legal.css"><main><h1>PairMundo</h1><p>${msg.replace(/[<>&]/g, '')}</p></main>`;

  // ---------- admin ----------
  api.get('/pipeline/applicants', admin, wrap((req) => {
    const status = APPLICANT_STATUSES.includes(req.query.status) ? req.query.status : null;
    const apps = db.prepare(`SELECT * FROM job_applications${status ? ' WHERE status = ?' : ''} ORDER BY created_at DESC LIMIT 1000`).all(...(status ? [status] : [])).map((a) => view(a));
    const counts = Object.fromEntries(APPLICANT_STATUSES.map((s) => [s, 0]));
    for (const r of db.prepare('SELECT status, COUNT(*) n FROM job_applications GROUP BY status').all()) counts[r.status] = r.n;
    return { statuses: APPLICANT_STATUSES, scores: SCORES, counts, jobs: Object.fromEntries(Object.entries(JOBS).map(([k, j]) => [k, { title: j.title, open: j.open }])),
      applicants: apps.sort((x, y) => (y.score_total - x.score_total) || (y.prescore - x.prescore)) };
  }));
  api.get('/pipeline/applicants/:id', admin, wrap((req) => {
    const a = getApp(req.params.id);
    if (!a) throw notFound();
    const j = JOBS[a.job];
    return { ...view(a, true), job_title: j?.title, apply: j?.apply || 'full', questions: j?.questions, hire: j?.hire || 'partner_manager', pay: j?.pay, objection: j?.objection, test: j?.test, scores_list: SCORES };
  }));
  api.get('/pipeline/applicants/:id/cv', admin, (req, res) => {
    const a = getApp(req.params.id);
    if (!a?.cv_data) return res.status(404).json({ error: 'Not found.' });
    res.set({ 'Content-Type': a.cv_mime, 'Cache-Control': 'no-store', 'Content-Disposition': 'inline' }).send(Buffer.from(a.cv_data));
  });
  api.put('/pipeline/applicants/:id', admin, wrap((req) => {
    const a = getApp(req.params.id);
    if (!a) throw notFound();
    const b = req.body || {};
    if (b.status && !APPLICANT_STATUSES.includes(b.status)) throw bad('Choose a status.');
    if (b.status === 'hired') throw bad('Use Hire to hire someone.');
    let scores = parse(a.scores, {});
    if (b.scores) {
      scores = Object.fromEntries(SCORES.map((k) => [k, b.scores[k] === '' || b.scores[k] == null ? scores[k] ?? null : Number(b.scores[k])]));
      if (Object.values(scores).some((v) => v != null && !(Number.isInteger(v) && v >= 1 && v <= 5))) throw bad('Scores go from 1 to 5.');
    }
    db.prepare("UPDATE job_applications SET status = ?, scores = ?, notes = ?, updated_at = datetime('now') WHERE id = ?")
      .run(b.status || a.status, JSON.stringify(scores), 'notes' in b ? str(b.notes, 5000) || null : a.notes, a.id);
    if (b.status === 'rejected' && a.status !== 'rejected' && b.email) {
      send(a.email, `Your application: ${JOBS[a.job]?.title}`, [`Hello ${a.name},`, '',
        "Thank you for your time and your interest in PairMundo. We've decided to go ahead with other candidates for this role. We wish you all the best, and we'll keep your details in case something fits later.", '',
        JOBS[a.job]?.sign_off].join('\n'));
    }
    return view(getApp(a.id), true);
  }));
  // Emails the paid test task; the candidate answers it on PairMundo.
  api.post('/pipeline/applicants/:id/test', admin, wrap((req) => {
    const a = getApp(req.params.id);
    if (!a) throw notFound();
    const j = jobOf(a.job);
    if (!j.test) throw bad('This role has no test task.');
    db.prepare("UPDATE job_applications SET status = 'test', test_sent_at = COALESCE(test_sent_at, datetime('now')), updated_at = datetime('now') WHERE id = ?").run(a.id);
    send(a.email, `Next step for the ${j.title} role: a short paid test task`, [`Hello ${a.name},`, '',
      `Thank you for applying. We'd like you to do a short test task: about 2 hours, paid ${j.test_pay} whatever the result.`, '',
      ...j.test.map((t, i) => `${i + 1}. ${t}`), '',
      'Open this page to read the task again and send your answers within 5 days:', `${publicBase()}/#/jobs/test?t=${a.token}`, '',
      j.sign_off].join('\n'));
    return view(getApp(a.id), true);
  }));
  // Books the interview on PairMundo's video calls; the time is entered in UTC and the email shows it in CET too.
  api.post('/pipeline/applicants/:id/interview', admin, wrap((req) => {
    const a = getApp(req.params.id);
    if (!a) throw notFound();
    const at = String(req.body?.interview_at ?? '').replace('T', ' ').slice(0, 16);
    if (!/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/.test(at) || Number.isNaN(Date.parse(`${at.replace(' ', 'T')}:00Z`))) throw bad('Choose the interview day and time.');
    if (Date.parse(`${at.replace(' ', 'T')}:00Z`) < Date.now()) throw bad('Choose a time in the future.');
    const when = `${at}:00`;
    db.prepare("UPDATE job_applications SET status = 'interview', interview_at = ?, call_url = NULL, call_created_at = NULL, updated_at = datetime('now') WHERE id = ?").run(when, a.id);
    const j = jobOf(a.job);
    send(a.email, `Your interview for the ${j.title} role`, [`Hello ${a.name},`, '',
      `We'd like to meet you on a 30-minute video call: ${cet(when)} Central European Time (${utc(when)}). Please check this in your own time zone.`, '',
      'Join from your computer or phone with this link. It opens the call from 15 minutes before; no app or account is needed:', `${publicBase()}/api/jobs/interview/${a.token}`, '',
      'We will talk through your experience and do a short role-play of a call with an agency. If the time does not work, reply to this email.', '',
      j.sign_off].join('\n'));
    return view(getApp(a.id), true);
  }));
  // The interviewer's own link into the same call.
  api.post('/pipeline/applicants/:id/join', admin, wrap(async (req) => {
    const a = getApp(req.params.id);
    if (!a?.interview_at) throw notFound();
    if (!callOpen(a)) throw bad('The call opens 15 minutes before the interview and closes 2 hours after it starts.');
    return { url: await video.joinUrl(await roomFor(a), req.user.name) };
  }));
  // Hiring someone gives them a partner manager account at the rates entered, and an email to set their password.
  api.post('/pipeline/applicants/:id/hire', admin, wrap((req) => {
    const a = getApp(req.params.id);
    if (!a) throw notFound();
    // A flyer distributor is set up as one on the Ambassadors page: mark them hired and send the admin there, prefilled.
    if (JOBS[a.job]?.hire === 'distributor') {
      db.prepare("UPDATE job_applications SET status = 'hired', updated_at = datetime('now') WHERE id = ?").run(a.id);
      const q = new URLSearchParams({ new: 'distributor', name: a.name, email: a.email, ...(a.country ? { country: a.country } : {}) });
      return { ...view(getApp(a.id), true), next: `#/admin/ambassadors?${q}` };
    }
    // A Community Manager is set up on the Community page: the same, with the city they applied for.
    if (JOBS[a.job]?.hire === 'community') {
      db.prepare("UPDATE job_applications SET status = 'hired', updated_at = datetime('now') WHERE id = ?").run(a.id);
      const q = new URLSearchParams({ new: '1', name: a.name, email: a.email, ...(a.country ? { country: a.country } : {}), ...(a.location ? { city: a.location } : {}) });
      return { ...view(getApp(a.id), true), next: `#/admin/community?${q}` };
    }
    const member = addTeamMember({ ...(JOBS[a.job]?.team_rates || {}), ...(req.body || {}), name: a.name, email: req.body?.email || a.email, country: a.country });
    db.prepare("UPDATE job_applications SET status = 'hired', user_id = ?, updated_at = datetime('now') WHERE id = ?").run(member.user_id, a.id);
    return { ...view(getApp(a.id), true), member };
  }));
}
