// What the outreach agent knows and how it writes: PairMundo's facts and terms, the objection playbook, when to hand
// over to Badji, and the calls to Claude that write first emails, answer replies, nudge partner agencies and scout for
// new ones. Everything here returns plain data; outreach.js decides what is sent and when.
//
// Without ANTHROPIC_API_KEY the agent still runs: first emails come from the templates below, replies are sorted by
// simple rules (unsubscribe, out of office, bounce) and everything else goes to Badji.
import { MEDIA_NAMES } from './outreach-mail.js';

const MODEL = () => process.env.OUTREACH_MODEL || 'claude-opus-5-5';

/** The facts the agent may state. Change terms here, and every email after that uses them. */
export const FACTS = `PairMundo (pairmundo.com) is an app where au pairs and host families find each other: swipe, match and chat, with ID checks, two-way reviews, and each country's au pair rules checked on every match. It launched on 24 November 2026 and is live now, starting with host families in Sweden; au pairs join from everywhere.
PairMundo works with agencies, not around them. No exclusivity and no contract to start.

Sending agencies (they prepare au pairs to go abroad):
- Listing their au pairs is free: no monthly fee, no card to start. They pay €100 only per au pair placed with a family, charged to a card they add at their first placement. Contact details unlock once it is paid. Nothing is owed (it is refunded) if the stay is cancelled before it starts.
- Au pairs never pay anything. Each au pair can carry the agency's code, so families see "Prepared by [agency]".
- They can choose to show their au pairs only to the host agencies they work with.
- Free help: send us a simple list (name, email, au pair or family) and we invite everyone in the agency's name, tagged to its code. It takes them about 10 minutes.
- The goal we set with each partner agency: at least 50 au pairs on PairMundo.

Host agencies (they find and support host families in the host country):
- The Closed Loop: a closed PairMundo space just for the agency. Its families and au pairs join with its code, the agency approves every family, and contact details stay hidden until the agency confirms the placement, so no one goes around it.
- 3 months free, then €129 a month (€97 a month for founding partners in the first year). The Family Pass is included for their families, so their families don't pay us. €75 per au pair placed. They keep setting their own price to their families.
- Or, without a Closed Loop, the open network: €0 a month, and €100 per au pair who starts with a family PairMundo introduced to them. They also receive families on PairMundo who want full agency support.
- White label (their own branded app): €200 a month after a 3-month free pilot, 25% off the first year, €90 per au pair who starts with a family they bring.
- Agencies working both ways pay the host agency plan once; no extra fee for the au pairs they send.
- PairMundo doesn't handle residence permits or contracts and doesn't place au pairs itself: the agency keeps its clients, prices, contracts, interviews and visas.

Other partners (employers, relocation firms, schools, au pair associations): their families get 30 free days of the Family Pass with the partner's own code, and associations can offer the Closed Loop to member agencies.

Meetings: a 15-minute video call with Badji, held on PairMundo itself (in the browser, no download or account), booked at {calendar}.`;

