// Partner agencies and ambassadors run themselves: they sign up with everything PairMundo needs, get their code and page
// straight away, ask to join their agency's existing account instead of making a second one, accept the ambassador
// agreement with a click, set up where their rewards are paid (Stripe Connect, see payouts.js), and pay PairMundo
// (Stripe Billing, see billing.js). The admin reviews new sign-ups afterwards and can still edit or pause any.
import { AGENCY_PLAN } from './billing.js';

/** The click-through ambassador agreement. A new version means everyone accepts it again before earning more. */
export const AMBASSADOR_AGREEMENT = { version: '2026-12', url: '/ambassador-agreement' };
export const WORKS_AS = ['sending', 'host', 'both'];

/** SQL for "the partner this user runs", as the main account or an approved extra login. Takes the user id twice. */
export const PARTNER_OF = "(user_id = ? OR id IN (SELECT ambassador_id FROM partner_logins WHERE user_id = ? AND status = 'active'))";

// Webmail domains say nothing about which agency someone works for.
export const FREE_MAIL = new Set(['gmail.com', 'googlemail.com', 'yahoo.com', 'yahoo.es', 'yahoo.fr', 'yahoo.co.uk', 'hotmail.com', 'hotmail.es', 'hotmail.fr',
  'outlook.com', 'outlook.es', 'live.com', 'msn.com', 'icloud.com', 'me.com', 'aol.com', 'proton.me', 'protonmail.com', 'gmx.de', 'gmx.net', 'web.de',
  'mail.ru', 'yandex.ru', 'qq.com', '163.com', 'naver.com', 'zoho.com', 'yahoo.co.id', 'ymail.com', 'rocketmail.com', 'libero.it', 'orange.fr', 'free.fr']);
// Words most agency names share, left out when comparing names and making codes.
const GENERIC = new Set(['au', 'pair', 'pairs', 'aupair', 'aupairs', 'agency', 'agencia', 'agence', 'agentur', 'agenzia', 'the', 'and', 'international', 'intl',
  'exchange', 'service', 'services', 'ltd', 'llc', 'inc', 'gmbh', 'sl', 'sas', 'ab', 'co', 'company', 'org', 'de', 'la', 'el', 'le', 'der', 'die', 'das', 'of', 'for']);
