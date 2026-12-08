// Pages for search engines and the people they send us: robots.txt, sitemap.xml, an About page and one page per country
// with that country's au pair rules (from country_programs, so an admin's edits show up here too). The app itself is a
// single page that Google only sees as "PairMundo", so these server-rendered pages are what it can read, cite and rank.
// Google shows each searcher the page that fits where they are and what they typed: a family in Sweden searching
// "au pair app" gets /sv/au-pair-app/sverige, a family in Germany gets /au-pair-app/germany, everyone else the home page.
import { PASS_PLANS } from './app.js';

const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const countrySlug = (name) => String(name).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

// Pages in another language: path, language, and the English page they translate. Sweden is our launch market.
const LOCAL_PAGES = { SE: { path: '/sv/au-pair-app/sverige', lang: 'sv' } };
const ABOUT = { en: '/about', sv: '/sv/om-pairmundo' };
const ORG_LD = (base) => ({
  '@type': 'Organization', '@id': `${base}/#org`, name: 'PairMundo', url: `${base}/`, logo: `${base}/media/email/icon.png`,
  email: 'hello@pairmundo.com', legalName: 'PairMundo LLC', foundingDate: '2026',
  description: 'PairMundo is an au pair matching app where host families and au pairs find each other, with ID checks, two-way reviews and each country\'s au pair rules built in.',
  sameAs: ['https://www.instagram.com/pairmundo/', 'https://play.google.com/store/apps/details?id=com.pairmundo.app'],
});

const fmtMoney = (n, cur, lang) => (n == null ? null : new Intl.NumberFormat(lang === 'sv' ? 'sv-SE' : 'en-GB', { style: 'currency', currency: cur, maximumFractionDigits: 0 }).format(n));

function page({ base, lang = 'en', path, title, description, alternates = [], ld = [], body, image = '/media/email/hero-family.jpg' }) {
  const sv = lang === 'sv';
  const links = alternates.map((a) => `<link rel="alternate" hreflang="${a.lang}" href="${base}${a.path}">`).join('\n');
  return `<!doctype html>
<html lang="${lang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
<link rel="canonical" href="${base}${path}">
${links}
<meta property="og:type" content="website">
<meta property="og:site_name" content="PairMundo">
<meta property="og:url" content="${base}${path}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:image" content="${base}${image}">
<meta property="og:locale" content="${sv ? 'sv_SE' : 'en_GB'}">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="/logo.svg" type="image/svg+xml">
<link rel="stylesheet" href="/site.css">
<script type="application/ld+json">${JSON.stringify({ '@context': 'https://schema.org', '@graph': [ORG_LD(base), ...ld] }).replace(/</g, '\\u003c')}</script>
</head>
<body>
<header class="top"><a class="brand" href="/"><img src="/logo.svg" alt="" width="28" height="28"> PairMundo</a>
<nav><a href="${sv ? ABOUT.sv : ABOUT.en}">${sv ? 'Om oss' : 'About'}</a><a href="/au-pair-app">${sv ? 'Länder' : 'Countries'}</a><a class="btn" href="/#/register">${sv ? 'Kom igång gratis' : 'Get started free'}</a></nav></header>
<main>
${body}
</main>
<footer class="foot"><p><a href="/">PairMundo</a> · <a href="${sv ? ABOUT.sv : ABOUT.en}">${sv ? 'Om PairMundo' : 'About PairMundo'}</a> · <a href="/au-pair-app">${sv ? 'Au pair per land' : 'Au pair by country'}</a> · <a href="/privacy">${sv ? 'Integritet' : 'Privacy'}</a> · <a href="/terms">${sv ? 'Villkor' : 'Terms'}</a> · <a href="mailto:hello@pairmundo.com">hello@pairmundo.com</a></p>
${alternates.length > 1 ? `<p>${alternates.filter((a) => a.lang !== lang && a.lang !== 'x-default').map((a) => `<a href="${a.path}" hreflang="${a.lang}">${a.lang === 'sv' ? 'Svenska' : 'English'}</a>`).join(' · ')}</p>` : ''}</footer>
<script>
// Store badges appear once an app is live in its store; until then the buttons go to the web app, which does everything.
fetch('/api/apps').then((r) => r.json()).then((a) => {
  const el = document.getElementById('stores'); if (!el) return;
  el.innerHTML = [a.ios && ['App Store', a.ios], a.android && ['Google Play', a.android]].filter(Boolean)
    .map(([n, u]) => '<a class="btn secondary" rel="noopener" href="' + encodeURI(u) + '">' + n + '</a>').join('');
}).catch(() => {});
</script>
</body>
</html>`;
}

