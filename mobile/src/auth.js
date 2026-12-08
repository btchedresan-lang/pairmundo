import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { api, loadSession, setToken } from './api';
import { pushToken, registerForPush } from './push';
import { tr } from './i18n';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [me, setMe] = useState(null); // { user, profile, rating, counts }
  const [ready, setReady] = useState(false);
  // Signed in on this phone, but the server couldn't be reached when the app opened (no internet, say).
  const [offline, setOffline] = useState(false);

  const refresh = useCallback(async () => {
    try { const d = await api('/me'); setMe(d); return d; }
    catch (e) { if (e.status === 401) { await setToken(null); setMe(null); } throw e; }
  }, []);

  /** Opening the app: a saved sign-in is only dropped when the server says it ended, never because the phone is offline. */
  const resume = useCallback(async () => {
    const { token } = await loadSession();
    if (token) {
      try { await refresh(); setOffline(false); }
      catch (e) { setOffline(e.status !== 401); }
    } else setOffline(false);
    setReady(true);
  }, [refresh]);
  useEffect(() => { (async () => { await resume(); })(); }, [resume]);

  // Once signed in, ask to send notifications for matches and messages.
  const userId = me?.user.id;
  useEffect(() => { if (userId) registerForPush(); }, [userId]);

  // Keep badge counts fresh while signed in.
  useEffect(() => {
    if (!me) return undefined;
    const t = setInterval(() => refresh().catch(() => {}), 20000);
    return () => clearInterval(t);
  }, [!!me, refresh]);

  /**
   * Signs in with the token the server gave. `check(me)` can turn the account away with a message (agencies and
   * admins use the website): it runs before the app switches to the signed-in screens, so the sign-in screen
   * stays put and shows the message.
   */
  const adopt = useCallback(async (token, check) => {
    await setToken(token);
    let d;
    try { d = await api('/me'); } catch (e) { await setToken(null); throw e; }
    const refusal = check?.(d);
    if (refusal) {
      await api('/auth/logout', { method: 'POST', body: {} }).catch(() => {});
      await setToken(null);
      throw new Error(refusal);
    }
    setOffline(false);
    setMe(d);
    return d;
  }, []);

  const signIn = async (path, body, check) => {
    const r = await api(path, { method: 'POST', body });
    return adopt(r.token, check);
  };
  const signOut = async () => {
    await api('/auth/logout', { method: 'POST', body: { push_token: pushToken() } }).catch(() => {});
    await setToken(null);
    setOffline(false);
    setMe(null);
  };

  return <AuthContext.Provider value={{ me, ready, offline, resume, refresh, signIn, adopt, signOut, setMe }}>{children}</AuthContext.Provider>;
}

/** Accounts that sign in on the website, not in the app: the message to show them, or null for members. */
export function websiteOnly(me) {
  if (me.user.role === 'admin') return tr('Admin tools are in the web app. Sign in there instead.');
  if (me.user.role === 'agency') return tr('Agency accounts are on the website. Sign in at pairmundo.com.');
  // Community Managers run their city's meetups from the app; other ambassador accounts are on the website.
  if (me.user.role === 'ambassador' && !me.community) return tr('Ambassador accounts are on the website. Sign in at pairmundo.com.');
  return null;
}

export const useAuth = () => useContext(AuthContext);
