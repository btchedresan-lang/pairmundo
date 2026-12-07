// What the social agent knows and how it writes: PairMundo's public facts, the picture library, the voice for posts
// and comment replies, and the calls to Claude that plan a week of posts and decide what to do with each comment.
// Everything here returns plain data; social-agent.js decides what is published and when.
//
// Without ANTHROPIC_API_KEY the agent still runs: posts come from the templates below, spam is hidden by simple rules,
// and every other comment goes to Badji.

const MODEL = () => process.env.SOCIAL_MODEL || process.env.OUTREACH_MODEL || 'claude-opus-5-5';

/** The languages Nova can post in. The app itself speaks the first six; posts in the others say the app is in English. */
export const LANGUAGES = { en: 'English', sv: 'Swedish', de: 'German', fr: 'French', es: 'Spanish', pt: 'Portuguese', nl: 'Dutch', da: 'Danish', no: 'Norwegian' };
export const APP_LANGS = ['en', 'sv', 'de', 'fr', 'es', 'pt'];
/** Who each language reaches, so the mix follows PairMundo's markets. */
export const LANGUAGE_MARKETS = `en: expat families everywhere, and au pairs from every country (the shared language of au pairs)
sv: Swedish host families (the first market, where most families are)
de: host families in Germany, Austria and German-speaking Switzerland (big au pair countries)
fr: host families in France, Belgium and French-speaking Switzerland and Canada
es: au pairs from Spain and Latin America (Colombia, Mexico, Argentina...), and host families in Spain
pt: au pairs from Brazil and Portugal
nl: host families in the Netherlands and Flanders
da: host families in Denmark
no: host families in Norway`;

/** The pictures the agent can post (server/public/media/social). Add a file there and a line here to give it more. */
export const LIBRARY = [
  { key: 'welcome', lang: 'en', audience: 'both', shows: 'Brand intro: "Hej, world. We\'re PairMundo." The au pair app where host families and au pairs find each other.' },
  { key: 'au-pairs-worldwide', lang: 'en', audience: 'family', shows: 'Smiling young woman: "Meet au pairs from around the world." Photo-first profiles with languages, childcare experience and dates.' },
  { key: 'how-it-works', lang: 'en', audience: 'both', shows: '"Swipe. Match. Welcome." The three steps of the app.' },
  { key: 'feels-like-family', lang: 'en', audience: 'family', shows: 'A big happy family outdoors: "Find the au pair who feels like family."' },
  { key: 'swipe-away', lang: 'en', audience: 'family', shows: 'Phone with an au pair profile: "Your next au pair is a swipe away."' },
  { key: 'free-for-au-pairs', lang: 'en', audience: 'aupair', shows: 'Smiling young woman: "Free for au pairs. Always." Verified families, honest reviews, messages in your own language.' },
  { key: 'built-for-trust', lang: 'en', audience: 'both', shows: '"Built for trust from day one": ID verified badges, two-way reviews, safe photos.' },
  { key: 'sweden-cities', lang: 'en', audience: 'family', shows: 'Dad with a baby: "Hej Stockholm, Uppsala, Örebro and Eskilstuna!" PairMundo in Sweden.' },
  { key: 'year-abroad', lang: 'en', audience: 'aupair', shows: 'Joyful young woman: "Your year abroad starts with one swipe." Live with a family, learn a language.' },
  { key: 'little-ones', lang: 'en', audience: 'family', shows: 'Au pair hugging a toddler: "Someone your little ones will love."' },
  { key: 'two-way-reviews', lang: 'en', audience: 'both', shows: 'Smiling woman: "Honest reviews, both ways." Families and au pairs review each other after every stay.' },
  ...[['references', 'family', 'Family with kids: "The references answer, not the au pair." References inside each profile.'],
    ['certificates', 'family', 'Mother with a baby: "First aid for babies? Look for the tick." Certificate checks (not a background check).'],
    ['agreement', 'both', 'Family packing: "The agreement signed before the suitcase is packed." Au pair agreement and checklist in the app (a template, not legal advice).'],
    ['video-calls', 'family', 'Dad and child on a laptop: "Meet on video before you decide." Video calls in the chat (not recorded).'],
    ['poster-profile', 'family', '"Every au pair gets a profile worth reading": age, languages, childcare experience, goals and dates before you match.'],
    ['already-answered', 'family', '"Everything you\'d ask, already answered": the questions families ask are in every au pair profile.'],
    ['your-profile', 'aupair', '"Fill in your answers. Get a profile like this." PairMundo turns an au pair\'s answers into a profile families love.'],
  ].flatMap(([key, audience, shows]) => [{ key: `${key}-en`, lang: 'en', audience, shows }, { key: `${key}-sv`, lang: 'sv', audience, shows: `${shows} (Swedish text on the picture)` }]),
].map((x) => ({ format: 'post', ...x }));
// 9:16 pictures for Stories (public/media/social/stories). Stories have no caption: the picture says it all.
const STORIES = [['references', 'family', 'References inside each au pair profile'], ['certificates', 'family', 'Certificate checks: first aid, CPR, languages'],
  ['agreement', 'both', 'The au pair agreement and checklist, signed in the app'], ['video-calls', 'family', 'Meet on video before you decide'],
  ['poster-profile', 'family', 'Every au pair gets a profile worth reading'], ['already-answered', 'family', "Everything you'd ask, already answered"],
  ['your-profile', 'aupair', 'Fill in your answers, get a profile families love']]
  .flatMap(([key, audience, shows]) => ['en', 'sv'].map((lang) => ({ key: `stories/${key}-${lang}`, format: 'story', lang, audience, shows: `${shows}${lang === 'sv' ? ' (Swedish)' : ''}` })));