const words = (s) => String(s || '').normalize('NFKD').replace(/[̀-ͯ]/g, '').toUpperCase().split(/[^A-Z0-9]+/).filter(Boolean);
/** "Au Pair Agency Natascha GmbH" and "Natascha" compare the same. */
export const nameKey = (s) => { const w = words(s); const rest = w.filter((x) => !GENERIC.has(x.toLowerCase())); return (rest.length ? rest : w).join('').toLowerCase(); };
export const siteHost = (url) => {
  const v = String(url || '').trim();
  if (!v) return null;
  try { return new URL(/^https?:\/\//i.test(v) ? v : `https://${v}`).hostname.replace(/^www\./, '').toLowerCase(); } catch { return null; }
};
/** A code made from a name: its main words while they fit in 12 letters ("La Viajera Inteligente" → VIAJERAINTEL is too
 *  long, so VIAJERA), with -2, -3, ... added when it's taken. */
export function suggestCode(name, taken, country = '') {
  const all = words(name);
  const main = all.filter((x) => !GENERIC.has(x.toLowerCase()));
  let base = '';
  for (const w of (main.length ? main : all)) { if ((base + w).length > 12) break; base += w; }
  if (!base) base = (main[0] || all[0] || '').slice(0, 12);
  if (base.length < 3) base = `${base}${String(country || '').toUpperCase()}PM`.slice(0, 12);
  for (let n = 1; n < 1000; n += 1) {
    const code = n === 1 ? base : `${base}-${n}`;
    if (!taken(code)) return code;
  }
  throw new Error('No free code');
}

export function mountPartners(api, { db, tx, json, wrap, requireAuth, requireRole, HttpError, str, normEmail, notify, publicBase, payouts, billing,
  referralCode, getUser, refreshPayoutAccount, AMBASSADOR_REWARDS }) {
  const bad = (msg) => new HttpError(400, msg);
  const notFound = (msg = 'Not found.') => new HttpError(404, msg);
  const admins = () => db.prepare("SELECT id FROM users WHERE role = 'admin'").all();
  const taken = (code) => !!db.prepare('SELECT 1 FROM ambassadors WHERE code = ?').get(code);
  const byId = (id) => db.prepare('SELECT * FROM ambassadors WHERE id = ?').get(Number(id));
  /** The partner a user runs (their own code, or one whose extra login they are), active or paused. */
  const partnerOf = (userId, { active = true } = {}) => db.prepare(`SELECT * FROM ambassadors WHERE ${PARTNER_OF}${active ? ' AND active = 1' : ''}
    ORDER BY user_id = ? DESC, id LIMIT 1`).get(userId, userId, userId);
  const pendingLogin = (userId) => db.prepare(`SELECT l.*, a.name agency, a.code FROM partner_logins l JOIN ambassadors a ON a.id = l.ambassador_id
    WHERE l.user_id = ? AND l.status = 'pending'`).get(userId);
  const usd = (cents) => `US$${(cents / 100).toFixed(2).replace(/\.00$/, '')}`;
  /** Whether a code's referrals earn rewards: ambassadors once they accepted the agreement, agencies when switched on. */
  const earns = (a) => !!a && ((a.kind === 'ambassador' && !!a.agreed_at) || (a.kind === 'agency' && !!a.earns_rewards));

  // ---------- sign-up ----------
  const website = (v) => {
    const s = str(v, 200);
    if (!s) return null;
    if (!siteHost(s) || !siteHost(s).includes('.')) throw bad('Enter your website like youragency.com, or leave it empty.');
    return /^https?:\/\//i.test(s) ? s : `https://${s}`;
  };
  const countries = (v) => [...new Set((Array.isArray(v) ? v : String(v ?? '').split(/[\s,]+/)).map((c) => String(c).trim().toUpperCase()).filter((c) => /^[A-Z]{2}$/.test(c)))].slice(0, 40);
  /** Checks what a new agency or ambassador entered, before their account is made, so a mistake leaves nothing behind. */
  const signupFields = (body, role, email) => {
    const invited = !!db.prepare('SELECT 1 FROM ambassadors WHERE user_id IS NULL AND invite_email = ?').get(email);
    const f = { invited, contact_name: str(body.contact_name, 120) || null, phone: str(body.phone, 40) || null, website: website(body.website), about: str(body.about, 600) || null };
    if (f.phone && !/^[+()\d\s./-]{6,40}$/.test(f.phone)) throw bad('Enter a phone number with its country code, like +34 600 000 000, or leave it empty.');
    if (invited) return f;
    if (!/^[A-Za-z]{2}$/.test(body.country || '')) throw bad('Choose your country.');
    if (role === 'agency') {
      f.join = str(body.join_code) ? db.prepare("SELECT * FROM ambassadors WHERE code = ? AND kind = 'agency' AND active = 1 AND demo = 0").get(referralCode(body.join_code)) : null;
      if (str(body.join_code) && !f.join) throw bad("That agency code isn't on PairMundo. Check it, or leave it empty to get your own code.");
      // The website asks which side they work on; an older app that doesn't is asked on the agency page instead.
      if (!f.join) {
        if (body.works_as != null && body.works_as !== '' && !WORKS_AS.includes(body.works_as)) throw bad('Choose whether you send au pairs, host families, or both.');
        f.works_as = WORKS_AS.includes(body.works_as) ? body.works_as : null;
        f.countries = countries(body.countries);
      }
    }
    // An ambassador who hasn't ticked the agreement gets their code anyway, and earns once they accept it on their page.
    f.agree = role === 'ambassador' && !!body.agree;
    if (!f.join && str(body.code)) {
      f.code = referralCode(body.code);
      if (!f.code) throw bad('A code is 3 to 24 letters, numbers or dashes, like SUNRISE.');
      if (taken(f.code)) throw new HttpError(409, 'That code is already taken. Choose another, or leave it empty and we make one for you.');
    }
    f.separate = !!body.separate;
    return f;
  };
  /** An active agency that looks like the one signing up: the same name, website, or work email domain. */
  const sameAgency = ({ name, website: site, email }) => {
    const key = nameKey(name);
    const host = siteHost(site);
    const dom = String(email || '').split('@')[1] || '';
    const work = dom && !FREE_MAIL.has(dom);
    const rows = db.prepare(`SELECT a.*, u.email owner_email FROM ambassadors a LEFT JOIN users u ON u.id = a.user_id
      WHERE a.kind = 'agency' AND a.active = 1 AND a.demo = 0 ORDER BY a.id`).all();
    return rows.find((a) => key.length >= 3 && (nameKey(a.name) === key || a.code.toLowerCase().replace(/-/g, '') === key))
      || (host && rows.find((a) => siteHost(a.website) === host))
      || (work && rows.find((a) => [a.owner_email, a.contact, a.invite_email].some((e) => String(e || '').toLowerCase().trim().endsWith(`@${dom}`))))
      || null;
  };
  /** Makes the code for a new agency or ambassador account and links it, ready to share. */
  const createCode = (user, f = {}) => {
    const code = f.code || suggestCode(user.name, taken, user.country);
    const agency = user.role === 'agency';
    const r = db.prepare(`INSERT INTO ambassadors (code, name, country, contact, contact_name, phone, user_id, kind, self_signup, reviewed_at, website,
        network_side, network_countries, network_about, agreed_at, agreement) VALUES (?,?,?,?,?,?,?,?,1,NULL,?,?,?,?,?,?)`)
      .run(code, user.name, user.country, user.email, f.contact_name ?? null, f.phone ?? null, user.id, agency ? 'agency' : 'ambassador', f.website ?? null,
        agency ? f.works_as ?? null : null, json.str(f.countries ?? []), f.about ?? null,
        !agency && f.agree ? new Date().toISOString().replace('T', ' ').slice(0, 19) : null,
        !agency && f.agree ? `Click-through ${AMBASSADOR_AGREEMENT.version}, accepted at sign-up by ${user.name}` : null);
    const a = byId(r.lastInsertRowid);
    for (const adm of admins()) {
      notify(adm.id, user.role, agency ? 'New agency signed up: {name} ({code}). Review it under Ambassadors.' : 'New ambassador signed up: {name} ({code}). Review it under Ambassadors.',
        { name: user.name, code }, `#/admin/ambassadors/${a.id}`);
    }
    return a;
  };
  /** Asks to join an existing agency's account. Its own account approves, or the admin when it has none yet. */
  const requestJoin = (user, a, why) => {
    db.prepare(`INSERT INTO partner_logins (ambassador_id, user_id, why) VALUES (?,?,?)
      ON CONFLICT(user_id) DO UPDATE SET ambassador_id = excluded.ambassador_id, status = 'pending', why = excluded.why, decided_at = NULL`).run(a.id, user.id, why);
    const vars = { name: user.name, email: user.email, agency: a.name };
    if (a.user_id) notify(a.user_id, 'agency', '{name} ({email}) asked to sign in to {agency} on PairMundo too. Approve or decline it on your agency page.', vars, '#/agency');
    for (const adm of admins()) notify(adm.id, 'agency', '{name} ({email}) asked to join {agency} as another login. Check it under Ambassadors.', vars, '#/admin/ambassadors');
  };
  /** What happens right after a new agency or ambassador account is made. f comes from signupFields. */
  const afterSignup = (user, f, partnerLinked) => {
    if (f.invited) return { status: 'invited' };
    if (user.role === 'agency') {
      const same = f.join || (!f.separate && sameAgency({ name: user.name, website: f.website, email: user.email }));
      if (same) { requestJoin(user, same, f.join ? 'typed' : 'match'); return { status: 'joining', agency: same.name, typed: !!f.join }; }
    }
    const a = createCode(user, f);
    partnerLinked(user.id, a.code);
    return { status: 'ready', code: a.code };
  };

  // ---------- the partner's own settings ----------
  /** What a partner sees about itself on its page, beyond its numbers. */
  const ownView = (a, user) => {
    const owner = a.user_id === user.id;
    const view = {
      owner,
      details: { name: a.name, country: a.country, contact_name: a.contact_name, phone: a.phone, website: a.website, works_as: a.network_side,
        countries: json.parse(a.network_countries), about: a.network_about },
      earns: earns(a),
      ...(a.kind === 'ambassador' ? { agreement: { accepted_at: a.agreed_at, current: AMBASSADOR_AGREEMENT.version, url: AMBASSADOR_AGREEMENT.url } } : {}),
      ...(earns(a) ? { rewards: AMBASSADOR_REWARDS, payouts: { enabled: !!payouts, started: !!a.stripe_account, ready: !!a.payouts_ready,
        currency: rewardCurrency(), paid: db.prepare("SELECT amount_cents, currency, amount_sent, status, created_at FROM reward_payouts WHERE ambassador_id = ? ORDER BY id DESC LIMIT 12").all(a.id) } } : {}),
    };
    if (a.kind === 'agency') {
      view.logins = db.prepare(`SELECT l.id, l.status, l.created_at, u.name, u.email FROM partner_logins l JOIN users u ON u.id = l.user_id
        WHERE l.ambassador_id = ? AND l.status IN ('pending', 'active') ORDER BY l.status = 'pending' DESC, l.id`).all(a.id);
      view.billing = planView(a);
    }
    return view;
  };
  api.put('/me/partner', requireRole('agency', 'ambassador'), wrap((req) => {
    const a = partnerOf(req.user.id);
    if (!a) throw notFound();
    const b = req.body || {};
    const f = {
      contact_name: 'contact_name' in b ? str(b.contact_name, 120) || null : a.contact_name,
      phone: 'phone' in b ? str(b.phone, 40) || null : a.phone,
      website: 'website' in b ? website(b.website) : a.website,
      country: 'country' in b ? (/^[A-Za-z]{2}$/.test(b.country || '') ? b.country.toUpperCase() : a.country) : a.country,
      network_side: 'works_as' in b ? (WORKS_AS.includes(b.works_as) ? b.works_as : null) : a.network_side,
      network_countries: 'countries' in b ? json.str(countries(b.countries)) : a.network_countries,
      network_about: 'about' in b ? str(b.about, 600) || null : a.network_about,
    };
    if (f.phone && !/^[+()\d\s./-]{6,40}$/.test(f.phone)) throw bad('Enter a phone number with its country code, like +34 600 000 000, or leave it empty.');
    if (a.kind === 'agency' && !f.network_side) throw bad('Choose whether you send au pairs, host families, or both.');
    db.prepare('UPDATE ambassadors SET contact_name = ?, phone = ?, website = ?, country = ?, network_side = ?, network_countries = ?, network_about = ? WHERE id = ?')
      .run(f.contact_name, f.phone, f.website, f.country, f.network_side, f.network_countries, f.network_about, a.id);
    return ownView(byId(a.id), req.user);
  }));
  // The ambassador agreement, accepted with a click and their full name. Rewards count from then on.
  api.post('/me/partner/agree', requireRole('ambassador'), wrap((req) => {
    const a = partnerOf(req.user.id);
    if (!a || a.kind !== 'ambassador') throw notFound();
    const name = str(req.body?.name, 120);
    if (!req.body?.agree || !name || name.length < 3) throw bad('Type your full name and tick the box to accept the agreement.');
    db.prepare("UPDATE ambassadors SET agreed_at = datetime('now'), agreement = ? WHERE id = ?")
      .run(`Click-through ${AMBASSADOR_AGREEMENT.version}, accepted by ${name}`, a.id);
    return ownView(byId(a.id), req.user);
  }));
  // Someone whose sign-up looked like an agency already on PairMundo, but it's a different agency: their own code.
  api.post('/me/partner/separate', requireRole('agency'), wrap((req) => {
    const p = pendingLogin(req.user.id);
    if (!p || partnerOf(req.user.id, { active: false })) throw bad('Your account already has a code.');
    const works = WORKS_AS.includes(req.body?.works_as) ? req.body.works_as : null;
    if (!works) throw bad('Choose whether you send au pairs, host families, or both.');
    db.prepare("UPDATE partner_logins SET status = 'declined', decided_at = datetime('now') WHERE id = ?").run(p.id);
    const user = getUser(req.user.id);
    const a = createCode(user, { works_as: works, website: website(req.body?.website) });
    partnerLinkedRef.fn?.(user.id, a.code);
    return { code: a.code };
  }));
  /** Approves or declines a login request. Approving one for an agency with no account of its own makes it the main one. */
  const decideLogin = (l, approve) => {
    const a = byId(l.ambassador_id);
    if (approve) {
      tx(db, () => {
        if (!a.user_id) {
          db.prepare('UPDATE ambassadors SET user_id = ?, invite_email = NULL WHERE id = ?').run(l.user_id, a.id);
          db.prepare('DELETE FROM partner_logins WHERE id = ?').run(l.id);
        } else db.prepare("UPDATE partner_logins SET status = 'active', decided_at = datetime('now') WHERE id = ?").run(l.id);
      });
      notify(l.user_id, 'agency', 'You can now sign in to {agency} on PairMundo. Your agency code is {code}.', { agency: a.name, code: a.code }, '#/agency');
    } else {
      db.prepare("UPDATE partner_logins SET status = 'declined', decided_at = datetime('now') WHERE id = ?").run(l.id);
      notify(l.user_id, 'agency', "{agency} didn't approve your login. If you're a different agency, get your own code on your agency page.", { agency: a.name }, '#/agency');
    }
  };
  api.post('/me/partner/logins/:id', requireRole('agency'), wrap((req) => {
    const a = partnerOf(req.user.id);
    const l = a && db.prepare('SELECT * FROM partner_logins WHERE id = ? AND ambassador_id = ?').get(Number(req.params.id), a.id);
    if (!l) throw notFound();
    if (a.user_id !== req.user.id) throw new HttpError(403, "Only your agency's main account can do this.");
    const d = req.body?.decision;
    if (d === 'remove') { if (l.status !== 'active') throw bad('That login is not active.'); db.prepare('DELETE FROM partner_logins WHERE id = ?').run(l.id); }
    else if (l.status !== 'pending') throw bad('That request was already answered.');
    else if (['approve', 'decline'].includes(d)) decideLogin(l, d === 'approve');
    else throw bad('Approve or decline it.');
    return ownView(byId(a.id), req.user);
  }));

  // ---------- reward payouts ----------
  // Rewards are counted in US cents. They go out in REWARD_PAYOUT_CURRENCY (default usd); for another currency,
  // REWARD_USD_RATE says how much of it one US dollar is (e.g. 10.5 for kronor), so the balance can stay local.
  const rewardCurrency = () => (process.env.REWARD_PAYOUT_CURRENCY || 'usd').toLowerCase();
  const rewardRate = () => (rewardCurrency() === 'usd' ? 1 : Number(process.env.REWARD_USD_RATE) || 0);
  const money = (amount, cur) => (cur === 'usd' ? usd(amount) : `${(amount / 100).toFixed(2).replace(/\.00$/, '')} ${cur.toUpperCase()}`);
  /** Sends an ambassador (or an agency that earns) their rewards: last month's and before, or everything with all.
   *  Returns the payout, or null when nothing is owed or they can't be paid yet. */
  const payRewards = async (amb, { all = false, notifyFailure = true } = {}) => {
    const a = byId(amb.id);
    if (!payouts || !earns(a) || !a.stripe_account || !a.payouts_ready) return null;
    const cur = rewardCurrency();
    if (!rewardRate()) throw bad('Set REWARD_USD_RATE on the server to pay rewards in another currency than US dollars.');
    const when = all ? '' : " AND created_at < datetime('now', 'start of month')";
    const stuck = db.prepare("SELECT id, amount_sent amount FROM reward_payouts WHERE ambassador_id = ? AND status = 'sending' AND created_at < datetime('now', '-15 minutes') ORDER BY id LIMIT 1").get(a.id);
    const p = stuck || tx(db, () => {
      const owed = db.prepare(`SELECT COALESCE(SUM(amount_cents), 0) n FROM referral_rewards WHERE ambassador_id = ? AND paid_at IS NULL AND payout_id IS NULL${when}`).get(a.id).n;
      if (owed <= 0) return null;
      const sent = Math.round(owed * rewardRate());
      const id = Number(db.prepare('INSERT INTO reward_payouts (ambassador_id, amount_cents, currency, amount_sent) VALUES (?,?,?,?)').run(a.id, owed, cur, sent).lastInsertRowid);
      db.prepare(`UPDATE referral_rewards SET payout_id = ? WHERE ambassador_id = ? AND paid_at IS NULL AND payout_id IS NULL${when}`).run(id, a.id);
      return { id, amount: sent };
    });
    if (!p) return null;
    const curOf = db.prepare('SELECT currency FROM reward_payouts WHERE id = ?').get(p.id).currency;
    try {
      const transferId = await payouts.transfer({ accountId: a.stripe_account, amount: p.amount, currency: curOf, key: `reward-payout-${p.id}`,
        description: `PairMundo referral rewards (${a.code})`, metadata: { ambassador_id: String(a.id), reward_payout_id: String(p.id) } });
      tx(db, () => {
        db.prepare("UPDATE reward_payouts SET status = 'paid', transfer_id = ? WHERE id = ?").run(transferId, p.id);
        db.prepare("UPDATE referral_rewards SET paid_at = datetime('now') WHERE payout_id = ?").run(p.id);
      });
      if (a.user_id) notify(a.user_id, a.kind === 'agency' ? 'agency' : 'ambassador', 'PairMundo paid you {amount} in referral rewards. Thank you!', { amount: money(p.amount, curOf) }, a.kind === 'agency' ? '#/agency' : '#/ambassador');
      return { id: p.id, status: 'paid', amount: p.amount, currency: curOf };
    } catch (e) {
      console.error(`Reward payout ${p.id} failed:`, e.message);
      tx(db, () => {
        db.prepare("UPDATE reward_payouts SET status = 'failed', error = ? WHERE id = ?").run(String(e.message).slice(0, 500), p.id);
        db.prepare('UPDATE referral_rewards SET payout_id = NULL WHERE payout_id = ?').run(p.id);
      });
      if (notifyFailure) {
        for (const adm of admins()) notify(adm.id, 'ambassador', "Couldn't pay {name} {amount} automatically: {error}", { name: a.name, amount: money(p.amount, curOf), error: String(e.message).slice(0, 200) }, `#/admin/ambassadors/${a.id}`);
      }
      return { id: p.id, status: 'failed', amount: p.amount, currency: curOf, error: e.message };
    }
  };
  /** Hourly: everyone who earns and has a ready payout account gets last month's rewards (and before). */
  const sendRewardPayouts = async () => {
    if (!payouts) return;
    for (const a of db.prepare("SELECT * FROM ambassadors WHERE active = 1 AND stripe_account IS NOT NULL AND kind IN ('ambassador', 'agency')").all()) {
      if (!earns(a)) continue;
      if (!a.payouts_ready && !(await refreshPayoutAccount(a))) continue;
      const failedToday = db.prepare("SELECT 1 FROM reward_payouts WHERE ambassador_id = ? AND status = 'failed' AND created_at >= datetime('now', '-1 day')").get(a.id);
      await payRewards(a, { notifyFailure: !failedToday }).catch((e) => console.error('Reward payout failed:', e.message));
    }
  };
  /** The partner whose payout account this user sets up: a flyer distributor, or a code that earns. Main account only. */
  const payee = (user) => {
    const a = partnerOf(user.id);
    if (!a || !(a.kind === 'distributor' || earns(a))) throw notFound();
    if (a.user_id !== user.id) throw new HttpError(403, "Only your agency's main account can set up payouts.");
    return a;
  };

  // ---------- what agencies pay ----------
  // Sending agencies (Works as: sending) list for free and pay AGENCY_PLAN.sending_match for each of their au pairs
  // placed. Host agencies (host or both, or any agency with a Closed Loop) pay AGENCY_PLAN a month after their free
  // months, which covers their families' Family Pass, plus per_start for each au pair placed with one of their families.
  // A fee is due once both sides confirm the placement in the app, and goes away if it's cancelled before the stay starts.
  const loopOn = (a) => !!a.closed_network || (!!a.covers_pass && !!a.mask_contacts);
  /** 'sending', 'host' (host families, both ways, or a Closed Loop), or null while the agency hasn't said. */
  const sideOf = (a) => (loopOn(a) || ['host', 'both'].includes(a.network_side) ? 'host' : a.network_side === 'sending' ? 'sending' : null);
  const PAYING = ['active', 'trialing', 'past_due'];
  const today = () => new Date().toISOString().slice(0, 10);
  const founding = (a) => String(a.created_at).slice(0, 10) <= (process.env.AGENCY_FOUNDING_UNTIL || '2026-12-31');
  const inPilot = (a) => !!a.pilot_until && a.pilot_until >= today();
  /** When the free months end if the agency starts its plan now: its pilot, or free_months from today if it never had
   *  a pilot or a plan. Null: no free months left. */
  const freeUntil = (a) => {
    if (inPilot(a)) return a.pilot_until;
    if (a.pilot_until || a.plan_subscription) return null;
    const d = new Date();
    d.setUTCMonth(d.getUTCMonth() + AGENCY_PLAN.free_months);
    return d.toISOString().slice(0, 10);
  };
  const chargesOf = (a) => db.prepare('SELECT amount_cents, currency, description, status, created_at FROM agency_charges WHERE ambassador_id = ? ORDER BY id DESC LIMIT 50').all(a.id);
  const planView = (a) => {
    const side = sideOf(a);
    if (!side) return { needed: false };
    if (side === 'sending') return { needed: false, side, enabled: !!billing, plan: AGENCY_PLAN, charges: chargesOf(a), card: !!a.card_saved, can_manage: !!a.stripe_customer,
      waiting: chargesOf(a).filter((c) => ['pending', 'failed'].includes(c.status)).length };
    return { needed: true, side, enabled: !!billing, status: a.plan_status || null, subscribed: PAYING.includes(a.plan_status), pilot_until: a.pilot_until || null,
      in_pilot: inPilot(a), free_until: freeUntil(a), founding: founding(a), plan: AGENCY_PLAN, charges: chargesOf(a), can_manage: !!a.stripe_customer,
      waiting: chargesOf(a).filter((c) => ['pending', 'failed'].includes(c.status)).length };
  };
  const mainAgency = (user) => {
    const a = partnerOf(user.id);
    if (!a || a.kind !== 'agency') throw notFound();
    if (a.user_id !== user.id) throw new HttpError(403, "Only your agency's main account can manage billing.");
    if (!billing) throw new HttpError(503, 'Card payments for agencies are coming soon. PairMundo will send you an invoice meanwhile.');
    return a;
  };
  /** The agency's Stripe customer, made the first time it's needed. */
  const customerOf = async (a) => {
    if (a.stripe_customer) return a.stripe_customer;
    const email = (a.user_id && getUser(a.user_id)?.email) || a.contact || a.invite_email;
    const customer = await billing.customer({ email, name: a.name, ambassadorId: a.id });
    db.prepare('UPDATE ambassadors SET stripe_customer = ? WHERE id = ?').run(customer, a.id);
    return customer;
  };
  api.post('/me/agency/billing', requireRole('agency'), wrap(async (req) => {
    const a = mainAgency(req.user);
    if (sideOf(a) !== 'host') throw bad("Agencies that only send au pairs have no monthly plan. You pay only when one of your au pairs is placed.");
    if (PAYING.includes(a.plan_status)) throw bad('Your plan is already set up. Use Manage billing to change it.');
    const customer = await customerOf(a);
    const s = await billing.subscribe({ customer, agencyName: a.name, ambassadorId: a.id, founding: founding(a), trialEnd: freeUntil(a),
      successUrl: `${publicBase()}/#/agency?billing={CHECKOUT_SESSION_ID}`, cancelUrl: `${publicBase()}/#/agency` });
    return { url: s.url };
  }));
  /** Records a subscription Stripe confirmed, and bills any fees that waited for it. */
  const planStarted = async (a, { subscription, customer }) => {
    const status = subscription ? await billing.status(subscription).catch(() => 'active') : 'active';
    db.prepare('UPDATE ambassadors SET plan_subscription = ?, plan_status = ?, stripe_customer = COALESCE(?, stripe_customer) WHERE id = ?').run(subscription, status, customer, a.id);
    await billPending(byId(a.id));
  };
  // Back from Stripe's page: check it in case the webhook hasn't arrived.
  api.post('/me/agency/billing/:session', requireRole('agency'), wrap(async (req) => {
    const a = mainAgency(req.user);
    const r = await billing.checkoutResult(req.params.session).catch(() => null);
    if (!r || r.ambassadorId !== a.id) throw notFound();
    if (a.plan_subscription !== r.subscription) await planStarted(a, r);
    return ownView(byId(a.id), req.user);
  }));
  api.post('/me/agency/billing-portal', requireRole('agency'), wrap(async (req) => {
    const a = mainAgency(req.user);
    if (!a.stripe_customer) throw bad('Set up your plan first.');
    return { url: await billing.portal(a.stripe_customer, `${publicBase()}/#/agency`) };
  }));
  /** Charges fees that are waiting to the agency's saved card, then unlocks contact details on placements that are
   *  paid. Without a card, the fee waits and the agency is asked to add one. */
  const billPending = async (a) => {
    if (!billing) return;
    const waiting = db.prepare("SELECT * FROM agency_charges WHERE ambassador_id = ? AND status IN ('pending', 'failed')").all(a.id);
    if (!waiting.length) return;
    let card = false;
    try { card = !!a.stripe_customer && await billing.hasCard(a.stripe_customer, PAYING.includes(a.plan_status) ? a.plan_subscription : null); } catch { card = false; }
    if (card && !a.card_saved) db.prepare('UPDATE ambassadors SET card_saved = 1 WHERE id = ?').run(a.id);
    for (const c of waiting) {
      if (!card) {
        db.prepare("UPDATE agency_charges SET status = 'pending', error = 'Waiting for a card' WHERE id = ?").run(c.id);
        continue;
      }
      try {
        const inv = await billing.chargeNow({ customer: a.stripe_customer, amount: c.amount_cents, currency: c.currency, description: c.description, metadata: { agency_charge_id: String(c.id) } });
        db.prepare("UPDATE agency_charges SET status = 'paid', invoice_item = ?, error = NULL WHERE id = ?").run(inv, c.id);
        // The agency hears what it paid for, as it happens (Badji, 8 Dec 2026: no silent charges).
        if (a.user_id) notify(a.user_id, 'agency', 'We charged {amount} to your card for a confirmed placement: {what}.', { amount: `${(c.amount_cents / 100).toFixed(2)} ${String(c.currency).toUpperCase()}`, what: c.description }, '#/agency');
      } catch (e) {
        db.prepare("UPDATE agency_charges SET status = 'failed', error = ? WHERE id = ?").run(String(e.message).slice(0, 300), c.id);
      }
    }
    const left = db.prepare("SELECT COUNT(*) n FROM agency_charges WHERE ambassador_id = ? AND status IN ('pending', 'failed')").get(a.id).n;
    if (left && a.user_id) {
      notify(a.user_id, 'agency', card ? "Your card was declined for a placement fee. Update it under Manage billing so the family and au pair can share contact details."
        : 'A placement with your agency was just confirmed. Add a card on your agency page so the family and au pair can share contact details. You pay only for confirmed placements.', {}, '#/agency');
    }
    for (const c of waiting) if (c.placement_id) releaseIfPaid(c.placement_id);
  };
  /** Unlocks contact details on a held placement once none of its fees are waiting. */
  const releaseIfPaid = (placementId) => {
    const p = db.prepare('SELECT * FROM placements WHERE id = ?').get(placementId);
    if (!p?.fee_hold) return;
    if (db.prepare("SELECT 1 FROM agency_charges WHERE placement_id = ? AND status IN ('pending', 'failed')").get(p.id)) return;
    db.prepare('UPDATE placements SET fee_hold = 0 WHERE id = ?').run(p.id);
    for (const uid of [p.aupair_id, p.family_id]) notify(uid, 'placement', 'Contact details are now unlocked for your placement. You can share phone numbers and emails in your chat.', {}, `#/placements/${p.id}`);
  };
  const agencyByCode = (code) => (code ? db.prepare("SELECT * FROM ambassadors WHERE code = ? AND kind = 'agency' AND active = 1 AND demo = 0").get(code) : null);
  const firstName = (u) => u?.name?.split(/\s+/)[0] || 'au pair';
  /** The fees a placement brings, as [agency, amount] pairs:
   *  - the family's host agency, if it has a plan or a Closed Loop and its free months are over: per_start;
   *  - the au pair's sending agency: sending_match. */
  const feesFor = (p) => {
    const fam = getUser(p.family_id);
    const au = getUser(p.aupair_id);
    const out = [];
    const host = agencyByCode(fam?.ref_code);
    if (host && sideOf(host) === 'host' && (loopOn(host) || PAYING.includes(host.plan_status)) && !inPilot(host) && host.plan_status !== 'trialing') out.push([host, AGENCY_PLAN.per_start]);
    const sender = agencyByCode(au?.ref_code);
    if (sender && sideOf(sender) === 'sending') out.push([sender, AGENCY_PLAN.sending_match]);
    return out;
  };
  /** Whether confirming this placement waits for an agency fee before contact details unlock (only with card billing on). */
  const holdsContacts = (p) => !!billing && feesFor(p).length > 0;
  /** A placement was confirmed by both sides (or its stay started): each fee it brings is recorded once and charged. */
  const placementFees = async (p) => {
    const fam = getUser(p.family_id);
    const au = getUser(p.aupair_id);
    const add = db.prepare('INSERT OR IGNORE INTO agency_charges (ambassador_id, placement_id, amount_cents, currency, description) VALUES (?,?,?,?,?)');
    const what = `${firstName(au)} with ${fam?.name || 'a family'} (placement ${p.id})`;
    for (const [a, amount] of feesFor(p)) {
      add.run(a.id, p.id, amount, AGENCY_PLAN.currency, `Au pair placed: ${what}`);
      await billPending(byId(a.id));
    }
    releaseIfPaid(p.id);
  };
  // A sending agency saves its card on Stripe's page; nothing is charged until a placement is confirmed.
  api.post('/me/agency/card', requireRole('agency'), wrap(async (req) => {
    const a = mainAgency(req.user);
    const customer = await customerOf(a);
    const s = await billing.setupCard({ customer, ambassadorId: a.id, successUrl: `${publicBase()}/#/agency?card={CHECKOUT_SESSION_ID}`, cancelUrl: `${publicBase()}/#/agency` });
    return { url: s.url };
  }));
  const cardSaved = async (a) => {
    db.prepare('UPDATE ambassadors SET card_saved = 1 WHERE id = ?').run(a.id);
    await billPending(byId(a.id));
  };
  api.post('/me/agency/card/:session', requireRole('agency'), wrap(async (req) => {
    const a = mainAgency(req.user);
    const r = await billing.saveCard(req.params.session).catch(() => null);
    if (!r || r.ambassadorId !== a.id) throw notFound();
    await cardSaved(a);
    return ownView(byId(a.id), req.user);
  }));
  /** A confirmed placement was cancelled before the stay started: its fees go away, and paid ones are refunded. */
  const placementCancelled = async (p) => {
    db.prepare('UPDATE placements SET fee_hold = 0 WHERE id = ?').run(p.id);
    for (const c of db.prepare("SELECT * FROM agency_charges WHERE placement_id = ? AND status != 'waived'").all(p.id)) {
      try {
        if (billing && c.invoice_item && ['billed', 'paid'].includes(c.status)) {
          if (c.status === 'paid') await billing.refundInvoice(c.invoice_item);
          else if (c.invoice_item.startsWith('in_')) await billing.voidInvoice(c.invoice_item);
          else await billing.uncharge(c.invoice_item);
        }
        db.prepare("UPDATE agency_charges SET status = 'waived', error = NULL WHERE id = ?").run(c.id);
      } catch (e) {
        db.prepare('UPDATE agency_charges SET error = ? WHERE id = ?').run(`Placement cancelled, but Stripe said: ${String(e.message).slice(0, 250)}. Refund it in Stripe.`, c.id);
        for (const adm of admins()) notify(adm.id, 'agency', 'A placement was cancelled before it started, but its agency fee could not be taken back in Stripe. Refund it there.', {}, `#/admin/ambassadors/${c.ambassador_id}`);
      }
    }
  };
  /** Whether an agency's families get the Family Pass from it: switched on by PairMundo, or included in its paid plan. */
  const coversPass = (a) => !!a && (!!a.covers_pass || (sideOf(a) === 'host' && PAYING.includes(a.plan_status)));
  /** Stripe's events about agency plans. */
  const stripeEvent = async (event) => {
    const s = event.data?.object;
    if (!s) return;
    if (event.type === 'checkout.session.completed' && s.metadata?.product === 'agency_card') {
      const r = await billing.saveCard(s.id).catch(() => null);
      const a = r && byId(r.ambassadorId);
      if (a) await cardSaved(a);
    }
    if (event.type === 'checkout.session.completed' && s.metadata?.product === 'agency_plan') {
      const a = byId(s.metadata.ambassador_id);
      if (a) await planStarted(a, { subscription: s.subscription, customer: s.customer });
    }
    if (['customer.subscription.updated', 'customer.subscription.deleted'].includes(event.type) && s.id) {
      const a = db.prepare('SELECT * FROM ambassadors WHERE plan_subscription = ?').get(s.id);
      if (a) {
        db.prepare('UPDATE ambassadors SET plan_status = ? WHERE id = ?').run(event.type.endsWith('deleted') ? 'canceled' : s.status, a.id);
        if (s.status === 'past_due' && a.plan_status !== 'past_due') {
          if (a.user_id) notify(a.user_id, 'agency', "Your PairMundo payment didn't go through. Update your card under Manage billing.", {}, '#/agency');
          for (const adm of admins()) notify(adm.id, 'agency', "{agency}'s monthly plan payment didn't go through.", { agency: a.name }, `#/admin/ambassadors/${a.id}`);
        }
      }
    }
  };

  // ---------- admin ----------
  /** Agency and ambassador accounts without a code (from before sign-up made one), with what to do with each. */
  const waitingAccounts = () => db.prepare(`SELECT id, role, name, email, country, created_at FROM users WHERE role IN ('agency', 'ambassador')
      AND id NOT IN (SELECT user_id FROM ambassadors WHERE user_id IS NOT NULL) AND id NOT IN (SELECT user_id FROM partner_logins WHERE status = 'active')
      ORDER BY created_at DESC`).all().map((u) => {
    const pending = pendingLogin(u.id);
    const same = u.role === 'agency' && !pending ? sameAgency({ name: u.name, email: u.email }) : null;
    return { ...u, pending_join: pending ? { id: pending.id, agency: pending.agency, code: pending.code } : null,
      suggestion: pending ? 'waiting' : same ? { join: same.id, agency: same.name, code: same.code } : 'code',
      new_code: suggestCode(u.name, taken, u.country) };
  });
  /** Gives a waiting account its own code, or asks to join it to an agency (approved at once when the admin does it). */
  const settleAccount = (u, action, ambassadorId, partnerLinked) => {
    if (partnerOf(u.id, { active: false })) throw bad('That account already has a code.');
    if (action === 'join') {
      const a = db.prepare("SELECT * FROM ambassadors WHERE id = ? AND kind = ?").get(Number(ambassadorId), u.role === 'agency' ? 'agency' : 'ambassador');
      if (!a) throw bad('Choose the agency to add them to.');
      requestJoinQuiet(u, a);
      const l = db.prepare('SELECT * FROM partner_logins WHERE user_id = ?').get(u.id);
      decideLogin(l, true);
      return { joined: a.code };
    }
    db.prepare("UPDATE partner_logins SET status = 'declined', decided_at = datetime('now') WHERE user_id = ? AND status = 'pending'").run(u.id);
    const a = createCode(u);
    // The admin made it, so it's reviewed; an ambassador still accepts the agreement on their page before earning.
    db.prepare("UPDATE ambassadors SET reviewed_at = datetime('now') WHERE id = ?").run(a.id);
    partnerLinked(u.id, a.code);
    return { code: a.code };
  };
  const requestJoinQuiet = (u, a) => db.prepare(`INSERT INTO partner_logins (ambassador_id, user_id, why) VALUES (?,?,'admin')
    ON CONFLICT(user_id) DO UPDATE SET ambassador_id = excluded.ambassador_id, status = 'pending', why = 'admin', decided_at = NULL`).run(a.id, u.id);
  const partnerLinkedRef = { fn: null };
  api.post('/admin/partner-accounts/:id', requireRole('admin'), wrap((req) => {
    const u = getUser(req.params.id);
    if (!u || !['agency', 'ambassador'].includes(u.role)) throw notFound();
    return settleAccount(u, req.body?.action === 'join' ? 'join' : 'code', req.body?.ambassador_id, partnerLinkedRef.fn);
  }));
  // Every waiting account at once, as suggested: agencies that look like one already on PairMundo join it, the rest get a code.
  // The outreach agent runs this too, every morning.
  const settleAllSuggested = () => {
    const done = [];
    for (const w of waitingAccounts()) {
      if (w.suggestion === 'waiting') continue;
      const out = settleAccount(getUser(w.id), w.suggestion === 'code' ? 'code' : 'join', w.suggestion?.join, partnerLinkedRef.fn);
      done.push({ name: w.name, email: w.email, ...out });
    }
    return done;
  };
  api.post('/admin/partner-accounts', requireRole('admin'), wrap(() => ({ done: settleAllSuggested() })));
  api.post('/admin/partner-logins/:id', requireRole('admin'), wrap((req) => {
    const l = db.prepare('SELECT * FROM partner_logins WHERE id = ?').get(Number(req.params.id));
    if (!l) throw notFound();
    const d = req.body?.decision;
    if (d === 'remove') db.prepare('DELETE FROM partner_logins WHERE id = ?').run(l.id);
    else if (l.status !== 'pending') throw bad('That request was already answered.');
    else if (['approve', 'decline'].includes(d)) decideLogin(l, d === 'approve');
    else throw bad('Approve or decline it.');
    return { ok: true };
  }));
  api.post('/admin/ambassadors/:id/reviewed', requireRole('admin'), wrap((req) => {
    const a = byId(req.params.id);
    if (!a) throw notFound();
    db.prepare("UPDATE ambassadors SET reviewed_at = datetime('now') WHERE id = ?").run(a.id);
    return { ok: true };
  }));
  api.post('/admin/ambassadors/:id/reward-payout', requireRole('admin'), wrap(async (req) => {
    const a = byId(req.params.id);
    if (!a) throw notFound();
    if (!payouts) throw bad('Automatic payouts are off. Set PARTNER_PAYOUTS=stripe on the server (see DEPLOY.md).');
    if (!earns(a)) throw bad("This code doesn't earn rewards.");
    if (!a.stripe_account) throw bad("They haven't set up their payout account yet. They do it from their page.");
    if (!(await refreshPayoutAccount(a))) throw bad("Their payout account isn't ready yet: Stripe is still waiting for their details.");
    const payout = await payRewards(a, { all: true });
    if (!payout) throw bad('Nothing is owed to them right now.');
    return { payout };
  }));
  api.post('/admin/agency-charges/:id/waive', requireRole('admin'), wrap((req) => {
    const c = db.prepare('SELECT * FROM agency_charges WHERE id = ?').get(Number(req.params.id));
    if (!c) throw notFound();
    if (['billed', 'paid'].includes(c.status)) throw bad('That fee is already with Stripe. Refund or remove it in Stripe instead.');
    db.prepare("UPDATE agency_charges SET status = 'waived' WHERE id = ?").run(c.id);
    if (c.placement_id) releaseIfPaid(c.placement_id);
    return { ok: true };
  }));
  /** The extra the admin sees on one agency or ambassador. */
  const adminView = (a) => ({
    earns: earns(a), self_signup: !!a.self_signup, reviewed_at: a.reviewed_at,
    logins: db.prepare(`SELECT l.id, l.status, l.why, l.created_at, u.name, u.email FROM partner_logins l JOIN users u ON u.id = l.user_id
      WHERE l.ambassador_id = ? AND l.status IN ('pending', 'active') ORDER BY l.id`).all(a.id),
    reward_payouts: db.prepare('SELECT * FROM reward_payouts WHERE ambassador_id = ? ORDER BY id DESC LIMIT 50').all(a.id),
    ...(a.kind === 'agency' ? { billing: { ...planView(a), customer: a.stripe_customer, subscription: a.plan_subscription },
      charges: db.prepare('SELECT * FROM agency_charges WHERE ambassador_id = ? ORDER BY id DESC LIMIT 100').all(a.id) } : {}),
  });
  const pendingLogins = () => db.prepare(`SELECT l.id, l.why, l.created_at, u.name, u.email, a.id ambassador_id, a.name agency, a.code, a.user_id IS NOT NULL has_owner
    FROM partner_logins l JOIN users u ON u.id = l.user_id JOIN ambassadors a ON a.id = l.ambassador_id WHERE l.status = 'pending' ORDER BY l.created_at`).all();

  /** When the admin links an account to a code by hand, the code it made itself at sign-up goes, as long as nobody
   *  used it yet. A code people already joined with stays, and the admin is told. */
  const releaseAutoCode = (userId) => {
    const own = db.prepare('SELECT * FROM ambassadors WHERE user_id = ? AND self_signup = 1').get(userId);
    if (!own) return;
    const used = db.prepare('SELECT 1 FROM users WHERE ref_code = ?').get(own.code) || db.prepare('SELECT 1 FROM waitlist WHERE ref_code = ?').get(own.code)
      || db.prepare('SELECT 1 FROM referral_rewards WHERE ambassador_id = ?').get(own.id);
    if (used) throw bad(`That account already has its own code ${own.code}, and people joined with it. Edit that code instead.`);
    db.prepare('DELETE FROM ambassadors WHERE id = ?').run(own.id);
  };

  return { partnerOf, pendingLogin, releaseAutoCode, signupFields, afterSignup, ownView, earns, payRewards, sendRewardPayouts, payee, placementFees, placementCancelled, holdsContacts, coversPass, stripeEvent,
    waitingAccounts, settleAllSuggested, adminView, pendingLogins, setPartnerLinked: (fn) => { partnerLinkedRef.fn = fn; } };
}