const FEATURES = {
  en: [
    ['🔥', 'Swipe and match', 'Swipe right on the profiles you like. When it\'s mutual, chat opens and you can start a free video call.'],
    ['🛡️', 'ID verified profiles', 'Members can verify their ID with a passport or ID card and a selfie, and the badge shows on their profile.'],
    ['⭐', 'Two-way reviews', 'Families and au pairs review each other after a real placement. Reviews stay hidden until both sides submit.'],
    ['🛂', 'Country rules built in', 'Age limits, maximum hours and minimum pocket money are checked before a placement can be agreed.'],
    ['✅', 'Placement checklist', 'Contract, permit, insurance, travel and language course tracked for both of you.'],
    ['🌍', 'In your language', 'English, Swedish, Spanish, French, German and Portuguese.'],
  ],
  sv: [
    ['🔥', 'Swipea och matcha', 'Swipea höger på profilerna du gillar. När det är ömsesidigt öppnas chatten och ni kan ringa ett gratis videosamtal.'],
    ['🛡️', 'ID-verifierade profiler', 'Medlemmar kan verifiera sig med pass eller ID-kort och en selfie, och märket syns på profilen.'],
    ['⭐', 'Omdömen åt båda håll', 'Familjer och au pairer ger varandra omdömen efter en riktig placering. Omdömena syns först när båda har skrivit.'],
    ['🛂', 'Svenska regler inbyggda', 'Ålder, max antal timmar och minsta fickpengar kontrolleras innan ni kommer överens om en placering.'],
    ['✅', 'Checklista för placeringen', 'Avtal, arbetstillstånd, försäkring, resa och svenskkurs, för er båda.'],
    ['🌍', 'På ditt språk', 'Svenska, engelska, spanska, franska, tyska och portugisiska.'],
  ],
};
const features = (lang) => `<div class="grid">${FEATURES[lang].map(([i, t, d]) => `<div class="card"><div class="icon" aria-hidden="true">${i}</div><h3>${t}</h3><p>${d}</p></div>`).join('')}</div>`;
const shots = (lang) => `<figure class="shot"><img src="/media/email/swipe-match-chat.jpg" width="1200" height="700" loading="lazy" alt="${lang === 'sv'
  ? 'PairMundo-appen: swipea profiler, se varför ni matchar och chatta' : 'The PairMundo app: swipe profiles, see why you match, and chat'}"></figure>`;

function programRows(db) {
  return db.prepare('SELECT * FROM country_programs ORDER BY name').all()
    .map((p) => ({ ...p, family_obligations: (() => { try { return JSON.parse(p.family_obligations || '[]'); } catch { return []; } })(), slug: countrySlug(p.name) }));
}