// Short vertical videos for Reels (public/media/social/reels), no sound.
const REELS = [
  { key: 'reels/trust-en', lang: 'en', audience: 'family', shows: '22 s: "Would you hand your keys to a stranger?" Then how PairMundo helps you really know your au pair: real references, certificates checked, video calls, the agreement signed together.' },
  // Made for the week a big video game launched; dated after that, so it is no longer offered.
  { key: 'reels/grand-au-pair-en', lang: 'en', audience: 'family', until: '2026-11-30', shows: '25 s, retro video-game style: "Choose your player", the family and the au pair, "Grand Au Pair, family edition", "14 free days" badge. Fun and playful.' },
  { key: 'reels/features-en', lang: 'en', audience: 'family', shows: '14 s slideshow of the safety features: references, certificates, the agreement and video calls.' },
  { key: 'reels/features-sv', lang: 'sv', audience: 'family', shows: '14 s slideshow of the safety features, Swedish text: references, certificates, the agreement and video calls.' },
  { key: 'reels/profiles-en', lang: 'en', audience: 'both', shows: '10 s slideshow of the au pair profile: a profile worth reading, everything already answered, fill in your answers.' },
  { key: 'reels/profiles-sv', lang: 'sv', audience: 'both', shows: '10 s slideshow of the au pair profile, Swedish text.' },
].map((x) => ({ format: 'reel', ...x }));
LIBRARY.push(...STORIES, ...REELS);
export const LIBRARY_KEYS = LIBRARY.map((x) => x.key);
/** The media Nova may still plan with: not past its `until` date (topical pieces) and not retired by Badji. */
export const usableLibrary = ({ now = new Date(), retired = [] } = {}) => {
  const today = now.toISOString().slice(0, 10);
  return LIBRARY.filter((x) => !retired.includes(x.key) && (!x.until || today <= x.until));
};
/** The file for a library key: Reels are .mp4, everything else .jpg. */
export const mediaFile = (key) => `${key}.${key.startsWith('reels/') ? 'mp4' : 'jpg'}`;

