// What partner agencies pay PairMundo, through Stripe. Agencies that only send au pairs list for free and pay a fee for
// each of their au pairs placed; they save a card on Stripe's page when their first placement comes up. Agencies with
// host families pay the monthly plan, a subscription they start on Stripe's own checkout page. Either way, a placement
// fee is charged to the saved card when the placement is confirmed, and contact details unlock once it's paid (card
// details always stay with Stripe). Stripe's billing portal is where agencies change their card, download invoices or cancel.
// Off unless STRIPE_SECRET_KEY is set and AGENCY_BILLING=stripe. If the billing portal was never set up in the Stripe
// dashboard, the first agency to open it sets it up with card updates, invoices and cancelling.
import { stripeApi } from './identity.js';

/** What agencies pay, in euro cents.
 *  - Sending agencies (Works as: sending): no monthly fee, sending_match for each of their au pairs placed.
 *  - Host agencies (host or both): monthly, the first free_months free; founding partners get the first 12 paid months
 *    at founding_monthly. Their families' Family Pass is included, plus per_start for each au pair placed with one
 *    of their families. An agency working both ways pays this once, and no sending fee. */
export const AGENCY_PLAN = { currency: 'eur', monthly: 12900, founding_monthly: 9700, founding_months: 12, per_start: 7500, sending_match: 10000, free_months: 3 };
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
    /** Takes a charge back off the next invoice, before that invoice is made. */
    async uncharge(itemId) {
      await call('DELETE', `/invoiceitems/${encodeURIComponent(itemId)}`);
    },
    /** A one-off invoice Stripe emails to the agency, payable online within days_until_due. Returns the invoice's id. */
    async invoice({ customer, amount, currency, description, metadata, daysUntilDue = 14 }) {
      const inv = await call('POST', '/invoices', { customer, collection_method: 'send_invoice', days_until_due: daysUntilDue, auto_advance: 'false', currency, description, metadata });
      await call('POST', '/invoiceitems', { customer, invoice: inv.id, amount, currency, description, metadata });
      await call('POST', `/invoices/${inv.id}/finalize`, {});
      await call('POST', `/invoices/${inv.id}/send`, {});
      return inv.id;
    },
    /** Stripe's page where an agency saves a card without paying anything now. */
    async setupCard({ customer, ambassadorId, successUrl, cancelUrl }) {
      const s = await call('POST', '/checkout/sessions', { mode: 'setup', customer, currency: AGENCY_PLAN.currency, payment_method_types: { 0: 'card' },
        metadata: { product: 'agency_card', ambassador_id: String(ambassadorId) }, setup_intent_data: { metadata: { ambassador_id: String(ambassadorId) } },
        success_url: successUrl, cancel_url: cancelUrl });
      return { id: s.id, url: s.url };
    },
    /** Makes the card saved on a finished setup page the customer's default. Returns { customer, ambassadorId } or null. */
    async saveCard(sessionId) {
      const s = await call('GET', `/checkout/sessions/${encodeURIComponent(sessionId)}?expand[]=setup_intent`);
      const pm = s.status === 'complete' ? s.setup_intent?.payment_method : null;
      if (!pm) return null;
      await call('POST', `/customers/${encodeURIComponent(s.customer)}`, { invoice_settings: { default_payment_method: pm } });
      return { customer: s.customer, ambassadorId: Number(s.metadata?.ambassador_id) || null };
    },
    /** Whether the customer has a card to charge; a plan's card becomes the default the first time it's asked. */
    async hasCard(customer, subscription) {
      const c = await call('GET', `/customers/${encodeURIComponent(customer)}`);
      if (c.invoice_settings?.default_payment_method) return true;
      if (!subscription) return false;
      const pm = (await call('GET', `/subscriptions/${encodeURIComponent(subscription)}`)).default_payment_method;
      if (!pm) return false;
      await call('POST', `/customers/${encodeURIComponent(customer)}`, { invoice_settings: { default_payment_method: pm } });
      return true;
    },
    /** Charges the customer's default card now, on an invoice of its own (so the agency gets a receipt). Returns the
     *  invoice's id; throws if the card is declined. */
    async chargeNow({ customer, amount, currency, description, metadata }) {
      const inv = await call('POST', '/invoices', { customer, collection_method: 'charge_automatically', auto_advance: 'false', currency, description, metadata });
      await call('POST', '/invoiceitems', { customer, invoice: inv.id, amount, currency, description, metadata });
      await call('POST', `/invoices/${inv.id}/finalize`, {});
      const paid = await call('POST', `/invoices/${inv.id}/pay`, {});
      if (paid.status !== 'paid') throw new Error(`Invoice ${inv.id} is ${paid.status}`);
      return inv.id;
    },
    /** Pays back a charged invoice in full. */
    async refundInvoice(invoiceId) {
      const inv = await call('GET', `/invoices/${encodeURIComponent(invoiceId)}`);
      if (inv.charge) await call('POST', '/refunds', { charge: inv.charge });
      else if (inv.payment_intent) await call('POST', '/refunds', { payment_intent: inv.payment_intent });
    },
    /** Cancels an invoice that hasn't been paid. */
    async voidInvoice(invoiceId) {
      await call('POST', `/invoices/${encodeURIComponent(invoiceId)}/void`, {});
    },
  };
}
