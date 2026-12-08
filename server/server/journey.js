// The matching journey: guiding the au pair, the family, their agencies and PairMundo's admins through every step, from
// a match request to the review at the end of the stay (Badji, 8 Dec 2026: "guide all parties through all phases of the
// matching process, reminders at each step").
//
// Each step reaches people in three ways: the in-app notification and phone push (notify), and an email, so people who
// use the website without the app hear about it too. Member emails are designed (picture, button) and in the member's
// language, with the plain text as the fallback; agency emails are a personal plain letter from Badji with the picture
// embedded under it.
//
//   Step                     Who hears                                    Reminders when it waits (hourly check)
//   match request            the person asked                             2 and 6 days
//   match                    both: how it goes from here                  10 days with no placement: "propose one"
//   placement proposed       the other side; agencies; admins             2, 5 and 9 days to the other side; 5 days to
//                                                                         the proposer and agencies; 9 days to admins
//   placement confirmed      both; agencies; admins                       agreement unsigned: 3 and 7 days
//   agreement changes/signed the other side; agencies when fully signed
//   checklist steps                                                       due within 7 days, then overdue (once each)
//   start date reached       agencies and admins when marked started      start date and 5 days later: "mark it started"
//   end date reached                                                      end date and 7 days later: "mark it completed"
//   completed                both: leave a review; agencies; admins       no review: 3 and 10 days
//   cancelled                the other side; agencies; admins
//
// Every reminder is sent once (journey_reminders), only for things from the last weeks so a deploy doesn't email
// people about old ones, and never to suspended or demo accounts. Emails also need a confirmed email address.

import { withMedia } from './mailer.js';

const DAY = 86400000;
const IMAGE = 'placement-journey.jpg';
const ALT = 'The PairMundo app: a match, the chat and the placement checklist';
/** "Stay starts" and "stay ended" reminders, and review reminders, stop this many days after the date. */
const LATE_DAYS = 30;