export const PLAYBOOK = `Information first: most agencies want more information before they agree to a meeting. So give it freely and never make the call a condition. Answer every question fully by email, send their one-page overview, and keep answering questions by email for as long as they like. Suggest the 15-minute call only once they have the information (their one-pager, or answers to their questions), and always as an option next to "or just reply with your questions". A call is offered once per email at most.

How to handle a reply:
1. Work out what they really want or worry about (their pain point), from their words and what we know about them.
2. Interested, or a question you can answer from the facts: answer it fully, point to their one-page overview (made for them and linked under the email), and invite more questions by email. If they now have what they need, or the questions are best covered live, add that a 15-minute call is an option, with the booking link.
3. An objection or a "no" with a reason: never accept the first no outright. Acknowledge it, then answer the pain point with ONE of: a reframe, terms from the facts that fit them (for example the free upload, the founding partner rate, the Closed Loop, showing au pairs only to partner agencies), or a smaller ask (5 profiles instead of 50, a one-page summary instead of a call, a call next month). Common ones:
   - "We have enough families or au pairs already": more choice for their clients, a second channel at no cost until a placement, start with 5 profiles.
   - "No time": we upload their list for them; 10 minutes of their time.
   - "Too expensive" (host agency): 3 months free, the founding partner rate, and it costs less than one placement fee they would otherwise lose. A different price than the facts is Badji's call (escalate).
   - "Families or au pairs will go around us": the Closed Loop hides contact details until they confirm; their code is on every profile.
   - "We don't work with apps or platforms": PairMundo is a tool for the agency; they stay in charge of their clients.
   - "Not now" or "busy season": ask when suits them, and set resume_on to that date (or about 6 weeks out).
   - "Send more information" or "send it by email first": that is a yes to information, not a no. Give the two or three points that matter most to them in the email itself, point to their one-pager under the email, and invite questions by email. The booking link is only a soft option at the end.
4. If they already said no once and we already answered with a reframe or smaller ask, and they say no again: thank them warmly, leave the door open, and close (action "close"). Never push a third time.
5. They ask to stop, to unsubscribe or be removed, say "no thanks" with nothing else, or are annoyed: category "unsubscribe", action "stop". Never argue with this.
6. They point to a colleague or another address: category "referral", put the address in new_contact_email, and reply thanking them.
7. They say they booked a time: category "booked", a short thank-you, stage "meeting".

Hand over to Badji (action "escalate", with a suggested reply he can send) when they: ask for a different price, discount, revenue share, exclusivity or a deal outside the facts; send or ask for a contract, agreement or terms to sign; raise legal, visa liability, data protection (GDPR) or privacy requests; complain; are press, investors or want to buy or partner beyond agencies; sincerely ask whether they are writing with a person or an automated assistant; or anything the facts don't clearly cover. Never invent a fact, number, feature, date or promise.`;

export const STYLE = `Writing rules:
- A plain, warm, personal letter from Badji, as one person to another. No marketing tone, no markdown, no bullet symbols (numbered steps are fine when listing steps), no emojis, no exclamation marks in a row.
- Write in the language given (for replies: the language they wrote in). Short: 60 to 150 words. One clear ask.
- Greet by first name when known, otherwise "Hi [Organisation] team" (or the natural equivalent in the language).
- End with a short closing line, then "Badji" alone on the last line. Nothing after it: the signature, the picture and the unsubscribe line are added for you.
- Don't paste long links except the booking link when inviting to a call.
- Never claim to be a person or deny being an automated assistant; if sincerely asked, escalate.`;

