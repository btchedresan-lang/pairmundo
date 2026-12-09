# Putting PairMundo online (Render)

The server (API + website) runs on [Render](https://render.com) using the `render.yaml` file in this repository.

## First time

1. In Render, click **New** → **Blueprint** and connect the `pairmundo` GitHub repository.
2. Render reads `render.yaml` and asks for four values:
   - `ADMIN_EMAIL`: your email, for the admin account (moderation, verification badges, country rules).
   - `ADMIN_PASSWORD`: a strong password, at least 12 characters.
   - `RESEND_API_KEY` and `MAIL_FROM`: leave empty for now. Until they are set, verification and reset codes appear in Render's **Logs** tab instead of being emailed.
3. Click **Apply**. The first deploy takes a few minutes. The site is then live at `https://pairmundo.onrender.com` (or similar; Render shows the address).

Cost: the `starter` plan plus a 1 GB disk, which keeps the database and photos safe between deploys. Check Render's pricing page for current prices.

## After that

Every change pushed to `main` deploys automatically.

## Your own domain

In the Render service, open **Settings** → **Custom Domains**, add `pairmundo.com` (and `www.pairmundo.com`), and copy the DNS records Render shows into your domain seller's DNS settings. HTTPS is set up automatically.

## Real emails

1. Create a free account at [resend.com](https://resend.com) and add `pairmundo.com` as a domain (it shows DNS records to add, like above).
2. Create an API key.
3. In Render → **Environment**, set `RESEND_API_KEY` to the key and `MAIL_FROM` to `PairMundo <hello@pairmundo.com>`, then save.

## Photo storage

Until it is set up, photos are kept on the Render disk, which is fine for a start (1 GB holds a few thousand photos). For backups and room to grow, use Cloudflare R2 (10 GB free):

1. In the [Cloudflare dashboard](https://dash.cloudflare.com), open **R2**, and create a bucket called `pairmundo-photos`.
2. In the bucket's **Settings** → **Public access**, connect a custom domain such as `photos.pairmundo.com` (this needs the domain on Cloudflare), or for testing turn on the `r2.dev` address.
3. In **R2** → **Manage API tokens**, create a token with **Object Read & Write** on that bucket. Copy the access key ID, the secret access key and the endpoint (`https://<account id>.r2.cloudflarestorage.com`).
4. In Render → **Environment**, set `S3_BUCKET`, `S3_ENDPOINT`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`, and `S3_PUBLIC_URL` (the public address from step 2, for example `https://photos.pairmundo.com`), then save.

New photos then go to R2. Photos uploaded before stay on the disk and keep working.

## Photo check

Each uploaded profile photo can be checked automatically by Claude (Anthropic) before it goes live. Clear violations (nudity, sexual content, gore, hate symbols) are refused with a message asking for a different photo. When a photo shows a child, the app asks the member to confirm they are the parent or guardian or have the parents' permission before it goes live. Unclear cases go live and appear in Admin → Reports for you to decide. It stays off until the key is set:

1. Create an account at [console.anthropic.com](https://console.anthropic.com), add a payment method, and create an API key under **API keys**.
2. In Render → **Environment**, set `ANTHROPIC_API_KEY` to the key, then save.

Each check costs a fraction of a cent. `MODERATION_MODEL` can name a different Claude model. If the check can't be reached, photos are allowed and the error shows in the logs.

## Database backups

Accounts, matches and messages live in one SQLite file on the Render disk. With backups on, the server copies it to a private R2 bucket every night and keeps the last 30 days (`backups/pairmundo-YYYY-MM-DD.db.gz`).

1. In Cloudflare **R2**, create a second bucket called `pairmundo-backups`. Leave its public access **off**. The photo bucket is public, so backups must not go there.
2. In **R2** → **Manage API tokens**, edit the `pairmundo-server` token so it can also read and write `pairmundo-backups`. (Or create a new token covering both buckets and put its keys in `S3_ACCESS_KEY_ID` and `S3_SECRET_ACCESS_KEY`.)
3. In Render → **Environment**, set `BACKUP_BUCKET` to `pairmundo-backups`, then save.

Admin → Overview shows the last backup and has a **Back up now** button. The first backup runs a minute after each start-up, then once a day.

To restore: download a backup from the bucket in Cloudflare, unzip it (`gunzip pairmundo-2026-10-06.db.gz`), stop the service, replace the database file on the disk (`/var/data/pairmundo.db`) with it using Render's Shell, delete any `pairmundo.db-wal` and `pairmundo.db-shm` files next to it, and start the service again.

## ID check

People can verify their passport or ID card with a selfie through Stripe Identity (about $1.50 per check). It stays off until these are set in Render → Environment:

- `STRIPE_SECRET_KEY`: from Stripe → Developers → API keys (the secret key, `sk_live_...`; use `sk_test_...` to try it without real checks).
- `STRIPE_WEBHOOK_SECRET`: in Stripe → Developers → Webhooks, add the endpoint `https://pairmundo.com/api/stripe/webhook` with the events `identity.verification_session.verified`, `identity.verification_session.requires_input` and `identity.verification_session.canceled`, then copy its signing secret (`whsec_...`). Without it, the app still picks up the result when the person reopens Account and safety.

Stripe asks you to activate Identity once (Stripe → Identity) before live checks work.

## Flyer distributor payouts

Flyer distributors send their delivery count from their pay page. It reaches you in Admin → Ambassadors, and once you approve it, it's owed to them. You can pay them yourself and press **Mark as paid**, or let the app pay them automatically through Stripe Connect:

1. In Stripe → Connect, finish the platform setup (Express accounts). It uses the same `STRIPE_SECRET_KEY` as the ID check.
2. In Render → Environment, set `FLYER_PAYOUTS` to `stripe`. Optional: `FLYER_PAYOUT_CURRENCY` (default `sek`), and `STRIPE_PLATFORM_COUNTRY` (the country of PairMundo's Stripe account, default `US`; people in other countries sign Stripe's recipient agreement).
3. Keep money in your Stripe balance in that currency (Stripe → Balance → Add funds, or let card payments build it up). Each payout is a transfer from it.

Each distributor then gets a **Set up payouts** button on their pay page. It opens Stripe's page, where they enter their bank details and ID. From then on, whatever is approved goes out right away: after you approve a count, when their account becomes ready, and every hour (which also picks up family bonuses). Stripe pays it into their bank on its usual schedule. If a transfer fails, for example because the balance is short, you get a notification. It is tried again every hour, and the distributor's page has a **Pay now** button you can use.

## Agencies and ambassadors sign themselves up

Nothing waits for you any more. An agency signs up at pairmundo.com/#/agency-signup with its name, country, which side it works on (sends au pairs, finds host families, or both), email and password, and gets its code and agency page the moment it's sent. An ambassador signs up at pairmundo.com/#/ambassador-signup and ticks the click-through [ambassador agreement](server/public/ambassador-agreement.html); their code works at once and earns from the moment they accept. Everything else (contact person, phone, website, the countries they work with) they can add on their own page.

- **Review:** you get a notification for each new sign-up. In Admin → Agencies & ambassadors it shows as **New: review**. Open it to mark it reviewed, change anything, or untick Active to stop the code.
- **A second login for the same agency** (say, YAIJ signing up again with another Gmail address): sign-up spots a matching name, website or work email domain, or a code they typed, and asks the agency's own account to approve the new login instead of making a second code. You can approve or decline it too. Someone who's a different agency gets their own code from their page.
- **Accounts from before this change** are listed under "Accounts from before self sign-up". Press **Settle all as suggested**, or pick per account.
- Agencies never earn ambassador rewards unless you tick "Earns ambassador rewards" on that agency.

## Ambassador reward payouts

Ambassadors who accepted the agreement get a **Set up payouts** button on their page, opening Stripe's own page for their bank details and ID (Stripe Connect, the same setup as flyer payouts below). Early each month, what they earned the months before is sent to them automatically; you can also press **Pay everything owed now** on their admin page. To switch it on:

1. Finish the Stripe Connect platform setup (Stripe → Connect, Express accounts).
2. In Render → Environment, set `PARTNER_PAYOUTS` to `stripe`. Flyer distributors (paid in kronor) stay manual unless you also set `FLYER_PAYOUTS` to `stripe`.
3. Rewards are counted in US dollars and sent in US dollars by default, so the Stripe balance needs US dollars. To pay from a kronor balance instead, set `REWARD_PAYOUT_CURRENCY` to `sek` and `REWARD_USD_RATE` to the kronor per dollar you want to use, like `10.5`. Update the rate now and then.

Until then, pay ambassadors yourself from the payout sheet and press **Mark as paid**, as before.

## Agency billing

What an agency pays depends on its "Works as" answer (`server/billing.js` `AGENCY_PLAN`):

- **Sending agencies** (only send au pairs): free to list, no card to start. €100 for each of their au pairs placed.
- **Host agencies and agencies working both ways** (or any agency with a Closed Loop): €129 a month (€97 for the first 12 months for agencies that joined by `AGENCY_FOUNDING_UNTIL`, default 2026-12-31), with their first 3 months free (or their pilot, if you set one). The plan includes the Family Pass for their families. Plus €75 for each au pair placed with one of their families. No fee during the free months. If they never start the plan, nothing is locked: their families buy their own Family Pass.

**Payment comes before contact details.** Members can't share phone numbers, emails or links in chat until they confirm a placement together. When a placement that brings an agency fee is confirmed, contact details (and full names) stay locked until the fee is charged to the agency's saved card; then both members are told they're unlocked. A sending agency is asked to add a card (**Add a card** on its agency page, Stripe's setup page, nothing charged) when its first placement is confirmed; a host agency's plan card is used. A declined card or a missing one keeps the placement locked and tells the agency. To unlock one by hand, waive its fee on the agency's admin page. Without `AGENCY_BILLING=stripe`, nothing is held and you invoice agencies yourself.

**Set up payment** / **Start free months** on the agency page opens Stripe Checkout; the free months become a Stripe trial. **Manage billing and invoices** opens Stripe's billing portal. Each placement fee is its own paid Stripe invoice, so the agency gets a receipt. If a confirmed placement is cancelled before the stay starts, its fee is refunded; if Stripe refuses, you're notified to refund it there.

1. In Render → Environment, set `AGENCY_BILLING` to `stripe` (uses the same `STRIPE_SECRET_KEY`).
2. Add the events `checkout.session.completed`, `customer.subscription.updated` and `customer.subscription.deleted` to the Stripe webhook at `https://pairmundo.com/api/stripe/webhook`.

## Family Pass

Families pay once for messaging and seeing who liked them: €39 for 1 month (30 days) or €79 for 3 months (90 days). Au pairs stay free. Two switches in Render → Environment:

- `FAMILY_PASS` = `on` makes families need the pass. Leave it out and everything stays free.
- Payment on the website uses the same `STRIPE_SECRET_KEY` as the ID check. Add the event `checkout.session.completed` to the same Stripe webhook so a pass starts even if someone closes the page after paying.

- In the iPhone and Android apps, families pay with Apple or Google through RevenueCat (free until $2,500 a month in sales):
  1. In App Store Connect and Google Play Console, create four one-off (consumable) in-app products with the IDs `family_pass_30` (1 month, €39; on the App Store it is `family_pass_1m`, because Apple never reuses a deleted ID), `family_pass_90` (3 months, €79), `family_pass_180` (6 months, €119) and `rematch_guarantee` (Rematch Guarantee, €29).
  2. In RevenueCat, add both apps and all four products. Copy the public SDK keys (`appl_...` and `goog_...`) into `mobile/brand.json` as `revenuecatIos` and `revenuecatAndroid`.
  3. In Render, set `REVENUECAT_SECRET_KEY` (RevenueCat → API keys, a secret key starting `sk_`).
  4. In RevenueCat → Integrations → Webhooks, add `https://pairmundo.com/api/revenuecat/webhook` and type any long password as the Authorization header; put the same password in Render as `REVENUECAT_WEBHOOK_AUTH`. Refunds then end the pass too.
  In-app purchase only works in a store build (`eas build`), not in Expo Go.

Rematch Guarantee: families can add it on the Family Pass page (€29, once). It covers one placement: the one they have confirmed or started, or else their next one once both sides confirm. If that placement is cancelled before the stay starts, or within 6 months of the start date, the family gets 90 free days of the pass straight away, once. A refund in the app store stops it covering. Prices and the 6-month window are in `REMATCH` in `server/server/app.js`.

Turn on payments first, then `FAMILY_PASS`, so families are never locked out with no way to pay.

Free trial: set `FAMILY_TRIAL_DAYS` (for example `14`, at most 90) and every family that signs up from then on starts with that many days of the pass for free. Families who signed up earlier don't get it automatically; an admin can give any family free days with **+ Free days** in Admin → Users & verification.

Early family bonus: on top of the trial, the first 500 families who sign up, or join the waitlist as a family, before launch get 30 more free days of the pass. They choose when to start them, with **Use my 30 free days now** on the Family Pass page, until 12 months after launch. It is on by default. Families who signed up before this existed count too, oldest first.

- `LAUNCH_DATE` = the day the apps go live, as `2027-03-01`. From that day no new family gets the bonus, and families have until 12 months later to use it. Leave it out until the date is set; until then the offer stays open (while spots last) and there is no deadline. It is set to `2026-11-24` in `render.yaml`; if the service wasn't created from the Blueprint, add it in Render → Environment.
- `EARLY_FAMILY_CAP` changes the 500 (`0` turns the offer off). `EARLY_FAMILY_DAYS` changes the 30.
- While `FAMILY_PASS` is off everything is free, so the days stay saved and the button waits until the pass is switched on.
- Admin → Waitlist shows how many spots are taken and used.

Gift days: an ambassador code can come with free days of the pass, say for a real estate office to give the families it sends. Set **Gift days for families** (0 to 365, 0 = none) on the ambassador in Admin → Ambassadors. A family who signs up with the code gets that many days saved, fixed at sign-up, and starts them with **Use my 30 free days now** (or however many) on the Family Pass page, within 12 months of signing up. One gift per email, so deleting the account and signing up again doesn't give a second one. No double bonus: a family with the early family bonus keeps just that and gets no gift (while the early offer is open, that's every new family). The ambassador is credited as usual either way, and using gift days doesn't count as a paid pass for their reward. As with the early bonus, the days stay saved while `FAMILY_PASS` is off. Admin → Ambassadors and Admin → Waitlist show how many gifts are saved and used.

## Agency network

Partner agencies can find other agencies to work with, invite agencies that aren't on PairMundo yet, and show memberships like IAPA. It stays off until you set `AGENCY_NETWORK` = `on` in Render → Environment.

- Each agency lists itself under **Partner agencies** (what it does: sends au pairs, finds host families or both, and the countries it works with). Others see it sorted by how well it fits theirs.
- When one agency accepts another's request, their spaces are shared: each one's families can meet the other's au pairs, even in closed spaces. Matches go in both agencies' introduction logs, and placements between them show on both pages. Either can stop it; placements already agreed stay.
- An invite to an agency not on PairMundo emails them a sign-up link. Once you link their new account to a code under Admin → Ambassadors, the invite becomes a request from the agency that sent it.
- Memberships an agency adds wait in Admin → Affiliations. Check each one on the organisation's member list before approving: approved ones show as a badge on the agency and on its au pairs' profiles.

## Launch email

On launch day, Admin → Waitlist → **Launch email** tells everyone the apps are out: everyone on the waitlist, plus every account with a confirmed email (not admins, not suspended), once per email address. Each person gets it in their language. Accounts are told to sign in as usual; waitlist people to sign up with that email (with the link to leave the list). Families are reminded of early free days they haven't used yet, and au pairs that it's free for them. Nothing is sent until you press **Send launch email**, and only from `LAUNCH_DATE` on. To have it go out by itself, pick a time under **Send it automatically** and press **Schedule launch email**: it starts at that time (on or after `LAUNCH_DATE`), and if the mail service stops it, carries on 24 hours later until everyone has it. Admin → Message users has a **Send later** time too. Both are checked every minute and can be cancelled until they go.

- `PLAY_STORE_URL` = the Google Play link (defaults to `https://play.google.com/store/apps/details?id=com.pairmundo.app`).
- `APP_STORE_URL` = the App Store link, such as `https://apps.apple.com/app/id1234567890`. Without it the email only links Google Play.
- **Email me the samples** sends you each version first, so you can read them in your inbox.
- Each press sends up to the number in the box (100 by default) and stops at the first failure. Pressing again carries on with whoever hasn't had it; nobody gets it twice. Resend's free plan sends 100 emails a day and 3,000 a month, so either send 100 a day or upgrade the Resend plan for launch week.

## Social agent

Admin → **Nova** (the social agent) runs PairMundo's own Facebook Page and Instagram. Every Friday it plans next week: feed posts (Tue and Thu 19:30, Sun 11:00), a Reel (Sat 11:00) and Stories (Mon, Wed and Fri 12:00), all changeable in Settings, from the media in `public/media/social` (feed pictures, `reels/` videos and `stories/` 9:16 pictures). It publishes each at its time, checks comments and DMs every 10 minutes, answers them in the person's language, hides spam comments, and sends you what only a person should answer (complaints, safety, legal, payments, press, partners). Every Monday it reviews how its posts did (likes, comments, shares, and sign-ups from each post's own `?src=social-fb-…` link) and every change you made to its drafts, rewrites its playbook, and emails you what it learned. **Languages:** it posts in English, Swedish, German, French, Spanish, Portuguese, Dutch, Danish and Norwegian, spread over the week by where members come from (narrow it down in Settings). Comments and DMs are answered in the person's own language.

**Fresh stock photos:** add `PIXABAY_API_KEY` (free: sign in at [pixabay.com](https://pixabay.com/) and the key is shown at [pixabay.com/api/docs](https://pixabay.com/api/docs/); Pixabay photos are free for commercial use with no credit needed). `PEXELS_API_KEY` works too (pexels.com/api, though Pexels sometimes pauses new keys), and with both set Nova mixes the results. Nova also searches for photos that fit each post, looks at the results and picks the best, then prints the headline and a line in the post's language on it with the PairMundo logo, a pairmundo.com button and a small "photo for illustration" note. These pictures are saved in the same photo storage as profile photos (`S3_*` above), so Meta can fetch them. You can change the words on the picture before approving it.

**Reels make themselves, with music.** With a stock key Nova also finds short stock video clips (Pixabay, or Pexels), crops them to 9:16 and prints the headline, line, logo and pairmundo.com button on them, so it never runs out of Reels. It uses the bundled ffmpeg (`ffmpeg-static`, installed with `npm install`; set `FFMPEG_PATH` to use another). Each Reel gets a track from Instagram's own licensed music, found through Meta's Audio API: Nova searches by mood, adds what's trending, and picks the best fit. Only tracks Meta clears for apps are offered; if Instagram refuses one at posting time, the Reel goes out without music. Facebook's API has no music library, so Reels on the Facebook Page stay silent.

**It improves itself.** Results include Instagram reach, saves, shares and views (with `instagram_manage_insights` on the token). Every post gets a score (likes + 2 × comments + 3 × shares + 3 × saves, plus 10 per sign-up), and each plan sees the best and weakest posts and averages by format, language, audience, media and posting time, so it does more of what works. Captions open with a short hook and end with a question that invites comments. In the Monday review it can also retire media that keeps doing worst and move posting times (by at most one post a week per format): in "Let it run on its own" mode it makes those changes itself and emails you what changed; otherwise it emails them as suggestions. You can bring retired media back in Settings.

**Ads (optional).** Nova can boost its own best posts with a hard monthly budget. Only host families pay, so it only advertises family posts, and only to parents: au pairs use PairMundo for free and are never targeted. Once a day it picks the best family post of the last two weeks (at least a day old, so it has results) and designs a precise audience for it: the cities where families are, parents' ages, languages, and interests of parents who pay for childcare (working and expat parents, childcare, nannies). It learns from which earlier audiences brought clicks and sign-ups, looks every interest up fresh at Meta (Meta retires interests now and then), and stays inside the countries you list. Each boost runs 5 days, at most two at a time, with an end date at Meta so it stops even if PairMundo is down. Boosts with no clicks after a day's budget, or clicks at more than twice the usual price, are stopped. It never starts a boost unless this month's spend on the ad account, plus what running boosts still have to spend, plus the whole new boost fits in the budget. If Meta refuses the precise audience, the boost runs on your countries only, and the boost list says so. To switch it on:

1. In [Business settings](https://business.facebook.com/settings) → Users → **System users**, add one (Admin). Press **Assign assets** and give it the PairMundo **ad account** (Manage campaigns) and the **Page**. Under Accounts → Apps, also add the PairMundo social agent app to the system user.
2. Press **Generate token**, pick the app, and tick `ads_management`, `ads_read`, `business_management`, `pages_read_engagement` and `pages_show_list`. A system user token doesn't expire.
3. On Render add `META_ADS_TOKEN` (that token) and `META_AD_ACCOUNT_ID` (Business settings → Accounts → Ad accounts, like `act_1234567890`).
4. In Admin → Nova → Settings, set the **monthly budget** (in the ad account's currency) and the countries to advertise in, with a share of the budget each if you like (`DE 70, SE 30`; no shares means an even split). Each boost runs in one country, with a post in a language people there read, so the daily email can compare cost per sign-up by country. Budget 0 stops all ads.

The budget counts everything the ad account spends, including ads you make by hand.

It starts in approval mode: nothing goes out until you press **Approve** (or **Let it run on its own**). A post nobody approved by its time is skipped. It writes with Claude when `ANTHROPIC_API_KEY` is set, otherwise from templates.

It works without Meta too: then it only plans, and each post has **Copy Facebook text**, **Copy Instagram text** and **I posted it**. To let it post and answer by itself (about 20 minutes, once):

1. **Instagram as a professional account linked to the Page.** In the Instagram app: Settings → Account type and tools → Switch to professional account (Business). Then on Facebook: Page → Settings → Linked accounts → Instagram → Connect.
2. **A Meta app.** At [developers.facebook.com/apps](https://developers.facebook.com/apps) → **Create app** → "Other" → **Business**, name it "PairMundo social agent". It can stay in development mode: you're its admin and it only manages your own Page and Instagram.
3. **A token.** Open the [Graph API Explorer](https://developers.facebook.com/tools/explorer/), pick the app, and under Permissions add `pages_show_list`, `pages_manage_posts`, `pages_manage_engagement`, `pages_read_engagement`, `pages_read_user_engagement`, `instagram_basic`, `instagram_content_publish`, `instagram_manage_comments`, `business_management`, and for DMs `pages_messaging` and `instagram_manage_messages`. Press **Generate Access Token** and allow everything for the PairMundo Page and Instagram.
4. **Make it long-lived.** Paste that token into the [Access Token Debugger](https://developers.facebook.com/tools/debug/accesstoken/) and press **Extend Access Token**. Copy the new token back into the Explorer, and run `me/accounts`. The `access_token` next to the PairMundo Page is the Page token (it doesn't expire), and `id` is the Page ID.
5. **The Instagram ID.** In the Explorer, run `<page id>?fields=instagram_business_account`. The `id` inside is the Instagram account ID.
6. **On Render** add `META_PAGE_ID`, `META_PAGE_TOKEN` and `META_IG_USER_ID`, then in Admin → Nova → Settings press **Check the Meta connection**.

**DMs need two more things.** In the Instagram app: Settings → Messages and story replies → Message controls → Connected tools → **Allow access to messages**. And Meta only lets an app answer people who aren't admins of the app once `pages_messaging` and `instagram_manage_messages` have **Advanced Access**: in the app's dashboard → App Review → Permissions and features, request Advanced Access for both (Meta asks for business verification and a short screen recording of the agent answering a message; it usually takes a few days). Until then, DMs show up in Admin with a suggested reply, and sending fails with a clear message, so answer those from the Meta Business Suite inbox. Meta also only allows a reply within 24 hours of the person's last message; older ones come to you.

**A token that never expires (recommended):** Page tokens made from an Explorer user token run out after about 60 days. Instead, in Business settings → Users → **System users**, give the system user the Page (full control) and the Instagram account, then **Generate token** for the app with expiry **Never** and the permissions above (plus `business_management`). Put that token in `META_PAGE_TOKEN`: Nova fetches the Page token with it by itself. The same token can also go in `META_ADS_TOKEN` if it has `ads_management` and `ads_read`.

Nova checks the token once a day, shows its expiry in Admin and emails you a week before it runs out. If Meta ever refuses the token, the agent pauses and emails you. Put a new token in `META_PAGE_TOKEN`; Nova checks every 30 minutes and carries on by itself once it works (or press **Check the Meta connection**).

Facebook **groups** can't be posted to by any app since Meta removed group posting in April 2024, so keep posting in groups yourself with the daily group pack.

Optional: `PIXABAY_API_KEY` and/or `PEXELS_API_KEY` (stock photos), `SOCIAL_AGENT_NAME` (default "Nova"), `SOCIAL_NOTIFY_EMAIL` (where its emails go; otherwise the outreach one), `SOCIAL_OFF=1` to switch it off.

## Video calls

Matched families and au pairs can start a video call from their chat. It works with no setup: each call gets a hard-to-guess room on the free Jitsi Meet service (meet.jit.si). Jitsi may ask the first person in the room to sign in with Google, GitHub or Facebook.

For private rooms with no sign-in, create a free account at [daily.co](https://dashboard.daily.co), copy the API key from **Developers**, and add it on Render as `DAILY_API_KEY`. Each call then gets its own private Daily room that closes after two hours, and only the two people in the chat can get in. With Daily, calls in the phone app open on the app's own call screen instead of the browser. To use your own Jitsi server instead, set `JITSI_DOMAIN`.

### Calls with agencies and partners

Partners book and hold calls with Badji on PairMundo instead of Google Meet (`server/meetings.js`). Mundi's emails link each partner's own booking page (`/meet/book/<token>`), which shows Badji's free 15-minute slots in the partner's time zone. A booking moves the partner to Meeting straight away and sends both sides a calendar invite with the room link (`/meet/<code>`); the partner gets a reminder an hour before and can move or cancel from their email. In Admin > Partnerships, a partner's page has **Join the call**, their booking link, and **Start a call now**.

Set up in Admin > Outreach agent > Settings > **Calls with partners**: the days and hours you take calls (Stockholm time) and, so partners can't book over your other events, your Google Calendar's **secret address in iCal format** (Google Calendar > Settings > your calendar > Integrate calendar). `MEET_BUSY_ICS_URL` on Render works too. With `DAILY_API_KEY` set the call runs inside the PairMundo page; without it, it opens a Jitsi room in a new tab (meet.jit.si only allows a few minutes when embedded). Untick **Hold calls in PairMundo** to go back to the Google booking link.

## Sign in with Apple and Google

**Apple** works with no server setup: the server accepts Apple sign-ins for the app's bundle ID (`com.pairmundo.app`). The app build turns on the "Sign In with Apple" capability itself (`usesAppleSignIn` in `mobile/app.config.js`), so it only needs a new build. If the bundle ID ever changes, set `APPLE_AUDIENCES` on Render to the new one.

**Google** stays hidden until it is set up:

1. In [Google Cloud Console](https://console.cloud.google.com/apis/credentials), create OAuth client IDs: one **Web application**, one **iOS** (bundle ID `com.pairmundo.app`) and one **Android** (package `com.pairmundo.app` plus the SHA-1 of the Play app signing key, from Play Console → App integrity).
2. Put the web and iOS client IDs in `mobile/brand.json` as `googleWebClientId` and `googleIosClientId`, then make a new app build.
3. Add all three client IDs on Render as `GOOGLE_CLIENT_IDS`, separated by commas.

People who sign in this way get their email confirmed by Apple or Google, so there is no code to type. Someone who already has an account with the same email is signed in to it.

## Pointing the phone app at the live server

Build the app with `EXPO_PUBLIC_API_URL=https://your-render-address` (or `https://api.pairmundo.com` once the domain is set up). See `mobile/README.md`.

## Demo accounts for app review

Apple and Google need logins that show every feature with other members in them. Set `DEMO_PASSWORD` in Render → Environment (8+ characters) and save. On the next start the server builds a small demo world and keeps it working:

- `family@demo.pairmundo.com`: host family in Austin with the Family Pass. Matches and chats, two likes waiting, a confirmed placement with its checklist and an agreement to sign, and a finished placement to review.
- `family2@demo.pairmundo.com`: host family in Boston without the Pass, to try the in-app purchase. Its likes and messages are behind the paywall.
- `aupair@demo.pairmundo.com`: au pair from Colombia. Matches and chats (including with the first family), two likes waiting, a placement to confirm and a finished placement to review.

All three use `DEMO_PASSWORD` and need no email code. The other demo members have illustrated photos and random passwords. Demo members and real members never see each other, and nothing is emailed to demo addresses. The server checks every hour: it restores the password, confirmed email and Family Pass, and rebuilds the whole demo world if a reviewer deleted one of the accounts. Admin → Overview counts leave demo accounts out. To remove them, delete `DEMO_PASSWORD`; the accounts stay but nobody knows a password for them until it is set again.

### Training logins for the team

To let a new team member learn the agency side without admin access or real members' data, set `DEMO_TEAM_PASSWORD` in Render → Environment (8+ characters, different from `DEMO_PASSWORD`). On the next start the server adds a training agency, **Sunbeam Au Pairs (demo)** (code `DEMOAGENCY`, Stockholm), running a Closed Loop pilot:

- `agency@demo.pairmundo.com`: the agency account. Its Closed Loop, five au pairs (one with an unfinished profile), three families at different stages (one waiting for approval), invitations, the introduction log and a flagged chat.
- `agency-family@demo.pairmundo.com`: Familjen Lindqvist in Stockholm, in the agency's space. Two likes waiting, a chat with Joy and a placement sent to her.
- `agency-aupair@demo.pairmundo.com`: Joy Santos from the Philippines, who joined with the agency's code. The Lindqvists' chat and a placement to confirm.

The training agency only shows its own au pairs and families, so it never touches the app review logins. Its invitations are listed but never emailed, its code can't be used to sign up, and it is left out of the race, agency mailings, announcements and partner lists. The server restores these logins every hour and rebuilds the training agency if one is missing. To turn them off, delete `DEMO_TEAM_PASSWORD`.