export const createJourney = ({ db, notify, mailer, translate, publicBase, getUser, shortName, getProgram, needsPass = () => false }) => {
  const firstName = (u) => String(u?.name || '').trim().split(/\s+/)[0];
  const ts = (s) => Date.parse(String(s).replace(' ', 'T') + (String(s).length > 10 && !/Z$/.test(s) ? 'Z' : ''));
  const ageDays = (s) => (Date.now() - ts(s)) / DAY;
  const today = () => new Date().toISOString().slice(0, 10);
  const nice = (lang, d) => {
    try { return new Intl.DateTimeFormat(lang || 'en', { dateStyle: 'long', timeZone: 'UTC' }).format(new Date(`${d}T00:00:00Z`)); } catch { return d; }
  };
  const money = (lang, p) => {
    const cur = getProgram(p.country)?.currency;
    try { return cur ? new Intl.NumberFormat(lang || 'en', { style: 'currency', currency: cur, maximumFractionDigits: 0 }).format(p.pocket_money) : String(p.pocket_money); } catch { return String(p.pocket_money); }
  };
  const live = (u) => u && !u.suspended && !u.demo;
  const once = (userId, anchor, kind) => db.prepare('INSERT OR IGNORE INTO journey_reminders (user_id, anchor, kind) VALUES (?,?,?)').run(userId, anchor, kind).changes > 0;
  const sent = (userId, anchor, kind) => !!db.prepare('SELECT 1 FROM journey_reminders WHERE user_id = ? AND anchor = ? AND kind = ?').get(userId, anchor, kind);
  const admins = () => db.prepare("SELECT id FROM users WHERE role = 'admin' AND suspended = 0").all();
  const toAdmins = (english, vars, link) => { for (const a of admins()) notify(a.id, 'placement', english, vars, link); };

  /**
   * A member email in their language: the picture, a greeting, the lines, the button. lines are [english, vars] pairs
   * or plain strings already in place (a list of checklist steps). The plain text ends with the link.
   */
  const memberEmail = (u, { subject, lines, cta, link }) => {
    if (!live(u) || !u.email_verified || !u.email) return;
    const lang = u.lang || 'en';
    const tr = (x) => (Array.isArray(x) ? translate(lang, x[0], x[1] || {}) : x);
    const url = `${publicBase()}/${link}`;
    const text = [translate(lang, 'Hi {name},', { name: firstName(u) || translate(lang, 'there') }), ...lines.map(tr), `${tr(cta)}: ${url}`].join('\n\n');
    const mail = withMedia({ to: u.email, subject: tr(subject), text }, { image: IMAGE, alt: ALT, cta: { label: tr(cta), link: url }, base: publicBase(), lang });
    Promise.resolve(mailer(mail)).catch((e) => console.error('Journey email failed:', e.message));
  };
  /** In the app, by push and by email, in one go. */
  const tell = (u, { kind = 'placement', note, vars = {}, subject = null, lines, cta, link }) => {
    if (!live(u)) return;
    notify(u.id, kind, note, vars, link);
    memberEmail(u, { subject: subject || [note, vars], lines: lines || [[note, vars]], cta, link });
  };

  // ---------- agencies ----------
  /** The agencies of the two people in a placement: the family's agency and the au pair's agency, once each. */
  const agenciesOf = (p) => {
    const out = new Map();
    for (const [uid, side] of [[p.family_id, 'family'], [p.aupair_id, 'aupair']]) {
      const code = getUser(uid)?.ref_code;
      const a = code ? db.prepare("SELECT * FROM ambassadors WHERE code = ? COLLATE NOCASE AND kind = 'agency' AND active = 1 AND demo = 0").get(code) : null;
      if (a && !out.has(a.id)) out.set(a.id, { a, side });
    }
    return [...out.values()];
  };
  /** A personal note to the agency's login: in the app, and as a plain letter from Badji with the picture under it. */
  const toAgency = ({ a }, note, vars, letter) => {
    if (!a.user_id) return;
    notify(a.user_id, 'agency', note, vars, '#/agency');
    const u = getUser(a.user_id);
    if (!letter || !live(u) || !u.email) return;
    const page = `${publicBase()}/#/agency`;
    const text = [`Hello ${a.name} team,`, ...letter, `Your agency page: ${page}`, ['Best,', 'Badji', 'Co-founder & Partnerships, PairMundo'].join('\n')].join('\n\n');
    const mail = withMedia({ to: u.email, subject: translate('en', note, vars), text },
      { image: IMAGE, alt: ALT, base: publicBase(), placement: 'bottom', link: page, caption: 'Open your agency page', signature: true });
    Promise.resolve(mailer(mail)).catch((e) => console.error('Agency journey email failed:', e.message));
  };
  /** Who's who in a placement, as the agency sees it: its own member by full name, the other by first name. */
  const names = (p, side) => {
    const ap = getUser(p.aupair_id); const fam = getUser(p.family_id);
    return { aupair: side === 'aupair' ? ap?.name : shortName(ap?.name), family: side === 'family' ? fam?.name : shortName(fam?.name) };
  };
  const terms = (p) => `${nice('en', p.start_date)} to ${nice('en', p.end_date)}, ${p.weekly_hours} hours a week, ${money('en', p)} pocket money a month`;

  // ---------- steps, as they happen ----------
  const sides = (p) => ({ ap: getUser(p.aupair_id), fam: getUser(p.family_id) });
  const otherOf = (p, userId) => getUser(userId === p.aupair_id ? p.family_id : p.aupair_id);

  /** Someone asked to match: the person asked hears it by email too. */
  const requested = (r) => {
    const to = getUser(r.to_user); const from = getUser(r.from_user);
    if (!live(to) || needsPass(to)) return;
    memberEmail(to, { subject: ['{name} is interested in matching with you.', { name: shortName(from?.name) }],
      lines: [['{name} is interested in matching with you.', { name: shortName(from?.name) }], ['Look at their profile and accept if you would like to chat.']],
      cta: ['See the request'], link: '#/requests' });
  };
  /** A match: both get how it goes from here, once per pair. */
  const matched = (aId, bId) => {
    const [x, y] = aId < bId ? [aId, bId] : [bId, aId];
    for (const [me, other] of [[x, y], [y, x]]) {
      const u = getUser(me); const o = getUser(other);
      if (!live(u) || !once(me, `match:${x}-${y}`, 'guide')) continue;
      memberEmail(u, { subject: ["It's a match! {name} liked you back.", { name: shortName(o?.name) }],
        lines: [["It's a match! {name} liked you back.", { name: shortName(o?.name) }], ['Here is how it goes from here:'],
          ['1. Say hello and get to know each other in your chat.'], ['2. Meet on a video call.'],
          ['3. Agree on dates and propose a placement in the app. PairMundo checks it against the country rules.'],
          ['4. Confirm it, sign the au pair agreement together and work through your checklist.']],
        cta: ['Say hello'], link: '#/matches' });
    }
  };

  /** A placement was proposed: the other side by email (the app already told them), the agencies and the admins. */
  const proposed = (p, by) => {
    const other = otherOf(p, by.id);
    if (live(other)) {
      const lang = other.lang || 'en';
      memberEmail(other, { subject: ['{name} proposed a placement. Review and confirm it.', { name: shortName(by.name) }],
        lines: [['{name} proposed a placement: {start} to {end}, {hours} hours a week, {money} pocket money a month.',
          { name: shortName(by.name), start: nice(lang, p.start_date), end: nice(lang, p.end_date), hours: p.weekly_hours, money: money(lang, p) }],
        ['Read it, and confirm it if it suits you. If something should change, tell them in your chat first.']],
        cta: ['Review the placement'], link: `#/placements/${p.id}` });
    }
    for (const g of agenciesOf(p)) {
      const n = names(p, g.side);
      toAgency(g, 'A placement was proposed: {aupair} with {family}.', n, [
        `Good news: ${n.aupair} and ${n.family} agreed on a stay, and ${by.id === p.aupair_id ? n.aupair : n.family} just proposed it on PairMundo: ${terms(p)}.`,
        `${other ? (other.id === p.aupair_id ? n.aupair : n.family) : 'The other side'} now needs to confirm it. If you're helping your ${g.side === 'family' ? 'family' : 'au pair'} through it, this is a good moment for a quick check-in. You'll hear from me again as soon as it's confirmed.`,
      ]);
    }
    toAdmins('Placement {id} proposed: {aupair} with {family}.', { id: p.id, aupair: getUser(p.aupair_id)?.name, family: getUser(p.family_id)?.name }, `#/placements/${p.id}`);
  };

  /** Both sides confirmed: what comes next, for both; the agencies and the admins. */
  const confirmed = (p) => {
    const { ap, fam } = sides(p);
    for (const u of [ap, fam]) {
      memberEmail(u, { subject: ['Your placement is confirmed 🎉'],
        lines: [['Your placement is confirmed. Next: read and sign the au pair agreement together.'], ['Here is what comes next:'],
          ['1. Sign the au pair agreement together.'], ['2. Work through your checklist: visa, insurance and travel.'],
          ['3. Mark the placement as started on the first day of the stay.'], ['4. Leave each other a review when it ends.'],
          ["We'll remind you of each step."]],
        cta: ['Open the agreement'], link: `#/placements/${p.id}/agreement` });
    }
    for (const g of agenciesOf(p)) {
      const n = names(p, g.side);
      toAgency(g, 'Placement confirmed: {aupair} with {family}.', n, [
        `${n.aupair} and ${n.family} both confirmed their placement on PairMundo: ${terms(p)}.`,
        'Next, they sign the au pair agreement together in the app and work through the visa, insurance and travel checklist. PairMundo reminds them of each step; if your agency handles the paperwork, now is the time to get in touch with them.',
      ]);
    }
    toAdmins('Placement {id} confirmed: {aupair} with {family}.', { id: p.id, aupair: ap?.name, family: fam?.name }, `#/placements/${p.id}`);
  };

  /** The agreement changed or was signed (the app already told the other side): email them; agencies when it's done. */
  const agreement = (p, by, what) => {
    const other = otherOf(p, by.id);
    const vars = { name: shortName(by.name) };
    if (what === 'changed') memberEmail(other, { subject: ['{name} changed the au pair agreement. Read it again and sign it.', vars], lines: [['{name} changed the au pair agreement. Read it again and sign it.', vars]], cta: ['Open the agreement'], link: `#/placements/${p.id}/agreement` });
    if (what === 'signed') memberEmail(other, { subject: ['{name} signed the au pair agreement. Read it and sign it too.', vars], lines: [['{name} signed the au pair agreement. Read it and sign it too.', vars]], cta: ['Open the agreement'], link: `#/placements/${p.id}/agreement` });
    if (what === 'done') {
      for (const u of [getUser(p.aupair_id), getUser(p.family_id)]) {
        memberEmail(u, { subject: ['Your au pair agreement is signed by both of you. Next: work through your checklist.'],
          lines: [['Your au pair agreement is signed by both of you. Next: work through your checklist.'], ["We'll remind you of each step."]],
          cta: ['Open your checklist'], link: `#/placements/${p.id}` });
      }
      for (const g of agenciesOf(p)) toAgency(g, 'Au pair agreement signed: {aupair} with {family}.', names(p, g.side));
    }
  };

  /** A placement started, ended or was cancelled. */
  const status = (p, next, by) => {
    const { ap, fam } = sides(p);
    const vars = { id: p.id, aupair: ap?.name, family: fam?.name };
    if (next === 'completed') {
      for (const u of [ap, fam]) memberEmail(u, { subject: ['Your placement ended. Leave a review to help the community.'],
        lines: [['Your placement ended. Leave a review to help the community.'], ['It takes two minutes and helps the next families and au pairs choose well.']],
        cta: ['Leave a review'], link: `#/placements/${p.id}` });
    }
    if (next === 'cancelled') {
      const other = otherOf(p, by.id);
      memberEmail(other, { subject: ['Your placement was cancelled.'],
        lines: [['Your placement was cancelled.'], ['You can keep looking in Discover whenever you are ready.']], cta: ['Open Discover'], link: '#/discover' });
    }
    const note = { active: 'Placement started: {aupair} with {family}.', completed: 'Placement completed: {aupair} with {family}.', cancelled: 'Placement cancelled: {aupair} with {family}.' }[next];
    if (!note) return;
    for (const g of agenciesOf(p)) {
      const n = names(p, g.side);
      toAgency(g, note, n, next === 'cancelled' ? [
        `${n.aupair} and ${n.family} cancelled their placement on PairMundo (${terms(p)}).`,
        `If your ${g.side === 'family' ? 'family' : 'au pair'} wants help finding someone new, they're back in Discover and can match again right away. Any fee for a placement that hadn't started is taken back.`,
      ] : null);
    }
    toAdmins({ active: 'Placement {id} started: {aupair} with {family}.', completed: 'Placement {id} completed: {aupair} with {family}.', cancelled: 'Placement {id} cancelled: {aupair} with {family}.' }[next], vars, `#/placements/${p.id}`);
  };

  // ---------- reminders, every hour ----------
  /** The first of kinds (oldest first, with the days each is due after) that is due and not sent; later ones win. */
  const due = (userId, anchor, days, steps) => {
    for (let i = steps.length - 1; i >= 0; i--) {
      const [kind, after] = steps[i];
      if (days < after) continue;
      if (sent(userId, anchor, kind)) return null;
      return kind;
    }
    return null;
  };

  const sendReminders = () => {
    let n = 0;
    // Likes and match requests waiting for an answer, from the last 3 weeks: one note per person, however many wait.
    // Who liked them stays hidden here, as on the Likes screen.
    const waitingFor = new Map();
    for (const r of db.prepare("SELECT * FROM match_requests WHERE status = 'pending' AND created_at > datetime('now', '-21 days')").all()) {
      const kind = due(r.to_user, `request:${r.id}`, ageDays(r.created_at), [['d2', 2], ['d6', 6]]);
      if (kind) (waitingFor.get(r.to_user) || waitingFor.set(r.to_user, []).get(r.to_user)).push([r, kind]);
    }
    for (const [uid, list] of waitingFor) {
      const to = getUser(uid);
      if (!live(to) || needsPass(to)) continue;
      const fresh = list.filter(([r]) => live(getUser(r.from_user)));
      fresh.forEach(([r, kind]) => once(uid, `request:${r.id}`, kind));
      if (!fresh.length) continue;
      const count = db.prepare("SELECT COUNT(*) n FROM match_requests WHERE to_user = ? AND status = 'pending'").get(uid).n;
      tell(to, { kind: 'request', note: count === 1 ? 'Someone is interested in matching with you and is waiting for your answer.' : '{n} people are interested in matching with you and are waiting for your answer.',
        vars: { n: count }, cta: ['See who'], link: '#/likes' });
      n++;
    }

    // Matches from 10 to 20 days ago who have talked but not proposed a placement: suggest it, once each.
    for (const r of db.prepare(`SELECT * FROM match_requests WHERE status = 'accepted' AND responded_at <= datetime('now', '-10 days') AND responded_at > datetime('now', '-20 days')`).all()) {
      const [x, y] = r.from_user < r.to_user ? [r.from_user, r.to_user] : [r.to_user, r.from_user];
      const c = db.prepare('SELECT id FROM conversations WHERE user_a = ? AND user_b = ?').get(x, y);
      if (!c) continue;
      const talkers = db.prepare('SELECT COUNT(DISTINCT sender_id) n FROM messages WHERE conversation_id = ?').get(c.id).n;
      if (talkers < 2) continue;
      if (db.prepare('SELECT 1 FROM placements WHERE (aupair_id = ? AND family_id = ?) OR (aupair_id = ? AND family_id = ?)').get(x, y, y, x)) continue;
      for (const [me, other] of [[x, y], [y, x]]) {
        const u = getUser(me); const o = getUser(other);
        if (!live(u) || !live(o) || !once(me, `match:${x}-${y}`, 'propose')) continue;
        tell(u, { kind: 'match', note: 'Next step with {name}: when you agree on dates, propose a placement from your chat.', vars: { name: shortName(o.name) },
          lines: [['You and {name} have been talking for a while. When you have met on a video call and agree on dates, propose a placement from your chat: PairMundo checks it against the country rules and gives you both a checklist.', { name: shortName(o.name) }]],
          cta: ['Open your chat'], link: `#/messages/${c.id}` });
        n++;
      }
    }

    // Proposals waiting for the other side, from the last 30 days.
    for (const p of db.prepare("SELECT * FROM placements WHERE status = 'proposed' AND created_at > datetime('now', '-30 days')").all()) {
      const days = ageDays(p.created_at);
      const by = getUser(p.created_by);
      const waiting = !p.aupair_confirmed ? getUser(p.aupair_id) : !p.family_confirmed ? getUser(p.family_id) : null;
      if (!waiting || !live(waiting) || !live(by)) continue;
      const anchor = `placement:${p.id}`;
      const kind = due(waiting.id, anchor, days, [['proposal_d2', 2], ['proposal_d5', 5], ['proposal_d9', 9]]);
      if (kind && once(waiting.id, anchor, kind)) {
        tell(waiting, { note: '{name} is still waiting for your answer to their placement proposal.', vars: { name: shortName(by.name) },
          subject: ['Reminder: {name} is waiting for your answer', { name: shortName(by.name) }],
          lines: [['{name} is still waiting for your answer to their placement proposal.', { name: shortName(by.name) }],
            ['Confirm it if it suits you, or tell them in your chat what should change. If you no longer want it, cancel it so they know.']],
          cta: ['Review the placement'], link: `#/placements/${p.id}` });
        n++;
      }
      if (days >= 5 && once(by.id, anchor, 'proposal_waiting')) {
        tell(by, { note: 'Your placement proposal to {name} is still waiting for an answer. A quick message in your chat often helps.', vars: { name: shortName(waiting.name) },
          cta: ['Review the placement'], link: `#/placements/${p.id}` });
        for (const g of agenciesOf(p)) {
          if (!g.a.user_id || !once(g.a.user_id, anchor, 'proposal_waiting')) continue;
          const nm = names(p, g.side);
          toAgency(g, 'A placement proposal is waiting: {aupair} with {family}.', nm, [
            `The placement ${nm.aupair} and ${nm.family} talked about was proposed ${Math.floor(days)} days ago and is still waiting for ${waiting.id === p.aupair_id ? nm.aupair : nm.family} to confirm it (${terms(p)}).`,
            `A short nudge from you could help. If something is holding them back, I'm happy to help too: just reply to this email.`,
          ]);
        }
        n++;
      }
      if (days >= 9) for (const a of admins()) if (once(a.id, anchor, 'proposal_stuck')) notify(a.id, 'placement', 'Placement {id} has waited {days} days for {name} to confirm it.', { id: p.id, days: Math.floor(days), name: waiting.name }, `#/placements/${p.id}`);
    }

    // Confirmed placements whose agreement isn't signed by both, from the last 45 days.
    for (const p of db.prepare("SELECT * FROM placements WHERE status IN ('confirmed', 'active') AND coalesce(status_at, created_at) > datetime('now', '-45 days')").all()) {
      const a = db.prepare('SELECT * FROM placement_agreements WHERE placement_id = ?').get(p.id);
      const days = ageDays(p.status_at || p.created_at);
      for (const [side, uid, otherId] of [['aupair', p.aupair_id, p.family_id], ['family', p.family_id, p.aupair_id]]) {
        if (a?.[`${side}_signed_at`]) continue;
        const u = getUser(uid);
        if (!live(u)) continue;
        const kind = due(uid, `placement:${p.id}`, days, [['agreement_d3', 3], ['agreement_d7', 7]]);
        if (!kind || !once(uid, `placement:${p.id}`, kind)) continue;
        const o = getUser(otherId);
        tell(u, { note: 'Your au pair agreement with {name} still needs your signature.', vars: { name: shortName(o?.name) },
          subject: ['Reminder: sign your au pair agreement'],
          lines: [['Your au pair agreement with {name} still needs your signature.', { name: shortName(o?.name) }],
            ['It sets out the hours, days off, holiday and pocket money you agreed, so you both know where you stand. It takes a few minutes.']],
          cta: ['Open the agreement'], link: `#/placements/${p.id}/agreement` });
        n++;
      }
    }

    // Checklist steps due within a week, then overdue: one email per person listing them.
    const steps = db.prepare(`SELECT t.*, p.aupair_id, p.family_id FROM placement_tasks t JOIN placements p ON p.id = t.placement_id
      WHERE p.status IN ('confirmed', 'active') AND t.done = 0 AND t.due_date IS NOT NULL
        AND date(t.due_date) BETWEEN date('now', '-14 days') AND date('now', '+7 days') ORDER BY t.due_date, t.sort`).all();
    const byUser = new Map();
    for (const t of steps) {
      const kind = t.due_date < today() ? 'overdue' : 'soon';
      const owners = t.owner === 'both' ? [t.aupair_id, t.family_id] : [t.owner === 'aupair' ? t.aupair_id : t.family_id];
      for (const uid of owners) {
        if (sent(uid, `task:${t.id}`, kind) || (kind === 'soon' && sent(uid, `task:${t.id}`, 'overdue'))) continue;
        (byUser.get(uid) || byUser.set(uid, []).get(uid)).push({ t, kind });
      }
    }
    for (const [uid, list] of byUser) {
      const u = getUser(uid);
      if (!live(u)) continue;
      list.forEach(({ t, kind }) => once(uid, `task:${t.id}`, kind));
      const lang = u.lang || 'en';
      const late = list.some((x) => x.kind === 'overdue');
      const pid = list[0].t.placement_id;
      notify(uid, 'placement', late ? 'Some steps on your placement checklist are overdue.' : 'Some steps on your placement checklist are due this week.', {}, `#/placements/${pid}`);
      memberEmail(u, { subject: [late ? 'Some steps on your placement checklist are overdue.' : 'Some steps on your placement checklist are due this week.'],
        lines: [['These steps on your placement checklist need you soon:'],
          list.map(({ t, kind }) => `• ${translate(lang, t.title)} (${nice(lang, t.due_date)}${kind === 'overdue' ? `, ${translate(lang, 'overdue')}` : ''})`).join('\n'),
          ['Tick each one off on your placement page when it is done.']],
        cta: ['Open your checklist'], link: `#/placements/${pid}` });
      n++;
    }

    // The stay should have started: ask both to mark it started (on the start date and 5 days later).
    for (const p of db.prepare(`SELECT * FROM placements WHERE status = 'confirmed' AND date(start_date) <= date('now') AND date(start_date) > date('now', '-${LATE_DAYS} days')`).all()) {
      const days = ageDays(p.start_date);
      for (const [uid, otherId] of [[p.aupair_id, p.family_id], [p.family_id, p.aupair_id]]) {
        const u = getUser(uid);
        if (!live(u)) continue;
        const kind = due(uid, `placement:${p.id}`, days, [['start_d0', 0], ['start_d5', 5]]);
        if (!kind || !once(uid, `placement:${p.id}`, kind)) continue;
        const vars = { name: shortName(getUser(otherId)?.name), date: nice(u.lang, p.start_date) };
        tell(u, { note: 'Your placement with {name} starts on {date}. Once the stay has begun, mark it as started on the placement page.', vars,
          subject: ['Has your au pair stay started?'], cta: ['Open the placement'], link: `#/placements/${p.id}` });
        n++;
      }
    }

    // The stay should have ended: ask both to mark it completed (on the end date and 7 days later).
    for (const p of db.prepare(`SELECT * FROM placements WHERE status = 'active' AND date(end_date) <= date('now') AND date(end_date) > date('now', '-${LATE_DAYS} days')`).all()) {
      const days = ageDays(p.end_date);
      for (const [uid, otherId] of [[p.aupair_id, p.family_id], [p.family_id, p.aupair_id]]) {
        const u = getUser(uid);
        if (!live(u)) continue;
        const kind = due(uid, `placement:${p.id}`, days, [['end_d0', 0], ['end_d7', 7]]);
        if (!kind || !once(uid, `placement:${p.id}`, kind)) continue;
        const vars = { name: shortName(getUser(otherId)?.name), date: nice(u.lang, p.end_date) };
        tell(u, { note: 'Your placement with {name} ended on {date}. Mark it as completed on the placement page, then leave each other a review.', vars,
          subject: ['Did your au pair stay end?'], cta: ['Open the placement'], link: `#/placements/${p.id}` });
        n++;
      }
    }

    // Completed placements without a review from someone: 3 and 10 days after.
    for (const p of db.prepare(`SELECT * FROM placements WHERE status = 'completed' AND coalesce(status_at, end_date) > datetime('now', '-${LATE_DAYS} days')`).all()) {
      const days = ageDays(p.status_at || p.end_date);
      for (const [uid, otherId] of [[p.aupair_id, p.family_id], [p.family_id, p.aupair_id]]) {
        if (db.prepare('SELECT 1 FROM reviews WHERE placement_id = ? AND reviewer_id = ?').get(p.id, uid)) continue;
        const u = getUser(uid);
        if (!live(u)) continue;
        const kind = due(uid, `placement:${p.id}`, days, [['review_d3', 3], ['review_d10', 10]]);
        if (!kind || !once(uid, `placement:${p.id}`, kind)) continue;
        const vars = { name: shortName(getUser(otherId)?.name) };
        tell(u, { kind: 'review', note: "You haven't reviewed {name} yet. Your review helps other families and au pairs choose well.", vars,
          subject: ['Leave a review for {name}', vars], cta: ['Leave a review'], link: `#/placements/${p.id}` });
        n++;
      }
    }
    return n;
  };

  return { requested, matched, proposed, confirmed, agreement, status, sendReminders, agenciesOf };
};