/** The facts the agent may state in public. Change them here and every post and reply after that uses them. */
export const facts = ({ trialDays = 0, apps = 'the web at pairmundo.com' } = {}) => `PairMundo (pairmundo.com) is an app where au pairs and host families from around the world find each other. It is an app, not an agency.
How it works: swipe through photo-first profiles, match when it's mutual, chat and video call in the app, and plan the stay with each country's au pair rules checked on every match. Profiles show languages, childcare experience and dates. Members can verify their ID and get a badge. Families and au pairs review each other after every stay. References are in each au pair's profile; certificate ticks mean PairMundo has seen the certificate (not a background check). The au pair agreement and checklist in the app is a template, not legal advice. Video calls are not recorded. Photos are checked before they go live, and contact details are hidden in profiles to keep members safe.
It launched on 24 November 2026, starting with host families in Sweden (Stockholm, Uppsala, Örebro, Eskilstuna, Strängnäs and more); au pairs join from everywhere. Where to get it: ${apps}. The app speaks English, Swedish, Spanish, French, German and Portuguese.
Au pairs: free, always.
Families: browsing and matching is free; to message au pairs they get the Family Pass: €39 for 1 month, €79 for 3 months or €119 for 6 months, paid once (no subscription).${trialDays ? ` New families get ${trialDays} days of the Family Pass free, no card needed.` : ''}
PairMundo works with au pair agencies: families who want full agency support can be referred to one.
PairMundo doesn't arrange visas or residence permits and never promises one. In Canada an au pair is a paid live-in employee (minimum wage and payroll apply); never say "pocket money" for Canada. In Sweden the au pair rules (age, hours, pocket money, insurance) are checked in the app.
Contact: hello@pairmundo.com. Founder and partnerships: Badji.`;

export const VOICE = `Voice for posts:
- PairMundo is a new app, so posts feel exciting and warm: a strong first line (a question, a feeling or a surprising fact), short lines, 2 to 4 emojis, one clear call to action. 40 to 120 words.
- Speak to one audience per post (host families or au pairs) unless the picture is for both.
- Write in the language given. Swedish posts are natural Swedish, not translated English.
- Facebook caption: ends with the link given, on its own line after a 👉. Instagram caption: no link (Instagram doesn't make them clickable): say "Link in bio" (Swedish: "Länk i bion"), then a blank line and 4 to 7 relevant hashtags (#aupair #aupairlife #hostfamily, plus local ones like #aupairsverige only if they are real, common tags).
- Use only the facts given. Numbers about members only from the live numbers given, and only if they sound good; never invent a number, quote, testimonial, date or feature. Never promise a visa or permit.
- Never sign posts with a name.
- Reels: the first line is a hook that makes people stop scrolling; the caption can be shorter (20 to 80 words). Same link and hashtag rules.
- Stories have no caption (only the picture shows), so leave both captions "" and only fill "theme".`;

export const REPLY_RULES = `How to answer comments on PairMundo's own Facebook Page and Instagram posts:
- Answer as PairMundo ("we"), friendly and short: 1 to 3 sentences, in the language they wrote in, at most one emoji. Use their first name on Facebook when natural; on Instagram you may start with @username.
- A question the facts answer: answer it, and point to pairmundo.com when it helps (on Instagram say "link in our bio").
- Interest ("how do I join", "my family needs an au pair", "I want to be an au pair"): welcome them and tell them the next step (make a profile at pairmundo.com, free for au pairs).
- Praise, thanks, tags of friends, emojis: a short warm thanks.
- Spam, scams, crypto, adult content, fake giveaways, insults with nothing to answer, or someone posting their own phone number or email for strangers to contact: action "hide", no reply.
- Escalate to Badji (action "escalate", with a suggested reply he can post or change) when: a complaint or bad experience, a safety worry or a report about a member, anything about visas, permits, contracts, law, taxes or data protection (GDPR), press, investors, agencies or businesses wanting to partner, an argument, a question the facts don't clearly cover, anyone who sincerely asks if they are talking to a bot, or anything you're unsure about.
- "ignore" for comments that need nothing (a lone emoji in a thread we already answered, people talking to each other).
- Never invent a fact, price, date, number or promise. Never argue. Never ask for personal details in public; invite them to write to hello@pairmundo.com instead.

Private messages (DMs on Messenger or Instagram) follow the same rules, with these differences:
- It's a private chat, so be a little warmer and more complete: up to 5 short sentences, and you may give the link pairmundo.com directly.
- Spam or scams in DMs: action "ignore" (DMs can't be hidden).
- Never ask for passwords, ID documents, card details or other sensitive data. For account problems, payments or anything personal: escalate to Badji.
- Someone who wants to work with us (agency, school, employer, influencer, press): escalate to Badji with a friendly holding reply he can send.`;