function countryPageEn(base, p) {
  const money = fmtMoney(p.min_pocket_money, p.currency, 'en');
  const local = LOCAL_PAGES[p.code];
  const path = `/au-pair-app/${p.slug}`;
  const alternates = local ? [{ lang: 'en', path }, { lang: local.lang, path: local.path }, { lang: 'x-default', path }] : [];
  const faq = [
    [`How much pocket money does an au pair get in ${p.name}?`, money ? `At least ${money} a month${p.pocket_money_note ? `. ${p.pocket_money_note}` : ''}` : (p.pocket_money_note || 'There is no fixed national minimum; agree it in your contract.')],
    [`How many hours can an au pair work in ${p.name}?`, `Up to ${p.max_weekly_hours} hours a week${p.max_daily_hours ? ` and ${p.max_daily_hours} hours a day` : ''}.`],
    [`How old can an au pair be in ${p.name}?`, `Between ${p.min_age} and ${p.max_age}.`],
    [`Is PairMundo free?`, 'PairMundo is free for au pairs. Creating a profile, swiping and matching are free for families too; families buy a Family Pass to message au pairs.'],
  ];
  const body = `
<section class="hero"><div>
<p class="eyebrow">🌍 ${esc(p.name)}</p>
<h1>The au pair app for host families and au pairs in ${esc(p.name)}</h1>
<p class="lead">Find your au pair or host family in ${esc(p.name)} with PairMundo. Swipe, match and chat, with ID checks, two-way reviews and ${esc(p.name)}'s au pair rules checked for you.</p>
<p class="cta"><a class="btn" href="/#/register?role=family">I'm a host family</a><a class="btn secondary" href="/#/register?role=aupair">I want to be an au pair</a></p>
<p class="small" id="stores"></p><p class="small muted">Free for au pairs. Swiping and matching are free for everyone.</p></div>
<img class="hero-img" src="/media/email/hero-family.jpg" width="1200" height="760" alt="Host family and au pair profiles in the PairMundo app"></section>
${p.status && p.status !== 'open' && p.status_note ? `<p class="alert">${esc(p.status_note)}</p>` : ''}
<section class="card rules"><h2>Au pair rules in ${esc(p.name)} at a glance</h2>
<table>
<tr><th>Age</th><td>${p.min_age} to ${p.max_age}</td></tr>
<tr><th>Hours</th><td>Up to ${p.max_weekly_hours} hours a week${p.max_daily_hours ? `, ${p.max_daily_hours} a day` : ''}</td></tr>
<tr><th>Pocket money</th><td>${money ? `At least ${money} a month` : 'No fixed minimum'}${p.pocket_money_note ? `<br><span class="muted small">${esc(p.pocket_money_note)}</span>` : ''}</td></tr>
${p.min_months ? `<tr><th>Length of stay</th><td>${p.min_months} to ${p.max_months} months</td></tr>` : ''}
<tr><th>Visa or permit</th><td>${esc(p.visa)}</td></tr>
${p.family_obligations.length ? `<tr><th>The family provides</th><td>${p.family_obligations.map(esc).join(' · ')}</td></tr>` : ''}
${p.agency_required ? '<tr><th>Agency</th><td>Placements go through a designated agency</td></tr>' : ''}
</table>
<p class="small muted">A guide only. Rules change, so check the ${p.official_source ? `<a href="${esc(p.official_source)}" rel="nofollow noopener">official source</a>` : 'official source'} before you sign.${local ? ` <a href="${local.path}" hreflang="sv">Läs på svenska</a>.` : ''}</p></section>
<h2 class="center">Why families and au pairs choose PairMundo</h2>
${features('en')}
${shots('en')}
<section class="card"><h2>Questions about au pairs in ${esc(p.name)}</h2>${faq.map(([q, a]) => `<h3>${esc(q)}</h3><p>${esc(a)}</p>`).join('')}</section>
<section class="card center"><h2>Ready to meet your match?</h2><p class="cta"><a class="btn" href="/#/register">Create your free profile</a></p></section>`;
  return page({
    base, path, alternates,
    title: `Au pair app ${p.name} · Find an au pair or host family | PairMundo`,
    description: `PairMundo is an au pair app for ${p.name}: host families and au pairs swipe, match and chat, with ID checks, two-way reviews and ${p.name}'s rules on hours${money ? ` and pocket money (at least ${money} a month)` : ''} built in. Free for au pairs.`,
    ld: [
      { '@type': 'WebPage', name: `Au pair app ${p.name}`, url: `${base}${path}`, inLanguage: 'en', about: { '@type': 'Country', name: p.name }, publisher: { '@id': `${base}/#org` } },
      { '@type': 'FAQPage', mainEntity: faq.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })) },
    ],
    body,
  });
}

