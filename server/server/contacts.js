// Finds contact details in profile text: phone numbers, email addresses, links and social or messaging handles,
// including the usual ways people hide them ("maria at gmail dot com", "zero six one two...", "insta: maria_92").
// Members must talk through PairMundo, so profiles can't carry them (Badji, 2 Dec 2026).
//
// findContacts(text) returns [{ kind, match, index }] and redactContacts(text) puts REDACTED in their place.
// It errs on the side of not flagging ordinary profile text: ages, years and year ranges, dates, prices, hours and
// counts ("2 kids aged 3 and 5", "2019-2023", "€300 a month", "15.01.2027") never count as phone numbers.

export const REDACTED = '[contact removed]';

const TLDS = 'com|net|org|info|biz|io|co|me|app|ly|ee|gl|to|tv|cc|eu|de|fr|es|it|nl|be|se|no|dk|fi|ch|at|uk|ie|pt|pl|cz|ro|hu|gr|tr|ru|ua|us|ca|mx|br|ar|cl|pe|ve|ec|bo|uy|py|au|nz|za|ng|ke|gh|ma|eg|in|ph|id|th|vn|jp|kr|cn|hk|sg|my';
// Apps that exist to message someone, so naming one in a profile is asking to be contacted off PairMundo.
const MESSENGERS = 'whats\\s?app|whatsap|watsapp|wapp|telegram|viber|we\\s?chat|skype|kik|snap\\s?chat|line\\s?id|signal\\s?(?:app|messenger)';
// Social networks, which are only contact details when followed by a handle ("insta: maria_92", "my tiktok is @x").
const SOCIAL = 'instagram|insta|ig|tik\\s?tok|facebook|fb|twitter|x\\.com|threads|linkedin|youtube|snap|discord|reddit|pinterest|onlyfans|vk|messenger';

const DIGIT_WORDS = {
  zero: 0, oh: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9,
  // Spanish, Portuguese, French, German, Italian
  cero: 0, uno: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8, nueve: 9,
  um: 1, dois: 2, 'três': 3, quatro: 4, sete: 7, oito: 8, nove: 9,
  'zéro': 0, un: 1, deux: 2, trois: 3, quatre: 4, cinq: 5, sept: 7, huit: 8, neuf: 9,
  null: 0, eins: 1, zwei: 2, drei: 3, vier: 4, 'fünf': 5, sechs: 6, sieben: 7, acht: 8, neun: 9,
  due: 2, tre: 3, cinque: 5, sei: 6, sette: 7, otto: 8,
};
const WORD = Object.keys(DIGIT_WORDS).sort((a, b) => b.length - a.length).join('|');

// Top-level domains safe to look for in bare words like maria-lopez.com. Ones that are also common words (to, me, it,
// my, in, no, be, at, us, so, do, go) are left out, since "kids.To be honest" is a missing space, not a link.
const BARE_TLDS = 'com|net|org|info|biz|io|app|ly|ee|eu|de|fr|es|nl|se|dk|fi|ch|uk|ie|pt|pl|cz|ro|hu|gr|ru|ua|ca|mx|br|ar|cl|pe|au|nz|za|ng|ke|gh|ph|th|vn|jp|kr|cn|hk|sg';
// Mail hosts that can't be ordinary words, for "maria at gmail" with no ".com".
const MAIL_ONLY = 'gmail|googlemail|hotmail|outlook|yahoo|ymail|icloud|gmx|protonmail|proton|yandex|aol|msn';
const DOT = '(?:\\s*\\.\\s*|\\s*[(\\[{]\\s*(?:dot|punto|ponto|point|punkt)\\s*[)\\]}]\\s*|\\s+(?:dot|punto|ponto|point|punkt)\\s+)';

