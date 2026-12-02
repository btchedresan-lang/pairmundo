// What partner agencies pay PairMundo, through Stripe: the Closed Loop plan as a monthly subscription the agency starts
// on Stripe's own checkout page (card details stay with Stripe), the per-stay fee added to its next invoice, and
// Stripe's billing portal where the agency changes its card, downloads invoices or cancels.
// Off unless STRIPE_SECRET_KEY is set and AGENCY_BILLING=stripe. If the billing portal was never set up in the Stripe
// dashboard, the first agency to open it sets it up with card updates, invoices and cancelling.
import { stripeApi } from './identity.js';

/** The Closed Loop plan, in euro cents. Founding partners get the first 12 months at founding_monthly. */
export const AGENCY_PLAN = { currency: 'eur', monthly: 12900, founding_monthly: 9700, founding_months: 12, per_start: 7500 };
const FOUNDING_COUPON = 'PAIRMUNDO-FOUNDING-PARTNER';

export function createBilling({ secretKey = process.env.STRIPE_SECRET_KEY, mode = process.env.AGENCY_BILLING, fetchImpl = fetch } = {}) {
  if (!secretKey || mode !== 'stripe') return null;
  const call = stripeApi(secretKey, fetchImpl);
  let portalConfig = null;
  /** The founding partner discount, made in Stripe the first time it's needed. */
  const foundingCoupon = async () => {
    try { return (await call('GET', `/coupons/${FOUNDING_COUPON}`)).id; } catch { /* not made yet */ }
    const c = await call('POST', '/coupons', { id: FOUNDING_COUPON, name: 'Founding partner (first year)', currency: AGENCY_PLAN.currency,
      amount_off: AGENCY_PLAN.monthly - AGENCY_PLAN.founding_monthly, duration: 'repeating', duration_in_months: AGENCY_PLAN.founding_months });
    return c.id;
  };
  return {
    /** A Stripe customer for the agency, made once. Returns its id. */
    async customer({ email, name, ambassadorId }) {
      const c = await call('POST', '/customers', { email, name, metadata: { ambassador_id: String(ambassadorId) } });
      return c.id;
    },
    /** Stripe's checkout page for the monthly plan. A pilot that is still running becomes a free trial until it ends. */
    async subscribe({ customer, agencyName, ambassadorId, founding, trialEnd, successUrl, cancelUrl }) {
      const trial = trialEnd ? Math.floor(Date.parse(`${trialEnd}T12:00:00Z`) / 1000) : 0;
      const s = await call('POST', '/checkout/sessions', {
        mode: 'subscription', customer,
        line_items: { 0: { quantity: 1, price_data: { currency: AGENCY_PLAN.currency, unit_amount: AGENCY_PLAN.monthly, recurring: { interval: 'month' },
          product_data: { name: `PairMundo Closed Loop (${agencyName})` } } } },
        ...(founding ? { discounts: { 0: { coupon: await foundingCoupon() } } } : {}),
        // Stripe wants a trial to end at least two days from now.
        subscription_data: { metadata: { ambassador_id: String(ambassadorId) }, ...(trial > Date.now() / 1000 + 2 * 86400 ? { trial_end: trial } : {}) },
        metadata: { product: 'agency_plan', ambassador_id: String(ambassadorId) },
        success_url: successUrl, cancel_url: cancelUrl,
      });
      return { id: s.id, url: s.url };
    },
    /** { subscription, customer, ambassadorId } for a finished checkout page, or null if it isn't done. */
    async checkoutResult(id) {
      const s = await call('GET', `/checkout/sessions/${encodeURIComponent(id)}`);
      return s.status === 'complete' ? { subscription: s.subscription, customer: s.customer, ambassadorId: Number(s.metadata?.ambassador_id) || null } : null;
    },
    /** The subscription's status: trialing, active, past_due, canceled, ... */
    async status(subscriptionId) {
      return (await call('GET', `/subscriptions/${encodeURIComponent(subscriptionId)}`)).status;
    },
    /** Stripe's page where the agency changes its card, sees invoices and can cancel. The portal's settings are made
     *  here the first time, so nobody has to save them in the Stripe dashboard. */
    async portal(customer, returnUrl) {
      const open = async () => (await call('POST', '/billing_portal/sessions', { customer, return_url: returnUrl, ...(portalConfig ? { configuration: portalConfig } : {}) })).url;
      try { return await open(); } catch (e) {
        if (portalConfig || !/configuration/i.test(e.message)) throw e;
        portalConfig = (await call('POST', '/billing_portal/configurations', {
          business_profile: { headline: 'PairMundo agency billing' },
          features: { payment_method_update: { enabled: true }, invoice_history: { enabled: true },
            subscription_cancel: { enabled: true, mode: 'at_period_end' } },
        })).id;
        return open();
      }
    },
    /** Adds a charge to the agency's next invoice. Returns the invoice item's id. */
    async charge({ customer, amount, currency, description, metadata }) {
      return (await call('POST', '/invoiceitems', { customer, amount, currency, description, metadata })).id;
    },
  };
}