function swedenPageSv(base, p) {
  const money = fmtMoney(p.min_pocket_money, 'SEK', 'sv');
  const path = LOCAL_PAGES.SE.path;
  const en = `/au-pair-app/${p.slug}`;
  const faq = [
    ['Hur mycket fickpengar får en au pair i Sverige?', `Minst 10 % av prisbasbeloppet per månad före skatt${money ? `, alltså minst ${money} i månaden` : ''}, plus fritt boende och mat. Kontrollera aktuell siffra hos Migrationsverket.`],
    ['Hur många timmar får en au pair arbeta i Sverige?', `Högst ${p.max_weekly_hours} timmar i veckan med barnpassning och lättare hushållsarbete. Au pairen läser också svenska minst 15 timmar i veckan.`],
    ['Vem kan bli au pair i Sverige?', `Den som är ${p.min_age} till ${p.max_age} år. Au pairer från länder utanför EU/EES behöver arbetstillstånd för au pair från Migrationsverket.`],
    ['Kostar PairMundo något?', 'PairMundo är gratis för au pairer. Att skapa profil, swipea och matcha är gratis även för familjer. Familjer köper ett Family Pass för att skriva till au pairer.'],
  ];
  const body = `
<section class="hero"><div>
<p class="eyebrow">🇸🇪 Sverige</p>
<h1>Au pair-appen för värdfamiljer och au pairer i Sverige</h1>
<p class="lead">Hitta er au pair eller värdfamilj med PairMundo. Swipea, matcha och chatta, med ID-kontroll, omdömen åt båda håll och svenska au pair-regler inbyggda.</p>
<p class="cta"><a class="btn" href="/#/register?role=family">Vi är en värdfamilj</a><a class="btn secondary" href="/#/register?role=aupair">Jag vill bli au pair</a></p>
<p class="small" id="stores"></p><p class="small muted">Gratis för au pairer. Att swipea och matcha är gratis för alla.</p></div>
<img class="hero-img" src="/media/email/hero-family.jpg" width="1200" height="760" alt="Profiler för värdfamilj och au pair i PairMundo-appen"></section>
<section class="card rules"><h2>Au pair-regler i Sverige i korthet</h2>
<table>
<tr><th>Ålder</th><td>${p.min_age} till ${p.max_age} år</td></tr>
<tr><th>Arbetstid</th><td>Högst ${p.max_weekly_hours} timmar i veckan</td></tr>
<tr><th>Fickpengar</th><td>Minst 10 % av prisbasbeloppet per månad före skatt${money ? ` (${money})` : ''}</td></tr>
<tr><th>Svenskkurs</th><td>Minst 15 timmar i veckan</td></tr>
<tr><th>Familjen ger</th><td>Eget rum, mat och försäkring</td></tr>
<tr><th>Tillstånd</th><td>Arbetstillstånd för au pair från Migrationsverket för medborgare utanför EU/EES</td></tr>
</table>
<p class="small muted">En vägledning. Regler ändras, så kontrollera hos <a href="https://www.migrationsverket.se/du-vill-ansoka/arbeta/tillfalligt-arbete-i-sverige/au-pair.html" rel="nofollow noopener">Migrationsverket</a> innan ni skriver avtal. <a href="${en}" hreflang="en">Read in English</a>.</p></section>
<h2 class="center">Därför väljer familjer och au pairer PairMundo</h2>
${features('sv')}
${shots('sv')}
<section class="card"><h2>Vanliga frågor om au pair i Sverige</h2>${faq.map(([q, a]) => `<h3>${esc(q)}</h3><p>${esc(a)}</p>`).join('')}</section>
<section class="card center"><h2>Redo att hitta er match?</h2><p class="cta"><a class="btn" href="/#/register">Skapa din gratisprofil</a></p></section>`;
  return page({
    base, lang: 'sv', path,
    alternates: [{ lang: 'en', path: en }, { lang: 'sv', path }, { lang: 'x-default', path: en }],
    title: 'Au pair-app i Sverige · Hitta au pair eller värdfamilj | PairMundo',
    description: `PairMundo är en au pair-app för Sverige: värdfamiljer och au pairer swipear, matchar och chattar, med ID-kontroll, omdömen åt båda håll och Migrationsverkets regler inbyggda. Gratis för au pairer.`,
    ld: [
      { '@type': 'WebPage', name: 'Au pair-app i Sverige', url: `${base}${path}`, inLanguage: 'sv', about: { '@type': 'Country', name: 'Sverige' }, publisher: { '@id': `${base}/#org` } },
      { '@type': 'FAQPage', mainEntity: faq.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })) },
    ],
    body,
  });
}

