// Meta's Marketing API for Nova's ads: boost one of PairMundo's own Page posts, read what it cost and brought, and
// stop it. social-agent.js decides what to boost and keeps the monthly cap; this file only talks to Meta.
//
//   META_AD_ACCOUNT_ID  the ad account, like act_1234567890 (Business settings → Accounts → Ad accounts)
//   META_ADS_TOKEN      a system user token from Business settings → Users → System users, with ads_management,
//                       ads_read, pages_read_engagement and pages_show_list, and the ad account and Page assigned to it
//
// Without both, createAds() returns null and Nova runs no ads.
import { MetaError } from './social-meta.js';

export function createAds({ adAccountId = process.env.META_AD_ACCOUNT_ID, token = process.env.META_ADS_TOKEN, pageId = process.env.META_PAGE_ID,
  igUserId = process.env.META_IG_USER_ID, version = process.env.META_GRAPH_VERSION || 'v25.0', fetchImpl = (...a) => fetch(...a) } = {}) {
  if (!adAccountId || !token || !pageId) return null;
  const act = String(adAccountId).startsWith('act_') ? String(adAccountId) : `act_${adAccountId}`;
  const base = `https://graph.facebook.com/${version}`;
  const call = async (method, path, params = {}) => {
    const body = new URLSearchParams({ ...Object.fromEntries(Object.entries(params).filter(([, v]) => v != null)
      .map(([k, v]) => [k, typeof v === 'object' ? JSON.stringify(v) : String(v)])), access_token: token });
    const res = method === 'GET' ? await fetchImpl(`${base}/${path}?${body}`) : await fetchImpl(`${base}/${path}`, { method, body, headers: { 'Content-Type': 'application/x-www-form-urlencoded' } });
    let data = null;
    try { data = await res.json(); } catch { /* not JSON */ }
    if (!res.ok || data?.error) {
      const e = data?.error || {};
      throw new MetaError(e.error_user_msg || e.message || `Meta answered ${res.status}`, { code: e.code ?? null, status: res.status });
    }
    return data;
  };
  const clicksOf = (actions = []) => Number((actions.find((a) => a.action_type === 'link_click') || {}).value || 0);

  return {
    adAccountId: act,
    /** The ad account's name, currency and whether it can spend (account_status 1 = active). */
    async account() {
      const r = await call('GET', act, { fields: 'name,currency,account_status' });
      return { name: r.name || act, currency: r.currency || 'SEK', active: r.account_status === 1 };
    },
    /**
     * Boosts a published Page post: a traffic campaign, one ad set with a daily budget and an end time (so it stops by
     * itself even if PairMundo is down), and one ad using the post as it is. Ads that promote au pair positions are
     * declared as Employment ads, as Meta requires: then age, gender and narrow locations can't be targeted.
     */
    /**
     * Turns the audience Nova described in words into Meta's targeting: cities and regions, languages and interests are
     * looked up by name (Meta retires interests now and then, so they're always searched fresh). Unknown names are left out.
     */
    async resolveTargeting({ countries = [], cities = [], languages = [], interests = [] }) {
      const out = { countries: [], cities: [], locales: [], interests: [], dropped: [] };
      const search = async (params) => { try { return (await call('GET', 'search', params)).data || []; } catch { return []; } };
      for (const c of cities.slice(0, 10)) {
        const [city, cc] = String(c).split(',').map((x) => x.trim());
        const hit = (await search({ type: 'adgeolocation', location_types: ['city'], q: city, ...(cc ? { country_code: cc.toUpperCase() } : {}), limit: 3 }))[0];
        if (hit?.key) out.cities.push({ key: String(hit.key), name: `${hit.name}, ${hit.country_code || ''}`.replace(/, $/, '') }); else out.dropped.push(c);
      }
      for (const l of languages.slice(0, 6)) {
        const hit = (await search({ type: 'adlocale', q: l, limit: 3 }))[0];
        if (hit?.key != null) out.locales.push({ key: Number(hit.key), name: hit.name }); else out.dropped.push(l);
      }
      for (const i of interests.slice(0, 10)) {
        const hit = (await search({ type: 'adinterest', q: i, limit: 3 }))[0];
        if (hit?.id) out.interests.push({ id: String(hit.id), name: hit.name }); else out.dropped.push(i);
      }
      out.countries = countries.map((x) => String(x).toUpperCase()).filter((x) => /^[A-Z]{2}$/.test(x));
      return out;
    },
    async boost({ postId, name, dailyMinor, endTime, countries = ['SE'], ageMin = 18, ageMax = 65, employment = false, audience = null }) {
      const storyId = String(postId).includes('_') ? String(postId) : `${pageId}_${postId}`;
      const campaign = await call('POST', `${act}/campaigns`, { name, objective: 'OUTCOME_TRAFFIC', status: 'ACTIVE', buying_type: 'AUCTION',
        special_ad_categories: employment ? ['EMPLOYMENT'] : [], is_adset_budget_sharing_enabled: false });
      try {
        // Cities get a radius (Employment ads need at least 25 km); Employment ads can't target age or gender.
        const geo = audience?.cities?.length ? { cities: audience.cities.map((c) => ({ key: c.key, radius: employment ? 25 : 15, distance_unit: 'kilometer' })), ...(audience.countries?.length ? { countries: audience.countries } : {}) }
          : { countries: audience?.countries?.length ? audience.countries : countries };
        const precise = { geo_locations: geo, ...(employment ? {} : { age_min: audience?.age_min || ageMin, age_max: audience?.age_max || ageMax }),
          ...(audience?.locales?.length ? { locales: audience.locales.map((l) => l.key) } : {}),
          ...(audience?.interests?.length ? { flexible_spec: [{ interests: audience.interests.map((x) => ({ id: x.id, name: x.name })) }] } : {}) };
        const broad = { geo_locations: { countries }, ...(employment ? {} : { age_min: ageMin, age_max: ageMax }) };
        const adsetFor = (targeting) => call('POST', `${act}/adsets`, { name, campaign_id: campaign.id, daily_budget: Math.round(dailyMinor), end_time: endTime,
          billing_event: 'IMPRESSIONS', optimization_goal: 'LINK_CLICKS', bid_strategy: 'LOWEST_COST_WITHOUT_CAP', targeting, status: 'ACTIVE' });
        // If Meta refuses part of the precise audience (a retired interest, a rule for Employment ads), fall back to the broad one.
        let adset; let used = 'precise';
        try { adset = await adsetFor(precise); } catch (e) { if (e.auth || !audience) throw e; adset = await adsetFor(broad); used = `broad (Meta refused the precise audience: ${e.message})`; }
        const creative = await call('POST', `${act}/adcreatives`, { name, object_story_id: storyId, ...(igUserId ? { instagram_user_id: igUserId } : {}) });
        const ad = await call('POST', `${act}/ads`, { name, adset_id: adset.id, creative: { creative_id: creative.id }, status: 'ACTIVE' });
        return { campaign_id: campaign.id, adset_id: adset.id, ad_id: ad.id, used };
      } catch (e) {
        // Don't leave a half-made campaign behind.
        try { await call('POST', campaign.id, { status: 'DELETED' }); } catch { /* best effort */ }
        throw e;
      }
    },
    /** What a boost has cost and done so far (spend in the account's currency). */
    async results(campaignId) {
      const r = await call('GET', `${campaignId}/insights`, { fields: 'spend,impressions,reach,actions', date_preset: 'maximum' });
      const x = r.data?.[0] || {};
      return { spend: Number(x.spend || 0), impressions: Number(x.impressions || 0), reach: Number(x.reach || 0), clicks: clicksOf(x.actions) };
    },
    /** Everything the account spent this calendar month, Nova's ads or not, so the cap also counts ads made by hand. */
    async spentThisMonth() {
      const r = await call('GET', `${act}/insights`, { fields: 'spend', date_preset: 'this_month' });
      return Number(r.data?.[0]?.spend || 0);
    },
    async stop(campaignId) { await call('POST', campaignId, { status: 'PAUSED' }); },
  };
}