const schema = (properties) => ({ type: 'object', additionalProperties: false, required: Object.keys(properties), properties });
const s = { type: 'string' };
const PLAN_SCHEMA = (library) => schema({ posts: { type: 'array', items: schema({ slot: s, image: { type: 'string', enum: [...library.map((x) => x.key), 'stock'] }, lang: { type: 'string', enum: Object.keys(LANGUAGES) },
  stock_query: s, headline: s, subline: s, music_query: s,
  audience: { type: 'string', enum: ['family', 'aupair', 'both'] }, theme: s, caption_facebook: s, caption_instagram: s }) } });
const PICK_SCHEMA = schema({ pick: s, reason: s });
const LEARN_SCHEMA = schema({ playbook: { type: 'array', items: s }, summary: s, slot_advice: s,
  retire_media: { type: 'array', items: s }, slots: schema({ posts: s, reels: s, stories: s }) });
const MUSIC_SCHEMA = schema({ pick: s, reason: s });
const AUDIENCE_SCHEMA = schema({ countries: { type: 'array', items: s }, cities: { type: 'array', items: s }, languages: { type: 'array', items: s },
  interests: { type: 'array', items: s }, age_min: { type: 'integer' }, age_max: { type: 'integer' }, reason: s });
const COMMENT_SCHEMA = schema({
  category: { type: 'string', enum: ['question', 'interest_family', 'interest_aupair', 'praise', 'complaint', 'safety', 'legal', 'partner', 'press', 'spam', 'abuse', 'other'] },
  summary: s, action: { type: 'string', enum: ['reply', 'hide', 'escalate', 'ignore'] }, reply_text: s, reason: s });

