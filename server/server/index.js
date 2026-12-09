import { openDb } from './db.js';
import { createApp, normEmail } from './app.js';
import { createBackups } from './backup.js';
import { hashPassword } from './auth.js';
import { ensureDemoAccounts, ensureTeamDemo } from './demo.js';

const db = openDb();

// On a fresh live database, create the first admin from ADMIN_EMAIL and ADMIN_PASSWORD (only if that email has no account yet).
const ADMIN_EMAIL = normEmail(process.env.ADMIN_EMAIL);
const { ADMIN_PASSWORD } = process.env;
if (ADMIN_EMAIL && ADMIN_PASSWORD && !db.prepare('SELECT 1 FROM users WHERE lower(trim(email)) = ?').get(ADMIN_EMAIL)) {
  if (ADMIN_PASSWORD.length < 12) console.error('ADMIN_PASSWORD must be at least 12 characters; no admin account was created.');
  else {
    db.prepare("INSERT INTO users (email, password_hash, role, name, email_verified) VALUES (?, ?, 'admin', 'Admin', 1)").run(ADMIN_EMAIL, hashPassword(ADMIN_PASSWORD));
    console.log(`Created admin account ${ADMIN_EMAIL}`);
  }
}

// Demo accounts for app store review, when DEMO_PASSWORD is set (server/demo.js). Checked again every hour below.
// The team's training agency and logins, when DEMO_TEAM_PASSWORD is set, after the review world (a rebuild of it removes them).
const demo = () => {
  try { const r = ensureDemoAccounts(db); if (r === 'built') console.log('Built the demo accounts for app review'); } catch (e) { console.error('Demo accounts failed:', e.message); }
  try { const r = ensureTeamDemo(db); if (r === 'built') console.log('Built the training agency for the team'); } catch (e) { console.error('Team demo failed:', e.message); }
};
demo();

const port = Number(process.env.PORT || 3000);
const backups = createBackups(db);
backups.start();
const app = createApp(db, { backups });
// Flyer distributors' and ambassadors' automatic payouts, Family Pass expiry reminders, "time to look for your next au pair" nudges, "someone new joined" alerts, "finish your profile" and "verify your ID" nudges, and the matching journey's reminders (journey.js): check every hour.
setInterval(() => {
  demo();
  try { app.sendPassReminders(); } catch (e) { console.error('Pass reminders failed:', e.message); }
  try { app.sendSearchNudges(); } catch (e) { console.error('Search nudges failed:', e.message); }
  try { app.sendNewMemberAlerts(); } catch (e) { console.error('New member alerts failed:', e.message); }
  try { app.sendProfileNudges(); } catch (e) { console.error('Profile nudges failed:', e.message); }
  try { app.sendRatingRequests(); } catch (e) { console.error('Rating requests failed:', e.message); }
  try { app.sendIdNudges(); } catch (e) { console.error('ID nudges failed:', e.message); }
  try { app.sendJourneyReminders(); } catch (e) { console.error('Journey reminders failed:', e.message); }
  app.sendFlyerPayouts().catch((e) => console.error('Flyer payouts failed:', e.message));
  app.sendRewardPayouts().catch((e) => console.error('Reward payouts failed:', e.message));
}, 60 * 60 * 1000).unref();
// Unread chat messages: email whoever hasn't read a message for 30 minutes (at most one email every 12 hours each).
setInterval(() => {
  try { app.sendUnreadMessageAlerts(); } catch (e) { console.error('Unread message emails failed:', e.message); }
}, 10 * 60 * 1000).unref();
// Contact details in profiles and photos: removed with a warning; suspensions for them end when their time is up. A minute after start-up, then every hour (app.js, "contact details").
const contacts = () => {
  app.runContactScan().catch((e) => console.error('Contact scan failed:', e.message));
  try { app.runContactLifts(); } catch (e) { console.error('Contact suspensions failed:', e.message); }
};
setTimeout(contacts, 60 * 1000).unref();
setInterval(contacts, 60 * 60 * 1000).unref();
// Messages and the launch email the admin scheduled ahead of time, and reminders for partner calls an hour before: check every minute.
setInterval(() => {
  app.runScheduled().catch((e) => console.error('Scheduled sends failed:', e.message));
  app.runMeetings().catch((e) => console.error('Call reminders failed:', e.message));
}, 60 * 1000).unref();
// The outreach agent: reads replies, plans and sends, a run every 2 minutes (outreach.js).
setInterval(() => { app.runOutreach().catch((e) => console.error('Outreach agent failed:', e.message)); }, 2 * 60 * 1000).unref();
// The social agent: plans and publishes posts on the Facebook Page and Instagram and answers comments, a run every 2 minutes (social-agent.js).
setInterval(() => { app.runSocial().catch((e) => console.error('Social agent failed:', e.message)); }, 2 * 60 * 1000).unref();
app.listen(port, () => console.log(`PairMundo running on http://localhost:${port}`));