/** The first email when there is no Claude: the same shape as the October templates, with today's terms. */
export const templateFirst = ({ name, kind, contact, revive = false }) => {
  const hi = contact ? `Hi ${contact.split(' ')[0]},` : `Hi ${name} team,`;
  const open = revive
    ? "I wrote to you in October about PairMundo (pairmundo.com). Since then we've launched: the app is live, families in Sweden are matching with au pairs every day, and agencies are joining as partners."
    : "I'm Badji from PairMundo (pairmundo.com), a new app where au pairs and host families find each other, with ID checks and two-way reviews. We launched on 24 November, starting with families in Sweden.";
  const offer = kind === 'sending'
    ? "Host families are looking for au pairs right now, and they can find the ones you prepare, with your agency's name on each profile. Listing is free, with no monthly fee and no card to start: you pay €100 only when one of your au pairs is placed. If it helps, send me a list and we'll invite your au pairs for you."
    : kind === 'host'
      ? "You can bring your own families and au pairs into a Closed Loop: a closed PairMundo space just for your agency, where you approve every family and contact details stay hidden until you confirm the placement. It's free for 3 months, then €129 a month (€97 for founding partners in the first year) and €75 per au pair placed. What you charge your families stays up to you."
      : 'Families you work with can get 30 free days of the Family Pass with your own partner code, and you can see how many joined through you.';
  return { subject: revive ? `PairMundo is live: a quick follow-up for ${name}` : kind === 'sending' ? `Free PairMundo profiles for ${name}'s au pairs` : `PairMundo and ${name}`,
    text: [hi, open, offer, `The one-pager under this email has the details. Would it help if I sent you a short overview made for ${name}? Or just reply with any question and I'll answer by email.`, 'Warm regards,\nBadji'].join('\n\n'),
    image: kind === 'host' ? 'closed-loop-for-agencies.jpg' : 'pricing-for-agencies.jpg' };
};
export const templateFollowUp = ({ name, contact, step, kind }) => ({
  subject: null, // a reply in the same thread keeps its subject
  text: [contact ? `Hi ${contact.split(' ')[0]},` : `Hi ${name} team,`,
    step === 1 ? "Most agencies like to see the details before talking, so I put together a one-page overview for you: it's linked under this email, with the terms that apply to you. Any questions, just reply here. And if a 15-minute call is easier at some point, I'm happy to do that too."
      : "I'll leave it here for now so I don't crowd your inbox. If PairMundo could help later, just reply to this email and I'll be glad to pick it up.",
    'Warm regards,\nBadji'].join('\n\n'),
  image: step !== 1 ? 'swipe-match-chat.jpg' : kind === 'host' ? 'closed-loop-for-agencies.jpg' : 'pricing-for-agencies.jpg',
  onepager: step === 1 ? templateOnepager({ name, kind }) : null,
});

/** A one-page overview from the facts, for when there is no Claude to tailor one. */
export const templateOnepager = ({ name, kind }) => (kind === 'host'
  ? { headline: `A closed PairMundo space for ${name}`, intro: 'Bring your own families and au pairs into a Closed Loop: you approve every family, and contact details stay hidden until you confirm the placement.',
    points: [{ title: 'Your clients stay yours', text: 'Families and au pairs only see each other inside your space, with your agency on every profile.' }, { title: 'Less admin', text: 'Swipe, match and chat in one app, with ID checks and two-way reviews.' }, { title: 'More au pairs to choose from', text: 'Sending agencies list prepared au pairs on PairMundo, so your families have more choice.' }],
    terms: ['Free for 3 months', 'Then €129 a month (€97 for founding partners in year one)', '€75 per au pair placed', 'What you charge your families stays up to you'],
    next_step: 'Reply to the email with any question. If a short call is easier, book 15 minutes with Badji.' }
  : kind === 'sending'
    ? { headline: `Free PairMundo profiles for ${name}'s au pairs`, intro: 'Host families are looking for au pairs on PairMundo now. They can find the ones you prepare, with your agency on each profile.',
      points: [{ title: 'Free to list', text: 'No monthly fee and no card to start.' }, { title: 'We do the upload', text: 'Send a list and we invite your au pairs for you.' }, { title: 'You stay in charge', text: 'You keep your au pairs, prices, contracts and interviews.' }],
      terms: ['Listing is free', '€100 only when one of your au pairs is placed'],
      next_step: 'Reply to the email with any question, or send the list. If a short call is easier, book 15 minutes with Badji.' }
    : { headline: `PairMundo for ${name}`, intro: 'An app where au pairs and host families find each other, with ID checks and two-way reviews.',
      points: [{ title: 'A gift for your families', text: 'Families you work with get 30 free days of the Family Pass with your own partner code.' }, { title: 'See the impact', text: 'You can see how many joined through you.' }],
      terms: ['Free for partners'], next_step: 'Reply to the email with any question. If a short call is easier, book 15 minutes with Badji.' });