const RULES = [
  ['email', /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g],
  // Spaced or bracketed: "maria @ gmail . com", "maria(at)gmail(dot)com", "maria [at] web [dot] de"
  ['email', new RegExp(`[\\w.+-]+\\s*(?:@|[(\\[{]\\s*(?:at|arroba)\\s*[)\\]}])\\s*[\\w-]+(?:${DOT}[\\w-]+)*${DOT}(?:${TLDS})\\b`, 'gi')],
  // "maria at gmail dot com", "maria at gmail", "maria arroba hotmail punto com"
  ['email', new RegExp(`\\b[\\w.+-]{2,}\\s+(?:at|arroba|chez|bei|presso)\\s+(?:(?:${MAIL_ONLY})\\b(?:${DOT}(?:${TLDS})\\b)?|[\\w-]+\\s+(?:dot|punto|ponto|point|punkt)\\s+(?:${TLDS})\\b)`, 'gi')],
  ['link', /\b(?:https?:\/\/|www\.)\S+/gi],
  ['link', /\b(?:wa\.me|t\.me|bit\.ly|linktr\.ee|tinyurl\.com|m\.me|fb\.me|instagr\.am)\/?\S*/gi],
  // Bare domains like maria-lopez.com or mysite.de/about (not "e.g." or "Node.js"). Written in lower case, except .com/.net/.org.
  ['link', new RegExp(`\\b[a-z0-9][a-z0-9-]{1,62}\\.(?:${BARE_TLDS})\\b(?:\\/\\S*)?(?![\\w@-])`, 'g')],
  ['link', /\b[A-Za-z0-9][A-Za-z0-9-]{1,62}\.(?:com|net|org)\b(?:\/\S*)?(?![\w@-])/gi],
  // A network or messenger, then a colon, dash or @, then a handle: "insta: maria_92", "IG @maria", "snap - mari99"
  ['handle', new RegExp(`\\b(?:${SOCIAL}|${MESSENGERS})\\b\\s*(?:id|account|handle|name|user(?:name)?)?\\s*(?:[:=>]|-|–|@)\\s*@?[\\w.]{3,}`, 'gi')],
  // "my tiktok is maria.lopez" / "instagram is @mari": with words in between, only a handle-looking name counts.
  ['handle', new RegExp(`\\b(?:${SOCIAL}|${MESSENGERS})\\b\\s*(?:id|account|handle|name|user(?:name)?)?\\s+(?:is|es|ist|est|é|è)\\s+(?:@[\\w.]{3,}|[\\w.]*[\\d_.][\\w.]*[\\w])`, 'gi')],
  ['handle', /(^|[\s(,;:])@[A-Za-z0-9_](?:[A-Za-z0-9_.]{1,28}[A-Za-z0-9_])/g],
  ['messenger', new RegExp(`\\b(?:${MESSENGERS})\\b`, 'gi')],
];

/** Runs of digits and digit words with phone-like separators between them. */
const RUN = new RegExp(`(?:\\+|\\b00)?(?:\\d+|\\b(?:${WORD})\\b)(?:[\\s.\\-–()/]{0,3}(?:\\d+|\\b(?:${WORD})\\b))+`, 'giu');
const isYear = (s) => /^(19|20)\d{2}$/.test(s);
const looksLikeDate = (s) => /^(?:\d{1,2}[./\s-]+\d{1,2}[./\s-]+(?:\d{2}|\d{4})|\d{4}[./\s-]+\d{1,2}[./\s-]+\d{1,2})$/.test(s.trim());
// "15.01.2027 - 31.05.2027", "2019 - 2023", "12 03 1998": each part a date or a year.
const datesOrYears = (raw) => raw.split(/\s*[–-]\s*(?=\d{1,2}[./]|\d{4}\b)|\s+to\s+/).every((p) => looksLikeDate(p) || /^\s*(?:(?:19|20)\d{2}[\s/,-]*)+$/.test(p));

function phoneHits(text) {
  const out = [];
  for (const m of text.matchAll(RUN)) {
    const raw = m[0];
    const groups = raw.match(new RegExp(`\\d+|${WORD}`, 'giu')) || [];
    const digits = groups.map((g) => (/^\d+$/.test(g) ? g : String(DIGIT_WORDS[g.toLowerCase()] ?? ''))).join('');
    const words = groups.filter((g) => !/^\d+$/.test(g)).length;
    const min = raw.startsWith('+') || raw.startsWith('00') ? 7 : 8;
    if (digits.length < min || digits.length > 16) continue;
    if (!words && datesOrYears(raw)) continue;
    // Years and year ranges ("2019 - 2023", "2018/2019/2020").
    if (groups.every((g) => isYear(g))) continue;
    // Spelled-out numbers only count as a phone number when most of the run is spelled out one digit at a time.
    if (words && words < 5) continue;
    out.push({ kind: 'phone', match: raw.trim(), index: m.index + (raw.length - raw.trimStart().length) });
  }
  return out;
}

/** Every piece of contact info in the text, in order, without overlaps. */
export function findContacts(text) {
  const s = String(text ?? '');
  if (!s.trim()) return [];
  const hits = [];
  for (const [kind, re] of RULES) {
    for (const m of s.matchAll(re)) {
      let match = m[0]; let index = m.index;
      // The @handle rule keeps the character before the @; drop it.
      if (kind === 'handle' && m[1] !== undefined && match.startsWith(m[1])) { index += m[1].length; match = match.slice(m[1].length); }
      if (kind === 'link' && /^\d+(\.\d+)+$/.test(match)) continue; // a number like 1.5
      hits.push({ kind, match, index });
    }
  }
  hits.push(...phoneHits(s));
  hits.sort((a, b) => a.index - b.index || b.match.length - a.match.length);
  const out = [];
  for (const h of hits) {
    const last = out[out.length - 1];
    if (last && h.index < last.index + last.match.length) {
      // Overlap: keep the span that covers both.
      const end = Math.max(last.index + last.match.length, h.index + h.match.length);
      last.match = s.slice(last.index, end);
      continue;
    }
    out.push({ ...h });
  }
  return out;
}

/** The text with every contact detail replaced by REDACTED. */
export function redactContacts(text) {
  const s = String(text ?? '');
  const hits = findContacts(s);
  if (!hits.length) return s;
  let out = ''; let at = 0;
  for (const h of hits) { out += s.slice(at, h.index) + REDACTED; at = h.index + h.match.length; }
  return out + s.slice(at);
}

/** Profile fields members write themselves, with how each is read from a user and profile row. */
export const PROFILE_TEXT_FIELDS = {
  name: 'Name', city: 'City', bio: 'About me', education: 'Education', goal: 'My goal', ideal_family: 'My ideal family', certificates: 'Certificates',
};

/** [{ field, label, text, hits }] for one member's profile. */
export function scanProfile(user, profile) {
  const out = [];
  const check = (field, text) => {
    const hits = findContacts(text);
    if (hits.length) out.push({ field, label: PROFILE_TEXT_FIELDS[field], text: String(text), hits });
  };
  check('name', user.name);
  check('city', user.city);
  if (profile) {
    for (const f of ['bio', 'education', 'goal', 'ideal_family']) check(f, profile[f]);
    if (profile.certificates) {
      let certs = profile.certificates;
      if (typeof certs === 'string') { try { certs = JSON.parse(certs); } catch { certs = []; } }
      const details = (Array.isArray(certs) ? certs : []).map((c) => c?.detail).filter(Boolean).join('\n');
      check('certificates', details);
    }
  }
  return out;
}

/** Short words for the kinds found, for messages. */
export const KIND_LABEL = { phone: 'a phone number', email: 'an email address', link: 'a link', handle: 'a social media handle', messenger: 'a messaging app' };