function countryIndex(base, rows) {
  const body = `<h1>Au pair rules and matching by country</h1>
<p class="lead">PairMundo connects host families and au pairs worldwide. Pick a country to see its au pair rules and how PairMundo works there.</p>
<div class="grid">${rows.map((p) => `<a class="card country" href="/au-pair-app/${p.slug}"><h3>${esc(p.name)}</h3><p class="muted">${p.min_age}–${p.max_age} years · up to ${p.max_weekly_hours} h a week${p.min_pocket_money ? ` · from ${esc(fmtMoney(p.min_pocket_money, p.currency, 'en'))} a month` : ''}</p></a>`).join('')}</div>
<p class="center"><a href="${LOCAL_PAGES.SE.path}" hreflang="sv">Au pair i Sverige (på svenska)</a></p>`;
  return page({
    base, path: '/au-pair-app', title: 'Au pair rules by country · PairMundo',
    description: `Au pair age limits, hours and pocket money for ${rows.length} countries, and the PairMundo app where host families and au pairs find each other.`,
    ld: [{ '@type': 'CollectionPage', name: 'Au pair rules by country', url: `${base}/au-pair-app` }], body,
  });
}

function aboutPage(base, lang, nCountries) {
  const sv = lang === 'sv';
  const pass = PASS_PLANS.map((p) => p.price).filter(Boolean);
  const body = sv ? `
<h1>Om PairMundo</h1>
<p class="lead">PairMundo är en au pair-app där värdfamiljer och au pairer från hela världen hittar varandra. Lanserad i Sverige i november 2026.</p>
<img class="wide" src="/media/social/built-for-trust.jpg" width="1080" height="1350" loading="lazy" alt="Byggd för trygghet: ID-verifiering, omdömen åt båda håll och granskade foton">
<h2>Vad vi gör</h2>
<p>Familjer och au pairer skapar en profil med foton, språk, datum och önskemål. De swipear på profiler som passar, och när båda gillar varandra öppnas chatten. Appen visar varför ni matchar, och ni kan ringa ett gratis videosamtal innan ni bestämmer er.</p>
<h2>Trygghet först</h2>
<p>Medlemmar kan verifiera sin identitet med pass eller ID-kort och en selfie. Varje foto granskas innan det publiceras. Familjer och au pairer ger varandra omdömen efter placeringen, och omdömena syns först när båda har skrivit. Kontaktuppgifter hålls utanför chatten tills en placering är bekräftad.</p>
<h2>Reglerna inbyggda</h2>
<p>PairMundo kontrollerar ålder, arbetstid och minsta fickpengar för ${nCountries} länder innan en placering kan godkännas, och ger båda en checklista för avtal, tillstånd, försäkring och språkkurs. <a href="/sv/au-pair-app/sverige">Se reglerna för Sverige</a>.</p>
<h2>Vad det kostar</h2>
<p>Gratis för au pairer. Att skapa profil, swipea och matcha är gratis för familjer också. Familjer köper ett Family Pass för att skriva till au pairer. Au pair-förmedlingar kan använda PairMundo som partner.</p>
<h2>Företaget</h2>
<p>PairMundo drivs av PairMundo LLC. Kontakt: <a href="mailto:hello@pairmundo.com">hello@pairmundo.com</a>. Instagram: <a href="https://www.instagram.com/pairmundo/">@pairmundo</a>.</p>
<p class="cta"><a class="btn" href="/#/register">Kom igång gratis</a></p>` : `
<h1>About PairMundo</h1>
<p class="lead">PairMundo is an au pair app where host families and au pairs from around the world find each other. It launched in Sweden in November 2026.</p>
<img class="wide" src="/media/social/built-for-trust.jpg" width="1080" height="1350" loading="lazy" alt="Built for trust: ID verified, two-way reviews and checked photos">
<h2>What we do</h2>
<p>Families and au pairs create a profile with photos, languages, dates and what they're looking for. They swipe on the profiles that fit, and when both like each other, chat opens. The app shows why you match, and you can start a free video call before you decide.</p>
<h2>Safety first</h2>
<p>Members can verify their identity with a passport or ID card and a selfie. Every photo is checked before it goes live. Families and au pairs review each other after a placement, and reviews stay hidden until both have written theirs. Contact details stay out of chat until a placement is confirmed.</p>
<h2>The rules, built in</h2>
<p>PairMundo checks age limits, working hours and minimum pocket money for ${nCountries} countries before a placement can be agreed, and gives both sides a checklist for the contract, permit, insurance and language course. <a href="/au-pair-app">See the rules by country</a>.</p>
<h2>What it costs</h2>
<p>Free for au pairs. Creating a profile, swiping and matching are free for families too. Families buy a Family Pass${pass.length ? ` (from ${esc(pass[0])})` : ''} to message au pairs. Au pair agencies can join PairMundo as partners.</p>
<h2>The company</h2>
<p>PairMundo is run by PairMundo LLC. Contact us at <a href="mailto:hello@pairmundo.com">hello@pairmundo.com</a>, or follow <a href="https://www.instagram.com/pairmundo/">@pairmundo</a> on Instagram.</p>
<p class="cta"><a class="btn" href="/#/register">Get started free</a></p>`;
  return page({
    base, lang, path: ABOUT[lang],
    alternates: [{ lang: 'en', path: ABOUT.en }, { lang: 'sv', path: ABOUT.sv }, { lang: 'x-default', path: ABOUT.en }],
    title: sv ? 'Om PairMundo · Au pair-appen med ID-kontroll och omdömen' : 'About PairMundo · The au pair app with ID checks and two-way reviews',
    description: sv ? 'PairMundo är en au pair-app där värdfamiljer och au pairer hittar varandra, med ID-kontroll, omdömen åt båda håll och varje lands regler inbyggda. Gratis för au pairer.'
      : 'PairMundo is an au pair app where host families and au pairs find each other, with ID checks, two-way reviews and each country\'s rules built in. Free for au pairs.',
    ld: [{ '@type': 'AboutPage', name: sv ? 'Om PairMundo' : 'About PairMundo', url: `${base}${ABOUT[lang]}`, inLanguage: lang, mainEntity: { '@id': `${base}/#org` } }],
    image: '/media/social/built-for-trust.jpg', body,
  });
}

