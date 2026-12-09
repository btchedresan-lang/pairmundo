// PairMundo single-page client. Hash routing, no build step.

const $app = document.getElementById('app');
const $nav = document.getElementById('nav');
let me = null; // { user, profile, rating, counts }
let pollTimer = null;

// ---------- reference data ----------
// Countries in Europe (EU, EEA, Switzerland, the UK and the rest of the continent), for picking agencies by region.
const EUROPE = new Set('AD AL AT BA BE BG BY CH CY CZ DE DK EE ES FI FR GB GR HR HU IE IS IT LI LT LU LV MC MD ME MK MT NL NO PL PT RO RS SE SI SK SM UA VA XK'.split(' '));
const COUNTRIES = {
  AD: 'Andorra', AE: 'United Arab Emirates', AF: 'Afghanistan', AG: 'Antigua and Barbuda', AL: 'Albania', AM: 'Armenia', AO: 'Angola',
  AR: 'Argentina', AT: 'Austria', AU: 'Australia', AZ: 'Azerbaijan', BA: 'Bosnia and Herzegovina', BB: 'Barbados', BD: 'Bangladesh',
  BE: 'Belgium', BF: 'Burkina Faso', BG: 'Bulgaria', BH: 'Bahrain', BI: 'Burundi', BJ: 'Benin', BN: 'Brunei', BO: 'Bolivia', BR: 'Brazil',
  BS: 'Bahamas', BT: 'Bhutan', BW: 'Botswana', BY: 'Belarus', BZ: 'Belize', CA: 'Canada', CD: 'DR Congo', CF: 'Central African Republic',
  CG: 'Congo', CH: 'Switzerland', CI: "Côte d'Ivoire", CL: 'Chile', CM: 'Cameroon', CN: 'China', CO: 'Colombia', CR: 'Costa Rica',
  CU: 'Cuba', CV: 'Cape Verde', CY: 'Cyprus', CZ: 'Czechia', DE: 'Germany', DJ: 'Djibouti', DK: 'Denmark', DM: 'Dominica',
  DO: 'Dominican Republic', DZ: 'Algeria', EC: 'Ecuador', EE: 'Estonia', EG: 'Egypt', ER: 'Eritrea', ES: 'Spain', ET: 'Ethiopia',
  FI: 'Finland', FJ: 'Fiji', FM: 'Micronesia', FR: 'France', GA: 'Gabon', GB: 'United Kingdom', GD: 'Grenada', GE: 'Georgia', GH: 'Ghana',
  GM: 'Gambia', GN: 'Guinea', GQ: 'Equatorial Guinea', GR: 'Greece', GT: 'Guatemala', GW: 'Guinea-Bissau', GY: 'Guyana', HN: 'Honduras',
  HR: 'Croatia', HT: 'Haiti', HU: 'Hungary', ID: 'Indonesia', IE: 'Ireland', IL: 'Israel', IN: 'India', IQ: 'Iraq', IR: 'Iran',
  IS: 'Iceland', IT: 'Italy', JM: 'Jamaica', JO: 'Jordan', JP: 'Japan', KE: 'Kenya', KG: 'Kyrgyzstan', KH: 'Cambodia', KI: 'Kiribati',
  KM: 'Comoros', KN: 'Saint Kitts and Nevis', KP: 'North Korea', KR: 'South Korea', KW: 'Kuwait', KZ: 'Kazakhstan', LA: 'Laos',
  LB: 'Lebanon', LC: 'Saint Lucia', LI: 'Liechtenstein', LK: 'Sri Lanka', LR: 'Liberia', LS: 'Lesotho', LT: 'Lithuania', LU: 'Luxembourg',
  LV: 'Latvia', LY: 'Libya', MA: 'Morocco', MC: 'Monaco', MD: 'Moldova', ME: 'Montenegro', MG: 'Madagascar', MH: 'Marshall Islands',
  MK: 'North Macedonia', ML: 'Mali', MM: 'Myanmar', MN: 'Mongolia', MR: 'Mauritania', MT: 'Malta', MU: 'Mauritius', MV: 'Maldives',
  MW: 'Malawi', MX: 'Mexico', MY: 'Malaysia', MZ: 'Mozambique', NA: 'Namibia', NE: 'Niger', NG: 'Nigeria', NI: 'Nicaragua',
  NL: 'Netherlands', NO: 'Norway', NP: 'Nepal', NR: 'Nauru', NZ: 'New Zealand', OM: 'Oman', PA: 'Panama', PE: 'Peru',
  PG: 'Papua New Guinea', PH: 'Philippines', PK: 'Pakistan', PL: 'Poland', PT: 'Portugal', PW: 'Palau', PY: 'Paraguay', QA: 'Qatar',
  RO: 'Romania', RS: 'Serbia', RU: 'Russia', RW: 'Rwanda', SA: 'Saudi Arabia', SB: 'Solomon Islands', SC: 'Seychelles', SD: 'Sudan',
  SE: 'Sweden', SG: 'Singapore', SI: 'Slovenia', SK: 'Slovakia', SL: 'Sierra Leone', SM: 'San Marino', SN: 'Senegal', SO: 'Somalia',
  SR: 'Suriname', SS: 'South Sudan', ST: 'São Tomé and Príncipe', SV: 'El Salvador', SY: 'Syria', SZ: 'Eswatini', TD: 'Chad', TG: 'Togo',
  TH: 'Thailand', TJ: 'Tajikistan', TL: 'Timor-Leste', TM: 'Turkmenistan', TN: 'Tunisia', TO: 'Tonga', TR: 'Türkiye',
  TT: 'Trinidad and Tobago', TV: 'Tuvalu', TZ: 'Tanzania', UA: 'Ukraine', UG: 'Uganda', US: 'United States', UY: 'Uruguay',
  UZ: 'Uzbekistan', VC: 'Saint Vincent and the Grenadines', VE: 'Venezuela', VN: 'Vietnam', VU: 'Vanuatu', WS: 'Samoa', YE: 'Yemen',
  ZA: 'South Africa', ZM: 'Zambia', ZW: 'Zimbabwe',
};
const LANGS = { en: 'English', es: 'Spanish', fr: 'French', de: 'German', it: 'Italian', pt: 'Portuguese', nl: 'Dutch', sv: 'Swedish',
  da: 'Danish', no: 'Norwegian', pl: 'Polish', zh: 'Chinese', ja: 'Japanese', ko: 'Korean', vi: 'Vietnamese', th: 'Thai', ar: 'Arabic',
  ru: 'Russian', uk: 'Ukrainian', tr: 'Turkish', af: 'Afrikaans', sw: 'Swahili', hi: 'Hindi', tl: 'Tagalog', ro: 'Romanian', cs: 'Czech', el: 'Greek' };
const LEVELS = ['native', 'C2', 'C1', 'B2', 'B1', 'A2', 'A1'];
const STATUSES = { proposed: 'Proposed', confirmed: 'Confirmed', active: 'Active', completed: 'Completed', cancelled: 'Cancelled' };
const statusLabel = (s) => (STATUSES[s] ? tr(STATUSES[s]) : s);
const AGE_GROUPS = { infant: 'Infants (0-2)', toddler: 'Toddlers (2-5)', school: 'School age (5-12)', teen: 'Teens (13+)' };
const SKILLS = { first_aid: 'First aid', swimming: 'Swimming', cooking: 'Cooking', tutoring: 'Homework help', music: 'Music', art: 'Arts & crafts',
  sports: 'Sports', special_needs: 'Special needs care', housekeeping: 'Light housekeeping' };
const TRAITS = { patient: 'Patient', caring: 'Caring', responsible: 'Responsible', fun: 'Fun', calm: 'Calm', creative: 'Creative',
  curious: 'Curious', organised: 'Organised', sporty: 'Sporty', cheerful: 'Cheerful', flexible: 'Flexible', reliable: 'Reliable' };
const HOBBIES = { travel: ['✈️', 'Travelling'], outdoors: ['⛰️', 'Hiking and nature'], skiing: ['⛷️', 'Skiing'], beach: ['🌊', 'The ocean'],
  animals: ['🐾', 'Animals'], movies: ['🎬', 'Movies and series'], sports: ['⚽', 'Sports'], music: ['🎵', 'Music'], reading: ['📚', 'Reading'],
  cooking: ['🍳', 'Cooking and baking'], art: ['🎨', 'Drawing and crafts'], dancing: ['💃', 'Dancing'], photography: ['📷', 'Photography'],
  friends: ['👯', 'Time with friends'], languages: ['🗣️', 'Learning languages'], gaming: ['🎮', 'Games'] };
/** Certificates an au pair can add, with an example for the short note next to each. */
const CERTS = { language: ['🗣️', 'Language certificate', 'For example: IELTS 7.0 or Goethe B2'],
  cpr: ['❤️', 'CPR for babies and children', 'For example: Red Cross, 2026'], first_aid: ['⛑️', 'Paediatric first aid', 'For example: St John Ambulance, 2025'],
  childcare: ['🧸', 'Childcare or teaching qualification', 'For example: early childhood education diploma'],
  swimming: ['🏊', 'Lifeguard or swimming instructor', 'For example: pool lifeguard, 2024'],
  police: ['📄', 'Police clearance certificate', 'For example: issued March 2026'] };
// The review factors (the server lists which ones each side rates). Fair hours is from the first version of reviews.
const CRIT_LABEL = { childcare: 'Childcare & safety', reliability: 'Reliability & punctuality', communication: 'Communication', household: 'Household help',
  adaptability: 'Adaptability & openness', accuracy: 'As described', respect: 'Respect & kindness', agreement: 'Agreement kept',
  accommodation: 'Room & living conditions', support: 'Support & inclusion', fair_hours: 'Fair hours' };
const CRIT_HINT = { childcare: 'Attentive, safe and caring with the children', reliability: 'On time, and kept to the schedule and to promises',
  communication: 'Clear, honest and easy to talk to', household: 'Did the agreed light housework and kept shared spaces tidy',
  adaptability: "Settled in and was open to the family's culture and routines", accuracy: 'Matched what the profile said',
  respect: 'Treated you as part of the family, not as staff', agreement: 'Hours, duties and pocket money as agreed',
  accommodation: 'Private room, meals and a comfortable home', support: 'Helped you settle in, with your language course and family life' };
/** A review's score from its factors: the average, to one decimal. */
const factorScore = (vals) => (vals.length ? Math.round((vals.reduce((a, b) => a + b, 0) / vals.length) * 10) / 10 : null);

// ---------- languages ----------
// Text is written in English and wrapped in tr(); /locales/<lang>.json maps it to a translation.
// Missing text shows in English. `npm run i18n` (in server/) lists what's missing.
const LANGUAGES = { en: 'English', es: 'Español', fr: 'Français', de: 'Deutsch', pt: 'Português', sv: 'Svenska' };
const browserLang = () => (navigator.languages || [navigator.language]).map((l) => String(l).slice(0, 2).toLowerCase()).find((c) => c in LANGUAGES) || 'en';
const savedLang = () => { try { return localStorage.getItem('lang'); } catch { return null; } };
let LANG = LANGUAGES[savedLang()] ? savedLang() : browserLang();
let DICT = {};
async function loadLang() {
  DICT = LANG === 'en' ? {} : await fetch(`/locales/${LANG}.json`).then((r) => (r.ok ? r.json() : {})).catch(() => ({}));
  document.documentElement.lang = LANG;
}
/** Translate English text. `{name}` placeholders are filled from vars: tr('Block {name}?', { name }). */
function tr(text, vars) {
  const s = DICT[text] || text;
  return vars ? s.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m)) : s;
}
/** Pick the singular or plural text by count; the count is available as {n}. */
const trn = (n, one, other, vars) => tr(n === 1 ? one : other, { n, ...vars });
const trMap = (map) => Object.fromEntries(Object.entries(map).map(([k, v]) => [k, tr(v)]));
async function setLanguage(code) {
  try { if (code) localStorage.setItem('lang', code); else localStorage.removeItem('lang'); } catch { /* private mode */ }
  LANG = code || browserLang();
  await loadLang();
  renderFooter(); route();
}
function renderFooter() {
  const $foot = document.getElementById('foot'); if (!$foot) return;
  $foot.innerHTML = `<a href="/privacy" target="_blank">${tr('Privacy Policy')}</a> · <a href="/terms" target="_blank">${tr('Terms of Use')}</a> · <a href="#/partners">${tr('Our partners')}</a> · <a href="#/guides">${tr('Guides')}</a> · <a href="#/careers">${tr('Careers')}</a> · <a href="/about">${tr('About')}</a> · <a href="/au-pair-app">${tr('Au pair by country')}</a>
    <label style="margin-left:12px">🌐 <select id="langPick" aria-label="${tr('Language')}">${Object.entries(LANGUAGES).map(([k, v]) => `<option value="${k}" ${k === LANG ? 'selected' : ''}>${v}</option>`).join('')}</select></label>`;
  document.getElementById('langPick').onchange = (e) => setLanguage(e.target.value);
}

// ---------- utils ----------
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const flag = (cc) => (cc && cc.length === 2 ? String.fromCodePoint(...[...cc.toUpperCase()].map((c) => 127397 + c.charCodeAt(0))) : '');
const country = (cc) => (COUNTRIES[cc] ? tr(COUNTRIES[cc]) : cc || '');
const langName = (code) => (LANGS[code] ? tr(LANGS[code]) : code);
const cname = (cc) => (cc ? `${flag(cc)} ${country(cc)}` : '');
const stars = (n) => (n == null ? `<span class="muted small">${tr('No reviews yet')}</span>`
  : `<span class="stars" aria-label="${tr('{n} out of 5', { n })}">${'★'.repeat(Math.round(n))}${'☆'.repeat(5 - Math.round(n))}</span> <strong>${n}</strong>`);
const fmtDate = (d) => (d ? new Date(d.length === 10 ? `${d}T00:00:00` : d.replace(' ', 'T') + (d.includes('Z') || d.length === 10 ? '' : 'Z'))
  .toLocaleDateString(LANG, { year: 'numeric', month: 'short', day: 'numeric' }) : '');
const fmtTime = (d) => new Date(d.replace(' ', 'T') + 'Z').toLocaleString(LANG, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
const initials = (name) => esc(String(name || '?').split(/\s+/).filter((w) => !/^(the|family|familie|famille|familia|familien)$/i.test(w)).map((w) => w[0]).slice(0, 2).join('').toUpperCase());
const firstName = (name) => { const w = String(name || '').split(' '); return /^(the)$/i.test(w[0]) ? w[1] : w[0]; };
const avatar = (u, size = '') => (u?.photo_url
  ? `<img class="avatar ${size}" src="${esc(u.photos?.[0] || u.photo_url)}" alt="" onerror="this.outerHTML='<span class=&quot;avatar ${size}&quot;>${initials(u.name)}</span>'">`
  : `<span class="avatar ${size}">${initials(u?.name)}</span>`);
const verifyBadges = (v, agency, agencyBadges = []) => [v?.id && `✔ ${tr('ID verified')}`, v?.references && `✔ ${tr('References')}`, v?.background && `✔ ${tr('Background check')}`,
  agency && `<strong>🎓 ${tr('Prepared & approved by {agency}', { agency: esc(agency) })}</strong>`, ...(agency ? agencyBadges || [] : []).map((b) => `🏅 ${tr('{org} member', { org: esc(b) })}`)]
  .filter(Boolean).map((t) => `<span class="verify">${t}</span>`).join(' ');
/** The banner on an agency au pair's profile: hard to miss, right under their name. */
const agencySeal = (u) => (u?.agency ? `<div class="agency-seal" role="note"><span class="agency-seal-icon" aria-hidden="true">🎓</span><div>
    <div class="agency-seal-title">${tr('Prepared & approved by {agency}', { agency: `<strong>${esc(u.agency)}</strong>` })}</div>
    <div class="agency-seal-sub">${tr('Their agency prepared this profile and checked it before it went live.')}${(u.agency_badges || []).length ? ` · ${u.agency_badges.map((b) => `🏅 ${tr('{org} member', { org: esc(b) })}`).join(' · ')}` : ''}</div></div></div>` : '');
const scoreBadge = (s) => `<span class="score ${s >= 75 ? 'high' : s < 50 ? 'low' : ''}" title="${tr('Match score')}">${s}%</span>`;
/** <option>s for a { value: 'English label' } map, translated and sorted by label. */
const chipSet = (name, dict, selected) => `<div class="chips" data-chipset="${name}">${Object.entries(dict).map(([k, v]) =>
  `<button type="button" class="chip chip-toggle ${(selected || []).includes(k) ? 'on' : ''}" data-v="${k}">${esc(tr(v))}</button>`).join('')}</div>`;
const options = (obj, selected, blank = '', sort = true) => (blank !== null ? `<option value="">${blank}</option>` : '')
  + Object.entries(trMap(obj)).sort(sort ? (a, b) => a[1].localeCompare(b[1], LANG) : () => 0).map(([k, v]) => `<option value="${k}" ${k === selected ? 'selected' : ''}>${esc(v)}</option>`).join('');

function toast(msg) {
  const t = document.getElementById('toast');
  t.textContent = msg; t.classList.add('show');
  clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('show'), 2800);
}

async function api(path, { method = 'GET', body } = {}) {
  const res = await fetch(`/api${path}`, {
    method, credentials: 'same-origin',
    headers: { 'Accept-Language': LANG, ...(body ? { 'Content-Type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) { const e = new Error(data.error ? tr(data.error) : tr('Request failed ({status})', { status: res.status })); e.status = res.status; e.data = data; throw e; }
  return data;
}

const formData = (form) => Object.fromEntries(new FormData(form).entries());
const render = (html) => {
  $app.innerHTML = html; window.scrollTo(0, 0);
  // On a phone the admin menu is one scrolling row: bring the current page's link into view.
  const nav = $app.querySelector('.admin-side nav'); const cur = nav?.querySelector('a.active');
  if (nav && cur && nav.scrollWidth > nav.clientWidth) nav.scrollLeft = cur.offsetLeft - nav.clientWidth / 2 + cur.offsetWidth / 2;
};

// Every password box gets an eye button, so people can check what they typed.
const EYE = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>';
const EYE_OFF = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M17.94 17.94A10.1 10.1 0 0 1 12 19C5.5 19 2 12 2 12a18.5 18.5 0 0 1 5.06-5.94M9.9 4.24A9.1 9.1 0 0 1 12 4c6.5 0 10 8 10 8a18.6 18.6 0 0 1-2.16 3.19M14.12 14.12a3 3 0 1 1-4.24-4.24"/><path d="M2 2l20 20"/></svg>';
function addPasswordToggles(root = document) {
  for (const input of root.querySelectorAll('input[type="password"]:not([data-eye])')) {
    input.dataset.eye = '1';
    const wrap = document.createElement('div');
    wrap.className = 'pw-wrap';
    input.replaceWith(wrap);
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'pw-eye';
    const show = (visible) => {
      input.type = visible ? 'text' : 'password';
      btn.innerHTML = visible ? EYE_OFF : EYE;
      btn.setAttribute('aria-label', visible ? tr('Hide password') : tr('Show password'));
      btn.setAttribute('aria-pressed', String(visible));
    };
    btn.addEventListener('click', () => { const pos = input.selectionStart; show(input.type === 'password'); input.focus(); try { input.setSelectionRange(pos, pos); } catch { /* not supported */ } });
    // Hide again before submitting, so the browser offers to save it as a password.
    input.form?.addEventListener('submit', () => show(false), true);
    wrap.append(input, btn);
    show(false);
  }
}
new MutationObserver(() => addPasswordToggles()).observe(document.body, { childList: true, subtree: true });
const go = (hash) => { location.hash = hash; };

// ---------- nav ----------
async function refreshMe() {
  try { me = await api('/me'); } catch { me = null; }
  renderNav();
}
function renderNav() {
  const route = location.hash.split('/')[1] || '';
  const link = (href, label, count, icon) => `<a href="${href}" class="${href.split('/')[1] === route || (route === '' && href === '#/discover') ? 'active' : ''}">${icon ? `<span class="nav-icon">${icon}</span>` : ''}<span class="nav-label">${label}</span>${count ? `<span class="badge">${count}</span>` : ''}</a>`;
  document.body.classList.toggle('has-tabs', !!me && !['admin', 'agency', 'ambassador', 'partner_manager'].includes(me.user.role));
  if (!me) { $nav.innerHTML = link('#/programs', tr('Country programs')) + link('#/login', tr('Sign in')) + `<a class="btn sm" href="#/register">${tr('Join free')}</a>`; return; }
  const c = me.counts;
  if (me.user.role === 'admin') {
    // Everything else the admin does is in the admin's left-hand menu.
    $nav.innerHTML = [link('#/admin', 'Admin'), link('#/pipeline', 'Partnerships'), link('#/notifications', '🔔', c.notifications), `<a href="#/logout">${tr('Sign out')}</a>`].join('');
    return;
  }
  if (me.user.role === 'partner_manager') {
    $nav.innerHTML = [link('#/pipeline', 'Partnerships'), link('#/notifications', '🔔', c.notifications), `<a href="#/logout">${tr('Sign out')}</a>`].join('');
    return;
  }
  if (me.user.role === 'agency') {
    $nav.innerHTML = [link('#/agency', tr('Your agency')), me.agency_network && me.ambassador ? link('#/network', tr('Partner agencies')) : '',
      link('#/guides', tr('Guides')), link('#/account', tr('Account')), `<a href="#/logout">${tr('Sign out')}</a>`].join('');
    return;
  }
  if (me.user.role === 'ambassador' && me.community && !me.ambassador) {
    $nav.innerHTML = [link('#/community', tr('Your community')), link('#/notifications', '🔔', c.notifications), link('#/account', tr('Account')), `<a href="#/logout">${tr('Sign out')}</a>`].join('');
    return;
  }
  if (me.user.role === 'ambassador') {
    $nav.innerHTML = [me.community ? link('#/community', tr('Your community')) : '', link('#/ambassador', me.ambassador?.kind === 'distributor' ? tr('Your pay') : tr('Your code')), link('#/account', tr('Account')), `<a href="#/logout">${tr('Sign out')}</a>`].join('');
    return;
  }
  $nav.innerHTML = [
    link('#/discover', tr('Discover'), 0, '🔥'),
    link('#/likes', tr('Likes'), c.requests, '💛'),
    link('#/matches', tr('Matches'), c.messages, '💬'),
    link('#/nearby', tr('Nearby'), 0, '📍'),
    link('#/placements', tr('Placements'), 0, '🧳'),
    link('#/profile', tr('Profile'), 0, '👤'),
    `<a href="#/notifications" class="nav-bell ${route === 'notifications' ? 'active' : ''}">🔔${c.notifications ? `<span class="badge">${c.notifications}</span>` : ''}</a>`,
    `<a href="#/logout" class="nav-signout">${tr('Sign out')}</a>`,
  ].join('');
}

// ---------- views ----------
const views = {};

views.home = async () => {
  if (!me) return landing();
  return go({ admin: '#/admin', agency: '#/agency', ambassador: me.community && !me.ambassador ? '#/community' : '#/ambassador', partner_manager: '#/pipeline' }[me.user.role] || '#/discover');
};

// ---------- photos ----------
const photoOrPlaceholder = (u, cls = '') => (u?.photos?.[0] || u?.photo_url
  ? `<img class="${cls}" src="${esc(u.photos?.[0] || u.photo_url)}" alt="${esc(u.name)}" draggable="false">`
  : `<div class="${cls} photo-placeholder"><span>${initials(u?.name)}</span></div>`);

/** Photo gallery with Tinder-style progress bars; tap left/right half to move. */
function gallery(u, { cls = '' } = {}) {
  const photos = u.photos?.length ? u.photos : [];
  const id = `g${Math.random().toString(36).slice(2, 8)}`;
  setTimeout(() => {
    const el = document.getElementById(id); if (!el) return;
    let i = 0;
    el.tap = (clientX) => {
      if (photos.length < 2) return;
      const r = el.getBoundingClientRect();
      i = (clientX - r.left) < r.width / 2 ? Math.max(0, i - 1) : Math.min(photos.length - 1, i + 1);
      el.querySelector('img.gal-img').src = photos[i];
      el.querySelectorAll('.photo-bars span').forEach((b, j) => b.classList.toggle('on', j === i));
    };
    // Inside a swipe card the card handles taps itself (it captures the pointer).
    if (!el.closest('.swipe-card')) el.addEventListener('click', (e) => el.tap(e.clientX));
  });
  return `<div class="gallery ${cls}" id="${id}">
    ${photos.length ? `<img class="gal-img" src="${esc(photos[0])}" alt="${esc(u.name)}" draggable="false">` : `<div class="gal-img photo-placeholder"><span>${initials(u.name)}</span></div>`}
    ${photos.length > 1 ? `<div class="photo-bars">${photos.map((_, j) => `<span class="${j === 0 ? 'on' : ''}"></span>`).join('')}</div>` : ''}</div>`;
}

const ageOf = (r) => (r.user.role === 'aupair' ? r.profile?.age : null);
function cardCaption(r) {
  const u = r.user; const p = r.profile || {};
  const kids = p.children?.length ? `${trn(p.children.length, '{n} child', '{n} children')} (${p.children.map((c) => c.age).join(', ')})` : '';
  const langs = u.role === 'aupair' ? (p.languages || []).map((l) => `${langName(l.code)}${l.level && l.level !== 'native' ? ` ${l.level}` : ''}`) : (p.languages || []).map((l) => langName(l));
  return `<div class="card-info">
    ${u.agency ? `<div class="agency-pill">🎓 ${tr('Prepared & approved by {agency}', { agency: esc(u.agency) })}</div>` : ''}
    <h2>${esc(u.name)}${ageOf(r) ? ` <span class="age">${ageOf(r)}</span>` : ''} ${u.verification?.id ? `<span class="tick" title="${tr('ID verified')}">✔</span>` : ''}</h2>
    <div class="sub">${flag(u.country)} ${esc([u.city, country(u.country)].filter(Boolean).join(', '))}${u.role === 'aupair' && p.nationality && p.nationality !== u.country ? ` · ${flag(p.nationality)} ${esc(country(p.nationality))}` : ''}</div>
    <div class="sub">${u.role === 'aupair' ? [p.childcare_years ? trn(p.childcare_years, '{n} year of childcare', '{n} years of childcare') : '', p.available_from ? tr('From {date}', { date: fmtDate(p.available_from) }) : ''].filter(Boolean).join(' · ') : [kids, p.start_date ? tr('Starts {date}', { date: fmtDate(p.start_date) }) : ''].filter(Boolean).join(' · ')}</div>
    <div class="chips">${langs.slice(0, 3).map((l) => `<span class="chip glass">${esc(l)}</span>`).join('')}${r.rating?.avg ? `<span class="chip glass">★ ${r.rating.avg}</span>` : ''}${u.role === 'aupair' && p.drivers_license ? '<span class="chip glass">🚗</span>' : ''}${u.role === 'aupair' && (p.certificates || []).some((c) => ['cpr', 'first_aid'].includes(c.kind)) ? `<span class="chip glass">❤️ ${tr('CPR')}</span>` : ''}</div>
    ${r.match?.reasons?.length ? `<div class="reason">✓ ${esc(r.match.reasons[0])}</div>` : ''}
  </div>`;
}

// ---------- discover (swipe deck) ----------
let deck = [];
let deckQuery = '';
let deckAwaiting = null;
views.discover = async (_, query) => {
  const isFamily = me.user.role === 'family';
  const q = Object.fromEntries(query.entries());
  deckQuery = new URLSearchParams(Object.entries(q).filter(([, v]) => v)).toString();
  const nFilters = Object.values(q).filter(Boolean).length;
  const completeness = profileCompleteness();
  render(`<div class="discover">
    ${!me.user.email_verified ? `<a class="alert warning nudge" href="#/verify">📧 ${tr('Confirm your email to start liking. Click to enter your code.')}</a>` : ''}
    ${me.profile_missing?.length ? `<a class="alert warning nudge" href="#/profile">📸 ${isFamily ? tr('Add a photo and a few words so au pairs can see you. Profiles with photos get far more matches.') : tr('Add a photo and a few words so families can see you. Profiles with photos get far more matches.')}</a>`
    : completeness < 70 ? `<a class="alert info nudge" href="#/profile">${tr('Your profile is {n}% complete. Finish it to improve your matches →', { n: completeness })}</a>` : ''}
    <div id="guideSlot"></div>
    ${isFamily && me.partner_agencies?.some((a) => !a.requested) ? `<a class="alert info nudge" href="#/account">🎓 ${me.partner_agencies.length === 1
    ? tr('Want an agency to help? {agency} works with PairMundo in {country}. See how →', { agency: esc(me.partner_agencies[0].name), country: esc(country(me.user.country)) })
    : tr('Want an agency to help? {n} agencies work with PairMundo in {country}. See how →', { n: me.partner_agencies.length, country: esc(country(me.user.country)) })}</a>` : ''}
    <div class="disc-head">${isFamily ? `<a class="btn ${q.near ? '' : 'ghost'} sm" href="#/discover${q.near ? '' : '?near=1'}">📍 ${tr('Near you')}</a>` : ''}<button class="btn ghost sm" id="toggleFilters">⚙ ${tr('Filters')}${nFilters ? ` (${nFilters})` : ''}</button>
      <a class="btn ghost sm" href="#/search${deckQuery ? `?${deckQuery}` : ''}">☰ ${tr('List view')}</a></div>
    <form class="card filters" id="filters" hidden>
      <div class="form-grid">
      <div class="field"><label>${isFamily ? tr('Lives in') : tr('Family country')}</label><select name="country">${options(COUNTRIES, q.country, tr('Anywhere'))}</select></div>
      ${isFamily ? `<div class="field"><label>${tr('Nationality')}</label><select name="nationality">${options(COUNTRIES, q.nationality, tr('Any'))}</select></div>` : ''}
      <div class="field"><label>${tr('Language')}</label><select name="language">${options(LANGS, q.language, tr('Any'))}</select></div>
      ${isFamily ? `<div class="field"><label>${tr('Age')}</label><div class="row" style="flex-wrap:nowrap"><input type="number" name="min_age" min="17" max="35" placeholder="${tr('min')}" value="${esc(q.min_age)}"><input type="number" name="max_age" min="17" max="35" placeholder="${tr('max')}" value="${esc(q.max_age)}"></div></div>
      <div class="field"><label>${tr('Available by')}</label><input type="date" name="available_by" value="${esc(q.available_by)}"></div>` : ''}
      </div>
      <div class="row">${isFamily ? `<label class="check"><input type="checkbox" name="driver" value="1" ${q.driver ? 'checked' : ''}> ${tr('Driver')}</label>
        <label class="check"><input type="checkbox" name="cpr" value="1" ${q.cpr ? 'checked' : ''}> ${tr('CPR or first aid')}</label>` : ''}
        <label class="check"><input type="checkbox" name="verified" value="1" ${q.verified ? 'checked' : ''}> ${tr('ID verified only')}</label>
        <span style="flex:1"></span><a class="btn ghost sm" href="#/discover">${tr('Clear')}</a><button class="btn sm">${tr('Apply')}</button></div>
    </form>
    <div class="deck" id="deck"><div class="deck-empty">${tr('Finding people for you…')}</div></div>
    <div class="deck-actions" id="deckActions">
      <button class="round sm undo" id="undo" title="${tr('Undo last swipe')}">↺</button>
      <button class="round lg nope" id="nope" title="${tr('Pass')} (←)">✕</button>
      <button class="round sm super" id="super" title="${tr('Super like')} (↑)">★</button>
      <button class="round lg like" id="like" title="${tr('Like')} (→)">♥</button>
      <button class="round sm info" id="info" title="${tr('Full profile')}">ⓘ</button>
    </div>
    <p class="muted small center hint">${tr('Drag the card, or use ← → ↑ on your keyboard.')}</p></div>`);
  document.getElementById('toggleFilters').onclick = () => { const f = document.getElementById('filters'); f.hidden = !f.hidden; };
  document.getElementById('filters').onsubmit = (e) => {
    e.preventDefault();
    go(`#/discover?${new URLSearchParams(Object.entries(formData(e.target)).filter(([, v]) => v))}`);
  };
  document.getElementById('nope').onclick = () => swipeTop('pass');
  document.getElementById('like').onclick = () => swipeTop('like');
  document.getElementById('super').onclick = () => swipeTop('super');
  document.getElementById('info').onclick = () => deck[0] && go(`#/u/${deck[0].user.id}`);
  document.getElementById('undo').onclick = undoSwipe;
  await loadDeck();
};

async function loadDeck(frontId) {
  const { results, awaiting_agency } = await api(`/discover${deckQuery ? `?${deckQuery}` : ''}`);
  deck = results; deckAwaiting = awaiting_agency;
  if (frontId) { const i = deck.findIndex((r) => r.user.id === frontId); if (i > 0) deck.unshift(...deck.splice(i, 1)); }
  renderDeck();
}

function renderDeck() {
  const $deck = document.getElementById('deck'); if (!$deck) return;
  document.getElementById('deckActions').classList.toggle('disabled', !deck.length);
  if (!deck.length && deckAwaiting) {
    $deck.innerHTML = `<div class="deck-empty"><div style="font-size:3rem">⏳</div><h2>${tr('{agency} approves your account first', { agency: esc(deckAwaiting) })}</h2>
      <p class="muted">${tr('They will be in touch soon. Once they approve you, their au pairs show here.')}</p></div>`;
    return;
  }
  if (!deck.length) {
    $deck.innerHTML = `<div class="deck-empty"><div style="font-size:3rem">🌍</div><h2>${tr("You've seen everyone for now")}</h2>
      <p class="muted">${me.user.role === 'family' ? tr('New au pairs join every day. Try wider filters, or take another look at people you passed.') : tr('New families join every day. Try wider filters, or take another look at people you passed.')}</p>
      <div class="row" style="justify-content:center"><button class="btn secondary" id="resetPasses">${tr('Show passed profiles again')}</button><a class="btn ghost" href="#/discover">${tr('Clear filters')}</a></div></div>`;
    document.getElementById('resetPasses').onclick = async () => { await api('/swipes/passes', { method: 'DELETE' }); loadDeck(); };
    return;
  }
  $deck.innerHTML = deck.slice(0, 3).map((r, i) => `<div class="swipe-card" data-i="${i}" style="z-index:${10 - i};transform:scale(${1 - i * 0.04}) translateY(${i * 14}px)">
      ${gallery(r.user, { cls: 'card-gallery' })}
      <div class="stamp like">${tr('LIKE')}</div><div class="stamp nope">${tr('NOPE')}</div><div class="stamp super">${tr('SUPER')}</div>
      ${r.match ? `<div class="card-score ${r.match.score >= 75 ? 'high' : ''}">${tr('{n}% match', { n: r.match.score })}</div>` : ''}
      ${r.likes_you ? `<div class="likes-you">💛 ${tr('Likes you')}</div>` : ''}
      <div class="card-shade"></div>${cardCaption(r)}</div>`).join('');
  const top = $deck.querySelector('.swipe-card[data-i="0"]');
  const gal = top.querySelector('.gallery');
  let sx = 0; let sy = 0; let dx = 0; let dy = 0; let dragging = false;
  let vx = 0; let vy = 0; let last = null; // release speed, px per ms, from the last moves
  const box = top.getBoundingClientRect();
  const need = swipeNeeds(box.width, box.height);
  top.addEventListener('pointerdown', (e) => { dragging = true; sx = e.clientX; sy = e.clientY; dx = dy = vx = vy = 0; last = { x: e.clientX, y: e.clientY, t: e.timeStamp }; top.setPointerCapture(e.pointerId); top.style.transition = 'none'; });
  top.addEventListener('pointermove', (e) => {
    if (!dragging) return;
    dx = e.clientX - sx; dy = e.clientY - sy;
    if (last && e.timeStamp > last.t) { vx = (e.clientX - last.x) / (e.timeStamp - last.t); vy = (e.clientY - last.y) / (e.timeStamp - last.t); }
    last = { x: e.clientX, y: e.clientY, t: e.timeStamp };
    top.style.transform = `translate(${dx}px, ${dy}px) rotate(${dx / 30}deg)`;
    // Each stamp is fully shown exactly when letting go would count.
    top.querySelector('.stamp.like').style.opacity = Math.max(0, Math.min(1, dx / need.side));
    top.querySelector('.stamp.nope').style.opacity = Math.max(0, Math.min(1, -dx / need.side));
    top.querySelector('.stamp.super').style.opacity = Math.abs(dx) < Math.abs(dy) / 2 ? Math.max(0, Math.min(1, -dy / need.up)) : 0;
  });
  const end = (e) => {
    if (!dragging) return; dragging = false;
    top.style.transition = '';
    if (Math.abs(dx) + Math.abs(dy) < 6 && e.type === 'pointerup') {
      // A tap: the caption opens the profile, the photo flips through pictures.
      const info = top.querySelector('.card-info').getBoundingClientRect();
      if (e.clientY >= info.top) return go(`#/u/${deck[0].user.id}`);
      gal.tap?.(e.clientX);
      top.style.transform = '';
      return;
    }
    const decision = swipeDecision({ dx, dy, vx, vy, ...need });
    if (decision) return swipeTop(decision);
    top.style.transform = '';
    top.querySelectorAll('.stamp').forEach((st) => { st.style.opacity = 0; });
  };
  top.addEventListener('pointerup', end);
  top.addEventListener('pointercancel', end);
}

// When a drag counts as a like, pass or super like: the same rules as the phone app (mobile/src/swipeRules.js).
// It must travel 45% of the card's width sideways (at least 150 px), or 28% of its height up, mostly in that direction,
// and not be heading back to the middle when let go. Shorter drags, slanted drags and flicks spring back.
function swipeNeeds(width, height) { return { side: Math.max(150, width * 0.45), up: Math.max(200, height * 0.28) }; }
function swipeDecision({ dx, dy, vx, vy, side, up }) {
  if (Math.abs(dx) >= side && Math.abs(dx) >= Math.abs(dy) * 1.2) {
    if (dx > 0 ? vx < -0.2 : vx > 0.2) return null;
    return dx > 0 ? 'like' : 'pass';
  }
  if (-dy >= up && -dy >= Math.abs(dx) * 2 && vy <= 0.2) return 'super';
  return null;
}

let swiping = false;
async function swipeTop(direction) {
  const r = deck[0]; if (!r || swiping) return;
  swiping = true;
  const top = document.querySelector('.swipe-card[data-i="0"]');
  if (top) {
    top.style.transition = 'transform .35s ease-out, opacity .35s';
    top.querySelector(`.stamp.${direction === 'pass' ? 'nope' : direction}`).style.opacity = 1;
    top.style.transform = direction === 'like' ? 'translate(140%, 40px) rotate(24deg)' : direction === 'pass' ? 'translate(-140%, 40px) rotate(-24deg)' : 'translate(0, -140%)';
    top.style.opacity = '0';
  }
  try {
    const [res] = await Promise.all([api('/swipe', { method: 'POST', body: { target_id: r.user.id, direction } }), new Promise((ok) => setTimeout(ok, 300))]);
    deck.shift();
    renderDeck();
    if (res.matched) { showMatch(res.other || r.user, res.conversation_id); refreshMe(); }
    if (deck.length < 2) { const keep = deck.map((x) => x.user.id); const { results } = await api(`/discover${deckQuery ? `?${deckQuery}` : ''}`); deck = [...deck, ...results.filter((x) => !keep.includes(x.user.id))]; renderDeck(); }
  } catch (e) { if (!needsCode(e)) toast(e.message); renderDeck(); }
  finally { swiping = false; }
}

async function undoSwipe() {
  try { const { user } = await api('/swipe/undo', { method: 'POST' }); await loadDeck(user.id); toast(tr('Brought back {name}', { name: user.name })); }
  catch (e) { toast(e.message); }
}

function showMatch(other, convId) {
  const el = document.createElement('div');
  el.className = 'match-overlay';
  el.innerHTML = `<div class="match-box"><div class="match-title">${tr("It's a match!")}</div>
    <p>${tr('You and {name} liked each other.', { name: esc(other.name) })}</p>
    <div class="match-photos">${photoOrPlaceholder(me.user, 'match-photo')}${photoOrPlaceholder(other, 'match-photo')}</div>
    <a class="btn" href="#/messages/${convId}">💬 ${tr('Send a message')}</a>
    <button class="btn ghost" id="keep">${tr('Keep swiping')}</button></div>`;
  document.body.appendChild(el);
  const close = () => el.remove();
  el.querySelector('#keep').onclick = close;
  el.querySelector('a').onclick = close;
  el.onclick = (e) => { if (e.target === el) close(); };
}

document.addEventListener('keydown', (e) => {
  if (!document.getElementById('deck') || e.target.closest('input, textarea, select')) return;
  if (e.key === 'ArrowRight') swipeTop('like');
  else if (e.key === 'ArrowLeft') swipeTop('pass');
  else if (e.key === 'ArrowUp') { e.preventDefault(); swipeTop('super'); }
});

// ---------- likes ----------
const tile = (r, extra = '') => `<a class="tile" href="#/u/${r.user.id}">${photoOrPlaceholder(r.user, 'tile-img')}<div class="card-shade"></div>
  ${r.super ? `<span class="tile-super">★ ${tr('Super like')}</span>` : ''}${r.match ? `<span class="tile-score">${r.match.score}%</span>` : ''}
  <div class="tile-info"><strong>${esc(r.user.name)}${ageOf(r) ? `, ${ageOf(r)}` : ''}</strong><span>${flag(r.user.country)} ${esc(country(r.user.country))}</span>${extra}</div></a>`;

views.likes = async () => {
  const { likes, locked, count } = await api('/likes');
  if (locked) {
    return render(`<h1>${trn(count, '{n} person likes you', '{n} people like you')}</h1>
      <div class="card" style="text-align:center"><p style="font-size:40px;margin:0">💛</p>
      <p>${tr('Get the Family Pass to see who liked you and to message au pairs.')}</p><a class="btn" href="#/family-pass">${tr('See the Family Pass')}</a></div>`);
  }
  render(`<h1>${trn(likes.length, '{n} person likes you', '{n} people like you')}</h1>
    <p class="muted">${tr('Like them back to match and start chatting.')}</p>
    <div class="tiles">${likes.map((l) => tile(l, l.message ? `<em>“${esc(l.message.slice(0, 60))}${l.message.length > 60 ? '…' : ''}”</em>` : '')).join('')
    || `<div class="empty" style="grid-column:1/-1"><div style="font-size:2.4rem">💛</div>${tr('No new likes yet. Keep your profile fresh and keep swiping!')}
      <p class="small">💡 ${tr('Tip: profiles with 3 or more photos, a few words about you and the ID verified badge get the most likes.')}</p>
      <div class="row" style="justify-content:center"><a class="btn" href="#/discover">${tr('Discover')}</a><a class="btn ghost" href="#/profile">${tr('Improve my profile')}</a></div></div>`}</div>`);
};

// ---------- matches ----------
views.matches = async () => {
  const { conversations } = await api('/conversations');
  const fresh = conversations.filter((c) => !c.last_body);
  render(`<h1>${tr('Matches')}</h1>
    <div class="match-row">${conversations.map((c) => `<a href="#/messages/${c.id}" class="match-bubble">${photoOrPlaceholder(c.other, 'bubble-img')}
      ${c.unread ? '<span class="dot"></span>' : ''}<span>${esc(c.other.name.split(' ')[0] === 'The' ? c.other.name.split(' ')[1] : c.other.name.split(' ')[0])}</span></a>`).join('')
      || `<div class="card empty" style="width:100%;margin:0"><div style="font-size:2.4rem">💞</div><strong>${tr('No matches yet.')}</strong>
        <p class="small">${tr("A match happens when you and someone else both like each other. Like people on Discover, and check Likes for people who already liked you.")}</p>
        <div class="row" style="justify-content:center"><a class="btn" href="#/discover">${tr('Start swiping')}</a><a class="btn ghost" href="#/likes">${tr('Likes')}</a></div></div>`}</div>
    <h2 style="margin-top:20px">${tr('Messages')}</h2>
    <div class="card" style="padding:0">${conversations.filter((c) => c.last_body).map((c) => `<a href="#/messages/${c.id}" class="convo">
      ${photoOrPlaceholder(c.other, 'avatar')}<div style="flex:1;min-width:0"><div class="spread"><strong>${esc(c.other.name)}</strong><span class="muted small">${c.last_at ? fmtTime(c.last_at) : ''}</span></div>
      <div class="${c.unread ? '' : 'muted'} small ellipsis">${c.unread ? '<strong>' : ''}${esc(c.last_body)}${c.unread ? '</strong>' : ''}</div></div>${c.unread ? `<span class="badge">${c.unread}</span>` : ''}</a>`).join('')
      || `<div class="empty">${fresh.length ? `${tr('Say hi to your new matches above!')}<p class="small">💡 ${tr('Ask about daily routines, hobbies and what they hope for from the year. When it feels right, start a free 📹 video call from the chat.')}</p>` : tr('Your conversations will show up here.')}</div>`}</div>`);
};


function profileCompleteness() {
  const p = me.profile || {}; const u = me.user;
  const checks = u.role === 'aupair'
    ? [u.country, u.photos?.length, p.birth_date, p.nationality, p.languages?.length, p.preferred_countries?.length, p.age_groups?.length, p.available_from, p.duration_months, p.bio]
      : [u.country, u.city, u.photos?.length, p.children?.length, p.languages?.length, p.start_date, p.duration_months, p.weekly_hours, p.pocket_money, p.bio];
  return Math.round((checks.filter(Boolean).length / checks.length) * 100);
}

// Flyers and ads link to pairmundo.com/?src=<name>. Remember it for this visit so the waitlist knows which one worked.
function adSource() {
  try {
    const src = new URLSearchParams(location.search).get('src');
    if (src) sessionStorage.setItem('src', src);
    return src || sessionStorage.getItem('src') || undefined;
  } catch { return undefined; }
}

// Ambassadors share pairmundo.com/?ref=CODE. Keep the code on this device, so it is still there when they sign up.
function refCode() {
  try {
    const ref = new URLSearchParams(location.search).get('ref');
    if (ref) localStorage.setItem('ref', ref.trim().toUpperCase());
    return localStorage.getItem('ref') || undefined;
  } catch { return undefined; }
}
// Ambassadors are paid in US dollars. US$ rather than $, which reads as pesos in much of Latin America.
const usd = (cents) => `US$${(cents / 100).toFixed(2).replace(/\.00$/, '')}`;

// Early family bonus: the first families to sign up before launch get extra free days to use whenever they like.
function earlyOfferNote(id) {
  api('/early-family-offer').then((o) => {
    const el = document.getElementById(id);
    if (!el || !o.open) return;
    el.innerHTML = `<div class="alert info">🎁 ${tr('Host families: sign up before launch and get {days} extra free days of the Family Pass on top of the free trial, to use whenever it suits you. For the first {cap} families.', { days: o.days, cap: o.cap })}${
      o.spots_left < 100 ? ` <strong>${tr('Only {n} spots left.', { n: o.spots_left })}</strong>` : ''}</div>`;
  }).catch(() => {});
}

// The hero loop is a short, silent app tour. It loads only after the page has, and not at all for people who asked
// for less motion or less data: they keep the still poster.
function heroMotion() {
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches || navigator.connection?.saveData;
  const v = document.getElementById('heroLoop');
  if (v && !still) {
    const start = () => { v.src = '/media/hero-loop.mp4'; v.play().catch(() => {}); };
    if (document.readyState === 'complete') start(); else addEventListener('load', start, { once: true });
  }
  if (still || !('IntersectionObserver' in window)) return;
  const io = new IntersectionObserver((seen) => seen.forEach((e) => {
    if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); }
  }), { rootMargin: '0px 0px -40px 0px' });
  document.querySelectorAll('#app .feature').forEach((el, i) => { el.classList.add('reveal'); el.style.transitionDelay = `${(i % 4) * 60}ms`; io.observe(el); });
}

// Store badges in the stores' own style: black, the store's logo, "Download on the App Store" / "GET IT ON Google Play".
// Logos from Simple Icons (CC0).
const STORE_LOGOS = {
  ios: '<path d="M12.152 6.896c-.948 0-2.415-1.078-3.96-1.04-2.04.027-3.91 1.183-4.961 3.014-2.117 3.675-.546 9.103 1.519 12.09 1.013 1.454 2.208 3.09 3.792 3.039 1.52-.065 2.09-.987 3.935-.987 1.831 0 2.35.987 3.96.948 1.637-.026 2.676-1.48 3.676-2.948 1.156-1.688 1.636-3.325 1.662-3.415-.039-.013-3.182-1.221-3.22-4.857-.026-3.04 2.48-4.494 2.597-4.559-1.429-2.09-3.623-2.324-4.39-2.376-2-.156-3.675 1.09-4.61 1.09zM15.53 3.83c.843-1.012 1.4-2.427 1.245-3.83-1.207.052-2.662.805-3.532 1.818-.78.896-1.454 2.338-1.273 3.714 1.338.104 2.715-.688 3.559-1.701"/>',
  android: '<path d="M22.018 13.298l-3.919 2.218-3.515-3.493 3.543-3.521 3.891 2.202a1.49 1.49 0 0 1 0 2.594zM1.337.924a1.486 1.486 0 0 0-.112.568v21.017c0 .217.045.419.124.6l11.155-11.087L1.337.924zm12.207 10.065l3.258-3.238L3.45.195a1.466 1.466 0 0 0-.946-.179l11.04 10.973zm0 2.067l-11 10.933c.298.036.612-.016.906-.183l13.324-7.54-3.23-3.21z"/>',
};
function storeBadges(apps) {
  const badge = (os, small, big) => `<a class="store-badge" href="${esc(apps[os])}" target="_blank" rel="noopener" aria-label="${esc(`${small} ${big}`)}">
    <svg viewBox="0 0 24 24" aria-hidden="true" fill="currentColor">${STORE_LOGOS[os]}</svg><span><small>${small}</small><b>${big}</b></span></a>`;
  return `<div class="store-badges">${[apps.ios && badge('ios', tr('Download on the'), 'App Store'), apps.android && badge('android', tr('GET IT ON'), 'Google Play')].filter(Boolean).join('')}</div>`;
}

// The landing page says "coming soon" until an app is out. The server hands back each live store link,
// and the page swaps in its badge. The waitlist stays only while one of the apps is still to come.
function appAvailability() {
  api('/apps').then((apps) => {
    if (!apps.ios && !apps.android) return;
    const both = apps.ios && apps.android;
    const soon = both ? '' : apps.ios ? tr('Android app coming soon') : tr('iPhone app coming soon');
    const hero = document.getElementById('appAvail');
    if (hero) hero.innerHTML = `${storeBadges(apps)}${soon ? `<span class="chip">📱 ${soon}</span>` : ''}`;
    document.querySelectorAll('#app .wait-card').forEach((card, i) => {
      // The lower card keeps its waitlist form for the app still to come.
      if (!both && i > 0) { card.querySelector('h2').textContent = soon; return; }
      card.querySelector('h2').textContent = tr('Get the app');
      const p = card.querySelector('p.muted');
      if (p) p.textContent = both ? tr('PairMundo is on the App Store and Google Play. Download it and start swiping.')
        : tr("{soon}. Leave your email and we'll tell you the day it arrives.", { soon });
      if (both) card.querySelectorAll('form.waitlist, #earlyOffer').forEach((el) => el.remove());
      card.querySelector('h2').insertAdjacentHTML('afterend', storeBadges(apps));
    });
  }).catch(() => {});
}

// Points visitors to the au pair page for the country they seem to be in (from the browser's region), so a family in
// Sweden sees Sweden's rules and one in Germany sees Germany's. Swedish speakers get the Swedish page.
function localCountryLink() {
  const cc = (navigator.language.split('-')[1] || '').toUpperCase();
  if (!cc) return;
  api('/programs').then(({ programs }) => {
    const p = programs.find((x) => x.code === cc);
    const hero = document.querySelector('#app .hero-text');
    if (!p || !hero) return;
    const slug = p.name.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    const href = cc === 'SE' && LANG === 'sv' ? '/sv/au-pair-app/sverige' : `/au-pair-app/${slug}`;
    hero.insertAdjacentHTML('beforeend', `<p class="small" style="margin-top:8px"><a href="${href}">${flag(cc)} ${tr('Au pair in {country}: rules, pocket money and how PairMundo works', { country: esc(country(cc)) })} →</a></p>`);
  }).catch(() => {});
}

function landing() {
  const waitForm = (id) => `<form class="waitlist" id="${id}">
      <input name="email" type="email" required autocomplete="email" placeholder="${tr('Your email')}" aria-label="${tr('Your email')}">
      <select name="role" aria-label="${tr('I am')}"><option value="family">${tr('A host family')}</option><option value="aupair">${tr('An au pair')}</option></select>
      <button class="btn">${tr('Notify me')}</button></form>`;
  render(`
    <section class="hero"><div class="hero-text">
      <div id="appAvail" class="app-avail"><span class="chip">📱 ${tr('iPhone and Android apps coming soon')}</span></div>
      <h1>${tr('Swipe. Match. Welcome your au pair.')}</h1>
      <p>${tr("Photo-first profiles from families and au pairs worldwide. Swipe right on the ones you like; when it's mutual, you're matched and can chat. Program rules, verification and two-way reviews are built in.")}</p>
      <div class="row" style="justify-content:center"><a class="btn" href="#/register?role=family">${tr("I'm a host family")}</a>
      <a class="btn secondary" href="#/register?role=aupair">${tr('I want to be an au pair')}</a>
      <a class="btn secondary" href="#/agency-signup">${tr("I'm an au pair agency")}</a></div>
      <p class="small muted" style="margin-top:12px">${tr('Free for au pairs. Swiping and matching are free for everyone.')}</p></div>
      <div class="hero-visual" aria-hidden="true">
        ${[['nolan', ''], ['josue', ''], ['dam', tr('Au pair')], ['nathan', tr('Host family')]].map(([n, label], i) => `<figure class="pol pol-${i + 1}">
          <img src="/media/hero-${n}.webp" alt="" width="360" height="400" decoding="async">${label ? `<figcaption>${label}</figcaption>` : ''}</figure>`).join('')}
        <div class="phone"><video id="heroLoop" muted loop playsinline preload="none" poster="/media/hero-loop-poster.webp" width="540" height="1170"></video></div>
      </div>
    </section>
    <section class="card wait-card"><div id="invited"></div><h2>${tr('Be the first to get the app')}</h2>
      <p class="muted">${tr("Leave your email and we'll tell you the day PairMundo arrives on the App Store and Google Play. No spam, and you can leave the list anytime.")}</p>
      <div id="earlyOffer"></div>${waitForm('wait1')}<div id="waitMsg1"></div></section>
    <section class="band band-warm"><h2 class="center">${tr('How it works')}</h2>
    <div class="grid steps">${[['1', tr('Create your profile'), tr('Add photos, languages, dates and what you are looking for. It takes about ten minutes.')],
    ['2', tr('Swipe and match'), tr('Like the profiles that fit. When the feeling is mutual, chat opens and you can get to know each other.')],
    ['3', tr('Plan the placement'), tr('Agree on dates, hours and pocket money. PairMundo checks them against the country rules and keeps a checklist for both of you.')]]
    .map(([n, t, d]) => `<div class="card feature"><div class="step-n">${n}</div><h3>${t}</h3><p class="muted">${d}</p></div>`).join('')}</div></section>
    <h2 class="center" style="margin:36px 0 16px">${tr('Why families and au pairs choose PairMundo')}</h2>
    <div class="grid features">
      ${[['🔥', tr('Swipe to match'), tr("Swipe right to like, left to pass, up to super like. When you both like each other it's a match.")],
    ['🎯', tr('Smart matching'), tr('A match score that weighs languages, dates, childcare experience, destination wishes and program eligibility, with the reasons shown.')],
    ['⭐', tr('Two-way reviews'), tr('Families and au pairs rate each other after a real placement. Reviews stay hidden until both sides submit, so they are honest.')],
    ['🛂', tr('Program rules built in'), tr('Age limits, maximum hours and minimum pocket money for each country are checked before a placement can be agreed.')],
    ['💬', tr('Safe messaging'), tr('Chat opens only when you match, so nobody can message you out of the blue. Phone numbers, emails and social handles stay out of chats until a placement is confirmed. Report anything suspicious in one click.')],
    ['✅', tr('Placement checklist'), tr('Contract, visa, insurance, travel, language course and check-ins tracked for both sides.')],
    ['🛡️', tr('Verified profiles'), tr('Members can verify their ID with a passport or ID card and a selfie, and program staff check references and backgrounds. The badges show on every profile.')],
    ['🌍', tr('In your language'), tr('PairMundo speaks English, Swedish, Spanish, French, German and Portuguese, and so do the emails it sends you.')]]
    .map(([i, t, d]) => `<div class="card feature"><div class="icon">${i}</div><h3>${t}</h3><p class="muted">${d}</p></div>`).join('')}
    </div>
    <section class="card wait-card" style="margin-top:32px"><h2>${tr('Get the app')}</h2>${waitForm('wait2')}<div id="waitMsg2"></div></section>`);
  earlyOfferNote('earlyOffer');
  appAvailability();
  heroMotion();
  localCountryLink();
  // Someone an ambassador invited sees who, so they know they're in the right place. Not when they scanned a flyer
  // or a salon card (?src=…): they've never met the ambassador, so a stranger's name would only confuse them.
  const ref = refCode();
  if (ref && !adSource()) api(`/referral/${encodeURIComponent(ref)}`).then((a) => {
    document.getElementById('invited').innerHTML = `<div class="alert info" style="text-align:center">👋 ${tr('{name} invited you to PairMundo.', { name: esc(a.name) })}</div>`;
  }).catch(() => { try { localStorage.removeItem('ref'); } catch { /* private mode */ } });
  // Someone who scanned a flyer, or followed an ambassador's link, came for the waitlist, so take them straight to it.
  if (new URLSearchParams(location.search).get('src') || new URLSearchParams(location.search).get('ref')) {
    adSource();
    const card = document.getElementById('wait1');
    card.scrollIntoView({ block: 'center' });
    card.querySelector('select').value = new URLSearchParams(location.search).get('role') === 'aupair' ? 'aupair' : 'family';
  }
  for (const n of [1, 2]) {
    const f = document.getElementById(`wait${n}`);
    f.onsubmit = async (e) => {
      e.preventDefault();
      const $msg = document.getElementById(`waitMsg${n}`);
      f.querySelector('button').disabled = true;
      try {
        await api('/waitlist', { method: 'POST', body: { ...formData(f), country: (navigator.language.split('-')[1] || '').toUpperCase() || undefined, source: adSource(), ref_code: refCode() } });
        f.hidden = true;
        $msg.innerHTML = `<div class="alert ok">✓ ${tr("You're on the list! Check your inbox for a confirmation email.")}</div>`;
      } catch (err) { f.querySelector('button').disabled = false; $msg.innerHTML = `<div class="alert error">${esc(err.message)}</div>`; }
    };
  }
}

views.login = () => {
  render(`<div class="card" style="max-width:420px;margin:32px auto"><h1>${tr('Sign in')}</h1>
    <form id="f"><div class="field"><label>${tr('Email')}</label><input name="email" type="email" required autocomplete="email"></div>
    <div class="field"><label>${tr('Password')}</label><input name="password" type="password" required autocomplete="current-password"></div>
    <div id="err"></div><button class="btn" style="width:100%">${tr('Sign in')}</button></form>
    <p class="small"><a href="#/forgot">${tr('Forgot password?')}</a></p>
    <p class="muted small">${tr('New here?')} <a href="#/register">${tr('Create an account')}</a>${['localhost', '127.0.0.1'].includes(location.hostname) ? '<br>Demo: maria@aupair.test, millers@aupair.test or admin@aupair.test, password <code>password123</code>.' : ''}</p></div>`);
  document.getElementById('f').onsubmit = async (e) => {
    e.preventDefault();
    try { await api('/auth/login', { method: 'POST', body: formData(e.target) }); await refreshMe(); afterLogin(); }
    catch (err) { document.getElementById('err').innerHTML = `<div class="alert error">${esc(err.message)}</div>`; }
  };
};

views.register = (_, query) => {
  const role = query.get('role') || 'family';
  render(`<div class="card" style="max-width:480px;margin:32px auto"><h1>${tr('Create your account')}</h1>
    <form id="f">
      <div class="field"><label>${tr('I am')}</label><select name="role">
        <option value="family" ${role === 'family' ? 'selected' : ''}>${tr('A host family')}</option>
        <option value="aupair" ${role === 'aupair' ? 'selected' : ''}>${tr('An au pair')}</option></select></div>
      <div id="earlyOffer"></div>
      <div class="field"><label>${tr('Name')}</label><input name="name" required placeholder="${tr('e.g. Maria Lopez or The Smith Family')}"><p class="muted small">${tr('Other members see only your first name and last initial, like Maria L. Your full name is shared once you both confirm a placement.')}</p></div>
      <div class="form-grid"><div class="field"><label>${tr('Country you live in')}</label><select name="country" required>${options(COUNTRIES, '', tr('Choose…'))}</select></div>
      <div class="field"><label>${tr('City')}</label><input name="city"></div></div>
      <div class="field"><label>${tr('Email')}</label><input name="email" type="email" required autocomplete="email" value="${esc(query.get('email') || '')}"></div>
      <div class="field"><label>${tr('Password')}</label><input name="password" type="password" minlength="8" required autocomplete="new-password"></div>
      <div class="field"><label>${tr('Referral code (optional)')}</label><input name="ref_code" value="${esc(refCode() || '')}" autocapitalize="characters" autocomplete="off" placeholder="${tr('From the person or agency who invited you')}"></div>
      <div id="err"></div><button class="btn" style="width:100%">${tr('Create account')}</button>
      <p class="muted small" style="text-align:center">${tr('By creating an account you agree to the {terms} and the {privacy}.', { terms: `<a href="/terms" target="_blank">${tr('Terms of Use')}</a>`, privacy: `<a href="/privacy" target="_blank">${tr('Privacy Policy')}</a>` })}</p></form>
    <p class="small" style="text-align:center;margin-top:12px">${tr('Are you an au pair agency?')} <a href="#/agency-signup${query.get('email') ? `?email=${encodeURIComponent(query.get('email'))}` : ''}">${tr('Create an agency account')}</a></p>
    <p class="small" style="text-align:center">${tr('Not an au pair or a host family, but want to recommend PairMundo?')} <a href="#/ambassador-signup${query.get('email') ? `?email=${encodeURIComponent(query.get('email'))}` : ''}">${tr('Create an ambassador account')}</a></p></div>`);
  earlyOfferNote('earlyOffer');
  document.getElementById('f').onsubmit = async (e) => {
    e.preventDefault();
    try { await api('/auth/register', { method: 'POST', body: { ...formData(e.target), source: adSource() } }); await refreshMe(); toast(tr('Welcome! Check your email for your code.')); go('#/verify'); }
    catch (err) { document.getElementById('err').innerHTML = `<div class="alert error">${esc(err.message)}</div>`; }
  };
};

const errBox = (err) => { document.getElementById('err').innerHTML = `<div class="alert error">${esc(err.message)}</div>`; };

// A personal link from the "finish your profile" email: we started a profile from the person's waitlist spot, and
// they add their name and a password to make it theirs. Nothing is visible until they do.
views.claim = async ([token]) => {
  let i;
  try { i = await api(`/auth/claim/${encodeURIComponent(token || '')}`); }
  catch (err) {
    render(`<div class="card" style="max-width:480px;margin:32px auto"><div class="alert error">${esc(err.message)}</div>
      <div class="row"><a class="btn" href="#/login">${tr('Sign in')}</a><a class="btn secondary" href="#/register">${tr('Create your account')}</a></div></div>`);
    return;
  }
  render(`<div class="card" style="max-width:480px;margin:32px auto"><h1>${tr('Finish your profile')}</h1>
    <p>${tr('We started your profile from your waitlist spot. It stays hidden until you add your name and choose a password.')}</p>
    <form id="f">
      <div class="field"><label>${tr('Email')}</label><input value="${esc(i.email)}" disabled></div>
      ${i.role ? '' : `<div class="field"><label>${tr('I am')}</label><select name="role" required><option value="">${tr('Choose…')}</option>
        <option value="family">${tr('A host family')}</option><option value="aupair">${tr('An au pair')}</option></select></div>`}
      <div class="field"><label>${tr('Name')}</label><input name="name" required placeholder="${tr('e.g. Maria Lopez or The Smith Family')}"><p class="muted small">${tr('Other members see only your first name and last initial, like Maria L. Your full name is shared once you both confirm a placement.')}</p></div>
      <div class="form-grid"><div class="field"><label>${tr('Country you live in')}</label><select name="country" required>${options(COUNTRIES, i.country || '', tr('Choose…'))}</select></div>
      <div class="field"><label>${tr('City')}</label><input name="city"></div></div>
      <div class="field"><label>${tr('Password')}</label><input name="password" type="password" minlength="8" required autocomplete="new-password"></div>
      <div id="err"></div><button class="btn" style="width:100%">${tr('Finish my profile')}</button>
      <p class="muted small" style="text-align:center">${tr('By creating an account you agree to the {terms} and the {privacy}.', { terms: `<a href="/terms" target="_blank">${tr('Terms of Use')}</a>`, privacy: `<a href="/privacy" target="_blank">${tr('Privacy Policy')}</a>` })}</p></form>
    <p class="muted small" style="text-align:center">${tr("Didn't ask for this? Close this page: nothing is shown, and the link stops working on its own.")}</p></div>`);
  document.getElementById('f').onsubmit = async (e) => {
    e.preventDefault();
    try { await api(`/auth/claim/${encodeURIComponent(token)}`, { method: 'POST', body: formData(e.target) }); await refreshMe(); toast(tr('Welcome! Now add a photo and a few lines about yourself.')); go('#/profile'); }
    catch (err) { errBox(err); }
  };
};

// ---------- partner agencies ----------
// Agencies get their own account: no profile, nobody sees it, and once PairMundo links it to the agency's code it
// shows how the agency's au pairs are doing.
const WORKS_AS = () => ({ sending: tr('Sending agency'), host: tr('Host agency'), both: tr('Both') });
const WORKS_AS_SUB = () => ({ sending: tr('We send au pairs abroad'), host: tr('We find host families'), both: tr('We send au pairs and find host families') });

// ---------- glossary ----------
// PairMundo's own words (sending agency, Family Pass, placement, ...) get a dotted underline on agency pages. Hovering
// one shows what it means and moving away hides it; on a phone, tapping it shows it and tapping anywhere else hides it.
const GLOSSARY = () => [
  [[tr('sending agency'), tr('sending agencies')], tr("An agency in the au pair's home country. It finds and prepares au pairs and sends them abroad to a host family.")],
  [[tr('host agency'), tr('host agencies')], tr("An agency in the family's country. It finds and checks host families, handles the contract and visa paperwork, and supports the family and au pair during the stay.")],
  [[tr('Family Pass')], tr('What host families buy to message au pairs and see who liked them. Au pairs never pay.')],
  [[tr('placement'), tr('placed')], tr('When a family and an au pair agree on a stay. Both confirm it in the app, then sign the au pair agreement. Agency fees are counted at this moment.')],
  [[tr('agency code'), tr('your code')], tr('Your own code, like SUNRISE. Au pairs and families who sign up with it are linked to your agency and show up on your page.')],
  [[tr('founding partner'), tr('founding partners')], tr('Agencies that join PairMundo by 31 December 2026. They pay €97 a month instead of €129 for their first 12 months.')],
  [[tr('Closed Loop')], tr('Your own closed space on PairMundo: you approve your families, and contact details stay hidden in chats until a placement is confirmed.')],
];
/** Underlines the first use of each glossary word inside root. */
function glossify(root) {
  if (!root) return;
  const esc2 = (x) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  for (const [names, tip] of GLOSSARY()) {
    const re = new RegExp(`(^|[^\\p{L}])(${names.filter(Boolean).sort((a, b) => b.length - a.length).map(esc2).join('|')})(?![\\p{L}])`, 'iu');
    const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, { acceptNode: (n) => (n.parentElement.closest('.term, script, style, textarea, option, select, button, a, h1, .wa-tip, code, input')
      ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT) });
    for (let n = walk.nextNode(); n; n = walk.nextNode()) {
      const m = re.exec(n.nodeValue);
      if (!m) continue;
      const at = m.index + m[1].length;
      const word = n.splitText(at);
      word.splitText(m[2].length);
      const span = document.createElement('span');
      span.className = 'term'; span.tabIndex = 0; span.dataset.tip = tip; span.setAttribute('role', 'button'); span.setAttribute('aria-label', `${m[2]}: ${tip}`);
      word.replaceWith(span); span.append(word);
      break;
    }
  }
}
const termBubble = document.createElement('div');
termBubble.className = 'term-bubble'; termBubble.setAttribute('role', 'tooltip'); termBubble.hidden = true;
document.body.append(termBubble);
let termPinned = null;
const showTerm = (t) => {
  termBubble.textContent = t.dataset.tip; termBubble.hidden = false;
  const r = t.getBoundingClientRect(); const w = Math.min(280, window.innerWidth - 24);
  termBubble.style.width = `${w}px`;
  termBubble.style.left = `${Math.max(12, Math.min(r.left + r.width / 2 - w / 2, window.innerWidth - w - 12)) + window.scrollX}px`;
  const below = r.bottom + 8 + termBubble.offsetHeight < window.innerHeight;
  termBubble.style.top = `${(below ? r.bottom + 8 : r.top - 8 - termBubble.offsetHeight) + window.scrollY}px`;
};
const hideTerm = () => { termBubble.hidden = true; termPinned = null; };
document.addEventListener('mouseover', (e) => { const t = e.target.closest?.('.term'); if (t && matchMedia('(hover: hover)').matches) showTerm(t); });
document.addEventListener('mouseout', (e) => { const t = e.target.closest?.('.term'); if (t && !t.contains(e.relatedTarget) && termPinned !== t) termBubble.hidden = true; });
document.addEventListener('focusin', (e) => { if (e.target.classList?.contains('term')) showTerm(e.target); });
document.addEventListener('focusout', (e) => { if (e.target.classList?.contains('term') && termPinned !== e.target) termBubble.hidden = true; });
document.addEventListener('click', (e) => {
  const t = e.target.closest?.('.term');
  if (!t) { if (!termBubble.hidden) hideTerm(); return; }
  // A word inside an option explains itself without picking the option.
  e.preventDefault();
  if (termPinned === t) hideTerm(); else { termPinned = t; showTerm(t); }
});
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') hideTerm(); });
window.addEventListener('hashchange', hideTerm);
/** What each kind of agency pays, in one line (billing.js AGENCY_PLAN). */
const WORKS_AS_PRICE = () => ({ sending: tr('No monthly fee, no card to start. You add a card when your first placement comes up, and pay €100 only when both sides confirm a placement in the app. Nothing if the stay is cancelled before it starts.'),
  host: tr('After 3 free months: €129 a month (€97 in year one for founding partners). Your families get the Family Pass included, and you set your own price to them. €75 per au pair placed.'),
  both: tr('You pay the host plan once. No extra fee for the au pairs you send.') });
/** The price in a few words, always shown; the full line shows on hover (or, on a phone, once the option is picked). */
const WORKS_AS_SHORT = () => ({ sending: tr('Free to list. €100 per placement.'), host: tr('3 months free, then €129 a month.'), both: tr('The host plan. Nothing extra.') });
const worksAsPick = (current = '') => `<div class="field"><label>${tr('Your agency…')}</label>
  ${Object.entries(WORKS_AS()).map(([k, v]) => `<label class="check wa"><input type="radio" name="works_as" value="${k}" required ${current === k ? 'checked' : ''} aria-describedby="waTip-${k}">
    <span><strong>${v}</strong> <span class="muted">· ${WORKS_AS_SUB()[k]}</span><br><span class="muted small">${WORKS_AS_SHORT()[k]} <span class="wa-i" aria-hidden="true">ⓘ</span></span></span>
    <span class="wa-tip" role="tooltip" id="waTip-${k}">${WORKS_AS_PRICE()[k]}</span></label>`).join('')}</div>`;
views['agency-signup'] = (_, query) => {
  if (me) return go('#/');
  // One short form: the agency gets its code and page the moment it's sent. Everything else can wait for the agency page.
  render(`<div class="card" style="max-width:480px;margin:32px auto"><h1>${tr('Create an agency account')}</h1>
    <p class="muted">${tr('Free to list. Pay only when you place. You get your agency code straight away: your au pairs and families join with it, and your page shows how they are doing.')}</p>
    <form id="f">
      <div class="field"><label>${tr('Agency name')}</label><input name="name" required autocomplete="organization"></div>
      <div class="field"><label>${tr('Country')}</label><select name="country" required>${options(COUNTRIES, '', tr('Choose…'))}</select></div>
      ${worksAsPick()}
      <div class="field"><label>${tr('Work email')}</label><input name="email" type="email" required autocomplete="email" value="${esc(query.get('email') || '')}"></div>
      <div class="field"><label>${tr('Password')}</label><input name="password" type="password" minlength="8" required autocomplete="new-password"></div>
      <details ${query.get('join') ? 'open' : ''}><summary class="small">${tr('Is your agency already on PairMundo? Join its account')}</summary>
        <div class="field" style="margin-top:8px"><label>${tr('Your agency\'s code')}</label><input name="join_code" autocapitalize="characters" value="${esc(query.get('join') || '')}" placeholder="SUNRISE">
        <p class="muted small">${tr('Your agency\'s account approves you, and you both see the same agency page.')}</p></div></details>
      <div id="err"></div><button class="btn" style="width:100%;margin-top:10px">${tr('Create agency account')}</button>
      <p class="muted small" style="text-align:center">${tr('By creating an account you agree to the {terms} and the {privacy}.', { terms: `<a href="/terms" target="_blank">${tr('Terms of Use')}</a>`, privacy: `<a href="/privacy" target="_blank">${tr('Privacy Policy')}</a>` })}</p></form></div>`);
  const f = document.getElementById('f');
  glossify(f.closest('.card'));
  // Joining an existing agency doesn't need the side it works on: that's the agency's.
  f.join_code.oninput = () => f.querySelectorAll('[name=works_as]').forEach((r) => { r.required = !f.join_code.value.trim(); });
  f.onsubmit = async (e) => {
    e.preventDefault();
    try {
      const r = await api('/auth/register', { method: 'POST', body: { ...formData(e.target), role: 'agency' } });
      await refreshMe();
      toast(r.partner?.code ? tr('Your agency code {code} is ready.', { code: r.partner.code }) : tr('Welcome! Check your email for your code.'));
      go('#/agency');
    } catch (err) { errBox(err); }
  };
};

views.agency = async () => {
  if (me.user.role !== 'agency') return go('#/');
  const amb = me.ambassador ? await api('/me/ambassador').catch(() => null) : null;
  if (!amb) {
    const p = me.partner_pending;
    render(`<h1>${tr('Your agency')}</h1><div id="guideSlot"></div><div class="card"><h2>${tr('Thanks for joining, {name}', { name: esc(me.user.name) })}</h2>
      ${p ? `<p>${tr('{agency} is already on PairMundo, so we asked its account to let you sign in to it too. You will see its page here as soon as it approves you.', { agency: `<strong>${esc(p.agency)}</strong>` })}</p>
        <details><summary>${tr('Not the same agency? Get your own code')}</summary>
          <form id="sepForm" style="margin-top:8px">${worksAsPick()}<div id="err"></div><button class="btn sm">${tr('Get our own code')}</button></form></details>`
    : `<p>${tr('Your agency page is being set up. If this takes more than a minute, write to hello@pairmundo.com.')}</p>`}
      ${me.user.email_verified ? '' : `<p><a class="chip warn" href="#/verify">${tr('Not confirmed yet. Click to enter your code.')}</a></p>`}</div>`);
    const sep = document.getElementById('sepForm');
    if (sep) sep.onsubmit = async (e) => {
      e.preventDefault();
      try { const r = await api('/me/partner/separate', { method: 'POST', body: formData(e.target) }); await refreshMe(); toast(tr('Your agency code {code} is ready.', { code: r.code })); views.agency(); }
      catch (err) { errBox(err); }
    };
    return;
  }
  // Back from Stripe's checkout for the Closed Loop plan.
  const card = new URLSearchParams(location.hash.split('?')[1] || '').get('card');
  if (card) {
    try { Object.assign(amb, await api(`/me/agency/card/${encodeURIComponent(card)}`, { method: 'POST' })); toast(tr('Thank you! Your card is saved.')); } catch { /* the webhook catches up */ }
  }
  const paid = new URLSearchParams(location.hash.split('?')[1] || '').get('billing');
  if (paid) {
    try { Object.assign(amb, await api(`/me/agency/billing/${encodeURIComponent(paid)}`, { method: 'POST' })); toast(tr('Thank you! Your plan is set up.')); } catch { /* the webhook catches up */ }
    history.replaceState(null, '', '#/agency');
  }
  render(`<h1>${tr('{agency} on PairMundo', { agency: esc(amb.name) })}</h1><div id="guideSlot"></div>
    ${amb.details && !amb.details.works_as ? `<form class="card" id="worksForm"><h2>${tr('One quick question')}</h2><p>${tr('So we can introduce you to the right partners and families:')}</p>${worksAsPick()}<button class="btn sm">${tr('Save')}</button></form>` : ''}
    ${(amb.logins || []).some((l) => l.status === 'pending') && amb.owner ? `<div class="card"><h2>🔑 ${tr('Someone asked to sign in to your agency')}</h2>
      ${amb.logins.filter((l) => l.status === 'pending').map((l) => `<p>${esc(l.name)} <span class="muted">(${esc(l.email)})</span><br>
        <button class="btn sm" data-plogin="${l.id}" data-d="approve">${tr('Approve')}</button> <button class="btn ghost sm" data-plogin="${l.id}" data-d="decline">${tr('Decline')}</button></p>`).join('')}
      <p class="muted small">${tr('Approve only people who work at your agency. They see and run this page like you.')}</p></div>` : ''}
    ${amb.race ? raceCard(amb) : ''}
    <div class="card" id="inviteCard"><h2>${tr('Invite families and au pairs')}</h2>
      <div id="goalBar"></div>
      <div class="form-grid" style="align-items:start">
        <form id="famInvite"><h3>✉️ ${tr('Invite through PairMundo')}</h3>
          <p class="muted small">${tr('We email them a link to create a free account. When they sign up with that email, they join {agency}.', { agency: esc(amb.name) })}</p>
          <div class="field"><label>${tr('Who are you inviting?')}</label><select name="role"><option value="aupair">${tr('An au pair')}</option><option value="family">${tr('A host family')}</option></select></div>
          <div class="field"><label>${tr('Email')}</label><input name="email" type="email" required></div>
          <div class="field"><label>${tr('Name (optional)')}</label><input name="name" maxlength="120"></div>
          <div class="field"><label>${tr('Your message (optional)')}</label><textarea name="message" rows="2" maxlength="1000"></textarea></div>
          <div id="famInviteErr"></div><button class="btn sm">${tr('Send invitation')}</button></form>
        <div><h3>🔗 ${tr('Or share your links')}</h3>
          <p class="muted small">${tr('Post them in your groups, emails or WhatsApp. Your code {code} is filled in, so whoever signs up joins {agency}, and families see "Prepared & approved by {agency}" on your au pairs\' profiles.', { code: `<code>${esc(amb.code)}</code>`, agency: esc(amb.name) })}</p>
          ${[['linkAupair', tr('For au pairs'), amb.links?.aupair], ['linkFamily', tr('For host families'), amb.links?.family]].map(([id, label, v]) => `<div class="field"><label for="${id}">${label}</label>
            <div class="row"><input id="${id}" readonly value="${esc(v || amb.link)}" style="flex:1"><button class="btn sm" data-copylink="${id}">${tr('Copy')}</button></div></div>`).join('')}
          <p class="muted small">${tr('Signing up in the app instead? They type your code {code}.', { code: `<strong>${esc(amb.code)}</strong>` })}</p></div></div></div>
    <div class="card"><h2>${tr('Track invitations and sign-ups')}</h2>
      <p class="muted small">${tr('Everyone you invited through PairMundo, and everyone who signed up with your link or code (people you only sent a link to appear once they sign up). Contact anyone who hasn\'t moved forward.')}</p>
      <div id="agencyContacts"><p class="muted">${tr('Loading…')}</p></div></div>
    <div class="card" id="agencyMeetups"><h2>☕ ${tr('Meetups for your au pairs')}</h2><p class="muted">${tr('Loading…')}</p></div>
    ${amb.network ? `<div class="card"><h2>🤝 ${tr('Partner agencies')}</h2><p>${tr('Find agencies to work with, like a sending agency for your families or a host agency for your au pairs. Partners share their spaces, and you can show memberships like IAPA.')}</p>
      <a class="btn sm" href="#/network">${tr('Open partner agencies')}</a></div>` : ''}
    ${amb.space ? `<details class="card"><summary><strong>${amb.space.loop ? `🔒 ${tr('Your Closed Loop')}` : `⚙️ ${tr('Who sees whom')}`}</strong> <span class="muted small">${tr('Which au pairs your families see, and who sees your au pairs')}</span></summary>
      <p>${trn(amb.space.families, '{n} family has joined with your code.', '{n} families have joined with your code.')} ${trn(amb.space.aupairs, '{n} au pair has joined with your code.', '{n} au pairs have joined with your code.')}</p>
      <ul>${[[true, amb.space.aupair_criteria?.only_own || (amb.space.closed_network && !amb.space.aupair_criteria) ? tr('Your families see only your au pairs and your partner agencies\' au pairs.')
      : amb.space.aupair_criteria ? tr('Your families see your au pairs, and au pairs on PairMundo who fit your criteria.') : tr('Your families see every au pair on PairMundo, yours first labelled "Prepared & approved by {agency}".', { agency: esc(amb.name) })],
    [true, amb.space.family_criteria?.only_own || (amb.space.closed_network && !amb.space.share_aupairs) ? tr('Your au pairs are shown only to your families and your partner agencies\' families.')
      : amb.space.family_criteria ? tr('Your au pairs are shown to your families, and to families on PairMundo who fit your criteria.') : tr('Your au pairs are shown to every family on PairMundo, labelled "Prepared & approved by {agency}".', { agency: esc(amb.name) })],
    [true, tr('Contact details are hidden in chats until a placement is confirmed.')],
    [amb.space.covers_pass, tr("Your families don't pay PairMundo for the Family Pass.")], [amb.space.approve_families, tr('You approve each family before they see your au pairs.')]].map(([on, label]) => `<li>${on ? '✓' : '–'} ${label}</li>`).join('')}</ul>
      <p class="muted small">${tr('Choose who sees whom below. To change the rest, email PairMundo.')}</p>
    ${(() => {
    const c = amb.space.aupair_criteria || {};
    const mode = c.only_own ? 'own' : amb.space.aupair_criteria ? 'some' : 'all';
    const lang = (i) => `<div class="form-grid"><div class="field"><label>${tr('Language {n}', { n: i + 1 })}</label><select name="lang${i}">${options(LANGS, c.languages?.[i]?.code || '', tr('None'))}</select></div>
      <div class="field"><label>${tr('At least')}</label><select name="level${i}">${LEVELS.slice().reverse().map((l) => `<option ${c.languages?.[i]?.level === l ? 'selected' : ''}>${l}</option>`).join('')}</select></div></div>`;
    return `<div class="card"><h2>${tr('Au pairs your families see')}</h2>
      <p class="muted small">${tr('Your families always see your own au pairs and your partner agencies\' au pairs. Choose which other au pairs on PairMundo they see.')}</p>
      <form id="critForm"><label class="check"><input type="radio" name="mode" value="all" ${mode === 'all' ? 'checked' : ''}> ${tr('Every au pair on PairMundo')}</label>
        <label class="check"><input type="radio" name="mode" value="some" ${mode === 'some' ? 'checked' : ''}> ${tr('Only au pairs who fit these criteria')}</label>
        <label class="check"><input type="radio" name="mode" value="own" ${mode === 'own' ? 'checked' : ''}> ${tr('Only our own au pairs')}</label>
        <div class="critFields">
        <div class="field"><label>${tr('Nationalities (none selected = any)')}</label><select name="nationalities" multiple size="6">${Object.entries(COUNTRIES).sort((x, y) => tr(x[1]).localeCompare(tr(y[1])))
    .map(([k, v]) => `<option value="${k}" ${(c.nationalities || []).includes(k) ? 'selected' : ''}>${esc(tr(v))}</option>`).join('')}</select></div>
        <div class="form-grid"><div class="field"><label>${tr('Minimum age')}</label><input name="min_age" type="number" min="17" max="40" value="${c.min_age ?? ''}"></div>
          <div class="field"><label>${tr('Maximum age')}</label><input name="max_age" type="number" min="17" max="40" value="${c.max_age ?? ''}"></div></div>
        ${lang(0)}${lang(1)}
        <div class="field"><label>${tr('Years of childcare experience, at least')}</label><input name="min_childcare_years" type="number" min="0" max="20" step="0.5" value="${c.min_childcare_years ?? ''}"></div>
        <label class="check"><input type="checkbox" name="verified" ${c.verified ? 'checked' : ''}> ${tr('ID verified only')}</label>
        <label class="check"><input type="checkbox" name="drivers_license" ${c.drivers_license ? 'checked' : ''}> ${tr("Driver's licence")}</label>
        </div><div id="critErr"></div><button class="btn sm">${tr('Save')}</button></form></div>`;
  })()}
    ${(() => {
    const c = amb.space.family_criteria || {};
    const mode = c.only_own ? 'own' : amb.space.family_criteria ? 'some' : 'all';
    return `<div class="card"><h2>${tr('Families your au pairs are shown to')}</h2>
      <p class="muted small">${tr('Your own families and your partner agencies\' families always see your au pairs. Choose which other families on PairMundo see them too.')}</p>
      <form id="famCritForm"><label class="check"><input type="radio" name="mode" value="all" ${mode === 'all' ? 'checked' : ''}> ${tr('Every family on PairMundo')}</label>
        <label class="check"><input type="radio" name="mode" value="some" ${mode === 'some' ? 'checked' : ''}> ${tr('Only families who fit these criteria')}</label>
        <label class="check"><input type="radio" name="mode" value="own" ${mode === 'own' ? 'checked' : ''}> ${tr('Only our own families')}</label>
        <div class="critFields">
        <div class="field"><label>${tr('Host countries (none selected = any)')}</label><select name="countries" multiple size="6">${Object.entries(COUNTRIES).sort((x, y) => tr(x[1]).localeCompare(tr(y[1])))
    .map(([k, v]) => `<option value="${k}" ${(c.countries || []).includes(k) ? 'selected' : ''}>${esc(tr(v))}</option>`).join('')}</select></div>
        <div class="field"><label>${tr('Weekly hours, at most')}</label><input name="max_weekly_hours" type="number" min="10" max="60" value="${c.max_weekly_hours ?? ''}"></div>
        <label class="check"><input type="checkbox" name="verified" ${c.verified ? 'checked' : ''}> ${tr('ID verified families only')}</label>
        <label class="check"><input type="checkbox" name="private_room" ${c.private_room ? 'checked' : ''}> ${tr('Private room for the au pair')}</label>
        <label class="check"><input type="checkbox" name="non_smoking" ${c.non_smoking ? 'checked' : ''}> ${tr('Non-smoking home')}</label>
        </div><div id="famCritErr"></div><button class="btn sm">${tr('Save')}</button></form></div></details>`;
  })()}
    <div class="card"><h2>${tr('Your families')}</h2><div id="agencyFamilies"><p class="muted">${tr('Loading…')}</p></div></div>
    <div class="card"><h2>${tr('Introduction log')}</h2><p class="muted small">${tr('When one of your families and one of your au pairs first matched. Keep it as a record for your family contracts.')}</p>
      ${amb.introductions.length ? `<div class="table-wrap"><table><tr><th>${tr('When')}</th><th>${tr('Family')}</th><th>${tr('Au pair')}</th>${amb.introductions.some((i) => i.partner_name) ? `<th>${tr('With partner')}</th>` : ''}</tr>
      ${amb.introductions.map((i) => `<tr><td>${esc(i.created_at.slice(0, 16))}</td><td>${esc(i.family_name)}</td><td>${esc(i.aupair_name)}</td>${amb.introductions.some((x) => x.partner_name) ? `<td>${esc(i.partner_name || '')}</td>` : ''}</tr>`).join('')}</table></div>` : `<p class="muted">${tr('No matches yet.')}</p>`}</div>
    ${amb.flags.length ? `<div class="card"><h2>${tr('Flagged')}</h2><table>${amb.flags.map((f) => `<tr><td>${esc(f.created_at.slice(0, 16))}</td><td>${esc(f.user_name)}</td><td>${tr('Tried to share contact details before a confirmed placement. They were hidden.')}</td></tr>`).join('')}</table></div>` : ''}` : ''}`);
  if (amb.space) loadAgencyFamilies();
  loadAgencyContacts();
  document.querySelectorAll('[data-copylink]').forEach((b) => { b.onclick = async () => {
    const input = document.getElementById(b.dataset.copylink);
    try { await navigator.clipboard.writeText(input.value); } catch { input.select(); document.execCommand('copy'); }
    toast(tr('Link copied'));
  }; });
  document.getElementById('app').insertAdjacentHTML('beforeend', agencyBillingCard(amb.billing, amb.owner) + partnerDetailsCard(amb) + agencyLoginsCard(amb));
  glossify(document.getElementById('app'));
  wirePartnerPage(amb, () => views.agency());
  agencyMeetups(amb);
  const crit = document.getElementById('critForm');
  if (crit) crit.onsubmit = async (e) => {
    e.preventDefault();
    const f = e.target;
    const criteria = f.mode.value === 'own' ? { only_own: true } : f.mode.value === 'all' ? null : { nationalities: [...f.nationalities.selectedOptions].map((o) => o.value), min_age: f.min_age.value, max_age: f.max_age.value,
      languages: [0, 1].map((i) => ({ code: f[`lang${i}`].value, level: f[`level${i}`].value })).filter((l) => l.code),
      min_childcare_years: f.min_childcare_years.value, verified: f.verified.checked, drivers_license: f.drivers_license.checked };
    try { await api('/agency/criteria', { method: 'POST', body: { criteria } }); document.getElementById('critErr').innerHTML = ''; toast(tr('Saved')); views.agency(); }
    catch (err) { document.getElementById('critErr').innerHTML = `<div class="alert error">${esc(err.message)}</div>`; }
  };
  const famCrit = document.getElementById('famCritForm');
  if (famCrit) famCrit.onsubmit = async (e) => {
    e.preventDefault();
    const f = e.target;
    const criteria = f.mode.value === 'own' ? { only_own: true } : f.mode.value === 'all' ? null : { countries: [...f.countries.selectedOptions].map((o) => o.value), max_weekly_hours: f.max_weekly_hours.value,
      verified: f.verified.checked, private_room: f.private_room.checked, non_smoking: f.non_smoking.checked };
    try { await api('/agency/family-criteria', { method: 'POST', body: { criteria } }); document.getElementById('famCritErr').innerHTML = ''; toast(tr('Saved')); views.agency(); }
    catch (err) { document.getElementById('famCritErr').innerHTML = `<div class="alert error">${esc(err.message)}</div>`; }
  };
  const inv = document.getElementById('famInvite');
  if (inv) inv.onsubmit = async (e) => {
    e.preventDefault();
    try {
      const r = await api('/agency/family-invites', { method: 'POST', body: formData(e.target) });
      toast(r.already ? tr('Already invited') : tr('Invitation sent')); e.target.reset(); document.getElementById('famInviteErr').innerHTML = ''; loadAgencyContacts();
    } catch (err) { document.getElementById('famInviteErr').innerHTML = `<div class="alert error">${esc(err.message)}</div>`; }
  };
  document.querySelectorAll('.race [data-copy]').forEach((b) => { b.onclick = async () => {
    const input = document.getElementById(b.dataset.copy);
    try { await navigator.clipboard.writeText(input.value); } catch { input.select(); document.execCommand('copy'); }
    toast(tr('Link copied'));
  }; });
  const raceInvite = document.getElementById('raceInvite');
  if (raceInvite) raceInvite.onclick = (e) => {
    const form = document.getElementById('famInvite');
    if (!form) return;
    e.preventDefault();
    form.role.value = 'aupair';
    form.scrollIntoView({ behavior: 'smooth', block: 'center' });
    form.email.focus();
  };
  // The criteria only count with "Only ... who fit these criteria", so they show only then.
  for (const form of [crit, famCrit].filter(Boolean)) {
    const box = form.querySelector('.critFields');
    const sync = () => { if (box) box.hidden = form.mode.value !== 'some'; };
    form.querySelectorAll('input[name=mode]').forEach((r) => { r.onchange = sync; });
    sync();
  }
};

// ---------- meetups (Nearby) ----------
// Members find meetups in the app's Nearby tab. Agencies host official meetups for their own people here, and the admin
// lists meetups from elsewhere (an expat group, a library language café) that link out.
const MEETUP_KINDS = { coffee: '☕ Coffee', walk: '🚶 Walk', picnic: '🧺 Picnic', playdate: '🛝 Playdate', sport: '⚽ Sport', language: '🗣️ Language exchange', culture: '🎨 Museum or culture', other: '✨ Something else' };
const meetupWhen = (iso) => new Date(iso).toLocaleString(LANG, { weekday: 'short', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
function meetupFormHtml({ external = false, community = null } = {}) {
  return `<form class="meetupForm"><div class="form-grid">
    <div class="field"><label>${tr('Title')}</label><input name="title" required maxlength="80" placeholder="${tr('For example: Welcome picnic for new au pairs')}"></div>
    <div class="field"><label>${tr('Kind')}</label><select name="kind">${Object.entries(MEETUP_KINDS).map(([k, v]) => `<option value="${k}">${tr(v)}</option>`).join('')}</select></div>
    ${community ? `<input type="hidden" name="city" value="${esc(community.city)}"><input type="hidden" name="country" value="${esc(community.country)}">`
    : `<div class="field"><label>${tr('City')}</label><input name="city" required maxlength="80"></div>
    <div class="field"><label>${tr('Country')}</label><select name="country" required>${options(COUNTRIES, me.user.country || '', tr('Choose a country'))}</select></div>`}
    <div class="field"><label>${tr('Public place')}</label><input name="place" required maxlength="120" placeholder="${tr('For example: Pildammsparken, by the big pond')}"></div>
    <div class="field"><label>${tr('Neighbourhood (optional)')}</label><input name="area" maxlength="80"></div>
    <div class="field"><label>${tr('Map pin (optional)')}</label><input name="pin" maxlength="60" placeholder="59.3326, 18.0649">
      <div class="muted small">${tr('Right-click the place in Google Maps or OpenStreetMap and copy its coordinates. Without them the meetup shows in the list only.')}</div></div>
    <div class="field"><label>${tr('Starts')}</label><input name="starts_at" type="datetime-local" required></div>
    <div class="field"><label>${tr('Ends (optional)')}</label><input name="ends_at" type="datetime-local"></div>
    <div class="field"><label>${tr('For')}</label><select name="audience"><option value="aupair">${tr('Au pairs')}</option><option value="family">${tr('Host families')}</option><option value="both" ${external || community ? 'selected' : ''}>${tr('Au pairs and families')}</option></select></div>
    ${external ? `<div class="field"><label>Organiser</label><input name="organizer" required maxlength="80"></div>
      <div class="field"><label>Sign-up link (https)</label><input name="external_url" type="url" required maxlength="500"></div>`
    : `<div class="field"><label>${tr('Places (optional)')}</label><input name="max_people" type="number" min="2" max="300"></div>`}
    </div>
    <div class="field"><label>${tr('About (optional)')}</label><textarea name="about" rows="2" maxlength="1000"></textarea></div>
    ${external ? '' : `${community ? '' : `<label class="small"><input type="checkbox" name="agency_only" checked style="width:auto"> ${tr('Only for au pairs and families in our agency')}</label><br>`}
      <label class="small"><input type="checkbox" name="public_place" required style="width:auto"> ${tr("It is in a public place, not at anyone's home.")}</label>`}
    <div class="meetupErr"></div><button class="btn sm">${external ? 'Add listing' : tr('Host meetup')}</button></form>`;
}
function readMeetupForm(f) {
  const iso = (v) => (v ? new Date(v).toISOString() : null);
  const pin = /^\s*(-?\d+(?:\.\d+)?)\s*[,; ]\s*(-?\d+(?:\.\d+)?)\s*$/.exec(f.pin.value);
  return { title: f.title.value, kind: f.kind.value, city: f.city.value, country: f.country.value, place: f.place.value, area: f.area.value, about: f.about.value,
    starts_at: iso(f.starts_at.value), ends_at: iso(f.ends_at.value), audience: f.audience.value, ...(pin ? { lat: Number(pin[1]), lng: Number(pin[2]) } : {}),
    ...(f.external_url ? { external_url: f.external_url.value, organizer: f.organizer.value } : { max_people: f.max_people.value || null, agency_only: !!f.agency_only?.checked, public_place: f.public_place.checked }) };
}
function meetupRow(m, { admin = false } = {}) {
  const status = m.status === 'open' ? '' : `<span class="chip ${m.status === 'hidden' ? 'warn' : ''}">${esc(m.status)}</span>`;
  return `<tr><td><strong>${esc(m.title)}</strong> ${status}${m.open_reports ? ` <span class="chip warn">${m.open_reports} report${m.open_reports > 1 ? 's' : ''}</span>` : ''}
      <div class="muted small">${esc(MEETUP_KINDS[m.kind] || m.kind)} · ${esc(m.place || '')}${m.area ? `, ${esc(m.area)}` : ''}</div></td>
    <td>${meetupWhen(m.starts_at)}</td><td>${esc(m.city)} ${flag(m.country)}</td>
    <td>${m.external ? `<a href="${esc(m.external_url)}" target="_blank" rel="noopener">↗ ${esc(m.organizer)}</a>` : m.official ? `✔ ${esc(m.agency)}` : m.host ? `<a href="#/u/${m.host.id}">${esc(m.host.name)}</a>` : ''}</td>
    <td>${m.external ? '—' : `${m.going}${m.max_people ? ` / ${m.max_people}` : ''}`}${m.attendees?.length ? `<div class="muted small">${m.attendees.map((a) => esc(a.name)).join(', ')}</div>` : ''}</td>
    <td>${admin ? `${m.status !== 'open' ? `<button class="btn sm" data-mt="${m.id}" data-st="open">Show</button>` : `<button class="btn danger sm" data-mt="${m.id}" data-st="hidden">Hide</button>`}`
    : m.status === 'open' ? `<button class="btn ghost sm" data-cancel="${m.id}">${tr('Cancel')}</button>` : ''}</td></tr>`;
}
async function agencyMeetups(amb) {
  const box = document.getElementById('agencyMeetups');
  if (!box) return;
  let list = [];
  try { ({ meetups: list } = await api('/agency/meetups')); } catch (e) { box.innerHTML = `<div class="alert error">${esc(e.message)}</div>`; return; }
  box.innerHTML = `<h2>☕ ${tr('Meetups for your au pairs')}</h2>
    <p class="muted small">${tr('Host an official meetup, like a welcome picnic or a language café. It shows in the Nearby tab of the app for your au pairs (or families) in that city, marked Official · {agency}, and they get a notification.', { agency: esc(amb.name) })}</p>
    ${list.length ? `<div class="table-wrap"><table><tr><th>${tr('Meetup')}</th><th>${tr('When')}</th><th>${tr('City')}</th><th></th><th>${tr('Going')}</th><th></th></tr>${list.map((m) => meetupRow(m)).join('')}</table></div>` : ''}
    <details ${list.length ? '' : 'open'}><summary>${tr('Host a meetup')}</summary>${meetupFormHtml()}</details>`;
  wireMeetupForm(box, () => agencyMeetups(amb));
  box.querySelectorAll('[data-cancel]').forEach((b) => { b.onclick = async () => {
    if (!confirm(tr('Cancel this meetup? Everyone going gets a notification.'))) return;
    try { await api(`/meetups/${b.dataset.cancel}/cancel`, { method: 'POST' }); agencyMeetups(amb); } catch (e) { toast(e.message); }
  }; });
}
function wireMeetupForm(box, done) {
  const form = box.querySelector('.meetupForm');
  if (!form) return;
  form.onsubmit = async (e) => {
    e.preventDefault();
    try { await api('/meetups', { method: 'POST', body: readMeetupForm(form) }); toast(tr('Meetup added')); done(); }
    catch (err) { form.querySelector('.meetupErr').innerHTML = `<div class="alert error">${esc(err.message)}</div>`; }
  };
}
// ---------- Community Managers ----------
// Paid hosts who run one city's community (community.js). Their page: what they host, each event's QR code, how each
// event scored, and their pay this month. Staff pages are in English.
const cmMoney = (n, cur) => `${(n / 100).toLocaleString('en-GB', { maximumFractionDigits: 2 })} ${cur}`;
const CM_STATUS = { upcoming: ['Upcoming', ''], scoring: ['Ratings open', ''], success: ['✓ Successful', 'ok'], not_met: ['Not successful', 'warn'], cancelled: ['Cancelled', 'warn'], hidden: ['Under review', 'warn'] };
const cmStatusChip = (e) => { const [label, cls] = CM_STATUS[e.status] || [e.status, '']; return `<span class="chip ${cls}">${label}</span>`; };
const AUDIENCE = { aupair: 'Au pairs', family: 'Host families', both: 'Au pairs and families' };
/** One month's pay, line by line. */
function cmMonthCard(s, title) {
  const l = s.lines, cur = s.currency;
  const need = l.retainer.required;
  return `<div class="card"><div class="spread"><h3 style="margin:0">${esc(title)}</h3>${s.paid ? `<span class="chip ok">Paid ${fmtDate(s.paid.paid_at)}</span>` : s.final ? '<span class="chip">Final</span>' : '<span class="chip">In progress</span>'}</div>
    <p class="small">${l.retainer.held} event${l.retainer.held === 1 ? '' : 's'} held · ${l.events.successful} successful · target ${s.target} a month${s.first_month ? ' · first month' : ''}</p>
    <table><tr><td>Monthly retainer${l.retainer.trial ? ' (trial)' : ''}<div class="muted small">${l.retainer.earned ? `✓ ${need} or more events held` : `Hold ${need} event${need === 1 ? '' : 's'} with at least one check-in to earn it (${l.retainer.held} so far)`}</div></td><td style="text-align:right">${cmMoney(l.retainer.amount, cur)}</td></tr>
      <tr><td>Successful events<div class="muted small">${l.events.paid} × ${cmMoney(l.events.rate, cur)}${l.events.successful > l.events.cap ? ` (paid up to ${l.events.cap})` : ''}</div></td><td style="text-align:right">${cmMoney(l.events.amount, cur)}</td></tr>
      <tr><td>Newcomers at successful events<div class="muted small">${l.newcomers.count} × ${cmMoney(l.newcomers.rate, cur)}</div></td><td style="text-align:right">${cmMoney(l.newcomers.amount, cur)}</td></tr>
      <tr><td>Families who bought a Family Pass<div class="muted small">${l.family_passes.count} × ${cmMoney(l.family_passes.rate, cur)}</div></td><td style="text-align:right">${cmMoney(l.family_passes.amount, cur)}</td></tr>
      <tr><td>Approved event costs<div class="muted small">${l.expenses.count} approved${l.expenses.pending ? ` · ${l.expenses.pending} waiting (${cmMoney(l.expenses.pending_amount, cur)})` : ''}</div></td><td style="text-align:right">${cmMoney(l.expenses.amount, cur)}</td></tr>
      <tr><td><strong>Total</strong></td><td style="text-align:right"><strong>${cmMoney(s.total, cur)}</strong></td></tr></table></div>`;
}
const cmLocalInput = (iso) => { if (!iso) return ''; const d = new Date(iso); return new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16); };
/** Fills the meetup form with a meetup's details, to change it. */
function fillMeetupForm(f, e) {
  f.title.value = e.title; f.kind.value = e.kind; f.place.value = e.place || ''; f.area.value = e.area || ''; f.about.value = e.about || '';
  f.pin.value = e.lat != null ? `${e.lat}, ${e.lng}` : ''; f.starts_at.value = cmLocalInput(e.starts_at); f.ends_at.value = cmLocalInput(e.ends_at);
  f.audience.value = e.audience; f.max_people.value = e.max_people || ''; f.public_place.checked = true;
}
// Social captions for an event: English, plus the city's own language.
const CM_LOCAL = { SE: 'sv', CO: 'es', MX: 'es', BR: 'pt' };
function cmCaptions(e, city, country) {
  const when = (lang) => new Date(e.starts_at).toLocaleString(lang, { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });
  const who = { aupair: ['au pairs and future au pairs', 'au pairer', 'au pairs y futuras au pairs', 'au pairs e futuras au pairs'], family: ['host families', 'värdfamiljer', 'familias anfitrionas', 'famílias anfitriãs'], both: ['au pairs and host families', 'au pairer och värdfamiljer', 'au pairs y familias anfitrionas', 'au pairs e famílias anfitriãs'] }[e.audience] || [];
  const where = e.area ? `${e.area}, ${city}` : city;
  const out = [['English', `☕ ${e.title}\n📅 ${when('en-GB')}\n📍 ${where}\n\nA free PairMundo meetup for ${who[0]} in ${city}. Come as you are, bring a friend, and meet your people! 🌍\n\nJoin in the Nearby tab of the PairMundo app (free): the exact place shows once you join. Scan the QR code at the door to check in.\n\n#PairMundo #aupair #aupairlife #${city.replace(/[^\p{L}]/gu, '')}`]];
  const local = CM_LOCAL[country];
  if (local === 'sv') out.push(['Svenska', `☕ ${e.title}\n📅 ${when('sv-SE')}\n📍 ${where}\n\nEn gratis PairMundo-träff för ${who[1]} i ${city}. Kom som du är, ta med en vän och träffa nya vänner! 🌍\n\nAnmäl dig under fliken I närheten i PairMundo-appen (gratis): den exakta platsen syns när du anmält dig. Skanna QR-koden vid dörren för att checka in.\n\n#PairMundo #aupair #reklam`]);
  if (local === 'es') out.push(['Español', `☕ ${e.title}\n📅 ${when('es')}\n📍 ${where}\n\nUn encuentro gratis de PairMundo para ${who[2]} en ${city}. ¡Ven como eres, trae a una amiga y conoce gente nueva! 🌍\n\nInscríbete en la pestaña Cerca de la app PairMundo (gratis): el lugar exacto aparece al inscribirte. Escanea el código QR en la entrada para registrarte.\n\n#PairMundo #aupair #aupairlife`]);
  if (local === 'pt') out.push(['Português', `☕ ${e.title}\n📅 ${when('pt-BR')}\n📍 ${where}\n\nUm encontro gratuito da PairMundo para ${who[3]} em ${city}. Venha como você é, traga uma amiga e conheça gente nova! 🌍\n\nParticipe pela aba Perto de você do app PairMundo (grátis): o local exato aparece quando você entra. Escaneie o QR code na entrada para fazer check-in.\n\n#PairMundo #aupair #intercambio`]);
  return out;
}
/** A square promo image for an event, drawn as SVG so it can be saved as a PNG in the browser. */
function cmPromoSvg(e, city) {
  const x = (t) => String(t ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const words = String(e.title).split(/\s+/); const lines = []; let cur = '';
  for (const w of words) { if ((cur + ' ' + w).trim().length > 16 && cur) { lines.push(cur); cur = w; } else cur = (cur + ' ' + w).trim(); }
  if (cur) lines.push(cur);
  const emoji = (MEETUP_KINDS[e.kind] || '✨').split(' ')[0];
  const d = new Date(e.starts_at);
  const day = d.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' });
  const time = d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
  const who = { aupair: 'For au pairs', family: 'For host families', both: 'For au pairs and host families' }[e.audience];
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="1080" viewBox="0 0 1080 1080">
    <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#5c7cfa"/><stop offset="1" stop-color="#2c46b8"/></linearGradient></defs>
    <rect width="1080" height="1080" fill="url(#g)"/><circle cx="930" cy="160" r="260" fill="#ffffff" opacity=".08"/><circle cx="120" cy="1000" r="200" fill="#ffd43b" opacity=".12"/>
    <text x="80" y="130" font-family="Georgia, serif" font-weight="700" font-size="46" fill="#fff">PairMundo</text>
    <text x="80" y="220" font-family="Arial, sans-serif" font-weight="800" font-size="30" letter-spacing="4" fill="#ffd43b">FREE MEETUP · ${x(city.toUpperCase())}</text>
    <text x="80" y="400" font-size="140">${x(emoji)}</text>
    ${lines.slice(0, 3).map((l, i) => `<text x="80" y="${540 + i * 100}" font-family="Georgia, serif" font-weight="700" font-size="90" fill="#fff">${x(l)}</text>`).join('')}
    <rect x="80" y="${590 + Math.min(lines.length, 3) * 100 - 60}" width="920" height="2" fill="#fff" opacity=".3"/>
    <text x="80" y="${650 + Math.min(lines.length, 3) * 100 - 50}" font-family="Arial, sans-serif" font-size="40" fill="#fff">📅 ${x(day)} · ${x(time)}</text>
    <text x="80" y="${710 + Math.min(lines.length, 3) * 100 - 50}" font-family="Arial, sans-serif" font-size="40" fill="#fff">📍 ${x(e.area ? `${e.area}, ${city}` : city)}</text>
    <text x="80" y="${770 + Math.min(lines.length, 3) * 100 - 50}" font-family="Arial, sans-serif" font-size="34" fill="#dfe6ff">${x(who)}</text>
    <rect x="80" y="960" width="560" height="80" rx="40" fill="#ffd43b"/><text x="360" y="1012" text-anchor="middle" font-family="Arial, sans-serif" font-weight="800" font-size="32" fill="#1d1b3a">Join in the PairMundo app →</text>
  </svg>`;
}
views.community = async ([sub, id]) => {
  const d = await api('/community/me');
  const r = d.rules, cm = d.manager;
  const ev = (x) => d.events.find((e) => String(e.id) === String(x));
  if (sub === 'qr') {
    const e = ev(id);
    if (!e) return render('<div class="empty">That event is not yours, or it is too old.</div>');
    return render(`<div class="card" style="max-width:520px;margin:24px auto;text-align:center">
      <p class="muted" style="margin:0">PairMundo meetup · ${esc(cm.city)}</p><h1 style="margin:6px 0">${esc(e.title)}</h1><p class="small">${meetupWhen(e.starts_at)} · ${esc(e.place || '')}</p>
      <img src="${esc(e.qr)}" alt="Check-in QR code" style="width:100%;max-width:380px;aspect-ratio:1;image-rendering:pixelated">
      <h2 style="margin:6px 0">Scan to check in</h2><p>Open your phone camera and point it at the code. Or open the meetup in the PairMundo app and type <strong style="font-size:1.4em;letter-spacing:3px">${esc(e.checkin_code)}</strong></p>
      <p class="muted small">Check-in opens 30 minutes before the start. New here? Sign up free at pairmundo.com, then scan again.</p>
      <div class="row" style="justify-content:center"><button class="btn ghost sm" onclick="window.print()">Print</button><a class="btn ghost sm" href="#/community">Back</a></div></div>`);
  }
  if (sub === 'edit') {
    const e = ev(id);
    if (!e || e.status !== 'upcoming') return render('<div class="empty">Only your upcoming events can be changed. <a href="#/community">Back</a></div>');
    render(`<p><a href="#/community">← Your community</a></p><div class="card" id="cmEdit"><h2>Change “${esc(e.title)}”</h2>
      <p class="muted small">${e.going} going. If you change the time or the place, they get a notification.</p>${meetupFormHtml({ community: cm })}</div>`);
    const f = document.querySelector('#cmEdit .meetupForm');
    fillMeetupForm(f, e);
    f.querySelector('button.btn').textContent = 'Save changes';
    f.onsubmit = async (x) => {
      x.preventDefault();
      try { await api(`/meetups/${e.id}`, { method: 'PUT', body: readMeetupForm(f) }); toast('Saved'); go('#/community'); }
      catch (err) { f.querySelector('.meetupErr').innerHTML = `<div class="alert error">${esc(err.message)}</div>`; }
    };
    return;
  }
  if (sub === 'promo') {
    const e = ev(id);
    if (!e) return render('<div class="empty">That event is not yours, or it is too old.</div>');
    const svg = cmPromoSvg(e, cm.city);
    const caps = cmCaptions(e, cm.city, cm.country);
    render(`<p><a href="#/community">← Your community</a></p><h1>Promote “${esc(e.title)}”</h1>
      <div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(300px,1fr))"><div class="card"><h3>Post image</h3>
        <img id="promoImg" alt="Promo image" style="width:100%;border-radius:12px" src="data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}">
        <button class="btn sm" id="promoSave" style="margin-top:10px">Download image (PNG)</button>
        <p class="muted small">For Instagram, Facebook and WhatsApp groups. More templates are in your kit.</p></div>
      <div class="card"><h3>Captions</h3>${caps.map(([lang, text], i) => `<div class="field"><label>${esc(lang)}</label><textarea rows="9" id="cap${i}">${esc(text)}</textarea><button class="btn ghost sm" data-copy="cap${i}">Copy</button></div>`).join('')}
        <p class="muted small">Your posts are paid promotion: keep the ad label where your country needs it (like #reklam in Sweden). Never post the check-in code or QR code: show those only at the door.</p></div></div>`);
    document.querySelectorAll('[data-copy]').forEach((b) => { b.onclick = () => { navigator.clipboard.writeText(document.getElementById(b.dataset.copy).value).then(() => toast('Copied')); }; });
    document.getElementById('promoSave').onclick = () => {
      const img = new Image();
      img.onload = () => {
        const c = document.createElement('canvas'); c.width = 1080; c.height = 1080;
        c.getContext('2d').drawImage(img, 0, 0);
        c.toBlob((blob) => { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `pairmundo-meetup-${e.id}.png`; a.click(); });
      };
      img.src = document.getElementById('promoImg').src;
    };
    return;
  }
  const people = Object.fromEntries(d.community.map((x) => [x.role, x.n]));
  const upcoming = d.events.filter((e) => ['upcoming', 'scoring'].includes(e.status) || Date.parse(e.starts_at) > Date.now() - 30 * 86400e3);
  const EXP = { pending: ['Waiting', ''], approved: ['✓ Approved', 'ok'], rejected: ['Turned down', 'warn'] };
  render(`<h1>Your community: ${esc(cm.city)} ${flag(cm.country)}</h1><div id="guideSlot"></div>
    <p class="muted">${people.aupair || 0} au pairs and ${people.family || 0} host families in ${esc(cm.city)} are on Nearby. Everyone there hears about your meetups when you post them.</p>
    <div class="card" style="background:var(--brand-soft)"><div class="spread"><div><h3 style="margin:0">🧰 Your Community Manager kit</h3>
      <p class="small" style="margin:4px 0 0">How to get started, 20 event ideas with templates, the venue checklist, how check-in works, the safety guide and caption templates.</p></div>
      <a class="btn sm" href="${esc(d.kit.guide)}" target="_blank" rel="noopener">Open the kit (PDF)</a></div>
      <p class="small" style="margin:10px 0 0">Templates: ${d.kit.templates.map((t) => `<a href="${esc(t.file)}" target="_blank" rel="noopener" download>${esc(t.label)}</a>`).join(' · ')}</p></div>
    <div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(280px,1fr))">${cmMonthCard(d.this_month, 'This month')}${cmMonthCard(d.last_month, 'Last month')}</div>
    <div class="card"><h3>How an event counts as successful</h3><ul class="small">
      <li>At least <strong>${r.min_checkins}</strong> people check in by scanning your QR code at the meetup.</li>
      <li>At least <strong>${r.min_newcomers}</strong> of them are new to the ${esc(cm.city)} community (their first check-in there).</li>
      <li>It averages <strong>${r.min_rating}</strong> stars or more, from at least ${r.min_ratings} ratings. People who checked in can rate it for ${r.rating_days} days, and then it is scored.</li>
      <li>A host family who checks in at your event and buys their first Family Pass within ${r.pass_days} days earns you a bonus.</li></ul>
      <p class="muted small">Always meet in a public place, like a café, a park or a library. Show the QR code at the door, and remind people to rate the meetup afterwards.</p></div>
    <div class="card"><h2>Your events</h2>
      ${upcoming.length ? `<div class="table-wrap"><table><tr><th>Event</th><th>When</th><th>Checked in</th><th>Rating</th><th>Status</th><th></th></tr>
      ${upcoming.map((e) => `<tr><td><strong>${esc(e.title)}</strong><div class="muted small">${esc(AUDIENCE[e.audience] || '')} · ${esc(e.place || '')} · ${e.going}${e.max_people ? ` / ${e.max_people}` : ''} going</div>
          ${e.comments.length ? `<details class="small"><summary>${e.comments.length} comment${e.comments.length === 1 ? '' : 's'}</summary>${e.comments.map((c) => `<p>${'★'.repeat(c.stars)} ${esc(c.comment)}</p>`).join('')}</details>` : ''}</td>
        <td>${meetupWhen(e.starts_at)}</td><td>${e.checkins}<div class="muted small">${e.newcomers} new</div></td><td>${e.rating == null ? '—' : `${e.rating} ★`}<div class="muted small">${e.ratings} rating${e.ratings === 1 ? '' : 's'}</div></td>
        <td>${cmStatusChip(e)}${e.misses.length && e.status !== 'upcoming' ? `<div class="muted small">${e.misses.map(esc).join(', ')}</div>` : ''}${e.status === 'scoring' ? `<div class="muted small">Scored ${fmtDate(e.scored_at)}</div>` : ''}</td>
        <td><div class="row" style="gap:6px">${['upcoming', 'scoring'].includes(e.status) ? `<a class="btn sm" href="#/community/qr/${e.id}">QR code</a>` : ''}${e.status === 'upcoming' ? `<a class="btn ghost sm" href="#/community/promo/${e.id}">Promote</a><a class="btn ghost sm" href="#/community/edit/${e.id}">Edit</a><button class="btn ghost sm" data-cancel="${e.id}">Cancel</button>` : ''}</div></td></tr>`).join('')}</table></div>`
      : '<p class="muted">No events yet. Host your first one below: a coffee or a picnic is a great start. Your kit has 20 ideas.</p>'}</div>
    <div class="card" id="cmHost"><h2>Host a meetup in ${esc(cm.city)}</h2><p class="muted small">Pick who it's for: au pairs, host families (playdates, "first time hosting" coffees, visa and contract Q&As) or both. Post it at least 5 days ahead so people can plan.</p>${meetupFormHtml({ community: cm })}</div>
    <div class="card"><h2>Event costs</h2><p class="muted small">Agree a cost with Badji before you pay it, then send it here with a link to the receipt (a photo in Google Drive or Dropbox is fine). Approved costs are added to that month's pay.</p>
      ${d.expenses.length ? `<table>${d.expenses.map((x) => `<tr><td>${esc(x.description)}<div class="muted small">${fmtDate(x.spent_on)}${x.meetup_title ? ` · ${esc(x.meetup_title)}` : ''}${x.receipt_url ? ` · <a href="${esc(x.receipt_url)}" target="_blank" rel="noopener">receipt</a>` : ''}${x.review_note ? ` · ${esc(x.review_note)}` : ''}</div></td>
        <td>${cmMoney(x.amount, x.currency)}</td><td><span class="chip ${EXP[x.status][1]}">${EXP[x.status][0]}</span>${x.status === 'pending' ? ` <button class="btn ghost sm" data-delexp="${x.id}">Take back</button>` : ''}</td></tr>`).join('')}</table>` : ''}
      <details><summary>Send a cost</summary><form id="expForm"><div class="form-grid">
        <div class="field"><label>What for</label><input name="description" required maxlength="300" placeholder="Picnic blankets and fruit"></div>
        <div class="field"><label>Amount (${esc(cm.currency)})</label><input name="amount" required inputmode="decimal"></div>
        <div class="field"><label>Day you paid</label><input name="spent_on" type="date" value="${new Date().toISOString().slice(0, 10)}"></div>
        <div class="field"><label>Event (optional)</label><select name="meetup_id"><option value="">—</option>${d.events.filter((e) => e.status !== 'cancelled').map((e) => `<option value="${e.id}">${esc(e.title)} (${fmtDate(e.starts_at)})</option>`).join('')}</select></div>
        <div class="field"><label>Link to the receipt</label><input name="receipt_url" type="url" placeholder="https://"></div></div>
        <button class="btn sm">Send</button><div id="err"></div></form></details></div>
    ${d.payouts.length ? `<div class="card"><h3>Paid</h3><table>${d.payouts.map((p) => `<tr><td>${esc(p.month)}</td><td>${cmMoney(p.amount, p.currency)}</td><td class="muted small">${fmtDate(p.paid_at)}</td></tr>`).join('')}</table></div>` : ''}`);
  wireMeetupForm(document.getElementById('cmHost'), () => views.community([]));
  document.querySelectorAll('[data-cancel]').forEach((b) => { b.onclick = async () => {
    if (!confirm('Cancel this meetup? Everyone going gets a notification.')) return;
    try { await api(`/meetups/${b.dataset.cancel}/cancel`, { method: 'POST' }); views.community([]); } catch (e) { toast(e.message); }
  }; });
  document.querySelectorAll('[data-delexp]').forEach((b) => { b.onclick = async () => {
    try { await api(`/community/expenses/${b.dataset.delexp}`, { method: 'DELETE' }); views.community([]); } catch (e) { toast(e.message); }
  }; });
  document.getElementById('expForm').onsubmit = async (x) => {
    x.preventDefault();
    try { await api('/community/expenses', { method: 'POST', body: formData(x.target) }); toast('Sent for approval'); views.community([]); } catch (err) { errBox(err); }
  };
};

// A meetup on the website, for members: mostly reached by scanning the host's QR code (#/checkin/<id>/<code>), which
// checks them in, or from a "rate it" notification. Meetups are found and joined in the app.
views.checkin = ([id, code]) => meetupPage(id, code);
views.meetups = ([id]) => meetupPage(id, null);
async function meetupPage(id, code) {
  if (!['aupair', 'family'].includes(me.user.role)) return render(`<div class="card" style="max-width:520px;margin:24px auto"><p>${tr('Checking in at meetups is for au pairs and host families.')}</p></div>`);
  let m = null, err = null;
  if (code) { try { ({ meetup: m } = await api(`/meetups/${encodeURIComponent(id)}/checkin`, { method: 'POST', body: { code } })); } catch (e) { err = e; } }
  if (!m) { try { ({ meetup: m } = await api(`/meetups/${encodeURIComponent(id)}`)); } catch (e) { err = err || e; } }
  if (!m) return render(`<div class="card" style="max-width:520px;margin:24px auto"><div class="alert error">${esc(err?.message || tr('This meetup is no longer available.'))}</div></div>`);
  const stars = (n) => [1, 2, 3, 4, 5].map((i) => `<button type="button" class="btn ${i <= n ? '' : 'ghost'} sm" data-star="${i}" aria-label="${i}">★</button>`).join(' ');
  render(`<div class="card" style="max-width:560px;margin:24px auto">
    ${m.community ? `<span class="chip">🌍 ${tr('PairMundo community')}</span>` : m.official ? `<span class="chip">✔ ${tr('Official')} · ${esc(m.agency)}</span>` : ''}
    <h1>${esc(m.title)}</h1><p class="muted">${meetupWhen(m.starts_at)} · ${esc(m.place || m.area || m.city)}</p>
    ${m.community_host ? `<p class="small">${tr('Hosted by {name}, PairMundo Community Manager for {city}', { name: esc(m.community_host), city: esc(m.city) })}</p>` : ''}
    ${m.status === 'cancelled' ? `<div class="alert warning">${tr('This meetup was cancelled.')}</div>` : ''}
    ${m.about ? `<p>${esc(m.about)}</p>` : ''}
    <p class="small">${m.host ? `${tr('Host')}: <a href="#/u/${m.host.id}">${esc(m.host.name)}</a> · ` : ''}${tr('{n} going', { n: m.going })}${m.max_people ? ` / ${m.max_people}` : ''}
      ${!m.place && !m.external ? `<br><span class="muted">${tr('The exact place shows once you join.')}</span>` : ''}</p>
    ${m.attendees?.length ? `<p class="small muted">${m.attendees.map((a) => esc(a.name)).join(', ')}</p>` : ''}
    ${m.external ? `<a class="btn sm" href="${esc(m.external_url)}" target="_blank" rel="noopener">↗ ${tr('Sign up with {org}', { org: esc(m.organizer || '') })}</a>`
    : m.i_host ? `<button class="btn ghost sm" id="mtCancel">${tr('Cancel meetup')}</button>`
    : m.status === 'open' && !m.started ? (m.i_am_going ? `<button class="btn ghost sm" id="mtLeave">${tr("I can't come")}</button>` : `<button class="btn sm" id="mtJoin">🙋 ${tr("I'm going")}</button>`) : ''}
    ${err && !m.checked_in ? `<div class="alert error">${esc(err.message)}</div>` : ''}
    ${m.checked_in ? `<div class="alert ok">✓ ${tr("You're checked in. Enjoy the meetup!")}</div>`
    : m.check_in_open ? `<form id="ciForm" class="row"><input name="code" maxlength="8" placeholder="${tr('Check-in code')}" style="width:auto;text-transform:uppercase" required><button class="btn sm">${tr('Check in')}</button></form>
      <p class="muted small">${tr('Scan the QR code the host shows, or type the code under it.')}</p>` : ''}
    ${m.can_rate ? `<form id="rateForm"><h3>${m.my_rating ? tr('Your rating') : tr('How was it?')}</h3><div id="stars">${stars(m.my_rating || 0)}</div>
      <div class="field"><label>${tr('Anything to tell the host? (optional, they see it without your name)')}</label><textarea name="comment" rows="2" maxlength="500"></textarea></div>
      <button class="btn sm" ${m.my_rating ? '' : 'disabled'} id="rateSend">${tr('Send rating')}</button><div id="err"></div></form>` : ''}
    <p class="small"><a href="#/nearby">← ${tr('More meetups in Nearby')}</a></p></div>`);
  const act = (elId, fn) => { const b = document.getElementById(elId); if (b) b.onclick = async () => { b.disabled = true; try { await fn(); meetupPage(m.id, null); } catch (e) { b.disabled = false; toast(e.message); if (e.data?.code === 'email_unverified') go('#/verify'); } }; };
  act('mtJoin', () => api(`/meetups/${m.id}/join`, { method: 'POST' }));
  act('mtLeave', () => api(`/meetups/${m.id}/join`, { method: 'DELETE' }));
  act('mtCancel', async () => { if (!confirm(tr('Cancel this meetup? Everyone going gets a notification.'))) throw new Error(tr('Not cancelled')); await api(`/meetups/${m.id}/cancel`, { method: 'POST' }); });
  const ci = document.getElementById('ciForm');
  if (ci) ci.onsubmit = (e) => { e.preventDefault(); go(`#/checkin/${m.id}/${encodeURIComponent(ci.code.value.trim().toUpperCase())}`); };
  const rf = document.getElementById('rateForm');
  if (rf) {
    let pick = m.my_rating || 0;
    rf.querySelectorAll('[data-star]').forEach((b) => { b.onclick = () => {
      pick = Number(b.dataset.star);
      rf.querySelectorAll('[data-star]').forEach((x) => x.classList.toggle('ghost', Number(x.dataset.star) > pick));
      document.getElementById('rateSend').disabled = false;
    }; });
    rf.onsubmit = async (e) => {
      e.preventDefault();
      try { await api(`/meetups/${m.id}/rating`, { method: 'POST', body: { stars: pick, comment: rf.comment.value } }); toast(tr('Thanks for rating!')); go(`#/meetups/${m.id}`); }
      catch (x) { errBox(x); }
    };
  }
}

// ---------- Nearby (members) ----------
// Au pairs meet au pairs, families meet families, in their city, plus group meetups in public places (server/nearby.js).
// Off until the person turns it on. The map shows meetups as pins and people only as counts per area.
const nearbyDistance = (d, city) => (d ? tr('Under {km} km away', { km: d }) : tr('In {city}', { city: esc(city) }));
function nearbyMeetupCard(m) {
  return `<a class="card" href="#/meetups/${m.id}" style="display:block;text-decoration:none;color:inherit;margin:0 0 10px">
    <div class="spread"><strong>${esc((MEETUP_KINDS[m.kind] || '✨').split(' ')[0])} ${esc(m.title)}</strong>
      ${m.community ? `<span class="chip">🌍 ${tr('PairMundo community')}</span>` : m.official ? `<span class="chip ok">✔ ${esc(m.agency)}</span>` : m.external ? `<span class="chip">↗ ${esc(m.organizer || '')}</span>` : ''}</div>
    <div class="muted small">${meetupWhen(m.starts_at)} · ${esc(m.place || m.area || m.city)}</div>
    <div class="small">${m.i_host ? `⭐ ${tr('You host')}` : m.i_am_going ? `✓ ${tr("You're going")}` : ''} ${m.external ? '' : tr('{n} going', { n: m.going })}${m.max_people && !m.external ? ` / ${m.max_people}` : ''}</div></a>`;
}
function nearbySettingsForm(s, isFamily) {
  return `<form class="card" id="nbForm"><h2>${s ? tr('Nearby settings') : tr('Turn on Nearby')}</h2><div class="form-grid">
    <div class="field"><label>${tr('Your city')}</label><input name="city" required maxlength="80" value="${esc(s?.city ?? me.user.city ?? '')}" placeholder="${tr('For example: Stockholm')}"></div>
    <div class="field"><label>${tr('Country')}</label><select name="country" required>${options(COUNTRIES, s?.country ?? me.user.country ?? '', tr('Choose a country'))}</select></div></div>
    <button type="button" class="btn ghost sm" id="nbLocate">🧭 ${tr('Use my approximate location')}</button>
    <p class="muted small">${tr('Optional. It only helps show a rough distance. We round it to about 2 km and never store your exact location.')}</p>
    <label class="small"><input type="checkbox" name="visible" ${!s || s.visible ? 'checked' : ''} style="width:auto"> ${isFamily ? tr('Show me to families nearby') : tr('Show me to au pairs nearby')}</label><br>
    ${isFamily ? '' : `<label class="small"><input type="checkbox" name="families_can_find" ${s?.families_can_find ? 'checked' : ''} style="width:auto"> ${tr('Let families near me find me')}</label>
      <p class="muted small">${tr('Families looking for an au pair in your city can see your profile with "Find an au pair near you". Off unless you turn it on.')}</p>`}
    <div id="nbErr"></div><div class="row"><button class="btn sm">📍 ${s ? tr('Save') : tr('Turn on Nearby')}</button>${s ? `<button type="button" class="btn danger sm" id="nbOff">${tr('Turn off Nearby')}</button>` : ''}</div></form>`;
}
function wireNearbySettings(reload) {
  const f = document.getElementById('nbForm'); if (!f) return;
  let point = null;
  document.getElementById('nbLocate').onclick = (e) => {
    if (!navigator.geolocation) return toast(tr('Your browser cannot share a location.'));
    e.target.disabled = true;
    navigator.geolocation.getCurrentPosition((p) => { point = { lat: p.coords.latitude, lng: p.coords.longitude }; e.target.textContent = `✓ ${tr('Approximate location added')}`; },
      () => { e.target.disabled = false; toast(tr('Location was not shared. You can still type your city.')); }, { enableHighAccuracy: false, timeout: 10000, maximumAge: 600000 });
  };
  f.city.oninput = () => { point = null; };
  f.onsubmit = async (e) => {
    e.preventDefault();
    try {
      await api('/me/nearby', { method: 'PUT', body: { city: f.city.value, country: f.country.value, visible: f.visible.checked, families_can_find: !!f.families_can_find?.checked, ...(point || {}) } });
      toast(tr('Saved')); reload();
    } catch (x) { if (x.data?.code === 'email_unverified') return go('#/verify'); document.getElementById('nbErr').innerHTML = `<div class="alert error">${esc(x.message)}</div>`; }
  };
  const off = document.getElementById('nbOff');
  if (off) off.onclick = async () => {
    if (!confirm(tr('Turn off Nearby? We forget your city and you disappear from Nearby. Meetups you joined stay.'))) return;
    await api('/me/nearby', { method: 'DELETE' }).catch(() => {}); reload();
  };
}
let leafletLoading = null;
const loadLeaflet = () => leafletLoading || (leafletLoading = new Promise((res, rej) => {
  if (window.L) return res(window.L);
  const css = document.createElement('link'); css.rel = 'stylesheet'; css.href = '/vendor/leaflet/leaflet.css'; document.head.appendChild(css);
  const js = document.createElement('script'); js.src = '/vendor/leaflet/leaflet.js'; js.onload = () => res(window.L); js.onerror = () => { leafletLoading = null; rej(new Error(tr('The map could not load.'))); };
  document.head.appendChild(js);
}));
async function nearbyMap(box, isFamily) {
  box.innerHTML = `<div id="nbMap" style="height:440px;border-radius:16px;overflow:hidden;background:var(--line)"></div><p class="muted small" id="nbMapNote"></p>`;
  try {
    const [L, d] = await Promise.all([loadLeaflet(), api('/nearby/map')]);
    const map = L.map('nbMap');
    // OpenStreetMap blocks browser tile requests that carry no Referer, and our pages send Referrer-Policy: same-origin,
    // so ask for the origin to be sent with tile requests (osm.wiki/Blocked).
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 17, referrerPolicy: 'strict-origin-when-cross-origin', attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors' }).addTo(map);
    const pts = [];
    // Your own side in blue, the other side (au pairs for a family, families for an au pair) in green, set a little
    // apart so two bubbles on the same city don't cover each other.
    const bubble = (a, families, other) => {
      const size = Math.min(84, 44 + a.count * 3);
      const [bg, line, ink] = other ? ['rgba(47,158,68,.18)', 'rgba(47,158,68,.65)', '#1b4d27'] : ['rgba(59,91,219,.18)', 'rgba(59,91,219,.6)', '#1e2a5a'];
      L.marker([a.lat, a.lng], { interactive: false, icon: L.divIcon({ className: '', iconSize: [size, size], iconAnchor: other ? [-6, size / 2] : [size + 6, size / 2], html: `<div style="width:${size}px;height:${size}px;border-radius:50%;background:${bg};border:2px solid ${line};display:flex;flex-direction:column;align-items:center;justify-content:center;color:${ink};font-weight:700;font-size:13px;line-height:1.1"><span>${a.count}</span><span style="font-weight:500;font-size:10px">${families ? tr('families') : tr('au pairs')}</span></div>` }) }).addTo(map);
      pts.push([a.lat, a.lng]);
    };
    for (const a of d.areas) bubble(a, isFamily, false);
    for (const a of d.other_areas || []) bubble(a, a.role === 'family', true);
    for (const m of d.meetups) {
      const color = m.official ? '#2f9e44' : '#3b5bdb';
      L.marker([m.point.lat, m.point.lng], { icon: L.divIcon({ className: '', iconSize: [42, 42], html: `<div style="width:42px;height:42px;border-radius:21px;background:#fff;display:flex;align-items:center;justify-content:center;font-size:22px;box-shadow:0 2px 8px rgba(0,0,0,.25);border:3px ${m.point.exact ? 'solid' : 'dashed'} ${color}">${esc((MEETUP_KINDS[m.kind] || '✨').split(' ')[0])}</div>` }) })
        .bindTooltip(esc(m.title), { direction: 'top', offset: [0, -20] }).on('click', () => go(`#/meetups/${m.id}`)).addTo(map);
      pts.push([m.point.lat, m.point.lng]);
    }
    if (pts.length > 1) map.fitBounds(pts, { padding: [40, 40], maxZoom: 14 });
    else if (pts.length || d.center) map.setView(pts[0] || [d.center.lat, d.center.lng], 13);
    else map.setView([59.33, 18.07], 4);
    document.getElementById('nbMapNote').textContent = `${isFamily
      ? tr('Pins are meetups. Bubbles show how many au pairs (green) and families on Nearby (blue) are in each part of town, never where anyone is. A meetup pin is approximate until you join.')
      : tr('Pins are meetups. Bubbles show how many au pairs are in each part of town, never where anyone is. A meetup pin is approximate until you join.')}${d.city && !d.areas.length && !d.other_areas?.length ? ` ${tr('A bubble appears once 3 or more people are in an area.')}` : ''}`;
  } catch (e) { box.innerHTML = `<div class="alert error">${esc(e.message)}</div>`; }
}
views.nearby = async (_, qs) => {
  if (!['aupair', 'family'].includes(me.user.role)) return go('#/');
  const isFamily = me.user.role === 'family';
  const reload = () => views.nearby([], new URLSearchParams());
  const d = await api('/nearby');
  const intro = `<div class="card" style="text-align:center"><div style="font-size:44px">${isFamily ? '🏡' : '🌍'}</div>
    <h1>${isFamily ? tr('Meet host families near you') : tr('Meet au pairs near you')}</h1>
    <p class="muted">${isFamily ? tr('Find other host families in your city, join playdates and coffee meetups, and share tips about hosting.') : tr('New in town? Find other au pairs in your city, say hi, and join coffee, walks and language meetups.')}</p></div>`;
  if (!d.settings) {
    render(`<div style="max-width:720px;margin:0 auto">${intro}
      <div class="card"><strong>${tr('Your privacy comes first')}</strong><ul class="small">
        <li>${tr('Off until you turn it on. Turn it off any time and we forget your city.')}</li>
        <li>${isFamily ? tr('Families never show on the map until they turn Nearby on, and then only to other families, as a number.') : tr('Until then you only count in a number on the map, like "5 au pairs" in your city, never by name.')}</li>
        <li>${tr('Others see your city and a rough distance like "under 5 km", never where you live.')}</li>
        <li>${isFamily ? tr('Families see families. Au pairs see au pairs.') : tr('Au pairs see au pairs. Families only find you if you say so.')}</li>
        <li>${tr('Meetups are in public places. Block or report anyone, any time.')}</li></ul></div>
      ${nearbySettingsForm(null, isFamily)}
      ${me.user.city ? `<h2>${tr('Au pairs around you')}</h2><div id="nbPreview"></div>` : ''}
      ${d.my_meetups?.length ? `<h2>${tr('Your meetups')}</h2>${d.my_meetups.map(nearbyMeetupCard).join('')}` : ''}</div>`);
    // A first look at the map, from the city on their profile, before they turn anything on.
    const preview = document.getElementById('nbPreview');
    if (preview) nearbyMap(preview, isFamily);
    return wireNearbySettings(reload);
  }
  const s = d.settings, city = d.city, view = qs?.get('view') === 'map' ? 'map' : 'list';
  const others = (d.my_meetups || []).filter((m) => !d.meetups?.some((x) => x.id === m.id));
  const canHost = d.host_rule !== 'id';
  render(`<div style="max-width:720px;margin:0 auto">
    <div class="card spread"><div><strong>📍 ${flag(s.country)} ${esc(s.city)}</strong><div class="muted small">${s.visible ? (isFamily ? tr('Families nearby can see you') : tr('Au pairs nearby can see you')) : tr('Hidden: you browse meetups only')}${!isFamily && s.families_can_find ? ` · ${tr('Families can find you')}` : ''}</div></div>
      <button class="btn ghost sm" id="nbEdit">⚙ ${tr('Settings')}</button></div>
    <div id="nbSettings" hidden>${nearbySettingsForm(s, isFamily)}</div>
    <div class="row" style="margin:6px 0 14px"><a class="btn ${view === 'list' ? '' : 'ghost'} sm" href="#/nearby">☰ ${tr('List')}</a><a class="btn ${view === 'map' ? '' : 'ghost'} sm" href="#/nearby?view=map">🗺 ${tr('Map')}</a></div>
    <div id="nbBody"></div>
    <div class="alert info small" style="margin-top:14px">${tr('Stay safe: meet in public places, tell someone where you are going, and never share your home address before you trust someone. Report anything that feels wrong.')}</div></div>`);
  document.getElementById('nbEdit').onclick = () => { const b = document.getElementById('nbSettings'); b.hidden = !b.hidden; };
  wireNearbySettings(reload);
  const body = document.getElementById('nbBody');
  if (view === 'map') return nearbyMap(body, isFamily);
  body.innerHTML = `
    ${d.hellos?.length ? `<h2>${tr('Said hi to you')}</h2>${d.hellos.map((h) => `<div class="card spread"><a href="#/u/${h.user.id}" class="row" style="gap:10px;color:inherit;text-decoration:none">
        ${h.user.photo_url ? `<img src="${esc(h.user.photo_url)}" alt="" style="width:48px;height:48px;border-radius:50%;object-fit:cover">` : ''}<span><strong>${esc(h.user.name)}</strong>${h.message ? `<br><span class="muted small">“${esc(h.message)}”</span>` : ''}</span></a>
        <span class="row"><button class="btn ghost sm" data-hello="${h.id}" data-ok="0">${tr('No thanks')}</button><button class="btn sm" data-hello="${h.id}" data-ok="1">👋 ${tr('Say hi back')}</button></span></div>`).join('')}` : ''}
    <div class="spread"><h2>${tr('Meetups in {city}', { city: esc(s.city) })}</h2><button class="btn sm" id="nbHost">＋ ${tr('Host')}</button></div>
    <div id="nbHostBox" hidden class="card">${canHost ? meetupFormHtml({ community: { city: s.city, country: s.country } }) : `<p>${tr('To keep meetups safe, hosts verify their ID first. Anyone can join a meetup.')}</p><a class="btn sm" href="#/account">${tr('Verify my ID')}</a>`}</div>
    ${d.meetups?.length ? d.meetups.map(nearbyMeetupCard).join('') : `<div class="card" style="text-align:center"><div style="font-size:36px">☕</div><strong>${tr('Be the first to host a meetup in {city}', { city: esc(s.city) })}</strong>
      <p class="muted small">${isFamily ? tr('A playdate in the park or a coffee is a great start. Pick a public place and a time.') : tr('A coffee, a walk or a language exchange is a great start. Pick a public place and a time.')}</p></div>`}
    ${others.length ? `<h2>${tr('Your other meetups')}</h2>${others.map(nearbyMeetupCard).join('')}` : ''}
    <h2>${isFamily ? tr('Families nearby') : tr('Au pairs nearby')}</h2>
    ${!s.visible ? `<div class="alert info">${tr('You are hidden, so you see meetups only. Show yourself in Settings to see others nearby.')}</div>`
    : !city.unlocked ? `<div class="card" style="text-align:center"><div style="font-size:36px">🌱</div><strong>${isFamily
        ? tr('{n} more families in {city} and you can see each other', { n: city.needed, city: esc(s.city) }) : tr('{n} more au pairs in {city} and you can see each other', { n: city.needed, city: esc(s.city) })}</strong>
        <p class="muted small">${tr('For your safety, a city shows its people once at least {n} are on Nearby. Invite friends to get there sooner.', { n: d.min_people })}</p>
        <button class="btn ghost sm" id="nbInvite">✉️ ${isFamily ? tr('Invite a family you know') : tr('Invite an au pair friend')}</button></div>`
    : d.people.length ? d.people.map((p) => `<div class="card spread"><a href="#/u/${p.user.id}" class="row" style="gap:10px;color:inherit;text-decoration:none">
        ${p.user.photo_url ? `<img src="${esc(p.user.photo_url)}" alt="" style="width:56px;height:56px;border-radius:50%;object-fit:cover">` : ''}
        <span><strong>${esc(p.user.name)}</strong><br><span class="muted small">${[p.nationality ? `${flag(p.nationality)} ${esc(country(p.nationality))}` : '', p.age ? tr('{n} years', { n: p.age }) : '', p.children ? tr('{n} children', { n: p.children }) : ''].filter(Boolean).join(' · ')}</span>
        <br><span class="small" style="color:var(--primary)">${nearbyDistance(p.distance, s.city)}</span></span></a>
        ${p.hello === 'sent' ? `<span class="muted small">${tr('Hi sent')}</span>` : `<button class="btn ${p.hello === 'connected' ? 'ghost' : ''} sm" data-hi="${p.user.id}" data-name="${esc(p.user.name.split(' ')[0])}">${p.hello === 'connected' ? `💬 ${tr('Chat')}` : p.hello === 'received' ? `👋 ${tr('Say hi back')}` : `👋 ${tr('Say hi')}`}</button>`}</div>`).join('')
    : `<p class="muted">${tr('Nobody else to show right now. Check back soon.')}</p>`}`;
  const hostBtn = document.getElementById('nbHost');
  hostBtn.onclick = () => { const b = document.getElementById('nbHostBox'); b.hidden = !b.hidden; };
  const hf = body.querySelector('.meetupForm');
  if (hf) { const af = hf.audience?.closest('.field'); if (af) af.hidden = true; wireMeetupForm(body, reload); }
  const inv = document.getElementById('nbInvite');
  if (inv) inv.onclick = () => { const text = isFamily ? tr('Join me on PairMundo: host families in {city} meet up for playdates and coffee. {link}', { city: s.city, link: 'https://pairmundo.com' }) : tr('Join me on PairMundo: au pairs in {city} meet up for coffee, walks and language exchange. {link}', { city: s.city, link: 'https://pairmundo.com' });
    if (navigator.share) navigator.share({ text }).catch(() => {}); else navigator.clipboard?.writeText(text).then(() => toast(tr('Invite copied. Paste it to a friend.'))); };
  body.querySelectorAll('[data-hello]').forEach((b) => { b.onclick = async () => {
    try { const r = await api(`/nearby/hellos/${b.dataset.hello}`, { method: 'POST', body: { accept: b.dataset.ok === '1' } }); if (r.conversation_id) go(`#/messages/${r.conversation_id}`); else reload(); } catch (e) { toast(e.message); }
  }; });
  body.querySelectorAll('[data-hi]').forEach((b) => { b.onclick = async () => {
    b.disabled = true;
    try {
      const r = await api(`/nearby/people/${b.dataset.hi}/hello`, { method: 'POST', body: { message: tr('Hi {name}! I saw you on Nearby. Want to meet up for a coffee sometime?', { name: b.dataset.name }) } });
      if (r.conversation_id) go(`#/messages/${r.conversation_id}`); else reload();
    } catch (e) {
      b.disabled = false;
      if (e.data?.code === 'email_unverified') go('#/verify'); else if (e.data?.code === 'profile_incomplete') go('#/profile'); else toast(e.message);
    }
  }; });
};

/** One line of the Community Manager activity log, in words. */
function cmActivityText(a) {
  const d = a.detail || {}, t = a.meetup_title ? `“${a.meetup_title}”` : 'a meetup';
  const money = (n, c) => (n == null ? '' : cmMoney(n, c || ''));
  const fields = { title: 'title', kind: 'kind', place: 'place', area: 'neighbourhood', about: 'description', starts_at: 'time', ends_at: 'end time', max_people: 'places', audience: 'audience', lat: 'map pin', lng: 'map pin' };
  switch (a.action) {
    case 'created': return `posted ${t} for ${d.starts_at ? new Date(d.starts_at).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : ''}`;
    case 'edited': return `changed the ${[...new Set(Object.keys(d).map((k) => fields[k] || k))].join(', ')} of ${t}`;
    case 'cancelled': return `cancelled ${t}${d.going ? ` (${d.going} going)` : ''}`;
    case 'expense': return `sent a cost: ${d.description} (${money(d.amount, d.currency)})`;
    case 'expense_approved': return `cost approved: ${d.description} (${money(d.amount, d.currency)})`;
    case 'expense_rejected': return `cost turned down: ${d.description}${d.note ? `: ${d.note}` : ''}`;
    case 'paid': return `${d.month} marked paid: ${money(d.amount, d.currency)}`;
    case 'joined': return `became Community Manager for ${d.city}`;
    case 'paused': return 'was paused';
    case 'resumed': return 'was made active again';
    case 'terms': return `pay or terms changed: ${Object.keys(d).join(', ')}`;
    default: return a.action;
  }
}
async function adminCommunity(head, qs) {
  const month = qs.get('month') || new Date().toISOString().slice(0, 7);
  const d = await api(`/admin/community?month=${encodeURIComponent(month)}`);
  const r = d.rules;
  const major = (n) => (n / 100).toString();
  const curOpts = (cur) => d.currencies.map((c) => `<option ${c === cur ? 'selected' : ''}>${c}</option>`).join('');
  const payFields = (m = {}) => `<div class="form-grid">
      <div class="field"><label>Currency</label><select name="currency">${curOpts(m.currency || 'SEK')}</select></div>
      <div class="field"><label>Monthly retainer</label><input name="retainer" value="${major(m.retainer ?? 400000)}"></div>
      <div class="field"><label>Retainer during the trial</label><input name="trial_retainer" value="${major(m.trial_retainer ?? 300000)}"></div>
      <div class="field"><label>Trial ends (last day, empty for none)</label><input name="trial_until" type="date" value="${esc(m.trial_until ?? '')}"></div>
      <div class="field"><label>Per successful event</label><input name="event_fee" value="${major(m.event_fee ?? 100000)}"></div>
      <div class="field"><label>Per newcomer at a successful event</label><input name="newcomer_fee" value="${major(m.newcomer_fee ?? 10000)}"></div>
      <div class="field"><label>Per family who buys a Family Pass</label><input name="family_pass_fee" value="${major(m.family_pass_fee ?? 25000)}"></div>
      <div class="field"><label>Events needed for the retainer</label><input name="min_events" type="number" min="0" max="31" value="${m.min_events ?? 2}"></div>
      <div class="field"><label>… in their first month</label><input name="first_month_min" type="number" min="0" max="31" value="${m.first_month_min ?? 1}"></div>
      <div class="field"><label>Target events a month</label><input name="target_events" type="number" min="0" max="31" value="${m.target_events ?? 4}"></div>
      <div class="field"><label>Successful events paid a month (cap)</label><input name="max_paid_events" type="number" min="0" max="31" value="${m.max_paid_events ?? 6}"></div>
    </div>`;
  const prefill = qs.get('new') ? { name: qs.get('name') || '', email: qs.get('email') || '', city: qs.get('city') || '', country: qs.get('country') || '' } : null;
  const trialEnd = (() => { const t = new Date(); t.setUTCMonth(t.getUTCMonth() + 3); t.setUTCDate(0); return t.toISOString().slice(0, 10); })();
  render(`${head}<div class="card"><div class="spread"><h2 style="margin:0">Community Managers</h2>
      <form id="cmMonth" class="row"><input type="month" name="month" value="${esc(d.month)}" style="width:auto"><button class="btn ghost sm">Show</button>
        <a class="btn ghost sm" href="/api/admin/community.csv?month=${esc(d.month)}">Payout sheet (CSV)</a></form></div>
    <p class="muted small">Paid hosts who run one city's community each, for au pairs and host families. Pay for a month is final once the month is over and every event in it is scored (${r.rating_days} days after it starts). Pay them, then mark the month paid.</p>
    ${d.managers.length ? `<div class="table-wrap"><table><tr><th>Manager</th><th>Created</th><th>Held</th><th>Successful</th><th>Checked in</th><th>Newcomers</th><th>Rating</th><th>Family passes</th><th>Costs</th><th>Total</th><th></th></tr>
      ${d.managers.map((m) => { const s = m.summary, l = s.lines, t = m.tracking; return `<tr><td><strong>${esc(m.name)}</strong> ${m.active ? '' : '<span class="chip warn">Paused</span>'}<div class="muted small">${esc(m.city)} ${flag(m.country)} · ${esc(m.email)}</div>
          <div class="muted small">Last active ${t.last_active ? fmtDate(t.last_active) : 'never'} · seen ${t.last_seen ? fmtDate(t.last_seen) : '—'} · ${t.upcoming} upcoming</div></td>
        <td>${t.created}</td><td>${l.retainer.held} / ${l.retainer.required}${l.retainer.earned ? ' ✓' : ''}</td><td>${l.events.successful}${l.events.successful > l.events.cap ? ` (${l.events.cap} paid)` : ''}</td><td>${t.checkins}</td><td>${t.newcomers}</td><td>${t.rating == null ? '—' : `${t.rating} ★`}</td><td>${l.family_passes.count}</td>
        <td>${cmMoney(l.expenses.amount, s.currency)}${l.expenses.pending ? `<div class="muted small">${l.expenses.pending} waiting</div>` : ''}</td>
        <td><strong>${cmMoney(s.total, s.currency)}</strong>${l.retainer.trial ? '<div class="muted small">trial</div>' : ''}</td>
        <td>${s.paid ? `<span class="chip ok">Paid</span>` : s.final ? `<button class="btn sm" data-paid="${m.user_id}">Mark paid</button>` : '<span class="muted small">In progress</span>'}
          <details><summary class="small">Edit</summary><form class="cmEdit" data-id="${m.user_id}">
            <div class="form-grid"><div class="field"><label>City</label><input name="city" value="${esc(m.city)}"></div><div class="field"><label>Country</label><select name="country">${options(COUNTRIES, m.country, '—')}</select></div>
            <div class="field"><label>Started</label><input name="started_on" type="date" value="${esc(m.started_on)}"></div></div>
            ${payFields(m)}<div class="field"><label>Notes</label><textarea name="notes" rows="2">${esc(m.notes || '')}</textarea></div>
            <label class="small"><input type="checkbox" name="active" ${m.active ? 'checked' : ''} style="width:auto"> Active (pausing stops their hosting)</label><br><button class="btn sm">Save</button></form></details></td></tr>`; }).join('')}</table></div>`
    : '<div class="empty">No Community Managers yet. Add the first one below, or hire one from the Community Manager job in Careers.</div>'}</div>
    ${d.expenses.length ? `<div class="card"><h2>Event costs</h2><p class="muted small">Costs Community Managers paid for events, with their receipts. Approved ones are added to that month's pay; a month with costs waiting can't be marked paid.</p>
      <table>${d.expenses.map((x) => `<tr><td><strong>${esc(x.manager)}</strong> · ${esc(x.description)}<div class="muted small">${fmtDate(x.spent_on)}${x.meetup_title ? ` · ${esc(x.meetup_title)}` : ''}${x.receipt_url ? ` · <a href="${esc(x.receipt_url)}" target="_blank" rel="noopener">receipt</a>` : ' · no receipt'}${x.review_note ? ` · ${esc(x.review_note)}` : ''}</div></td>
        <td>${cmMoney(x.amount, x.currency)}</td><td>${x.status === 'pending' ? `<button class="btn sm" data-exp="${x.id}" data-st="approved">Approve</button> <button class="btn ghost sm" data-exp="${x.id}" data-st="rejected">Turn down</button>` : `<span class="chip ${x.status === 'approved' ? 'ok' : 'warn'}">${x.status}</span>`}</td></tr>`).join('')}</table></div>` : ''}
    <div class="card"><div class="spread"><h2 style="margin:0">Events in ${esc(d.month)}</h2><a class="btn ghost sm" href="/api/admin/community/events.csv?month=${esc(d.month)}">Events (CSV)</a></div>
      ${d.events.length ? `<div class="table-wrap"><table><tr><th>Event</th><th>Manager</th><th>When</th><th>Going</th><th>Checked in</th><th>New</th><th>Rating</th><th>Status</th><th>Edits</th><th>Costs</th></tr>
      ${d.events.map((e) => `<tr><td><strong>${esc(e.title)}</strong><div class="muted small">${esc(AUDIENCE[e.audience] || '')} · ${esc(e.place || '')}${e.reports ? ` · <span class="chip warn">${e.reports} report${e.reports > 1 ? 's' : ''}</span>` : ''}</div></td>
        <td>${esc(e.manager)}<div class="muted small">${esc(e.city)}</div></td><td>${meetupWhen(e.starts_at)}<div class="muted small">posted ${fmtDate(e.created_at)}</div></td><td>${e.going}${e.max_people ? ` / ${e.max_people}` : ''}</td>
        <td>${e.checkins}</td><td>${e.newcomers}</td><td>${e.rating == null ? '—' : `${e.rating} ★ (${e.ratings})`}</td><td>${cmStatusChip(e)}${e.misses.length && !['upcoming', 'cancelled'].includes(e.status) ? `<div class="muted small">${e.misses.map(esc).join(', ')}</div>` : ''}</td>
        <td>${e.edits}</td><td>${e.costs ? (e.costs / 100).toFixed(2) : '—'}</td></tr>`).join('')}</table></div>` : '<p class="muted">No events this month.</p>'}</div>
    <div class="card"><div class="spread"><h2 style="margin:0">Activity</h2><a class="btn ghost sm" href="/api/admin/community/activity.csv">Full log (CSV)</a></div>
      <p class="muted small">Everything Community Managers do to their meetups, the costs they send, and changes you make to their terms and pay.</p>
      ${d.activity.length ? `<table>${d.activity.map((a) => `<tr><td class="muted small" style="white-space:nowrap">${fmtTime(a.created_at)}</td><td><strong>${esc(a.manager)}</strong> ${esc(cmActivityText(a))}${a.actor ? ` <span class="muted small">(by ${esc(a.actor)})</span>` : ''}</td></tr>`).join('')}</table>` : '<p class="muted">Nothing yet.</p>'}</div>
    <form class="card" id="cmNew" ${prefill ? '' : ''}><h2>Add a Community Manager</h2>
      <p class="muted small">They get their own login (never an au pair or family account; use another email if they have one) and an email to set their password. Amounts are in the currency you pick. Pay for the 3-month trial ends on the date below.</p>
      <div class="form-grid"><div class="field"><label>Name</label><input name="name" required value="${esc(prefill?.name || '')}"></div><div class="field"><label>Email</label><input name="email" type="email" required value="${esc(prefill?.email || '')}"></div>
        <div class="field"><label>City</label><input name="city" required value="${esc(prefill?.city || '')}"></div><div class="field"><label>Country</label><select name="country" required>${options(COUNTRIES, prefill?.country || '', '—')}</select></div>
        <div class="field"><label>Starts</label><input name="started_on" type="date" value="${new Date().toISOString().slice(0, 10)}"></div></div>
      ${payFields({ trial_until: trialEnd })}<button class="btn sm">Add and send the invite</button><div id="err"></div></form>
    <form class="card" id="cmRules"><h2>What makes an event successful</h2><div class="form-grid">
      <div class="field"><label>Check-ins at least</label><input name="min_checkins" type="number" min="1" value="${r.min_checkins}"></div>
      <div class="field"><label>Newcomers at least</label><input name="min_newcomers" type="number" min="0" value="${r.min_newcomers}"></div>
      <div class="field"><label>Average rating at least</label><input name="min_rating" type="number" min="1" max="5" step="0.1" value="${r.min_rating}"></div>
      <div class="field"><label>From at least this many ratings</label><input name="min_ratings" type="number" min="1" value="${r.min_ratings}"></div>
      <div class="field"><label>Days to rate before scoring</label><input name="rating_days" type="number" min="1" max="14" value="${r.rating_days}"></div>
      <div class="field"><label>Days for a family's Family Pass to count</label><input name="pass_days" type="number" min="1" max="365" value="${r.pass_days}"></div></div>
      <p class="muted small">Changes apply to every event not paid yet.</p><button class="btn sm">Save rules</button></form>`);
  document.getElementById('cmMonth').onsubmit = (e) => { e.preventDefault(); go(`#/admin/community?month=${e.target.month.value}`); };
  document.getElementById('cmNew').onsubmit = async (e) => {
    e.preventDefault();
    try { await api('/admin/community/managers', { method: 'POST', body: formData(e.target) }); toast('Added. Invite sent.'); go('#/admin/community'); } catch (x) { errBox(x); }
  };
  document.getElementById('cmRules').onsubmit = async (e) => {
    e.preventDefault();
    try { await api('/admin/community/rules', { method: 'PUT', body: formData(e.target) }); toast('Rules saved'); route(); } catch (x) { toast(x.message); }
  };
  document.querySelectorAll('.cmEdit').forEach((f) => { f.onsubmit = async (e) => {
    e.preventDefault();
    try { await api(`/admin/community/managers/${f.dataset.id}`, { method: 'PUT', body: { ...formData(f), active: f.active.checked } }); toast('Saved'); route(); } catch (x) { toast(x.message); }
  }; });
  document.querySelectorAll('[data-exp]').forEach((b) => { b.onclick = async () => {
    const note = b.dataset.st === 'rejected' ? prompt('Why? They see this.') : null;
    if (b.dataset.st === 'rejected' && !note) return;
    try { await api(`/admin/community/expenses/${b.dataset.exp}`, { method: 'POST', body: { status: b.dataset.st, note } }); toast('Saved'); route(); } catch (x) { toast(x.message); }
  }; });
  document.querySelectorAll('[data-paid]').forEach((b) => { b.onclick = async () => {
    if (!confirm(`Mark ${d.month} as paid?`)) return;
    try { await api(`/admin/community/managers/${b.dataset.paid}/paid`, { method: 'POST', body: { month: d.month } }); toast('Marked as paid'); route(); } catch (x) { toast(x.message); }
  }; });
  if (prefill) document.getElementById('cmNew').scrollIntoView();
}

async function adminMeetups(head) {
  const d = await api('/admin/meetups');
  render(`${head}<div class="card"><h2>All meetups</h2>
    <p class="muted small">Members host meetups in the app's Nearby tab (hosts need an ID check); agencies host official ones from their page. Three reports hide a meetup until you show it again. A city lists its people once ${d.min_people} are on Nearby (<code>NEARBY_MIN_PEOPLE</code>); meetups always show.</p>
    ${d.meetups.length ? `<div class="table-wrap"><table><tr><th>Meetup</th><th>When</th><th>City</th><th>Host</th><th>Going</th><th></th></tr>${d.meetups.map((m) => meetupRow(m, { admin: true })).join('')}</table></div>` : '<div class="empty">No meetups yet.</div>'}</div>
    <div class="card" id="extMeetup"><h2>Add a meetup from elsewhere</h2>
      <p class="muted small">For cities with few members yet: list a real, public meetup run by someone else (an au pair or expat group, a library language café, a city welcome event). It shows in Nearby marked as external, with its place, and links out to sign up. Only list events whose organiser publishes them openly, and link to their own page.</p>
      ${meetupFormHtml({ external: true })}</div>
    <div class="card"><h2>Cities on Nearby</h2><table><tr><th>City</th><th>Side</th><th>People</th></tr>
      ${d.cities.map((c) => `<tr><td>${esc(c.city)} ${flag(c.country)}</td><td>${c.role === 'aupair' ? 'Au pairs' : 'Families'}</td><td>${c.people}${c.people >= d.min_people ? ' ✔' : ''}</td></tr>`).join('') || '<tr><td colspan="3" class="muted">Nobody yet.</td></tr>'}</table></div>`);
  wireMeetupForm(document.getElementById('extMeetup'), () => views.admin(['meetups']));
  document.querySelectorAll('[data-mt]').forEach((b) => { b.onclick = async () => {
    try { await api(`/admin/meetups/${b.dataset.mt}`, { method: 'POST', body: { status: b.dataset.st } }); views.admin(['meetups']); } catch (e) { toast(e.message); }
  }; });
}

// The Founding Partner Race, at the top of the agency page while it runs: the agency's own count, place, prizes and links.
function raceCard(amb) {
  const r = amb.race;
  const day = (d) => new Date(`${d}T12:00:00`).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' });
  const daysLeft = Math.max(0, Math.ceil((new Date(`${r.ends}T23:59:59`) - new Date()) / 86400000));
  const pct = Math.min(100, Math.round((r.profiles / r.goal) * 100));
  const place = r.profiles === 0 ? tr('Get your first profile live to join the leaderboard.')
    : r.rank <= r.top ? tr("You're #{rank} of {n} agencies. That's a top 3 spot: keep it!", { rank: r.rank, n: r.agencies })
      : trn(r.to_top, "You're #{rank} of {agencies} agencies. {n} more profile puts you in the top 3.", "You're #{rank} of {agencies} agencies. {n} more profiles put you in the top 3.", { rank: r.rank, agencies: r.agencies });
  const prizes = [['📣', tr('Top 3: in our launch ads'), tr('The 3 agencies with the most finished profiles on {date} are named in our launch-week ads.', { date: day(r.ends) })],
    ['⭐', tr('{goal} by {date}: a spotlight', { goal: r.goal, date: day(r.spotlight_by) }), tr('Every agency with {goal} finished profiles by {date} gets its own post on our Instagram and Facebook.', { goal: r.goal, date: day(r.spotlight_by) })],
    ['🏅', tr('Top 3: Founding partner'), r.extra_months ? tr('A "Founding partner" label next to your name on your au pairs\' profiles, and 3 extra free months after your Closed Loop pilot.')
      : tr('A "Founding partner" label next to your name on your au pairs\' profiles.')]];
  const link = (id, label, value) => `<div class="race-link"><label for="${id}">${label}</label><div class="row"><input id="${id}" readonly value="${esc(value)}"><button class="btn sm race-ghost" data-copy="${id}">${tr('Copy')}</button></div></div>`;
  return `<section class="race">
    <div class="race-hero">
      <div class="race-top"><span class="race-pill">🚀 ${tr('Launch: {date}', { date: day(r.launch) })}</span><span class="race-pill dark">⏱ ${trn(daysLeft, '{n} day left', '{n} days left')}</span></div>
      <h2>${tr('The Founding Partner')} <span>${tr('Race')}</span></h2>
      <p>${tr('Families are already signed up and waiting to swipe. The au pairs they see on day one get the first likes, chats and placements. Get yours in front of them first.')}</p>
      <div class="race-progress"><div class="spread"><strong>${trn(r.profiles, '{n} finished profile', '{n} finished profiles')} <span class="race-dim">/ ${r.goal}</span></strong>
        <span class="race-dim">${tr('Spotlight goal by {date}', { date: day(r.spotlight_by) })}</span></div>
        <div class="race-bar"><i style="width:${pct}%"></i></div>
        <p class="race-place">${r.profiles >= r.goal ? `🎉 ${tr('Spotlight goal reached!')} ` : ''}${place}</p></div>
      <div class="race-cta"><a class="btn race-yellow" id="raceInvite" href="#/agency">✉️ ${tr('Invite your au pairs')}</a>
        <a class="btn race-ghost" href="${esc(r.one_pager)}" target="_blank" rel="noopener">📄 ${tr('Download the one-pager')}</a></div>
    </div>
    <div class="race-body">
      <h3>${tr('What you can win')}</h3>
      <div class="race-prizes">${prizes.map(([icon, title, text]) => `<div class="race-prize"><div class="race-icon">${icon}</div><strong>${title}</strong><p>${text}</p></div>`).join('')}</div>
      <div class="race-cols">
        <div><h3>${tr('Share your links')}</h3><p class="muted small">${tr('Your code {code} is filled in for them. Families then see "Prepared & approved by {agency}" on their profiles. Au pairs never pay.', { code: `<code>${esc(amb.code)}</code>`, agency: esc(amb.name) })}</p>
          ${link('raceAupair', tr('For your au pairs'), r.links.aupair)}${link('raceFamily', tr('For your host families'), r.links.family)}</div>
        <div><h3>${tr('Or we do the typing')}</h3><p class="small">${tr('Send Badji a list of candidates who agreed to join (name, email, the country they\'d like to go to). We email each one a sign-up link with your code filled in. They add a photo and a few lines, and they\'re live.')}</p>
          <a class="btn sm secondary" href="mailto:badji@pairmundo.com?subject=${encodeURIComponent(`Founding Partner Race: candidates from ${amb.name}`)}">${tr('Email Badji your list')}</a>
          <p class="muted small">${tr('A finished profile has a photo and a few lines, from someone who joined with your code. The race ends on {date}; winners are announced in launch week.', { date: day(r.ends) })}</p></div>
      </div>
    </div></section>`;
}

const FAMILY_STAGE_LABELS = () => ({ enquiry: tr('New enquiry'), approved: tr('Approved'), matching: tr('Matching'), matched: tr('Matched'),
  placed: tr('Placed'), finished: tr('Finished'), not_going: tr('Not going ahead') });

// The families and au pairs the agency invited by email, and whether each has joined.
/** One list of everyone the agency brought in, with a bar towards its au pair goal. */
async function loadAgencyContacts() {
  const box = document.getElementById('agencyContacts'); if (!box) return;
  const { goal, aupairs_live: n, contacts } = await api('/agency/contacts');
  const bar = document.getElementById('goalBar');
  if (bar) bar.innerHTML = `<div class="spread small"><strong>${trn(n, '{n} au pair live', '{n} au pairs live')} / ${goal}</strong><span class="muted">${n >= goal ? `🎉 ${tr('Goal reached!')}` : tr('Aim: {goal} live au pairs, so families in your space have a real choice', { goal })}</span></div>
    <div style="height:10px;border-radius:6px;background:var(--line,#e3e6f0);overflow:hidden;margin:6px 0 14px"><i style="display:block;height:100%;width:${Math.min(100, Math.round((n / goal) * 100))}%;background:var(--brand,#4f46e5)"></i></div>`;
  // The steps a contact goes through, in order. Each row shows how far it got and what comes next.
  const steps = ['invited', 'signed_up', 'confirmed', 'live', 'verified', 'placed'];
  const label = { invited: tr('Invited, not signed up yet'), signed_up: tr('Signed up, email not confirmed'), confirmed: tr('Needs a photo and About me'), live: tr('Profile live'), verified: tr('Profile live, ID verified'), placed: tr('Placed') };
  const next = { invited: tr('Next: they create their account from your invitation or link.'), signed_up: tr('Next: they confirm their email.'),
    confirmed: tr('Next: they add a photo and About me, and their profile goes live.'), live: tr('Next: they verify their ID in the app.'),
    verified: tr('Next: a placement with a family or au pair.'), placed: tr('Done: placed with a family or au pair.') };
  const chip = { invited: '', signed_up: 'warn', confirmed: 'warn', live: 'ok', verified: 'ok', placed: 'ok' };
  const progress = (st) => { const at = steps.indexOf(st) + 1;
    return `<div class="steps-mini" aria-hidden="true">${steps.map((_, i) => `<i class="${i < at ? 'on' : ''}"></i>`).join('')}</div>
      <div class="muted small">${tr('Step {n} of {total}', { n: at, total: steps.length })}. ${next[st]}</div>`; };
  box.innerHTML = contacts.length ? `<div class="table-wrap"><table><tr><th>${tr('Person')}</th><th>${tr('Type')}</th><th>${tr('How')}</th><th>${tr('Date')}</th><th>${tr('Status')}</th></tr>
    ${contacts.map((c) => `<tr><td>${esc(c.name || '')}${c.name ? '<br>' : ''}<span class="muted small">${esc(c.email)}</span></td><td style="white-space:nowrap">${c.role === 'aupair' ? tr('Au pair') : tr('Family')}</td>
      <td class="small">${c.method === 'email' ? tr('Email invite') : tr('Code or link')}</td><td class="small" style="white-space:nowrap">${esc(String(c.date).slice(0, 10))}</td>
      <td title="${esc(next[c.status])}"><span class="chip ${chip[c.status]}">${label[c.status]}</span>${progress(c.status)}</td></tr>`).join('')}</table></div>`
    : `<p class="muted">${tr('Nobody yet. Send your first invitation above, or share your links.')}</p>`;
}

// The agency's families, each with a stage, whether the agency's fee is paid, and a note only the agency sees.
async function loadAgencyFamilies() {
  const box = document.getElementById('agencyFamilies'); if (!box) return;
  const { stages, approve_families, families } = await api('/agency/families');
  const labels = FAMILY_STAGE_LABELS();
  box.innerHTML = `${approve_families ? `<p class="muted small">${tr('New families see no au pairs until you move them past New enquiry. They get a notification when you approve them.')}</p>` : ''}
    ${families.length ? `<div class="table-wrap"><table><tr><th>${tr('Family')}</th><th>${tr('Joined')}</th><th>${tr('Stage')}</th><th>${tr('Fee paid')}</th><th>${tr('Note')}</th></tr>
    ${families.map((f) => `<tr data-id="${f.id}"><td>${esc(f.name)}${f.id_verified ? ' ✓' : ''}${f.introduced ? ` <span class="chip ok">${tr('Introduced by PairMundo')}</span>` : ''}<br><span class="muted small">${esc(f.email)}${f.city ? ` · ${esc(f.city)}` : ''}</span>
      ${f.placement ? `<br><span class="small">${tr('Au pair')}: ${esc(f.placement.aupair_name)}${f.placement.start_date ? ` · ${esc(f.placement.start_date)}` : ''}</span>` : ''}</td>
      <td>${esc(f.joined.slice(0, 10))}</td>
      <td><select name="stage">${stages.map((s) => `<option value="${s}" ${s === f.stage ? 'selected' : ''}>${labels[s]}</option>`).join('')}</select></td>
      <td><input type="checkbox" name="fee_paid" ${f.fee_paid ? 'checked' : ''}></td>
      <td><input name="note" value="${esc(f.note)}" placeholder="${tr('Only you see this')}"></td></tr>`).join('')}</table></div>`
    : `<p class="muted">${tr('No families have joined with your code yet.')}</p>`}`;
  box.querySelectorAll('tr[data-id]').forEach((row) => row.querySelectorAll('select, input').forEach((el) => {
    el.onchange = async () => {
      try { await api(`/agency/families/${row.dataset.id}`, { method: 'POST', body: { [el.name]: el.type === 'checkbox' ? el.checked : el.value } }); toast(tr('Saved')); }
      catch (err) { toast(err.message); }
    };
  }));
}

// ---------- the agency network ----------
// Agencies find other agencies to work with, ask them to partner up or invite them to PairMundo, and show memberships
// like IAPA once PairMundo checked them. Partners share their spaces: each one's families can meet the other's au pairs.
const NETWORK_SIDES = () => ({ sending: tr('We send au pairs abroad'), host: tr('We find host families'), both: tr('Both') });
const countryNames = (codes) => (codes || []).map((c) => tr(COUNTRIES[c] || c)).join(', ');
const agencyCard = (a, actions = '') => `<div class="card agency-card"><div class="spread"><div><h3 style="margin:0">${esc(a.name)}</h3>
    <div class="muted small">${[a.country && tr(COUNTRIES[a.country] || a.country), a.side && NETWORK_SIDES()[a.side]].filter(Boolean).map(esc).join(' · ')}</div></div>
    <div class="row">${actions}</div></div>
  ${a.badges.length ? `<div style="margin-top:6px">${a.badges.map((b) => `<span class="verify">🏅 ${tr('{org} member', { org: esc(b) })}</span>`).join(' ')}</div>` : ''}
  ${a.about ? `<p style="white-space:pre-wrap">${esc(a.about)}</p>` : ''}
  <div class="small">${a.countries.length ? `${tr('Works with')}: ${esc(countryNames(a.countries))} · ` : ''}${tr('{a} au pairs · {f} families', { a: a.aupairs, f: a.families })}${a.website ? ` · <a href="${esc(a.website)}" target="_blank" rel="noopener">${esc(a.website.replace(/^https?:\/\//, ''))}</a>` : ''}</div>
  ${a.fit.complements || a.fit.countries.length ? `<div class="small" style="margin-top:6px">${[a.fit.complements && `<span class="chip ok">${tr('Good fit')}: ${a.side === 'host' ? tr('they find host families') : a.side === 'sending' ? tr('they send au pairs') : tr('they send and host')}</span>`,
    a.fit.countries.length && `<span class="chip">${tr('Shared countries')}: ${esc(countryNames(a.fit.countries))}</span>`].filter(Boolean).join(' ')}</div>` : ''}</div>`;

views.network = async () => {
  if (me.user.role !== 'agency' || !me.agency_network) return go('#/agency');
  const n = await api('/agency/network');
  const sides = NETWORK_SIDES();
  const incoming = n.partnerships.filter((p) => p.status === 'pending' && p.incoming);
  const outgoing = n.partnerships.filter((p) => p.status === 'pending' && !p.incoming);
  const partners = n.partnerships.filter((p) => p.status === 'accepted');
  const affStatus = { pending: `<span class="chip">${tr('Being checked')}</span>`, verified: `<span class="chip ok">✓ ${tr('Checked')}</span>`, rejected: `<span class="chip warn">${tr('Not confirmed')}</span>` };
  const placementStatus = trMap(STATUSES);
  render(`<h1>🤝 ${tr('Partner agencies')}</h1>
    <p class="muted">${tr('Partner agencies share their spaces: your families can meet their au pairs, and theirs can meet yours. Each match and placement you make together shows for both agencies.')}</p>
    ${incoming.length ? `<div class="card"><h2>${tr('Requests to work with you')}</h2>${incoming.map((p) => `${agencyCard(p.agency, `<button class="btn sm" data-answer="${p.id}" data-action="accept">${tr('Accept')}</button><button class="btn ghost sm" data-answer="${p.id}" data-action="decline">${tr('Decline')}</button>`)}
      ${p.message ? `<p class="small"><strong>${tr('Their message')}:</strong> ${esc(p.message)}</p>` : ''}`).join('')}</div>` : ''}
    <div class="card"><h2>${tr('Your partners')}</h2>${partners.length ? partners.map((p) => agencyCard(p.agency, `<button class="btn ghost sm" data-answer="${p.id}" data-action="end">${tr('Stop working together')}</button>`)).join('')
      : `<p class="muted">${tr('No partners yet. Find an agency below, or invite one that is not on PairMundo yet.')}</p>`}
      ${outgoing.length ? `<h3>${tr('Waiting for an answer')}</h3>${outgoing.map((p) => `<div class="spread small"><span>${esc(p.agency.name)} · ${fmtDate(p.created_at)}</span><button class="btn ghost sm" data-answer="${p.id}" data-action="end">${tr('Take back')}</button></div>`).join('')}` : ''}</div>
    ${n.placements.length ? `<div class="card"><h2>${tr('Placements with partners')}</h2><div class="table-wrap"><table><tr><th>${tr('Family')}</th><th>${tr('Au pair')}</th><th>${tr('Partner')}</th><th>${tr('Start')}</th><th>${tr('Status')}</th></tr>
      ${n.placements.map((p) => `<tr><td>${esc(p.family_name)}</td><td>${esc(p.aupair_name)}</td><td>${esc(p.partner || '')}</td><td>${esc(p.start_date || '')}</td><td>${esc(placementStatus[p.status] || p.status)}</td></tr>`).join('')}</table></div></div>` : ''}
    <div class="card"><h2>${tr('Find agencies')}</h2>
      ${n.profile.listed ? '' : `<p class="alert">${tr('Other agencies only see you once you list your agency below.')}</p>`}
      <div class="row" style="margin-bottom:10px"><select id="netSide"><option value="">${tr('Any kind of agency')}</option>${Object.entries(sides).map(([k, v]) => `<option value="${k}">${esc(v)}</option>`).join('')}</select>
        <select id="netCountry">${options(Object.fromEntries([...new Set(n.agencies.flatMap((a) => [a.country, ...a.countries]).filter(Boolean))].map((c) => [c, COUNTRIES[c] || c])), '', tr('Any country'))}</select></div>
      <div id="netList"></div></div>
    <div class="card"><h2>${tr('Your listing')}</h2><p class="muted small">${tr('What other agencies see about you. We suggest partners whose side and countries fit yours.')}</p>
      <form id="netProfile">
        <label class="check"><input type="checkbox" name="listed" ${n.profile.listed ? 'checked' : ''}> ${tr('List my agency so other agencies can find it')}</label>
        <div class="field"><label>${tr('What your agency does')}</label><select name="side">${options(sides, n.profile.side, tr('Choose…'), false)}</select></div>
        <div class="field"><label>${tr('Countries you work with')}</label><input name="countries" value="${esc(n.profile.countries.join(', '))}" placeholder="IS, NO, PH" autocapitalize="characters">
          <span class="muted small">${tr('Two-letter country codes, separated by commas: where your au pairs come from or where your families live.')}</span></div>
        <div class="field"><label>${tr('About your agency')}</label><textarea name="about" maxlength="600" placeholder="${tr('For example: we prepare au pairs from the Philippines for Iceland and Norway, with language classes before they travel.')}">${esc(n.profile.about || '')}</textarea></div>
        <div class="field"><label>${tr('Website')}</label><input name="website" value="${esc(n.profile.website || '')}" placeholder="https://"></div>
        <div id="netProfileErr"></div><button class="btn sm">${tr('Save')}</button></form></div>
    <div class="card"><h2>${tr('Invite an agency')}</h2><p class="muted small">${tr("Work with an agency that isn't on PairMundo yet? We email them an invite from you. When they join, your request to work together is waiting for them.")}</p>
      <form id="netInvite"><div class="row"><input name="name" required placeholder="${tr('Agency name')}" style="flex:1"><input name="email" type="email" required placeholder="${tr('Their email')}" style="flex:1"></div>
        <div class="field"><textarea name="message" maxlength="1000" placeholder="${tr('A message for them (optional)')}"></textarea></div><div id="netInviteErr"></div><button class="btn sm">${tr('Send invite')}</button></form>
      ${n.invites.length ? `<div class="table-wrap"><table><tr><th>${tr('Agency')}</th><th>${tr('Sent')}</th><th></th></tr>${n.invites.map((i) => `<tr><td>${esc(i.agency_name)}<br><span class="muted small">${esc(i.email)}</span></td><td>${fmtDate(i.created_at)}</td>
        <td>${i.joined_as ? `<span class="chip ok">✓ ${tr('Joined')}</span>` : `<span class="muted small">${tr('Not joined yet')}</span>`}</td></tr>`).join('')}</table></div>` : ''}</div>
    <div class="card"><h2>🏅 ${tr('Memberships')}</h2><p class="muted small">${tr('Show families and agencies that you belong to organisations like IAPA. PairMundo checks each one before its badge shows on your agency and on your au pairs\' profiles.')}</p>
      ${n.affiliations.map((f) => `<div class="spread"><div><strong>${esc(f.org_name)}</strong> ${affStatus[f.status]}${f.member_ref ? ` <span class="muted small">${esc(f.member_ref)}</span>` : ''}
        ${f.status === 'rejected' && f.note ? `<div class="small">${esc(f.note)}</div>` : ''}</div><button class="btn ghost sm" data-del-aff="${f.id}">${tr('Remove')}</button></div>`).join('')}
      <form id="netAff" style="margin-top:12px"><div class="row"><select name="org" required style="flex:1"><option value="">${tr('Choose an organisation')}</option>
        ${Object.entries(n.orgs).map(([k, o]) => `<option value="${k}">${esc(o.badge)}: ${esc(o.name)}</option>`).join('')}<option value="other">${tr('Other')}</option></select>
        <input name="org_name" placeholder="${tr('Organisation name')}" style="flex:1;display:none"></div>
        <div class="row"><input name="member_ref" placeholder="${tr('Membership number (optional)')}" style="flex:1"><input name="proof_url" placeholder="${tr('Link where we can check it, e.g. their member list')}" style="flex:1"></div>
        <div id="netAffErr"></div><button class="btn sm">${tr('Add membership')}</button></form></div>`);

  const ask = (a) => {
    const p = a.partnership;
    if (p?.status === 'accepted') return `<span class="chip ok">✓ ${tr('Partner')}</span>`;
    if (p?.status === 'pending') return p.incoming ? `<button class="btn sm" data-answer="${p.id}" data-action="accept">${tr('Accept their request')}</button>` : `<span class="chip">${tr('Request sent')}</span>`;
    return `<button class="btn sm" data-ask="${a.id}">${tr('Ask to work together')}</button>`;
  };
  const list = () => {
    const side = document.getElementById('netSide').value, c = document.getElementById('netCountry').value;
    const shown = n.agencies.filter((a) => (!side || a.side === side || a.side === 'both') && (!c || a.country === c || a.countries.includes(c)));
    document.getElementById('netList').innerHTML = shown.map((a) => agencyCard(a, ask(a))).join('') || `<div class="empty">${tr('No agencies match yet. Invite the ones you work with below.')}</div>`;
    bind();
  };
  const reload = () => views.network();
  function bind() {
    document.querySelectorAll('[data-ask]').forEach((b) => { b.onclick = async () => {
      const message = prompt(tr('A short message for them (optional), e.g. which countries you would like to place au pairs in.'));
      if (message === null) return;
      try { await api('/agency/partners', { method: 'POST', body: { agency_id: Number(b.dataset.ask), message } }); toast(tr('Request sent')); reload(); } catch (err) { toast(err.message); }
    }; });
    document.querySelectorAll('[data-answer]').forEach((b) => { b.onclick = async () => {
      if (b.dataset.action === 'end' && !confirm(tr('Stop working with this agency? Your members stop meeting theirs. Placements you already agreed stay as they are.'))) return;
      try { await api(`/agency/partners/${b.dataset.answer}`, { method: 'POST', body: { action: b.dataset.action } }); toast(tr('Saved')); reload(); } catch (err) { toast(err.message); }
    }; });
    document.querySelectorAll('[data-del-aff]').forEach((b) => { b.onclick = async () => {
      try { await api(`/agency/affiliations/${b.dataset.delAff}`, { method: 'DELETE' }); toast(tr('Removed')); reload(); } catch (err) { toast(err.message); }
    }; });
  }
  document.getElementById('netSide').onchange = list;
  document.getElementById('netCountry').onchange = list;
  list();
  const err = (id, e) => { document.getElementById(id).innerHTML = `<div class="alert error">${esc(e.message)}</div>`; };
  document.getElementById('netProfile').onsubmit = async (e) => {
    e.preventDefault();
    const f = e.target;
    try { await api('/agency/network/profile', { method: 'PUT', body: { listed: f.listed.checked, side: f.side.value, countries: f.countries.value, about: f.about.value, website: f.website.value } }); toast(tr('Saved')); reload(); }
    catch (x) { err('netProfileErr', x); }
  };
  document.getElementById('netInvite').onsubmit = async (e) => {
    e.preventDefault();
    try {
      const r = await api('/agency/invites', { method: 'POST', body: formData(e.target) });
      toast(r.joined ? tr("They're already on PairMundo, so we sent them your request instead.") : r.already ? tr('You already invited them.') : tr('Invite sent'));
      reload();
    } catch (x) { err('netInviteErr', x); }
  };
  const aff = document.getElementById('netAff');
  aff.org.onchange = () => { aff.org_name.style.display = aff.org.value === 'other' ? '' : 'none'; };
  aff.onsubmit = async (e) => {
    e.preventDefault();
    try { await api('/agency/affiliations', { method: 'POST', body: formData(aff) }); toast(tr('Added. PairMundo will check it soon.')); reload(); }
    catch (x) { err('netAffErr', x); }
  };
};

// ---------- ambassadors without a profile ----------
// Anyone can recommend PairMundo: a teacher, a former host family, a community leader. They get an account with no
// profile that nobody sees, and once PairMundo links it to their code it shows their link and what they've earned.
views['ambassador-signup'] = (_, query) => {
  if (me) return go('#/');
  // Flyer distributors are invited here too (?for=flyers): same account, their own page once it's linked.
  const flyers = query.get('for') === 'flyers';
  render(`<div class="card" style="max-width:480px;margin:32px auto"><h1>${flyers ? tr('Create your flyer delivery account') : tr('Create an ambassador account')}</h1>
    <p class="muted">${flyers ? tr('Use the email address your invite was sent to. Once you confirm it, your page shows your deliveries, the families who joined through your flyers and your pay.')
    : tr("You don't need to be an au pair or a host family. Share your code with families and au pairs you know, and earn a reward when an au pair you bring completes their profile, when a family buys their first Family Pass, and when a stay starts. It is free.")}</p>
    <form id="f">
      <div class="field"><label>${tr('Your name')}</label><input name="name" required autocomplete="name"></div>
      <div class="form-grid"><div class="field"><label>${tr('Country you live in')}</label><select name="country" required>${options(COUNTRIES, '', tr('Choose…'))}</select></div>
      <div class="field"><label>${tr('City')}</label><input name="city"></div></div>
      <div class="field"><label>${tr('Email')}</label><input name="email" type="email" required autocomplete="email" value="${esc(query.get('email') || '')}"></div>
      <div class="field"><label>${tr('Password')}</label><input name="password" type="password" minlength="8" required autocomplete="new-password"></div>
      ${flyers ? '' : `<label class="check" style="align-items:flex-start"><input type="checkbox" name="agree" value="1" required style="margin-top:4px"> <span>${tr('I have read and accept the {agreement}. I earn rewards as an independent contractor.', { agreement: `<a href="/ambassador-agreement" target="_blank">${tr('ambassador agreement')}</a>` })}</span></label>`}
      <div id="err"></div><button class="btn" style="width:100%;margin-top:10px">${flyers ? tr('Create account') : tr('Create ambassador account')}</button>
      <p class="muted small" style="text-align:center">${tr('By creating an account you agree to the {terms} and the {privacy}.', { terms: `<a href="/terms" target="_blank">${tr('Terms of Use')}</a>`, privacy: `<a href="/privacy" target="_blank">${tr('Privacy Policy')}</a>` })}</p></form>
    <p class="small" style="text-align:center;margin-top:12px">${tr('Are you an au pair or a host family?')} <a href="#/register">${tr('Create your account')}</a></p></div>`);
  document.getElementById('f').onsubmit = async (e) => {
    e.preventDefault();
    try {
      const r = await api('/auth/register', { method: 'POST', body: { ...formData(e.target), agree: !!e.target.agree?.checked, role: 'ambassador', source: adSource() } });
      await refreshMe();
      toast(r.partner?.code ? tr('Your ambassador code {code} is ready.', { code: r.partner.code }) : tr('Welcome! Check your email for your code.'));
      go(r.partner?.code ? '#/ambassador' : '#/verify');
    }
    catch (err) { errBox(err); }
  };
};

views.ambassador = async () => {
  if (me.user.role !== 'ambassador') return go('#/');
  const amb = me.ambassador ? await api('/me/ambassador').catch(() => null) : null;
  if (!amb) {
    return render(`<h1>${tr('Your ambassador code')}</h1><div class="card"><h2>${tr('Thanks for joining, {name}', { name: esc(me.user.name) })}</h2>
      <p>${tr("We're setting up your ambassador code. Once it's ready, it shows here with a link to share, and you can follow who joins and what you earn.")}</p>
      ${me.user.email_verified ? '' : `<p><a class="chip warn" href="#/verify">${tr('Not confirmed yet. Click to enter your code.')}</a></p>`}</div>`);
  }
  if (amb.kind === 'distributor') {
    render(`<h1>${tr('Your flyer deliveries')}</h1>${distributorCard(amb)}`);
    return wireDistributor();
  }
  render(`<h1>${tr('Your ambassador code')}</h1>${agreementCard(amb)}${ambassadorCard(amb)}${amb.earns ? payoutCard(amb.payouts, true) : ''}${partnerDetailsCard(amb)}`);
  wireCopy(amb.link);
  wirePartnerPage(amb, () => views.ambassador());
};

// Flyer distributors are paid in Swedish kronor; amounts come in öre.
const kr = (ore) => `${(ore / 100).toFixed(2).replace(/\.00$/, '')} kr`;
// door-nacka → Nacka
const areaName = (src) => ({ taby: 'Täby', saltsjobaden: 'Saltsjöbaden' })[src.replace(/^door-/, '')] || src.replace(/^door-/, '').replace(/^./, (c) => c.toUpperCase());

/** A flyer distributor's delivery sessions, the families their flyers brought in, and their pay. */
function distributorCard(d) {
  const r = d.rates;
  return `<div class="card"><h2>📬 ${tr('Thanks for delivering, {name}', { name: esc(d.name.split(/\s+/)[0]) })}</h2>
    ${d.areas.length ? `<p>${tr('Your areas')}: <strong>${d.areas.map(areaName).map(esc).join(', ')}</strong></p>` : ''}
    <table><tr><th></th><th>${tr('This month')}</th><th>${tr('All time')}</th></tr>
      ${[[tr('Delivery sessions'), 'sessions'], [tr('Flyers delivered'), 'flyers'], [tr('Families who joined from your flyers'), 'families']]
    .map(([label, k]) => `<tr><td>${label}</td><td>${d.this_month[k]}</td><td>${d.total[k]}</td></tr>`).join('')}
      <tr><td>${tr('For flyers')}</td><td>${kr(d.this_month.flyers_ore)}</td><td>${kr(d.total.flyers_ore)}</td></tr>
      <tr><td>${tr('Family bonuses')}</td><td>${kr(d.this_month.bonus_ore)}</td><td>${kr(d.total.bonus_ore)}</td></tr>
      <tr><td><strong>${tr('Earned')}</strong></td><td><strong>${kr(d.this_month.earned_ore)}</strong></td><td><strong>${kr(d.total.earned_ore)}</strong></td></tr></table>
    <p>${tr('Approved, not paid out yet')}: <strong>${kr(d.total.owed_ore)}</strong></p>
    ${d.total.pending?.sessions ? `<p>${tr('Waiting for approval')}: <strong>${trn(d.total.pending.flyers, '{n} flyer', '{n} flyers')}, ${kr(d.total.pending.amount_ore)}</strong></p>` : ''}
    <p class="muted small">${tr('You earn {flyer} for each flyer you deliver, and {family} for each family who joins through your flyers within {days} days of a delivery in that area. Send your count below after each delivery. PairMundo checks it, and once it is approved it is added to your pay.', { flyer: kr(r.flyer_ore), family: kr(r.family_ore), days: r.bonus_days })}</p></div>
  ${payoutCard(d.payouts)}
  ${d.areas.length ? `<form class="card" id="sendCount"><h3>📬 ${tr('Send your flyer count')}</h3>
    <div class="form-grid"><div class="field"><label>${tr('Area')}</label><select name="area">${d.areas.map((x) => `<option value="${esc(x)}">${esc(areaName(x))}</option>`).join('')}</select></div>
      <div class="field"><label>${tr('Flyers delivered')}</label><input name="flyers" type="number" min="1" step="1" inputmode="numeric" required placeholder="500"></div></div>
    <div class="form-grid"><div class="field"><label>${tr('Day delivered')}</label><input name="delivered_on" type="date" required value="${new Date().toISOString().slice(0, 10)}" max="${new Date().toISOString().slice(0, 10)}"></div>
      <div class="field"><label>${tr('Streets covered (optional)')}</label><input name="note" maxlength="300" placeholder="Storängsvägen, Värmdövägen"></div></div>
    <div id="err"></div><button class="btn">${tr('Send for approval')}</button></form>` : ''}
  <div class="card table-wrap"><h3>${tr('Your deliveries')}</h3><table><tr><th>${tr('Day')}</th><th>${tr('Area')}</th><th>${tr('Flyers')}</th><th>${tr('Pay')}</th></tr>
    ${d.sessions.map((s) => `<tr><td>${fmtDate(s.delivered_on)}</td><td>${esc(areaName(s.area))}<div style="margin-top:4px">${distributorStatus(s)}</div></td><td>${s.flyers}${s.status === 'approved' && s.families ? `<div class="small muted">${trn(s.families, '{n} family', '{n} families')}</div>` : ''}</td><td>${kr(s.amount_ore)}</td></tr>`).join('')
    || `<tr><td colspan="4" class="muted">${tr('No deliveries yet. Send your first count above.')}</td></tr>`}</table></div>`;
}
/** Automatic payouts: set up once on Stripe's page, then approved pay goes to their bank by itself. */
const payoutCard = (p, rewards = false) => (!p?.enabled ? ''
  : p.ready ? `<div class="card"><p>✓ ${rewards ? tr('Payouts are set up. Each month, what you earned the month before goes to your bank account automatically.') : tr('Payouts are set up. Your pay goes to your bank account automatically once a count is approved.')}</p></div>`
    : `<div class="card"><h3>💸 ${p.started ? tr('Finish setting up your payouts') : tr('Get paid automatically')}</h3>
    <p>${rewards ? tr('Add your bank details once on our payment partner Stripe\'s secure page. After that, what you earn each month is sent to your bank automatically early the next month.') : tr('Add your bank details once on our payment partner Stripe\'s secure page. After that, your pay is sent to your bank automatically each time a count is approved.')}</p>
    <button class="btn" id="setupPayouts">${p.started ? tr('Continue setup') : tr('Set up payouts')}</button></div>`);
/** Where a delivery is: waiting for approval (and can be taken back), turned down with the reason, owed, or paid. */
const distributorStatus = (s) => (s.status === 'pending' ? `<span class="chip">${tr('Waiting for approval')}</span> <button class="btn ghost sm" data-withdraw="${s.id}">${tr('Take back')}</button>`
  : s.status === 'rejected' ? `<span class="chip warn">${tr('Not approved')}</span>${s.review_note ? `<div class="small muted">${esc(s.review_note)}</div>` : ''}`
    : s.paid ? `<span class="chip ok">✓ ${tr('Paid')}</span>` : `<span class="muted">${tr('Approved, payment coming')}</span>`);
function wireDistributor() {
  const setup = document.getElementById('setupPayouts');
  if (setup) setup.onclick = async () => {
    setup.disabled = true;
    try { location.href = (await api('/me/ambassador/payouts', { method: 'POST' })).url; } catch (err) { toast(err.message); setup.disabled = false; }
  };
  const form = document.getElementById('sendCount');
  if (form) form.onsubmit = async (e) => {
    e.preventDefault();
    const btn = form.querySelector('button');
    btn.disabled = true;
    try { await api('/me/ambassador/sessions', { method: 'POST', body: formData(form) }); toast(tr('Sent. PairMundo will check it and let you know.')); views.ambassador(); }
    catch (err) { errBox(err); btn.disabled = false; }
  };
  document.querySelectorAll('[data-withdraw]').forEach((b) => { b.onclick = async () => {
    if (!confirm(tr('Take back this count? You can send it again.'))) return;
    try { await api(`/me/ambassador/sessions/${b.dataset.withdraw}`, { method: 'DELETE' }); views.ambassador(); } catch (err) { toast(err.message); }
  }; });
}

/** An ambassador's code, link and what it has brought in. */
function ambassadorCard(amb) {
  return `<div class="card"><h2>🌍 ${tr('PairMundo ambassador')}</h2>
    <p>${tr('Your code')}: <strong>${esc(amb.code)}</strong></p>
    <div class="row"><input id="ambLink" readonly value="${esc(amb.link)}" style="flex:1"><button class="btn sm" id="ambCopy">${tr('Copy link')}</button></div>
    <table style="margin-top:12px"><tr><th></th><th>${tr('This month')}</th><th>${tr('All time')}</th></tr>
      ${[[tr('On the waitlist'), 'waitlist'], [tr('Au pairs who joined'), 'aupairs'], [tr('Families who joined'), 'families'], [tr('Completed au pair profiles'), 'profiles'],
    [tr('Families who bought a Family Pass'), 'passes'], [tr('Stays that started'), 'placements']]
    .map(([label, k]) => `<tr><td>${label}</td><td>${amb.this_month[k]}</td><td>${amb.total[k]}</td></tr>`).join('')}
      <tr><td><strong>${tr('Earned')}</strong></td><td><strong>${usd(amb.this_month.earned_cents)}</strong></td><td><strong>${usd(amb.total.earned_cents)}</strong></td></tr></table>
    <p>${tr('Not paid out yet')}: <strong>${usd(amb.total.owed_cents)}</strong></p>
    <p class="muted small">${tr('You earn {profile} for each au pair who completes their profile and verifies their ID, {pass} when a family buys their first Family Pass, and {placement} when a stay starts. Only people who join with your link or code count.', { profile: usd(amb.rewards.profile), pass: usd(amb.rewards.pass), placement: usd(amb.rewards.placement) })}</p>
    <h3 style="margin-top:16px">${tr('People who joined with your code')}</h3>
    ${amb.people?.length ? `<table>${amb.people.map((p) => `<tr><td>${flag(p.country)} ${esc(p.name)}<div class="muted small">${p.role === 'aupair' ? tr('Au pair') : tr('Family')} · ${esc(p.joined)}</div></td>
      <td>${p.role === 'aupair' ? [[tr('Email'), p.email_confirmed], [tr('Profile'), p.profile_complete], [tr('ID'), p.id_verified]].map(([l, ok]) => `${ok ? '✅' : '⬜'} ${l}`).join(' ') : `${p.email_confirmed ? '✅' : '⬜'} ${tr('Email')} ${p.pass ? '✅' : '⬜'} ${tr('Family Pass')}`}
      <div class="small">${esc(ambassadorNextStep(p))}</div></td></tr>`).join('')}</table>`
    : `<p class="muted small">${tr('No one yet. When someone signs up with your link or code, they show here with the steps they still have to do.')}</p>`}</div>`;
}

/** What a person an ambassador brought still has to do, so the ambassador knows how to help. */
function ambassadorNextStep(p) {
  if (!p.email_confirmed) return tr('Next: confirm their email with the 6-digit code we sent');
  if (p.role === 'family') return p.pass ? tr('Bought a Family Pass') : tr('Joined, no Family Pass yet');
  if (!p.profile_complete) return tr('Next: finish their profile (photo, about me, nationality, birth date, languages, start date)');
  if (!p.id_verified) return tr('Next: verify their ID in Account and safety');
  return p.counted ? tr('All done, counted for you') : tr('All done (over this month\'s limit)');
}

/** Makes the Copy link button next to #ambLink copy the link. */
function wireCopy(link) {
  const $copy = document.getElementById('ambCopy');
  if ($copy) $copy.onclick = async () => {
    try { await navigator.clipboard.writeText(link); } catch { document.getElementById('ambLink').select(); document.execCommand('copy'); }
    toast(tr('Link copied'));
  };
}

/** The ambassador agreement, accepted with a click and their full name, before rewards count. */
const agreementCard = (amb) => (!amb.agreement || amb.agreement.accepted_at ? ''
  : `<form class="card" id="agreeForm"><h2>✍️ ${tr('One step before you earn')}</h2>
    <p>${tr('Read the {agreement} and accept it. Rewards count from the moment you accept.', { agreement: `<a href="${esc(amb.agreement.url)}" target="_blank">${tr('ambassador agreement')}</a>` })}</p>
    <div class="field"><label>${tr('Your full name')}</label><input name="name" required value="${esc(me.user.name)}"></div>
    <label class="check"><input type="checkbox" name="agree" value="1" required> ${tr('I have read and accept the ambassador agreement.')}</label>
    <div id="err"></div><button class="btn sm" style="margin-top:8px">${tr('Accept and start earning')}</button></form>`);
/** What the partner can change about itself, folded away: contact person, phone, website, countries, a few words. */
function partnerDetailsCard(amb) {
  const d = amb.details;
  if (!d) return '';
  const agency = amb.kind === 'agency';
  return `<details class="card" id="detailsCard"><summary><strong>${agency ? tr('Agency details') : tr('Your details')}</strong> <span class="muted small">${tr('Optional. Helps families, au pairs and partner agencies trust you.')}</span></summary>
    <form id="detailsForm" style="margin-top:10px">
      ${agency ? worksAsPick(d.works_as || '') : ''}
      <div class="form-grid"><div class="field"><label>${tr('Contact person')}</label><input name="contact_name" value="${esc(d.contact_name || '')}" autocomplete="name"></div>
        <div class="field"><label>${tr('Phone (with country code)')}</label><input name="phone" value="${esc(d.phone || '')}" autocomplete="tel" placeholder="+34 600 000 000"></div></div>
      <div class="form-grid"><div class="field"><label>${tr('Website')}</label><input name="website" value="${esc(d.website || '')}" placeholder="youragency.com"></div>
        <div class="field"><label>${tr('Country')}</label><select name="country">${options(COUNTRIES, d.country || '', tr('Choose…'))}</select></div></div>
      ${agency ? `<div class="field"><label>${tr('Countries you work with')}</label><select name="countries" multiple size="5">${Object.entries(COUNTRIES).sort((x, y) => tr(x[1]).localeCompare(tr(y[1])))
    .map(([k, v]) => `<option value="${k}" ${(d.countries || []).includes(k) ? 'selected' : ''}>${esc(tr(v))}</option>`).join('')}</select></div>
      <div class="field"><label>${tr('A few words about your agency')}</label><textarea name="about" rows="3" maxlength="600">${esc(d.about || '')}</textarea></div>` : ''}
      <div id="detailsErr"></div><button class="btn sm">${tr('Save')}</button></form></details>`;
}
/** The other people who sign in to this agency, which the main account can remove. */
const agencyLoginsCard = (amb) => (!amb.owner || !(amb.logins || []).some((l) => l.status === 'active') ? ''
  : `<div class="card"><h3>${tr('Who else signs in to your agency')}</h3><table>${amb.logins.filter((l) => l.status === 'active').map((l) => `<tr><td>${esc(l.name)} <span class="muted small">${esc(l.email)}</span></td>
    <td><button class="btn ghost sm" data-plogin="${l.id}" data-d="remove">${tr('Remove')}</button></td></tr>`).join('')}</table>
    <p class="muted small">${tr('Colleagues join by choosing "Is your agency already on PairMundo?" when they sign up, with your code {code}.', { code: esc(amb.code) })}</p></div>`);
/** What the agency pays. Sending agencies: nothing up front, a fee per au pair placed. Host agencies: the monthly plan,
 *  free for its first months, which includes their families' Family Pass, plus a fee per au pair placed. */
function agencyBillingCard(b, owner) {
  if (!b?.side) return '';
  const eur = (c) => `€${(c / 100).toFixed(0)}`;
  const fees = b.charges?.length ? `<details><summary class="small">${tr('Placement fees')}</summary><table>${b.charges.map((c) => `<tr><td>${fmtDate(c.created_at)}</td><td>${esc(c.description || '')}</td>
    <td>${c.status === 'waived' ? `<s>${eur(c.amount_cents)}</s> ${tr('Cancelled')}` : eur(c.amount_cents)}</td></tr>`).join('')}</table></details>` : '';
  if (b.side === 'sending') {
    return `<div class="card"><h2>💶 ${tr('What you pay')}</h2>
      <p><strong>${tr('Free to list. Pay only when you place.')}</strong></p>
      <ul><li>${tr('No monthly fee, no card to start. Add as many au pairs as you like.')}</li>
        <li>${tr('{fee} for each of your au pairs placed with a family, charged to your card once both sides confirm the placement in the app.', { fee: eur(b.plan.sending_match) })}</li>
        <li>${tr('If the stay is cancelled before it starts, you pay nothing.')}</li></ul>
      ${b.waiting ? `<p><span class="chip warn">${tr('A family and one of your au pairs confirmed a placement. Add your card so they can share contact details.')}</span></p>` : ''}
      ${!b.enabled ? '' : b.card ? `<p>✓ ${tr('Your card is saved. It is charged only when a placement is confirmed.')}</p>`
    : `<p>${tr('Add a card before your first placement. Nothing is charged now. Family and au pair can share contact details once the fee is paid.')}</p>`}
      ${b.enabled && owner ? `<div class="row">${b.card ? '' : `<button class="btn sm" id="cardStart">${tr('Add a card')}</button>`}${b.can_manage ? `<button class="btn ghost sm" id="planManage">${tr('Manage billing and invoices')}</button>` : ''}</div>` : ''}${fees}</div>`;
  }
  const price = b.founding ? tr('{price} a month for your first 12 months as a founding partner, then {full}', { price: eur(b.plan.founding_monthly), full: eur(b.plan.monthly) }) : tr('{price} a month', { price: eur(b.plan.monthly) });
  return `<div class="card"><h2>💳 ${tr('Your monthly plan')}</h2>
    <p>${price}. ${tr("Your families get the Family Pass included, so they don't pay PairMundo.")} ${tr('Plus {fee} for each au pair placed with one of your families.', { fee: eur(b.plan.per_start) })} ${tr('You set your own price to your families.')}</p>
    ${b.subscribed ? `<p>✓ ${b.status === 'trialing' ? tr('Your card is saved. Your free months run until {date}, and the first payment comes after them.', { date: esc(fmtDate(b.pilot_until || b.free_until)) })
      : b.status === 'past_due' ? `<span class="chip warn">${tr('Your last payment didn\'t go through. Update your card.')}</span>` : tr('Your plan is active.')}</p>`
    : `<p>${b.free_until ? tr('Start now and your first {n} months are free, until {date}. You pay nothing before then and can cancel any time.', { n: b.plan.free_months, date: esc(fmtDate(b.free_until)) })
      : tr('Set up your plan so your families get the Family Pass included.')}</p>`}
    ${b.waiting ? `<p><span class="chip warn">${tr('A placement fee is waiting for your card. The family and au pair can share contact details once it is paid. Check your card under Manage billing.')}</span></p>` : ''}
    ${!b.enabled ? `<p class="muted small">${tr('Card payments for agencies are coming soon. PairMundo will send you an invoice meanwhile.')}</p>`
    : !owner ? `<p class="muted small">${tr('Your agency\'s main account manages billing.')}</p>`
      : `<div class="row">${b.subscribed ? '' : `<button class="btn sm" id="planStart">${b.free_until ? tr('Start free months') : tr('Set up payment')}</button>`}${b.can_manage ? `<button class="btn ghost sm" id="planManage">${tr('Manage billing and invoices')}</button>` : ''}</div>`}
    ${fees}</div>`;
}
/** Wires the agreement, details, logins and billing parts of an agency's or ambassador's page. */
function wirePartnerPage(amb, reload) {
  const $ = (id) => document.getElementById(id);
  if ($('agreeForm')) $('agreeForm').onsubmit = async (e) => {
    e.preventDefault();
    try { await api('/me/partner/agree', { method: 'POST', body: { name: e.target.name.value, agree: e.target.agree.checked } }); toast(tr('Thank you! Your rewards count from now on.')); reload(); } catch (err) { errBox(err); }
  };
  const saveDetails = async (form) => {
    const body = formData(form);
    if (form.countries) body.countries = [...form.countries.selectedOptions].map((o) => o.value);
    await api('/me/partner', { method: 'PUT', body });
  };
  if ($('detailsForm')) $('detailsForm').onsubmit = async (e) => {
    e.preventDefault();
    try { await saveDetails(e.target); toast(tr('Saved')); reload(); } catch (err) { $('detailsErr').innerHTML = `<div class="alert error">${esc(err.message)}</div>`; }
  };
  if ($('worksForm')) $('worksForm').onsubmit = async (e) => {
    e.preventDefault();
    try { await api('/me/partner', { method: 'PUT', body: formData(e.target) }); toast(tr('Saved')); reload(); } catch (err) { toast(err.message); }
  };
  document.querySelectorAll('[data-plogin]').forEach((b) => { b.onclick = async () => {
    if (b.dataset.d === 'remove' && !confirm(tr('Remove this login? They can no longer see your agency page.'))) return;
    try { await api(`/me/partner/logins/${b.dataset.plogin}`, { method: 'POST', body: { decision: b.dataset.d } }); reload(); } catch (err) { toast(err.message); }
  }; });
  const go2 = (btn, path) => { if (btn) btn.onclick = async () => { btn.disabled = true; try { location.href = (await api(path, { method: 'POST' })).url; } catch (err) { toast(err.message); btn.disabled = false; } }; };
  go2($('planStart'), '/me/agency/billing');
  go2($('cardStart'), '/me/agency/card');
  go2($('planManage'), '/me/agency/billing-portal');
  go2($('setupPayouts'), '/me/ambassador/payouts');
}

views.forgot = () => {
  render(`<div class="card" style="max-width:420px;margin:32px auto"><h1>${tr('Forgot password')}</h1>
    <form id="f1"><p class="muted">${tr("Enter the email you signed up with. We'll send you a 6-digit code to set a new password.")}</p>
      <div class="field"><label>${tr('Email')}</label><input name="email" type="email" required autocomplete="email"></div>
      <button class="btn" style="width:100%">${tr('Send code')}</button></form>
    <form id="f2" hidden><div class="alert ok" id="sentNote"></div>
      <div class="field"><label>${tr('6-digit code')}</label><input name="code" inputmode="numeric" autocomplete="one-time-code" required></div>
      <div class="field"><label>${tr('New password')}</label><input name="password" type="password" minlength="8" required autocomplete="new-password"></div>
      <button class="btn" style="width:100%">${tr('Set new password')}</button></form>
    <div id="err"></div></div>`);
  let email = '';
  document.getElementById('f1').onsubmit = async (e) => {
    e.preventDefault(); email = e.target.email.value.trim();
    try {
      await api('/auth/forgot', { method: 'POST', body: { email } });
      e.target.hidden = true; document.getElementById('f2').hidden = false;
      document.getElementById('sentNote').textContent = tr('If {email} has an account, a code is on its way. Check your inbox and spam folder.', { email });
    } catch (err) { errBox(err); }
  };
  document.getElementById('f2').onsubmit = async (e) => {
    e.preventDefault();
    try { await api('/auth/reset', { method: 'POST', body: { email, ...formData(e.target) } }); await refreshMe(); toast(tr('Password changed')); go('#/'); }
    catch (err) { errBox(err); }
  };
};

views.verify = async () => {
  await refreshMe();
  if (me.user.email_verified) { render(`<div class="card" style="max-width:420px;margin:32px auto"><div class="alert ok">${tr('Your email is confirmed.')}</div><a class="btn" href="#/">${tr('Continue')}</a></div>`); return; }
  render(`<div class="card" style="max-width:420px;margin:32px auto"><h1>${tr('Confirm your email')}</h1>
    <p>${tr('We sent a 6-digit code to {email}. Enter it so you can like people and send messages.', { email: `<strong>${esc(me.user.email)}</strong>` })}</p>
    <form id="f"><div class="field"><label>${tr('6-digit code')}</label><input name="code" inputmode="numeric" autocomplete="one-time-code" required></div>
    <div id="err"></div><button class="btn" style="width:100%">${tr('Confirm')}</button></form>
    <p class="small"><button class="btn ghost sm" id="resend">${tr('Send a new code')}</button> <span class="muted">${tr("Can't find it? Check your spam folder.")}</span></p></div>`);
  document.getElementById('f').onsubmit = async (e) => {
    e.preventDefault();
    try { await api('/auth/verify-email', { method: 'POST', body: formData(e.target) }); await refreshMe(); toast(tr('Email confirmed')); go('#/'); }
    catch (err) { errBox(err); }
  };
  document.getElementById('resend').onclick = async () => { await api('/auth/resend-verification', { method: 'POST' }); toast(tr('A new code is on its way')); };
};

/** Partner agencies in a family's country that take new families: the family asks, agrees to share, and is introduced. */
function partnerAgenciesCard() {
  const list = me.partner_agencies || [];
  if (!list.length) return '';
  return `<div class="card" id="partnerAgencies"><h2>🎓 ${tr('Get help from an agency')}</h2>
    <p class="muted small">${tr('These au pair agencies work with PairMundo in {country}. An agency can help you choose your au pair, with the paperwork, and during the stay. Agencies set their own fees.', { country: esc(country(me.user.country)) })}</p>
    ${list.map((a) => `<div class="row" style="padding:8px 0;border-top:1px solid var(--line, #e3e1da);align-items:flex-start"><div style="flex:1">
      <strong>${esc(a.name)}</strong>${a.website ? ` <a class="small" href="${esc(a.website)}" target="_blank" rel="noopener">${tr('Website')} ↗</a>` : ''}
      ${a.about ? `<div class="muted small">${esc(a.about)}</div>` : ''}</div>
      ${a.requested ? `<span class="chip ok">✓ ${tr('Introduced')}</span>`
        : `<button type="button" class="btn sm" data-agency-intro="${esc(a.code)}" data-name="${esc(a.name)}">${tr('Introduce me')}</button>`}</div>`).join('')}</div>`;
}
function bindPartnerAgencies() {
  document.querySelectorAll('[data-agency-intro]').forEach((b) => { b.onclick = async () => {
    const name = b.dataset.name;
    const msg = me.has_code ? tr('{name} will get your name, email and city so they can contact you. Share your details?', { name })
      : tr('{name} will get your name, email and city so they can contact you, and you will join their space on PairMundo. They may approve your family before you see au pairs. Share your details?', { name });
    if (!confirm(msg)) return;
    b.disabled = true;
    try {
      const r = await api(`/me/partner-agencies/${encodeURIComponent(b.dataset.agencyIntro)}`, { method: 'POST', body: { consent: true } });
      toast(tr('Sent to {name}. They will contact you by email.', { name: r.agency }));
      await refreshMe(); views.account();
    } catch (e) { b.disabled = false; toast(e.message); }
  }; });
}

views.account = async () => {
  await refreshMe();
  const [{ blocked }, idc, amb] = await Promise.all([api('/blocks'), api('/me/id-check').catch(() => ({ available: false })),
    me.ambassador ? api('/me/ambassador').catch(() => null) : null]);
  if (idc.verified && !me.user.verification?.id) await refreshMe();
  const idCard = idc.verified ? `<p style="color:var(--ok)">✔ ${tr('ID verified')}</p>`
    : !idc.available ? `<p class="muted small">${tr('ID checks are coming soon.')}</p>`
    : `<p class="muted small">${tr('Scan your passport or ID card and take a selfie. Your profile then shows the ID verified badge, which helps families and au pairs trust you.')}</p>
      ${idc.status === 'processing' ? `<div class="alert info">${tr("We're checking your ID. This usually takes a few minutes.")}</div>` : ''}
      ${idc.status === 'requires_input' && idc.error ? `<div class="alert warning">${tr("Your last check didn't go through. Try again with a clear, well-lit photo of your document.")}</div>` : ''}
      <div id="idErr"></div>${idc.status !== 'processing' ? `<button class="btn" id="idCheck">🪪 ${tr('Verify my ID')}</button>` : ''}
      <p class="muted small">${tr('Stripe runs the check and keeps your document. PairMundo only learns whether it passed.')}</p>`;
  // An ambassador account has its code on its own page.
  const ambCard = amb?.kind === 'ambassador' && me.user.role !== 'ambassador' ? ambassadorCard(amb) : '';
  // An au pair whose agency gave them a code after they signed up can link their account to it here.
  const agencyCard = me.user.role === 'family' ? (me.my_agency ? `<div class="card"><h2>🎓 ${tr('Your agency')}</h2><p>${tr('Your family is with {agency} on PairMundo.', { agency: `<strong>${esc(me.my_agency)}</strong>` })}</p></div>` : '') + partnerAgenciesCard() + (me.has_code ? '' : `<div class="card"><h2>🎓 ${tr('Your agency')}</h2><p class="muted small">${tr('Working with an au pair agency? Enter the code they gave you to join their space on PairMundo.')}</p>
      <form id="agency" class="row"><input name="code" required autocapitalize="characters" autocomplete="off" placeholder="${tr('Agency code')}" style="flex:1"><button class="btn sm">${tr('Add')}</button></form><div id="agencyErr"></div></div>`)
    : me.user.role !== 'aupair' ? ''
    : me.user.agency ? `<div class="card"><h2>🎓 ${tr('Your agency')}</h2><p>${tr('Your profile is linked to {agency}. Families see it on your profile.', { agency: `<strong>${esc(me.user.agency)}</strong>` })}</p></div>`
    : !me.has_code ? `<div class="card"><h2>🎓 ${tr('Your agency')}</h2><p class="muted small">${tr('Did an au pair agency prepare you? Enter the code they gave you, and families will see the agency on your profile.')}</p>
      <form id="agency" class="row"><input name="code" required autocapitalize="characters" autocomplete="off" placeholder="${tr('Agency code')}" style="flex:1"><button class="btn sm">${tr('Add')}</button></form><div id="agencyErr"></div></div>` : '';
  render(`<h1>${tr('Account and safety')}</h1>${['agency', 'ambassador'].includes(me.user.role) ? '<div id="guideFull"></div>' : ''}${ambCard}${agencyCard}
    <div class="card"><h2>${tr('Email')}</h2><p>${esc(me.user.email)} ${me.user.email_verified ? `<span class="chip ok">✓ ${tr('Confirmed')}</span>` : `<a class="chip warn" href="#/verify">${tr('Not confirmed yet. Click to enter your code.')}</a>`}</p></div>
    <div class="card"><h2>${tr('News from PairMundo')}</h2><label class="row small" style="gap:8px"><input type="checkbox" id="newsEmails" style="width:auto" ${me.user.news_emails ? 'checked' : ''}>
      ${tr('Email me news and offers from PairMundo')}</label><p class="muted small">${tr('You always get emails about your account, matches and messages.')}</p></div>
    ${['agency', 'ambassador'].includes(me.user.role) ? '' : `<div class="card"><h2>${tr('ID check')}</h2>${idCard}</div>
    <div class="card"><h2>${tr('Blocked people')}</h2>${blocked.length ? blocked.map((u) => `<div class="row" style="padding:6px 0">${avatar(u, 'sm')}<strong style="flex:1">${esc(u.name)}</strong>
      <button class="btn ghost sm" data-unblock="${u.id}">${tr('Unblock')}</button></div>`).join('') : `<p class="muted">${tr("You haven't blocked anyone.")}</p>`}</div>`}
    <div class="card"><h2>${tr('Delete account')}</h2><p class="muted small">${me.user.role === 'agency' ? tr('This permanently deletes your agency account. Your families and au pairs keep their own accounts, matches, messages and placements; only they can delete them.') : tr('This permanently deletes your profile, photos, matches, messages, placements and reviews.')}</p>
      <form id="del"><div class="field"><label>${tr('Your password')}</label><input name="password" type="password" required autocomplete="current-password"></div>
      <div id="err"></div><button class="btn danger">${tr('Delete my account')}</button></form></div>`);
  if (ambCard) wireCopy(amb.link);
  fillGuideFull();
  bindPartnerAgencies();
  document.getElementById('newsEmails').onchange = async (e) => {
    try { await api('/me', { method: 'PUT', body: { news_emails: e.target.checked } }); toast(tr('Saved')); } catch (err) { toast(err.message); }
  };
  const $agency = document.getElementById('agency');
  if ($agency) $agency.onsubmit = async (e) => {
    e.preventDefault();
    try { await api('/me/agency', { method: 'POST', body: formData(e.target) }); toast(tr('Saved')); views.account(); }
    catch (err) { document.getElementById('agencyErr').innerHTML = `<div class="alert error">${esc(err.message)}</div>`; }
  };
  const $id = document.getElementById('idCheck');
  if ($id) $id.onclick = async () => {
    $id.disabled = true;
    try { location.href = (await api('/me/id-check', { method: 'POST', body: { from: 'web' } })).url; }
    catch (e) { $id.disabled = false; document.getElementById('idErr').innerHTML = `<div class="alert error">${esc(e.message)}</div>`; }
  };
  document.querySelectorAll('[data-unblock]').forEach((b) => { b.onclick = async () => {
    if (!confirm(tr('Unblock this person? You will be able to see each other again.'))) return;
    await api(`/users/${b.dataset.unblock}/block`, { method: 'DELETE' }); views.account();
  }; });
  document.getElementById('del').onsubmit = async (e) => {
    e.preventDefault();
    if (!confirm(tr('Delete your account? This cannot be undone.'))) return;
    try { await api('/me', { method: 'DELETE', body: formData(e.target) }); me = null; toast(tr('Your account was deleted')); go('#/'); }
    catch (err) { errBox(err); }
  };
};

/** Liking and messaging need a confirmed email, and a photo and bio; send people to whichever is missing. */
const needsCode = (e) => {
  const to = { email_unverified: '#/verify', profile_incomplete: '#/profile' }[e.data?.code];
  if (!to) return false;
  toast(e.message); go(to); return true;
};

const blockUser = async (u, reason) => {
  if (!confirm(tr("Block {name}? You won't see each other anywhere, and your chat closes. They aren't told.", { name: u.name }))) return false;
  await api(`/users/${u.id}/block`, { method: 'POST', body: reason ? { reason } : {} });
  await refreshMe(); toast(tr('{name} is blocked', { name: u.name }));
  return true;
};

views.logout = async () => { await api('/auth/logout', { method: 'POST' }); me = null; renderNav(); go('#/'); };

// ---------- search ----------
function resultCard(r) {
  const u = r.user; const p = r.profile || {};
  const sub = u.role === 'aupair'
    ? [p.age && trn(p.age, '{n} year old', '{n} years old'), p.nationality && cname(p.nationality), p.childcare_years && trn(p.childcare_years, '{n} year of childcare', '{n} years of childcare')].filter(Boolean).join(' · ')
    : [cname(u.country), u.city, p.children?.length && `${trn(p.children.length, '{n} child', '{n} children')} (${p.children.map((c) => c.age).join(', ')})`].filter(Boolean).join(' · ');
  const langs = u.role === 'aupair' ? (p.languages || []).map((l) => `${langName(l.code)}${l.level && l.level !== 'native' ? ` ${l.level}` : ''}`) : (p.languages || []).map((l) => langName(l));
  return `<a class="card" href="#/u/${u.id}" style="display:block;color:inherit;text-decoration:none">
    <div class="row" style="align-items:flex-start">${avatar(u)}<div style="flex:1;min-width:0">
      <div class="spread"><strong>${esc(u.name)}</strong>${r.match ? scoreBadge(r.match.score) : ''}</div>
      <div class="muted small">${sub}</div><div class="small">${stars(r.rating?.avg)} ${r.rating?.count ? `<span class="muted">(${r.rating.count})</span>` : ''}</div></div></div>
    <div class="chips" style="margin-top:10px">${langs.slice(0, 4).map((l) => `<span class="chip">${esc(l)}</span>`).join('')}
      ${u.role === 'aupair' && p.drivers_license ? `<span class="chip">🚗 ${tr('Driver')}</span>` : ''}
      ${u.role === 'aupair' && (p.certificates || []).some((c) => ['cpr', 'first_aid'].includes(c.kind)) ? `<span class="chip">❤️ ${tr('CPR')}</span>` : ''}
      ${u.role === 'aupair' && p.available_from ? `<span class="chip">${tr('From {date}', { date: fmtDate(p.available_from) })}</span>` : ''}
      ${u.role === 'family' && p.start_date ? `<span class="chip">${tr('Starts {date}', { date: fmtDate(p.start_date) })}</span>` : ''}</div>
    ${r.match?.reasons?.length ? `<div class="small" style="margin-top:8px;color:var(--ok)">✓ ${esc(r.match.reasons.slice(0, 2).join(' · '))}</div>` : ''}
    ${r.match?.warnings?.length ? `<div class="small" style="color:var(--warn)">⚠ ${esc(r.match.warnings[0])}</div>` : ''}
    <div class="small" style="margin-top:6px">${verifyBadges(u.verification, u.agency, u.agency_badges)}</div></a>`;
}

views.search = async (_, query) => {
  const isFamily = me.user.role === 'family';
  const q = Object.fromEntries(query.entries());
  render(`<h1>${isFamily ? tr('Find your au pair') : tr('Find your host family')}</h1>
    <div class="cols"><form class="card" id="filters">
      <div class="field"><label>${tr('Keyword')}</label><input name="q" value="${esc(q.q)}" placeholder="${tr('name, city, interests')}"></div>
      <div class="field"><label>${isFamily ? tr('Lives in') : tr('Family country')}</label><select name="country">${options(COUNTRIES, q.country, tr('Anywhere'))}</select></div>
      ${isFamily ? `<div class="field"><label>${tr('Nationality')}</label><select name="nationality">${options(COUNTRIES, q.nationality, tr('Any'))}</select></div>` : ''}
      <div class="field"><label>${tr('Language')}</label><select name="language">${options(LANGS, q.language, tr('Any'))}</select></div>
      ${isFamily ? `<div class="form-grid" style="grid-template-columns:1fr 1fr"><div class="field"><label>${tr('Min age')}</label><input type="number" name="min_age" min="17" max="35" value="${esc(q.min_age)}"></div>
        <div class="field"><label>${tr('Max age')}</label><input type="number" name="max_age" min="17" max="35" value="${esc(q.max_age)}"></div></div>
        <div class="field"><label>${tr('Available by')}</label><input type="date" name="available_by" value="${esc(q.available_by)}"></div>
        <div class="field"><label class="check"><input type="checkbox" name="driver" value="1" ${q.driver ? 'checked' : ''}> ${tr("Has driver's license")}</label></div>
        <div class="field"><label class="check"><input type="checkbox" name="cpr" value="1" ${q.cpr ? 'checked' : ''}> ${tr('CPR or first aid')}</label></div>` : ''}
      <div class="field"><label>${tr('Minimum rating')}</label><select name="min_rating">${options({ 3: '3★ and up', 4: '4★ and up', 4.5: '4.5★ and up' }, q.min_rating, tr('Any'), false)}</select></div>
      <div class="field"><label class="check"><input type="checkbox" name="verified" value="1" ${q.verified ? 'checked' : ''}> ${tr('ID verified only')}</label></div>
      <div class="field"><label>${tr('Sort by')}</label><select name="sort">${options({ match: 'Best match', rating: 'Highest rated', recent: 'Recently active' }, q.sort || 'match', null, false)}</select></div>
      <button class="btn" style="width:100%">${tr('Search')}</button></form>
    <div id="results"><div class="empty">${tr('Searching…')}</div></div></div>`);
  document.getElementById('filters').onsubmit = (e) => {
    e.preventDefault();
    const params = new URLSearchParams(Object.entries(formData(e.target)).filter(([, v]) => v));
    go(`#/search?${params}`);
  };
  const { total, results, awaiting_agency } = await api(`/search?${new URLSearchParams(Object.entries(q).filter(([, v]) => v))}`);
  if (awaiting_agency) {
    document.getElementById('results').innerHTML = `<div class="empty"><strong>${tr('{agency} approves your account first', { agency: esc(awaiting_agency) })}</strong><br>${tr('They will be in touch soon. Once they approve you, their au pairs show here.')}</div>`;
    return;
  }
  document.getElementById('results').innerHTML = `<p class="muted">${trn(total, '{n} result', '{n} results')}</p>
    <div class="grid">${results.map(resultCard).join('') || `<div class="empty">${tr('No one matches these filters yet. Try widening them.')}</div>`}</div>`;
};

// ---------- public profile ----------
// ---------- au pair profile as a "Hi, I'm ..." letter ----------
// Laid out like the letters au pairs make for host families: a polaroid photo and pastel cards. Empty cards are left out.
function posterHeader(u, p, badge) {
  const from = p.nationality || u.country;
  return `<div class="poster-head"><div class="poster-hi">${tr('Hi!')}</div>
    <div class="poster-name">${tr("I'm {name}", { name: esc(firstName(u.name)) })}${u.verification.id ? ` <span class="tick" title="${tr('ID verified')}">✔</span>` : ''}</div>
    ${from ? `<div class="poster-pill">${tr('Au pair from {country}', { country: esc(country(from)) })} ${flag(from)}</div>` : ''}
    ${agencySeal(u)}
    <div class="polaroid big">${gallery(u, { cls: 'polaroid-photo' })}<div class="polaroid-cap">${tr('Big dreams · Good vibes · New adventures')}</div></div>
    ${badge}</div>`;
}
function posterBody(u, p, refs = []) {
  const sec = (tint, icon, title, body) => (body ? `<section class="poster-card ${tint}"><h3><span>${icon}</span> ${title}</h3><div class="poster-in">${body}</div></section>` : '');
  const row = (icon, text) => (text ? `<div class="poster-row"><span>${icon}</span><div>${text}</div></div>` : '');
  const para = (text) => (text ? `<p class="poster-p">${esc(text)}</p>` : '');
  const place = [u.city, country(u.country)].filter(Boolean).join(', ');
  const months = p.duration_months && trn(p.duration_months, '{n} month', '{n} months');
  const hobbies = (p.hobbies || []).filter((k) => HOBBIES[k]);
  const extra = (u.photos || []).slice(1, 4);
  const certs = (p.certificates || []).filter((c) => CERTS[c.kind]);
  return `<div class="poster-body">
    ${sec('green', '🙂', tr('About me'), [p.age && row('🎂', trn(p.age, '{n} year old', '{n} years old')),
      p.nationality && row(flag(p.nationality) || '🌍', tr('From {country}', { country: esc(country(p.nationality)) })),
      place && row('📍', tr('Currently in {place}', { place: esc(place) })),
      p.traits?.length && row('♡', p.traits.map((k) => (TRAITS[k] ? tr(TRAITS[k]) : esc(k))).join(' · ')), para(p.bio)].filter(Boolean).join(''))}
    ${sec('peach', '🧸', tr('My experience with children'), [p.childcare_years && row('⭐', trn(p.childcare_years, '{n} year of childcare experience', '{n} years of childcare experience')),
      ...(p.age_groups || []).map((g) => row('👶', AGE_GROUPS[g] ? tr(AGE_GROUPS[g]) : esc(g))),
      p.skills?.length && `<div class="poster-sub">${tr('I can help with:')}</div><ul class="poster-list">${p.skills.map((s) => `<li>${SKILLS[s] ? tr(SKILLS[s]) : esc(s)}</li>`).join('')}</ul>`].filter(Boolean).join(''))}
    ${sec('yellow', '🗣️', tr('Languages'), (p.languages || []).map((l) => row('💬', `${esc(langName(l.code))} · ${l.level === 'native' ? tr('native') : esc(l.level)}`)).join(''))}
    ${sec('green', '🎓', tr('My certificates'), certs.length ? certs.map((c) => row(CERTS[c.kind][0], `${tr(CERTS[c.kind][1])}${c.detail ? ` · ${esc(c.detail)}` : ''}${c.verified ? ` <span class="tick" title="${tr('Checked by PairMundo')}">✔</span>` : ''}`)).join('')
      + `<p class="muted small">${certs.every((c) => c.verified) ? tr('✔ PairMundo has seen these certificates.') : certs.some((c) => c.verified) ? tr('✔ marks what PairMundo has seen. Ask {name} to show you the others on your video call.', { name: esc(firstName(u.name)) }) : tr('Added by {name}. Ask to see them on your video call.', { name: esc(firstName(u.name)) })}</p>` : '')}
    ${sec('peach', '💌', tr('Reviews from past families'), refs.length ? refs.map((r) => `<div class="ref-item"><div class="spread"><strong>${esc(r.name)}${r.verified ? ` <span class="ref-verified" title="${tr('Reviewed from a PairMundo account on the email {name} gave', { name: esc(firstName(u.name)) })}">✔ ${tr('Verified family')}</span>` : ''}${r.relation ? ` · <span class="muted">${esc(r.relation)}</span>` : ''}</strong>${stars(r.rating)}</div>
      <div class="small muted">${[trn(r.months, '{n} month', '{n} months'), ...(r.age_groups || []).map((g) => (AGE_GROUPS[g] ? tr(AGE_GROUPS[g]) : g)), r.recommend ? `👍 ${tr('Recommends {name}', { name: esc(firstName(u.name)) })}` : ''].filter(Boolean).join(' · ')}</div>
      ${r.comment ? `<p class="poster-p">“${esc(r.comment)}”</p>` : ''}</div>`).join('') + `<p class="muted small">${tr('PairMundo emailed these families and they answered themselves. Reviews from placements made on PairMundo are under Reviews.')}</p>` : '')}
    ${sec('blue', '✨', tr('Good to know'), [p.drivers_license && row('🚗', tr("Has a driver's license")), p.non_smoker && row('🚭', tr('Non-smoker')),
      p.ok_with_pets && row('🐾', tr('Happy to live with pets')), p.education && row('🎓', esc(p.education))].filter(Boolean).join(''))}
    ${sec('teal', '🌿', tr('Hobbies and personality'), hobbies.length ? `<div class="poster-grid">${hobbies.map((k) => row(HOBBIES[k][0], tr(HOBBIES[k][1]))).join('')}</div>` : '')}
    ${sec('pink', '🎯', tr('My goal'), [para(p.goal), p.preferred_countries?.length && row('🌍', tr('Would love to go to {places}', { places: p.preferred_countries.map(cname).join(', ') }))].filter(Boolean).join(''))}
    ${sec('lilac', '🏡', tr('My ideal family'), para(p.ideal_family))}
    ${sec('yellow', '📅', tr('Available'), [p.available_from && row('🗓️', tr('From {date}', { date: fmtDate(p.available_from) })), months && row('⏳', tr('For {stay}', { stay: months }))].filter(Boolean).join(''))}
    ${extra.length ? `<div class="poster-strip">${extra.map((src) => `<div class="polaroid"><img src="${esc(src)}" alt="" draggable="false"></div>`).join('')}</div>` : ''}
    <div class="poster-end"><strong>${tr('Looking for my next host family!')} ♡</strong><span>${tr('Like my profile if you think we could be a good match.')}</span></div></div>`;
}

views.u = async ([id]) => {
  const d = await api(`/users/${id}`);
  const u = d.user; const p = d.profile || {};
  const mine = me.user.id === u.id;
  const canAct = !mine && me.user.role !== 'admin' && me.user.role !== u.role;
  const req = d.request;
  const matched = req?.status === 'accepted';
  const likesMe = req?.status === 'pending' && req.from_user === u.id;
  const iLiked = req?.status === 'pending' && req.from_user === me.user.id;
  let action = '';
  if (d.blocked) action = `<div class="alert warning">${tr("You blocked this person. They can't see you or message you.")} <button class="btn secondary sm" id="unblock">${tr('Unblock')}</button></div>`;
  else if (canAct) {
    if (matched) action = `<div class="row center-row"><button class="btn" id="msg">💬 ${tr('Message')}</button><button class="btn secondary" id="place">🧳 ${tr('Propose placement')}</button></div>`;
    else if (iLiked) action = `<div class="liked-note">♥ ${tr("You liked them. You'll match if they like you back.")}</div>`;
    else action = `${likesMe ? `<div class="liked-note">💛 ${tr('They like you! Like them back to match.')}</div>` : ''}
      <div class="deck-actions"><button class="round lg nope" data-swipe="pass" title="${tr('Pass')}">✕</button>
      <button class="round sm super" data-swipe="super" title="${tr('Super like')}">★</button><button class="round lg like" data-swipe="like" title="${tr('Like')}">♥</button></div>`;
  }
  const yes = (v) => (v ? tr('Yes') : tr('No'));
  const months = p.duration_months && trn(p.duration_months, '{n} month', '{n} months');
  const facts = [
    ['📍', tr('Location'), [u.city, cname(u.country)].filter(Boolean).join(', ')], ['👶', tr('Children'), p.children?.length ? p.children.map((c) => trn(c.age, '{n} year', '{n} years')).join(', ') : '—'],
    ['📅', tr('Start date'), fmtDate(p.start_date)], ['⏳', tr('Stay length'), months], ['⏰', tr('Hours / week'), p.weekly_hours],
    ['💶', tr('Pocket money / month'), p.pocket_money], ['🚗', tr('Needs a driver'), yes(p.needs_driver)], ['🐾', tr('Pets'), yes(p.has_pets)], ['🛏️', tr('Private room'), yes(p.private_room)],
  ];
  const preview = mine ? `<div class="alert info preview-note"><div><strong>👁 ${u.role === 'aupair' ? tr('This is how host families see your profile.') : tr('This is how au pairs see your profile.')}</strong>
      ${p.visible === 0 ? `<div class="small">${tr('Your profile is hidden right now, so nobody can find you. You can show it again in your profile settings.')}</div>` : ''}</div>
      <a class="btn sm" href="#/profile">${tr('Edit profile')}</a></div>` : '';
  const ap = u.role === 'aupair';
  const score = d.match ? `<div class="poster-score ${d.match.score >= 75 ? 'high' : ''}">${tr('{n}% match', { n: d.match.score })}</div>` : '';
  const stats = `${d.rating.count ? `★ ${d.rating.avg} (${trn(d.rating.count, '{n} review', '{n} reviews')}) · ` : ''}${trn(d.placements_completed, '{n} completed placement', '{n} completed placements')}`;
  render(`${preview}<div class="profile-layout${ap ? ' poster' : ''}"><div class="profile-left">
      ${ap ? `${posterHeader(u, p, score)}<div class="muted small center">${stats}</div>` : `<div class="profile-hero">${gallery(u, { cls: 'hero-gallery' })}<div class="card-shade"></div>
        ${d.match ? `<div class="card-score ${d.match.score >= 75 ? 'high' : ''}">${tr('{n}% match', { n: d.match.score })}</div>` : ''}
        <div class="card-info static"><h2>${esc(u.name)}${p.age && u.role === 'aupair' ? ` <span class="age">${p.age}</span>` : ''} ${u.verification.id ? `<span class="tick" title="${tr('ID verified')}">✔</span>` : ''}</h2>
          <div class="sub">${u.role === 'aupair' ? tr('Au pair') : tr('Host family')} · ${flag(u.country)} ${esc([u.city, country(u.country)].filter(Boolean).join(', '))}</div>
          <div class="sub">${d.rating.count ? `★ ${d.rating.avg} (${trn(d.rating.count, '{n} review', '{n} reviews')}) · ` : ''}${trn(d.placements_completed, '{n} completed placement', '{n} completed placements')}</div></div></div>`}
      ${action}
      <div class="row center-row small">${!mine ? `<button class="btn ghost sm" id="fav">${d.favorite ? `♥ ${tr('Saved')}` : `♡ ${tr('Save')}`}</button><button class="btn ghost sm" id="report">⚑ ${tr('Report')}</button>${d.blocked ? '' : `<button class="btn ghost sm" id="block">🚫 ${tr('Block')}</button>`}` : ''}
        <button class="btn ghost sm" onclick="history.back()">← ${tr('Back')}</button></div>
    </div><div class="profile-right">
      ${d.match ? `<div class="card"><h3>${tr('Why you match')}</h3>
        ${d.match.reasons.map((r) => `<div class="small" style="color:var(--ok)">✓ ${esc(r)}</div>`).join('')}
        ${d.match.warnings.map((r) => `<div class="small" style="color:var(--warn)">⚠ ${esc(r)}</div>`).join('')}</div>` : ''}
      ${visaCard(d.visa)}
      ${ap ? `${verifyBadges(u.verification) ? `<div style="margin-bottom:10px">${verifyBadges(u.verification)}</div>` : ''}${posterBody(u, p, d.references)}` : `<div class="card"><h3>${tr('About us')}</h3><p style="white-space:pre-wrap;margin-top:0">${esc(p.bio) || `<span class="muted">${tr('No description yet.')}</span>`}</p>
        <div>${verifyBadges(u.verification) || `<span class="muted small">${tr('Not yet verified')}</span>`}</div></div>
      <div class="card"><h3>${tr('Basics')}</h3><div class="facts">${facts.filter(([, , v]) => v != null && v !== '').map(([i, k, v]) => `<div class="fact"><span>${i}</span><div><div class="muted small">${k}</div>${esc(v)}</div></div>`).join('')}</div></div>
      <div class="card"><h3>${tr('Languages at home')}</h3><div class="chips">${(p.languages || []).map((l) => `<span class="chip">${esc(langName(l))}</span>`).join('')}</div>
          <h3 style="margin-top:12px">${tr('Au pair must speak')}</h3><div class="chips">${(p.required_languages || []).map((l) => `<span class="chip">${esc(langName(l))}</span>`).join('') || `<span class="muted">${tr('No requirement')}</span>`}</div></div>`}
      <div class="card"><h3>${tr('Reviews')}</h3>${ratingBreakdown(d.rating)}
        ${d.reviews.map((r) => reviewItem(r, mine)).join('') || `<div class="empty">${tr('No reviews yet. Reviews come only from real placements.')}</div>`}</div>
    </div></div>`);

  const on = (sel, fn) => { const el = document.getElementById(sel); if (el) el.onclick = fn; };
  bindReferrals();
  document.querySelectorAll('[data-swipe]').forEach((b) => { b.onclick = async () => {
    try {
      const res = await api('/swipe', { method: 'POST', body: { target_id: u.id, direction: b.dataset.swipe } });
      await refreshMe();
      if (res.matched) { showMatch(u, res.conversation_id); views.u([id]); }
      else if (b.dataset.swipe === 'pass') { toast(tr('Passed')); history.back(); }
      else { toast(b.dataset.swipe === 'super' ? `★ ${tr('Super like sent')}` : `♥ ${tr('Liked')}`); views.u([id]); }
    } catch (e) { if (!needsCode(e)) toast(e.message); }
  }; });
  on('block', async () => { if (await blockUser(u)) history.back(); });
  on('unblock', async () => { await api(`/users/${u.id}/block`, { method: 'DELETE' }); views.u([id]); });
  on('msg', async () => {
    try { const c = await api('/conversations', { method: 'POST', body: { user_id: u.id } }); go(`#/messages/${c.id}`); }
    catch (e) { if (!needsCode(e)) toast(e.message); }
  });
  on('place', () => go(`#/new-placement/${u.id}`));
  on('fav', async () => { await api(`/favorites/${u.id}`, { method: d.favorite ? 'DELETE' : 'POST' }); views.u([id]); });
  on('report', async () => {
    const reason = prompt(tr('What is wrong with this profile? Our team reviews every report.'));
    if (reason) { await api('/reports', { method: 'POST', body: { target_user_id: u.id, reason } }); toast(tr('Thanks, our team will look into it.')); }
  });
  bindReviewActions(() => views.u([id]));
};

function ratingBreakdown(r) {
  if (!r.count) return '';
  const head = r.avg != null ? `<div class="rating-head"><span class="stars">★</span> ${r.avg} · ${trn(r.count, '{n} review', '{n} reviews')}</div>` : '';
  return `${head}<div class="form-grid" style="margin-bottom:12px">${Object.entries(r.criteria).map(([k, v]) => `<div class="small">
    <div class="spread"><span>${CRIT_LABEL[k] ? tr(CRIT_LABEL[k]) : k}</span><strong>${v}</strong></div><div class="bar"><span style="width:${v * 20}%"></span></div></div>`).join('')}</div>`;
}
function reviewItem(r, canRespond) {
  return `<div style="border-top:1px solid var(--line);padding:12px 0">
    <div class="spread"><div>${stars(r.score ?? r.overall)} <span class="muted small">${tr('by {name}', { name: `<a href="#/u/${r.reviewer_id}">${esc(r.reviewer_name)}</a>` })} · ${cname(r.country)} · ${fmtDate(r.start_date)} – ${fmtDate(r.end_date)}</span></div>
      <button class="btn ghost sm" data-report-review="${r.id}">${tr('Report')}</button></div>
    <p style="white-space:pre-wrap;margin:6px 0">${esc(r.comment)}</p>
    ${r.response ? `<div class="alert info small"><strong>${tr('Response:')}</strong> ${esc(r.response)}</div>`
    : canRespond ? `<button class="btn ghost sm" data-respond="${r.id}">${tr('Respond publicly')}</button>` : ''}</div>`;
}
function bindReviewActions(reload) {
  document.querySelectorAll('[data-report-review]').forEach((b) => { b.onclick = async () => {
    const reason = prompt(tr('Why should this review be checked?'));
    if (reason) { await api('/reports', { method: 'POST', body: { review_id: Number(b.dataset.reportReview), reason } }); toast(tr('Reported to moderators.')); }
  }; });
  document.querySelectorAll('[data-respond]').forEach((b) => { b.onclick = async () => {
    const response = prompt(tr('Your public response:'));
    if (response) { try { await api(`/reviews/${b.dataset.respond}/response`, { method: 'POST', body: { response } }); reload(); } catch (e) { toast(e.message); } }
  }; });
}

// ---------- my profile ----------
views.profile = async () => {
  await refreshMe();
  const u = me.user; const p = me.profile || {};
  const isAp = u.role === 'aupair';
  const pass = me.pass;
  render(`<div class="spread"><h1>${tr('My profile')}</h1><span><a href="#/guides">🎬 ${tr('Profile guide')}</a> · <a href="#/account">🔒 ${tr('Account and safety')}</a> · <button type="button" class="btn secondary sm" id="preview">👁 ${tr('Preview my profile')}</button></span></div>
  ${u.role === 'family' && pass && (pass.required || pass.active) ? `<div class="card spread"><span>💛 <strong>Family Pass</strong> · ${pass.active ? tr('active until {date}', { date: fmtDate(pass.ends_at) }) : tr('not active')}</span>
    <a class="btn sm" href="#/family-pass">${pass.active ? tr('Details') : tr('Get it')}</a></div>` : ''}
  <div id="guideFull"></div>
  ${!u.verification?.id ? `<a class="alert info nudge" href="#/account">🪪 ${tr('Verify your ID to get the ID verified badge on your profile.')}</a>` : ''}
  <div class="card"><h2>${tr('Photos')}</h2><p class="muted small">${isAp ? tr('Your first photo is what people see when they swipe. Add up to 6; clear, smiling, recent photos work best. Photos with children need their parents\' permission.') : tr('Your first photo is what people see when they swipe. Add up to 6; clear, smiling, recent photos work best, and a family photo plus your home helps.')}</p>
    <div class="photo-grid" id="photoGrid"></div></div>
  <form id="f"><div class="card"><h2>${tr('Basics')}</h2><div class="form-grid">
      <div class="field"><label>${tr('Name')}</label><input name="name" value="${esc(u.name)}" required><p class="muted small">${tr('Other members see only your first name and last initial, like Maria L. Your full name is shared once you both confirm a placement.')}</p></div>
      <div class="field"><label>${tr('Country')}</label><select name="country">${options(COUNTRIES, u.country, tr('Choose…'))}</select></div>
      <div class="field"><label>${tr('City')}</label><input name="city" value="${esc(u.city)}"></div>
</div>
      <div class="field"><label>${isAp ? tr('About me') : tr('About our family')}</label><textarea name="bio" maxlength="5000">${esc(p.bio)}</textarea></div>
      <label class="check"><input type="checkbox" name="visible" ${p.visible !== 0 ? 'checked' : ''}> ${tr('Show my profile in search')}</label></div>
  ${isAp ? `<div class="card"><h2>${tr('Au pair details')}</h2><div class="form-grid">
      <div class="field"><label>${tr('Date of birth')}</label><input type="date" name="birth_date" value="${esc(p.birth_date)}"></div>
      <div class="field"><label>${tr('Nationality')}</label><select name="nationality">${options(COUNTRIES, p.nationality, tr('Choose…'))}</select></div>
      <div class="field"><label>${tr('Years of childcare experience')}</label><input type="number" step="0.5" min="0" name="childcare_years" value="${esc(p.childcare_years)}"></div>
      <div class="field"><label>${tr('Available from')}</label><input type="date" name="available_from" value="${esc(p.available_from)}"></div>
      <div class="field"><label>${tr('Stay length (months)')}</label><input type="number" min="1" max="24" name="duration_months" value="${esc(p.duration_months)}"></div>
      <div class="field"><label>${tr('Education')}</label><input name="education" value="${esc(p.education)}"></div>
      <div class="field"><label>${tr('Intro video URL')}</label><input name="video_url" value="${esc(p.video_url)}"></div></div>
      <div class="row"><label class="check"><input type="checkbox" name="drivers_license" ${p.drivers_license ? 'checked' : ''}> ${tr("Driver's license")}</label>
        <label class="check"><input type="checkbox" name="non_smoker" ${p.non_smoker !== 0 ? 'checked' : ''}> ${tr('Non-smoker')}</label>
        <label class="check"><input type="checkbox" name="ok_with_pets" ${p.ok_with_pets !== 0 ? 'checked' : ''}> ${tr('OK with pets')}</label></div>
      <h3 style="margin-top:16px">${tr('Languages')}</h3><div id="langs"></div><button type="button" class="btn ghost sm" id="addLang">+ ${tr('Add language')}</button>
      <h3 style="margin-top:16px">${tr('Certificates')}</h3><p class="muted small">${tr('Add the certificates you have. Send us a photo of one and we check it, so families see a ✔ next to it. We delete the photo once we have checked it.')}</p>
      <div class="cert-list">${Object.entries(CERTS).map(([k, [i, l, ex]]) => { const c = (p.certificates || []).find((x) => x.kind === k);
        return `<div class="cert-row"><label class="check"><input type="checkbox" class="cert-on" data-kind="${k}" ${c ? 'checked' : ''}> ${i} ${tr(l)}</label>
          <input class="cert-detail" data-kind="${k}" maxlength="80" placeholder="${tr(ex)}" value="${esc(c?.detail)}">
          ${c ? `<div class="cert-proof small" data-proof="${k}"></div>` : ''}</div>`; }).join('')}</div>
      <h3 style="margin-top:16px">${tr('Experience with')}</h3>${chipSet('age_groups', AGE_GROUPS, p.age_groups)}
      <h3 style="margin-top:16px">${tr('Skills')}</h3>${chipSet('skills', SKILLS, p.skills)}
      <h3 style="margin-top:16px">${tr("Countries I'd like to go to")}</h3><p class="muted small">${tr("Leave empty if you're open to anywhere.")}</p>
      ${chipSet('preferred_countries', Object.fromEntries(PROGRAM_CODES.map((c) => [c, cname(c)])), p.preferred_countries)}
      <h3 style="margin-top:16px">${tr('Words that describe me')}</h3>${chipSet('traits', TRAITS, p.traits)}
      <h3 style="margin-top:16px">${tr('Hobbies')}</h3>${chipSet('hobbies', Object.fromEntries(Object.entries(HOBBIES).map(([k, [i, l]]) => [k, `${i} ${tr(l)}`])), p.hobbies)}
      <div class="field" style="margin-top:16px"><label>${tr('My goal as an au pair')}</label><textarea name="goal" maxlength="400" placeholder="${tr('For example: improve my English and see more of the world.')}">${esc(p.goal)}</textarea></div>
      <div class="field"><label>${tr('My ideal host family')}</label><textarea name="ideal_family" maxlength="400" placeholder="${tr('For example: a warm family with young children who likes the outdoors.')}">${esc(p.ideal_family)}</textarea></div></div>`
    : `<div class="card"><h2>${tr('Family details')}</h2><div class="form-grid">
      <div class="field"><label>${tr("Children's ages (comma separated)")}</label><input name="children" value="${esc((p.children || []).map((c) => c.age).join(', '))}" placeholder="${tr('e.g. 2, 6')}"></div>
      <div class="field"><label>${tr('Start date')}</label><input type="date" name="start_date" value="${esc(p.start_date)}"></div>
      <div class="field"><label>${tr('Stay length (months)')}</label><input type="number" min="1" max="24" name="duration_months" value="${esc(p.duration_months)}"></div>
      <div class="field"><label>${tr('Hours per week')}</label><input type="number" min="1" max="60" name="weekly_hours" value="${esc(p.weekly_hours)}"></div>
      <div class="field"><label>${tr('Pocket money per month (local currency)')}</label><input type="number" min="0" name="pocket_money" value="${esc(p.pocket_money)}"></div></div>
      <div class="row"><label class="check"><input type="checkbox" name="needs_driver" ${p.needs_driver ? 'checked' : ''}> ${tr('We need a driver')}</label>
        <label class="check"><input type="checkbox" name="has_pets" ${p.has_pets ? 'checked' : ''}> ${tr('We have pets')}</label>
        <label class="check"><input type="checkbox" name="smoking_household" ${p.smoking_household ? 'checked' : ''}> ${tr('Someone smokes at home')}</label>
        <label class="check"><input type="checkbox" name="private_room" ${p.private_room !== 0 ? 'checked' : ''}> ${tr('Private room for the au pair')}</label></div>
      <h3 style="margin-top:16px">${tr('Languages spoken at home')}</h3>${chipSet('languages', LANGS, p.languages)}
      <h3 style="margin-top:16px">${tr('Au pair must speak')}</h3>${chipSet('required_languages', LANGS, p.required_languages)}
      <div id="programHint" style="margin-top:16px"></div></div>`}
  <div id="err"></div><button class="btn">${tr('Save profile')}</button></form>
  ${isAp ? '<div class="card" id="refs"></div>' : ''}
  <div class="card spread profile-foot"><a href="#/notifications">🔔 ${tr('Notifications')}</a><a class="btn ghost sm" href="#/logout">${tr('Sign out')}</a></div>`);

  renderPhotoGrid(u.photos || []);
  fillGuideFull();
  if (isAp) renderProofs(p.certificates || []);
  if (isAp) renderReferences();
  document.querySelectorAll('.chip-toggle').forEach((b) => { b.onclick = () => b.classList.toggle('on'); });
  if (isAp) {
    const $langs = document.getElementById('langs');
    const addLang = (l = { code: '', level: 'B2' }) => {
      const row = document.createElement('div');
      row.className = 'row lang-row'; row.style.marginBottom = '8px';
      row.innerHTML = `<select class="lc" style="max-width:220px">${options(LANGS, l.code, tr('Language…'))}</select>
        <select class="ll" style="max-width:120px">${LEVELS.map((v) => `<option value="${v}" ${v === l.level ? 'selected' : ''}>${v === 'native' ? tr('native') : v}</option>`).join('')}</select>
        <button type="button" class="btn ghost sm">${tr('Remove')}</button>`;
      row.querySelector('button').onclick = () => row.remove();
      $langs.appendChild(row);
    };
    (p.languages?.length ? p.languages : [undefined]).forEach((l) => addLang(l));
    document.getElementById('addLang').onclick = () => addLang();
  } else if (u.country) {
    api(`/programs/${u.country}`).then((pr) => {
      const rules = pr.min_pocket_money
        ? tr('{country} rules: au pairs aged {min}-{max}, up to {hours} h/week, at least {money} {currency}/month pocket money.', { country: esc(country(pr.code)), min: pr.min_age, max: pr.max_age, hours: pr.max_weekly_hours, money: pr.min_pocket_money, currency: pr.currency })
        : tr('{country} rules: au pairs aged {min}-{max}, up to {hours} h/week.', { country: esc(country(pr.code)), min: pr.min_age, max: pr.max_age, hours: pr.max_weekly_hours });
      document.getElementById('programHint').innerHTML = (pr.status_note ? `<div class="alert ${pr.status === 'closed' ? 'error' : 'warning'} small">${esc(pr.status_note)}</div>` : '') + `<div class="alert info small">${rules} <a href="#/programs/${pr.code}">${tr('Full program guide')}</a></div>`;
    }).catch(() => {});
  }

  // Preview saves first, so it shows the profile exactly as it is after any edits.
  let previewAfter = false;
  document.getElementById('preview').onclick = () => { previewAfter = true; document.getElementById('f').requestSubmit(); };
  document.getElementById('f').onsubmit = async (e) => {
    e.preventDefault();
    const f = e.target; const v = formData(f);
    const chips = (name) => [...document.querySelectorAll(`[data-chipset="${name}"] .on`)].map((b) => b.dataset.v);
    const num = (x) => (x === '' || x == null ? null : Number(x));
    const profile = { bio: v.bio, visible: f.visible.checked };
    if (isAp) Object.assign(profile, {
      birth_date: v.birth_date || null, nationality: v.nationality || null, childcare_years: num(v.childcare_years) ?? 0,
      available_from: v.available_from || null, duration_months: num(v.duration_months), education: v.education, video_url: v.video_url,
      drivers_license: f.drivers_license.checked, non_smoker: f.non_smoker.checked, ok_with_pets: f.ok_with_pets.checked,
      languages: [...document.querySelectorAll('.lang-row')].map((r) => ({ code: r.querySelector('.lc').value, level: r.querySelector('.ll').value })).filter((l) => l.code),
      age_groups: chips('age_groups'), skills: chips('skills'), preferred_countries: chips('preferred_countries'),
      traits: chips('traits'), hobbies: chips('hobbies'), goal: v.goal, ideal_family: v.ideal_family,
      certificates: [...document.querySelectorAll('.cert-on:checked')].map((b) => ({ kind: b.dataset.kind, detail: document.querySelector(`.cert-detail[data-kind="${b.dataset.kind}"]`).value || null })),
    });
    else Object.assign(profile, {
      children: v.children.split(',').map((s) => s.trim()).filter((s) => s !== '' && !Number.isNaN(Number(s))).map((a) => ({ age: Number(a) })),
      start_date: v.start_date || null, duration_months: num(v.duration_months), weekly_hours: num(v.weekly_hours), pocket_money: num(v.pocket_money),
      needs_driver: f.needs_driver.checked, has_pets: f.has_pets.checked, smoking_household: f.smoking_household.checked, private_room: f.private_room.checked,
      languages: chips('languages'), required_languages: chips('required_languages'),
    });
    try {
      await api('/me', { method: 'PUT', body: { name: v.name, country: v.country, city: v.city, profile } });
      if (previewAfter) return go(`#/u/${u.id}`);
      toast(tr('Profile saved')); views.profile();
    } catch (err) { previewAfter = false; document.getElementById('err').innerHTML = `<div class="alert error">${esc(err.message)}</div>`; }
  };
};
function renderPhotoGrid(photos) {
  const $g = document.getElementById('photoGrid'); if (!$g) return;
  $g.innerHTML = Array.from({ length: 6 }, (_, i) => (photos[i]
    ? `<div class="photo-slot"><img src="${esc(photos[i])}" alt="">${i === 0 ? `<span class="main-tag">${tr('Main')}</span>` : `<button type="button" class="slot-btn main" data-main="${i}" title="${tr('Make main photo')}">★</button>`}
       <button type="button" class="slot-btn del" data-del="${i}" title="${tr('Remove')}">✕</button></div>`
    : `<label class="photo-slot empty">${i === photos.length ? `<span>＋<br><small>${tr('Add photo')}</small></span><input type="file" accept="image/jpeg,image/png,image/webp" hidden>` : ''}</label>`)).join('');
  const save = async (list) => { const r = await api('/me/photos', { method: 'PUT', body: { photos: list } }); me.user.photos = r.photos; renderPhotoGrid(r.photos); };
  $g.querySelectorAll('[data-del]').forEach((b) => { b.onclick = () => confirm(tr('Remove this photo?')) && save(photos.filter((_, j) => j !== Number(b.dataset.del))); });
  $g.querySelectorAll('[data-main]').forEach((b) => { b.onclick = () => { const i = Number(b.dataset.main); save([photos[i], ...photos.filter((_, j) => j !== i)]); }; });
  const input = $g.querySelector('input[type=file]');
  if (input) input.onchange = async () => {
    const file = input.files[0]; if (!file) return;
    const slot = input.closest('.photo-slot'); slot.innerHTML = `<span>${tr('Uploading…')}</span>`;
    try {
      const body = { data_url: await resizeImage(file) };
      const r = await api('/me/photos', { method: 'POST', body }).catch((e) => {
        // The photo shows children: post it only once the member confirms they have permission.
        if (e.data?.code !== 'child_permission' || !confirm(tr("This photo shows children. Are you their parent or guardian, or do you have their parents' permission to post it?"))) throw e;
        return api('/me/photos', { method: 'POST', body: { ...body, child_permission: true } });
      });
      me.user.photos = r.photos; renderPhotoGrid(r.photos); toast(tr('Photo added'));
    } catch (e) { toast(e.message); renderPhotoGrid(photos); }
  };
}

/** Downscale to at most 1200px on the long side and re-encode as JPEG, so uploads stay small. */
function resizeImage(file, max = 1200) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const k = Math.min(1, max / Math.max(img.width, img.height));
      const c = document.createElement('canvas');
      c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(img.src);
      resolve(c.toDataURL('image/jpeg', 0.85));
    };
    img.onerror = () => reject(new Error(tr('That file is not an image we can read.')));
    img.src = URL.createObjectURL(file);
  });
}

let PROGRAM_CODES = ['US', 'DE', 'FR', 'NL', 'DK', 'NO', 'SE', 'ES', 'CH', 'GB', 'IE', 'AU', 'CA', 'BE'];

// ---------- requests ----------
function requestRow(r) {
  const incoming = r.to_user === me.user.id;
  const other = incoming ? { id: r.from_user, name: r.from_name, photo_url: r.from_photo, country: r.from_country } : { id: r.to_user, name: r.to_name, photo_url: r.to_photo, country: r.to_country };
  const statusChip = { pending: `<span class="chip warn">${tr('Pending')}</span>`, accepted: `<span class="chip ok">${tr('Matched')}</span>`, declined: `<span class="chip">${tr('Declined')}</span>`, withdrawn: `<span class="chip">${tr('Withdrawn')}</span>` }[r.status];
  return `<div class="row" style="border-top:1px solid var(--line);padding:12px 0;align-items:flex-start">${avatar(other, 'sm')}
    <div style="flex:1"><div class="spread"><a href="#/u/${other.id}"><strong>${esc(other.name)}</strong></a> ${statusChip}</div>
      <div class="muted small">${cname(other.country)} · ${fmtDate(r.created_at)}</div>
      ${r.message ? `<p class="small" style="margin:4px 0;white-space:pre-wrap">${esc(r.message)}</p>` : ''}
      <div class="row">${r.status === 'pending' && incoming ? `<button class="btn sm" data-act="accept" data-id="${r.id}">${tr('Accept')}</button><button class="btn ghost sm" data-act="decline" data-id="${r.id}">${tr('Decline')}</button>` : ''}
        ${r.status === 'pending' && !incoming ? `<button class="btn ghost sm" data-act="withdraw" data-id="${r.id}">${tr('Withdraw')}</button>` : ''}
        ${r.status === 'accepted' ? `<button class="btn ghost sm" data-chat="${other.id}">${tr('Message')}</button>` : ''}</div></div></div>`;
}
function bindRequestActions(reload) {
  document.querySelectorAll('[data-act]').forEach((b) => { b.onclick = async () => {
    try { await api(`/requests/${b.dataset.id}/respond`, { method: 'POST', body: { action: b.dataset.act } }); toast({ accept: tr('Request accepted'), decline: tr('Request declined'), withdraw: tr('Request withdrawn') }[b.dataset.act]); await refreshMe(); reload(); } catch (e) { toast(e.message); }
  }; });
  document.querySelectorAll('[data-chat]').forEach((b) => { b.onclick = async () => {
    const c = await api('/conversations', { method: 'POST', body: { user_id: Number(b.dataset.chat) } }); go(`#/messages/${c.id}`);
  }; });
}
views.requests = async () => {
  const { incoming, outgoing } = await api('/requests');
  render(`<h1>${tr('Match requests')}</h1><div class="cols-2">
    <div class="card"><h2>${tr('Received')}</h2>${incoming.map(requestRow).join('') || `<div class="empty">${tr('Nothing yet.')}</div>`}</div>
    <div class="card"><h2>${tr('Sent')}</h2>${outgoing.map(requestRow).join('') || `<div class="empty">${tr("You haven't sent any requests.")} <a href="#/search">${tr('Start searching')}</a></div>`}</div></div>`);
  bindRequestActions(views.requests);
};

// ---------- messages ----------
views.messages = async ([convId]) => {
  const { conversations } = await api('/conversations');
  const active = convId ? Number(convId) : conversations[0]?.id;
  render(`<h1>${tr('Messages')}</h1><div class="card chat"><div class="chat-list">${conversations.map((c) => `<a href="#/messages/${c.id}" class="${c.id === active ? 'active' : ''}">
      ${avatar(c.other, 'sm')}<div style="min-width:0;flex:1"><div class="spread"><strong>${esc(c.other.name)}</strong>${c.unread ? `<span class="badge">${c.unread}</span>` : ''}</div>
      <div class="muted small" style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(c.last_body || tr('No messages yet'))}</div></div></a>`).join('')
    || `<div class="empty">${tr('Conversations open when you match with someone.')}</div>`}</div>
    <div class="chat-main" id="chat">${active ? '' : `<div class="empty">${tr('Pick a conversation.')}</div>`}</div></div>`);
  if (!active) return;
  const data = await api(`/conversations/${active}/messages`);
  const $chat = document.getElementById('chat');
  $chat.innerHTML = `<div class="chat-head spread"><a href="#/u/${data.other.id}"><strong>${esc(data.other.name)}</strong></a>
      <span class="muted small">${cname(data.other.country)} <button class="btn sm" id="startCall" title="${tr('The call opens in a new tab. PairMundo does not record calls.')}">📹 ${tr('Video call')}</button> <button class="btn ghost sm" id="reportBlock">⚑ ${tr('Report and block')}</button></span></div>
    <div class="chat-msgs" id="msgs"></div>
    <form class="chat-form" id="send"><textarea name="body" placeholder="${tr('Write a message… (Enter to send)')}" required></textarea><button class="btn">${tr('Send')}</button></form>`;
  const $msgs = document.getElementById('msgs');
  let lastId = 0;
  const add = (list) => {
    if (list.length) document.getElementById('chatHint')?.remove();
    for (const m of list) {
      const mine = m.sender_id === me.user.id;
      $msgs.insertAdjacentHTML('beforeend', m.is_call
        ? `<div class="msg call ${mine ? 'mine' : ''}"><strong>📹 ${mine ? tr('You started a video call') : tr('{name} started a video call', { name: esc(data.other.name) })}</strong>
          <div>${m.call_open ? `<button class="btn sm" data-join="${m.id}">${tr('Join call')}</button>` : `<span class="muted small">${tr('Call ended')}</span>`}</div><time>${fmtTime(m.created_at)}</time></div>`
        : `<div class="msg ${mine ? 'mine' : ''}">${esc(m.body)}<time>${fmtTime(m.created_at)}</time></div>`);
      lastId = Math.max(lastId, m.id);
    }
    $msgs.scrollTop = $msgs.scrollHeight;
  };
  add(data.messages);
  if (!data.messages.length) $msgs.innerHTML = `<div class="empty small" id="chatHint">👋 ${tr('Say hi to {name}! Ask about daily routines, hobbies and what they hope for from the year. When it feels right, tap 📹 Video call above.', { name: esc(firstName(data.other.name)) })}</div>`;
  const form = document.getElementById('send');
  form.body.onkeydown = (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); form.requestSubmit(); } };
  form.onsubmit = async (e) => {
    e.preventDefault();
    const body = form.body.value.trim(); if (!body) return;
    form.body.value = '';
    try {
      const m = await api(`/conversations/${active}/messages`, { method: 'POST', body: { body } });
      if (m.id > lastId) add([m]);
    } catch (err) { form.body.value = body; if (err.data?.code === 'pass_required') return go('#/family-pass'); if (!needsCode(err)) toast(err.message); }
  };
  // The call opens in a new tab. The tab is opened right away, before the server answers, so browsers don't block it.
  const joinCall = async (messageId, tab = window.open('', '_blank')) => {
    try {
      const { url } = await api(`/conversations/${active}/calls/${messageId}/join`, { method: 'POST' });
      if (tab) { tab.opener = null; tab.location = url; } else location.href = url;
    } catch (err) { tab?.close(); toast(err.message); }
  };
  $msgs.onclick = (e) => { const b = e.target.closest('[data-join]'); if (b) joinCall(b.dataset.join); };
  document.getElementById('startCall').onclick = async () => {
    const tab = window.open('', '_blank');
    try {
      const m = await api(`/conversations/${active}/calls`, { method: 'POST' });
      if (m.id > lastId) add([m]);
      joinCall(m.id, tab);
    } catch (err) { tab?.close(); if (err.data?.code === 'pass_required') return go('#/family-pass'); if (!needsCode(err)) toast(err.message); }
  };
  document.getElementById('reportBlock').onclick = async () => {
    const reason = prompt(tr('What happened? Our safety team reviews every report. Leave empty to just block.'));
    if (reason === null) return;
    if (await blockUser(data.other, reason.trim() || null)) go('#/matches');
  };
  // Light polling for new messages while this conversation is open.
  pollTimer = setInterval(async () => {
    if (!document.getElementById('msgs')) return;
    const { messages } = await api(`/conversations/${active}/messages?after=${lastId}`);
    add(messages);
  }, 4000);
};

// ---------- placements ----------
function placementRow(p) {
  const other = me.user.id === p.aupair_id ? p.family : p.aupair;
  const status = { proposed: 'warn', confirmed: 'ok', active: 'ok', completed: '', cancelled: '' }[p.status];
  return `<a href="#/placements/${p.id}" class="row" style="border-top:1px solid var(--line);padding:10px 0;color:inherit;text-decoration:none">
    ${avatar(other, 'sm')}<div style="flex:1"><div class="spread"><strong>${me.user.role === 'admin' ? `${esc(p.aupair.name)} ↔ ${esc(p.family.name)}` : esc(other.name)}</strong>
    <span class="chip ${status}">${statusLabel(p.status)}</span></div>
    <div class="muted small">${cname(p.country)} · ${fmtDate(p.start_date)} – ${fmtDate(p.end_date)} · ${tr('checklist {done}/{total}', { done: p.tasks_done, total: p.tasks_total })}</div></div></a>`;
}
views.placements = async ([id, sub]) => {
  if (id && sub === 'agreement') return agreementPage(id);
  if (id && sub === 'documents') return documentsPage(id);
  if (id) return placementDetail(id);
  const { placements } = await api('/placements');
  render(`<h1>${tr('Placements')}</h1><div class="card">${placements.map(placementRow).join('') || `<div class="empty"><div style="font-size:2.4rem">🧳</div>${tr("No placements yet. Once you match, propose one from the other person's profile.")}
    <p class="small">💡 ${tr("Found the one? In your chat, tap their name to open their profile, then 🧳 Propose placement. We check it against the country's au pair rules and give you both a checklist for the contract, visa, insurance and travel.")}</p>
    <a class="btn" href="#/matches">${tr('Matches')}</a></div>`}</div>`);
};

function complianceBox(c) {
  return c.issues.map((i) => `<div class="alert ${i.level}">${i.level === 'error' ? '✖' : i.level === 'warning' ? '⚠' : 'ℹ'} ${esc(i.text)}</div>`).join('')
    + (c.ok ? `<div class="alert ok">✓ ${tr('Meets the program rules on file.')}</div>` : '');
}

views['new-placement'] = async ([otherId]) => {
  const d = await api(`/users/${otherId}`);
  const famProfile = me.user.role === 'family' ? me.profile : d.profile;
  const placeCountry = me.user.role === 'family' ? me.user.country : d.user.country;
  const start = famProfile?.start_date || new Date().toISOString().slice(0, 10);
  const months = famProfile?.duration_months || 12;
  const endD = new Date(start); endD.setMonth(endD.getMonth() + months); endD.setDate(endD.getDate() - 1);
  render(`<h1>${tr('Propose a placement with {name}', { name: esc(d.user.name) })}</h1><div class="cols-2"><form class="card" id="f">
    <p class="muted">${tr('Country: {country}. Both sides confirm before it\'s final.', { country: `<strong>${cname(placeCountry)}</strong>` })}</p>
    <div class="form-grid"><div class="field"><label>${tr('Start date')}</label><input type="date" name="start_date" value="${start}" required></div>
    <div class="field"><label>${tr('End date')}</label><input type="date" name="end_date" value="${endD.toISOString().slice(0, 10)}" required></div>
    <div class="field"><label>${tr('Hours per week')}</label><input type="number" name="weekly_hours" min="1" value="${famProfile?.weekly_hours ?? 30}" required></div>
    <div class="field"><label>${tr('Pocket money per month')}</label><input type="number" name="pocket_money" min="0" value="${famProfile?.pocket_money ?? ''}" required></div></div>
    <div id="err"></div><button class="btn">${tr('Send proposal')}</button></form>
    <div class="card"><h2>${tr('Program check')}</h2><div id="comp" class="muted">${tr('Checking…')}</div></div></div>`);
  const f = document.getElementById('f');
  const body = () => ({ ...formData(f), other_user_id: Number(otherId), weekly_hours: Number(f.weekly_hours.value), pocket_money: Number(f.pocket_money.value) });
  const check = async () => {
    try {
      const c = await api('/compliance/check', { method: 'POST', body: body() });
      document.getElementById('comp').innerHTML = complianceBox(c);
      f.querySelector('button').disabled = !c.ok;
    } catch (e) { document.getElementById('comp').textContent = e.message; }
  };
  f.oninput = () => { clearTimeout(check.t); check.t = setTimeout(check, 300); };
  check();
  f.onsubmit = async (e) => {
    e.preventDefault();
    try { const r = await api('/placements', { method: 'POST', body: body() }); toast(tr('Proposal sent')); go(`#/placements/${r.id}`); }
    catch (err) {
      document.getElementById('err').innerHTML = `<div class="alert error">${esc(err.message)}</div>`;
      if (err.data?.compliance) document.getElementById('comp').innerHTML = complianceBox(err.data.compliance);
    }
  };
};

// A placement, step by step: where it is and what this person does next (server/guide.js placementJourney), and a
// pop-up whenever that changes, so after each step people see the next one.
function journeyButton(n) {
  if (!n?.cta) return '';
  return n.action ? `<button type="button" class="btn sm" data-jaction="${esc(n.action)}">${esc(n.cta)} →</button>` : `<a class="btn sm" href="${esc(n.link)}">${esc(n.cta)} →</a>`;
}
function journeyCard(j) {
  if (!j) return '';
  const cur = j.stages.find((s) => !s.done)?.key;
  return `<div class="card guide-card journey-card"><ol class="journey">${j.stages.map((s) => `<li class="${s.done ? 'done' : s.key === cur ? 'next' : ''}"><span class="guide-dot">${s.done ? '✓' : ''}</span>${esc(s.label)}</li>`).join('')}</ol>
    <div class="guide-next"><div class="muted small">${j.next.waiting ? '⏳ ' : ''}${tr('Next step')}</div><strong>${esc(j.next.title)}</strong>
      <p class="small" style="margin:4px 0 8px">${esc(j.next.text)}</p>${journeyButton(j.next)}</div></div>`;
}
function journeyPopup(id, j, onAction) {
  if (!j) return;
  const key = `pm-journey-${id}`;
  const done = j.stages.filter((s) => s.done).length;
  const now = `${done}|${j.next.key}|${j.next.title}`;
  let before = null;
  try { before = localStorage.getItem(key); localStorage.setItem(key, now); } catch { return; }
  if (before === now) return;
  const progressed = before && Number(before.split('|')[0]) < done;
  const el = document.createElement('div');
  el.className = 'tour-overlay'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true');
  el.innerHTML = `<div class="tour-box"><div class="tour-icon">${progressed ? '✓' : j.next.waiting ? '⏳' : '🧳'}</div>
    <p class="muted small" style="margin:0 0 4px">${progressed ? tr('Step done! Here is what comes next.') : tr('What happens next')}</p>
    <h2>${esc(j.next.title)}</h2><p>${esc(j.next.text)}</p>
    <div class="tour-dots">${j.stages.map((s) => `<span class="${s.done ? 'on' : ''}"></span>`).join('')}</div>
    <div class="row" style="justify-content:center">${j.next.cta ? journeyButton(j.next).replace('btn sm', 'btn') : ''}<button type="button" class="btn ghost" id="jLater">${j.next.cta ? tr('Later') : tr('OK')}</button></div></div>`;
  const close = () => el.remove();
  el.onclick = (e) => { if (e.target === el) close(); };
  el.querySelector('#jLater').onclick = close;
  el.querySelector('a.btn')?.addEventListener('click', close);
  el.querySelector('[data-jaction]')?.addEventListener('click', (e) => { close(); onAction(e.currentTarget.dataset.jaction); });
  document.body.appendChild(el);
}
async function placementDetail(id) {
  const p = await api(`/placements/${id}`);
  const isAp = me.user.id === p.aupair_id; const isAdmin = me.user.role === 'admin';
  const other = isAp ? p.family : p.aupair;
  const myConfirmed = isAp ? p.aupair_confirmed : p.family_confirmed;
  const cur = p.program?.currency || '';
  const next = { proposed: [], confirmed: ['active'], active: ['completed'] }[p.status] || [];
  const markAs = { active: tr('Mark as active'), completed: tr('Mark as completed') };
  render(`<div class="spread"><h1>${tr('Placement: {aupair} with {family}', { aupair: esc(p.aupair.name), family: esc(p.family.name) })}</h1><span class="chip ${['confirmed', 'active'].includes(p.status) ? 'ok' : p.status === 'proposed' ? 'warn' : ''}">${statusLabel(p.status)}</span></div>
  ${journeyCard(p.journey)}
  ${p.contacts_locked ? `<div class="alert">🔒 ${tr("Your placement is confirmed. Contact details unlock in a moment, as soon as the agency has finished its part. We'll let you both know.")}</div>` : ''}
  <div class="cols-2"><div>
    <div class="card"><table>
      <tr><th>${tr('Country')}</th><td>${cname(p.country)}${p.program ? ` · <a href="#/programs/${p.program.code}">${tr('program guide')}</a>` : ''}</td></tr>
      <tr><th>${tr('Visa route')}</th><td>${esc(p.program?.visa || tr('Check local rules'))}</td></tr>
      <tr><th>${tr('Dates')}</th><td>${fmtDate(p.start_date)} – ${fmtDate(p.end_date)}</td></tr>
      <tr><th>${tr('Hours / week')}</th><td>${p.weekly_hours}</td></tr><tr><th>${tr('Pocket money')}</th><td>${tr('{amount} {currency} / month', { amount: p.pocket_money, currency: cur })}</td></tr>
      <tr><th>${tr('Confirmed by')}</th><td>${p.aupair_confirmed ? '✓' : '○'} ${tr('au pair')} · ${p.family_confirmed ? '✓' : '○'} ${tr('family')}</td></tr></table>
      <div class="row" style="margin-top:12px">
        ${!isAdmin && p.status === 'proposed' && !myConfirmed ? `<button class="btn" id="confirm">${tr('Confirm placement')}</button>` : ''}
        ${!isAdmin ? next.map((s) => `<button class="btn secondary" data-status="${s}">${markAs[s] || s}</button>`).join('') : ''}
        ${['proposed', 'confirmed', 'active'].includes(p.status) ? `<button class="btn ghost" data-status="cancelled">${tr('Cancel')}</button>` : ''}
        ${!isAdmin ? `<a class="btn ghost" href="#/u/${other.id}">${tr('View {name}', { name: esc(other.name) })}</a>` : ''}</div>
      ${p.rematch && ['proposed', 'confirmed', 'active'].includes(p.status) ? `<p class="small muted" style="margin:12px 0 0">🔁 ${p.rematch.covered ? tr('Your Rematch Guarantee covers this placement.')
        : `<a href="#/family-pass">${tr('Add the Rematch Guarantee')}</a> ${tr('in case your au pair leaves early.')}`}</p>` : ''}
      ${p.rematch?.claimed ? `<p class="small muted" style="margin:12px 0 0">🔁 ${tr('Your Rematch Guarantee gave you free days of the Family Pass to find your next au pair.')}</p>` : ''}</div>
    ${p.agreement ? `<div class="card"><h2>${tr('Au pair agreement')}</h2>
      <p class="muted small">${tr('PairMundo wrote it from your placement and the country rules. Read it, change what you need and sign it together.')}</p>
      <div>${p.agreement.aupair_signed_at ? '✓' : '○'} ${tr('au pair')} · ${p.agreement.family_signed_at ? '✓' : '○'} ${tr('family')}</div>
      <a class="btn ${p.agreement.aupair_signed_at && p.agreement.family_signed_at ? 'ghost' : ''}" style="margin-top:10px" href="#/placements/${p.id}/agreement">${tr('Open the agreement')}</a></div>` : ''}
    ${p.documents ? `<div class="card"><h2>${tr('Visa documents')}</h2>
      <p class="muted small">${tr('What the host family hands in for the visa, with an invitation letter PairMundo writes for you.')}</p>
      <div>${tr('{done} of {total} ready', { done: p.documents.done, total: p.documents.total })}</div>
      <a class="btn ${p.documents.done === p.documents.total ? 'ghost' : 'secondary'}" style="margin-top:10px" href="#/placements/${p.id}/documents">${tr('Open the visa documents')}</a></div>` : ''}
    <div class="card"><h2>${tr('Program check')}</h2>${complianceBox(p.compliance)}</div>
  </div><div>
    <div class="card" id="checklist"><h2>${tr('Checklist')}</h2><div class="muted small">${tr('{done} of {total} done', { done: p.tasks.filter((t) => t.done).length, total: p.tasks.length })}</div>
      ${p.tasks.map((t) => `<label class="task ${t.done ? 'done' : ''}"><input type="checkbox" data-task="${t.id}" ${t.done ? 'checked' : ''} ${isAdmin ? 'disabled' : ''}>
        <span class="t" style="flex:1">${esc(tr(t.title))}${t.link ? ` <a class="small" href="${esc(t.link)}" target="_blank" rel="noopener">${tr('Official site')} ↗</a>` : ''}
          ${(t.offers || []).map((o) => o.referral && !isAdmin ? referButton(o, p.id)
            : `<span class="small partner-offer">${tr('Partner offer')}: <a href="/api/partner-offers/${o.id}/go" target="_blank" rel="noopener sponsored">${esc(o.name)} ↗</a>${o.blurb ? ` · ${esc(o.blurb)}` : ''}</span>`).join('')}
          ${(t.offers || []).length ? `<span class="muted small partner-offer"><a href="#/partners">${tr('We may earn a fee if you buy through a partner link.')}</a></span>` : ''}</span><span class="chip">${t.owner === 'both' ? tr('Both') : t.owner === 'aupair' ? tr('Au pair') : tr('Family')}</span>
        <span class="muted small" style="min-width:90px;text-align:right">${fmtDate(t.due_date)}</span></label>`).join('')}</div>
    ${p.can_review ? `<form class="card" id="review"><h2>${tr('Review {name}', { name: esc(other.name) })}</h2>
      <p class="muted small">${tr('Your review stays hidden until {name} reviews you too, or 14 days after the placement ends.', { name: esc(other.name) })}</p>
      <p class="small">${tr('Rate each part of the stay. Your overall score is the average.')}</p>
      <div class="form-grid">${p.review_criteria.map((c) => `<div class="field"><label>${CRIT_LABEL[c] ? tr(CRIT_LABEL[c]) : c}</label>
        ${CRIT_HINT[c] ? `<div class="muted small">${tr(CRIT_HINT[c])}</div>` : ''}${starInput(c)}</div>`).join('')}</div>
      <div class="review-score" id="review-score"></div>
      <div class="field"><label>${tr('Your experience')}</label><textarea name="comment" required placeholder="${tr('What went well? What should others know?')}"></textarea></div>
      <div id="err"></div><button class="btn">${tr('Submit review')}</button></form>`
    : p.my_review ? `<div class="card"><h2>${tr('Your review')}</h2>${stars(p.my_review.score ?? p.my_review.overall)}${ratingBreakdown({ count: 1, criteria: p.my_review.criteria })}<p style="white-space:pre-wrap">${esc(p.my_review.comment)}</p></div>` : ''}
  </div></div>`);
  const reload = () => placementDetail(id);
  const doConfirm = async () => { await api(`/placements/${id}/confirm`, { method: 'POST' }); toast(tr('Confirmed')); reload(); };
  const c = document.getElementById('confirm');
  if (c) c.onclick = doConfirm;
  // The next-step card's button does the step itself where it can.
  const jumpTo = (el) => { el?.scrollIntoView({ behavior: 'smooth', block: 'start' }); el?.classList.add('flash'); setTimeout(() => el?.classList.remove('flash'), 1600); };
  const journeyAction = async (action) => {
    try {
      if (action === 'confirm') return doConfirm();
      if (action === 'checklist') return jumpTo(document.getElementById('checklist'));
      if (action === 'review') return jumpTo(document.getElementById('review'));
      if (action === 'active' || action === 'completed') { await api(`/placements/${id}/status`, { method: 'POST', body: { status: action } }); return reload(); }
    } catch (e) { toast(e.message); }
  };
  document.querySelectorAll('[data-jaction]').forEach((b) => { b.onclick = () => { document.querySelector('.tour-overlay')?.remove(); journeyAction(b.dataset.jaction); }; });
  journeyPopup(id, p.journey, journeyAction);
  document.querySelectorAll('[data-status]').forEach((b) => { b.onclick = async () => {
    if (b.dataset.status === 'cancelled' && !confirm(tr('Cancel this placement?'))) return;
    try { await api(`/placements/${id}/status`, { method: 'POST', body: { status: b.dataset.status } }); reload(); } catch (e) { toast(e.message); }
  }; });
  document.querySelectorAll('[data-task]').forEach((cb) => { cb.onchange = async () => {
    await api(`/placements/${id}/tasks/${cb.dataset.task}`, { method: 'PATCH', body: { done: cb.checked } });
    cb.closest('.task').classList.toggle('done', cb.checked);
  }; });
  const rf = document.getElementById('review');
  const val = (n) => Number(rf.querySelector(`[data-stars="${n}"]`).dataset.value) || undefined;
  const showScore = () => {
    const rated = p.review_criteria.map(val).filter(Boolean);
    const score = factorScore(rated);
    document.getElementById('review-score').innerHTML = score == null ? ''
      : `${tr('Overall score')}: ${stars(score)} <span class="muted small">${tr('{done} of {total} rated', { done: rated.length, total: p.review_criteria.length })}</span>`;
  };
  bindStarInputs(rf ? showScore : null);
  bindReferrals(id);
  if (rf) rf.onsubmit = async (e) => {
    e.preventDefault();
    const missing = p.review_criteria.filter((k) => !val(k));
    if (missing.length) {
      document.getElementById('err').innerHTML = `<div class="alert error">${esc(tr('Please rate: {list}', { list: missing.map((k) => tr(CRIT_LABEL[k] || k)).join(', ') }))}</div>`;
      return;
    }
    try {
      await api(`/placements/${id}/review`, { method: 'POST', body: { comment: rf.comment.value,
        criteria: Object.fromEntries(p.review_criteria.map((k) => [k, val(k)])) } });
      toast(tr('Thanks for your review!')); reload();
    } catch (err) { document.getElementById('err').innerHTML = `<div class="alert error">${esc(err.message)}</div>`; }
  };
}
// ---------- visa help ----------
// The server works out what the visa takes (visaRoute in programs.js); this shows it, with the viewer's own steps.
function visaCard(v) {
  if (!v) return '';
  const where = country(v.country);
  const mine = me.user.role === 'family' ? ['family', 'both'] : ['aupair', 'both'];
  const steps = (v.steps || []).filter((x) => mine.includes(x.owner));
  const head = {
    none: `<div class="alert ok">✓ ${tr('No visa needed: free movement applies.')}</div>`,
    unknown: `<div class="muted small">${tr("The au pair hasn't added a nationality yet, so we can't show the visa steps.")}</div>`,
    closed: `<div class="alert error">✖ ${tr('There is no au pair visa route into {country} for this nationality right now.', { country: where })}</div>`,
    paused: `<div class="alert warning">⚠ ${tr("{country}'s au pair visas are currently stalled", { country: where })}</div>`,
  }[v.kind] || `<div class="alert info">🛂 ${tr('A visa is needed. Allow about {weeks} weeks for the paperwork.', { weeks: v.weeks })}</div>`;
  return `<div class="card"><h3>${tr('Visa')}</h3>${head}
    ${v.apply_by && v.kind !== 'paused' ? `<div class="small"><strong>${tr('Start the paperwork by {date}.', { date: fmtDate(v.apply_by) })}</strong>
      ${v.apply_by < new Date().toISOString().slice(0, 10) ? `<span style="color:var(--warn)">${tr('That date has passed, so this start date may be too soon.')}</span>` : ''}</div>` : ''}
    ${v.weeks ? `<div class="small muted">${tr('Visa route')}: ${esc(v.visa)}</div>` : ''}
    ${v.kind === 'sponsor' ? `<p class="small">${tr('{country} grants this visa only through a sponsor agency.', { country: where })}</p>${(v.agencies || []).map((a) => referButton(a)).join('')}` : ''}
    ${steps.length ? `<h4 style="margin:12px 0 4px">${tr('Your steps')}</h4><ol class="small" style="margin:0;padding-left:20px">${steps.map((x) => `<li>${esc(tr(x.title))}</li>`).join('')}</ol>` : ''}
    ${v.kind !== 'unknown' ? `<p class="muted small" style="margin-bottom:0">${tr('A guide only: check the official site before you apply.')}${v.official_source ? ` <a href="${esc(v.official_source)}" target="_blank" rel="noopener">${tr('Official site')} ↗</a>` : ''}</p>` : ''}</div>`;
}
const referButton = (o, placementId) => `<span class="partner-offer small"><button type="button" class="btn sm secondary" data-refer="${o.id}" data-name="${esc(o.name)}" ${placementId ? `data-placement="${placementId}"` : ''}>${tr('Get help from {name}', { name: esc(o.name) })}</button>${o.blurb ? ` <span class="muted">${esc(o.blurb)}</span>` : ''}</span>`;
/** "Get help from a partner agency": asks before sharing, then sends the person's details to the agency. */
function bindReferrals() {
  document.querySelectorAll('[data-refer]').forEach((b) => { b.onclick = async () => {
    const name = b.dataset.name;
    if (!confirm(tr('{name} will get your name, email and country so they can help you with the visa. Share your details?', { name }))) return;
    try {
      const r = await api(`/partner-offers/${b.dataset.refer}/refer`, { method: 'POST', body: { consent: true, placement_id: Number(b.dataset.placement) || undefined } });
      b.outerHTML = `<span class="alert ok small" style="display:block">✓ ${tr('Sent to {name}. They will contact you by email. Your referral code is {code}.', { name: esc(r.agency), code: esc(r.code) })}</span>`;
    } catch (e) { toast(e.message); }
  }; });
}

async function documentsPage(id) {
  const d = await api(`/placements/${id}/documents`);
  const madeLink = (x) => (x.made === 'agreement' ? ` <a class="small" href="#/placements/${id}/agreement">${tr('Open the agreement')}</a>`
    : x.made === 'letter' ? ` <a class="small" href="#letter" onclick="document.getElementById('letter').scrollIntoView();return false">${tr('See the letter')}</a>` : '');
  render(`<p class="no-print"><a href="#/placements/${id}">← ${tr('Back to the placement')}</a></p>
  <div class="cols-2"><div>
    <article class="card agreement" id="letter"><h1>${tr('Invitation letter')}</h1>
      ${d.letter.map((x) => `<p>${clause(x)}</p>`).join('')}
      <div class="sigs"><div class="sig"><div class="muted small">${tr('Host family')}</div><div>${esc(d.family_name)}</div></div>
        <div class="sig"><div class="muted small">${tr('Place and date')}</div></div></div>
    </article>
    <p class="no-print"><button class="btn ghost" id="print">🖨️ ${tr('Print or save as PDF')}</button></p>
  </div><div class="no-print">
    <div class="card"><h2>${tr('Visa documents')}</h2>
      <p class="muted small">${tr('What the host family usually hands in. Each country asks for its own, so check the official site too.')}</p>
      ${d.documents.map((x) => `<label class="task ${x.done ? 'done' : ''}"><input type="checkbox" data-doc="${x.key}" ${x.done ? 'checked' : ''} ${d.editable ? '' : 'disabled'}>
        <span class="t" style="flex:1">${esc(tr(x.title))}${x.made ? ` <span class="chip ok">${tr('PairMundo writes this')}</span>` : ''}${madeLink(x)}</span></label>`).join('')}</div>
    ${d.editable ? `<form class="card" id="addr"><h2>${tr('Your address for the letter')}</h2>
      <div class="field"><input name="address" maxlength="300" value="${esc(d.address)}" placeholder="${tr('Street, postcode and city')}"></div>
      <button class="btn secondary">${tr('Save address')}</button></form>` : ''}
    ${visaCard(d.route)}
  </div></div>`);
  document.getElementById('print').onclick = () => window.print();
  bindReferrals();
  document.querySelectorAll('[data-doc]').forEach((cb) => { cb.onchange = async () => {
    try {
      const r = await api(`/placements/${id}/documents`, { method: 'PUT', body: { doc: cb.dataset.doc, done: cb.checked } }); cb.closest('.task').classList.toggle('done', cb.checked);
      if (cb.checked && r.documents.every((x) => x.done)) { toast(tr('All documents ready')); setTimeout(() => go(`#/placements/${id}`), 900); }
    }
    catch (e) { toast(e.message); cb.checked = !cb.checked; }
  }; });
  const af = document.getElementById('addr');
  if (af) af.onsubmit = async (e) => {
    e.preventDefault();
    try { await api(`/placements/${id}/documents`, { method: 'PUT', body: { address: af.address.value } }); toast(tr('Saved')); documentsPage(id); } catch (err) { toast(err.message); }
  };
}

// ---------- au pair agreement ----------
// The server writes the agreement as [English sentence, values] pairs; each is translated here.
const clause = ([text, vars]) => tr(text, Object.fromEntries(Object.entries(vars || {}).map(([k, v]) => [k, esc(['start', 'end'].includes(k) ? fmtDate(v) : v)])));
async function agreementPage(id) {
  const a = await api(`/placements/${id}/agreement`);
  const sig = (side, label) => `<div class="sig"><div class="muted small">${label}</div>${a.signatures[side]
    ? `<div class="sig-name">${esc(a.signatures[side].name)}</div><div class="muted small">${tr('Signed {date}', { date: fmtDate(a.signatures[side].at) })}</div>`
    : `<div class="muted">${tr('Not signed yet')}</div>`}</div>`;
  const tm = a.terms;
  const canSign = a.editable && a.my_side && !a.signatures[a.my_side];
  render(`<p class="no-print"><a href="#/placements/${id}">← ${tr('Back to the placement')}</a></p>
  <div class="cols-2"><div>
    <article class="card agreement"><h1>${tr('Au pair agreement')}</h1>
      ${a.sections.map((s) => `<h3>${clause(s.title)}</h3>${s.text ? `<p style="white-space:pre-wrap">${esc(s.text)}</p>` : `<ul>${s.clauses.map((x) => `<li>${clause(x)}</li>`).join('')}</ul>`}`).join('')}
      <div class="sigs">${sig('family', tr('Host family'))}${sig('aupair', tr('Au pair'))}</div>
    </article>
    <p class="no-print"><button class="btn ghost" id="print">🖨️ ${tr('Print or save as PDF')}</button></p>
  </div><div class="no-print">
    ${canSign ? `<form class="card" id="sign"><h2>${tr('Sign the agreement')}</h2>
      ${a.missing.length ? `<div class="alert warning">${tr('Fill in the days off, paid holiday and notice period before signing.')}</div>` : ''}
      <p class="muted small">${tr('Type your full name. Signing means you agree to everything in this agreement.')}</p>
      <div class="field"><input name="name" required value="${esc(me.user.name)}"></div>
      <div id="sign-err"></div><button class="btn" ${a.missing.length ? 'disabled' : ''}>${tr('Sign')}</button></form>` : ''}
    ${a.editable ? `<form class="card" id="terms"><h2>${tr('Change the terms')}</h2>
      <p class="muted small">${tr('Saving new terms clears both signatures, so you both sign the new version.')}</p>
      <div class="form-grid">
        <div class="field"><label>${tr('Days off each week')}</label><input type="number" name="days_off" min="1" max="4" step="0.5" value="${tm.days_off ?? ''}"></div>
        <div class="field"><label>${tr('Weeks of paid holiday a year')}</label><input type="number" name="paid_leave_weeks" min="0" max="10" step="0.5" value="${tm.paid_leave_weeks ?? ''}"></div>
        <div class="field"><label>${tr('Notice period (weeks)')}</label><input type="number" name="notice_weeks" min="0" max="12" step="1" value="${tm.notice_weeks ?? ''}"></div></div>
      <div class="field"><label>${tr('Help with the language course')}</label><input name="language_support" maxlength="200" value="${esc(tm.language_support)}" placeholder="${tr('For example: EUR 70 a month toward the course')}"></div>
      <div class="field"><label>${tr('Daily duties')}</label><textarea name="duties" maxlength="1500" placeholder="${tr('For example: school runs, playtime after school, tidying the children’s rooms.')}">${esc(tm.duties)}</textarea></div>
      <div class="field"><label>${tr('House rules')}</label><textarea name="house_rules" maxlength="1500" placeholder="${tr('For example: guests, curfew, using the car.')}">${esc(tm.house_rules)}</textarea></div>
      <div id="terms-err"></div><button class="btn secondary">${tr('Save terms')}</button></form>` : ''}
  </div></div>`);
  document.getElementById('print').onclick = () => window.print();
  const sf = document.getElementById('sign');
  if (sf) sf.onsubmit = async (e) => {
    e.preventDefault();
    try { await api(`/placements/${id}/agreement/sign`, { method: 'POST', body: { name: sf.name.value } }); toast(tr('Signed')); go(`#/placements/${id}`); }
    catch (err) { document.getElementById('sign-err').innerHTML = `<div class="alert error">${esc(err.message)}</div>`; }
  };
  const tf = document.getElementById('terms');
  if (tf) tf.onsubmit = async (e) => {
    e.preventDefault();
    if ((a.signatures.aupair || a.signatures.family) && !confirm(tr('Saving new terms clears both signatures, so you both sign the new version.'))) return;
    try { await api(`/placements/${id}/agreement`, { method: 'PUT', body: { terms: formData(tf) } }); toast(tr('Saved')); agreementPage(id); }
    catch (err) { document.getElementById('terms-err').innerHTML = `<div class="alert error">${esc(err.message)}</div>`; }
  };
}

const starInput = (name) => `<span class="star-input" data-stars="${name}" data-value="">${[1, 2, 3, 4, 5].map((n) => `<button type="button" data-n="${n}" aria-label="${trn(n, '{n} star', '{n} stars')}">★</button>`).join('')}</span>`;
function bindStarInputs(onChange) {
  document.querySelectorAll('.star-input').forEach((g) => g.querySelectorAll('button').forEach((b) => { b.onclick = () => {
    g.dataset.value = b.dataset.n;
    g.querySelectorAll('button').forEach((x) => x.classList.toggle('on', Number(x.dataset.n) <= Number(b.dataset.n)));
    onChange?.();
  }; }));
}

// ---------- programs ----------
const statusChip = (p) => (p.status === 'closed' ? `<span class="chip warn" style="background:var(--err-soft);color:var(--err)">${p.eu_eea_only ? tr('Closed to non-EU') : tr('No au pair route')}</span>`
  : p.status === 'paused' ? `<span class="chip warn">${tr('Visas stalled')}</span>` : `<span class="chip ok">${tr('Open')}</span>`);
views.programs = async ([code]) => {
  const { programs } = await api('/programs');
  PROGRAM_CODES = programs.map((p) => p.code);
  if (code) {
    const p = programs.find((x) => x.code === code.toUpperCase());
    if (!p) return render(`<div class="empty">${tr('No program on file.')}</div>`);
    return render(`<a href="#/programs">← ${tr('All countries')}</a><h1 style="margin-top:8px">${tr('{country} au pair program', { country: cname(p.code) })} ${statusChip(p)}</h1>
      ${p.status_note ? `<div class="alert ${p.status === 'closed' ? 'error' : 'warning'}">${esc(p.status_note)}</div>` : ''}
      <div class="cols-2"><div class="card"><table>
        <tr><th>${tr('Visa / route')}</th><td>${esc(p.visa)}</td></tr><tr><th>${tr('Age')}</th><td>${p.min_age}–${p.max_age}</td></tr>
        <tr><th>${tr('Max hours')}</th><td>${p.max_daily_hours ? tr('{week} per week, {day} per day', { week: p.max_weekly_hours, day: p.max_daily_hours }) : tr('{week} per week', { week: p.max_weekly_hours })}</td></tr>
        <tr><th>${tr('Pocket money')}</th><td>${p.min_pocket_money ? `${tr('From {amount} {currency}/month.', { amount: p.min_pocket_money, currency: p.currency })} ` : ''}${esc(p.pocket_money_note)}</td></tr>
        <tr><th>${tr('Stay length')}</th><td>${tr('{min}–{max} months', { min: p.min_months, max: p.max_months })}</td></tr>
        <tr><th>${tr('Agency required')}</th><td>${p.agency_required ? tr('Yes') : tr('No')}</td></tr>
        ${p.notes ? `<tr><th>${tr('Notes')}</th><td>${esc(p.notes)}</td></tr>` : ''}</table></div>
      <div class="card"><h2>${tr('Host family obligations')}</h2><ul>${p.family_obligations.map((o) => `<li>${esc(o)}</li>`).join('')}</ul>
        <p class="small muted">${tr('Last reviewed {date}. Rules change: always confirm with the {source}.', { date: esc(p.last_reviewed), source: `<a href="${esc(p.official_source)}" target="_blank" rel="noopener">${tr('official source')}</a>` })}</p>
        ${LANG !== 'en' ? `<p class="small muted">${tr('Program details are written in English.')}</p>` : ''}</div></div>`);
  }
  render(`<h1>${tr('Country programs')}</h1><p class="muted">${tr('Indicative rules for the main au pair destinations. The app uses these to check every placement. Always confirm with the official source.')}</p>
    <div class="card table-wrap"><table><tr><th>${tr('Country')}</th><th>${tr('Status')}</th><th>${tr('Age')}</th><th>${tr('Max h/week')}</th><th>${tr('Min pocket money / month')}</th><th>${tr('Stay')}</th><th>${tr('Agency')}</th></tr>
    ${programs.map((p) => `<tr><td><a href="#/programs/${p.code}">${cname(p.code)}</a></td><td>${statusChip(p)}</td><td>${p.min_age}–${p.max_age}</td><td>${p.max_weekly_hours}</td>
      <td>${p.min_pocket_money ? `${p.min_pocket_money} ${p.currency}` : `<span class="muted">${tr('see guide')}</span>`}</td><td>${tr('{min}–{max} mo', { min: p.min_months, max: p.max_months })}</td><td>${p.agency_required ? tr('Required') : '—'}</td></tr>`).join('')}</table></div>`);
};

// ---------- partners ----------
const partnerSlotLabel = () => ({ insurance: tr('Insurance'), travel: tr('Travel'), language: tr('Language courses'), arrival: tr('Arrival: phone, bank and money transfers') });
views.partners = async () => {
  const { partners } = await api('/partners');
  const slotLabel = partnerSlotLabel();
  render(`<h1>${tr('Our partners')}</h1>
    <p class="muted">${tr('Some checklist steps show an offer from a partner, such as insurance or a language course. If you buy through a partner link, PairMundo may earn a fee. It costs you nothing extra, and we never share your details with a partner unless you ask us to.')}</p>
    <div class="card">${partners.length ? `<table>${partners.map((x) => `<tr><td><strong>${esc(x.name)}</strong></td><td>${slotLabel[x.slot] || esc(x.slot)}</td><td class="muted small">${esc(x.blurb || '')}</td></tr>`).join('')}</table>`
    : `<div class="empty">${tr('No partners yet.')}</div>`}</div>`);
};

// ---------- guides ----------
// Short training videos (in English, captions burned in) for each audience, linked from the footer, the agency menu and
// the profile page. Files live in /media/guides; chapters are seconds into the video.
const GUIDES = [
  { slug: 'agencies', icon: '🏢', title: 'For agencies', file: 'pairmundo-guide-agencies', minutes: 4,
    about: 'Your agency space, your code and link, inviting families and au pairs by email, who sees whom, and Closed Loop.',
    chapters: [[9, 'What PairMundo is'], [23, 'Your agency page'], [32, 'Your code and link'], [63, 'Inviting families and au pairs'], [85, 'Your families and introduction log'],
      [100, 'Who sees whom'], [161, 'Closed Loop'], [192, 'Your next step']] },
  { slug: 'au-pairs', icon: '🎒', title: 'For au pairs', file: 'pairmundo-guide-au-pairs', minutes: 3,
    about: 'Create your free account, build a profile host families love, verify your ID and start matching.',
    chapters: [[9, 'Create your account'], [33, 'Photos'], [52, 'About me'], [67, 'The basics and languages'], [91, 'Certificates'],
      [118, 'References from past families'], [131, 'ID check'], [154, 'Start matching']] },
  { slug: 'families', icon: '🏡', title: 'For host families', file: 'pairmundo-guide-families', minutes: 2,
    about: 'Create your free account, show your family and the au pair\'s room, make your offer and start matching.',
    chapters: [[9, 'Create your account'], [33, 'Photos'], [46, 'About our family'], [55, 'Children and your offer'], [69, 'Your home and languages'], [81, 'ID check'], [99, 'Start matching']] },
];
views.guides = async ([slug]) => {
  const mine = { agency: 'agencies', aupair: 'au-pairs', family: 'families' }[me?.user?.role];
  const g = GUIDES.find((x) => x.slug === slug) || GUIDES.find((x) => x.slug === mine) || GUIDES[0];
  const mmss = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
  render(`<div class="guides"><h1>${tr('Guides')}</h1>
    <p class="muted">${tr('Short videos that show you how to get the most out of PairMundo. The videos are in English, with captions.')}</p>
    <div class="guide-tabs" role="tablist">${GUIDES.map((x) => `<a role="tab" aria-selected="${x === g}" class="guide-tab ${x === g ? 'on' : ''}" href="#/guides/${x.slug}">
      <span class="guide-icon">${x.icon}</span><span><strong>${tr(x.title)}</strong><br><span class="muted small">${tr('{n} min', { n: x.minutes })}</span></span></a>`).join('')}</div>
    <div class="card guide-player"><video id="guideVideo" controls playsinline preload="metadata" poster="/media/guides/${g.file}.jpg">
      <source src="/media/guides/${g.file}.mp4" type="video/mp4"></video>
      <h2>${tr(g.title)}</h2><p>${tr(g.about)}</p>
      ${g.chapters.length ? `<ol class="guide-chapters">${g.chapters.map(([t, label]) => `<li><button type="button" class="link" data-t="${t}"><span class="muted">${mmss(t)}</span> ${tr(label)}</button></li>`).join('')}</ol>` : ''}
    </div></div>`);
  const v = document.getElementById('guideVideo');
  document.querySelectorAll('.guide-chapters [data-t]').forEach((b) => { b.onclick = () => { v.currentTime = Number(b.dataset.t); v.play().catch(() => {}); v.scrollIntoView({ behavior: 'smooth', block: 'center' }); }; });
};

// ---------- notifications ----------
views.notifications = async () => {
  const { notifications } = await api('/notifications');
  await api('/notifications/read', { method: 'POST' });
  refreshMe();
  render(`<h1>${tr('Notifications')}</h1><div class="card">${notifications.map((n) => `<a href="${esc(n.link || '#/')}" class="spread" style="padding:10px 0;border-top:1px solid var(--line);color:inherit">
    <span>${n.read ? '' : '🔵 '}${esc(n.text)}</span><span class="muted small">${fmtTime(n.created_at)}</span></a>`).join('') || `<div class="empty">${tr("You're all caught up.")}</div>`}</div>`);
};

// ---------- admin ----------
async function adminBackup() {
  const box = document.getElementById('backupInfo'); if (!box) return;
  const show = (b) => {
    const last = b.last ? `Last backup: ${fmtTime(b.last.at)}, ${Math.round(b.last.bytes / 1024)} KB, in <code>${esc(b.bucket)}</code> (keeps ${b.keep_days} days).` : 'No backup since the server started; the first one runs a minute after start-up, then daily.';
    box.className = '';
    box.innerHTML = b.enabled
      ? `<p class="small">${last}</p>${b.last_error ? `<div class="alert error small">Last try failed at ${fmtTime(b.last_error.at)}: ${esc(b.last_error.message)}</div>` : ''}<button class="btn sm" id="backupNow">Back up now</button>`
      : `<div class="alert warning small">${esc(b.problem)}</div>`;
    const btn = document.getElementById('backupNow');
    if (btn) btn.onclick = async () => {
      btn.disabled = true; btn.textContent = 'Backing up…';
      try { show(await api('/admin/backup', { method: 'POST' })); toast('Backup saved'); }
      catch (e) { toast(e.message); btn.disabled = false; btn.textContent = 'Back up now'; }
    };
  };
  try { show(await api('/admin/backup')); } catch (e) { box.textContent = e.message; }
}
// Turn the waitlist into profiles: each person on it without an account gets a personal link to finish the profile
// we start from their waitlist spot. Nothing goes out until the admin presses a button, and nobody is visible until
// they open their link and choose a password.
async function adminAccountInvites() {
  const box = document.getElementById('accountInvites'); if (!box) return;
  const show = (p) => {
    const r = p.invite_ready_by_role;
    box.innerHTML = `<p><strong>${p.invite_ready}</strong> people on the waitlist have no account and haven't had a link yet (${r.family} families, ${r.aupair} au pairs, ${r.unknown} who didn't say; the link asks them).
        ${p.waitlist_with_account} of ${p.waitlist} already have an account.</p>
      <p class="muted small">${p.invited} links sent, <strong>${p.finished}</strong> profiles finished, ${p.reminded} reminded, ${p.expired} links expired unused.
        Links work for ${p.link_days} days. The reminder, with a fresh link, goes to people invited at least ${p.reminder_days} days ago who haven't finished.
        Their profile is only made when they open the link and choose a password, so nobody is visible or matchable before that.</p>
      ${p.error ? `<div class="alert error small">${esc(p.error)}. Press the button again to carry on.</div>` : p.sent != null ? `<div class="alert ok small">Sent ${p.sent}.</div>` : ''}
      <div class="row"><label class="small">Send up to <input id="accountLimit" type="number" min="1" max="1000" value="100" style="width:80px"></label>
        <button class="btn sm" id="accountSend" ${p.invite_ready ? '' : 'disabled'}>Send ${p.invite_ready} links</button>
        <button class="btn secondary sm" id="accountRemind" ${p.reminder_ready ? '' : 'disabled'}>Remind ${p.reminder_ready}</button>
        <button class="btn ghost sm" id="accountTest">Email me the samples</button></div>
      <details><summary class="small">See what people get</summary>${p.samples.map((m) => `<p class="small"><strong>${esc(m.subject)}</strong></p>
        <iframe sandbox title="${esc(m.subject)}" srcdoc="${esc(m.html)}" style="width:100%;max-width:640px;height:900px;border:1px solid var(--line);border-radius:12px;background:#edf1fd"></iframe>
        <details><summary class="small">Plain-text version</summary><pre class="small" style="white-space:pre-wrap">${esc(m.text)}</pre></details>`).join('')}</details>`;
    const send = (kind) => async (e) => {
      if (kind === 'invite' && !confirm(`Email up to ${document.getElementById('accountLimit').value} people a link to finish their profile?`)) return;
      e.target.disabled = true;
      try { show(await api('/admin/account-invites/send', { method: 'POST', body: { kind, limit: Number(document.getElementById('accountLimit').value) } })); }
      catch (err) { toast(err.message); e.target.disabled = false; }
    };
    document.getElementById('accountSend').onclick = send('invite');
    document.getElementById('accountRemind').onclick = send('reminder');
    document.getElementById('accountTest').onclick = async () => {
      try { const res = await api('/admin/account-invites/test', { method: 'POST' }); toast(`Sent ${res.count} samples to ${res.to}`); } catch (err) { toast(err.message); }
    };
  };
  try { show(await api('/admin/account-invites')); } catch (e) { box.textContent = e.message; }
}
// Before launch: email waitlisted families without an account that they can make their profile on the website now,
// then a reminder a few days later. Nothing goes out until the admin presses a button.
async function adminProfileInvites() {
  const box = document.getElementById('profileInvites'); if (!box) return;
  const show = (p) => {
    box.innerHTML = `<p><strong>${p.waitlist_signed_up}</strong> of ${p.waitlist_families} waitlisted families have an account, and <strong>${p.waitlist_profiles_done}</strong> of them have a photo and bio.
        Across all families: <strong>${p.family_profiles_done}</strong> of ${p.family_accounts} profiles have a photo and bio.</p>
      <p class="muted small">${p.invited} invited and ${p.reminded} reminded so far. Families who sign up are skipped, and nobody gets the same email twice.
        The reminder goes to families invited at least ${p.reminder_days} days ago who still have no account.</p>
      ${p.error ? `<div class="alert error small">${esc(p.error)}. Press the button again to carry on.</div>` : p.sent != null ? `<div class="alert ok small">Sent ${p.sent}.</div>` : ''}
      <div class="row"><label class="small">Send up to <input id="inviteLimit" type="number" min="1" max="1000" value="100" style="width:80px"></label>
        <button class="btn sm" id="inviteSend" ${p.invite_ready ? '' : 'disabled'}>Invite ${p.invite_ready} families</button>
        <button class="btn secondary sm" id="reminderSend" ${p.reminder_ready ? '' : 'disabled'}>Remind ${p.reminder_ready} families</button>
        <button class="btn ghost sm" id="inviteTest">Email me the samples</button></div>
      <details><summary class="small">Read what families get</summary>${p.samples.map((m) => `<p class="small"><strong>${esc(m.subject)}</strong></p><pre class="small" style="white-space:pre-wrap">${esc(m.text)}</pre>`).join('')}</details>`;
    const send = (kind) => async (e) => {
      e.target.disabled = true;
      try { show(await api('/admin/profile-invites/send', { method: 'POST', body: { kind, limit: Number(document.getElementById('inviteLimit').value) } })); }
      catch (err) { toast(err.message); e.target.disabled = false; }
    };
    document.getElementById('inviteSend').onclick = send('invite');
    document.getElementById('reminderSend').onclick = send('reminder');
    document.getElementById('inviteTest').onclick = async () => {
      try { const r = await api('/admin/profile-invites/test', { method: 'POST' }); toast(`Sent ${r.count} samples to ${r.to}`); } catch (err) { toast(err.message); }
    };
  };
  try { show(await api('/admin/profile-invites')); } catch (e) { box.textContent = e.message; }
}
// Sends set up ahead of time: a list with a Cancel button for the ones still waiting.
const localTime = (iso) => new Date(iso).toLocaleString(LANG, { weekday: 'short', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
const scheduledTable = (rows, what) => (rows?.length ? `<div class="table-wrap"><table><tr><th>When (your time)</th><th>${what}</th><th>Status</th><th></th></tr>
  ${rows.map((r) => `<tr><td class="small">${esc(localTime(r.run_at))}</td><td class="small">${esc(r.kind === 'message' ? `${r.payload.subject ? `${r.payload.subject}: ` : ''}${String(r.payload.text || '').slice(0, 90)}…` : `Launch email (up to ${r.payload.limit})`)}</td>
    <td class="small">${esc(r.status)}${r.result ? `<br><span class="muted">${esc(r.result)}</span>` : ''}</td>
    <td>${r.status === 'scheduled' ? `<button class="btn ghost sm schedCancel" data-id="${r.id}">Cancel</button>` : ''}</td></tr>`).join('')}</table></div>` : '');
const wireCancel = (root, after) => root.querySelectorAll('.schedCancel').forEach((b) => { b.onclick = async () => {
  if (!confirm('Cancel this scheduled send?')) return;
  try { await api(`/admin/scheduled/${b.dataset.id}/cancel`, { method: 'POST' }); toast('Cancelled'); after(); } catch (e) { toast(e.message); }
}; });
// Launch day: email everyone that the apps are out. Nothing goes out until the admin presses Send.
async function adminLaunchEmail() {
  const box = document.getElementById('launchEmail'); if (!box) return;
  let poll = null;
  const show = (l) => {
    const b = l.breakdown;
    const job = l.job.running ? `<div class="alert info small">Sending… ${l.job.sent} sent so far in this batch.</div>`
      : l.job.error ? `<div class="alert error small">${esc(l.job.error)}. Press Send again to carry on; nobody gets it twice.</div>`
      : l.job.finished_at ? `<div class="alert ok small">Batch done: ${l.job.sent} sent.</div>` : '';
    box.innerHTML = `<p><strong>${l.sent}</strong> of ${l.total} sent, <strong>${l.remaining}</strong> still to go.</p>
      <p class="muted small">${b.families_with_account} families and ${b.aupairs_with_account} au pairs with an account, plus ${b.waitlist_families} families, ${b.waitlist_aupairs} au pairs and ${b.waitlist_other} others on the waitlist.
        Each person gets it once, in their language. Families are reminded of early free days they haven't used.</p>
      ${l.app_store_missing ? '<div class="alert warning small">There is no App Store link yet (APP_STORE_URL), so the email only links Google Play.</div>' : ''}
      ${l.too_early ? `<div class="alert warning small">Sending opens on launch day, ${esc(l.launch_date)}.</div>` : ''}
      ${job}
      <div class="row"><label class="small">Send up to <input id="launchLimit" type="number" min="1" max="5000" value="100" style="width:80px"></label>
        <button class="btn sm" id="launchSend" ${l.remaining && !l.job.running && !l.too_early ? '' : 'disabled'}>Send launch email</button>
        <button class="btn ghost sm" id="launchTest">Email me the samples</button></div>
      <p class="muted small">Resend's free plan sends 100 emails a day, so send 100 a day until it's done, or upgrade the plan first.</p>
      <div class="card" style="margin:10px 0;padding:12px"><strong class="small">⏰ Send it automatically</strong>
        <p class="muted small">Pick a time on launch day and it goes out by itself, to everyone still waiting. If the mail service stops it (a daily limit), it carries on 24 hours later until everyone has it.</p>
        <div class="row"><input id="launchAt" type="datetime-local" style="width:auto"><button class="btn sm" id="launchSchedule">Schedule launch email</button></div>
        ${scheduledTable(l.scheduled, 'What')}</div>
      <details><summary class="small">Read what people get</summary>${l.samples.map((m) => `<h3 class="small">${esc(m.label)}</h3><p class="small"><strong>${esc(m.subject)}</strong></p><pre class="small" style="white-space:pre-wrap">${esc(m.text)}</pre>`).join('')}</details>`;
    const samples = l.samples;
    document.getElementById('launchSend').onclick = async (e) => {
      e.target.disabled = true;
      try { const r = await api('/admin/launch-email/send', { method: 'POST', body: { limit: Number(document.getElementById('launchLimit').value) } }); show({ ...r, samples }); watch(samples); }
      catch (err) { toast(err.message); e.target.disabled = false; }
    };
    document.getElementById('launchSchedule').onclick = async () => {
      const v = document.getElementById('launchAt').value;
      if (!v) return toast('Pick a date and time first.');
      try { const r = await api('/admin/launch-email/schedule', { method: 'POST', body: { at: new Date(v).toISOString(), limit: 5000 } }); toast(`Scheduled for ${localTime(r.run_at)}`); show({ ...r, samples }); }
      catch (err) { toast(err.message); }
    };
    wireCancel(box, async () => show({ ...(await api('/admin/launch-email')), samples }));
    document.getElementById('launchTest').onclick = async () => {
      try { const r = await api('/admin/launch-email/test', { method: 'POST' }); toast(`Sent ${r.count} samples to ${r.to}`); } catch (err) { toast(err.message); }
    };
  };
  const watch = (samples) => {
    clearInterval(poll);
    poll = setInterval(async () => {
      if (!document.body.contains(box)) return clearInterval(poll);
      const l = await api('/admin/launch-email').catch(() => null);
      if (!l) return;
      show({ ...l, samples });
      if (!l.job.running) clearInterval(poll);
    }, 3000);
  };
  try { const l = await api('/admin/launch-email'); show(l); if (l.job.running) watch(l.samples); } catch (e) { box.textContent = e.message; }
}
// The admin's left-hand menu, grouped so each job has one obvious place. Partnerships and Hiring live under
// #/pipeline but sit in the same menu so the admin never loses it. The red numbers are things waiting on the admin.
const ADMIN_MENU = [
  ['', [['overview', '🏠', 'Overview', 'Key numbers and what needs you today.']]],
  ['Messages', [['messages', '📣', 'Message users', 'In-app messages, push and email to members, now or scheduled.'],
    ['waitlist', '🚀', 'Waitlist & launch email', 'Turn the waitlist into members and send the launch email.']]],
  ['Members', [['users', '👥', 'Users & verification', 'Every member, their checks, test accounts and Family Pass days.'],
    ['reports', '🚩', 'Reports', 'Profiles, reviews and meetups members reported.', 'open_reports'],
    ['contacts', '🚫', 'Contact details', 'Automatic: contact details blocked in profiles, photos and messages. Warnings, suspensions and bans, with overrides.', 'contact_suspended'],
    ['certificates', '📄', 'Certificates', 'Childcare and first-aid certificates to check.', 'pending_certificates']]],
  ['Partners', [['outreach', '🤖', 'Mundi', 'Your outreach agent. It finds agencies and partners, writes and answers in their language, looks after partner agencies and books the call. Money, contracts and odd cases come to you.', 'outreach_waiting'],
    ['ambassadors', '🤝', 'Agencies & ambassadors', 'Agency codes, ambassadors, payouts and agency accounts.'],
    ['pipeline', '📈', 'Partnerships pipeline', null, null, '#/pipeline'],
    ['partners', '🧩', 'Partner offers', 'Offers shown on the placement checklist.'],
    ['referrals', '🔁', 'Referrals', 'People sent to a partner agency for help.'],
    ['affiliations', '🏅', 'Affiliations', 'Memberships agencies say they have.', null, null, 'agency_network']]],
  ['Marketing', [['social', '📱', 'Nova', 'Your social media agent. Posts on your Facebook Page and Instagram, answers comments and learns every week. Anything sensitive comes to you.', 'social_waiting']]],
  ['Community', [['community', '🌍', 'Community Managers', 'Managers, their events, costs and monthly pay.'],
    ['meetups', '📍', 'Meetups', 'Meetups members and agencies host on Nearby.']]],
  ['Program', [['placements', '🧳', 'Placements', 'Every placement on the platform.'],
    ['programs', '📘', 'Program rules', 'The country rules the platform checks.']]],
  ['Team', [['hiring', '💼', 'Careers & hiring', null, null, '#/pipeline/hiring']]],
];
let adminCounts = null; let adminCountsAt = 0;
// Fetch the numbers for the menu badges at most once a minute; the page never waits on them.
function loadAdminCounts(force) {
  if (!force && Date.now() - adminCountsAt < 60000) return;
  adminCountsAt = Date.now();
  api('/admin/stats').then((s) => { adminCounts = s; paintAdminBadges(); }).catch(() => {});
}
function paintAdminBadges() {
  document.querySelectorAll('.admin-side [data-count]').forEach((el) => {
    const n = adminCounts?.[el.dataset.count] || 0;
    el.textContent = n; el.hidden = !n;
  });
}
function adminShell(active) {
  if (me?.user.role !== 'admin') return '';
  loadAdminCounts();
  const groups = ADMIN_MENU.map(([label, items]) => {
    const links = items.filter((i) => !i[6] || me[i[6]]).map(([k, icon, name, , count, href]) => `<a href="${href || `#/admin/${k}`}" class="${k === active ? 'active' : ''}">
      <span class="ai">${icon}</span><span class="al">${name}</span>${count ? `<span class="badge" data-count="${count}" ${adminCounts?.[count] ? '' : 'hidden'}>${adminCounts?.[count] || ''}</span>` : ''}</a>`).join('');
    return `<div class="admin-group">${label ? `<div class="admin-group-label">${label}</div>` : ''}${links}</div>`;
  }).join('');
  return `<aside class="admin-side"><nav aria-label="Admin">${groups}</nav></aside>`;
}
const adminTitle = (tab) => { for (const [, items] of ADMIN_MENU) { const i = items.find((x) => x[0] === tab); if (i) return i; } return null; };
async function adminOverview(head) {
  const s = await api('/admin/stats');
  adminCounts = s; adminCountsAt = Date.now();
  const out = s.left_out;
  const pct = (a, b) => (b ? Math.round((a / b) * 100) : 0);
  const funnel = (label, x, icon) => `<div class="card kpi-big"><div class="kpi-label">${icon} ${label}</div><div class="kpi-num">${x.signed_up}</div>
    <div class="funnel"><div><span>Confirmed email</span><strong>${x.confirmed}</strong></div><div class="bar"><span style="width:${pct(x.confirmed, x.signed_up)}%"></span></div>
      <div><span>Complete profile</span><strong>${x.complete}</strong></div><div class="bar"><span style="width:${pct(x.complete, x.signed_up)}%"></span></div></div></div>`;
  // Stripe checks IDs on its own, so members without the badge simply haven't verified yet: a number to know, not a task.
  const todo = [['Mundi needs you', s.outreach_waiting, '#/admin/outreach'], ['Nova needs you', s.social_waiting, '#/admin/social'], ['Open reports', s.open_reports, '#/admin/reports'],
    ['Certificates to check', s.pending_certificates, '#/admin/certificates']];
  const kpis = [['Not ID verified yet', s.pending_verification, '#/admin/users'], ['On the waitlist', s.waitlist, '#/admin/waitlist'], ['Pending likes', s.open_requests], ['Matches', s.matches],
    ['Active placements', s.placements_active, '#/admin/placements'], ['Completed placements', s.placements_completed], ['Reviews', s.reviews]];
  const tile = ([k, v, href], cls = '') => `<${href ? `a href="${href}"` : 'div'} class="kpi ${cls}"><div class="kpi-label">${k}</div><div class="kpi-num">${v}</div></${href ? 'a' : 'div'}>`;
  render(`${head}
    <section class="admin-section"><h2 class="section-title">Needs you</h2>
      <div class="kpi-row">${todo.map((t) => tile(t, t[1] ? 'attention' : 'clear')).join('')}</div></section>
    <section class="admin-section"><h2 class="section-title">Members</h2>
      <div class="kpi-pair">${funnel('Au pairs', s.aupairs, '🧑‍🎓')}${funnel('Host families', s.families, '🏡')}</div>
      <div class="kpi-row">${kpis.map((t) => tile(t)).join('')}</div>
      <p class="muted small">Real members only. Left out: ${out.demo} demo, ${out.test} test and ${out.suspended} suspended account${out.suspended === 1 ? '' : 's'}.
        A complete profile has a confirmed email, a photo and a few words about them. Mark the team's own sign-ups as test accounts under <a href="#/admin/users">Users</a>.</p></section>
    <section class="admin-section"><div class="card" id="launchDay"><div class="spread"><h2 style="margin:0">🚀 Launch emails and scheduled messages</h2>
        <div class="row"><a class="btn sm" href="#/admin/waitlist">Launch email</a><a class="btn secondary sm" href="#/admin/messages">Message users</a></div></div>
      <div id="launchDayBody" class="muted small" style="margin-top:10px">Loading…</div></div></section>
    <section class="admin-section cols-2">
      <div class="card table-wrap"><h2>Members by country</h2>${s.by_country.length ? `<table><tr><th>Country</th><th>Role</th><th>Signed up</th><th>Confirmed</th><th>Complete</th></tr>
        ${s.by_country.map((r) => `<tr><td>${cname(r.country) || '—'}</td><td>${r.role === 'aupair' ? 'Au pair' : 'Family'}</td><td>${r.signed_up}</td><td>${r.confirmed}</td><td>${r.complete}</td></tr>`).join('')}</table>` : '<p class="muted">Nobody yet.</p>'}</div>
      <div><div class="card"><h2>Would families also use us for a babysitter?</h2><p class="muted small">Asked during family onboarding in the app.</p>
        <table><tr><th>Yes</th><th>Maybe</th><th>No</th><th>Not answered</th></tr>
        <tr>${['yes', 'maybe', 'no', 'unanswered'].map((k) => `<td>${s.sitter_interest[k]}</td>`).join('')}</tr></table></div>
      <div class="card" id="backupCard"><h2>Database backups</h2><div id="backupInfo" class="muted">Loading…</div></div></div></section>`);
  paintAdminBadges();
  adminLaunchDay();
  return adminBackup();
}
// On the overview: everything set to go out by itself, so the admin can check it at a glance (and cancel) while away.
async function adminLaunchDay() {
  const box = document.getElementById('launchDayBody'); if (!box) return;
  const [l, m] = await Promise.all([api('/admin/launch-email').catch(() => null), api('/admin/messages').catch(() => null)]);
  if (!document.body.contains(box)) return;
  const rows = [...(l?.scheduled || []), ...(m?.scheduled || [])].filter((r) => r.status === 'scheduled' || r.status === 'running')
    .sort((a, b) => a.run_at.localeCompare(b.run_at));
  const launch = l ? `<p class="small" style="margin:0 0 8px">Launch email: <strong>${l.sent}</strong> of ${l.total} sent, <strong>${l.remaining}</strong> still to go${l.job.running ? ' (sending now…)' : ''}.</p>` : '';
  box.classList.remove('muted');
  box.innerHTML = `${launch}${rows.length ? scheduledTable(rows, 'What') : '<p class="muted small" style="margin:0">Nothing scheduled right now.</p>'}`;
  wireCancel(box, adminLaunchDay);
}
// ---------- Mundi, the outreach agent (server/outreach.js) ----------
const whenAt = (d) => (d ? new Date(/Z$|T/.test(d) ? d : `${d.replace(' ', 'T')}Z`).toLocaleString(LANG, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : '');
const OUT_KIND = { recap: 'Email after the call', first: 'First email', revive: 'Re-engagement', follow_up: 'Follow-up', reply: 'Answer', nudge: 'Partner nudge', checkin: 'Check-in', auto: 'Auto-reply', bounce: 'Bounce', unmatched: 'Unmatched' };
const OUT_MODE = { approval: 'asks your OK before every email', auto: 'is running on its own', paused: 'is paused' };
const OUT_TABS = [['today', 'Today'], ['agencies', 'Partner agencies'], ['activity', 'Activity'], ['contacts', 'Do not contact'], ['settings', 'Settings']];
async function adminOutreach(head, part) {
  const s = await api('/admin/outreach');
  const who = (m) => (m.who ? `${m.who.kind === 'agency' ? `<a href="#/admin/ambassadors/${m.who.id}">${esc(m.who.name)}</a> <code>${esc(m.who.code)}</code>` : `<a href="#/pipeline/lead/${m.who.id}">${esc(m.who.name)}</a>`}${m.who.country ? ` · ${cname(m.who.country)}` : ''}` : '<span class="muted">Unknown sender</span>');
  const card = (m) => `<div class="card" data-msg="${m.id}">
    <div class="spread"><div><strong>${OUT_KIND[m.kind] || esc(m.kind)}</strong> to ${who(m)} <span class="muted small">${esc(m.email || 'in-app note only')}</span></div>
      <span class="chip ${m.status === 'held' ? 'warn' : m.status === 'failed' ? 'warn' : ''}">${m.status === 'held' ? 'Needs you' : m.status === 'failed' ? 'Failed' : 'Waiting for your OK'}</span></div>
    ${m.reason ? `<p class="small"><strong>Why it's yours:</strong> ${esc(m.reason)}</p>` : ''}${m.summary ? `<p class="small muted">They said: ${esc(m.summary)}</p>` : ''}${m.error ? `<p class="small">Error: ${esc(m.error)}</p>` : ''}
    ${m.kind === 'reply' ? '' : `<div class="field"><label>Subject</label><input data-f="subject" value="${esc(m.subject || '')}"></div>`}
    <div class="field"><label>Email</label><textarea data-f="text" rows="9">${esc(m.text || '')}</textarea></div>
    ${m.note ? `<p class="small">In-app note too: <em>${esc(m.note)}</em></p>` : ''}
    <p class="muted small">${m.image ? `Picture under the words: <a href="/media/email/${esc(m.image)}" target="_blank">${esc(m.image)}</a>. ` : ''}Your signature and the small unsubscribe line are added when it's sent.${m.thread?.onepager ? ` <a href="${esc(m.thread.onepager)}" target="_blank">Their one-pager</a>.` : ''}</p>
    ${m.thread?.callsheet ? `<details><summary>Call sheet</summary><pre style="white-space:pre-wrap">${esc(m.thread.callsheet)}</pre></details>` : ''}
    <div class="row" style="gap:6px;flex-wrap:wrap"><button class="btn sm" data-act="${['reply', 'recap'].includes(m.kind) ? 'send' : 'approve'}">${['reply', 'recap'].includes(m.kind) ? 'Send now' : 'Approve'}</button>
      <button class="btn ghost sm" data-act="save">Save changes</button><button class="btn ghost sm" data-act="skip">Don't send</button>
      ${m.status === 'held' && m.thread ? `<button class="btn ghost sm" data-thread="${m.thread.id}" data-t="handled">I answered myself</button>` : ''}
      ${m.thread ? `<button class="btn ghost sm" data-thread="${m.thread.id}" data-t="stop">Stop this conversation</button>` : ''}</div></div>`;
  const held = s.waiting.filter((m) => m.status === 'held'); const drafts = s.waiting.filter((m) => m.status !== 'held');
  const h = s.health;
  const sub = OUT_TABS.some(([k]) => k === part) ? part : 'today';
  const meet = sub === 'settings' ? await api('/admin/meet').catch(() => null) : null;
  const count = { today: s.waiting.length, agencies: h ? h.rows.filter((r) => r.issues.length).length : 0, contacts: s.suppression.length };
  const tabs = `<nav class="subtabs" aria-label="${esc(s.name)}">${OUT_TABS.map(([k, label]) => `<a href="#/admin/outreach${k === 'today' ? '' : `/${k}`}" class="${k === sub ? 'active' : ''}">${label}${count[k] ? ` <span class="badge">${count[k]}</span>` : ''}</a>`).join('')}</nav>`;
  const status = `<section class="admin-section"><div class="card"><div class="spread"><h2 style="margin:0">${s.mode === 'paused' ? '⏸️' : s.mode === 'auto' ? '🟢' : '🟡'} ${esc(s.name)} ${OUT_MODE[s.mode]}</h2>
      <div class="row" style="gap:6px;flex-wrap:wrap">${s.mode === 'paused' ? '<button class="btn sm" data-mode="resume">Resume</button>' : ''}${['approval', 'auto', 'paused'].filter((x) => x !== s.mode && !(s.mode === 'paused' && x === s.mode_before_pause)).map((x) => `<button class="btn ${x === 'paused' ? 'ghost' : 'secondary'} sm" data-mode="${x}">${{ approval: 'Approve every email', auto: 'Let it run on its own', paused: 'Pause' }[x]}</button>`).join('')}</div></div>
      ${s.paused_reason ? `<p><strong>Why it paused:</strong> ${esc(s.paused_reason)}</p>` : ''}
      <div class="kpi-row" style="margin:12px 0 0">
        <div class="kpi ${s.mailbox ? 'clear' : 'attention'}"><div class="kpi-label">Mailbox</div><div class="small">${s.mailbox ? esc(s.mailbox) : 'Not connected yet: it only drafts'}</div></div>
        <div class="kpi ${s.ai ? 'clear' : 'attention'}"><div class="kpi-label">Writing and replies</div><div class="small">${s.ai ? 'Claude is on' : 'Templates only: set ANTHROPIC_API_KEY'}</div></div>
        <a class="kpi ${s.waiting.length ? 'attention' : 'clear'}" href="#/admin/outreach"><div class="kpi-label">Needs you</div><div class="kpi-num">${s.waiting.length}</div></a>
        <div class="kpi"><div class="kpi-label">New emails today</div><div class="kpi-num">${s.sent_today} / ${s.cap_today}</div></div>
        <div class="kpi"><div class="kpi-label">Leads ready</div><div class="kpi-num">${s.leads_ready}</div></div></div></div></section>`;
  const today = `${held.length ? `<section class="admin-section"><h2 class="section-title">Your call (${held.length})</h2><p class="muted small">Money, contracts and unusual cases. ${esc(s.name)} paused the conversation and suggests an answer: send it, change it, or answer from the mailbox yourself.</p>${held.map(card).join('')}</section>` : ''}
    <section class="admin-section"><div class="spread"><h2 class="section-title">Waiting for your OK (${drafts.length})</h2>${drafts.some((m) => m.status === 'draft') ? '<button class="btn sm" id="approveAll">Approve all</button>' : ''}</div>
      ${drafts.length ? drafts.map(card).join('') : `<div class="card"><p class="muted" style="margin:0">${held.length ? 'No drafts.' : `Nothing needs you. ${s.mode === 'auto' ? `${esc(s.name)} sends on its own and brings you money, contracts and odd cases.` : 'New drafts show up here.'}`} ${s.queued ? `${s.queued} approved email${s.queued === 1 ? '' : 's'} go out in their window.` : ''}</p></div>`}</section>`;
  const agencies = `<section class="admin-section"><div class="card table-wrap"><div class="spread"><h2 style="margin:0">Partner agencies${h ? ` <span class="muted small">checked ${whenAt(h.at)}</span>` : ''}</h2><button class="btn ghost sm" data-job="health">Check now</button></div>
      <p class="muted small">Every Monday: au pairs against the goal of 50, finished profiles, families, placements and when they last opened PairMundo. Every agency hears from ${esc(s.name)} by email and in-app note: a welcome check-in a week after joining, then a check-in every month (with a catch-up call offered every third time), and a nudge when something needs a push, at most once every 14 days. Their answers come back here like any reply. Waiting accounts are linked as suggested and "Works as" is filled in from the pipeline.</p>
      ${h ? `${h.settled?.length ? `<p class="small">Accounts linked: ${h.settled.map((x) => esc(x.name)).join(', ')}</p>` : ''}${h.works_as?.length ? `<p class="small">"Works as" set: ${h.works_as.map(esc).join(', ')}</p>` : ''}${h.logins?.length ? `<p class="small">Logins waiting: ${h.logins.map(esc).join('; ')}</p>` : ''}
        <table><tr><th>Agency</th><th>Au pairs</th><th>Profiles</th><th>Families</th><th>Placements</th><th>New (14 d)</th><th>Last seen</th><th>Next email</th><th>What needs a push</th></tr>
        ${h.rows.map((r) => `<tr><td><a href="#/admin/ambassadors/${r.id}">${esc(r.name)}</a> <code>${esc(r.code)}</code>${r.account ? '' : ' <span class="chip warn">no account</span>'}</td><td>${r.aupairs} / 50</td><td>${r.profiles}</td><td>${r.families}</td><td>${r.placements}</td><td>${r.new_14d}</td>
          <td>${r.last_seen_days == null ? '—' : `${r.last_seen_days} d ago`}</td><td class="small">${esc(r.next || '')}</td><td class="small">${r.issues.length ? r.issues.map(esc).join('; ') : '✅ On track'}</td></tr>`).join('')}</table>` : '<p class="muted">Not checked yet. Press "Check now".</p>'}</div></section>`;
  const activity = `<section class="admin-section cols-2"><div class="card"><div class="spread"><h2 style="margin:0">What it did lately</h2><button class="btn ghost sm" data-job="scout">Scout now</button></div>
        ${s.scout ? `<p class="small">Last scouting (${esc(s.scout.region)}): ${s.scout.added.length ? s.scout.added.map(esc).join(', ') : 'nothing new'}.</p>` : ''}
        <ul class="small">${s.events.map((e) => `<li>${fmtTime(e.created_at)}: ${esc(e.body)}</li>`).join('') || '<li class="muted">Nothing yet.</li>'}</ul></div>
      <div class="card"><h2>Conversations</h2><table>${Object.entries(s.threads).map(([k, v]) => `<tr><td>${esc(k)}</td><td>${v}</td></tr>`).join('') || '<tr><td class="muted">None yet.</td></tr>'}</table></div></section>
    <section class="admin-section"><div class="card table-wrap"><h2>Recent emails</h2>
      ${s.recent.length ? `<table><tr><th>When</th><th></th><th>Who</th><th>What</th></tr>${s.recent.map((m) => `<tr><td class="small">${whenAt(m.sent_at || m.created_at)}</td><td>${m.direction === 'in' ? '⬅️' : '➡️'} ${OUT_KIND[m.kind] || esc(m.kind)}</td>
        <td>${who(m)}<div class="muted small">${esc(m.email || '')}</div></td><td class="small">${m.direction === 'in' ? `<strong>${esc(m.category || '')}</strong> ${esc(m.summary || m.subject || '')}` : esc(m.subject || '')}
        <details><summary>Read</summary><pre style="white-space:pre-wrap">${esc(m.text || '')}</pre></details></td></tr>`).join('')}</table>` : '<p class="muted">Nothing sent or received yet.</p>'}</div></section>`;
  const contacts = `<section class="admin-section"><div class="card table-wrap"><h2>Do not contact (${s.suppression.length})</h2>
      <p class="muted small">Unsubscribes, bounces and anyone who asked us to stop. Nobody here is ever emailed by ${esc(s.name)}. Add an address, or a domain to stop a whole organisation.</p>
      <form id="supAdd" class="row" style="gap:6px"><input name="value" placeholder="name@agency.com or agency.com"><button class="btn sm">Add</button></form>
      <table>${s.suppression.map((x) => `<tr><td>${esc(x.value)}${x.kind === 'domain' ? ' <span class="chip">whole domain</span>' : ''}<div class="muted small">${esc(x.reason || '')} · ${fmtTime(x.created_at)}</div></td><td><button class="btn ghost sm" data-unsup="${x.id}">Remove</button></td></tr>`).join('')}</table></div></section>`;
  const settings = `<section class="admin-section"><div class="card"><h2>How ${esc(s.name)} works</h2>
      <p class="small">${s.started_on ? `Warm-up started ${fmtDate(s.started_on)}: 5 new emails a day in week 1, 10 in week 2, 20 in week 3, then your cap. ${s.mode === 'approval' && !s.keep_approval && s.auto_on ? `It runs on its own from ${fmtDate(s.auto_on)} unless you keep approving.` : ''}` : 'Warm-up starts the day the mailbox is connected.'}
        It writes on weekdays, 9:00 to 16:30 in each agency's own time, at least 4 minutes apart. Follow-ups go on day 4 and day 10, then it stops. It scouts and checks partner agencies every Monday and emails you a summary after 17:00.</p>
      <form id="outSettings" class="form-grid">
        <div class="field"><label>New emails a day after warm-up (max ${s.max_cap})</label><input name="daily_cap" type="number" min="1" max="${s.max_cap}" value="${s.daily_cap}"></div>
        <div class="field"><label>Google booking link (only used if calls in PairMundo are off)</label><input name="calendar_url" value="${esc(s.calendar_url)}"></div>
        <div class="field"><label>Where escalations and the daily summary go</label><input name="notify_email" type="email" value="${esc(s.notify_email)}"></div>
        <div class="field"><label>&nbsp;</label><button class="btn sm">Save settings</button></div></form></div>
    ${meet ? `<form class="card" id="meetSettings"><h2>📹 Calls with partners</h2>
      <p class="small">Partners book from your free times on PairMundo's own booking page and meet you in PairMundo's meeting room, in the browser. Each booking moves the partner to Meeting right away and sends both of you a calendar invite. ${esc(s.name)}'s emails link each partner's own booking page.</p>
      <label class="check"><input type="checkbox" name="in_app" ${meet.in_app ? 'checked' : ''}> Hold calls in PairMundo (off: ${esc(s.name)} sends your Google booking link instead)</label>
      <div class="field"><label>Days you take calls</label><div class="row" style="gap:10px">${['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d, i) => `<label class="check"><input type="checkbox" name="day" value="${i}" ${meet.hours.days.includes(i) ? 'checked' : ''}> ${d}</label>`).join('')}</div></div>
      <div class="form-grid"><div class="field"><label>From (Stockholm time)</label><input name="from" type="time" value="${esc(meet.hours.from)}"></div><div class="field"><label>Until</label><input name="to" type="time" value="${esc(meet.hours.to)}"></div></div>
      <div class="field"><label>Your Google Calendar's secret address in iCal format, so partners can't book over your other events ${meet.busy_ics ? '(saved ✓, paste a new one to change it)' : ''}</label>
        <input name="busy_ics" placeholder="${meet.busy_ics ? 'Saved' : 'https://calendar.google.com/calendar/ical/…/private-…/basic.ics'}">
        <p class="muted small">Google Calendar → Settings → your calendar → Integrate calendar → Secret address in iCal format.${meet.busy_error ? ` <strong>It could not be read last time: ${esc(meet.busy_error)}</strong>` : ''}</p></div>
      <p class="small">General booking link: <a href="${esc(meet.book_link)}" target="_blank">${esc(meet.book_link)}</a>${meet.next_free.length ? ` · next free: ${meet.next_free.map((x) => whenAt(x)).join(', ')}` : ' · no free times in the next 3 weeks'}</p>
      ${meet.video === 'daily' ? '<p class="muted small">Video: private Daily rooms inside the page.</p>' : '<p class="muted small"><strong>Video:</strong> calls open in a Jitsi tab for now. Add DAILY_API_KEY on Render (free at daily.co) and they run inside the PairMundo page.</p>'}
      <button class="btn sm">Save call settings</button></form>` : ''}
    <div class="card"><h2>Run by hand</h2><p class="muted small">Not needed day to day: it runs every two minutes on its own.</p>
      <div class="row" style="gap:6px;flex-wrap:wrap"><button class="btn ghost sm" data-job="test">Test mailbox</button><button class="btn ghost sm" data-job="tick">Run now</button>
        <button class="btn ghost sm" data-job="digest">Send me the summary now</button></div></div></section>`;
  render(`${head}${status}${tabs}${{ today, agencies, activity, contacts, settings }[sub]}`);
  const reload = () => adminOutreach(head, part);
  const act = async (fn, ok) => { try { const r = await fn(); if (ok) toast(typeof ok === 'function' ? ok(r) : ok); reload(); } catch (e) { toast(e.message); } };
  document.querySelectorAll('[data-unretire]').forEach((b) => { b.onclick = () => act(() => api('/admin/social/settings', { method: 'POST', body: { unretire: b.dataset.unretire } }), 'Nova can use it again.'); });
  document.querySelectorAll('[data-mode]').forEach((b) => { b.onclick = () => act(() => api('/admin/outreach/settings', { method: 'POST', body: { mode: b.dataset.mode } }), 'Saved.'); });
  const outSettings = document.getElementById('outSettings');
  const meetForm = document.getElementById('meetSettings');
  if (meetForm) meetForm.onsubmit = (e) => {
    e.preventDefault(); const f = e.target;
    const body = { in_app: f.in_app.checked, days: [...f.querySelectorAll('[name="day"]:checked')].map((x) => Number(x.value)), from: f.from.value, to: f.to.value };
    if (f.busy_ics.value.trim()) body.busy_ics = f.busy_ics.value.trim();
    act(() => api('/admin/meet', { method: 'POST', body }), 'Saved.');
  };
  if (outSettings) outSettings.onsubmit = (e) => { e.preventDefault(); const f = formData(e.target); act(() => api('/admin/outreach/settings', { method: 'POST', body: { ...f, daily_cap: Number(f.daily_cap) } }), 'Saved.'); };
  document.querySelectorAll('[data-job]').forEach((b) => { b.onclick = () => act(() => (b.dataset.job === 'test' ? api('/admin/outreach/test', { method: 'POST' }) : api('/admin/outreach/run', { method: 'POST', body: { job: b.dataset.job } })),
    (r) => (b.dataset.job === 'test' ? `Connected. A test email went to ${r.to}.${r.resumed ? ` ${s.name} is running again and retries the emails that failed.` : ''}` : b.dataset.job === 'scout' ? `Scouted ${r.region}: ${r.added.length} new.` : 'Done.')); });
  document.querySelectorAll('[data-msg]').forEach((c) => c.querySelectorAll('[data-act]').forEach((b) => { b.onclick = () => {
    const body = { action: b.dataset.act, text: c.querySelector('[data-f="text"]').value };
    const sub = c.querySelector('[data-f="subject"]'); if (sub) body.subject = sub.value;
    act(() => api(`/admin/outreach/messages/${c.dataset.msg}`, { method: 'POST', body }), { approve: 'Approved: it goes out in its window.', send: 'Sent.', save: 'Saved.', skip: 'Dropped.' }[b.dataset.act]);
  }; }));
  document.querySelectorAll('[data-thread]').forEach((b) => { b.onclick = () => act(() => api(`/admin/outreach/threads/${b.dataset.thread}`, { method: 'POST', body: { action: b.dataset.t } }), 'Done.'); });
  const all = document.getElementById('approveAll');
  if (all) all.onclick = () => act(() => api('/admin/outreach/approve-all', { method: 'POST' }), (r) => `Approved ${r.approved}.`);
  const supAdd = document.getElementById('supAdd');
  if (supAdd) supAdd.onsubmit = (e) => { e.preventDefault(); act(() => api('/admin/outreach/suppression', { method: 'POST', body: formData(e.target) }), 'Added.'); };
  document.querySelectorAll('[data-unsup]').forEach((b) => { b.onclick = () => act(() => api(`/admin/outreach/suppression/${b.dataset.unsup}`, { method: 'DELETE' }), 'Removed.'); });
}

// ---------- the social agent (server/social-agent.js) ----------
// Kept deliberately calm: each card shows what will go out and one obvious button; editing opens only when asked.
const SOC_TABS = [['today', 'Needs you'], ['posts', 'Posts'], ['comments', 'Comments & DMs'], ['settings', 'Settings']];
const SOC_FORMAT = { post: 'Post', reel: '🎬 Reel', story: '⏱️ Story' };
const SOC_STATUS = { draft: ['Needs your OK', 'warn'], queued: ['Scheduled', 'ok'], published: ['Posted', 'ok'], partial: ['Partly posted', 'warn'], failed: ['Failed', 'warn'],
  skipped: ['Skipped', ''], held: ['Needs you', 'warn'], sent: ['Answered', 'ok'], hidden: ['Hidden', ''], ignored: ['No answer needed', ''] };
const SOC_AUDIENCE = { family: 'For families', aupair: 'For au pairs', both: 'For everyone' };
const homeLocal = (isoTime) => new Date(isoTime).toLocaleString('sv-SE', { timeZone: 'Europe/Stockholm', hour12: false }).slice(0, 16).replace(' ', 'T');
const socMedia = (src, style) => (/\.mp4(\?|$)/i.test(src) ? `<video src="${esc(src)}#t=1" muted playsinline preload="metadata" style="${style}"></video>` : `<img src="${esc(src)}" alt="" style="${style}">`);
const socChip = (st) => { const [t, c] = SOC_STATUS[st] || [st, '']; return `<span class="chip ${c}">${esc(t)}</span>`; };
async function adminSocial(head, part) {
  const s = await api('/admin/social');
  const sub = SOC_TABS.some(([k]) => k === part) ? part : 'today';
  const tabs = `<nav class="subtabs" aria-label="${esc(s.name)}">${SOC_TABS.map(([k, label]) => `<a href="#/admin/social${k === 'today' ? '' : `/${k}`}" class="${k === sub ? 'active' : ''}">${label}${k === 'today' && s.waiting.total ? ` <span class="badge">${s.waiting.total}</span>` : ''}</a>`).join('')}</nav>`;

  // One status line, and a short setup list only while something is missing.
  const modeText = { approval: '🟡 Asks your OK before anything goes out', auto: '🟢 Running on its own', paused: '⏸️ Paused' }[s.mode];
  const modeBtns = s.mode === 'paused' ? '<button class="btn sm" data-mode="resume">Resume</button>'
    : `${s.mode === 'approval' ? '<button class="btn secondary sm" data-mode="auto">Let it run on its own</button>' : '<button class="btn secondary sm" data-mode="approval">Ask me first</button>'}<button class="btn ghost sm" data-mode="paused">Pause</button>`;
  const setup = [!s.meta && 'Connect Facebook and Instagram so it can post and answer by itself (DEPLOY.md, "Social agent"). Until then, copy its posts by hand.',
    !s.ai && 'Add ANTHROPIC_API_KEY on Render so it writes with Claude and answers comments. Until then it uses templates.',
    !s.stock && 'Add a free PIXABAY_API_KEY (pixabay.com/api/docs) so it can make posts from fresh stock photos, in every language. Until then it uses the media library.'].filter(Boolean);
  const top = `<section class="admin-section"><div class="card"><div class="spread"><div><strong>${modeText}</strong>
      <div class="muted small">${s.meta ? `Connected to ${esc(s.meta.checked?.page || 'the Facebook Page')}${s.meta.instagram ? ` and Instagram${s.meta.checked?.instagram ? ` @${esc(s.meta.checked.instagram)}` : ''}` : ''}` : 'Not connected to Facebook and Instagram yet'}${s.meta && s.token_expires_at ? ` · Meta token ${s.token_expires_at === 'never' ? 'never expires' : `expires ${esc(fmtTime(s.token_expires_at))}`}` : ''} · ${s.upcoming.length} post${s.upcoming.length === 1 ? '' : 's'} planned</div></div>
      <div class="row" style="gap:6px">${modeBtns}</div></div>
      ${s.paused_reason ? `<p class="small" style="margin:10px 0 0"><strong>Why it paused:</strong> ${esc(s.paused_reason)}</p>` : ''}
      ${setup.length ? `<div class="alert info small" style="margin:12px 0 0"><strong>To finish setting up</strong><ul style="margin:4px 0 0;padding-left:18px">${setup.map((x) => `<li>${esc(x)}</li>`).join('')}</ul></div>` : ''}</div></section>`;

  const byId = Object.fromEntries([...s.upcoming, ...s.past].map((p) => [String(p.id), p]));
  const preview = (t) => esc(String(t || '').length > 260 ? `${String(t).slice(0, 260).trim()}…` : t || '');
  const libOptions = (cur) => `${s.library.some((x) => x.key === cur) ? '' : `<option value="${esc(cur)}" selected>${esc(cur)}</option>`}${['post', 'reel', 'story'].map((f) => `<optgroup label="${{ post: 'Feed pictures', reel: 'Reels', story: 'Stories' }[f]}">${s.library.filter((x) => x.format === f).map((x) => `<option value="${esc(x.key)}" ${x.key === cur ? 'selected' : ''}>${esc(x.key.replace(/^(reels|stories)\//, ''))}</option>`).join('')}</optgroup>`).join('')}`;
  const postCard = (p) => `<div class="card" data-post="${p.id}" style="padding:16px">
    <div class="row" style="gap:16px;align-items:flex-start;flex-wrap:nowrap">
      <div data-thumb style="flex:none;cursor:pointer">${socMedia(p.thumb, `width:96px;height:${p.format === 'post' ? 120 : 170}px;object-fit:cover;border-radius:10px;display:block`)}</div>
      <div style="flex:1;min-width:0">
        <div class="spread"><strong>${esc(p.when)}</strong>${socChip(p.status)}</div>
        <div class="muted small">${p.format !== 'post' ? `<strong>${SOC_FORMAT[p.format]}</strong> · ` : ''}${SOC_AUDIENCE[p.audience] || 'Your own post'} · ${esc(s.all_languages[p.lang] || p.lang || '')}${p.theme ? ` · ${esc(p.theme)}` : ''}${p.stock_credit ? ` · <span title="${esc(p.stock_credit)}">📷 ${esc(p.stock_credit.split(' · ')[0])}</span>` : ''}${p.music_title ? ` · 🎵 ${esc(p.music_title)}` : ''}</div>
        ${p.format === 'story' ? '<p class="small muted" style="margin:8px 0">A Story shows only the picture, for 24 hours, on Facebook and Instagram.</p>' : `<p class="small" style="white-space:pre-wrap;margin:8px 0">${preview(String(p.caption_fb || '').replaceAll('{link}', '🔗 its tracked link'))}</p>`}
        ${p.error ? `<p class="small" style="color:var(--warn)">${esc(p.error)}</p>` : ''}
        <div class="row" style="gap:6px;flex-wrap:wrap">
          ${['draft', 'failed'].includes(p.status) ? '<button class="btn sm" data-pact="approve">Approve</button>' : ''}
          <button class="btn ghost sm" data-edit>Edit</button>
          ${s.meta ? '' : '<button class="btn ghost sm" data-byhand>Post by hand</button>'}
          <button class="btn ghost sm" data-pact="skip">Don't post</button>${s.library.some((x) => x.key === p.image) ? `<button class="btn ghost sm" data-pact="retire" title="Drops this post, and Nova won't plan with this ${p.format === 'reel' ? 'video' : 'picture'} again">Don't post, and never use this ${p.format === 'reel' ? 'video' : 'picture'} again</button>` : ''}</div>
        ${s.meta ? '' : `<div data-handrow hidden><div class="row small" style="gap:6px;margin-top:8px;align-items:center"><span class="muted">1.</span>${p.format === 'story' ? '' : '<button class="btn ghost sm" data-copy="fb">Copy Facebook text</button><button class="btn ghost sm" data-copy="ig">Copy Instagram text</button>'}
          <a class="btn ghost sm" href="${esc(p.thumb)}" download>Save ${p.format === 'reel' ? 'video' : 'picture'}</a><span class="muted">2. Post it, then</span><button class="btn ghost sm" data-pact="posted_by_hand">Mark as posted</button></div></div>`}
        <div data-editor hidden style="margin-top:12px;border-top:1px solid var(--line);padding-top:12px">
          ${p.stock_src ? `<div class="field"><label>Headline on the picture</label><input data-f="headline" value="${esc(p.headline || '')}"></div>
          <div class="field"><label>Line under it</label><input data-f="subline" value="${esc(p.subline || '')}"></div>` : ''}
          ${p.format === 'story' ? '' : `<div class="field"><label>Facebook <span class="muted small">· {link} becomes the post's tracked link</span></label><textarea data-f="caption_fb" rows="6">${esc(p.caption_fb || '')}</textarea></div>
          <div class="field"><label>Instagram</label><textarea data-f="caption_ig" rows="6">${esc(p.caption_ig || '')}</textarea></div>`}
          <div class="row" style="gap:12px;flex-wrap:wrap"><div class="field" style="flex:1;min-width:180px"><label>Picture</label><select data-f="image">${libOptions(p.image)}</select></div>
            <div class="field" style="flex:1;min-width:180px"><label>When (Stockholm time)</label><input data-f="planned_for" type="datetime-local" value="${homeLocal(p.planned_for)}"></div></div>
          <div class="row" style="gap:6px"><button class="btn sm" data-pact="save">Save</button>${s.meta ? '<button class="btn ghost sm" data-pact="publish">Post now</button>' : ''}</div></div>
      </div></div></div>`;

  const where = (c) => (c.kind === 'dm' ? `${c.platform === 'messenger' ? '💬 Messenger' : '✉️ Instagram DM'} · <strong>${esc(c.author || '')}</strong>`
    : `${c.platform === 'instagram' ? '📸' : '📘'} <strong>${esc(c.author || '')}</strong>${c.post_url ? ` <a class="muted small" href="${esc(c.post_url)}" target="_blank">on this post</a>` : ''}`);
  const commentCard = (c) => {
    const hideIt = c.action === 'hide' && c.status === 'draft';
    return `<div class="card" data-com="${c.id}" style="padding:16px">
      <div class="spread"><div>${where(c)}</div>${socChip(c.status)}</div>
      <p style="margin:8px 0">“${esc(c.text)}”</p>
      ${c.status === 'held' && c.reason ? `<p class="muted small" style="margin:0 0 8px">Why it's yours: ${esc(c.reason)}</p>` : ''}${c.error ? `<p class="small" style="color:var(--warn)">${esc(c.error)}</p>` : ''}
      ${hideIt ? `<p class="muted small">Looks like spam. ${esc(c.reason || '')}</p><div class="row" style="gap:6px"><button class="btn sm" data-cact="hide">Hide it</button><button class="btn ghost sm" data-cact="skip">Keep it</button></div>`
        : `<textarea data-f="reply_text" rows="2" style="width:100%">${esc(c.reply_text || '')}</textarea>
      <div class="row" style="gap:6px;margin-top:8px"><button class="btn sm" data-cact="send">Reply</button>${c.kind === 'dm' ? '' : '<button class="btn ghost sm" data-cact="hide">Hide comment</button>'}<button class="btn ghost sm" data-cact="handled">Mark as done</button></div>`}</div>`;
  };

  const heldC = s.comments_waiting.filter((c) => c.status === 'held'); const otherC = s.comments_waiting.filter((c) => c.status !== 'held');
  const draftP = s.upcoming.filter((p) => ['draft', 'failed', 'partial'].includes(p.status));
  const nDrafts = draftP.filter((p) => p.status === 'draft').length + otherC.filter((c) => c.status === 'draft').length;
  const section = (title, hint, body, extra = '') => `<section class="admin-section"><div class="spread"><h2 class="section-title">${title}</h2>${extra}</div>${hint ? `<p class="muted small" style="margin-top:-4px">${hint}</p>` : ''}${body}</section>`;
  const empty = (t) => `<div class="card"><p class="muted" style="margin:0">${t}</p></div>`;
  const today = !s.waiting.total ? empty(`All clear. ${s.mode === 'auto' ? 'It posts and answers on its own, and brings you the comments that need a person.' : 'New posts and replies to approve show up here.'}`)
    : `${heldC.length ? section(`Only you can answer these (${heldC.length})`, 'Complaints, safety, legal, press and partners. Its suggested reply is filled in: change it or send it.', heldC.map(commentCard).join('')) : ''}
      ${draftP.length ? section(`Posts to approve (${draftP.length})`, "A post that isn't approved by its time is skipped, never posted late.", draftP.map(postCard).join(''), nDrafts > 1 ? `<button class="btn sm" id="socApproveAll">Approve all ${nDrafts}</button>` : '') : ''}
      ${otherC.length ? section(`Replies to approve (${otherC.length})`, '', otherC.map(commentCard).join('')) : ''}`;

  const scheduled = s.upcoming.filter((p) => !['draft', 'failed', 'partial'].includes(p.status));
  const pastRows = s.past.map((p) => {
    const m = p.metrics || {};
    const res = [m.facebook && `📘 ${m.facebook.likes} ❤️ ${m.facebook.comments} 💬 ${m.facebook.shares} 🔁`, m.instagram && `📸 ${m.instagram.likes} ❤️ ${m.instagram.comments} 💬`].filter(Boolean).join('<br>');
    return `<tr><td>${socMedia(p.thumb, 'width:40px;height:50px;object-fit:cover;border-radius:6px;display:block')}</td><td class="small">${esc(p.when)}<div class="muted">${p.format !== 'post' ? `${SOC_FORMAT[p.format]} · ` : ''}${esc(p.theme || '')}</div></td>
      <td>${socChip(p.status)}</td><td class="small">${res || '<span class="muted">—</span>'}</td><td class="small">${p.signups ?? '—'}</td>
      <td class="small">${[p.fb_url && `<a href="${esc(p.fb_url)}" target="_blank">Facebook</a>`, p.ig_url && `<a href="${esc(p.ig_url)}" target="_blank">Instagram</a>`].filter(Boolean).join(' · ')}</td></tr>`;
  }).join('');
  const posts = `${section('Coming up', '', scheduled.length || draftP.length ? [...draftP, ...scheduled].sort((a, b) => a.planned_for.localeCompare(b.planned_for)).map(postCard).join('') : empty('Nothing planned yet. It plans every Friday, or press "Plan now".'),
      '<div class="row" style="gap:6px"><button class="btn ghost sm" data-job="plan">Plan now</button><button class="btn ghost sm" id="socNewBtn">+ New post</button></div>')}
    <div class="card" id="socNewCard" hidden><h2>New post</h2><form id="socNew">
      <div class="row" style="gap:12px;flex-wrap:wrap"><div class="field" style="flex:1;min-width:180px"><label>Picture</label><select name="image">${libOptions('welcome')}</select></div>
        <div class="field" style="flex:1;min-width:180px"><label>When (Stockholm time)</label><input name="planned_for" type="datetime-local" required></div></div>
      <div class="field"><label>Facebook <span class="muted small">· put {link} where the tracked link goes; leave empty for a Story</span></label><textarea name="caption_fb" rows="5"></textarea></div>
      <div class="field"><label>Instagram <span class="muted small">· leave empty to use the same text</span></label><textarea name="caption_ig" rows="5"></textarea></div>
      <button class="btn sm">Schedule post</button></form></div>
    ${section('Posted', 'Sign-ups count people who joined through the post\'s Facebook link.', s.past.length ? `<div class="card table-wrap"><table><tr><th></th><th>When</th><th></th><th>Results</th><th>Sign-ups</th><th></th></tr>${pastRows}</table></div>` : empty('Nothing posted yet.'))}
    <details class="card"><summary><strong>Media library</strong> <span class="muted small">(${s.library.length})</span></summary>
      <p class="muted small">To add a picture, put a 1080 × 1350 JPEG in server/public/media/social and a line in server/social-brain.js (or ask Claude).</p>
      ${['post', 'reel', 'story'].map((f) => `<p class="small" style="margin:12px 0 6px"><strong>${{ post: 'Feed pictures', reel: 'Reels', story: 'Stories' }[f]}</strong></p>
      <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(110px,1fr));gap:10px">${s.library.filter((x) => x.format === f).map((x) => `<figure style="margin:0">${socMedia(x.thumb, 'width:100%;border-radius:8px;display:block')}<figcaption class="muted small">${esc(x.key.replace(/^(reels|stories)\//, ''))}</figcaption></figure>`).join('')}</div>`).join('')}
      <p class="muted small">Reels play without sound: add music in the Instagram app if you like, after it's posted.</p></details>`;

  const recentRows = s.comments_recent.map((c) => `<tr><td class="small">${where(c)}</td><td class="small">${esc(c.text)}</td><td>${socChip(c.status)}${c.status === 'sent' && c.reply_text ? `<div class="small muted" style="margin-top:4px">${esc(c.reply_text)}</div>` : ''}</td></tr>`).join('');
  const comments = `${s.comments_waiting.length ? section('Waiting', '', s.comments_waiting.map(commentCard).join('')) : ''}
    ${section('Lately', `Checked every 10 minutes. At most ${s.replies_per_hour} replies an hour and 3 to the same person a day. Spam comments are hidden, never deleted. DMs are answered within Meta's 24-hour window${s.dms ? '' : ' (DM replies are off in Settings)'}.`,
      s.comments_recent.length ? `<div class="card table-wrap"><table><tr><th>Who</th><th>They wrote</th><th>What it did</th></tr>${recentRows}</table></div>` : empty('No comments yet.'),
      s.meta ? '<button class="btn ghost sm" data-job="comments">Check now</button>' : '')}`;

  const settings = `<div class="card"><div class="spread"><h2 style="margin:0">🧠 What it has learned</h2><button class="btn ghost sm" data-job="learn">Review now</button></div>
      <p class="muted small">Every Monday it looks at likes, comments, shares, sign-ups and your edits, rewrites these lessons and emails you what changed. You can edit them: the next review starts from your version.</p>
      <form id="socPlaybook"><textarea name="playbook" rows="8" style="width:100%" placeholder="Empty until its first review.">${esc(s.playbook)}</textarea><button class="btn sm" style="margin-top:6px">Save</button></form>
      ${s.lessons.length ? `<details style="margin-top:10px"><summary class="small">Earlier reviews</summary><ul class="small">${s.lessons.map((l) => `<li><strong>${fmtTime(l.created_at)}</strong> ${l.by === 'agent' ? '' : `(edited by ${esc(l.by)}) `}${esc(l.summary || '')}${l.slot_advice ? ` <em>${esc(l.slot_advice)}</em>` : ''}</li>`).join('')}</ul></details>` : ''}</div>
    ${(() => {
      const a = s.ads;
      if (!a) return '<div class="card"><h2>📣 Ads</h2><p class="small muted">Off. To let it boost its best posts within a monthly budget, add META_AD_ACCOUNT_ID and META_ADS_TOKEN on Render (steps in DEPLOY.md).</p></div>';
      const cur = a.currency || '';
      const AD_STATUS = { active: ['Running', 'ok'], stopped: ['Stopped', ''], ended: ['Done', ''], failed: ['Failed', 'warn'] };
      const row = (b) => `<tr><td>${esc(b.theme || b.image || '')}${b.fb_url ? ` <a href="${esc(b.fb_url)}" target="_blank" rel="noopener">↗</a>` : ''}${b.targeting ? `<div class="muted small">🎯 ${esc(b.targeting)}</div>` : ''}</td><td>${esc(b.country || '')}</td><td>${fmtTime(b.started_at)}</td>
        <td><span class="chip ${(AD_STATUS[b.status] || ['', ''])[1]}">${esc((AD_STATUS[b.status] || [b.status])[0])}</span>${b.reason && b.status !== 'active' ? `<div class="muted small">${esc(b.reason)}</div>` : ''}</td>
        <td>${Math.round(b.spend)} ${esc(cur)}</td><td>${b.clicks}</td><td>${b.signups}</td><td>${b.status === 'active' ? `<button class="btn ghost sm" data-stopad="${b.id}">Stop</button>` : ''}</td></tr>`;
      return `<div class="card"><div class="spread"><h2 style="margin:0">📣 Ads</h2>${a.budget ? `<span class="small">${Math.round(a.spent_month)} of ${a.budget} ${esc(cur)} spent this month</span>` : '<span class="chip">Off</span>'}</div>
      <p class="muted small">Only host families pay, so it only advertises family posts, to parents. Once a day it boosts its best family post of the last two weeks for ${a.boost_days} days (at most two at a time), designs a precise audience for each (cities, languages, interests and ages, learning from which audiences brought sign-ups), stops boosts that get no clicks or cost too much per click, and never goes past your monthly budget. It only targets the countries you list here, one country per boost, and splits the budget between them by the shares you give (like "DE 70, SE 30"; no shares means an even split), with posts in a language each country reads. The budget counts everything the ad account spends.</p>
      <form id="socAds"><div class="row" style="gap:12px;flex-wrap:wrap"><div class="field" style="flex:1;min-width:140px"><label>Monthly budget ${cur ? `(${esc(cur)})` : ''} · 0 = off</label><input name="ads_budget" type="number" min="0" step="100" value="${a.budget}"></div>
        <div class="field" style="flex:2;min-width:180px"><label>Countries and budget split</label><input name="ads_family_countries" value="${esc(a.family_countries)}" placeholder="DE 70, SE 30"></div>
</div>
        <div class="row" style="gap:6px"><button class="btn sm">Save</button><button type="button" class="btn ghost sm" data-job="ads">Run now</button></div></form>
      ${(a.by_country || []).length > 1 ? `<div style="overflow-x:auto;margin-top:12px"><table class="small" style="width:100%"><thead><tr><th style="text-align:left">Last 31 days</th><th>Boosts</th><th>Spent</th><th>Clicks</th><th>Sign-ups</th><th>Per sign-up</th></tr></thead><tbody>${a.by_country.map((c) => `<tr><td>${esc(c.country)}</td><td>${c.boosts}</td><td>${Math.round(c.spend)} ${esc(cur)}</td><td>${c.clicks}</td><td>${c.signups}</td><td>${c.signups ? `${Math.round(c.spend / c.signups)} ${esc(cur)}` : '–'}</td></tr>`).join('')}</tbody></table></div>` : ''}
      ${a.boosts.length ? `<div style="overflow-x:auto;margin-top:12px"><table class="small" style="width:100%"><thead><tr><th style="text-align:left">Post</th><th>Country</th><th>Started</th><th>Status</th><th>Spent</th><th>Clicks</th><th>Sign-ups</th><th></th></tr></thead><tbody>${a.boosts.map(row).join('')}</tbody></table></div>` : ''}</div>`;
    })()}
    <div class="card"><h2>Settings</h2><form id="socSettings">
      <p class="muted small" style="margin-top:-4px">Times are Stockholm time, like "Tue 19:30, Sun 11:00". Leave Reels or Stories empty for none.</p>
      <div class="row" style="gap:12px;flex-wrap:wrap"><div class="field" style="flex:2;min-width:200px"><label>Feed posts</label><input name="slots" value="${esc(s.slots)}"></div>
        <div class="field" style="flex:1;min-width:140px"><label>Reels</label><input name="reel_slots" value="${esc(s.reel_slots)}"></div>
        <div class="field" style="flex:2;min-width:200px"><label>Stories</label><input name="story_slots" value="${esc(s.story_slots)}"></div></div>
      <div class="field"><label>Languages it posts in</label><div class="row" style="gap:14px;flex-wrap:wrap">${Object.entries(s.all_languages).map(([k, v]) => `<label class="row small" style="gap:6px;align-items:center"><input type="checkbox" name="lang_${k}" value="1" ${s.languages.includes(k) ? 'checked' : ''} style="width:auto"> ${esc(v)}</label>`).join('')}</div>
        <p class="muted small" style="margin:4px 0 0">It spreads the week over these, following where members come from. Comments and DMs are always answered in the person's own language.</p></div>
      <label class="row small" style="gap:8px;margin:0 0 12px;align-items:center"><input type="checkbox" name="dms" value="1" ${s.dms ? 'checked' : ''} style="width:auto"> Answer DMs on Messenger and Instagram</label>
      <div class="field"><label>Notes for the agent <span class="muted small">· news, offers, what to push this month</span></label><textarea name="notes" rows="3">${esc(s.notes)}</textarea></div>
      <div class="row" style="gap:12px;flex-wrap:wrap"><div class="field" style="flex:2;min-width:220px"><label>Send alerts and the daily summary to</label><input name="notify_email" type="email" value="${esc(s.notify_email)}"></div>
        <div class="field" style="flex:1;min-width:140px"><label>Most replies an hour</label><input name="replies_per_hour" type="number" min="1" max="60" value="${s.replies_per_hour}"></div></div>
      <button class="btn sm">Save settings</button></form>
      ${s.retired?.length ? `<p class="small" style="margin:14px 0 6px"><strong>Media it won't use again</strong></p><div class="row small" style="gap:6px;flex-wrap:wrap">${s.retired.map((k) => `<span class="row" style="gap:4px;align-items:center">${esc(k.replace(/^(reels|stories)\//, ''))}<button class="btn ghost sm" data-unretire="${esc(k)}">Use again</button></span>`).join('')}</div>` : ''}</div>
    <details class="card"><summary><strong>How it works, and tools</strong></summary>
      <p class="small">Mondays it reviews last week and updates its lessons. Fridays it plans next week: one post per posting time, about two for families to one for au pairs, spread over your languages. With a stock photo key it also finds fresh stock photos and video clips, picks the best by looking at them, and prints the headline on them in the post's language. Reels get a track from Instagram's licensed music. It scores every post (likes, comments, shares, saves, sign-ups) and plans more of what works; on its own it also retires weak media and moves posting times after the Monday review. Each post goes to the Facebook Page and Instagram at its time. Reels and Stories go out at their own times. Comments and DMs are checked every 10 minutes, and you get a summary email after 18:00. Facebook groups can't be posted to by any app, so keep using the daily group pack for those.</p>
      <div class="row" style="gap:6px;flex-wrap:wrap"><button class="btn ghost sm" data-job="test">Check the Meta connection</button><button class="btn ghost sm" data-job="digest">Email me the summary now</button><button class="btn ghost sm" data-job="tick">Run now</button></div>
      <p class="small" style="margin-top:12px"><strong>Lately</strong></p><ul class="small">${s.events.slice(0, 10).map((e) => `<li>${fmtTime(e.created_at)}: ${esc(e.body)}</li>`).join('') || '<li class="muted">Nothing yet.</li>'}</ul></details>`;

  render(`${head}${top}${tabs}${{ today, posts, comments, settings }[sub]}`);
  const reload = () => adminSocial(head, part);
  const act = async (fn, ok) => { try { const r = await fn(); if (ok) toast(typeof ok === 'function' ? ok(r) : ok); reload(); } catch (e) { toast(e.message); } };
  document.querySelectorAll('[data-mode]').forEach((b) => { b.onclick = () => act(() => api('/admin/social/settings', { method: 'POST', body: { mode: b.dataset.mode } }), 'Saved.'); });
  const form = (id, fn) => { const f = document.getElementById(id); if (f) f.onsubmit = (e) => { e.preventDefault(); fn(formData(e.target)); }; };
  form('socSettings', (f) => {
    const languages = Object.keys(f).filter((k) => k.startsWith('lang_')).map((k) => k.slice(5));
    const rest = Object.fromEntries(Object.entries(f).filter(([k]) => !k.startsWith('lang_')));
    act(() => api('/admin/social/settings', { method: 'POST', body: { ...rest, languages, dms: f.dms === '1', replies_per_hour: Number(f.replies_per_hour) } }), 'Saved.');
  });
  form('socAds', (f) => act(() => api('/admin/social/settings', { method: 'POST', body: { ...f, ads_budget: Number(f.ads_budget || 0) } }), 'Saved.'));
  document.querySelectorAll('[data-stopad]').forEach((b) => { b.onclick = () => act(() => api(`/admin/social/ads/${b.dataset.stopad}`, { method: 'POST', body: { action: 'stop' } }), 'Stopped.'); });
  form('socPlaybook', (f) => act(() => api('/admin/social/playbook', { method: 'POST', body: f }), 'Saved.'));
  form('socNew', (f) => act(() => api('/admin/social/posts', { method: 'POST', body: f }), 'Scheduled.'));
  const nb = document.getElementById('socNewBtn');
  if (nb) nb.onclick = () => { const c = document.getElementById('socNewCard'); c.hidden = !c.hidden; if (!c.hidden) c.scrollIntoView({ behavior: 'smooth', block: 'center' }); };
  document.querySelectorAll('[data-job]').forEach((b) => { b.onclick = () => act(() => api('/admin/social/run', { method: 'POST', body: { job: b.dataset.job } }),
    (r) => ({ plan: `Planned ${r.added} post${r.added === 1 ? '' : 's'}.`, comments: `${r.added} new comment${r.added === 1 ? '' : 's'}.`, learn: r.skipped ? 'Nothing to learn from yet.' : 'Reviewed. The lessons are updated and in your inbox.',
      test: `Connected to ${r.page}${r.instagram ? ` and @${r.instagram}` : ''}.`,
      ads: r.done?.length ? `Done: ${r.done.join(', ')}.` : r.waiting === 'budget' ? 'Nothing new: the budget is used for this month.' : r.waiting === 'posts' ? 'Nothing new: no recent post with results to boost yet.' : r.off ? 'Ads are off (budget 0).' : r.error || 'Nothing to change.' }[b.dataset.job] || 'Done.')); });
  document.querySelectorAll('[data-post]').forEach((c) => {
    const ed = c.querySelector('[data-editor]');
    const val = (k) => c.querySelector(`[data-f="${k}"]`)?.value;
    c.querySelector('[data-edit]').onclick = () => { ed.hidden = !ed.hidden; };
    const hb = c.querySelector('[data-byhand]'); if (hb) hb.onclick = () => { const r = c.querySelector('[data-handrow]'); r.hidden = !r.hidden; };
    c.querySelectorAll('[data-pact]').forEach((b) => { b.onclick = () => {
      const body = { action: b.dataset.pact, ...(ed.hidden && b.dataset.pact !== 'save' ? {} : { caption_fb: val('caption_fb'), caption_ig: val('caption_ig'), image: val('image'), planned_for: val('planned_for'), headline: val('headline'), subline: val('subline') }) };
      act(() => api(`/admin/social/posts/${c.dataset.post}`, { method: 'POST', body }), { approve: 'Approved. It goes out at its time.', publish: 'Posted.', save: 'Saved.', skip: 'Dropped.', retire: 'Dropped. Nova won\'t use it again.', posted_by_hand: 'Marked as posted.' }[b.dataset.pact]);
    }; });
    c.querySelectorAll('[data-copy]').forEach((b) => { b.onclick = async () => {
      const p = byId[c.dataset.post]; const t = b.dataset.copy === 'fb' ? (val('caption_fb') || '').replaceAll('{link}', p.link) : val('caption_ig');
      try { await navigator.clipboard.writeText(t); toast('Copied.'); } catch { toast(t); }
    }; });
    const th = c.querySelector('[data-thumb]'); if (th) th.onclick = () => window.open(byId[c.dataset.post].thumb, '_blank');
  });
  document.querySelectorAll('[data-com]').forEach((c) => c.querySelectorAll('[data-cact]').forEach((b) => { b.onclick = () => {
    act(() => api(`/admin/social/comments/${c.dataset.com}`, { method: 'POST', body: { action: b.dataset.cact, reply_text: c.querySelector('[data-f="reply_text"]')?.value } }),
      { send: 'Replied.', hide: 'Hidden.', skip: 'Kept.', handled: 'Done.' }[b.dataset.cact]);
  }; }));
  const all = document.getElementById('socApproveAll');
  if (all) all.onclick = () => act(() => api('/admin/social/approve-all', { method: 'POST' }), (r) => `Approved ${r.posts + r.comments}.`);
}

views.admin = async ([tab = 'overview', id], qs) => {
  if (me.user.role !== 'admin') return go('#/');
  const info = adminTitle(tab);
  const head = `${adminShell(tab)}<div class="admin-head"><h1>${info ? info[2] : 'Admin'}</h1>${info?.[3] ? `<p class="muted">${info[3]}</p>` : ''}</div>`;
  if (tab === 'overview') return adminOverview(head);
  if (tab === 'messages') return adminMessages(head, qs);
  if (tab === 'meetups') return adminMeetups(head);
  if (tab === 'outreach') return adminOutreach(head, id);
  if (tab === 'social') return adminSocial(head, id);
  if (tab === 'community') return adminCommunity(head, qs);
  if (tab === 'users') {
    const showDemo = qs?.get('demo') === '1';
    const { users, demo_hidden: demoHidden } = await api(`/admin/users${showDemo ? '?demo=1' : ''}`);
    const flags = (u) => [u.demo ? '<span class="chip">Demo</span>' : '', u.test_account ? '<span class="chip warn">Test</span>' : '',
      u.email_verified ? '' : '<span class="chip">Email not confirmed</span>'].join(' ');
    render(`${head}<p class="muted small">${showDemo ? 'Showing demo accounts too. <a href="#/admin/users">Hide them</a>.' : `${demoHidden} demo account${demoHidden === 1 ? ' is' : 's are'} hidden. <a href="#/admin/users?demo=1">Show them</a>.`}
      Tick <strong>Test</strong> for accounts the team made to try the app: they keep working but are left out of every number.</p>
      <div class="card table-wrap"><table><tr><th>Member</th><th>Role</th><th>Rating</th><th>ID</th><th>References</th><th>Background</th><th>Suspended</th><th>Test</th><th>Family Pass</th></tr>
      ${users.map((u) => `<tr><td><a href="#/u/${u.id}">${esc(u.name)}</a> ${flags(u)}<div class="muted small">${esc(u.email)} · ${cname(u.country)}${u.source ? ` · via ${esc(u.source)}` : ''}</div>
        <a class="small" href="#/admin/messages?to=${encodeURIComponent(u.email)}">✉️ Message</a></td>
        <td>${({ aupair: 'Au pair', family: 'Family', ambassador: 'Ambassador or Community Manager', agency: 'Agency', partner_manager: 'Partner manager' })[u.role] || esc(u.role)}</td><td>${u.rating.avg ?? '—'}</td>
        ${['id_verified:id', 'references_checked:references', 'background_checked:background'].map((x) => { const [f, k] = x.split(':');
    return `<td><input type="checkbox" style="width:auto" data-u="${u.id}" data-f="${f}" ${u.verification[k] ? 'checked' : ''}></td>`; }).join('')}
        <td><input type="checkbox" style="width:auto" data-u="${u.id}" data-f="suspended" ${u.suspended ? 'checked' : ''}></td>
        <td>${u.demo ? '' : `<input type="checkbox" style="width:auto" data-u="${u.id}" data-f="test_account" ${u.test_account ? 'checked' : ''}>`}</td>
        <td>${u.role === 'family' ? `<div class="small">${u.pass_ends_at ? `until ${fmtDate(u.pass_ends_at)}` : '<span class="muted">none</span>'}</div>
          <button class="btn ghost sm" data-free="${u.id}">+ Free days</button>` : ''}</td></tr>`).join('')}</table></div>`);
    document.querySelectorAll('[data-free]').forEach((b) => { b.onclick = async () => {
      const days = Number(prompt('How many free days of the Family Pass?', '30'));
      if (!(days > 0)) return;
      try { await api(`/admin/users/${b.dataset.free}`, { method: 'POST', body: { grant_pass_days: days } }); toast('Free days added'); route(); }
      catch (e) { toast(e.message); }
    }; });
    document.querySelectorAll('[data-u]').forEach((cb) => { cb.onchange = async () => {
      await api(`/admin/users/${cb.dataset.u}`, { method: 'POST', body: { [cb.dataset.f]: cb.checked } }); toast('Saved');
      if (cb.dataset.f === 'test_account') route();
    }; });
    return;
  }
  if (tab === 'contacts') {
    // Contact details: enforced automatically. This page is the log, with Restore and Delete now for suspended accounts.
    const d = await api('/admin/contacts');
    const a = d.auto; const ls = a.last_scan; const ps = a.photo_scan;
    const role = (r) => (r === 'aupair' ? 'Au pair' : r === 'family' ? 'Family' : r);
    const iso = (s) => fmtTime(String(s).replace('T', ' ').replace(/\..*$/, '').replace(/Z$/, ''));
    const src = { text: 'profile', photo: 'photo', chat: 'message' };
    render(`${head}
      <div class="card"><p style="margin-top:0">This runs by itself. Profiles, photos and messages with phone numbers, emails, links or social handles are refused when people try to save or send them, and every hour the scan cleans what is already there.
        A first offence gets a warning from Badji (in the app and by email). The 2nd suspends the account for 2 weeks, the 3rd and 4th for 4 weeks each, and the 5th bans it for good. Suspensions end by themselves; you can lift one early here.
        Messages between people who confirmed a placement together are allowed.</p>
        <p class="small muted" style="margin:0">Photo check: ${a.photo_check ? '<span class="chip">on</span>' : '<span class="chip warn">off: set ANTHROPIC_API_KEY on the server</span>'}
        · Last scan: ${ls.at ? `${iso(ls.at)}, ${ls.cleaned} cleaned, ${ls.warned} warned, ${ls.suspended} suspended` : 'not yet (runs a minute after start-up, then hourly)'}
        ${ps.finished_at ? ` · Photos checked last run: ${ps.done}${ps.failed ? ` (${ps.failed} failed)` : ''}` : ''}${ps.running ? ` · Checking photos: ${ps.done} of ${ps.total}` : ''}
        ${ps.error ? ` <span class="chip warn">${esc(ps.error)}</span>` : ''} <button class="btn ghost sm" id="ctScan">Scan now</button></p></div>
      <h2 class="section-title">Suspended and banned (${d.suspended.length})</h2>
      <div class="card">${d.suspended.map((s) => `<div style="border-top:1px solid var(--line);padding:10px 0"><div class="spread"><div><a href="#/u/${s.user.id}"><strong>${esc(s.user.name)}</strong></a>
          <span class="muted small">${role(s.user.role)} · ${esc(s.user.email)}</span><div class="small">Offence ${s.level} · ${s.banned ? `<strong>banned</strong> ${fmtTime(s.suspended_at)}` : `suspended ${fmtTime(s.suspended_at)} until <strong>${fmtTime(s.until)}</strong>`}</div></div>
          <div class="row"><button class="btn sm" data-ctrestore="${s.user.id}">${s.banned ? 'Lift ban' : 'Lift now'}</button><button class="btn danger sm" data-ctdel="${s.user.id}" data-name="${esc(s.user.name)}">Delete account</button></div></div>
          <ul class="small">${s.attempts.map((x) => `<li>${fmtTime(x.created_at)} (${src[x.source] || esc(x.source)}): ${esc(x.detail)}</li>`).join('')}</ul></div>`).join('') || '<div class="empty">Nobody suspended.</div>'}</div>
      <div class="cols-2"><div><h2 class="section-title">Warnings (${d.warned.length})</h2>
      <div class="card">${d.warned.map((w) => `<div class="small" style="border-top:1px solid var(--line);padding:8px 0"><a href="#/u/${w.id}">${esc(w.name)}</a> · ${role(w.role)} · ${fmtTime(w.created_at)} · ${w.detail.how === 'removed' ? 'removed by the scan' : `blocked ${src[w.source] || ''}`} · email ${esc(w.email_status || '—')}
        <div class="muted">${(w.detail.items || []).map(esc).join(' · ')}</div></div>`).join('') || '<div class="empty">No warnings yet.</div>'}
        ${d.warned.some((w) => w.email_status === 'failed') ? '<button class="btn ghost sm" id="ctResume">Email the rest</button>' : ''}</div></div>
      <div><h2 class="section-title">Refused after a warning (${d.attempts.length})</h2>
      <div class="card">${d.attempts.map((x) => `<div class="small" style="border-top:1px solid var(--line);padding:8px 0"><a href="#/u/${x.id}">${esc(x.name)}</a> · ${fmtTime(x.created_at)} · ${src[x.source] || esc(x.source)}
        <div class="muted">${esc(x.detail)}</div></div>`).join('') || '<div class="empty">None.</div>'}</div></div></div>`);
    document.getElementById('ctScan').onclick = async () => { toast('Scanning…'); try { const r = await api('/admin/contacts/scan', { method: 'POST' }); toast(`Done: ${r.cleaned} cleaned, ${r.warned} warned, ${r.suspended} suspended.`); views.admin(['contacts']); } catch (e) { toast(e.message); } };
    document.getElementById('ctResume')?.addEventListener('click', async () => { await api('/admin/contacts/emails/resume', { method: 'POST' }); toast('Sending'); });
    document.querySelectorAll('[data-ctrestore]').forEach((b) => { b.onclick = async () => {
      await api(`/admin/contacts/${b.dataset.ctrestore}/restore`, { method: 'POST' }); toast('Lifted'); views.admin(['contacts']); }; });
    document.querySelectorAll('[data-ctdel]').forEach((b) => { b.onclick = async () => {
      if (!confirm(`Delete ${b.dataset.name}'s account now? Their profile, photos, matches, chats and placements are removed and they are not emailed. This can't be undone.`)) return;
      try { await api(`/admin/contacts/${b.dataset.ctdel}/delete`, { method: 'POST', body: { confirm: true } }); toast('Account deleted'); views.admin(['contacts']); } catch (e) { toast(e.message); } }; });
    return;
  }
  if (tab === 'reports') {
    const { reports } = await api('/admin/reports');
    render(`${head}<div class="card">${reports.map((r) => `<div style="border-top:1px solid var(--line);padding:12px 0">
      <div class="spread"><strong>${r.meetup_id ? 'Meetup' : r.review_id ? 'Review' : 'Profile'} report</strong><span class="chip ${r.status === 'open' ? 'warn' : ''}">${r.status}</span></div>
      <div class="small muted">by ${esc(r.reporter_name)} · ${fmtTime(r.created_at)}${r.target_user_id ? ` · about <a href="#/u/${r.target_user_id}">${esc(r.target_name)}</a>` : ''}</div>
      <p style="margin:6px 0">${esc(r.reason)}</p>${r.review_comment ? `<div class="alert info small">Review: “${esc(r.review_comment)}” ${r.review_hidden ? '(hidden)' : ''}</div>` : ''}${r.meetup_id ? `<div class="alert info small">Meetup: “${esc(r.meetup_title)}” (${esc(r.meetup_status)}) · <a href="#/admin/meetups">Meetups</a></div>` : ''}
      ${r.status === 'open' ? `<div class="row">${r.review_id ? `<button class="btn danger sm" data-rep="${r.id}" data-hide="1">Hide review & resolve</button>` : ''}${r.meetup_id ? `<button class="btn danger sm" data-rep="${r.id}" data-hidemeetup="1">Hide meetup & resolve</button>` : ''}
        <button class="btn sm" data-rep="${r.id}">Resolve</button><button class="btn ghost sm" data-rep="${r.id}" data-dismiss="1">Dismiss</button></div>` : ''}</div>`).join('')
      || '<div class="empty">No reports. 🎉</div>'}</div>`);
    document.querySelectorAll('[data-rep]').forEach((b) => { b.onclick = async () => {
      await api(`/admin/reports/${b.dataset.rep}`, { method: 'POST', body: { status: b.dataset.dismiss ? 'dismissed' : 'resolved', ...(b.dataset.hide ? { hide_review: true } : {}), ...(b.dataset.hidemeetup ? { hide_meetup: true } : {}) } });
      views.admin(['reports']);
    }; });
    return;
  }
  if (tab === 'waitlist') {
    const w = await api('/admin/waitlist');
    const role = (r) => (r === 'aupair' ? 'Au pair' : r === 'family' ? 'Family' : '—');
    render(`${head}<div class="card spread" style="padding:14px 20px"><p style="margin:0"><strong style="font-size:1.4rem">${w.total}</strong> people want to hear when the apps launch.</p><a class="btn ghost sm" href="/api/admin/waitlist.csv">⬇ Download as a spreadsheet (CSV)</a></div>
      <div class="card card-accent"><h2>🚀 Launch email</h2><div id="launchEmail" class="muted small">Loading…</div></div>
      <div class="cols-2"><div class="card"><h2>Turn the waitlist into profiles</h2><div id="accountInvites" class="muted small">Loading…</div></div>
      <div class="card"><h2>Invite families to make their profile now</h2><div id="profileInvites" class="muted small">Loading…</div></div></div>
      <h2 class="section-title">Who is on the waitlist</h2>
      ${w.early_bonus ? `<div class="card"><h2>Early family bonus</h2><p><strong>${w.early_bonus.taken}</strong> of ${w.early_bonus.cap} spots taken (${w.early_bonus.accounts} with an account), <strong>${w.early_bonus.redeemed}</strong> used.
        ${w.early_bonus.open ? 'Open to new families.' : 'Closed to new families.'} ${w.early_bonus.launch_date ? `Launch date ${esc(w.early_bonus.launch_date)}; families can use their ${w.early_bonus.days} days until ${esc(w.early_bonus.use_by)}.` : 'Set LAUNCH_DATE to close it at launch and start the 12 months families have to use it.'}</p></div>` : ''}
      ${w.gifts?.saved ? `<div class="card"><h2>Gift days</h2><p>From ambassador codes: <strong>${w.gifts.saved}</strong> families have them saved, <strong>${w.gifts.redeemed}</strong> used.</p></div>` : ''}
      <div class="cols-2"><div class="card"><h2>By role</h2><table>${w.by_role.map((r) => `<tr><td>${role(r.role)}</td><td>${r.n}</td></tr>`).join('')}</table></div>
      <div class="card"><h2>By browser region</h2><table>${w.by_country.map((r) => `<tr><td>${cname(r.country) || '—'}</td><td>${r.n}</td></tr>`).join('')}</table></div>
      <div class="card"><h2>By flyer or ad</h2><table>${w.by_source.map((r) => `<tr><td>${esc(r.source || 'Website')}</td><td>${r.n}</td></tr>`).join('')}</table></div></div>
      <div class="card"><h2>Accounts by flyer or ad</h2><p class="muted small">People who created an account, by the link they came from.</p>
        <table><tr><th>Source</th><th>Families</th><th>Au pairs</th></tr>${(w.signups_by_source || []).map((r) => `<tr><td>${esc(r.source || 'Website')}</td><td>${r.families}</td><td>${r.aupairs}</td></tr>`).join('')}</table></div>
      <div class="card table-wrap"><h2>Latest</h2><table><tr><th>Email</th><th>Role</th><th>Region</th><th>Language</th><th>Source</th><th>Joined</th></tr>
      ${w.people.map((p) => `<tr><td>${esc(p.email)}</td><td>${role(p.role)}</td><td>${cname(p.country) || '—'}</td><td>${esc(LANGUAGES[p.lang] || p.lang)}</td><td>${esc(p.source || '—')}</td><td>${fmtTime(p.created_at)}</td></tr>`).join('') || '<tr><td colspan="6" class="muted">Nobody yet.</td></tr>'}</table></div>`);
    adminAccountInvites(); adminProfileInvites();
    return adminLaunchEmail();
  }
  if (tab === 'ambassadors') return adminAmbassadors(head, id, qs);
  if (tab === 'partners') {
    const { offers, slots } = await api('/admin/partner-offers');
    const stepName = { insurance: 'Insurance step', travel: 'Book travel', language: 'Language course', arrival: 'Arrival and local registration', sponsor: 'Visa sponsor or agency' };
    const form = (o = {}) => `<form class="card" data-offer="${o.id || ''}"><div class="form-grid">
        <div class="field"><label>Partner</label><input name="name" required value="${esc(o.name || '')}" placeholder="Wise"></div>
        <div class="field"><label>Checklist step</label><select name="slot">${options(Object.fromEntries(slots.map((k) => [k, stepName[k] || k])), o.slot || 'arrival', null)}</select></div>
        <div class="field"><label>Shown to</label><select name="audience">${options({ both: 'Both', aupair: 'Au pairs', family: 'Families' }, o.audience || 'both', null)}</select></div>
        <div class="field"><label>Countries (codes, empty = all)</label><input name="countries" value="${esc((o.countries || []).join(', '))}" placeholder="SE, DE"></div></div>
      <div class="field"><label>Affiliate link (https://…)</label><input name="url" required value="${esc(o.url || '')}"></div>
      <div class="field"><label>One line under the step</label><input name="blurb" maxlength="200" value="${esc(o.blurb || '')}" placeholder="Send pocket money home with low fees"></div>
      <div class="field"><label>Referral email (optional): people who tap "Get help" and agree are sent here with a referral code</label><input name="lead_email" type="email" value="${esc(o.lead_email || '')}" placeholder="partners@agency.com"></div>
      <div class="row"><label class="check"><input type="checkbox" name="active" ${o.id && !o.active ? '' : 'checked'}> Active</label>
        <button class="btn sm">${o.id ? 'Save' : 'Add partner offer'}</button>${o.id ? `<button type="button" class="btn ghost sm" data-del="${o.id}">Delete</button>
        <span class="muted small">${o.clicks_this_month} clicks this month · ${o.clicks} in total</span>` : ''}</div></form>`;
    render(`${head}<p class="muted">Affiliate links shown on placement checklist steps. People leave through PairMundo's own link, so every click is counted here; sales and commission are in each partner's dashboard.</p>
      ${form()}${offers.map(form).join('')}`);
    document.querySelectorAll('[data-offer]').forEach((f) => { f.onsubmit = async (e) => {
      e.preventDefault();
      const body = { ...formData(f), active: f.active.checked };
      try {
        await api(f.dataset.offer ? `/admin/partner-offers/${f.dataset.offer}` : '/admin/partner-offers', { method: f.dataset.offer ? 'PUT' : 'POST', body });
        toast('Saved'); views.admin(['partners']);
      } catch (err) { toast(err.message); }
    }; });
    document.querySelectorAll('[data-del]').forEach((b) => { b.onclick = async () => {
      if (!confirm('Delete this partner offer and its click counts?')) return;
      await api(`/admin/partner-offers/${b.dataset.del}`, { method: 'DELETE' }); toast('Deleted'); views.admin(['partners']);
    }; });
    return;
  }
  if (tab === 'referrals') {
    const { referrals, statuses } = await api('/admin/referrals');
    const label = { referred: 'Referred', in_process: 'In process', started: 'Started', not_going: 'Not going' };
    render(`${head}<p class="muted">People who asked a partner agency for help and agreed to share their details. A referral turns to Started when their placement on PairMundo starts; set it by hand for starts the agency reports. Invoice agencies for the Started ones each month.</p>
      <div class="card table-wrap"><table><tr><th>Code</th><th>Agency</th><th>Person</th><th>Stay in</th><th>Referred</th><th>Started</th><th>Status</th></tr>
      ${referrals.map((r) => `<tr><td>${esc(r.code)}</td><td>${esc(r.agency)}</td><td>${r.user_id ? `<a href="#/u/${r.user_id}">${esc(r.user_name)}</a> · ${esc(r.user_email)} · ${esc(r.user_role)}` : '<span class="muted">Deleted account</span>'}</td>
        <td>${cname(r.host_country) || '—'}</td><td>${fmtTime(r.created_at)}</td><td>${r.started_at ? fmtTime(r.started_at) : '—'}</td>
        <td><select data-referral="${r.id}">${options(Object.fromEntries(statuses.map((k) => [k, label[k] || k])), r.status, null)}</select></td></tr>`).join('') || '<tr><td colspan="7" class="muted">No referrals yet.</td></tr>'}</table></div>`);
    document.querySelectorAll('[data-referral]').forEach((sel) => { sel.onchange = async () => {
      try { await api(`/admin/referrals/${sel.dataset.referral}`, { method: 'PUT', body: { status: sel.value } }); toast('Saved'); views.admin(['referrals']); } catch (err) { toast(err.message); }
    }; });
    return;
  }
  if (tab === 'certificates') {
    const { proofs } = await api('/admin/certificates');
    render(`${head}<p class="muted">Compare each file with what the au pair wrote. Approving adds a ✔ to the certificate on their profile. The file is deleted either way.</p>
      ${proofs.map((p) => `<div class="card cert-review" data-u="${p.user_id}" data-k="${p.kind}"><div class="spread"><div><strong><a href="#/u/${p.user_id}">${esc(p.name)}</a></strong>
        <span class="muted small">${esc(p.email)} · sent ${fmtTime(p.created_at)}</span>
        <div>${CERTS[p.kind] ? `${CERTS[p.kind][0]} ${CERTS[p.kind][1]}` : esc(p.kind)}${p.detail ? `: <strong>${esc(p.detail)}</strong>` : ''}</div></div>
        <div class="row"><button class="btn sm" data-ok>✔ Approve</button><button class="btn ghost sm" data-no>✖ Reject</button></div></div>
        <div class="cert-file muted small">Loading file…</div></div>`).join('') || '<div class="empty">No certificates waiting. 🎉</div>'}`);
    document.querySelectorAll('.cert-review').forEach(async (card) => {
      const { u, k } = card.dataset;
      const decide = async (status, note) => { await api(`/admin/certificates/${u}/${k}`, { method: 'POST', body: { status, note } }); toast('Saved'); views.admin(['certificates']); };
      card.querySelector('[data-ok]').onclick = () => decide('verified');
      card.querySelector('[data-no]').onclick = () => { const note = prompt('Why? The au pair sees this, e.g. "The name is not readable."'); if (note !== null) decide('rejected', note); };
      // The file needs the admin's sign-in, so it is fetched and shown from memory rather than linked.
      const res = await fetch(`/api/admin/certificates/${u}/${k}/file`, { credentials: 'same-origin' });
      const box = card.querySelector('.cert-file');
      if (!res.ok) { box.textContent = 'File not found.'; return; }
      const url = URL.createObjectURL(await res.blob());
      box.innerHTML = res.headers.get('content-type') === 'application/pdf' ? `<iframe src="${url}" title="Certificate" class="cert-pdf"></iframe>` : `<img src="${url}" alt="Certificate" class="cert-img">`;
    });
    return;
  }
  if (tab === 'affiliations') {
    const { orgs, affiliations } = await api('/admin/affiliations');
    render(`${head}<p class="muted">Memberships agencies say they have. Check each one on the organisation's member list (or ask for proof) before approving: approved ones show as a badge on the agency and on its au pairs' profiles.</p>
      ${affiliations.map((f) => `<div class="card spread"><div><strong>${esc(f.agency)}</strong> <span class="muted small">${esc(f.country || '')}${f.website ? ` · <a href="${esc(f.website)}" target="_blank" rel="noopener">${esc(f.website)}</a>` : ''}</span>
        <div>🏅 ${esc(f.org_name)}${orgs[f.org] ? ` <span class="muted small">(${esc(orgs[f.org].name)} · <a href="${esc(orgs[f.org].site)}" target="_blank" rel="noopener">site</a>)</span>` : ''}</div>
        <div class="small">${f.member_ref ? `Member no. ${esc(f.member_ref)} · ` : ''}${f.proof_url ? `<a href="${esc(f.proof_url)}" target="_blank" rel="noopener">${esc(f.proof_url)}</a> · ` : ''}sent ${fmtTime(f.created_at)}${f.note ? ` · ${esc(f.note)}` : ''}</div></div>
        <div class="row">${f.status === 'pending' ? '' : `<span class="chip ${f.status === 'verified' ? 'ok' : 'warn'}">${f.status}</span>`}
          <button class="btn sm" data-aff="${f.id}" data-status="verified">✔ Approve</button><button class="btn ghost sm" data-aff="${f.id}" data-status="rejected">✖ Reject</button></div></div>`).join('')
      || '<div class="empty">No memberships to check.</div>'}`);
    document.querySelectorAll('[data-aff]').forEach((b) => { b.onclick = async () => {
      const note = b.dataset.status === 'rejected' ? prompt('Why? The agency sees this, e.g. "Not on the IAPA member list."') : null;
      if (b.dataset.status === 'rejected' && note === null) return;
      try { await api(`/admin/affiliations/${b.dataset.aff}`, { method: 'POST', body: { status: b.dataset.status, note } }); toast('Saved'); views.admin(['affiliations']); } catch (err) { toast(err.message); }
    }; });
    return;
  }
  if (tab === 'placements') {
    const { placements } = await api('/placements');
    return render(`${head}<div class="card">${placements.map(placementRow).join('') || '<div class="empty">No placements yet.</div>'}</div>`);
  }
  if (tab === 'programs') {
    const { programs } = await api('/programs');
    const fields = [['min_age', 'Min age'], ['max_age', 'Max age'], ['max_weekly_hours', 'Max h/week'], ['max_daily_hours', 'Max h/day'],
      ['min_pocket_money', 'Min pocket money'], ['min_months', 'Min months'], ['max_months', 'Max months']];
    render(`${head}<p class="muted">Edit the rules the platform enforces. Changes apply to all new compliance checks immediately.</p>
      ${programs.map((p) => `<form class="card" data-prog="${p.code}"><div class="spread"><h3>${cname(p.code)} <span class="muted small">(${p.currency})</span></h3>
        <span class="muted small">last reviewed ${esc(p.last_reviewed)}</span></div>
        <div class="form-grid">${fields.map(([k, l]) => `<div class="field"><label>${l}</label><input type="number" step="any" name="${k}" value="${p[k] ?? ''}"></div>`).join('')}</div>
        <div class="form-grid"><div class="field"><label>Status</label><select name="status">${options({ open: 'Open', paused: 'Paused (visas stalled)', closed: 'Closed (no route)' }, p.status, null)}</select></div></div>
        <div class="field"><label>Status note</label><input name="status_note" value="${esc(p.status_note)}"></div>
        <div class="field"><label>Visa / route</label><input name="visa" value="${esc(p.visa)}"></div>
        <div class="field"><label>Pocket money note</label><input name="pocket_money_note" value="${esc(p.pocket_money_note)}"></div>
        <label class="check"><input type="checkbox" name="agency_required" ${p.agency_required ? 'checked' : ''}> Agency/sponsor required</label>
        <label class="check"><input type="checkbox" name="eu_eea_only" ${p.eu_eea_only ? 'checked' : ''}> When closed, EU/EEA citizens can still come</label>
        <button class="btn sm" style="margin-top:10px">Save ${esc(p.name)}</button></form>`).join('')}`);
    document.querySelectorAll('[data-prog]').forEach((f) => { f.onsubmit = async (e) => {
      e.preventDefault();
      const v = formData(f);
      const body = { visa: v.visa, pocket_money_note: v.pocket_money_note, agency_required: f.agency_required.checked ? 1 : 0,
        status: v.status, status_note: v.status_note, eu_eea_only: f.eu_eea_only.checked ? 1 : 0 };
      for (const [k] of fields) body[k] = v[k] === '' ? null : Number(v[k]);
      try { await api(`/programs/${f.dataset.prog}`, { method: 'PUT', body }); toast('Program updated'); } catch (err) { toast(err.message); }
    }; });
  }
};

/** Approve or reject buttons for a flyer count a distributor sent. */
const reviewControls = (s) => `<span class="row" style="gap:6px;flex-wrap:nowrap"><input type="number" min="1" max="${s.flyers}" step="1" value="${s.flyers}" data-approve-n="${s.id}" style="width:90px" title="Flyers to approve">
  <button class="btn sm" data-approve="${s.id}">Approve</button><button class="btn ghost sm" data-reject="${s.id}">Reject</button></span>`;
function wireReviews(ambId, reload, only = null) {
  const review = async (sid, body) => {
    try {
      const r = await api(`/admin/ambassadors/${ambId}/sessions/${sid}/review`, { method: 'POST', body });
      toast(body.decision === 'reject' ? 'Rejected. They can see why.' : r.payout?.status === 'paid' ? `Approved and paid ${kr(r.payout.amount_ore)} to their account.`
        : r.payout?.status === 'failed' ? `Approved, but the payout failed: ${r.payout.error}` : 'Approved. It is now owed to them.');
      reload();
    }
    catch (err) { toast(err.message); }
  };
  const mine = (b, k) => only == null || Number(b.dataset[k]) === only;
  document.querySelectorAll('[data-approve]').forEach((b) => { if (mine(b, 'approve')) b.onclick = () => review(b.dataset.approve, { decision: 'approve', flyers: document.querySelector(`[data-approve-n="${b.dataset.approve}"]`)?.value }); });
  document.querySelectorAll('[data-reject]').forEach((b) => { if (mine(b, 'reject')) b.onclick = () => {
    const note = prompt('Why is it not approved? They see this, so they know what to fix.');
    if (note?.trim()) review(b.dataset.reject, { decision: 'reject', note });
  }; });
}
const kindChip = (a) => `${({ agency: '<span class="chip">Agency</span>', distributor: '<span class="chip">Flyer distributor</span>' })[a.kind] || ''}${a.demo ? ' <span class="chip">Demo</span>' : ''}`;
/** Shows the flyer pay fields only when the type is flyer distributor. */
const spaceFields = (form) => ({ ...Object.fromEntries(['closed_network', 'mask_contacts', 'covers_pass', 'approve_families', 'share_aupairs', 'takes_families', 'earns_rewards'].map((k) => [k, form[k].checked])), pilot_until: form.pilot_until.value });
function wireKind(form) {
  const sync = () => { form.querySelector('.distOnly').hidden = form.kind.value !== 'distributor'; form.querySelector('.agencyOnly').hidden = form.kind.value !== 'agency'; };
  form.kind.onchange = sync;
}
// Message members: pick a group (or named people), write once, see who it reaches, send yourself a test, then send.
async function adminMessages(head, qs) {
  const d = await api('/admin/messages');
  const to = qs?.get('to') || '';
  const who = (a) => (a.people ? `${a.people}` : [(a.roles || []).map((r) => d.roles[r]).join(', '), a.country ? cname(a.country) : '', a.city || '', a.agency ? `code ${a.agency}` : ''].filter(Boolean).join(' · '));
  render(`${head}
    <div class="card"><h2>✍️ Write a message</h2>
      <p class="muted small">Each person gets it in their notifications, as a push on their phone and as a card at the top of the app until they close it. Tick "Also email it" to send an email too, with a picture, a button and an unsubscribe link. Demo and suspended accounts never get it. Nothing goes out until you press Send.</p>
      <div class="row" style="margin-bottom:10px"><label class="row small" style="gap:6px"><input type="radio" name="msgMode" value="group" style="width:auto" ${to ? '' : 'checked'}> A group</label>
        <label class="row small" style="gap:6px"><input type="radio" name="msgMode" value="people" style="width:auto" ${to ? 'checked' : ''}> Named people</label></div>
      <div id="msgGroup" ${to ? 'hidden' : ''}>
        <div class="row" style="flex-wrap:wrap;gap:12px">${Object.entries(d.roles).map(([k, v]) => `<label class="row small" style="gap:6px"><input type="checkbox" class="msgRole" value="${k}" style="width:auto" ${['family', 'aupair'].includes(k) ? 'checked' : ''}> ${v}</label>`).join('')}</div>
        <div class="row" style="flex-wrap:wrap;gap:8px;margin-top:8px">
          <select id="msgCountry" style="flex:1;min-width:160px"><option value="">Every country</option>${d.countries.map((c) => `<option value="${esc(c.country)}">${cname(c.country)} (${c.n})</option>`).join('')}</select>
          <input id="msgCity" placeholder="City (optional), e.g. Stockholm" style="flex:1;min-width:160px">
          <select id="msgAgency" style="flex:1;min-width:160px"><option value="">Any agency or none</option>${d.agencies.map((a) => `<option value="${esc(a.code)}">Joined with ${esc(a.name)} (${esc(a.code)})</option>`).join('')}</select></div>
      </div>
      <div id="msgPeople" ${to ? '' : 'hidden'}><div class="field"><label>Their emails, one per line</label><textarea id="msgEmails" rows="3" placeholder="anna@example.com">${esc(to)}</textarea></div></div>
      <div id="msgReach" class="alert info small" style="margin-top:10px">Counting…</div>
      <div class="field"><label>Message <span class="muted small">({name} becomes each person's first name)</span></label><textarea id="msgText" rows="5" maxlength="1500">${esc(to ? 'Hi {name},\n\n\n\nBadji' : d.sample)}</textarea></div>
      <div class="field"><label>Link to open (optional)</label><input id="msgLink" placeholder="#/discover or https://…"><p class="muted small">An app page such as #/discover, #/profile, #/likes, #/agency, or a web address.</p></div>
      <label class="row small" style="gap:6px"><input type="checkbox" id="msgEmail" style="width:auto"> Also email it</label>
      <div id="msgEmailBox" hidden style="margin-top:8px">
        <div class="field"><label>Email subject</label><input id="msgSubject" maxlength="120" placeholder="🎄 Spot PairMundo this Christmas and win"></div>
        <label class="small">Picture at the top of the email</label>
        <div class="row" style="flex-wrap:wrap;gap:8px;margin:6px 0 10px">${d.images.map((im, i) => `<label style="cursor:pointer;text-align:center"><input type="radio" name="msgImage" value="${esc(im.file)}" ${i ? '' : 'checked'} style="width:auto;display:block;margin:0 auto 4px"><img src="${esc(im.url)}" alt="" style="width:120px;height:72px;object-fit:cover;border-radius:8px;border:1px solid var(--line)"></label>`).join('')}</div>
      </div>
      <div class="field" style="margin-top:10px"><label>⏰ Send later (optional, your time)</label><input id="msgAt" type="datetime-local" style="width:auto">
        <p class="muted small">Leave empty to send now. With a time, it goes out by itself then, to whoever matches at that moment.</p></div>
      <div id="msgErr"></div>
      <div class="row" style="margin-top:10px"><button class="btn ghost sm" id="msgTest">Send me a test</button><button class="btn sm" id="msgSend">Send</button></div>
    </div>
    ${d.scheduled?.length ? `<div class="card" id="msgScheduled"><h2>⏰ Scheduled</h2>${scheduledTable(d.scheduled, 'Message')}</div>` : ''}
    <div class="card"><h2>Sent messages</h2>${d.job.error ? `<div class="alert warning small">Emails stopped: ${esc(d.job.error)}. <button class="btn sm" id="msgResume">Email the rest</button></div>` : ''}
      ${d.history.length ? `<div class="table-wrap"><table><tr><th>Sent</th><th>To</th><th>Message</th><th>People</th><th>Closed the card</th><th>Emails</th></tr>
      ${d.history.map((h) => `<tr><td class="small">${fmtTime(h.created_at)}</td><td class="small">${esc(who(h.audience))}</td><td class="small">${h.subject ? `<strong>${esc(h.subject)}</strong><br>` : ''}${esc(h.text.slice(0, 140))}${h.text.length > 140 ? '…' : ''}</td>
        <td>${h.sent}</td><td>${h.seen}</td><td class="small">${h.email ? `${h.emailed} sent${h.email_pending ? `, ${h.email_pending} waiting` : ''}` : '—'}</td></tr>`).join('')}</table></div>` : '<p class="muted">Nothing sent yet.</p>'}</div>`);
  const $ = (id) => document.getElementById(id);
  const mode = () => document.querySelector('input[name=msgMode]:checked').value;
  const audience = () => (mode() === 'people' ? { people: $('msgEmails').value }
    : { roles: [...document.querySelectorAll('.msgRole:checked')].map((c) => c.value), country: $('msgCountry').value, city: $('msgCity').value.trim(), agency: $('msgAgency').value });
  let reach = null; let timer = null;
  const count = () => { clearTimeout(timer); timer = setTimeout(async () => {
    try {
      reach = await api('/admin/messages/preview', { method: 'POST', body: { audience: audience() } });
      const roles = Object.entries(reach.by_role).map(([r, n]) => `${n} ${d.roles[r].toLowerCase()}`).join(', ');
      $('msgReach').innerHTML = reach.count ? `Goes to <strong>${reach.count}</strong> ${reach.count === 1 ? 'person' : 'people'}${roles ? ` (${roles})` : ''}. ${reach.with_phone} have the app on their phone for the push.
        ${$('msgEmail').checked ? `<strong>${reach.emailable}</strong> can get the email${reach.opted_out ? ` (${reach.opted_out} unsubscribed)` : ''}.` : ''}
        <div class="muted">${reach.sample.map((u) => esc(u.name)).join(', ')}${reach.count > reach.sample.length ? ', …' : ''}</div>`
        : 'Nobody matches yet.';
      if (reach.missing.length) $('msgReach').innerHTML += `<div>No account for: ${reach.missing.map(esc).join(', ')}</div>`;
    } catch (e) { $('msgReach').textContent = e.message; }
  }, 250); };
  document.querySelectorAll('input[name=msgMode]').forEach((r) => { r.onchange = () => { $('msgGroup').hidden = mode() !== 'group'; $('msgPeople').hidden = mode() !== 'people'; count(); }; });
  document.querySelectorAll('.msgRole, #msgCountry, #msgAgency').forEach((el) => { el.onchange = count; });
  $('msgCity').oninput = count; $('msgEmails').oninput = count;
  $('msgEmail').onchange = () => { $('msgEmailBox').hidden = !$('msgEmail').checked; count(); };
  count();
  const body = () => ({ text: $('msgText').value, link: $('msgLink').value.trim(), email: $('msgEmail').checked, subject: $('msgSubject').value.trim(),
    image: document.querySelector('input[name=msgImage]:checked')?.value, audience: audience(), send_at: $('msgAt').value ? new Date($('msgAt').value).toISOString() : undefined });
  $('msgAt').oninput = () => { $('msgSend').textContent = $('msgAt').value ? 'Schedule' : 'Send'; };
  if ($('msgScheduled')) wireCancel($('msgScheduled'), () => views.admin(['messages']));
  const fail = (e) => { $('msgErr').innerHTML = `<div class="alert error">${esc(e.message)}</div>`; };
  $('msgTest').onclick = async () => { $('msgErr').innerHTML = '';
    try { const r = await api('/admin/messages/test', { method: 'POST', body: body() }); toast(`Test sent to you (${r.to}) in the app and by email.`); refreshMe().then(renderNav); } catch (e) { fail(e); } };
  $('msgSend').onclick = async () => {
    $('msgErr').innerHTML = '';
    if (!reach?.count) return fail(new Error('Nobody matches who you picked.'));
    const b = body();
    if (b.send_at ? !confirm(`Schedule this message for ${localTime(b.send_at)}? It goes to whoever matches then (${reach.count} people right now). You can cancel it until then.`)
      : !confirm(`Send this message to ${reach.count} ${reach.count === 1 ? 'person' : 'people'} now${b.email ? `, and email ${reach.emailable}` : ''}? They are notified straight away, and this cannot be undone.`)) return;
    $('msgSend').disabled = true;
    try { const r = await api('/admin/messages', { method: 'POST', body: b }); toast(r.scheduled ? `Scheduled for ${localTime(r.run_at)}.` : `Sent to ${r.sent}${r.emailing ? `. Emailing ${r.emailing} now` : ''}.`); if (location.hash === '#/admin/messages') views.admin(['messages']); else go('#/admin/messages'); }
    catch (e) { $('msgSend').disabled = false; fail(e); }
  };
  if ($('msgResume')) $('msgResume').onclick = async () => { try { const r = await api('/admin/messages/resume', { method: 'POST' }); toast(`Emailing ${r.pending} more`); } catch (e) { toast(e.message); } };
}
/** Self sign-up, extra logins, the agreement, reward payouts and agency billing, on one agency's or ambassador's admin page. */
function partnerAdminCard(a) {
  const b = a.billing;
  return `<div class="card"><h3>Account</h3>
    <p>${a.self_signup ? `Signed up by themselves on ${fmtDate(a.created_at)}. ${a.reviewed_at ? `✓ Reviewed ${fmtDate(a.reviewed_at)}.` : '<span class="chip ok">New</span> <button class="btn sm" id="markReviewed">Mark reviewed</button>'}` : 'Added by the admin.'}
      To stop the code working, untick Active under Details.</p>
    ${a.kind === 'ambassador' ? `<p>Ambassador agreement: ${a.agreed_at ? `✓ ${esc(a.agreement || 'accepted')} (${fmtDate(a.agreed_at)})` : '<span class="chip warn">Not accepted yet</span>: they earn nothing until they accept it on their page.'}</p>` : ''}
    ${a.logins?.length ? `<h4>Other logins</h4><table>${a.logins.map((l) => `<tr><td>${esc(l.name)} <span class="muted small">${esc(l.email)}</span></td><td>${l.status === 'active' ? 'Active' : '<span class="chip">Asked to join</span>'}</td>
      <td>${l.status === 'pending' ? `<button class="btn sm" data-alogin="${l.id}" data-d="approve">Approve</button> <button class="btn ghost sm" data-alogin="${l.id}" data-d="decline">Decline</button>` : `<button class="btn ghost sm" data-alogin="${l.id}" data-d="remove">Remove</button>`}</td></tr>`).join('')}</table>` : ''}
    ${a.earns ? `<h4>Reward payouts</h4><p class="small">${a.stripe_account ? (a.payouts_ready ? '✓ Their Stripe account is ready. Last month\'s rewards go out automatically each month.' : 'They started setting up their Stripe account.') : 'No payout account yet. They set it up from their page; until then, pay them yourself and use Mark as paid.'}</p>
      ${a.payouts_ready && a.stats.owed_cents > 0 ? `<button class="btn sm" id="payRewards">Pay everything owed now (${usd(a.stats.owed_cents)})</button>` : ''}
      ${a.reward_payouts?.length ? `<table>${a.reward_payouts.map((p) => `<tr><td>${fmtTime(p.created_at)}</td><td>${usd(p.amount_cents)}${p.currency !== 'usd' ? ` → ${(p.amount_sent / 100).toFixed(2)} ${esc(p.currency.toUpperCase())}` : ''}</td>
        <td>${p.status === 'paid' ? '✓ Sent' : p.status === 'failed' ? `<span class="chip warn">Failed</span> <span class="muted small">${esc(p.error || '')}</span>` : 'Sending…'}</td></tr>`).join('')}</table>` : ''}` : ''}
    ${b?.side === 'sending' ? `<h4>Billing</h4><p class="small">Sending agency: no monthly fee. Each placement fee is charged to their saved card when a placement is confirmed. ${b.card ? '✓ Card saved.' : '<span class="chip warn">No card yet</span>'}</p>` : ''}
    ${b?.needed ? `<h4>Monthly plan</h4><p class="small">${b.subscribed ? `Stripe subscription: <strong>${esc(b.status)}</strong>${b.subscription ? ` <span class="muted">${esc(b.subscription)}</span>` : ''}` : b.in_pilot ? `Free pilot until ${fmtDate(b.pilot_until)}. They can already add their card; the first charge comes after the pilot.` : `<span class="chip warn">No plan set up</span> They set it up from their agency page${b.free_until ? `, with free months until ${fmtDate(b.free_until)}` : ''}. Until then their families buy their own Family Pass.`}
      ${b.enabled ? '' : ' (Card billing is off: set AGENCY_BILLING=stripe, see DEPLOY.md.)'}</p>` : ''}
      ${a.charges?.length ? `<table><tr><th>When</th><th>Placement fee</th><th>Status</th><th></th></tr>${a.charges.map((c) => `<tr><td>${fmtTime(c.created_at)}</td><td>€${(c.amount_cents / 100).toFixed(0)} <span class="muted small">${esc(c.description || '')}</span></td>
        <td>${c.status === 'billed' ? (String(c.invoice_item).startsWith('in_') ? '✓ Invoice emailed' : '✓ On their next invoice') : c.status === 'paid' ? '✓ Paid' : c.status === 'waived' ? 'Waived' : c.status === 'failed' ? `<span class="chip warn">Failed</span> ${esc(c.error || '')}` : 'Waits for their billing'}</td>
        <td>${['pending', 'failed'].includes(c.status) ? `<button class="btn ghost sm" data-waive="${c.id}">Waive</button>` : ''}</td></tr>`).join('')}</table>` : ''}</div>`;
}
function wirePartnerAdmin(a, reload) {
  const $rev = document.getElementById('markReviewed');
  if ($rev) $rev.onclick = async () => { try { await api(`/admin/ambassadors/${a.id}/reviewed`, { method: 'POST' }); toast('Marked reviewed'); reload(); } catch (err) { toast(err.message); } };
  document.querySelectorAll('[data-alogin]').forEach((b) => { b.onclick = async () => {
    try { await api(`/admin/partner-logins/${b.dataset.alogin}`, { method: 'POST', body: { decision: b.dataset.d } }); toast('Done'); reload(); } catch (err) { toast(err.message); }
  }; });
  document.querySelectorAll('[data-waive]').forEach((b) => { b.onclick = async () => {
    if (!confirm('Waive this stay fee? It won\'t be billed.')) return;
    try { await api(`/admin/agency-charges/${b.dataset.waive}/waive`, { method: 'POST' }); toast('Waived'); reload(); } catch (err) { toast(err.message); }
  }; });
  const $pay = document.getElementById('payRewards');
  if ($pay) $pay.onclick = async () => {
    if (!confirm(`Send ${a.name} ${usd(a.stats.owed_cents)} now?`)) return;
    $pay.disabled = true;
    try { const r = await api(`/admin/ambassadors/${a.id}/reward-payout`, { method: 'POST' }); toast(r.payout.status === 'paid' ? 'Sent' : `Failed: ${r.payout.error}`); reload(); }
    catch (err) { toast(err.message); $pay.disabled = false; }
  };
}
async function adminAmbassadors(head, id, qs) {
  const month = qs?.get('month') || new Date().toISOString().slice(0, 7);
  const role = (r) => (r === 'aupair' ? 'Au pair' : 'Family');
  const kinds = { profile: 'Au pair profile complete', pass: 'First Family Pass', placement: 'Stay started' };
  const statCells = (s, a) => (a?.kind === 'distributor'
    ? `<td colspan="6">📬 ${s.flyers} flyers in ${s.sessions} session${s.sessions === 1 ? '' : 's'} · ${s.families} famil${s.families === 1 ? 'y' : 'ies'}${s.pending?.sessions ? ` · <span class="chip warn">${s.pending.sessions} to approve</span>` : ''}</td><td>${kr(s.earned_ore)}</td><td><strong>${kr(s.owed_ore)}</strong></td>`
    : `<td>${s.waitlist}</td><td>${s.aupairs}</td><td>${s.families}</td><td>${s.profiles}</td><td>${s.passes}</td><td>${s.placements}</td><td>${usd(s.earned_cents)}</td><td><strong>${usd(s.owed_cents)}</strong></td>`);
  const statHead = '<th>Waitlist</th><th>Au pairs</th><th>Families</th><th>Profiles done</th><th>Passes</th><th>Stays</th><th>Earned</th><th>Owed now</th>';
  const fields = (a = {}) => `<div class="field"><label>Type</label><select name="kind">
      <option value="ambassador" ${a.kind !== 'agency' ? 'selected' : ''}>Ambassador: earns rewards for the people they bring</option>
      <option value="agency" ${a.kind === 'agency' ? 'selected' : ''}>Partner agency: tags its au pairs and shows on their profiles, earns nothing</option>
      <option value="distributor" ${a.kind === 'distributor' ? 'selected' : ''}>Flyer distributor: paid per flyer you log, plus a bonus per family from their areas</option></select></div>
    <fieldset class="distOnly" ${a.kind === 'distributor' ? '' : 'hidden'}><legend>Flyer distributor pay (in kronor)</legend>
      <div class="form-grid"><div class="field"><label>Per flyer delivered</label><input name="flyer_rate" inputmode="decimal" value="${(Number(a.flyer_rate ?? 100) / 100)}"></div>
        <div class="field"><label>Per family who joins from their flyers</label><input name="family_bonus" inputmode="decimal" value="${(Number(a.family_bonus ?? 5000) / 100)}"></div></div>
      <div class="form-grid"><div class="field"><label>Their areas: the flyer sources, separated by commas (see Waitlist, sign-ups by source)</label><input name="areas" placeholder="door-nacka, door-bromma" value="${esc((a.areas || []).join(', '))}"></div>
        <div class="field"><label>A family counts if they join within this many days of a delivery in that area</label><input name="bonus_days" type="number" min="0" max="365" step="1" value="${Number(a.bonus_days ?? 28)}"></div></div></fieldset>
    <fieldset class="agencyOnly" ${a.kind === 'agency' ? '' : 'hidden'}><legend>Agency space (for families and au pairs who join with this code)</legend>
      <label class="check"><input type="checkbox" name="closed_network" ${a.closed_network ? 'checked' : ''}> Closed network: they only meet each other, and nobody outside sees them</label>
      <label class="check"><input type="checkbox" name="mask_contacts" ${a.mask_contacts ? 'checked' : ''}> Tell the agency each time one of its people tries to share contact details (they're blocked for everyone until a placement is confirmed)</label>
      <label class="check"><input type="checkbox" name="covers_pass" ${a.covers_pass ? 'checked' : ''}> Families don't need the Family Pass (they pay the agency instead)</label>
      <label class="check"><input type="checkbox" name="approve_families" ${a.approve_families ? 'checked' : ''}> The agency approves each family before they see any au pairs</label>
      <label class="check"><input type="checkbox" name="share_aupairs" ${a.share_aupairs ? 'checked' : ''}> Closed Loop: still show the agency's au pairs to every family on PairMundo (its families stay closed)</label>
      <label class="check"><input type="checkbox" name="takes_families" ${a.takes_families ? 'checked' : ''}> Takes new families: families in its country can ask PairMundo to introduce them (needs a linked agency account)</label>
      <div class="field"><label>Closed Loop free pilot ends (then €129 a month, €97 in year one)</label><input name="pilot_until" type="date" value="${esc(a.pilot_until || '')}"></div>
      <div class="field"><label>Works as</label><select name="works_as">${options({ sending: 'Sends au pairs', host: 'Hosts families', both: 'Both ways' }, a.network_side || '', 'Not set')}</select></div>
      <label class="check"><input type="checkbox" name="earns_rewards" ${a.earns_rewards ? 'checked' : ''}> Earns ambassador rewards for its au pairs and families (off for agencies unless you agreed otherwise)</label></fieldset>
    <div class="form-grid"><div class="field"><label>Name</label><input name="name" required value="${esc(a.name)}"></div>
      <div class="field"><label>Country</label><select name="country">${options(COUNTRIES, a.country || '', '—')}</select></div></div>
    <div class="form-grid"><div class="field"><label>Contact person</label><input name="contact_name" value="${esc(a.contact_name)}"></div>
      <div class="field"><label>Phone</label><input name="phone" value="${esc(a.phone)}"></div></div>
    <div class="form-grid"><div class="field"><label>Website</label><input name="website" value="${esc(a.website)}"></div>
      <div class="field"><label>Email for you to reach them (only you see this)</label><input name="contact" value="${esc(a.contact)}"></div></div>
    <div class="form-grid">
      <div class="field" style="grid-column:1/-1"><label>Their PairMundo account email (lets them see their numbers; no account yet? We email them an invite)</label><input name="account_email" type="email" value="${esc(a.account_email)}">
        ${a.invite_email ? `<p class="small muted">✉️ Invite sent. It links when they sign up and confirm this email. <a href="#" id="resendInvite">Send it again</a></p>` : a.user_id ? '<p class="small muted">✓ Linked to their account.</p>' : ''}</div></div>
    <div class="form-grid"><div class="field"><label>Notes</label><input name="notes" value="${esc(a.notes)}"></div>
      <div class="field"><label>Gift days for families (free Family Pass days for families who sign up with this code; 0 = none)</label><input name="gift_days" type="number" min="0" max="365" step="1" value="${Number(a.gift_days) || 0}"></div></div>`;
  if (id) {
    const a = await api(`/admin/ambassadors/${id}?month=${month}`);
    render(`${head}<p><a href="#/admin/ambassadors">← All ambassadors</a></p>
      <div class="spread"><h2>${esc(a.name)} · <code>${esc(a.code)}</code> ${kindChip(a)} ${a.active ? '' : '<span class="chip warn">Paused</span>'}</h2></div>
      <div class="card"><p>Link: <a href="${esc(a.link)}" target="_blank">${esc(a.link)}</a></p>
        ${a.gift_days ? `<p>🎁 Families who sign up with this code get ${a.gift_days} free days, unless they have the early family bonus: <strong>${a.gifts.saved}</strong> saved, <strong>${a.gifts.redeemed}</strong> used.</p>` : ''}
        <div class="table-wrap"><table><tr><th>${esc(month)}</th>${statHead}</tr><tr><td></td>${statCells(a.stats, a)}</tr></table></div>
        <form id="paid" class="row" style="margin-top:12px"><span>Paid them? Mark everything earned up to the end of</span><input type="month" name="month" value="${esc(month)}" style="width:auto"><button class="btn sm">Mark as paid</button></form></div>
      ${partnerAdminCard(a)}
      <form class="card" id="ambEdit"><h3>Details</h3>${fields(a)}
        <label class="check"><input type="checkbox" name="active" ${a.active ? 'checked' : ''}> Active (the code works and earns rewards)</label>
        <button class="btn sm" style="margin-top:10px">Save</button></form>
      ${a.kind === 'distributor' && a.payouts?.enabled ? `<div class="card"><h3>💸 Automatic payouts</h3>
        <p>${a.payouts.ready ? '✓ Their Stripe account is set up. Approved pay is sent to it automatically.' : a.payouts.started ? 'They started setting up their Stripe account but haven\'t finished.' : 'They haven\'t set up their payout account yet. They do it from their pay page.'}</p>
        ${a.payouts.ready && a.stats.owed_ore > 0 ? `<button class="btn sm" id="payNow">Pay what's owed now (${kr(a.stats.owed_ore)})</button>` : ''}
        ${a.payouts.history.length ? `<div class="table-wrap"><table><tr><th>When</th><th>Amount</th><th>Status</th></tr>${a.payouts.history.map((p) => `<tr><td>${fmtTime(p.created_at)}</td><td>${kr(p.amount_ore)} ${p.currency !== 'sek' ? esc(p.currency.toUpperCase()) : ''}</td>
          <td>${p.status === 'paid' ? `✓ Sent <span class="muted small">${esc(p.transfer_id || '')}</span>` : p.status === 'failed' ? `<span class="chip warn">Failed</span> <span class="muted small">${esc(p.error || '')}</span>` : 'Sending…'}</td></tr>`).join('')}</table></div>` : ''}</div>` : ''}
      ${a.kind === 'distributor' ? `<form class="card" id="sessNew"><h3>Log a delivery session</h3>
        ${a.areas.length ? `<div class="form-grid"><div class="field"><label>Area</label><select name="area">${a.areas.map((x) => `<option value="${esc(x)}">${esc(areaName(x))} (${esc(x)})</option>`).join('')}</select></div>
          <div class="field"><label>Flyers delivered</label><input name="flyers" type="number" min="1" step="1" required></div></div>
        <div class="form-grid"><div class="field"><label>Day delivered</label><input name="delivered_on" type="date" required value="${new Date().toISOString().slice(0, 10)}"></div>
          <div class="field"><label>Note (only you see this)</label><input name="note" placeholder="Spot-checked Storängsvägen"></div></div>
        <button class="btn sm">Add session (${kr(a.flyer_rate)} per flyer)</button>` : '<p class="muted">Add their areas under Details first.</p>'}</form>
      <div class="card table-wrap"><h3>Delivery sessions</h3><p class="muted small">Counts they send from their page wait here for your approval. Approved ones are owed until you mark them paid above.</p>
        <table><tr><th>Day</th><th>Area</th><th>Flyers</th><th>Families</th><th>Pay</th><th>Status</th><th></th></tr>
        ${a.sessions.map((s) => `<tr><td>${fmtDate(s.delivered_on)}</td><td>${esc(areaName(s.area))}${s.note ? ` <span class="muted small">${esc(s.note)}</span>` : ''}${s.submitted_by ? ' <span class="chip">sent by them</span>' : ''}</td><td>${s.flyers}</td><td>${s.status === 'approved' ? s.families : '—'}</td><td>${kr(s.amount_ore)}</td>
          <td>${s.status === 'pending' ? reviewControls(s) : s.status === 'rejected' ? `<span class="chip warn">Rejected</span> <span class="muted small">${esc(s.review_note || '')}</span>`
    : s.paid_at ? `Paid ${fmtDate(s.paid_at)}` : '<span class="muted">Approved, owed</span>'}</td><td>${s.paid_at ? '' : `<button class="btn ghost sm" data-del-session="${s.id}">Remove</button>`}</td></tr>`).join('')
        || '<tr><td colspan="7" class="muted">No sessions yet.</td></tr>'}</table></div>
      <div class="card table-wrap"><h3>Family bonuses</h3><p class="muted small">Counted automatically: each family who joins the waitlist or signs up through one of their areas' flyers within ${a.bonus_days} days of a session there, once per email.</p>
        <table><tr><th>Joined</th><th>Family</th><th>Area</th><th>Bonus</th><th>Paid</th></tr>
        ${a.bonuses.map((b) => `<tr><td>${fmtTime(b.joined_at)}</td><td>${b.user_id ? `<a href="#/u/${b.user_id}">${esc(b.user_name)}</a>` : `<span class="muted">${esc(b.email)} (waitlist)</span>`}</td><td>${esc(areaName(b.area))}</td><td>${kr(b.amount_ore)}</td>
          <td>${b.paid_at ? fmtDate(b.paid_at) : '<span class="muted">not yet</span>'}</td></tr>`).join('')
        || '<tr><td colspan="5" class="muted">No families yet.</td></tr>'}</table></div>` : `<div class="card table-wrap"><h3>Rewards</h3><table><tr><th>When</th><th>For</th><th>Person</th><th>Amount</th><th>Paid</th></tr>
        ${a.rewards.map((r) => `<tr><td>${fmtTime(r.created_at)}</td><td>${esc(kinds[r.kind])}${r.note && r.kind === 'pass' ? ` <span class="muted small">${esc(r.note)}</span>` : ''}</td>
          <td>${r.user_id ? `<a href="#/u/${r.user_id}">${esc(r.user_name)}</a>` : '<span class="muted">—</span>'}</td><td>${usd(r.amount_cents)}</td><td>${r.paid_at ? fmtDate(r.paid_at) : '<span class="muted">not yet</span>'}</td></tr>`).join('')
        || '<tr><td colspan="5" class="muted">Nothing earned yet.</td></tr>'}</table></div>`}
      ${a.kind === 'agency' ? `<form class="card" id="agUpload"><h3>📤 Upload their list for them</h3>
        <p class="muted small">Free one-time help for an agency that hasn't added anyone yet. Paste the list they sent you, one person per line: an email, and if you have them a name and "au pair" or "family". Everyone gets the agency's own invitation, tagged to <code>${esc(a.code)}</code>, and joins this agency when they sign up. Only paste people who agreed to join.</p>
        <div class="field"><label>The list</label><textarea name="list" rows="6" placeholder="Siti Rahma, siti@example.com, au pair&#10;The Lindqvist family, anna.lindqvist@example.se, family"></textarea></div>
        <div class="field"><label>When a line doesn't say, treat them as</label><select name="role"><option value="aupair">Au pair</option><option value="family">Host family</option></select></div>
        <button class="btn sm">Send their invitations</button></form>` : ''}
      <div class="card table-wrap"><h3>People who joined with this code</h3><table><tr><th>Member</th><th>Role</th><th>Country</th><th>Joined</th></tr>
        ${a.referrals.map((u) => `<tr><td><a href="#/u/${u.id}">${esc(u.name)}</a>${u.suspended ? ' <span class="chip warn">suspended</span>' : ''}</td><td>${role(u.role)}</td><td>${cname(u.country) || '—'}</td><td>${fmtTime(u.created_at)}</td></tr>`).join('')
        || '<tr><td colspan="4" class="muted">Nobody yet.</td></tr>'}</table></div>`);
    const up = document.getElementById('agUpload');
    if (up) up.onsubmit = async (e) => {
      e.preventDefault();
      const n = formData(e.target).list.split('\n').filter((l) => l.trim()).length;
      if (!confirm(`Email ${n} invitation${n === 1 ? '' : 's'} in ${a.name}'s name now? This cannot be undone.`)) return;
      try {
        const r = await api(`/admin/ambassadors/${a.id}/invites`, { method: 'POST', body: formData(e.target) });
        toast(`${r.invited} invited${r.already ? `, ${r.already} already invited` : ''}${r.skipped.length ? `, ${r.skipped.length} lines without an email skipped` : ''}`);
        if (!r.skipped.length) e.target.reset(); else e.target.list.value = r.skipped.join('\n');
      } catch (err) { toast(err.message); }
    };
    document.getElementById('paid').onsubmit = async (e) => {
      e.preventDefault();
      const m = formData(e.target).month;
      if (!confirm(`Mark everything ${a.name} earned up to the end of ${m} as paid?`)) return;
      try { const r = await api(`/admin/ambassadors/${a.id}/paid`, { method: 'POST', body: { month: m } }); toast(`${r.marked} ${a.kind === 'distributor' ? 'sessions and bonuses' : 'rewards'} marked as paid`); views.admin(['ambassadors', a.id], qs); }
      catch (err) { toast(err.message); }
    };
    wireReviews(a.id, () => views.admin(['ambassadors', a.id], qs));
    const $pay = document.getElementById('payNow');
    if ($pay) $pay.onclick = async () => {
      if (!confirm(`Send ${a.name} ${kr(a.stats.owed_ore)} now?`)) return;
      $pay.disabled = true;
      try { const r = await api(`/admin/ambassadors/${a.id}/payout`, { method: 'POST' }); toast(r.payout.status === 'paid' ? `Sent ${kr(r.payout.amount_ore)}` : `Failed: ${r.payout.error}`); views.admin(['ambassadors', a.id], qs); }
      catch (err) { toast(err.message); $pay.disabled = false; }
    };
    const $sess = document.getElementById('sessNew');
    if ($sess) $sess.onsubmit = async (e) => {
      e.preventDefault();
      try { await api(`/admin/ambassadors/${a.id}/sessions`, { method: 'POST', body: formData(e.target) }); toast('Session added'); views.admin(['ambassadors', a.id], qs); }
      catch (err) { toast(err.message); }
    };
    document.querySelectorAll('[data-del-session]').forEach((b) => { b.onclick = async () => {
      if (!confirm('Remove this session? The families it brought in stop counting, unless another session in that area covers them.')) return;
      try { await api(`/admin/ambassadors/${a.id}/sessions/${b.dataset.delSession}`, { method: 'DELETE' }); toast('Removed'); views.admin(['ambassadors', a.id], qs); }
      catch (err) { toast(err.message); }
    }; });
    wirePartnerAdmin(a, () => views.admin(['ambassadors', a.id], qs));
    wireKind(document.getElementById('ambEdit'));
    document.getElementById('ambEdit').onsubmit = async (e) => {
      e.preventDefault();
      try {
        const r = await api(`/admin/ambassadors/${a.id}`, { method: 'POST', body: { ...formData(e.target), active: e.target.active.checked, ...spaceFields(e.target) } });
        toast(r.invite_email && r.invite_email !== a.invite_email ? `Saved. Invite sent to ${r.invite_email}` : 'Saved'); views.admin(['ambassadors', a.id], qs);
      } catch (err) { toast(err.message); }
    };
    const resend = document.getElementById('resendInvite');
    if (resend) resend.onclick = async (e) => {
      e.preventDefault();
      try { await api(`/admin/ambassadors/${a.id}?resend=1`, { method: 'POST', body: {} }); toast(`Invite sent again to ${a.invite_email}`); } catch (err) { toast(err.message); }
    };
    return;
  }
  const { ambassadors, rewards, partner_accounts: waiting, pending_logins: logins = [], pending_sessions: pending = [] } = await api(`/admin/ambassadors?month=${month}`);
  const upd = await api('/admin/agency-update').catch(() => null);
  const race = await api('/admin/agency-race').catch(() => null);
  const nudge = await api('/admin/agency-nudge').catch(() => null);
  const ann = await api('/admin/agency-announce').catch(() => null);
  render(`${head}<div class="spread"><form id="monthPick" class="row"><label>Month</label><input type="month" name="month" value="${esc(month)}" style="width:auto"></form>
      <a class="btn sm" href="/api/admin/ambassadors.csv?month=${esc(month)}">⬇ Payout sheet for ${esc(month)} (CSV)</a></div>
    <p class="muted small">Rewards are for ambassadors only. Partner agencies don't earn them (unless you ticked "Earns ambassador rewards" for one), so their Earned and Owed columns stay at zero. Ambassador rewards: ${usd(rewards.profile)} per completed, ID-verified au pair profile (up to ${usd(rewards.profile_monthly_cap)} a month), ${usd(rewards.pass)} for a family's first Family Pass, ${usd(rewards.placement)} per referred side when a stay starts.</p>
    <div class="alert info small">🤖 <strong>Mundi</strong> looks after partner agencies for you. Every Monday it links waiting accounts as suggested and fills in "Works as". It checks in with every agency a week after they join and then monthly, and nudges quiet ones at most once every 14 days. <a href="#/admin/outreach/agencies">See how each agency is doing</a>.</div>
    ${pending.length ? `<div class="card table-wrap"><h3>📬 Flyer counts to approve (${pending.length})</h3>
      <p class="muted small">Sent by flyer distributors from their page. Approving adds the pay (at the rate when they sent it) to what you owe them; you can approve fewer flyers if a spot-check came up short. Rejecting needs a reason, which they see.</p>
      <table><tr><th>Distributor</th><th>Day</th><th>Area</th><th>Flyers</th><th>Pay</th><th>Sent</th><th></th></tr>
      ${pending.map((s) => `<tr><td><a href="#/admin/ambassadors/${s.ambassador_id}">${esc(s.name)}</a></td><td>${fmtDate(s.delivered_on)}</td><td>${esc(areaName(s.area))}${s.note ? ` <span class="muted small">${esc(s.note)}</span>` : ''}</td>
        <td>${s.flyers}</td><td>${kr(s.amount_ore)}</td><td>${fmtTime(s.created_at)}</td><td>${reviewControls(s)}</td></tr>`).join('')}</table></div>` : ''}
    <div class="card table-wrap"><table><tr><th>Ambassador</th>${statHead}</tr>
      ${ambassadors.map((a) => `<tr><td><a href="#/admin/ambassadors/${a.id}"><strong>${esc(a.name)}</strong></a> ${kindChip(a)} ${a.active ? '' : '<span class="chip warn">Paused</span>'}${a.self_signup && !a.reviewed_at ? ' <span class="chip ok">New: review</span>' : ''}
        <div class="muted small"><code>${esc(a.code)}</code>${a.country ? ` · ${cname(a.country)}` : ''}${a.gift_days ? ` · 🎁 ${a.gift_days} gift days` : ''}</div></td>${statCells(a.stats, a)}</tr>`).join('')
      || '<tr><td colspan="9" class="muted">No ambassadors yet. Add the first one at the bottom of the page.</td></tr>'}</table></div>
    ${logins.length ? `<div class="card table-wrap"><h3>🔑 Asked to sign in to an agency already on PairMundo (${logins.length})</h3>
      <p class="muted small">Someone signed up, typed an agency's code or looked like an agency that's already here, so they asked to join it instead of getting a second code. The agency's own account can approve it from its page; you can too. An agency with no account of its own (<span class="chip">no account</span>) waits for you, and approving makes this its main account.</p>
      <table><tr><th>Who</th><th>Wants to join</th><th>Why</th><th>Asked</th><th></th></tr>
      ${logins.map((l) => `<tr><td>${esc(l.name)}<div class="muted small">${esc(l.email)}</div></td><td><a href="#/admin/ambassadors/${l.ambassador_id}">${esc(l.agency)}</a> <code>${esc(l.code)}</code>${l.has_owner ? '' : ' <span class="chip">no account</span>'}</td>
        <td class="small">${l.why === 'typed' ? 'Typed its code' : 'Same name, website or email domain'}</td><td>${fmtTime(l.created_at)}</td>
        <td><button class="btn sm" data-login="${l.id}" data-d="approve">Approve</button> <button class="btn ghost sm" data-login="${l.id}" data-d="decline">Decline</button></td></tr>`).join('')}</table></div>` : ''}
    ${waiting.length ? `<div class="card table-wrap"><h3>Accounts from before self sign-up, still without a code (${waiting.length})</h3>
      <p class="muted small">New agencies and ambassadors get their code the moment they sign up. These signed up before that. Mundi settles them as suggested every Monday; press <strong>Settle all as suggested</strong> to do it now, or pick per account. Ambassadors still accept the agreement on their page before they earn.</p>
      <table><tr><th>Name</th><th>Account email</th><th>Country</th><th>Signed up</th><th>Suggested</th><th></th></tr>
      ${waiting.map((u) => `<tr><td>${esc(u.name)} <span class="chip">${u.role === 'agency' ? 'Agency' : 'Ambassador'}</span></td><td>${esc(u.email)}</td><td>${cname(u.country) || '—'}</td><td>${fmtTime(u.created_at)}</td>
        <td class="small">${u.suggestion === 'waiting' ? `Waiting to join ${esc(u.pending_join.agency)} (see above)` : u.suggestion === 'code' ? `Own code <code>${esc(u.new_code)}</code>` : `Join ${esc(u.suggestion.agency)} <code>${esc(u.suggestion.code)}</code> as another login`}</td>
        <td class="row" style="gap:6px;flex-wrap:wrap"><button class="btn ghost sm" data-settle="${u.id}" data-action="code">Own code</button>
          ${u.role === 'agency' ? `<select data-join-pick="${u.id}" style="width:auto"><option value="">Add to agency…</option>${ambassadors.filter((x) => x.kind === 'agency').map((x) => `<option value="${x.id}" ${u.suggestion?.join === x.id ? 'selected' : ''}>${esc(x.name)} (${esc(x.code)})</option>`).join('')}</select>
          <button class="btn ghost sm" data-settle="${u.id}" data-action="join">Add</button>` : ''}</td></tr>`).join('')}</table>
      <button class="btn sm" id="settleAll" style="margin-top:10px">Settle all as suggested</button></div>` : ''}
    ${upd?.recipients.length || (race?.live && race.recipients.length) || ann || nudge?.short.length ? `<details class="card" id="byHand"><summary><strong>Send something to agencies yourself</strong> <span class="muted small">(Mundi already nudges quiet agencies; use these for one-off announcements)</span></summary>` : ''}
    ${upd?.recipients.length ? `<div class="card"><h3>Agency page update email (for agencies who haven't had it)</h3>
      <p class="muted small">Tells each agency what's new on its agency page. Each agency gets it once. Agencies without an email are skipped.</p>
      <div class="table-wrap"><table><tr><th>Agency</th><th>Goes to</th></tr>${upd.recipients.map((r) => `<tr><td>${esc(r.name)} <code>${esc(r.code)}</code></td><td>${r.to ? esc(r.to) : '<span class="muted">No email, skipped</span>'}</td></tr>`).join('')}</table></div>
      ${upd.sample ? `<details><summary>Read the email</summary><p><strong>${esc(upd.sample.subject)}</strong></p><pre style="white-space:pre-wrap">${esc(upd.sample.text)}</pre>
        <p>Shown in the email, linking to the full version: <a href="${esc(upd.sample.attachment)}" target="_blank">profile set-up guide (PDF)</a></p></details>` : ''}
      <button class="btn sm" id="sendUpdate">Send to ${upd.recipients.filter((r) => r.to).length} agencies</button></div>` : ''}
    ${race?.live && race.recipients.length ? `<div class="card"><h3>🏁 Founding Partner Race in the app</h3>
      <p class="muted small">Sending shows the race at the top of each agency's page, with its own code, links, count and place, and puts this in its notifications (🔔): <em>${esc(race.sample)}</em> Each agency is told once. Agencies without an account can't get it in the app; link their account first, then send again.</p>
      <div class="table-wrap"><table><tr><th>Agency</th><th>Account</th><th>Finished profiles</th><th>In the app</th></tr>${race.recipients.map((r) => `<tr><td>${esc(r.name)} <code>${esc(r.code)}</code></td>
        <td>${r.account ? esc(r.email || '') : '<span class="muted">No account</span>'}</td><td>${r.profiles}</td>
        <td>${r.notified_at ? `✓ Told ${fmtTime(r.notified_at)}` : r.account ? '<span class="chip">Will be told</span>' : '<span class="muted">Skipped</span>'}</td></tr>`).join('')}</table></div>
      ${race.recipients.some((r) => r.account && !r.notified_at) ? `<button class="btn sm" id="sendRace">Announce to ${race.recipients.filter((r) => r.account && !r.notified_at).length} agencies</button>` : ''}</div>` : ''}
    ${ann ? `<div class="card" id="annCard"><h3>📣 Send a note to agencies in the app</h3>
      <p class="muted small">Each ticked agency gets this in its notifications (🔔) and as a push on its phone, linking to its agency page. <code>{code}</code> becomes the agency's own code. Only agencies with an account can get it. Agencies that send au pairs, work both ways or haven't said yet are ticked for you. New agencies choose "Works as" when they sign up; set it here for the others and it's saved straight away.</p>
      ${ann.agencies.length ? `<div class="field"><label>Note (up to 400 characters)</label><textarea id="annText" rows="4" maxlength="400">${esc(ann.sample)}</textarea></div>
      <div class="row small" style="gap:12px;flex-wrap:wrap"><a href="#" id="annAll">Tick all</a><a href="#" id="annNone">Untick all</a><a href="#" id="annEurope">Tick only agencies in Europe</a><a href="#" id="annSending">Tick only sending and both-ways agencies</a></div>
      <div class="table-wrap"><table><tr><th></th><th>Agency</th><th>Country</th><th>Works as</th></tr>${ann.agencies.map((a) => `<tr>
        <td><input type="checkbox" class="annPick" value="${a.id}" data-country="${esc(a.country || '')}" data-side="${esc(a.side || '')}" ${a.suggested ? 'checked' : ''} aria-label="${esc(a.name)}"></td>
        <td>${esc(a.name)} <code>${esc(a.code)}</code></td><td>${cname(a.country) || '—'}</td>
        <td><select class="annSide" data-id="${a.id}" aria-label="Works as, ${esc(a.name)}">${options({ sending: 'Sends au pairs', host: 'Hosts families', both: 'Both ways' }, a.side || '', 'Not set')}</select></td></tr>`).join('')}</table></div>
      <button class="btn sm" id="annSend">Send to the ticked agencies</button>` : '<p class="muted small">No agency has an account yet.</p>'}
      ${ann.history.length ? `<details><summary>Sent before (${ann.history.length})</summary>${ann.history.map((h) => `<p class="small"><strong>${fmtTime(h.created_at)}</strong>, to ${h.sent}: ${esc(h.text)}<br><span class="muted">${esc(h.agencies.join(', '))}</span></p>`).join('')}</details>` : ''}</div>` : ''}
    ${nudge?.short.length ? `<div class="card"><h3>📉 Agencies with fewer than ${nudge.below} au pairs (${nudge.short.length} of ${nudge.agencies})</h3>
      <p class="muted small">Each partner agency should have at least ${nudge.target} au pairs on PairMundo, so the families signing up have plenty to choose from. Press <strong>Preview and send</strong>: you see the email as the agency will (the offer to upload their list for them, once, for free, with their own count and the <a href="${esc(nudge.one_pager)}" target="_blank">one-pager</a> embedded), can change the words, and send it from PairMundo. It comes from "Badji from PairMundo", and replies go to ${esc(nudge.reply_to)}. When they send the list, open the agency and paste it under "Upload their list for them".</p>
      <div class="table-wrap"><table><tr><th>Agency</th><th>Email</th><th>Au pairs</th><th>Families</th><th>Invited by them</th><th>On the waitlist</th><th></th></tr>${nudge.short.map((r) => `<tr>
        <td><a href="#/admin/ambassadors/${r.id}"><strong>${esc(r.name)}</strong></a> <code>${esc(r.code)}</code>${r.account ? '' : ' <span class="chip warn">No account</span>'}<div class="muted small">Added ${fmtDate(r.created_at)}</div></td>
        <td>${r.email ? esc(r.email) : '<span class="muted">None: add one under the agency</span>'}</td><td><strong>${r.aupairs}</strong> / ${nudge.target}</td><td>${r.families}</td><td>${r.invited}</td><td>${r.waitlist}</td>
        <td>${r.email ? `<button class="btn sm" data-nudge="${r.id}">✉️ Preview and send</button>` : ''}${r.emailed_at ? `<div class="muted small">✓ Sent ${fmtTime(r.emailed_at)}</div>` : ''}</td></tr>`).join('')}</table></div>
      <div id="nudgeBox" hidden></div></div>` : ''}
    ${upd?.recipients.length || (race?.live && race.recipients.length) || ann || nudge?.short.length ? '</details>' : ''}
    <details class="card" ${qs?.get('new') ? 'open' : ''}><summary><strong>➕ Add an ambassador, partner agency or flyer distributor</strong></summary><form id="ambNew" style="margin-top:12px">
      <div class="field"><label>Referral code (letters, numbers and dashes; it can't change later)</label><input name="code" required placeholder="ANA-CO" autocapitalize="characters"></div>
      ${fields(qs?.get('new') ? { kind: qs.get('new'), name: qs.get('name'), country: qs.get('country'), account_email: qs.get('email') } : {})}<button class="btn sm">Add</button></form></details>`);
  wireKind(document.getElementById('ambNew'));
  const reload = () => views.admin(['ambassadors'], qs);
  document.querySelectorAll('[data-login]').forEach((b) => { b.onclick = async () => {
    try { await api(`/admin/partner-logins/${b.dataset.login}`, { method: 'POST', body: { decision: b.dataset.d } }); toast(b.dataset.d === 'approve' ? 'Approved' : 'Declined'); reload(); } catch (err) { toast(err.message); }
  }; });
  document.querySelectorAll('[data-settle]').forEach((b) => { b.onclick = async () => {
    const join = b.dataset.action === 'join' ? document.querySelector(`[data-join-pick="${b.dataset.settle}"]`).value : null;
    if (b.dataset.action === 'join' && !join) return toast('Choose the agency first');
    try { const r = await api(`/admin/partner-accounts/${b.dataset.settle}`, { method: 'POST', body: { action: b.dataset.action, ambassador_id: join } }); toast(r.code ? `Code ${r.code} made` : `Added to ${r.joined}`); reload(); } catch (err) { toast(err.message); }
  }; });
  const $settle = document.getElementById('settleAll');
  if ($settle) $settle.onclick = async () => {
    if (!confirm('Give each waiting account its suggested code, or add it to the agency it matches? Each one is told in the app.')) return;
    try { const r = await api('/admin/partner-accounts', { method: 'POST' }); toast(`${r.done.length} settled`); reload(); } catch (err) { toast(err.message); }
  };
  // Preview and send the upload offer to one agency, from PairMundo, with the words editable and the preview live.
  document.querySelectorAll('[data-nudge]').forEach((b) => { b.onclick = () => {
    const r = nudge.short.find((x) => String(x.id) === b.dataset.nudge);
    const box = document.getElementById('nudgeBox');
    box.hidden = false;
    box.innerHTML = `<h3 style="margin-top:18px">Email to ${esc(r.name)}</h3>
      <p class="small muted">To <strong>${esc(r.email)}</strong> · from "Badji from PairMundo" · replies go to <strong>${esc(nudge.reply_to)}</strong></p>
      <div class="field"><label>Subject</label><input id="nbSubject" value="${esc(r.subject)}"></div>
      <div class="field"><label>Message (change anything, like their first name)</label><textarea id="nbText" rows="12">${esc(r.text)}</textarea></div>
      <p class="small muted">What they'll see:</p>
      <iframe id="nbPreview" title="Email preview" style="width:100%;height:720px;border:1px solid #e3e6f0;border-radius:12px;background:#edf1fd"></iframe>
      <div class="row" style="margin-top:10px"><button class="btn sm" id="nbSend">Send to ${esc(r.name)}</button><button class="btn ghost sm" id="nbCancel">Cancel</button></div>`;
    const frame = document.getElementById('nbPreview');
    frame.srcdoc = r.html;
    let t;
    const refresh = () => { clearTimeout(t); t = setTimeout(async () => {
      try { frame.srcdoc = (await api('/admin/agency-nudge/preview', { method: 'POST', body: { subject: nbSubject.value, text: nbText.value } })).html; } catch { /* keep the last preview */ }
    }, 400); };
    const nbSubject = document.getElementById('nbSubject'); const nbText = document.getElementById('nbText');
    nbSubject.oninput = refresh; nbText.oninput = refresh;
    document.getElementById('nbCancel').onclick = () => { box.hidden = true; box.innerHTML = ''; };
    document.getElementById('nbSend').onclick = async (e) => {
      if (!confirm(`Send this email to ${r.name} (${r.email}) now?`)) return;
      e.target.disabled = true;
      try { const x = await api(`/admin/agency-nudge/${r.id}/send`, { method: 'POST', body: { subject: nbSubject.value, text: nbText.value } }); toast(`Sent to ${x.to}. Replies go to ${x.reply_to}.`); go(`#/admin/ambassadors?month=${month}`); }
      catch (err) { e.target.disabled = false; toast(err.message); }
    };
    box.scrollIntoView({ block: 'start' });
  }; });
  pending.forEach((s) => wireReviews(s.ambassador_id, () => go(`#/admin/ambassadors?month=${month}`), s.id));
  const su = document.getElementById('sendUpdate');
  if (su) su.onclick = async () => {
    if (!confirm('Send the update email to these agencies now? This cannot be undone.')) return;
    try { const r = await api('/admin/agency-update', { method: 'POST' }); toast(`Sent to ${r.sent} agencies`); go(`#/admin/ambassadors?month=${month}`); } catch (err) { toast(err.message); }
  };
  const annSend = document.getElementById('annSend');
  if (annSend) {
    const picks = () => [...document.querySelectorAll('.annPick')];
    document.getElementById('annAll').onclick = (e) => { e.preventDefault(); picks().forEach((c) => { c.checked = true; }); };
    document.getElementById('annNone').onclick = (e) => { e.preventDefault(); picks().forEach((c) => { c.checked = false; }); };
    // For notes about one region, like Stockholm families looking for European au pairs.
    document.getElementById('annEurope').onclick = (e) => { e.preventDefault(); picks().forEach((c) => { c.checked = EUROPE.has(c.dataset.country); }); };
    document.getElementById('annSending').onclick = (e) => { e.preventDefault(); picks().forEach((c) => { c.checked = ['sending', 'both'].includes(c.dataset.side); }); };
    document.querySelectorAll('.annSide').forEach((sel) => { sel.onchange = async () => {
      try {
        await api(`/admin/ambassadors/${sel.dataset.id}`, { method: 'POST', body: { works_as: sel.value } });
        const pick = document.querySelector(`.annPick[value="${sel.dataset.id}"]`);
        if (pick) pick.dataset.side = sel.value;
        toast('Saved');
      } catch (err) { toast(err.message); }
    }; });
    annSend.onclick = async () => {
      const ids = picks().filter((c) => c.checked).map((c) => Number(c.value));
      if (!ids.length) return toast('Tick at least one agency.');
      if (!confirm(`Send this note to ${ids.length} ${ids.length === 1 ? 'agency' : 'agencies'} now? They are notified straight away, and this cannot be undone.`)) return;
      annSend.disabled = true;
      try { const r = await api('/admin/agency-announce', { method: 'POST', body: { text: document.getElementById('annText').value, ids } }); toast(`Sent to ${r.sent} agencies`); go(`#/admin/ambassadors?month=${month}`); }
      catch (err) { annSend.disabled = false; toast(err.message); }
    };
  }
  const sr = document.getElementById('sendRace');
  if (sr) sr.onclick = async () => {
    if (!confirm('Announce the Founding Partner Race to these agencies now? They are notified straight away, and this cannot be undone.')) return;
    try { const r = await api('/admin/agency-race', { method: 'POST' }); toast(`Announced to ${r.sent} agencies`); go(`#/admin/ambassadors?month=${month}`); } catch (err) { toast(err.message); }
  };
  if (qs?.get('new')) document.getElementById('ambNew').scrollIntoView({ block: 'start' });
  document.querySelector('#monthPick input').onchange = (e) => go(`#/admin/ambassadors?month=${e.target.value}`);
  document.getElementById('ambNew').onsubmit = async (e) => {
    e.preventDefault();
    try { const a = await api('/admin/ambassadors', { method: 'POST', body: { ...formData(e.target), ...spaceFields(e.target) } }); toast(a.invite_email ? `Added. Invite sent to ${a.invite_email}` : `Added. Their link: ${a.link}`); go(`#/admin/ambassadors/${a.id}`); }
    catch (err) { toast(err.message); }
  };
}

// ---------- partnerships pipeline ----------
// Agencies and partners from first research to active, worked by the admin and partner managers (staff accounts that
// see only this). Staff pages are in English, like the admin.
const STAGE_LABEL = { target: 'To contact', contacted: 'Contacted', replied: 'Replied', meeting: 'Meeting', agreement: 'Agreement sent', signed: 'Signed', active: 'Active', declined: 'Declined' };
const LEAD_KIND = { host: 'Host agency', sending: 'Sending agency', sponsor: 'Sponsor', employer: 'Employer', relocation: 'Relocation or expat firm', school: 'International school', other: 'Other partner' };
const ACT_KIND = { note: '📝 Note', email: '✉️ Email sent', reply: '↩️ They replied', call: '📞 Call', meeting: '📅 Meeting booked', stage: '➡️' };
const opts = (obj, sel, blank) => (blank != null ? `<option value="">${esc(blank)}</option>` : '') + Object.entries(obj).map(([k, v]) => `<option value="${esc(k)}" ${String(k) === String(sel ?? '') ? 'selected' : ''}>${esc(v)}</option>`).join('');
const stageChip = (s) => `<span class="chip ${s === 'active' || s === 'signed' ? 'ok' : s === 'declined' ? 'warn' : ''}">${STAGE_LABEL[s] || s}</span>`;
const isStaff = () => ['admin', 'partner_manager'].includes(me?.user.role);
const toCents = (v) => (v == null ? '' : (v / 100).toFixed(2).replace(/\.00$/, ''));

views.pipeline = async ([tab = 'today', id], qs) => {
  if (!isStaff()) return go('#/');
  const admin = me.user.role === 'admin';
  const tabs = { today: 'Today', leads: 'All partners', families: 'Families', materials: 'Your code & materials', import: 'Import', report: 'Weekly report', pay: admin ? 'Pay & team' : 'Your pay', ...(admin ? { hiring: 'Hiring' } : {}) };
  const head = `${admin ? adminShell(tab === 'hiring' ? 'hiring' : 'pipeline') : ''}<h1>Partnerships</h1><div class="row" style="margin-bottom:16px">${Object.entries(tabs).map(([k, v]) =>
    `<a class="btn ${k === tab || (tab === 'lead' && k === 'leads') ? '' : 'ghost'} sm" href="#/pipeline/${k}">${v}</a>`).join('')}</div>`;
  if (tab === 'lead') return pipelineLead(head, id);
  if (tab === 'import') return pipelineImport(head);
  if (tab === 'report') return pipelineReport(head, qs);
  if (tab === 'pay') return pipelinePay(head, qs);
  if (tab === 'families') return pipelineFamilies(head, qs);
  if (tab === 'materials') return pipelineMaterials(head, qs);
  if (tab === 'hiring' && admin) return pipelineHiring(head, id, qs);
  const owner = qs.get('owner') ?? (admin ? '' : 'me');
  const p = await api(`/pipeline?${new URLSearchParams({ ...(qs.get('stage') ? { stage: qs.get('stage') } : {}), ...(qs.get('q') ? { q: qs.get('q') } : {}), ...(owner ? { owner } : {}) })}`);
  const funnel = `<div class="grid" style="grid-template-columns:repeat(auto-fill,minmax(120px,1fr));margin-bottom:16px">${p.stages.map((s) =>
    `<a class="card" style="margin:0;text-decoration:none;color:inherit" href="#/pipeline/leads?stage=${s}"><div class="muted small">${STAGE_LABEL[s]}</div><div style="font-size:1.6rem;font-weight:800">${p.counts[s]}</div></a>`).join('')}</div>`;
  const row = (l, check) => `<tr>${check ? `<td><input type="checkbox" data-pick="${l.id}" aria-label="Select ${esc(l.name)}"></td>` : ''}
    <td><a href="#/pipeline/lead/${l.id}"><strong>${esc(l.name)}</strong></a><div class="muted small">${[cname(l.country), LEAD_KIND[l.kind], l.lang && langName(l.lang)].filter(Boolean).join(' · ')}</div></td>
    <td>${stageChip(l.stage)}</td><td class="small">${l.next.due ? '⏰ ' : ''}${esc(l.next.text)}${l.next_action_on ? ` <span class="muted">(${fmtDate(l.next_action_on)})</span>` : ''}</td>
    <td class="small">${esc(l.owner_name || '—')}</td></tr>`;
  if (tab === 'today') {
    render(`${head}${funnel}<div class="card table-wrap"><div class="spread"><h2>Due today (${p.due.length})</h2>
      ${admin ? `<select id="ownerPick" style="width:auto">${opts(Object.fromEntries([['', 'Everyone'], ['me', 'Mine'], ...p.team.map((t) => [t.id, t.name])]), owner)}</select>` : ''}</div>
      <p class="muted small">Follow-ups, replies to answer, meetings to prepare, agreements to chase and partners to onboard, with the furthest along first. When a partner says no, note why and come back with a new angle.</p>
      <table><tr><th>Partner</th><th>Stage</th><th>Next step</th><th>Owner</th></tr>${p.due.map((l) => row(l)).join('') || '<tr><td colspan="4" class="muted">Nothing due. Add or import partners to contact.</td></tr>'}</table></div>`);
    const pick = document.getElementById('ownerPick');
    if (pick) pick.onchange = () => go(`#/pipeline/today?owner=${pick.value}`);
    return;
  }
  render(`${head}${funnel}
    <form class="card row" id="leadFilter"><input name="q" placeholder="Search name, email or country code" value="${esc(qs.get('q') || '')}" style="flex:1;min-width:180px">
      <select name="stage" style="width:auto">${opts(STAGE_LABEL, qs.get('stage'), 'Every stage')}</select>
      <select name="owner" style="width:auto">${opts(Object.fromEntries([['', 'Everyone'], ['me', 'Mine'], ...p.team.map((t) => [t.id, t.name])]), owner)}</select>
      <button class="btn sm">Filter</button><a class="btn ghost sm" href="/api/pipeline.csv">⬇ CSV</a></form>
    <div class="card table-wrap"><div class="row" style="margin-bottom:8px"><strong>${p.leads.length} partner${p.leads.length === 1 ? '' : 's'}</strong>
      <span class="muted small">Selected:</span><button class="btn ghost sm" id="bulkContacted">Mark contacted (wave sent)</button>
      <select id="bulkOwner" style="width:auto">${opts(Object.fromEntries([...(admin ? [['', 'Nobody']] : []), ...p.team.filter((t) => admin || t.id === me.user.id).map((t) => [t.id, t.name])]), null, 'Give to…')}</select></div>
      <table><tr><th><input type="checkbox" id="pickAll" aria-label="Select all"></th><th>Partner</th><th>Stage</th><th>Next step</th><th>Owner</th></tr>
      ${p.leads.map((l) => row(l, true)).join('') || '<tr><td colspan="5" class="muted">No partners match.</td></tr>'}</table></div>
    <details class="card"><summary><strong>Add a partner</strong></summary><form id="leadNew" style="margin-top:12px">${leadFieldsHtml({}, p)}<button class="btn sm">Add</button></form></details>`);
  document.getElementById('leadFilter').onsubmit = (e) => { e.preventDefault(); go(`#/pipeline/leads?${new URLSearchParams(formData(e.target))}`); };
  const picked = () => [...document.querySelectorAll('[data-pick]:checked')].map((c) => Number(c.dataset.pick));
  document.getElementById('pickAll').onchange = (e) => document.querySelectorAll('[data-pick]').forEach((c) => { c.checked = e.target.checked; });
  document.getElementById('bulkContacted').onclick = async () => {
    const ids = picked(); if (!ids.length) return toast('Select some partners first');
    try { const r = await api('/pipeline/bulk', { method: 'POST', body: { ids, stage: 'contacted' } }); toast(`${r.changed} marked contacted. Follow-ups are due in 7 days.`); route(); } catch (err) { toast(err.message); }
  };
  document.getElementById('bulkOwner').onchange = async (e) => {
    const ids = picked(); if (!ids.length) { e.target.value = ''; return toast('Select some partners first'); }
    try { const r = await api('/pipeline/bulk', { method: 'POST', body: { ids, owner_id: e.target.value || null } }); toast(`${r.changed} handed over`); route(); } catch (err) { toast(err.message); }
  };
  document.getElementById('leadNew').onsubmit = async (e) => {
    e.preventDefault();
    try { const l = await api('/pipeline/leads', { method: 'POST', body: formData(e.target) }); toast('Added'); go(`#/pipeline/lead/${l.id}`); } catch (err) { toast(err.message); }
  };
};

function leadFieldsHtml(l, p) {
  const admin = me.user.role === 'admin';
  return `<div class="form-grid"><div class="field"><label>Name</label><input name="name" required value="${esc(l.name)}"></div>
      <div class="field"><label>Type</label><select name="kind">${opts(LEAD_KIND, l.kind || 'host')}</select></div></div>
    <div class="form-grid"><div class="field"><label>Country</label><select name="country">${options(COUNTRIES, l.country || '', '—')}</select></div>
      <div class="field"><label>Write to them in</label><select name="lang">${options(LANGS, l.lang || '', '—')}</select></div></div>
    <div class="form-grid"><div class="field"><label>Email</label><input name="email" type="email" value="${esc(l.email)}"></div>
      <div class="field"><label>Contact person</label><input name="contact_name" value="${esc(l.contact_name)}"></div></div>
    <div class="form-grid"><div class="field"><label>Website</label><input name="website" value="${esc(l.website)}"></div>
      <div class="field"><label>Phone or WhatsApp</label><input name="phone" value="${esc(l.phone)}"></div></div>
    <div class="form-grid"><div class="field"><label>Source (for example wave2)</label><input name="source" value="${esc(l.source)}"></div>
      <div class="field"><label>Owner (earns the commission)</label><select name="owner_id" ${admin ? '' : 'disabled'}>${opts(Object.fromEntries(p.team.map((t) => [t.id, t.name])), l.owner_id ?? (admin ? '' : me.user.id), admin ? 'Nobody yet' : null)}</select></div></div>`;
}

async function pipelineLead(head, id) {
  const [l, p, calls] = await Promise.all([api(`/pipeline/leads/${id}`), api('/pipeline?stage=active'), api(`/pipeline/leads/${id}/calls`).catch(() => null)]);
  const admin = me.user.role === 'admin';
  const locked = !admin && ['signed', 'active'].includes(l.stage);
  const stageOpts = Object.fromEntries(Object.entries(STAGE_LABEL).filter(([k]) => admin || k === l.stage || !['signed', 'active'].includes(k)));
  const pr = l.progress;
  render(`${head}<p><a href="#/pipeline/leads">← All partners</a></p>
    <div class="spread"><h2>${esc(l.name)} ${stageChip(l.stage)}</h2><span class="muted small">${[cname(l.country), LEAD_KIND[l.kind], l.owner_name && `Owner: ${esc(l.owner_name)}`].filter(Boolean).join(' · ')}</span></div>
    <div class="card"><h3>${l.next.due ? '⏰ Next step (due)' : 'Next step'}</h3><p>${esc(l.next.text)}</p>
      ${l.next_action && l.next_action !== l.next.suggested ? `<p class="muted small">Suggested: ${esc(l.next.suggested)}</p>` : ''}
      <form id="nextForm" class="row"><input name="next_action" placeholder="Your own next step (optional)" value="${esc(l.next_action)}" style="flex:1;min-width:200px">
        <input name="next_action_on" type="date" value="${esc(l.next_action_on)}" style="width:auto"><button class="btn sm">Save</button></form>
      <form id="stageForm" class="row" style="margin-top:10px"><label>Stage</label><select name="stage" style="width:auto" ${locked ? 'disabled' : ''}>${opts(stageOpts, l.stage)}</select><button class="btn ghost sm" ${locked ? 'disabled' : ''}>Move</button>
        ${admin ? '' : '<span class="muted small">Only Badji marks a partner signed, once the agreement is signed.</span>'}</form></div>
    <form class="card" id="callForm"><h3>📝 How did the call go?</h3>
      <p class="muted small" style="margin-top:0">Pick one and write a few lines in your own words. Mundi drafts the email after the call, sets the next step and its date, and moves the stage.</p>
      <div class="chips" style="margin-bottom:10px">${Object.entries(CALL_OUTCOME).map(([k, v]) => `<label class="chip chip-toggle"><input type="radio" name="outcome" value="${k}" required style="width:auto;margin:0 6px 0 0">${v}</label>`).join('')}</div>
      <textarea name="notes" rows="4" placeholder="What they said, what they need, what you promised. For example: likes the Closed Loop, worried families go around them, wants the one-pager for their team, call again in January."></textarea>
      <div class="row" style="margin-top:8px"><label class="small">Call on</label><input name="held_on" type="date" value="${new Date().toLocaleDateString('sv-SE')}" max="${new Date().toLocaleDateString('sv-SE')}" style="width:auto">
        <button class="btn sm">Save, Mundi plans the rest</button></div></form>
    <div id="calls"></div>
    <form class="card" id="logForm"><h3>Log what happened</h3><div class="row"><select name="kind" style="width:auto">${opts({ email: ACT_KIND.email, reply: ACT_KIND.reply, call: ACT_KIND.call, meeting: ACT_KIND.meeting, note: ACT_KIND.note }, 'note')}</select>
      <input name="body" required placeholder="What was said or sent" style="flex:1;min-width:200px"><button class="btn sm">Log</button></div>
      <p class="muted small">Logging a reply moves a contacted partner to Replied; logging a meeting moves it to Meeting.</p></form>
    <form class="card" id="dealForm"><h3>Meeting, objection and agreement</h3>
      <div class="form-grid"><div class="field"><label>Meeting (date and time)</label><input name="meeting_at" type="datetime-local" value="${esc((l.meeting_at || '').replace(' ', 'T').slice(0, 16))}"></div>
        <div class="field"><label>Their objection or pain point</label><input name="objection" value="${esc(l.objection)}" placeholder="For example: we already have our own matching system"></div></div>
      <div class="form-grid"><div class="field"><label>Signed agreement (link to the PDF)</label><input name="agreement_url" value="${esc(l.agreement_url)}"></div>
        <div class="field"><label>&nbsp;</label><label class="check"><input type="checkbox" name="onboarding_done" ${l.onboarding_done ? 'checked' : ''}> Onboarding call done</label></div></div>
      <div class="form-grid"><div class="field"><label>Their code (for activation)</label><select name="ambassador_id">${opts(Object.fromEntries(p.codes.map((c) => [c.id, `${c.name} (${c.code})`])), l.ambassador_id, '—')}</select></div>
        <div class="field"><label>Their referral offer (host agencies and sponsors)</label><select name="offer_id">${opts(Object.fromEntries(p.offers.map((o) => [o.id, o.name])), l.offer_id, '—')}</select></div></div>
      <div class="field"><label>Notes</label><textarea name="notes" rows="3">${esc(l.notes)}</textarea></div>
      <button class="btn sm">Save</button></form>
    ${calls ? callsCard(calls) : ''}
    <div class="card"><h3>Their code</h3>${pr.code ? `<div class="row" style="align-items:flex-start;gap:16px">
        <img src="/api/pipeline/leads/${l.id}/qr.svg" alt="QR code for ${esc(pr.code)}" style="width:140px;height:140px;border:1px solid var(--line, #e5e5e5);border-radius:8px">
        <div style="flex:1;min-width:220px"><p>Code <code>${esc(pr.code)}</code>${pr.gift_days ? ` gives their families ${pr.gift_days} free days of the Family Pass` : ''}. Families who join with it count for this partner's owner.</p>
          <p><input readonly value="${esc(pr.link)}" onclick="this.select()"></p>
          <p class="row"><button type="button" class="btn ghost sm" id="copyLink">Copy link</button><a class="btn ghost sm" href="/api/pipeline/leads/${l.id}/qr.svg" download="PairMundo-${esc(pr.code)}.svg">⬇ QR code</a></p>
          <p class="muted small">${pr.families_joined} famil${pr.families_joined === 1 ? 'y' : 'ies'} joined with it, ${pr.families_paying} bought a Family Pass.</p></div></div>`
      : `<p>Give this partner their own link and QR code to share with their families. Families who join with it get free days of the Family Pass, and count for the owner of this partner.</p>
        <button type="button" class="btn sm" id="makeCode">Make their code</button>`}</div>
    ${pr.code || l.offer_id ? `<div class="card"><h3>Activation</h3><p>${l.kind === 'sending' ? `🎓 ${pr.aupairs} of ${p.activation.sending_aupairs} au pairs joined with code <code>${esc(pr.code)}</code>.`
      : ['employer', 'relocation', 'school'].includes(l.kind) ? `👪 ${pr.families_paying} famil${pr.families_paying === 1 ? 'y' : 'ies'} who joined with their code bought a Family Pass (the first one activates them).`
      : `🧳 ${pr.placements + pr.referrals} referred au pair${pr.placements + pr.referrals === 1 ? '' : 's'} started.`} ${l.stage === 'active' ? '<strong>Active.</strong>' : l.stage === 'signed' ? 'It becomes active automatically when this is reached.' : ''}</p></div>` : ''}
    <div class="card table-wrap"><h3>History</h3><table>${l.activity.map((a) => `<tr><td class="small muted" style="white-space:nowrap">${fmtTime(a.created_at)}</td><td>${ACT_KIND[a.kind] || ''} ${esc(a.body)}</td><td class="small muted">${esc(a.user_name || 'PairMundo')}</td></tr>`).join('')}</table></div>
    ${l.commissions.length ? `<div class="card table-wrap"><h3>Commission</h3><table>${l.commissions.map((c) => `<tr><td>${esc(c.note || c.kind)}</td><td>${esc(c.user_name)}</td><td>${usd(c.amount_cents)}</td><td class="small">${c.paid_at ? 'Paid' : c.approved_at ? 'Approved' : 'To approve'}</td></tr>`).join('')}</table></div>` : ''}
    <details class="card"><summary><strong>Contact details</strong></summary><form id="leadEdit" style="margin-top:12px">${leadFieldsHtml(l, p)}<button class="btn sm">Save</button>
      ${admin ? '<button type="button" class="btn ghost sm" id="leadDel">Delete</button>' : ''}</form></details>`);
  const save = async (body, msg = 'Saved') => { try { await api(`/pipeline/leads/${l.id}`, { method: 'PUT', body }); toast(msg); route(); } catch (err) { toast(err.message); } };
  if (calls) callsWire(l, calls);
  document.getElementById('nextForm').onsubmit = (e) => { e.preventDefault(); save(formData(e.target)); };
  document.getElementById('stageForm').onsubmit = (e) => { e.preventDefault(); save({ stage: e.target.stage.value }, 'Moved'); };
  document.getElementById('dealForm').onsubmit = (e) => { e.preventDefault(); save({ ...formData(e.target), onboarding_done: e.target.onboarding_done.checked }); };
  document.getElementById('leadEdit').onsubmit = (e) => { e.preventDefault(); save(formData(e.target)); };
  document.querySelectorAll('#callForm input[name=outcome]').forEach((r) => { r.onchange = () => document.querySelectorAll('#callForm .chip-toggle').forEach((c) => c.classList.toggle('on', c.contains(document.querySelector('#callForm input[name=outcome]:checked')))); });
  document.getElementById('callForm').onsubmit = async (e) => {
    e.preventDefault();
    const btn = e.target.querySelector('button'); btn.disabled = true;
    try { await api(`/pipeline/leads/${l.id}/meetings`, { method: 'POST', body: formData(e.target) }); toast('Saved. Mundi is planning the next steps…'); e.target.reset(); e.target.querySelectorAll('.chip-toggle').forEach((c) => c.classList.remove('on')); pipelineCalls(l.id, admin); }
    catch (err) { toast(err.message); } finally { btn.disabled = false; }
  };
  pipelineCalls(l.id, admin);
  document.getElementById('logForm').onsubmit = async (e) => {
    e.preventDefault();
    try { await api(`/pipeline/leads/${l.id}/activity`, { method: 'POST', body: formData(e.target) }); toast('Logged'); route(); } catch (err) { toast(err.message); }
  };
  const make = document.getElementById('makeCode');
  if (make) make.onclick = async () => { try { const c = await api(`/pipeline/leads/${l.id}/code`, { method: 'POST' }); toast(`Code ${c.code} made`); route(); } catch (err) { toast(err.message); } };
  const copy = document.getElementById('copyLink');
  if (copy) copy.onclick = async () => { try { await navigator.clipboard.writeText(pr.link); toast('Link copied'); } catch { toast(pr.link); } };
  const del = document.getElementById('leadDel');
  if (del) del.onclick = async () => {
    if (!confirm(`Delete ${l.name} and its history?`)) return;
    try { await api(`/pipeline/leads/${l.id}`, { method: 'DELETE' }); toast('Deleted'); go('#/pipeline/leads'); } catch (err) { toast(err.message); }
  };
}

// Calls with a partner, held in PairMundo's own meeting room (server/meetings.js).
function callsCard(c) {
  const up = c.meetings.filter((m) => m.upcoming);
  const past = c.meetings.filter((m) => !m.upcoming).slice(0, 5);
  const when = (m) => new Date(m.starts_at).toLocaleString(LANG, { weekday: 'short', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
  return `<div class="card" id="callsCard"><h3>📹 Calls on PairMundo</h3>
    ${up.length ? up.map((m) => `<div class="row" style="justify-content:space-between;border:1px solid var(--line, #e5e5e5);border-radius:10px;padding:10px 12px;margin:6px 0">
        <div><strong>${esc(when(m))}</strong> · ${m.minutes} min<div class="muted small">${esc(m.name || '')}${m.email ? ` · ${esc(m.email)}` : ''}${m.topic ? ` · “${esc(m.topic)}”` : ''}</div></div>
        <div class="row" style="gap:6px"><a class="btn sm" href="${esc(m.room)}" target="_blank" rel="noopener">Join the call</a>
          <button type="button" class="btn ghost sm" data-copy="${esc(m.room)}">Copy room link</button><button type="button" class="btn ghost sm" data-cancel-call="${esc(m.code)}">Cancel</button></div></div>`).join('')
      : '<p class="muted small">No call booked yet.</p>'}
    <p class="small" style="margin-top:10px">Their booking link: they pick a time from your free slots, and the call lands here and in the pipeline by itself.</p>
    <div class="row"><input readonly value="${esc(c.book_link)}" onclick="this.select()" style="flex:1;min-width:220px"><button type="button" class="btn ghost sm" data-copy="${esc(c.book_link)}">Copy</button></div>
    <form id="callAt" class="row" style="margin-top:10px"><button type="button" class="btn ghost sm" id="callNow">Start a call now</button><span class="muted small">or agreed a time by email?</span>
      <input name="at" type="datetime-local" required style="width:auto"><button class="btn ghost sm">Book it and send them the invite</button></form>
    ${c.video === 'daily' ? '' : '<p class="muted small">Calls open in a Jitsi tab for now. Add DAILY_API_KEY on Render and they run inside the PairMundo page.</p>'}
    ${past.length ? `<details><summary class="small">Earlier calls</summary><ul class="small">${past.map((m) => `<li>${esc(when(m))}: ${m.status === 'canceled' ? 'canceled' : m.host_joined_at ? 'held' : 'not joined'}</li>`).join('')}</ul></details>` : ''}</div>`;
}
function callsWire(l, c) {
  const card = document.getElementById('callsCard');
  if (!card) return;
  card.querySelectorAll('[data-copy]').forEach((b) => { b.onclick = async () => { try { await navigator.clipboard.writeText(b.dataset.copy); toast('Link copied'); } catch { toast(b.dataset.copy); } }; });
  card.querySelectorAll('[data-cancel-call]').forEach((b) => { b.onclick = async () => {
    if (!confirm('Cancel this call? They get an email saying so.')) return;
    try { await api(`/pipeline/calls/${b.dataset.cancelCall}/cancel`, { method: 'POST' }); toast('Canceled'); route(); } catch (err) { toast(err.message); }
  }; });
  document.getElementById('callNow').onclick = async () => {
    try {
      const m = await api(`/pipeline/leads/${l.id}/calls`, { method: 'POST', body: {} });
      try { await navigator.clipboard.writeText(m.room); } catch { /* shown below */ }
      window.open(m.room, '_blank', 'noopener');
      toast(`Room open. Send them this link (copied): ${m.room}`);
      route();
    } catch (err) { toast(err.message); }
  };
  document.getElementById('callAt').onsubmit = async (e) => {
    e.preventDefault();
    try { await api(`/pipeline/leads/${l.id}/calls`, { method: 'POST', body: { at: e.target.at.value } }); toast(l.email ? 'Booked. They have the invite.' : 'Booked. Add their email to send the invite.'); route(); } catch (err) { toast(err.message); }
  };
}

const CALL_OUTCOME = { great: '🎉 Went great', interested: '🤔 Interested, needs info', later: '⏳ Not now', no: '🙅 Said no', no_show: '👻 Didn\'t happen' };
// The calls logged for one partner, with what Mundi planned from each: the next step, what's left for Badji, and the email after the call.
async function pipelineCalls(leadId, admin) {
  const box = document.getElementById('calls'); if (!box) return;
  let r;
  try { r = await api(`/pipeline/leads/${leadId}/meetings`); } catch { return; }
  if (!document.body.contains(box)) return;
  const call = (m) => {
    const p = m.plan; const e = m.email;
    const sent = e && e.status === 'sent'; const open = e && ['draft', 'queued', 'held', 'failed'].includes(e.status);
    return `<div class="card" data-call="${m.id}"><div class="spread"><strong>${fmtDate(m.held_on)} · ${CALL_OUTCOME[m.outcome] || esc(m.outcome_label)}</strong><span class="muted small">${esc(m.user_name || '')}</span></div>
      ${m.notes ? `<p style="white-space:pre-wrap">${esc(m.notes)}</p>` : ''}
      ${m.status === 'planning' ? '<p class="muted">⏳ Mundi is reading your notes and planning the next steps…</p>'
      : m.status === 'failed' ? `<p>Mundi couldn't plan this one: ${esc(m.error || 'unknown error')}</p><button class="btn ghost sm" data-replan="${m.id}">Try again</button>`
      : `<div style="border-left:3px solid var(--brand);padding-left:12px">
          ${p.summary ? `<p><strong>🤖 Mundi:</strong> ${esc(p.summary)}</p>` : ''}
          <p><strong>Next step:</strong> ${esc(p.next_action || '')} <span class="muted">(due ${fmtDate(p.next_action_on)})</span></p>
          ${p.tasks?.length ? `<p style="margin-bottom:4px"><strong>For you:</strong></p><ul style="margin-top:0">${p.tasks.map((t) => `<li>${esc(t)}</li>`).join('')}</ul>` : ''}
          ${p.note ? `<p class="small">${esc(p.note)}</p>` : ''}${p.no_email ? `<p class="small">✉️ ${esc(p.no_email)}</p>` : ''}
          ${p.onepager ? `<p class="small"><a href="${esc(p.onepager)}" target="_blank">Their one-pager</a> is linked under the email.</p>` : ''}</div>
        ${e ? `<div style="margin-top:10px"><div class="spread"><strong>✉️ Email after the call</strong><span class="chip ${sent ? 'ok' : open ? 'warn' : ''}">${sent ? `Sent ${fmtDate(e.sent_at)}` : e.status === 'queued' ? 'Sending' : open ? 'Waiting for your OK' : 'Not sent'}</span></div>
          ${open && admin ? `<div class="field"><label>Subject</label><input data-f="subject" value="${esc(e.subject || '')}"></div><div class="field"><textarea data-f="text" rows="9">${esc(e.text || '')}</textarea></div>
            <p class="muted small">To ${esc(e.email)}. ${e.image ? `Picture under the words: <a href="/media/email/${esc(e.image)}" target="_blank">${esc(e.image)}</a>. ` : ''}Your signature is added when it's sent.</p>
            <div class="row" style="gap:6px;flex-wrap:wrap"><button class="btn sm" data-msg="${e.id}" data-act="send">Send now</button><button class="btn ghost sm" data-msg="${e.id}" data-act="save">Save changes</button>
              <button class="btn ghost sm" data-msg="${e.id}" data-act="skip">Don't send</button><button class="btn ghost sm" data-replan="${m.id}">Plan again</button></div>`
          : `<details><summary class="small">${esc(e.subject || 'The email')}</summary><pre style="white-space:pre-wrap">${esc(e.text || '')}</pre></details>${open ? '<p class="muted small">Waiting for Badji\'s OK.</p>' : ''}`}</div>` : ''}`}</div>`;
  };
  box.innerHTML = r.meetings.length ? `<h3 style="margin:8px 0">Calls (${r.meetings.length})</h3>${r.meetings.map(call).join('')}` : '';
  box.querySelectorAll('[data-msg]').forEach((b) => { b.onclick = async () => {
    const c = b.closest('[data-call]'); const body = { action: b.dataset.act };
    c.querySelectorAll('[data-f]').forEach((f) => { body[f.dataset.f] = f.value; });
    b.disabled = true;
    try { await api(`/admin/outreach/messages/${b.dataset.msg}`, { method: 'POST', body }); toast({ send: 'Sent', save: 'Saved', skip: 'Dropped' }[body.action]); pipelineCalls(leadId, admin); }
    catch (err) { toast(err.message); b.disabled = false; }
  }; });
  box.querySelectorAll('[data-replan]').forEach((b) => { b.onclick = async () => {
    b.disabled = true; toast('Mundi is planning again…');
    try { await api(`/pipeline/meetings/${b.dataset.replan}/plan`, { method: 'POST' }); route(); } catch (err) { toast(err.message); b.disabled = false; }
  }; });
  // While Mundi is still planning, look again in a few seconds.
  if (r.meetings.some((m) => m.status === 'planning')) setTimeout(() => { if (document.body.contains(box)) pipelineCalls(leadId, admin); }, 4000);
}

async function pipelineImport(head) {
  const admin = me.user.role === 'admin';
  const p = admin ? await api('/pipeline?stage=active') : null;
  render(`${head}<form class="card" id="imp"><h2>Import partners from a spreadsheet</h2>
    <p class="muted small">Save the sheet as CSV and choose the file, or paste it. Columns are found by their headers: Agency or Name (needed), Email, Country, Type, Language, Website, Contact, Phone, Source, Notes, Stage (such as Contacted, Meeting or Active) and Next step. Partners whose email is already in the pipeline are skipped.</p>
    <div class="field"><label>CSV file</label><input type="file" id="impFile" accept=".csv,text/csv"></div>
    <div class="field"><label>Or paste it here</label><textarea name="csv" rows="8" placeholder="Agency,Email,Country,Type,Language"></textarea></div>
    <div class="form-grid"><div class="field"><label>Source, when the sheet has none (for example wave3)</label><input name="source"></div>
      ${admin ? `<div class="field"><label>Owner</label><select name="owner_id">${opts(Object.fromEntries(p.team.map((t) => [t.id, t.name])), '', 'Nobody yet')}</select></div>` : ''}</div>
    <label class="check"><input type="checkbox" name="contacted"> They already got the first email (mark them contacted, follow-up due in 7 days)</label>
    <label class="check"><input type="checkbox" name="update"> For partners already in the pipeline, fill in details that are empty</label>
    <button class="btn" style="margin-top:10px">Import</button><div id="impOut"></div></form>`);
  document.getElementById('impFile').onchange = async (e) => { const f = e.target.files[0]; if (f) document.querySelector('#imp [name=csv]').value = await f.text(); };
  document.getElementById('imp').onsubmit = async (e) => {
    e.preventDefault();
    const f = formData(e.target);
    try {
      const r = await api('/pipeline/import', { method: 'POST', body: { csv: f.csv, source: f.source, owner_id: f.owner_id, stage: e.target.contacted.checked ? 'contacted' : null, update: e.target.update.checked } });
      document.getElementById('impOut').innerHTML = `<div class="alert ok">Added ${r.added}, updated ${r.updated}, skipped ${r.skipped}.</div>${r.errors.length ? `<div class="alert warning">${r.errors.map(esc).join('<br>')}</div>` : ''}`;
    } catch (err) { document.getElementById('impOut').innerHTML = `<div class="alert error">${esc(err.message)}</div>`; }
  };
}

async function pipelineReport(head, qs) {
  const r = await api(`/pipeline/report?${new URLSearchParams([...qs.entries()])}`);
  const n = r.numbers;
  const tiles = [['First emails', n.contacted], ['Replies', n.replied], ['Reply rate', n.reply_rate == null ? '—' : `${n.reply_rate}%`], ['Meetings', n.meetings], ['Signed', n.signed], ['Activated', n.activated], ['Declined', n.declined], ['Added', n.added]];
  render(`${head}<form class="card row" id="rep"><label>From</label><input type="date" name="from" value="${esc(r.from)}" style="width:auto"><label>to</label><input type="date" name="to" value="${esc(r.to)}" style="width:auto"><button class="btn sm">Show</button></form>
    <div class="grid" style="grid-template-columns:repeat(auto-fill,minmax(130px,1fr))">${tiles.map(([k, v]) => `<div class="card"><div class="muted small">${k}</div><div style="font-size:1.6rem;font-weight:800">${v}</div></div>`).join('')}</div>
    <div class="card"><div class="spread"><h3>The Friday update</h3><button class="btn sm" id="copyRep">Copy</button></div><textarea id="repText" rows="12" readonly>${esc(r.text)}</textarea></div>`);
  document.getElementById('rep').onsubmit = (e) => { e.preventDefault(); go(`#/pipeline/report?${new URLSearchParams(formData(e.target))}`); };
  document.getElementById('copyRep').onclick = async () => { try { await navigator.clipboard.writeText(r.text); } catch { document.getElementById('repText').select(); document.execCommand('copy'); } toast('Copied'); };
}

// Families brought in through each code: who joined, who paid for a pass, placements started and what it earned.
async function pipelineFamilies(head, qs) {
  const admin = me.user.role === 'admin';
  const month = qs.get('month') || new Date().toISOString().slice(0, 7);
  const d = await api(`/pipeline/families?${new URLSearchParams({ month, ...(qs.get('user') ? { user: qs.get('user') } : {}) })}`);
  const r = d.rates;
  const onb = r?.bonus_basis === 'onboarded';
  const bonusCount = onb ? d.new_onboarded_families : d.new_paying_families;
  const bonus = r?.bonus_families ? Math.min(100, Math.round((bonusCount / r.bonus_families) * 100)) : null;
  const sel = (k, v) => go(`#/pipeline/families?${new URLSearchParams({ month, ...(d.user_id ? { user: d.user_id } : {}), [k]: v })}`);
  render(`${head}<div class="spread"><form class="row"><label>Month</label><input type="month" id="famMonth" value="${esc(month)}" style="width:auto">
      ${admin && d.team?.length ? `<select id="famUser" style="width:auto">${opts(Object.fromEntries(d.team.map((t) => [t.user_id, t.name])), d.user_id)}</select>` : ''}</form></div>
    ${!d.user_id ? '<div class="empty">No one on the team yet.</div>' : `
    <div class="grid" style="grid-template-columns:repeat(auto-fill,minmax(160px,1fr));margin-bottom:16px">
      ${r?.onboard_cents ? `<div class="card" style="margin:0"><div class="muted small">Families onboarded</div><div style="font-size:1.8rem;font-weight:800">${d.new_onboarded_families}</div></div>` : ''}
      <div class="card" style="margin:0"><div class="muted small">New paying families</div><div style="font-size:1.8rem;font-weight:800">${d.new_paying_families}</div></div>
      <div class="card" style="margin:0"><div class="muted small">Placements started</div><div style="font-size:1.8rem;font-weight:800">${d.starts}</div></div>
      <div class="card" style="margin:0"><div class="muted small">Earned on families</div><div style="font-size:1.8rem;font-weight:800">${usd(d.earned_cents)}</div></div></div>
    ${bonus != null ? `<div class="card"><div class="spread"><strong>Monthly bonus: ${usd(r.bonus_cents)} at ${r.bonus_families} ${onb ? 'onboarded' : 'new paying'} families</strong><span>${bonusCount} of ${r.bonus_families}</span></div>
      <div style="height:10px;border-radius:5px;background:var(--line, #e5e5e5);margin-top:8px"><div style="height:10px;border-radius:5px;width:${bonus}%;background:var(--brand, #3b5bdb)"></div></div></div>` : ''}
    <div class="card table-wrap"><h3>By code</h3><table><tr><th>Partner</th><th>Code</th><th>Joined</th><th>Onboarded</th><th>Paying</th><th>Started</th><th>Earned (${esc(month)})</th><th>Earned in all</th></tr>
      ${d.codes.map((c) => `<tr><td>${c.lead_id ? `<a href="#/pipeline/lead/${c.lead_id}">${esc(c.name)}</a>` : esc(c.name)}${c.stage ? ` ${stageChip(c.stage)}` : ''}</td><td><code>${esc(c.code)}</code></td>
        <td>${c.families_joined}</td><td>${c.families_onboarded}</td><td>${c.families_paying}</td><td>${c.starts}</td><td>${usd(c.earned_month_cents)}</td><td>${usd(c.earned_cents)}</td></tr>`).join('')
        || '<tr><td colspan="8" class="muted">No codes yet. Open a partner and press "Make their code".</td></tr>'}</table>
      <p class="muted small">${r?.onboard_cents ? `You earn ${usd(r.onboard_cents)} for each family who joins with one of these codes and is onboarded: email confirmed, a photo, a few words about them and ID verified. ` : ''}${r?.pass_pct ? `${r.onboard_cents ? 'On top of that, you' : 'You'} earn ${r.pass_pct}% of every Family Pass a family who joined with one of these codes buys, in their first ${r.share_months} months${r.start_cents ? `, and ${usd(r.start_cents)} when their au pair starts` : ''}. ` : ''}Pay lines appear under ${admin ? 'Pay & team' : 'Your pay'} and are paid once Badji approves them.</p></div>`}`);
  document.getElementById('famMonth').onchange = (e) => sel('month', e.target.value);
  const u = document.getElementById('famUser');
  if (u) u.onchange = (e) => sel('user', e.target.value);
}

// Your own code and your partners' codes, each with its link, QR code and ready-made materials to print or post.
async function pipelineMaterials(head, qs) {
  const d = await api('/pipeline/materials');
  const code = d.codes.find((c) => c.code === qs.get('code')) || d.codes[0];
  const lang = d.langs[qs.get('lang')] ? qs.get('lang') : 'en';
  const sel = (k, v) => go(`#/pipeline/materials?${new URLSearchParams({ ...(code ? { code: code.code } : {}), lang, [k]: v })}`);
  const own = !d.has_own ? `<div class="card"><h3>Make your own code</h3><p>Your own link and QR code, for families you meet yourself: in parent groups, at preschools, at events. Families who join with it get 30 free days of the Family Pass, and count for you.</p>
    <div class="row"><input id="ownCode" placeholder="Pick a code, like LIISE (optional)" maxlength="12" style="flex:1;min-width:200px;text-transform:uppercase"><button class="btn sm" id="makeOwn">Make my code</button></div>
    <p class="muted small">3 to 12 letters or digits. Leave it empty and we make one from your first name. It can't be changed later.</p></div>` : '';
  if (!code) {
    render(`${head}${own}<div class="empty">No codes yet. Make your own above, or open a partner and press "Make their code".</div>`);
  } else {
    const url = (kind, extra = '') => `/api/pipeline/materials/${encodeURIComponent(code.code)}/${kind}.svg?lang=${lang}${extra}`;
    render(`${head}${own}
    <div class="card"><div class="row"><label>Code</label><select id="matCode" style="width:auto">${opts(Object.fromEntries(d.codes.map((c) => [c.code, `${c.code} · ${c.name}`])), code.code)}</select>
      <label>Language</label><select id="matLang" style="width:auto">${opts(d.langs, lang)}</select></div>
      <div class="row" style="align-items:flex-start;gap:20px;margin-top:12px">
        <img src="/api/pipeline/materials/${encodeURIComponent(code.code)}/qr.svg" alt="QR code for ${esc(code.code)}" style="width:150px;height:150px;border:1px solid var(--line);border-radius:8px">
        <div style="flex:1;min-width:220px"><p><strong>${esc(code.name)}</strong>${code.gift_days ? ` · ${code.gift_days} free Family Pass days for families who join with it` : ''}</p>
          <div class="row"><input id="matLink" readonly value="${esc(code.link)}" style="flex:1"><button class="btn sm" id="copyMatLink">Copy link</button></div>
          <p class="row" style="margin-top:8px"><a class="btn ghost sm" href="/api/pipeline/materials/${encodeURIComponent(code.code)}/qr.svg?download=1">⬇ QR code (SVG, for print)</a>
            <button class="btn ghost sm" data-png="/api/pipeline/materials/${encodeURIComponent(code.code)}/qr.svg" data-name="PairMundo-QR-${esc(code.code)}" data-size="1200">⬇ QR code (PNG)</button></p></div></div></div>
    <div class="grid" style="grid-template-columns:repeat(auto-fill,minmax(240px,1fr))">
      ${Object.entries(d.kinds).map(([k, label]) => `<div class="card" style="margin:0"><h3 style="margin-top:0">${esc(label)}</h3>
        <img src="${url(k)}" alt="${esc(label)}" style="width:100%;border:1px solid var(--line);border-radius:8px;background:#fff" loading="lazy">
        <div class="row" style="margin-top:8px"><button class="btn sm" data-png="${url(k)}" data-name="PairMundo-${k}-${esc(code.code)}-${lang}">⬇ PNG</button>
          <a class="btn ghost sm" href="${url(k, '&download=1')}">⬇ SVG</a>${k === 'poster' ? `<button class="btn ghost sm" data-print="${url(k)}">🖨 Print or PDF</button>` : ''}</div></div>`).join('')}</div>
    <div class="card"><h3>Ready-to-paste posts</h3><p class="muted small">Ask the group admin before posting. In Sweden, posts you're paid for need an ad label, like #reklam.</p>
      ${code.captions[lang].map(([title, text], i) => `<div class="field"><label>${esc(title)}</label><textarea rows="6" id="cap${i}" readonly>${esc(text)}</textarea>
        <button class="btn ghost sm" data-copy="cap${i}">Copy</button></div>`).join('')}</div>
    <div class="card"><h3>Where these work</h3><ul class="small">
      <li><strong>Poster:</strong> preschool and school notice boards, libraries, cafés, international churches and expat events. Print at A4, or A5 for handouts.</li>
      <li><strong>Square post:</strong> Facebook groups for Stockholm parents and expats, and Instagram.</li>
      <li><strong>Story:</strong> Instagram and Facebook stories, and WhatsApp status.</li>
      <li><strong>Partner codes:</strong> pick a partner above to make the same materials with their code, to hand to the partner for their families.</li></ul></div>`);
    document.getElementById('matCode').onchange = (e) => sel('code', e.target.value);
    document.getElementById('matLang').onchange = (e) => sel('lang', e.target.value);
    document.getElementById('copyMatLink').onclick = async () => { try { await navigator.clipboard.writeText(code.link); } catch { document.getElementById('matLink').select(); document.execCommand('copy'); } toast('Copied'); };
    document.querySelectorAll('[data-copy]').forEach((b) => { b.onclick = async () => { const t = document.getElementById(b.dataset.copy); try { await navigator.clipboard.writeText(t.value); } catch { t.select(); document.execCommand('copy'); } toast('Copied'); }; });
    document.querySelectorAll('[data-png]').forEach((b) => { b.onclick = () => svgToPng(b.dataset.png, b.dataset.name, Number(b.dataset.size) || 0).catch((err) => toast(err.message)); });
    document.querySelectorAll('[data-print]').forEach((b) => { b.onclick = () => {
      const w = window.open('', '_blank'); if (!w) return toast('Allow pop-ups to print');
      w.document.write(`<!doctype html><title>PairMundo poster</title><style>@page{size:A4;margin:0}html,body{margin:0}img{width:100%;height:100vh;object-fit:contain;display:block}</style><img src="${b.dataset.print}" onload="setTimeout(()=>print(),300)">`);
      w.document.close();
    }; });
  }
  const make = document.getElementById('makeOwn');
  if (make) make.onclick = async () => { try { const r = await api('/pipeline/my-code', { method: 'POST', body: { code: document.getElementById('ownCode').value } }); toast(`Your code is ${r.code}`); go(`#/pipeline/materials?code=${r.code}`); } catch (err) { toast(err.message); } };
}
/** Turns one of our SVGs into a PNG download, at its own size (or size x size for a QR code). */
async function svgToPng(url, name, size) {
  const text = await (await fetch(url, { credentials: 'same-origin' })).text();
  const blobUrl = URL.createObjectURL(new Blob([text], { type: 'image/svg+xml' }));
  try {
    const img = await new Promise((ok, fail) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => fail(new Error('Could not draw the image')); i.src = blobUrl; });
    const w = size || img.naturalWidth || 1080; const h = size || img.naturalHeight || 1080;
    const c = Object.assign(document.createElement('canvas'), { width: w, height: h });
    const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); g.drawImage(img, 0, 0, w, h);
    const png = await new Promise((ok) => c.toBlob(ok, 'image/png'));
    const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(png), download: `${name}.png` });
    document.body.append(a); a.click(); a.remove();
  } finally { URL.revokeObjectURL(blobUrl); }
}

async function pipelinePay(head, qs) {
  const admin = me.user.role === 'admin';
  const month = qs.get('month') || new Date().toISOString().slice(0, 7);
  const d = await api(`/pipeline/pay?month=${month}`);
  const kindLabel = { signed: 'Signed partner', activated: 'Activated partner', revenue: 'Revenue share', bonus: 'Bonus', adjustment: 'Adjustment' };
  const stmt = (s) => `<div class="card table-wrap"><div class="spread"><h3>${esc(s.name)} · ${esc(month)}</h3>
      ${admin ? `<button class="btn sm" data-paid="${s.user_id}" ${s.unpaid_cents ? '' : 'disabled'}>Mark ${usd(s.unpaid_cents)} as paid</button>` : ''}</div>
    ${s.rates ? `<p class="muted small">Rates: ${[`${usd(s.rates.base_cents)} base a month`, s.rates.signed_cents && `${usd(s.rates.signed_cents)} per signed partner`, s.rates.activated_cents && `${usd(s.rates.activated_cents)} per activated partner`,
      s.rates.revshare_pct && `${s.rates.revshare_pct}% revenue share in a partner's first year`, s.rates.onboard_cents && `${usd(s.rates.onboard_cents)} per family onboarded`, s.rates.pass_pct && `${s.rates.pass_pct}% of every Family Pass your families buy in their first ${s.rates.share_months} months`,
      s.rates.start_cents && `${usd(s.rates.start_cents)} per placement started`, s.rates.bonus_cents && s.rates.bonus_families && `${usd(s.rates.bonus_cents)} bonus in a month with ${s.rates.bonus_families}+ ${s.rates.bonus_basis === 'onboarded' ? 'onboarded' : 'new paying'} families`].filter(Boolean).join(', ')}.${s.rates.activated_cents ? ` Quarterly bonus progress: ${s.quarter_activated} activated this quarter.` : ''}</p>` : ''}
    <table><tr><td>Base</td><td></td><td>${usd(s.base_cents)}</td><td class="small">${s.base_paid ? 'Paid' : ''}</td></tr>
    ${s.lines.map((c) => `<tr><td>${kindLabel[c.kind]}</td><td class="small">${esc(c.note || c.lead_name || '')}</td><td>${usd(c.amount_cents)}</td><td class="small">${c.paid_at ? 'Paid' : c.approved_at ? 'Approved' : 'To approve'}
      ${admin && !c.paid_at && ['revenue', 'bonus', 'adjustment'].includes(c.kind) ? ` <a href="#" data-del-line="${c.id}">remove</a>` : ''}</td></tr>`).join('')}
    <tr><th>Total</th><th></th><th>${usd(s.total_cents)}</th><th class="small">${s.pending_cents ? `+ ${usd(s.pending_cents)} to approve` : ''}</th></tr></table></div>`;
  render(`${head}<div class="spread"><form id="payMonth" class="row"><label>Month</label><input type="month" name="month" value="${esc(month)}" style="width:auto"></form>
      ${admin ? `<a class="btn ghost sm" href="/api/pipeline/pay.csv?month=${esc(month)}">⬇ Pay sheet (CSV)</a>` : ''}</div>
    <p class="muted small">Commission is paid for outcomes only. Signed: the agreement is signed and the onboarding call is done. Activated: a sending agency has 10 au pairs who joined with its code, or a host agency's first referred au pair starts, within 6 months of signing. Badji approves each line before it's paid.</p>
    ${admin && d.to_approve.length ? `<div class="card table-wrap"><div class="spread"><h3>To approve (${d.to_approve.length})</h3><button class="btn sm" id="approveAll">Approve all</button></div>
      <table>${d.to_approve.map((c) => `<tr><td>${esc(c.user_name)}</td><td>${esc(c.note || c.lead_name)}</td><td>${usd(c.amount_cents)}</td><td><button class="btn ghost sm" data-approve="${c.id}">Approve</button></td></tr>`).join('')}</table></div>` : ''}
    ${d.statements.map(stmt).join('') || '<div class="empty">No one on the team yet.</div>'}
    ${admin ? `<form class="card" id="lineNew"><h3>Add revenue share, a bonus or a correction</h3>
      <div class="form-grid"><div class="field"><label>Who</label><select name="user_id" required>${opts(Object.fromEntries(d.team.map((t) => [t.user_id, t.name])), '', '—')}</select></div>
        <div class="field"><label>What</label><select name="kind">${opts({ revenue: 'Revenue share', bonus: 'Quarterly bonus', adjustment: 'Correction (can be negative)' }, 'revenue')}</select></div></div>
      <div class="form-grid"><div class="field"><label>Amount (US$)</label><input name="amount" inputmode="decimal" required></div>
        <div class="field"><label>Note</label><input name="note" placeholder="7% of €100 placement fee, Agency X"></div></div><button class="btn sm">Add</button></form>
    <div class="card table-wrap"><h3>Team</h3><table><tr><th>Name</th><th>Base / month</th><th>Per signed</th><th>Per activated</th><th>Revenue share %</th><th>Per family onboarded</th><th>Family Pass %</th><th>Per start</th><th>Bonus: families / US$</th><th>Active</th><th></th></tr>
      ${d.team.map((t) => `<tr data-team="${t.user_id}"><td>${esc(t.name)}<div class="muted small">${esc(t.email)}</div></td>
        <td><input name="base" value="${toCents(t.base_cents)}" size="6"></td><td><input name="signed" value="${toCents(t.signed_cents)}" size="5"></td><td><input name="activated" value="${toCents(t.activated_cents)}" size="5"></td>
        <td><input name="revshare_pct" value="${t.revshare_pct}" size="4"></td><td><input name="onboard" value="${toCents(t.onboard_cents ?? 0)}" size="4"></td><td><input name="pass_pct" value="${t.pass_pct ?? 0}" size="4"></td><td><input name="start" value="${toCents(t.start_cents ?? 0)}" size="4"></td>
        <td><input name="bonus_families" value="${t.bonus_families ?? 0}" size="3"> <select name="bonus_basis" style="width:auto">${opts({ paying: 'paying', onboarded: 'onboarded' }, t.bonus_basis || 'paying')}</select> / <input name="bonus" value="${toCents(t.bonus_cents ?? 0)}" size="4"></td><td><input type="checkbox" name="active" ${t.active ? 'checked' : ''}></td><td><button class="btn ghost sm" data-save-team="${t.user_id}">Save</button></td></tr>`).join('')
      || '<tr><td colspan="11" class="muted">Nobody yet.</td></tr>'}</table><p class="muted small">New rates apply to what is earned from now on. Unticking Active signs them out and stops their login.</p></div>
    <form class="card" id="teamNew"><h3>Add a partner manager</h3><p class="muted small">They get an account that sees only Partnerships and their pay, and an email explaining how to set their password.</p>
      <div class="form-grid"><div class="field"><label>Name</label><input name="name" required></div><div class="field"><label>Work email</label><input name="email" type="email" required></div></div>
      <div class="form-grid"><div class="field"><label>Base a month (US$)</label><input name="base" value="400"></div><div class="field"><label>Per signed partner (US$)</label><input name="signed" value="40"></div></div>
      <div class="form-grid"><div class="field"><label>Per activated partner (US$)</label><input name="activated" value="80"></div><div class="field"><label>Revenue share (%)</label><input name="revshare_pct" value="7"></div></div>
      <p class="muted small">For a Family Growth Lead, set the partner amounts to 0 and pay on families instead, in steps: a fixed amount per family onboarded, a share of each Family Pass, and an amount per placement started.</p>
      <div class="form-grid"><div class="field"><label>Per family onboarded (US$)</label><input name="onboard" value="0"></div><div class="field"><label>Share of each Family Pass their families buy (%)</label><input name="pass_pct" value="0"></div></div>
      <div class="form-grid"><div class="field"><label>Per placement started (US$)</label><input name="start" value="0"></div><div class="field"><label>Monthly bonus counts</label><select name="bonus_basis">${opts({ onboarded: 'Onboarded families', paying: 'New paying families' }, 'onboarded')}</select></div></div>
      <div class="form-grid"><div class="field"><label>Monthly bonus from this many families</label><input name="bonus_families" value="0"></div><div class="field"><label>Monthly bonus (US$)</label><input name="bonus" value="0"></div></div>
      <button class="btn sm">Add and send the invite</button></form>` : ''}`);
  document.querySelector('#payMonth input').onchange = (e) => go(`#/pipeline/pay?month=${e.target.value}`);
  const run = async (fn, msg) => { try { await fn(); toast(msg); route(); } catch (err) { toast(err.message); } };
  document.querySelectorAll('[data-paid]').forEach((b) => { b.onclick = () => confirm(`Mark ${month} as paid for this person?`) && run(() => api('/pipeline/pay/paid', { method: 'POST', body: { user_id: b.dataset.paid, month } }), 'Marked as paid'); });
  document.querySelectorAll('[data-approve]').forEach((b) => { b.onclick = () => run(() => api('/pipeline/pay/approve', { method: 'POST', body: { ids: [b.dataset.approve] } }), 'Approved'); });
  const all = document.getElementById('approveAll');
  if (all) all.onclick = () => run(() => api('/pipeline/pay/approve', { method: 'POST', body: { ids: d.to_approve.map((c) => c.id) } }), 'Approved');
  document.querySelectorAll('[data-del-line]').forEach((a) => { a.onclick = (e) => { e.preventDefault(); if (confirm('Remove this line?')) run(() => api(`/pipeline/pay/lines/${a.dataset.delLine}`, { method: 'DELETE' }), 'Removed'); }; });
  document.querySelectorAll('[data-save-team]').forEach((b) => { b.onclick = () => {
    const tr_ = b.closest('tr'); const v = (n) => tr_.querySelector(`[name=${n}]`);
    run(() => api(`/pipeline/team/${b.dataset.saveTeam}`, { method: 'PUT', body: { base: v('base').value, signed: v('signed').value, activated: v('activated').value, revshare_pct: v('revshare_pct').value,
      onboard: v('onboard').value, pass_pct: v('pass_pct').value, start: v('start').value, bonus_families: v('bonus_families').value, bonus_basis: v('bonus_basis').value, bonus: v('bonus').value, active: v('active').checked } }), 'Saved');
  }; });
  const line = document.getElementById('lineNew');
  if (line) line.onsubmit = (e) => { e.preventDefault(); run(() => api('/pipeline/pay/lines', { method: 'POST', body: formData(e.target) }), 'Added'); };
  const team = document.getElementById('teamNew');
  if (team) team.onsubmit = (e) => { e.preventDefault(); run(() => api('/pipeline/team', { method: 'POST', body: formData(e.target) }), 'Added. Invite sent.'); };
}

// ---------- jobs at PairMundo ----------
// The public job page and application form, and the candidate's test task page (from the link in their email).
// Careers: every open role at PairMundo, linked from the footer. Staff pages are in English, and so are job posts.
views.careers = async () => {
  const { jobs } = await api('/jobs');
  render(`<div style="max-width:760px;margin:24px auto"><h1>Careers at PairMundo</h1>
    <p class="muted">We're a small, remote team helping au pairs and host families find each other safely, all over the world.</p>
    ${jobs.map((j) => `<a class="card" style="display:block;text-decoration:none;color:inherit" href="#/jobs/${esc(j.slug)}"><h2>${esc(j.title)}</h2><p class="muted small">${esc(j.meta)}</p><p>${esc(j.role)}</p>${j.locations ? `<p class="small">📍 ${j.locations.map((l) => `${esc(l.city)} ${flag(l.country)}`).join(' · ')}</p>` : j.region ? `<p class="small">📍 For people living in ${esc(j.region)}</p>` : ''}<span class="btn sm">${j.apply === 'signup' ? 'See the role and sign up' : 'See the role and apply'}</span></a>`).join('')
      || '<div class="card"><p>No open roles right now. Check back soon.</p></div>'}</div>`);
};

views.jobs = async ([slug], qs) => {
  if (!slug) return go('#/careers');
  if (slug === 'test') return jobTest(qs.get('t'));
  const j = await api(`/jobs/${encodeURIComponent(slug)}`);
  const list = (items) => `<ul>${items.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>`;
  // Each role is for one of our markets: the country is fixed, and the server refuses anyone living elsewhere.
  // A role in several cities: pick yours.
  const countryField = j.locations ? `<select name="location" required><option value="">—</option>${j.locations.map((l) => `<option value="${esc(`${l.city}, ${l.country}`)}">${esc(l.city)}, ${esc(cname(l.country))}</option>`).join('')}</select>`
    : j.country ? `<input value="${esc(cname(j.country))}" disabled><input type="hidden" name="country" value="${esc(j.country)}">`
    : j.countries ? `<select name="country" required><option value="">—</option>${j.countries.map((c) => [c, cname(c)]).sort((a, b) => a[1].localeCompare(b[1])).map(([c, n]) => `<option value="${esc(c)}">${esc(n)}</option>`).join('')}</select>`
    : `<select name="country" required>${options(COUNTRIES, '', '—')}</select>`;
  render(`<p style="max-width:760px;margin:16px auto 0"><a href="#/careers">← All jobs</a></p><div class="card" style="max-width:760px;margin:12px auto 24px"><h1>${esc(j.title)}</h1><p class="muted">${esc(j.meta)}</p>
    ${j.locations ? `<div class="alert">📍 Open in ${esc(j.locations.map((l) => l.city).join(', ').replace(/, ([^,]*)$/, ' and $1'))}. You need to live in the city you apply for.</div>`
      : j.region ? `<div class="alert">📍 This role is only open to people living in ${esc(j.region)}.</div>` : ''}
    <p>${esc(j.about)}</p><p>${esc(j.role)}</p>
    <h3>What you'll do</h3>${list(j.tasks)}<h3>What we're looking for</h3>${list(j.needs)}<h3>Pay</h3>${list(j.pay_public || [])}</div>
    ${!j.open ? '<div class="card" style="max-width:760px;margin:0 auto"><p>This role is closed to new applications.</p></div>'
    : j.apply === 'signup' ? `<div class="card" style="max-width:760px;margin:0 auto 24px"><h2>Join</h2><p>There's no application: create your account and you get your personal link and code by email.</p><a class="btn" href="${esc(j.signup_url)}">Sign up</a></div>`
    : j.apply === 'short' ? `<form class="card" id="apply" style="max-width:760px;margin:0 auto 24px"><h2>Apply</h2>
      <div class="form-grid"><div class="field"><label>Full name</label><input name="name" required autocomplete="name"></div>
        <div class="field"><label>Email</label><input name="email" type="email" required autocomplete="email"></div></div>
      <div class="form-grid"><div class="field"><label>${j.locations ? 'City you live in' : 'Country you live in'}</label>${countryField}</div>
        <div class="field"><label>Phone or WhatsApp</label><input name="phone" required autocomplete="tel"></div></div>
      ${(j.questions || []).map((q) => `<div class="field"><label>${esc(q.label)}</label><textarea name="${esc(q.key)}" rows="3" required></textarea></div>`).join('')}
      <p class="muted small">We use your application only to consider you for this role, and delete it if you ask us to.</p>
      <button class="btn">Send application</button><div id="err"></div></form>`
    : `<form class="card" id="apply" style="max-width:760px;margin:0 auto 24px"><h2>Apply</h2>
      <div class="form-grid"><div class="field"><label>Full name</label><input name="name" required autocomplete="name"></div>
        <div class="field"><label>Email</label><input name="email" type="email" required autocomplete="email"></div></div>
      <div class="form-grid"><div class="field"><label>Country you live in</label>${countryField}</div>
        <div class="field"><label>Phone or WhatsApp</label><input name="phone" autocomplete="tel"></div></div>
      <div class="form-grid"><div class="field"><label>LinkedIn profile (optional)</label><input name="linkedin" placeholder="https://linkedin.com/in/…"></div>
        <div class="field"><label>${esc(j.years_label || 'Years of B2B outreach, lead generation or partnerships')}</label><input name="years_b2b" type="number" min="0" max="50" step="0.5" required></div></div>
      <div class="field"><label>Languages you work in</label><input name="languages" placeholder="English, Spanish…"></div>
      <label class="check"><input type="checkbox" name="hours_ok"> ${esc(j.hours_label || 'I can work 4 hours a day, Monday to Friday, and be online 15:00 to 17:00 Central European Time')}</label>
      <div class="field"><label>Link to a 2-minute video introducing yourself (Loom, YouTube unlisted or Google Drive)</label><input name="video_url" type="url" placeholder="https://"></div>
      <div class="field"><label>${esc(j.campaign_question || 'Tell us about an outreach campaign you ran: how many people you contacted, the reply rate, and what you changed to improve it.')}</label><textarea name="campaign_answer" rows="5" required></textarea></div>
      <div class="field"><label>${esc(j.objection_by || 'An agency')} replies: "${esc(j.objection)}" What do you write back?</label><textarea name="objection_answer" rows="5" required></textarea></div>
      <div class="field"><label>Your CV (PDF, under 4 MB)</label><input type="file" id="cvFile" accept="application/pdf"></div>
      <p class="muted small">We use your application only to consider you for this role, and delete it if you ask us to.</p>
      <button class="btn">Send application</button><div id="err"></div></form>`}`);
  const form = document.getElementById('apply');
  if (!form) return;
  form.onsubmit = async (e) => {
    e.preventDefault();
    const f = form.querySelector('#cvFile')?.files[0];
    if (f && f.size > 4 * 1024 * 1024) return errBox(new Error('Your CV must be under 4 MB.'));
    const cv = f ? await new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = no; r.readAsDataURL(f); }) : null;
    try {
      await api(`/jobs/${encodeURIComponent(slug)}/apply`, { method: 'POST', body: { ...formData(form), hours_ok: !!form.hours_ok?.checked, cv } });
      render(`<div class="card" style="max-width:560px;margin:40px auto;text-align:center"><h1>Thank you!</h1><p>We received your application and sent a confirmation to your email. ${j.apply === 'short' ? 'We get back to you within about a week.' : 'Shortlisted candidates hear from us within about a week.'}</p></div>`);
    } catch (err) { errBox(err); }
  };
};

async function jobTest(token) {
  const t = await api(`/jobs/test/${encodeURIComponent(token || '')}`);
  render(`<div class="card" style="max-width:760px;margin:24px auto"><h1>Test task: ${esc(t.title)}</h1>
    <p>Hello ${esc(t.name)}. This takes about 2 hours and is paid ${esc(t.test_pay)} whatever the result.</p>
    <ol>${t.test.map((x) => `<li>${esc(x)}</li>`).join('')}</ol>
    ${t.submitted ? `<div class="alert ok">Thank you, we received your answers. We'll be in touch soon.</div><pre style="white-space:pre-wrap">${esc(t.answer)}</pre>`
      : `<form id="testForm"><div class="field"><label>Your answers to all three parts (for part 1, a simple list or table is fine)</label><textarea name="answer" rows="18" required></textarea></div>
      <button class="btn">Send my answers</button><div id="err"></div></form>`}</div>`);
  const f = document.getElementById('testForm');
  if (f) f.onsubmit = async (e) => {
    e.preventDefault();
    try { await api(`/jobs/test/${encodeURIComponent(token)}`, { method: 'POST', body: formData(f) }); toast('Sent. Thank you!'); route(); } catch (err) { errBox(err); }
  };
}

// The admin's applicants: screening flags, the scorecard, test task, interview on PairMundo's video calls, and Hire.
const APP_STATUS = { new: 'New', shortlisted: 'Shortlisted', test: 'Test task', interview: 'Interview', hired: 'Hired', rejected: 'Rejected' };
const SCORE_LABEL = { english: 'Written and spoken English', research: 'Research accuracy', objections: 'Objection handling', organisation: 'Organisation and tools', hours: 'Time-zone fit', cost: 'Cost' };
async function pipelineHiring(head, id, qs) {
  if (id) return pipelineApplicant(head, id);
  const status = qs.get('status') || '';
  const d = await api(`/pipeline/applicants${status ? `?status=${status}` : ''}`);
  const jobLink = `${location.origin}/#/careers`;
  render(`${head}<div class="card"><div class="spread"><div><strong>Your careers page:</strong> <a href="${esc(jobLink)}" target="_blank">${esc(jobLink)}</a></div><button class="btn ghost sm" id="copyJob">Copy link</button></div>
      <p class="muted small">Put this link in your LinkedIn, BrighterMonday and Fuzu posts as the way to apply. Applications, test tasks and interviews then all happen here.</p></div>
    <div class="row" style="margin-bottom:12px"><a class="btn ${status ? 'ghost' : ''} sm" href="#/pipeline/hiring">All</a>${d.statuses.map((s) =>
      `<a class="btn ${s === status ? '' : 'ghost'} sm" href="#/pipeline/hiring?status=${s}">${APP_STATUS[s]} (${d.counts[s]})</a>`).join('')}</div>
    <div class="card table-wrap"><table><tr><th>Candidate</th><th>Status</th><th>Your score</th><th>First read</th><th>Applied</th></tr>
      ${d.applicants.map((a) => `<tr><td><a href="#/pipeline/hiring/${a.id}"><strong>${esc(a.name)}</strong></a><div class="muted small">${[a.location, cname(a.country), a.years_b2b != null && `${a.years_b2b} yrs`, a.languages].filter(Boolean).map(esc).join(' · ')}</div></td>
        <td>${APP_STATUS[a.status]}</td><td>${a.score_total ? `${a.score_total}/30` : '—'}</td>
        <td class="small">${a.prescore}${a.flags.length ? `<div class="muted">${a.flags.map(esc).join(', ')}</div>` : ''}</td><td class="small">${fmtDate(a.created_at)}</td></tr>`).join('')
      || '<tr><td colspan="5" class="muted">No applications yet.</td></tr>'}</table></div>`);
  document.getElementById('copyJob').onclick = async () => { try { await navigator.clipboard.writeText(jobLink); toast('Link copied'); } catch { toast(jobLink); } };
}

async function pipelineApplicant(head, id) {
  const a = await api(`/pipeline/applicants/${id}`);
  const localInput = (utc) => { if (!utc) return ''; const d = new Date(`${utc.replace(' ', 'T')}Z`); return new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16); };
  const full = a.apply === 'full';
  render(`${head}<p><a href="#/pipeline/hiring">← All candidates</a></p>
    <div class="spread"><h2>${esc(a.name)} <span class="chip">${APP_STATUS[a.status]}</span></h2><span class="muted small">${esc(a.job_title)} · applied ${fmtDate(a.created_at)}</span></div>
    <div class="card"><p>${[esc(a.email), a.phone && esc(a.phone), a.location && `📍 ${esc(a.location)}`, cname(a.country), full && `${a.years_b2b} years of B2B outreach`, a.languages && esc(a.languages), full && (a.hours_ok ? '✓ Can work the hours' : '✗ Not sure about the hours')].filter(Boolean).join(' · ')}</p>
      ${full ? `<p>${a.linkedin ? `<a href="${esc(a.linkedin)}" target="_blank" rel="noopener">LinkedIn</a> · ` : ''}${a.video_url ? `<a href="${esc(a.video_url)}" target="_blank" rel="noopener">▶ Watch their video</a> · ` : 'No video · '}${a.has_cv ? '<a href="#" id="openCv">📄 Open CV</a>' : 'No CV'}</p>` : ''}
      ${a.flags.length ? `<div class="alert warning">First read: ${a.flags.map(esc).join(', ')}.</div>` : '<div class="alert ok">First read: nothing missing.</div>'}
      ${a.pay?.length ? `<details><summary class="small">Pay (private)</summary><ul class="small">${a.pay.map((x) => `<li>${esc(x)}</li>`).join('')}</ul></details>` : ''}</div>
    <div class="card">${full ? `<h3>Their campaign</h3><p style="white-space:pre-wrap">${esc(a.campaign_answer)}</p>
      <h3>Objection: "${esc(a.objection)}"</h3><p style="white-space:pre-wrap">${esc(a.objection_answer)}</p>`
      : (a.questions || []).map((q) => `<h3>${esc(q.label)}</h3><p style="white-space:pre-wrap">${esc(a[q.key])}</p>`).join('')}
      ${a.test_answer ? `<h3>Test task (sent ${fmtDate(a.test_submitted_at)})</h3><pre style="white-space:pre-wrap">${esc(a.test_answer)}</pre>` : a.test_sent_at ? `<p class="muted">Test task sent ${fmtDate(a.test_sent_at)}, not answered yet.</p>` : ''}</div>
    ${full ? `<form class="card" id="scoreForm"><h3>Scorecard (1 to 5)</h3><div class="form-grid">${a.scores_list.map((k) => `<div class="field"><label>${SCORE_LABEL[k]}</label>
      <select name="${k}">${opts({ 1: '1', 2: '2', 3: '3', 4: '4', 5: '5' }, a.scores[k], '—')}</select></div>`).join('')}</div>
      <div class="field"><label>Notes</label><textarea name="notes" rows="3">${esc(a.notes)}</textarea></div>
      <div class="row"><button class="btn sm">Save</button><span class="muted small">Total: ${a.score_total}/30</span></div></form>` : `<form class="card" id="scoreForm"><div class="field"><label>Notes</label><textarea name="notes" rows="3">${esc(a.notes)}</textarea></div><button class="btn sm">Save</button></form>`}
    <div class="card"><h3>Next step</h3><div class="row">
      ${a.status === 'new' ? '<button class="btn ghost sm" data-status="shortlisted">Shortlist</button>' : ''}
      ${a.test ? `<button class="btn ghost sm" id="sendTest">${a.test_sent_at ? 'Send the test task again' : 'Send the paid test task'}</button>` : ''}
      ${a.status !== 'rejected' && a.status !== 'hired' ? '<button class="btn ghost sm" id="reject">Reject</button>' : ''}</div>
      <form id="interviewForm" class="row" style="margin-top:12px"><label>Interview on PairMundo video (your local time)</label><input type="datetime-local" name="at" value="${esc(localInput(a.interview_at))}" required style="width:auto">
        <button class="btn ghost sm">${a.interview_at ? 'Move the interview' : 'Book the interview'}</button></form>
      ${a.interview_at ? `<p class="small">📅 ${fmtTime(a.interview_at)} · candidate's link: <code>${esc(a.interview_link)}</code></p><button class="btn sm" id="joinCall">📹 Join the interview</button>` : ''}
      <p class="muted small">Booking emails the candidate the time (in Central European Time and UTC) and their link. The call opens 15 minutes before.</p></div>
    ${a.status !== 'hired' && a.hire === 'community' ? `<form class="card" id="hireForm"><h3>Hire ${esc(a.name)}</h3><p class="muted small">Marks them hired and opens the Community Managers form under Admin, Community, filled in with their details and city, to set their pay and send their invite.</p><button class="btn sm">Hire</button></form>`
      : a.status === 'hired' && a.hire === 'community' ? '<div class="card"><p>✓ Hired. Set them up under Admin, Community.</p></div>'
      : a.status !== 'hired' && a.hire === 'distributor' ? `<form class="card" id="hireForm"><h3>Hire ${esc(a.name)}</h3><p class="muted small">Marks them hired and opens the flyer distributor form on Ambassadors, filled in with their details, to set their areas and rates and send their invite.</p><button class="btn sm">Hire</button></form>`
      : a.status === 'hired' && a.hire === 'distributor' ? '<div class="card"><p>✓ Hired. Set them up as a flyer distributor under Admin, Ambassadors.</p></div>'
      : a.status !== 'hired' ? `<form class="card" id="hireForm"><h3>Hire ${esc(a.name)}</h3><p class="muted small">Creates their partner manager login at these rates and emails them how to set their password.</p>
      <div class="form-grid"><div class="field"><label>Work email</label><input name="email" type="email" value="${esc(a.email)}"></div><div class="field"><label>Base a month (US$)</label><input name="base" value="400"></div></div>
      <div class="form-grid"><div class="field"><label>Per signed partner (US$)</label><input name="signed" value="40"></div><div class="field"><label>Per activated partner (US$)</label><input name="activated" value="80"></div></div>
      <div class="field"><label>Revenue share (%)</label><input name="revshare_pct" value="7"></div><button class="btn sm">Hire and send the invite</button></form>` : '<div class="card"><p>✓ Hired. They are on the team under Pay & team.</p></div>'}`);
  const run = async (fn, msg) => { try { await fn(); toast(msg); route(); } catch (err) { toast(err.message); } };
  const cv = document.getElementById('openCv');
  if (cv) cv.onclick = async (e) => {
    e.preventDefault();
    const res = await fetch(`/api/pipeline/applicants/${a.id}/cv`, { credentials: 'same-origin' });
    if (!res.ok) return toast('Could not open the CV');
    window.open(URL.createObjectURL(await res.blob()), '_blank');
  };
  document.getElementById('scoreForm').onsubmit = (e) => {
    e.preventDefault();
    const f = formData(e.target);
    run(() => api(`/pipeline/applicants/${a.id}`, { method: 'PUT', body: full ? { scores: Object.fromEntries(a.scores_list.map((k) => [k, f[k]])), notes: f.notes } : { notes: f.notes } }), 'Saved');
  };
  document.querySelectorAll('[data-status]').forEach((b) => { b.onclick = () => run(() => api(`/pipeline/applicants/${a.id}`, { method: 'PUT', body: { status: b.dataset.status } }), 'Saved'); });
  const sendTest = document.getElementById('sendTest');
  if (sendTest) sendTest.onclick = () => confirm(`Email ${a.name} the paid test task?`) && run(() => api(`/pipeline/applicants/${a.id}/test`, { method: 'POST' }), 'Test task sent');
  const rej = document.getElementById('reject');
  if (rej) rej.onclick = () => {
    const email = confirm(`Reject ${a.name}? Press OK to also send them a polite email, or Cancel to reject without one.`);
    run(() => api(`/pipeline/applicants/${a.id}`, { method: 'PUT', body: { status: 'rejected', email } }), 'Rejected');
  };
  document.getElementById('interviewForm').onsubmit = (e) => {
    e.preventDefault();
    const utc = new Date(e.target.at.value).toISOString().slice(0, 16);
    run(() => api(`/pipeline/applicants/${a.id}/interview`, { method: 'POST', body: { interview_at: utc } }), 'Interview booked and emailed');
  };
  const join = document.getElementById('joinCall');
  if (join) join.onclick = async () => { try { const r = await api(`/pipeline/applicants/${a.id}/join`, { method: 'POST' }); window.open(r.url, '_blank'); } catch (err) { toast(err.message); } };
  const hire = document.getElementById('hireForm');
  if (hire) hire.onsubmit = async (e) => {
    e.preventDefault();
    if (!confirm(`Hire ${a.name}?`)) return;
    try {
      const r = await api(`/pipeline/applicants/${a.id}/hire`, { method: 'POST', body: formData(e.target) });
      if (r.next) { toast(a.hire === 'community' ? 'Hired. Now set up their Community Manager account.' : 'Hired. Now set up their flyer distributor account.'); return go(r.next); }
      toast('Hired. Invite sent.'); route();
    } catch (err) { toast(err.message); }
  };
}

// ---------- Family Pass ----------
views['family-pass'] = async (_args, qs) => {
  const paid = qs.get('paid');
  let pass = await api('/family-pass');
  if (paid) {
    // Back from Stripe: confirm the payment here too, in case its webhook is slow.
    try {
      const r = await api(`/family-pass/checkout/${encodeURIComponent(paid)}`, { method: 'POST' }); pass = r.pass;
      if (r.paid) { toast(r.plan === 'rematch' ? tr('Thank you! Your Rematch Guarantee is active.') : tr('Thank you! Your Family Pass is active.')); await refreshMe(); }
    }
    catch (e) { toast(e.message); }
    history.replaceState(null, '', '#/family-pass');
  }
  // Older servers send one pass; newer ones a 1-month, a 3-month and a 6-month plan.
  const plans = pass.plans?.length ? pass.plans : [{ id: 'quarter', days: pass.days, price: pass.price }];
  const planName = (p) => (p.days === 30 ? tr('1 month') : p.days === 90 ? tr('3 months') : p.days === 180 ? tr('6 months') : tr('{n} days', { n: p.days }));
  // The longest plan costs the least per month.
  const best = Math.max(...plans.map((p) => p.days));
  // The Rematch Guarantee: a free pass if the au pair leaves early.
  const rm = pass.rematch;
  const rematch = rm ? `<div class="rematch"><h2>🔁 ${tr('Rematch Guarantee')}</h2>
    <p>${tr('If your au pair leaves in the first {months} months, or the stay is cancelled before it starts, you get {days} days of the Family Pass free to find your next au pair.', { months: rm.cover_months, days: rm.pass_days })}</p>
    ${rm.active ? `<p><strong>${rm.placement_id ? tr('Your Rematch Guarantee covers your current placement.') : tr('Your Rematch Guarantee will cover your next confirmed placement.')}</strong></p>`
      : pass.web_checkout ? `<button class="btn secondary" data-plan="rematch">${tr('Add it for {price}', { price: esc(rm.price) })}</button>` : ''}</div>` : '';
  const until = pass.active ? `<p><strong>${pass.trial ? tr('Your free trial runs until {date}.', { date: fmtDate(pass.ends_at) }) : pass.early ? tr('Your early family bonus runs until {date}.', { date: fmtDate(pass.ends_at) })
    : pass.gift_active ? tr('Your gift from {from} runs until {date}.', { from: esc(pass.gift?.from), date: fmtDate(pass.ends_at) }) : tr('Your Family Pass is active until {date}.', { date: fmtDate(pass.ends_at) })}</strong> ${tr('Buying again adds the new days after that.')}</p>` : '';
  // Families who signed up before launch have free days saved, and pick when to use them.
  const eb = pass.early_bonus;
  const early = eb && !eb.redeemed && !eb.expired ? `<div class="alert info"><strong>🎁 ${tr('Early family bonus: {days} free days', { days: eb.days })}</strong><br>
    ${tr('You signed up early, so you have {days} free days of the Family Pass saved. Use them whenever it suits you.', { days: eb.days })}${eb.use_by ? ` ${tr('Use them by {date}.', { date: fmtDate(eb.use_by) })}` : ''}
    ${eb.can_redeem ? `<p style="margin:10px 0 0"><button class="btn sm" id="useEarly">${tr('Use my {days} free days now', { days: eb.days })}</button></p>${pass.active ? `<p class="small" style="margin:6px 0 0">${tr('They start when your current pass ends.')}</p>` : ''}`
      : `<p class="small" style="margin:6px 0 0">${tr('Everything is free right now, so your free days stay saved for later.')}</p>`}</div>` : '';
  // Families who signed up with a code that comes with gift days, say from their real estate office, have them saved too.
  const g = pass.gift;
  const gift = g && !g.redeemed && !g.expired ? `<div class="alert info"><strong>🎁 ${tr('A gift from {from}: {days} free days', { from: esc(g.from), days: g.days })}</strong><br>
    ${tr("Saved for you. Start them whenever you're ready.")} ${tr('Use them by {date}.', { date: fmtDate(g.use_by) })}
    ${g.can_redeem ? `<p style="margin:10px 0 0"><button class="btn sm" id="useGift">${tr('Use my {days} free days now', { days: g.days })}</button></p>${pass.active ? `<p class="small" style="margin:6px 0 0">${tr('They start when your current pass ends.')}</p>` : ''}`
      : `<p class="small" style="margin:6px 0 0">${tr('Everything is free right now, so your free days stay saved for later.')}</p>`}</div>` : '';
  render(`<h1>Family Pass</h1><div class="card" style="max-width:560px">
    <p class="muted">${tr("Paid once. It doesn't renew by itself.")}</p>
    <ul><li>${tr('Message every au pair you match with')}</li><li>${tr('See everyone who liked you, and match with one tap')}</li><li>${tr('Au pairs never pay. Swiping and matching are free for everyone.')}</li></ul>
    ${until}${early}${gift}
    ${pass.web_checkout ? `<div class="pass-plans">${plans.map((p) => `<button class="pass-plan ${p.days === best ? 'best' : ''}" data-plan="${esc(p.id)}">
        ${p.days === best && plans.length > 1 ? `<span class="pass-tag">${tr('Best value')}</span>` : ''}<strong>${planName(p)}</strong><span class="pass-price">${esc(p.price)}</span></button>`).join('')}</div>
      <p class="muted small">${tr('You pay securely with Stripe.')}</p>`
      : `<p class="muted">${pass.required ? tr('Payments are coming soon.') : tr('Payments are coming soon. Until then, families can use every feature for free.')}</p>`}
    ${rematch}
  </div>`);
  [['useEarly', '/family-pass/early-bonus'], ['useGift', '/family-pass/gift']].forEach(([id, path]) => {
    const use = document.getElementById(id);
    if (use) use.onclick = async () => {
      use.disabled = true;
      try { await api(path, { method: 'POST' }); toast(tr('Your free days have started. You can now message au pairs and see who liked you.')); await refreshMe(); views['family-pass']([], new URLSearchParams()); }
      catch (e) { use.disabled = false; if (!needsCode(e)) toast(e.message); }
    };
  });
  document.querySelectorAll('[data-plan]').forEach((b) => { b.onclick = async () => {
    b.disabled = true;
    try { location.href = (await api('/family-pass/checkout', { method: 'POST', body: { plan: b.dataset.plan } })).url; }
    catch (e) { b.disabled = false; if (!needsCode(e)) toast(e.message); }
  }; });
};

// ---------- certificate checks ----------
// Under each saved certificate on the au pair's profile page: its check status and a button to send a photo or PDF.
async function renderProofs(certs) {
  const { proofs } = await api('/me/certificates').catch(() => ({ proofs: [] }));
  const byKind = Object.fromEntries(proofs.map((x) => [x.kind, x]));
  document.querySelectorAll('[data-proof]').forEach((el) => {
    const k = el.dataset.proof; const pr = byKind[k];
    const saved = certs.some((c) => c.kind === k);
    const status = pr?.status === 'verified' ? `<span class="ok-text">✔ ${tr('Checked by PairMundo')}</span>`
      : pr?.status === 'pending' ? `⏳ ${tr('We are checking it')}`
        : pr?.status === 'rejected' ? `<span class="err-text">✖ ${tr("We couldn't confirm it")}${pr.note ? `: ${esc(pr.note)}` : ''}</span>` : '';
    el.innerHTML = `${status} ${saved && pr?.status !== 'verified' ? `<label class="btn ghost sm">${pr ? tr('Send a new copy') : tr('Get it checked')}<input type="file" accept="image/jpeg,image/png,image/webp,application/pdf" hidden></label>` : ''}`;
    const input = el.querySelector('input[type=file]');
    if (input) input.onchange = () => {
      const file = input.files[0]; if (!file) return;
      if (file.size > 5 * 1024 * 1024) return toast(tr('Files must be under 5 MB.'));
      const reader = new FileReader();
      reader.onload = async () => {
        try { await api(`/me/certificates/${k}/proof`, { method: 'POST', body: { data_url: reader.result } }); toast(tr('Sent. We will check it soon.')); renderProofs(certs); }
        catch (e) { toast(e.message); }
      };
      reader.readAsDataURL(file);
    };
  });
}

// ---------- references ----------
// On the au pair's profile page: which past families they asked, and a form to ask another. Only the email is needed.
async function renderReferences() {
  const $r = document.getElementById('refs');
  if (!$r) return;
  const { references } = await api('/me/references');
  const label = { sent: `⏳ ${tr('Waiting for their review')}`, confirmed: `✔ ${tr('Reviewed you')}`, declined: `✖ ${tr('Said they do not know you')}` };
  $r.innerHTML = `<h2>${tr('Reviews from past families')}</h2>
    <p class="muted small">${tr("Did you look after children for a family before? Enter their email and we'll ask them to review you. They make a free account to answer, so families can trust the review is real. Their email stays private.")}</p>
    ${references.map((r) => `<div class="spread ref-row"><div><strong>${esc(r.name || r.email)}</strong> <span class="muted small">${r.name ? esc(r.email) : ''}${r.relation ? `${r.name ? ' · ' : ''}${esc(r.relation)}` : ''}</span><div class="small">${label[r.status] || ''}</div></div>
      <button type="button" class="btn ghost sm" data-del="${r.id}">${tr('Remove')}</button></div>`).join('')}
    ${references.filter((r) => r.status !== 'declined').length < 5 ? `<form id="refForm" class="form-grid" style="margin-top:12px">
      <div class="field"><label>${tr("The family's email")}</label><input name="email" type="email" required></div>
      <div class="field"><label>${tr('Where and when (optional)')}</label><input name="relation" maxlength="120" placeholder="${tr('For example: Munich, 2024 to 2025')}"></div>
      <div class="field" style="align-self:end"><button class="btn">${tr('Ask for a review')}</button></div></form>` : ''}<div id="refErr"></div>`;
  $r.querySelectorAll('[data-del]').forEach((b) => { b.onclick = async () => { await api(`/me/references/${b.dataset.del}`, { method: 'DELETE' }); renderReferences(); }; });
  const f = document.getElementById('refForm');
  if (f) f.onsubmit = async (e) => {
    e.preventDefault();
    try { await api('/me/references', { method: 'POST', body: formData(f) }); toast(tr("Sent. We emailed the family and asked them to review you.")); renderReferences(); }
    catch (err) { document.getElementById('refErr').innerHTML = `<div class="alert error">${esc(err.message)}</div>`; }
  };
}

// The page a past family opens from their email. They make a free account on the invited email (or sign in to the
// one they have), then answer. Saying they don't know the au pair needs no account.
views.reference = async ([token]) => {
  let d;
  try { d = await api(`/references/${token}`); }
  catch (e) { return render(`<div class="card" style="max-width:520px;margin:32px auto"><div class="alert error">${esc(e.message)}</div></div>`); }
  const first = esc(d.aupair.first_name);
  const done = (text, extra = '') => render(`<div class="card" style="max-width:520px;margin:32px auto;text-align:center"><h1>${tr('Thank you!')}</h1><p>${text}</p>${extra}</div>`);
  if (d.status !== 'sent') return done(tr('You already answered. Thank you!'));
  const again = async () => { await refreshMe(); views.reference([token]); };
  const err = (e) => { document.getElementById('err').innerHTML = `<div class="alert error">${esc(e.message)}</div>`; };
  // Step 1: an account on the invited email. Step 2: the questions.
  const step1 = d.has_account
    ? `<h3>${tr('Sign in to leave your review')}</h3>
      <p class="muted small">${tr('You already have a PairMundo account with {email}.', { email: `<strong>${esc(d.email)}</strong>` })}</p>
      <form id="acct"><div class="field"><label>${tr('Password')}</label><input name="password" type="password" required autocomplete="current-password"></div>
        <div id="err"></div><button class="btn" style="width:100%">${tr('Sign in')}</button></form>
      <p class="small" style="text-align:center"><a href="#/forgot">${tr('Forgot password?')}</a></p>`
    : `<h3>${tr('Make your free account to leave your review')}</h3>
      <p class="muted small">${tr('It shows families the review really comes from you. Your email {email} is already confirmed by this link.', { email: `<strong>${esc(d.email)}</strong>` })}</p>
      <form id="acct"><div class="field"><label>${tr('Your name')}</label><input name="name" required maxlength="120" autocomplete="name"></div>
        <div class="field"><label>${tr('Password')}</label><input name="password" type="password" minlength="8" required autocomplete="new-password"></div>
        <div id="err"></div><button class="btn" style="width:100%">${tr('Continue')}</button></form>`;
  const step2 = `<form id="rf">
      <div class="field"><label>${tr('For how many months did {name} look after your children?', { name: first })}</label><input name="months" type="number" min="1" max="240" required></div>
      <div class="field"><label>${tr('How old were the children?')}</label>${chipSet('age_groups', AGE_GROUPS, [])}</div>
      <div class="field"><label>${tr('Overall, how happy were you?')}</label><select name="rating" required><option value="">${tr('Choose…')}</option>${[5, 4, 3, 2, 1].map((n) => `<option value="${n}">${'★'.repeat(n)}${'☆'.repeat(5 - n)}</option>`).join('')}</select></div>
      <div class="field"><label>${tr('Would you recommend {name} to another family?', { name: first })}</label>
        <div class="row"><label class="check"><input type="radio" name="recommend" value="yes" required> ${tr('Yes')}</label><label class="check"><input type="radio" name="recommend" value="no"> ${tr('No')}</label></div></div>
      <div class="field"><label>${tr('Anything families should know? (optional)')}</label><textarea name="comment" maxlength="600"></textarea></div>
      <div id="err"></div><button class="btn" style="width:100%">${tr('Send my review')}</button></form>`;
  const otherAccount = me && !d.signed_in
    ? `<div class="alert">${tr('You are signed in as {email}. This invitation is for {invited}.', { email: esc(me.user.email), invited: esc(d.email) })} <a href="#" id="switch">${tr('Sign out')}</a></div>` : '';
  render(`<div class="card" style="max-width:560px;margin:32px auto">
    ${d.aupair.photo_url ? `<img src="${esc(d.aupair.photo_url)}" alt="" class="ref-photo">` : ''}
    <h1>${tr('Review {name}', { name: first })}</h1>
    <p>${tr('{aupair} looked after your children and is looking for a new host family on PairMundo. Families will see your answers and your first name, never your email.', { aupair: esc(d.aupair.name) })}</p>
    ${d.relation ? `<p class="muted">${tr('{aupair} wrote: “{relation}”', { aupair: first, relation: esc(d.relation) })}</p>` : ''}
    ${otherAccount || (d.signed_in ? step2 : step1)}
    <p class="small" style="text-align:center;margin-top:14px"><a href="#" id="dontKnow">${tr("I don't know {name}", { name: first })}</a></p></div>`);
  document.getElementById('dontKnow').onclick = async (e) => {
    e.preventDefault();
    try { await api(`/references/${token}`, { method: 'POST', body: { knows: false } }); done(tr("Thanks for letting us know. We won't show anything on {name}'s profile.", { name: first })); }
    catch (x) { (document.getElementById('err') ? err(x) : toast(x.message)); }
  };
  if (otherAccount) {
    document.getElementById('switch').onclick = async (e) => { e.preventDefault(); await api('/auth/logout', { method: 'POST' }); me = null; again(); };
    return;
  }
  const acct = document.getElementById('acct');
  if (acct) acct.onsubmit = async (e) => {
    e.preventDefault(); const v = formData(acct);
    try {
      if (d.has_account) await api('/auth/login', { method: 'POST', body: { email: d.email, password: v.password } });
      else await api(`/references/${token}/account`, { method: 'POST', body: v });
      again();
    } catch (x) { err(x); }
  };
  const rf = document.getElementById('rf');
  if (!rf) return;
  document.querySelectorAll('.chip-toggle').forEach((b) => { b.onclick = () => b.classList.toggle('on'); });
  rf.onsubmit = async (e) => {
    e.preventDefault(); const v = formData(e.target);
    const body = { months: Number(v.months), rating: Number(v.rating), recommend: v.recommend === 'yes', comment: v.comment,
      age_groups: [...document.querySelectorAll('[data-chipset="age_groups"] .on')].map((b) => b.dataset.v) };
    try {
      await api(`/references/${token}`, { method: 'POST', body });
      done(tr('Your review is on {name}\'s profile now. Thank you for helping a family choose well.', { name: first }),
        me?.user.role === 'family' ? `<p class="muted">${tr('Looking for an au pair yourself? Your PairMundo account is ready.')}</p><a class="btn" href="#/">${tr('Open PairMundo')}</a>` : '');
    } catch (x) { err(x); }
  };
};

// ---------- getting started ----------
// What to do next, for au pairs, families, agencies and Community Managers: a card with the next step and the full
// checklist (worked out by the server from what the person has really done, see server/guide.js), and a short
// walkthrough the first time they arrive. The server sends the steps' text in the person's language.
let guideCache = null;
async function loadGuide() {
  const { guide } = await api('/guide').catch(() => ({}));
  guideCache = guide || null;
  return guideCache;
}
function guideStepsHtml(g) {
  return `<ol class="guide-steps">${g.steps.map((s) => `<li class="${s.done ? 'done' : s.key === g.next ? 'next' : ''}">
    <span class="guide-dot">${s.done ? '✓' : ''}</span><span>${s.link && !s.done ? `<a href="${esc(s.link)}">${esc(s.title)}</a>` : esc(s.title)}</span></li>`).join('')}</ol>`;
}
/** The getting-started card. compact: the next step only, with the list folded away (Discover, agency, community). */
function guideCardHtml(g, { compact = true } = {}) {
  const next = g.steps.find((s) => s.key === g.next);
  const pct = Math.round((g.done / g.total) * 100);
  return `<div class="card guide-card" id="guideCard">
    <div class="spread"><strong>🧭 ${tr('Getting started')}</strong><span class="muted small">${tr('{done} of {total} done', { done: g.done, total: g.total })}</span></div>
    <div class="guide-bar" role="progressbar" aria-valuenow="${pct}" aria-valuemin="0" aria-valuemax="100"><span style="width:${Math.max(pct, 4)}%"></span></div>
    ${g.complete ? `<p style="margin:10px 0 0">🎉 ${tr("You're all set! Everything on your list is done.")}</p>`
    : `<div class="guide-next"><div class="muted small">${tr('Next step')}</div><strong>${esc(next.title)}</strong><p class="small" style="margin:4px 0 8px">${esc(next.text)}</p>
      ${next.cta && next.link ? `<a class="btn sm" href="${esc(next.link)}">${esc(next.cta)} →</a>` : ''}</div>`}
    <div id="guideList" ${compact ? 'hidden' : ''}>${guideStepsHtml(g)}</div>
    <div class="row small guide-links">${compact ? `<button type="button" class="linkish" id="guideToggle">${tr('See all steps')}</button>` : ''}
      <button type="button" class="linkish" id="guideTour">${tr('Show me around')}</button>
      ${compact ? `<button type="button" class="linkish muted" id="guideHide">${tr('Hide')}</button>` : ''}</div></div>`;
}
function wireGuideCard(g) {
  const $t = document.getElementById('guideToggle');
  if ($t) $t.onclick = () => { const l = document.getElementById('guideList'); l.hidden = !l.hidden; $t.textContent = l.hidden ? tr('See all steps') : tr('Hide steps'); };
  document.getElementById('guideTour').onclick = () => showTour(g);
  const $h = document.getElementById('guideHide');
  if ($h) $h.onclick = async () => {
    document.getElementById('guideCard')?.remove();
    toast(tr('Hidden. You can bring it back from your profile or account.'));
    await api('/guide/hidden', { method: 'PUT', body: { hidden: true } }).catch(() => {});
  };
}
/** Puts the compact card at the top of the page (or into #guideSlot) and, the first time, opens the walkthrough. */
async function showGuide() {
  const at = location.hash;
  const g = await loadGuide();
  if (!g || location.hash !== at || document.getElementById('guideCard')) return;
  if (!g.hidden && !g.complete) {
    const el = document.createElement('div');
    el.innerHTML = guideCardHtml(g);
    const slot = document.getElementById('guideSlot');
    if (slot) slot.replaceWith(el.firstElementChild); else $app.prepend(el.firstElementChild);
    // The card already points at these, so the separate reminders would say it twice.
    if (g.next === 'email' || g.next === 'profile') document.querySelectorAll('.discover > a.nudge[href="#/verify"], .discover > a.nudge[href="#/profile"]').forEach((n) => n.remove());
    wireGuideCard(g);
  }
  if (!g.tour_seen && !document.querySelector('.match-overlay')) showTour(g);
}
/** The full checklist on the profile (au pairs, families) or account page (agencies, Community Managers). */
async function fillGuideFull() {
  const $slot = document.getElementById('guideFull');
  const g = $slot && await loadGuide();
  if (!g || !document.body.contains($slot)) return;
  if (g.hidden) {
    $slot.innerHTML = `<p class="small"><button type="button" class="linkish" id="guideShow">🧭 ${tr('Show the getting-started steps again')}</button></p>`;
    document.getElementById('guideShow').onclick = async () => { await api('/guide/hidden', { method: 'PUT', body: { hidden: false } }).catch(() => {}); fillGuideFull(); };
    return;
  }
  $slot.innerHTML = guideCardHtml(g, { compact: false });
  wireGuideCard(g);
}
/** The first-run walkthrough: a few slides, then it doesn't show again (Show me around brings it back). */
function showTour(g) {
  document.querySelector('.tour-overlay')?.remove();
  let i = 0;
  const el = document.createElement('div');
  el.className = 'tour-overlay'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true');
  const done = () => {
    el.remove(); document.removeEventListener('keydown', onKey);
    if (!g.tour_seen) { g.tour_seen = true; api('/guide/tour-seen', { method: 'POST' }).catch(() => {}); }
  };
  const paint = () => {
    const s = g.tour[i]; const last = i === g.tour.length - 1;
    el.innerHTML = `<div class="tour-box"><button type="button" class="tour-skip" aria-label="${tr('Close')}">${last ? '✕' : tr('Skip')}</button>
      <div class="tour-icon">${esc(s.icon)}</div><h2>${esc(s.title)}</h2><p>${esc(s.text)}</p>
      <div class="tour-dots">${g.tour.map((_, j) => `<span class="${j === i ? 'on' : ''}"></span>`).join('')}</div>
      <div class="row" style="justify-content:center">${i ? `<button type="button" class="btn ghost" id="tourBack">${tr('Back')}</button>` : ''}
        <button type="button" class="btn" id="tourNext">${last ? `${tr("Let's go")} →` : tr('Next')}</button></div></div>`;
    el.querySelector('.tour-skip').onclick = done;
    el.querySelector('#tourBack')?.addEventListener('click', () => { i -= 1; paint(); });
    el.querySelector('#tourNext').onclick = () => { if (last) done(); else { i += 1; paint(); } };
    el.querySelector('#tourNext').focus();
  };
  const onKey = (e) => { if (e.key === 'Escape') done(); };
  document.addEventListener('keydown', onKey);
  el.onclick = (e) => { if (e.target === el) done(); };
  document.body.appendChild(el);
  paint();
}

// ---------- router ----------
// A link from an email or a notification (#/family-pass, #/profile…) opened while signed out lands on that page
// once they sign in, instead of on the home page.
function toLogin() {
  try { sessionStorage.setItem('next', location.hash); } catch { /* private mode */ }
  go('#/login');
}
function afterLogin() {
  let next = null;
  try { next = sessionStorage.getItem('next'); sessionStorage.removeItem('next'); } catch { /* private mode */ }
  go(next && next !== '#/login' ? next : '#/');
}
const PUBLIC = new Set(['home', 'login', 'register', 'agency-signup', 'ambassador-signup', 'programs', 'forgot', 'reference', 'claim', 'partners', 'jobs', 'careers', 'guides']);
views.messages = ((orig) => (args) => (args[0] ? orig(args) : go('#/matches')))(views.messages);
// A message from PairMundo shows as a card at the top of the page until it is closed.
async function showNews() {
  const at = location.hash;
  const { news } = await api('/news?guide=0').catch(() => ({}));
  if (!news || location.hash !== at || document.getElementById('newsCard')) return;
  const el = document.createElement('div');
  el.id = 'newsCard'; el.className = 'card news-card';
  el.innerHTML = `<div class="spread"><strong>📣 ${esc(news.title || tr('News from PairMundo'))}</strong><button class="btn ghost sm" id="newsClose" aria-label="${tr('Close')}">✕</button></div>
    <p style="white-space:pre-line;margin:8px 0">${esc(news.text)}</p>${news.link ? `<a class="btn sm" href="${esc(news.link)}" ${news.link.startsWith('http') ? 'target="_blank" rel="noopener"' : ''}>${tr('Open')}</a>` : ''}`;
  $app.prepend(el);
  const close = () => { el.remove(); api(`/news/${news.id}/seen`, { method: 'POST' }).catch(() => {}); };
  document.getElementById('newsClose').onclick = close;
  el.querySelector('a.btn')?.addEventListener('click', close);
}
async function route() {
  clearInterval(pollTimer);
  document.querySelectorAll('.match-overlay').forEach((el) => el.remove());
  const [path, qs] = location.hash.slice(1).split('?');
  const [name = '', ...args] = path.split('/').filter(Boolean);
  const view = views[name || 'home'];
  renderNav();
  if (!view) return render(`<div class="empty">${tr('Page not found.')} <a href="#/">${tr('Go home')}</a></div>`);
  if (!me && !PUBLIC.has(name || 'home')) return toLogin();
  try {
    await view(args, new URLSearchParams(qs || ''));
    if (me && me.user.role !== 'admin' && ['discover', 'agency', 'ambassador', 'matches', 'likes', 'placements', 'profile', 'nearby'].includes(name)) showNews();
    if (me && ['discover', 'agency', 'community'].includes(name) && !args.length) showGuide();
  }
  catch (e) {
    if (e.status === 401) { me = null; return toLogin(); }
    render(`<div class="alert error">${esc(e.message)}</div>`);
  }
}
window.addEventListener('hashchange', route);
loadLang().then(() => { renderFooter(); return refreshMe(); }).then(route);
setInterval(() => { if (me) api('/me').then((d) => { me = d; renderNav(); }).catch(() => {}); }, 30000);