const schema = (properties) => ({ type: 'object', additionalProperties: false, required: Object.keys(properties), properties });
const s = { type: 'string' };
const IMAGE = { type: 'string', enum: MEDIA_NAMES };
const FIRST_SCHEMA = schema({ subject: s, text: s, image: IMAGE });
const ONEPAGER = schema({ headline: s, intro: s, points: { type: 'array', items: schema({ title: s, text: s }) }, terms: { type: 'array', items: s }, next_step: s });
const FOLLOW_SCHEMA = schema({ subject: s, text: s, image: IMAGE, onepager: ONEPAGER });
const REPLY_SCHEMA = schema({
  category: { type: 'string', enum: ['interested', 'question', 'objection', 'not_now', 'decline', 'unsubscribe', 'out_of_office', 'booked', 'referral', 'wrong_person', 'other'] },
  summary: s, pain_point: s,
  action: { type: 'string', enum: ['reply', 'escalate', 'stop', 'close', 'wait', 'none'] },
  reply_text: s, image: IMAGE, resume_on: s, new_contact_email: s, escalate_reason: s,
  stage: { type: 'string', enum: ['', 'replied', 'meeting', 'declined'] },
  onepager: ONEPAGER,
  callsheet: s,
});
const NUDGE_SCHEMA = schema({ subject: s, text: s, in_app_note: s, image: IMAGE });
const CONTACT_SCHEMA = schema({
  emails: { type: 'array', items: schema({ email: s, source_url: s, who: s, where: { type: 'string', enum: ['own_website', 'directory', 'social', 'other'] } }) },
  contact_form: s,
  other_channels: { type: 'array', items: schema({ type: { type: 'string', enum: ['phone', 'whatsapp', 'linkedin', 'facebook', 'instagram', 'other'] }, value: s }) },
  notes: s,
});
/** How a call with a partner went, as Badji logs it in Partnerships. */
export const MEETING_OUTCOMES = { great: 'Went great, ready to go ahead', interested: 'Interested, needs more information', later: 'Not now, follow up later', no: 'Said no', no_show: "Didn't happen (no-show or postponed)" };
const MEETING_SCHEMA = schema({
  summary: s, pain_point: s,
  stage: { type: 'string', enum: ['', 'meeting', 'agreement', 'declined'] },
  next_action: s, next_action_on: s,
  tasks: { type: 'array', items: s },
  email: schema({ subject: s, text: s, image: IMAGE }),
  onepager: ONEPAGER,
});
const SCOUT_SCHEMA = schema({ leads: { type: 'array', items: schema({ name: s, website: s, email: s, country: s, kind: { type: 'string', enum: ['sending', 'host', 'sponsor', 'relocation', 'employer', 'school', 'other'] }, lang: s, why: s }) } });