export function mountSeo(app, { db, publicBase }) {
  const html = (res, s) => res.type('html').set('Cache-Control', 'public, max-age=600').send(s);
  app.get('/robots.txt', (_req, res) => res.type('text/plain').send(`User-agent: *\nDisallow: /api/\nDisallow: /uploads/\nAllow: /\n\nSitemap: ${publicBase()}/sitemap.xml\n`));
  app.get('/sitemap.xml', (_req, res) => {
    const base = publicBase();
    const rows = programRows(db);
    const alt = (pairs) => pairs.map(([l, p]) => `<xhtml:link rel="alternate" hreflang="${l}" href="${base}${p}"/>`).join('');
    const urls = [
      ['/', ''], ['/au-pair-app', ''],
      [ABOUT.en, alt([['en', ABOUT.en], ['sv', ABOUT.sv], ['x-default', ABOUT.en]])],
      [ABOUT.sv, alt([['en', ABOUT.en], ['sv', ABOUT.sv], ['x-default', ABOUT.en]])],
      ...rows.flatMap((p) => {
        const en = `/au-pair-app/${p.slug}`;
        const local = LOCAL_PAGES[p.code];
        if (!local) return [[en, '']];
        const a = alt([['en', en], [local.lang, local.path], ['x-default', en]]);
        return [[en, a], [local.path, a]];
      }),
      ['/privacy', ''], ['/terms', ''],
    ];
    res.type('application/xml').send(`<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">
${urls.map(([p, a]) => `<url><loc>${base}${p}</loc>${a}</url>`).join('\n')}
</urlset>
`);
  });
  app.get('/au-pair-app', (_req, res) => html(res, countryIndex(publicBase(), programRows(db))));
  app.get('/au-pair-app/:slug', (req, res, next) => {
    const p = programRows(db).find((r) => r.slug === req.params.slug);
    if (!p) return next();
    html(res, countryPageEn(publicBase(), p));
  });
  app.get(LOCAL_PAGES.SE.path, (_req, res, next) => {
    const p = programRows(db).find((r) => r.code === 'SE');
    if (!p) return next();
    html(res, swedenPageSv(publicBase(), p));
  });
  app.get(ABOUT.en, (_req, res) => html(res, aboutPage(publicBase(), 'en', programRows(db).length)));
  app.get(ABOUT.sv, (_req, res) => html(res, aboutPage(publicBase(), 'sv', programRows(db).length)));
}