/** Returns the brain: Claude when ANTHROPIC_API_KEY is set (or a client is given), otherwise the rule-based fallback. */
export function createSocialBrain({ client } = {}) {
  if (!client && !process.env.ANTHROPIC_API_KEY) return fallbackSocialBrain;
  let c = client;
  const getClient = async () => {
    if (!c) { const { default: Anthropic } = await import('@anthropic-ai/sdk'); c = new Anthropic(); }
    return c;
  };
  const ask = async ({ system, user, format, effort = 'medium', maxTokens = 12000 }) => {
    const anthropic = await getClient();
    const res = await anthropic.beta.messages.create({ model: MODEL(), max_tokens: maxTokens, betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default',
      system, messages: [{ role: 'user', content: user }], output_config: { effort, format: { type: 'json_schema', schema: format } } });
    if (res.stop_reason === 'refusal') throw new Error('The request was declined.');
    return JSON.parse(res.content.filter((b) => b.type === 'text').map((b) => b.text).join(''));
  };
  return {
    ai: true,
    async planWeek({ slots, recent, stats, sources, notes, trialDays, apps, playbook, languages = ['en', 'sv'], stock = false, stockVideo = false, performance = '', music = false, library = usableLibrary(), today = new Date().toISOString().slice(0, 10), adMarkets = [] }) {
      return ask({ system: `You run PairMundo's own Facebook Page and Instagram account: you plan and write the posts. Badji, the co-founder, approves or lets you publish.\n\n${facts({ trialDays, apps })}\n\n${VOICE}`,
        format: PLAN_SCHEMA(library), effort: 'medium', user: `Today is ${today}. Plan one item for each of these slots (keep each slot's id exactly). Each slot has a format: a feed post, a Reel or a Story, and must use media of that format: ${slots.map((x) => `${x.id} (${x.label}, ${x.format || 'post'})`).join('; ')}.
Media you can use (key, format, language on it, audience, what it shows):
${library.map((x) => `- ${x.key} [${x.format}, ${x.lang}, ${x.audience}]: ${x.shows}`).join('\n')}
Keep every post current: never refer to a launch, release, event, holiday, deadline, season or trend that is already over by the post's date. Timeless angles are always fine.
${stock ? `You can also use a fresh stock photo instead of a library item, for feed posts and Stories${stockVideo ? ', and a fresh stock video clip for Reels (stock_query then describes a short moving scene, like "family laughing kitchen" or "young woman city walk")' : ' (not Reels)'}: set image to "stock", stock_query to 3 to 6 English search words for a natural, warm photo (for example "au pair reading to toddler", "young woman airport backpack", "father kids kitchen breakfast"; real-life moments, diverse people, no text or logos), headline to a short punchy line in the post's language (at most 8 words) and subline to one supporting line in that language (at most 16 words). PairMundo prints the headline and subline on the photo with its logo, so it looks like our other ads. Use stock for at least half of the posts${stockVideo ? ' and Reels' : ''} in languages other than English and Swedish (the library pictures only have English or Swedish text on them), and now and then in English and Swedish too, for variety. For library items leave stock_query, headline and subline "".` : 'Leave stock_query, headline and subline "".'}
Languages to post in this week: ${languages.map((l) => `${l} (${LANGUAGES[l] || l})`).join(', ')}. Who each one reaches:
${LANGUAGE_MARKETS}
Spread the week over these languages following where our members and sign-ups come from (live numbers below), with English and Swedish most often. ${languages.some((l) => !APP_LANGS.includes(l)) ? `The app speaks ${APP_LANGS.map((l) => LANGUAGES[l]).join(', ')}; a post in another language says in a few words that the app is in English (or one of those).` : ''}
The media and the caption must fit together: a library item's caption must be in the language of the text on it (an English picture gets an English caption, a Swedish one Swedish). Mix audiences over the week (roughly 2 family posts to 1 au pair post, since families pay; but Spanish and Portuguese posts are mostly for au pairs), and don't reuse a picture posted in the last 3 weeks unless you must.
${music ? 'Reels get music from Instagram\'s licensed library: for each Reel set music_query to 2 to 5 English words for the mood and genre that fit it (for example "upbeat acoustic pop", "warm piano feel good", "playful indie"); a matching track is found and attached. For everything else leave music_query "".' : 'Leave music_query "".'}
Drive engagement: open each caption with a hook of at most 8 words that stops the scroll, and end feed captions and Reels with an easy question or prompt people want to answer in the comments (before the link). Instagram captions end with 3 to 6 relevant hashtags. Use the best-performing angles, media, languages and formats below more often, and the weakest less; a library item that did well can be reused after 3 weeks with a fresh caption.
Each Facebook caption ends with this link on its own line: {link} (it is replaced with a tracked link per post; write it exactly as {link}).
Recently posted (newest first, don't repeat the angle): ${recent.length ? recent.map((r) => `${r.date} ${r.image}: ${r.theme}`).join('; ') : 'nothing yet'}.
Live numbers: ${stats}
What brought sign-ups from earlier posts: ${sources || 'no data yet'}
What performed best and worst (score = likes + 2 × comments + 3 × shares + 3 × saves, plus 10 per sign-up; reach and views where Instagram gives them):
${performance || 'no results yet'}
${adMarkets.length ? `Paid ads boost our best recent family posts to host families in: ${adMarkets.map((m) => `${m.country} (${Math.round(m.share * 100)}% of the ad budget; reads ${m.langs.map((l) => LANGUAGES[l] || l).join(' or ')})`).join(', ')}. So every week include at least two strong family posts or Reels each of those countries can read, most of them in the country's own language (stock media works for languages the library lacks).` : ''}
${notes ? `Badji's notes for the agent: ${notes}` : ''}
${playbook ? `Your playbook, lessons from earlier weeks (follow them; Badji's notes win if they disagree):\n${playbook}` : ''}
For "theme", one short line on the angle (in English).` });
    },
    async handleComment({ comment, post, earlier, trialDays, apps, notes, playbook, channel = 'comment' }) {
      return ask({ system: `You look after the comments on PairMundo's own Facebook Page and Instagram account.\n\n${facts({ trialDays, apps })}\n\n${REPLY_RULES}${notes ? `\n\nBadji's notes: ${notes}` : ''}${playbook ? `\n\nYour playbook, lessons from earlier weeks:\n${playbook}` : ''}`,
        format: COMMENT_SCHEMA, effort: 'medium', maxTokens: 4000, user: `${channel === 'dm' ? `A private message (DM) on ${comment.platform === 'messenger' ? 'Messenger' : 'Instagram'}.` : `A comment on ${comment.platform}.
The post they commented on: ${String(post || '').slice(0, 1200) || '(no caption)'}`}
${earlier ? `Earlier in this ${channel === 'dm' ? 'conversation' : 'comment thread'}, oldest first:\n${earlier}\n` : ''}New ${channel === 'dm' ? 'message' : 'comment'} from ${comment.author}: ${comment.text}

Decide what to do. reply_text is the reply (for "escalate", the reply you suggest Badji posts; for "hide" and "ignore", ""). summary: one line in English on what they said. reason: one line in English on why this action.` });
    },
    /** Looks at the stock photos found for a post and picks the one that fits best, or none. */
    async pickStock({ candidates, query, headline, audience, format }) {
      const anthropic = await getClient();
      const content = [{ type: 'text', text: `We need a photo for a PairMundo ${format === 'story' ? 'Story (tall, 9:16)' : 'feed post (4:5)'} for ${audience === 'aupair' ? 'au pairs' : audience === 'family' ? 'host families' : 'families and au pairs'}. The search was "${query}", and the headline printed on it will be "${headline}". The bottom third gets dark and carries the text, so the subject should sit in the upper two thirds.
Pick the photo that best feels like a real, warm moment of family life, childcare or a young person abroad, with natural light and genuine expressions. Avoid: text, logos, watermarks, cheesy posing, anything sad, unsafe or suggestive, children shown in a way a parent wouldn't like, or a scene that doesn't fit the headline. Answer with the photo's id, or "" if none is good enough, and one line of reason.` }];
      for (const c of candidates) { content.push({ type: 'text', text: `Photo id ${c.id}${c.alt ? `: ${c.alt}` : ''}` }, { type: 'image', source: { type: 'url', url: c.thumb } }); }
      const res = await anthropic.beta.messages.create({ model: MODEL(), max_tokens: 2000, betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default',
        messages: [{ role: 'user', content }], output_config: { effort: 'low', format: { type: 'json_schema', schema: PICK_SCHEMA } } });
      return JSON.parse(res.content.filter((b) => b.type === 'text').map((b) => b.text).join(''));
    },
    /**
     * Designs who sees a boosted post: places, languages, interests and ages, from what the post says, where members
     * come from, and how earlier audiences did. Meta's rules for Employment ads are part of the brief.
     */
    async planAudience({ post, stats, past, defaults }) {
      return ask({ system: `You run PairMundo's paid ads on Facebook and Instagram. You design a precise audience for each boosted post so the money only reaches people likely to become paying customers: host families (parents) who can afford an au pair. Au pairs use PairMundo for free, so never spend on reaching them.\n\n${facts({})}`,
        format: AUDIENCE_SCHEMA, effort: 'medium', maxTokens: 4000, user: `The post (${post.format}, language ${post.lang}, for ${post.audience === 'aupair' ? 'au pairs' : post.audience === 'family' ? 'host families' : 'families and au pairs'}): ${String(post.caption_fb || post.theme || '').slice(0, 800)}
Target parents of young children who are likely to pay for live-in childcare: the ages of parents with babies to school-age kids (for example 28 to 50), in the cities and well-off areas where our families are, busy dual-career and expat parents, people who travel abroad, and people interested in childcare, nannies or au pairs. Avoid audiences that mostly reach young people, students or would-be au pairs (gap year, study abroad, travel jobs).
Live numbers: ${stats}
Earlier boosts and how they did (cost per click and sign-ups; learn from them, keep what worked, try something new when nothing did yet):
${past || 'none yet'}
Default countries if you have no better idea: ${defaults.join(', ')}.
Answer with:
- countries: two-letter codes to target (where these families are).
- cities: the cities where PairMundo's families are and that can afford an au pair (format "Stockholm, SE"; at most 8).
- languages: the languages people must speak to read the post, as Meta names them (for example "Swedish", "English (All)", "Spanish (All)", "Portuguese (Brazil)"); empty if anyone in those places can read it.
- interests: 3 to 8 Facebook interests of parents who pay for childcare (for example "Nanny", "Childcare", "Au pair", "Working parent", "Parenting", "Expatriate", "Frequent international travel"); they are looked up and ones Meta no longer has are skipped.
- reason: one line on why this audience.` });
    },
    /** Picks the music for a Reel from what Instagram offers, or none if nothing fits. */
    async pickMusic({ tracks, theme, caption, audience, seconds }) {
      return ask({ system: 'You choose music for PairMundo\'s Instagram Reels. PairMundo is an app where au pairs and host families find each other: warm, trustworthy, upbeat, family-friendly.',
        format: MUSIC_SCHEMA, effort: 'low', maxTokens: 2000, user: `The Reel (${seconds || 'about 20'} seconds, for ${audience === 'aupair' ? 'au pairs' : audience === 'family' ? 'host families' : 'families and au pairs'}): ${theme}. Caption: ${String(caption || '').slice(0, 500)}
Tracks Instagram offers (id | title | artist | length | trending now):
${tracks.map((t) => `${t.id} | ${t.title} | ${t.artist} | ${t.duration_ms ? `${Math.round(t.duration_ms / 1000)} s` : '?'} | ${t.trending ? 'trending' : ''}`).join('\n')}
Pick the one that fits the mood best. A trending track that fits beats a less popular one, since it helps reach. Avoid anything with explicit, sad, aggressive or romantic lyrics in the title, and anything that feels like an ad jingle. Answer with its id, or "" if none fits, and one line of reason.` });
    },
    /** The weekly self-review: what worked, what Badji changed, and a new playbook for the weeks ahead. */
    async learn({ playbook, posts, edits, comments, slots, notes }) {
      return ask({ system: `You run PairMundo's own Facebook Page and Instagram account and you improve yourself every week. You review the results of your posts and the changes Badji made to your drafts, and you rewrite your playbook: the short list of lessons you follow when you write posts and answer comments.\n\n${facts({})}\n\n${VOICE}\n\n${REPLY_RULES}`,
        format: LEARN_SCHEMA, effort: 'high', maxTokens: 16000, user: `Your playbook now:\n${playbook || '(empty: this is your first review)'}

Posting slots (Stockholm time): ${slots}
${notes ? `Badji's standing notes: ${notes}\n` : ''}
Your posts from the last 6 weeks, with results (likes or reactions, comments, shares, and sign-ups from the post's tracked Facebook link; Instagram has no per-post link, so judge it by engagement):
${posts || 'none yet'}

What Badji changed or rejected (each one is a strong signal of what he wants; learn his taste and voice from it):
${edits || 'nothing'}

Comments in the last 4 weeks: ${comments}

Write the new playbook: at most 15 short, concrete rules (keep the old lessons that still hold, drop ones the data contradicts, add new ones). Only claim a pattern when the data supports it; with little data, say what to test next instead (for example "try more au pair posts on Sunday to compare"). Never put a fact, price or promise in the playbook that isn't in the facts.
summary: 3 to 6 plain sentences to Badji on what worked, what didn't, what you changed in your playbook and what you'll test next week.
slot_advice: if the results suggest better posting days or times, say which (one sentence), otherwise "".
retire_media: library keys (like "little-ones" or "reels/trust-en") that clearly underperform after being used at least twice, so they are no longer used; at most 3, usually none.
slots: new posting times only when the data clearly supports a change, in the same format as now (for example "Tue 19:30, Thu 19:30, Sun 11:00"); posts, reels and stories each "" to keep them as they are. Keep about the same number of posts a week.` });
    },
  };
}

/** Ready-made captions for when Claude isn't connected, one per audience and language, used in turn. */
const TEMPLATES = {
  family: {
    en: ['Looking for an au pair who feels like family? 🏡💙\n\nOn PairMundo you swipe through au pairs from around the world, match when it\'s mutual, and chat and video call before you decide. Each country\'s au pair rules are checked for you.', 'Childcare that comes with a new language and a new friend for your kids 🌍👶\n\nPairMundo is the app where host families and au pairs find each other: real profiles, reviews both ways and video calls in the chat.'],
    sv: ['Letar ni efter en au pair som känns som en i familjen? 🏡💙\n\nPå PairMundo sveper ni bland au pairer från hela världen, matchar när det klickar och chattar och videosamtalar innan ni bestämmer er. Sveriges au pair-regler kontrolleras åt er.', 'Barnpassning som kommer med ett nytt språk och en ny vän till barnen 🌍👶\n\nPairMundo är appen där värdfamiljer och au pairer hittar varandra: riktiga profiler, omdömen åt båda håll och videosamtal i chatten.'],
  },
  aupair: {
    en: ['Dreaming of a year abroad? ✈️🌍\n\nOn PairMundo you meet host families, read what earlier au pairs said about them, and chat before you decide. Free for au pairs, always.'],
    sv: ['Drömmer du om ett år utomlands? ✈️🌍\n\nPå PairMundo möter du värdfamiljer, läser vad tidigare au pairer tyckte och chattar innan du bestämmer dig. Gratis för au pairer, alltid.'],
  },
};
TEMPLATES.both = TEMPLATES.family;
const TAGS = { en: '#aupair #aupairlife #hostfamily #childcare #yearabroad', sv: '#aupair #aupairsverige #värdfamilj #barnpassning #föräldraliv' };

/** Rules for when Claude isn't available: safe, and anything that needs judgement goes to Badji. */
export const fallbackSocialBrain = {
  ai: false,
  async planWeek({ slots, recent, library = usableLibrary() }) {
    const used = new Set(recent.slice(0, 12).map((r) => r.image));
    const pools = {};
    for (const f of ['post', 'reel', 'story']) { const all = library.filter((x) => x.format === f); pools[f] = [...all.filter((x) => !used.has(x.key)), ...all.filter((x) => used.has(x.key))]; }
    const n = { post: 0, reel: 0, story: 0 };
    return { posts: slots.filter((slot) => pools[slot.format || 'post'].length).map((slot) => {
      const f = slot.format || 'post'; const pool = pools[f]; const i = n[f]++;
      const pic = pool[i % pool.length];
      if (f === 'story') return { slot: slot.id, image: pic.key, lang: pic.lang, audience: pic.audience, theme: pic.shows, caption_facebook: '', caption_instagram: '', stock_query: '', headline: '', subline: '' };
      const lines = TEMPLATES[pic.audience][pic.lang];
      const body = lines[(recent.length + i) % lines.length];
      return { slot: slot.id, image: pic.key, lang: pic.lang, audience: pic.audience, theme: pic.shows.split(':')[0], stock_query: '', headline: '', subline: '',
        caption_facebook: `${body}\n\n👉 {link}`, caption_instagram: `${body}\n\n${pic.lang === 'sv' ? 'Länk i bion' : 'Link in bio'} 👆\n\n${TAGS[pic.lang]}` };
    }) };
  },
  async pickStock({ candidates }) { return { pick: candidates[0]?.id || '', reason: 'The first result.' }; },
  async planAudience({ defaults }) {
    return { countries: defaults, cities: [], languages: [], interests: ['Nanny', 'Childcare', 'Working parent'], age_min: 28, age_max: 50, reason: 'Parents of young children: the default audience.' };
  },
  async pickMusic({ tracks }) { const t = tracks.find((x) => x.trending) || tracks[0]; return { pick: t?.id || '', reason: 'The top trending track.' }; },
  async learn({ playbook, postRows = [] }) {
    // Without Claude: keep the playbook and note which pictures did best, by sign-ups then engagement.
    const top = [...postRows].sort((a, b) => (b.signups - a.signups) || (b.score - a.score)).slice(0, 3).filter((p) => p.signups || p.score);
    const lines = String(playbook || '').split('\n').filter((l) => l && !l.startsWith('Pictures that did best'));
    if (top.length) lines.push(`Pictures that did best lately: ${top.map((p) => p.image).join(', ')}. Use them or similar ones more often.`);
    return { playbook: lines, summary: top.length ? `Best posts lately: ${top.map((p) => `${p.image} (${p.signups} sign-ups, ${p.score} reactions and comments)`).join('; ')}. With Claude connected I would also learn from your edits.` : 'Not enough results yet to learn from.', slot_advice: '', retire_media: [], slots: { posts: '', reels: '', stories: '' } };
  },
  async handleComment({ comment, channel }) {
    const t = comment.text.toLowerCase();
    if (channel === 'dm') return { category: 'other', summary: comment.text.slice(0, 120), action: 'escalate', reply_text: '', reason: 'Claude is not connected (ANTHROPIC_API_KEY), so messages need you.' };
    if (/(https?:\/\/|www\.)\S+/.test(t) && /(crypto|bitcoin|forex|invest|earn \$|dm me|whatsapp|telegram|onlyfans|giveaway)/.test(t)) {
      return { category: 'spam', summary: 'Looks like spam.', action: 'hide', reply_text: '', reason: 'A link with spam words.' };
    }
    return { category: 'other', summary: comment.text.slice(0, 120), action: 'escalate', reply_text: '', reason: 'Claude is not connected (ANTHROPIC_API_KEY), so comments need you.' };
  },
};