/** Returns the brain: Claude when ANTHROPIC_API_KEY is set (or a client is given), otherwise the rule-based fallback. */
export function createBrain({ client } = {}) {
  if (!client && !process.env.ANTHROPIC_API_KEY) return fallbackBrain;
  let c = client;
  const getClient = async () => {
    if (!c) { const { default: Anthropic } = await import('@anthropic-ai/sdk'); c = new Anthropic(); }
    return c;
  };
  const ask = async ({ system, user, format, effort = 'medium', tools, maxTokens = 8000 }) => {
    const anthropic = await getClient();
    const messages = [{ role: 'user', content: user }];
    // Web search can pause a long turn; carry on a couple of times before giving up.
    for (let i = 0; i < 4; i++) {
      const res = await anthropic.beta.messages.create({ model: MODEL(), max_tokens: maxTokens, betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default',
        system, messages, ...(tools ? { tools } : {}), output_config: { effort, format: { type: 'json_schema', schema: format } } });
      if (res.stop_reason === 'refusal') throw new Error('The request was declined.');
      if (res.stop_reason === 'pause_turn') { messages.push({ role: 'assistant', content: res.content }); continue; }
      const text = res.content.filter((b) => b.type === 'text').map((b) => b.text).join('');
      return JSON.parse(text);
    }
    throw new Error('The search took too long.');
  };
  const sys = (calendar, extra = '') => [`You are the outreach assistant for Badji, co-founder and head of partnerships at PairMundo. You write and answer his business emails with agencies and partners, in his name and voice, and only he decides money and contracts.`,
    FACTS.replace('{calendar}', calendar), PLAYBOOK, STYLE, extra].filter(Boolean).join('\n\n');
  return {
    ai: true,
    async firstEmail({ lead, revive, calendar, prepared }) {
      return ask({ system: sys(calendar), format: FIRST_SCHEMA, effort: 'medium', user: `Write ${revive ? 'a short re-engagement email to an organisation Badji first emailed in October 2026 without an answer (say we have launched since, and give one fresh reason to talk)' : 'a first email to this organisation (if the notes say it may have had an email in October, don\'t mention one either way)'}.
Language: ${lead.lang || 'en'}. Organisation: ${lead.name}${lead.country ? ` (${lead.country})` : ''}. Type: ${lead.kind}. Website: ${lead.website || 'unknown'}. Contact: ${lead.contact_name || 'unknown'}.
What we know: ${lead.notes || 'nothing more'}.
${prepared ? `A tailored pitch we wrote for them earlier (reuse its specific points, but its dates and prices may be out of date: the facts win): ${prepared}` : ''}
Lead with what is in it for them and mention the terms that fit their type. Most agencies want information before a meeting, so don't ask for a call: the one ask is a light one, whether they'd like a one-page overview made for their agency, or to reply with any question. The picture's one-pager under the email already gives the details. Choose the picture that best supports the email (pricing-for-agencies.jpg suits sending agencies, closed-loop-for-agencies.jpg suits host agencies). Subject: short, specific, no clickbait.` });
    },
    async followUp({ lead, step, history, calendar }) {
      return ask({ system: sys(calendar), format: FOLLOW_SCHEMA, effort: step === 1 ? 'medium' : 'low', user: `Write follow-up ${step} of 2 in the same thread (subject is ignored; set it to ""). Language: ${lead.lang || 'en'}. Organisation: ${lead.name}, type ${lead.kind}. What we know: ${lead.notes || 'nothing more'}.
${step === 1 ? 'This one brings the information: fill "onepager" (English: a headline, a 1 to 2 sentence intro, 3 to 4 points each answering a likely need of this kind of organisation, the terms that apply to them, and the next step: questions by email, or a 15-minute call if easier). The email says in a sentence that you made a one-page overview for them (it is linked under the email), adds one new concrete point the earlier emails did not use, and invites questions by email. A call is only a soft option at the end. If the thread shows they already replied, answer what is still open instead.' : 'The last one: very short and gracious, leave the door open, no pressure. Leave "onepager" empty.'}
Earlier emails in this thread:\n${history}` });
    },
    async handleReply({ who, history, inbound, calendar, stats }) {
      return ask({ system: sys(calendar, `Also, when they are interested or ask a question, fill "onepager" (English, tailored to what they said: headline, a 1 to 2 sentence intro, 3 to 4 points each answering one of their needs, the terms that apply to them, and the next step) and "callsheet" (for Badji's call, plain text: who they are, what they said, their pain points, what to offer, likely objections with answers, the goal of the call). Otherwise leave those empty. resume_on is YYYY-MM-DD or "". When the action is "escalate", reply_text is the reply you suggest Badji sends.`),
        format: REPLY_SCHEMA, effort: 'high', maxTokens: 12000, user: `They are: ${who}
${stats ? `Their numbers on PairMundo: ${stats}` : ''}
The thread so far, oldest first:\n${history}

Their new email:\nFrom: ${inbound.from}\nSubject: ${inbound.subject}\n\n${inbound.text}

Decide what to do and write the reply.` });
    },
    async nudge({ agency, stats, issues, calendar }) {
      return ask({ system: sys(calendar), format: NUDGE_SCHEMA, effort: 'medium', user: `Write a short, helpful check-in email to a partner agency already on PairMundo, plus a one-line in-app note (under 200 characters, may contain {code} for their code).
Language: ${agency.lang || 'en'}. Agency: ${agency.name}${agency.country ? ` (${agency.country})` : ''}, code ${agency.code}, works as: ${agency.network_side || 'not set'}. Contact: ${agency.contact_name || 'unknown'}.
Their numbers: ${stats}
What needs a push: ${issues.join('; ')}
Offer the help that fits (the free upload of their list, a quick call, a guide). If "works as" is not set, ask in one line whether they send au pairs abroad, host families, or both. Celebrate any progress first. Pick the picture that helps most.` });
    },
    async checkin({ agency, stats, issues, calendar, welcome, offerCall, history }) {
      return ask({ system: sys(calendar), format: NUDGE_SCHEMA, effort: 'medium', user: `Write a regular check-in email to a partner agency already on PairMundo, plus a one-line in-app note (under 200 characters, may contain {code} for their code). This is relationship care, not a sales push.
Language: ${agency.lang || 'en'}. Agency: ${agency.name}${agency.country ? ` (${agency.country})` : ''}, code ${agency.code}, works as: ${agency.network_side || 'not set'}. Contact: ${agency.contact_name || 'unknown'}.
Their numbers: ${stats}
${welcome ? 'This is the first check-in, about a week after they joined: welcome them, ask how the first days went and whether anything was unclear.' : 'Open with their progress in plain numbers and thank them for it.'}
Then share one useful thing from the facts that fits them (a tip or something they may not use yet), and ask one open question: how it's going, what their au pairs or families ask about, or what would make PairMundo more useful to them. ${issues.length ? `If it helps, mention at most one of these gently: ${issues.join('; ')}.` : ''}
${offerCall ? 'Offer a 15-minute catch-up call with Badji as an option, with the booking link.' : 'No call offer this time: invite them to just reply.'}
${history ? `Earlier emails with them, oldest first (don't repeat yourself):
${history}` : ''}
Pick the picture that helps most.` });
    },
    async afterMeeting({ lead, outcome, notes, heldOn, today, history, earlier, calendar }) {
      return ask({ system: sys(calendar, `You also plan what happens after Badji's calls with partners. Badji wrote quick notes right after the call: trust them over anything else, and never add a promise, price or term he didn't write down or that isn't in the facts. Anything only Badji can do (send or sign a contract, agree a different price, introductions he promised, anything outside the facts) goes in "tasks", short and concrete, never in the email as done.`),
        format: MEETING_SCHEMA, effort: 'high', maxTokens: 12000, user: `Badji just logged a call. Plan the next steps and write the email that follows the call.
Today is ${today}. The call was on ${heldOn}.
Organisation: ${lead.name}${lead.country ? ` (${lead.country})` : ''}. Type: ${lead.kind}. Language to write in: ${lead.lang || 'en'}. Contact: ${lead.contact_name || 'unknown'}. Stage before the call: ${lead.stage}.
What we knew before: ${(lead.notes || 'nothing more').slice(-2500)}
Objection or pain point so far: ${lead.objection || 'none'}
${earlier ? `Earlier calls:\n${earlier}\n` : ''}How it went: ${MEETING_OUTCOMES[outcome] || outcome}
Badji's notes: ${notes || '(none)'}
${history ? `Emails with them so far, oldest first:\n${history}` : 'No emails with them in the outreach mailbox yet.'}

Fill in:
- summary: one line for the dashboard, in English: what happened and where it stands.
- pain_point: what they really need or worry about, in English, from the notes ("" if nothing new).
- stage: "agreement" if they agreed to go ahead (the partner agreement is the next step), "declined" only if they said no, "meeting" if another call was agreed, otherwise "".
- next_action: the one next step for the dashboard, in English, specific (who does what), under 200 characters. next_action_on: when it is due, YYYY-MM-DD, never before today: the date they asked for if they gave one, otherwise soon (1 to 3 days after a good call, about 6 weeks for "not now").
- tasks: what only Badji has to do himself, each one short (can be empty).
- email: the email to send them now, in their language, following STYLE. Went great or interested: thank them, recap in two or three lines what you agreed in their words, answer anything left open from the notes using only the facts, and give the one clear next step with its date. If they need information, say you made them a one-page overview (linked under the email) and fill "onepager". Not now: thank them, confirm when you'll be back in touch, and offer one small thing until then (the one-pager, the free upload, a short trial). Said no: never accept the first no outright: thank them, acknowledge their reason, then answer their pain point with ONE reframe, tailored terms from the facts or a smaller first step, and leave the door open. Didn't happen: a short, warm note that you missed each other, with the booking link to pick a new time. Subject: short and specific (it starts a new email when there is no thread yet). image: the picture that best supports the email.
- onepager: English, tailored to their needs from the call (headline, a 1 to 2 sentence intro, 3 to 4 points each answering one of their needs, the terms that apply to them, the next step). Leave headline "" when they don't need one (said no for good, or didn't happen).` });
    },
    async findContact({ lead, bounced, tried }) {
      return ask({ system: `You research how to reach an au pair agency or partner organisation by email, for PairMundo's partnerships team. Only report email addresses you actually saw published during this search (on their own website, in an association or business directory, or on their own social profile), each with the page you saw it on. Never guess or construct an address. Prefer an address of a person who handles partnerships, the owner or the manager, then a general business address.`,
        format: CONTACT_SCHEMA, effort: 'medium', maxTokens: 16000, tools: [{ type: 'web_search_20260209', name: 'web_search', max_uses: 15 }],
        user: `Our email to ${bounced} bounced, so that address no longer works. Find other ways to reach this organisation.
Organisation: ${lead.name}${lead.country ? ` (${lead.country})` : ''}. Type: ${lead.kind}. Website: ${lead.website || 'unknown'}. Contact person: ${lead.contact_name || 'unknown'}. What we know: ${lead.notes || 'nothing more'}.
Already tried, don't return these: ${tried.join(', ') || 'none'}.
Look everywhere reasonable before giving up: every page of their own website (contact, about, team, imprint or Impressum, aviso legal, mentions légales, privacy policy, footer, blog posts, PDFs); the people who work there (owner, manager, partnerships or placement staff) and their published business addresses; association member directories (IAPA, WYSE Travel Confederation, national au pair associations and quality marks); business listings (Google Business profile, chambers of commerce, company registers, AuPairWorld or similar agency listings); their social profiles (Facebook About, LinkedIn company page, Instagram bio); and a newer website or domain if they moved or rebranded.
Return every published address you found, best first, the contact form URL if there is one, and other channels (phone, WhatsApp, social profile links). In notes, say in one line what you checked and whether they seem to still be active.` });
    },
    async scout({ region, known, count = 12 }) {
      return ask({ system: `You research au pair agencies and partner organisations for PairMundo's partnerships team. Only return organisations you found on the web during this search, with a business email address published on their own website or an official directory. Never guess an email address.\n\n${FACTS.replace('{calendar}', '')}`,
        format: SCOUT_SCHEMA, effort: 'medium', maxTokens: 16000, tools: [{ type: 'web_search_20260209', name: 'web_search', max_uses: 12 }],
        user: `Find up to ${count} au pair agencies (sending agencies that prepare au pairs to go abroad, and host-country agencies) or close partners in ${region} that are active today. Skip these, already known: ${known.slice(0, 400).join(', ')}.
For each: name, website, the published business email, country as a 2-letter code, kind, language to write to them in (2-letter code), and one line on why they fit (in English).` });
    },
  };
}

/** Rules for when Claude isn't available: safe, and anything that needs judgement goes to Badji. */
export const fallbackBrain = {
  ai: false,
  async firstEmail({ lead, revive }) { return templateFirst({ name: lead.name, kind: lead.kind, contact: lead.contact_name, revive }); },
  async followUp({ lead, step }) { return templateFollowUp({ name: lead.name, contact: lead.contact_name, step, kind: lead.kind }); },
  async handleReply({ inbound }) {
    const t = `${inbound.subject}\n${inbound.text}`.toLowerCase();
    if (/unsubscribe|remove me|stop (emailing|sending)|no thanks|nein danke|non merci|no gracias|não obrigado|nej tack/.test(t)) {
      return { category: 'unsubscribe', action: 'stop', summary: 'Asked not to be contacted.', reply_text: '', image: 'swipe-match-chat.jpg', resume_on: '', new_contact_email: '', escalate_reason: '', stage: 'declined', pain_point: '', onepager: null, callsheet: '' };
    }
    return { category: 'other', action: 'escalate', summary: 'A reply came in. Claude is not connected, so it needs you.', reply_text: '', image: 'swipe-match-chat.jpg', resume_on: '',
      new_contact_email: '', escalate_reason: 'Replies need ANTHROPIC_API_KEY to be answered automatically.', stage: 'replied', pain_point: '', onepager: null, callsheet: '' };
  },
  async nudge() { return null; }, // outreach.js then uses the free upload offer email
  async checkin() { return null; }, // outreach.js then uses its plain check-in
  // Without Claude: a plain after-call email in English and a sensible next step, for Badji to adjust before it goes.
  async afterMeeting({ lead, outcome, today, calendar }) {
    const plus = (n) => new Date(Date.parse(today) + n * 86400000).toISOString().slice(0, 10);
    const hi = lead.contact_name ? `Hi ${String(lead.contact_name).split(' ')[0]},` : `Hi ${lead.name} team,`;
    const p = {
      great: ['agreement', 'Send the partner agreement and agree the start date.', plus(1), ['Send the partner agreement.'], 'Thank you for today',
        `${hi}\n\nThank you for your time today, it was a real pleasure. As agreed, the next step is the partner agreement, which I'll send you shortly, and then we can get your first profiles live.\n\nIf anything comes up in the meantime, just reply here.\n\nWarm regards,\nBadji`],
      interested: ['', 'Send the information they asked for and answer their questions.', plus(2), ['Check the email covers what they asked for.'], 'Thank you for today',
        `${hi}\n\nThank you for your time today. As promised, I put together the key points for your agency in a one-page overview, linked under this email.\n\nAny question at all, just reply here and I'll answer.\n\nWarm regards,\nBadji`],
      later: ['', 'Check back in as agreed on the call.', plus(42), [], 'Thank you for today',
        `${hi}\n\nThank you for your time today. I understand the timing isn't right yet, so I'll get back to you as we agreed. Until then, if it helps, we can set up a few profiles for you for free, so you can see how it works without any effort on your side.\n\nWarm regards,\nBadji`],
      no: ['declined', 'Come back with a smaller first step that answers their concern.', plus(30), [], 'Thank you for today',
        `${hi}\n\nThank you for your time today and for being open about it. I understand. If it helps, we could start very small, with just five profiles and no commitment, so you can judge it on real results.\n\nEither way, the door is always open.\n\nWarm regards,\nBadji`],
      no_show: ['', 'Wait for them to pick a new time; chase once if they don\'t.', plus(3), [], 'Sorry we missed each other',
        `${hi}\n\nIt looks like we missed each other for our call. No problem at all: you can pick a new time that suits you here: ${calendar}\n\nWarm regards,\nBadji`],
    }[outcome] || ['', 'Follow up on the call.', plus(2), [], 'Thank you for today', `${hi}\n\nThank you for your time today.\n\nWarm regards,\nBadji`];
    return { summary: `Call logged: ${MEETING_OUTCOMES[outcome] || outcome}.`, pain_point: '', stage: p[0], next_action: p[1], next_action_on: p[2], tasks: p[3],
      email: { subject: p[4], text: p[5], image: 'swipe-match-chat.jpg' },
      onepager: ['interested', 'later'].includes(outcome) ? templateOnepager({ name: lead.name, kind: lead.kind }) : { headline: '', intro: '', points: [], terms: [], next_step: '' } };
  },
  async findContact() { return null; }, // without web search, outreach.js only tries common addresses on their own domain
  async scout() { return { leads: [] }; },
};
