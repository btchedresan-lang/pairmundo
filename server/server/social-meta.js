// Meta's Graph API for PairMundo's own Facebook Page and Instagram account: publish a photo post, read new comments,
// reply to them and hide spam. The social agent (social-agent.js) decides what to do; this file only talks to Meta.
//
//   META_PAGE_ID       the Facebook Page's ID (Page → About → Page transparency, or Graph API Explorer)
//   META_PAGE_TOKEN    a Business Manager system user's token (never expires; the Page token is fetched with it), or a
//                      long-lived Page access token, with pages_manage_posts, pages_manage_engagement,
//                      pages_read_engagement, pages_read_user_engagement, and for Instagram instagram_basic,
//                      instagram_content_publish and instagram_manage_comments; for DMs also pages_messaging and instagram_manage_messages
//   META_IG_USER_ID    the Instagram professional account linked to the Page (optional: Facebook only without it)
//   META_GRAPH_VERSION the Graph API version, v25.0 unless set
//
// Without META_PAGE_ID and META_PAGE_TOKEN, createMeta() returns null and the agent only writes drafts to post by hand.
// Facebook groups can't be posted to by any app since Meta removed the Groups API in April 2024, so groups stay manual.

export class MetaError extends Error {
  constructor(message, { code = null, status = null } = {}) { super(message); this.code = code; this.status = status; }
  /** The token expired, was revoked, or lacks a permission: no retry helps until Badji renews it. */
  get auth() { return this.code === 190 || this.code === 10 || this.code === 200 || (this.code >= 200 && this.code < 300) || this.status === 401; }
}

export function createMeta({ pageId = process.env.META_PAGE_ID, pageToken = process.env.META_PAGE_TOKEN, igUserId = process.env.META_IG_USER_ID,
  version = process.env.META_GRAPH_VERSION || 'v25.0', fetchImpl = (...a) => fetch(...a), sleep = (ms) => new Promise((r) => setTimeout(r, ms)) } = {}) {
  if (!pageId || !pageToken) return null;
  const base = `https://graph.facebook.com/${version}`;
  // META_PAGE_TOKEN may be the Page token itself, or a token for someone who manages the Page: best a Business Manager
  // system user's token, which never expires. Then the Page token is fetched with it once (it never expires either).
  let token = pageToken; let tokenKind = null;
  const pageTokenReady = async () => {
    if (tokenKind) return;
    const me = await raw('GET', 'me', { fields: 'id' }, pageToken);
    if (String(me.id) === String(pageId)) { tokenKind = 'page'; return; }
    let page = null;
    try { page = await raw('GET', pageId, { fields: 'access_token' }, pageToken); } catch (e) { if (!e.auth) throw e; }
    if (!page?.access_token) {
      throw new MetaError("META_PAGE_TOKEN belongs to a person or system user that can't manage the Page. Give the system user the Page (full control) in Business settings, or use the Page token from me/accounts.", { code: 190 });
    }
    token = page.access_token; tokenKind = 'system user or person';
  };
  const raw = async (method, path, params, tok) => {
    const body = new URLSearchParams({ ...Object.fromEntries(Object.entries(params).filter(([, v]) => v != null).map(([k, v]) => [k, String(v)])), access_token: tok });
    const res = method === 'GET' ? await fetchImpl(`${base}/${path}?${body}`) : await fetchImpl(`${base}/${path}`, { method, body, headers: { 'Content-Type': 'application/x-www-form-urlencoded' } });
    let data = null;
    try { data = await res.json(); } catch { /* not JSON */ }
    if (!res.ok || data?.error) {
      const e = data?.error || {};
      throw new MetaError(e.error_user_msg || e.message || `Meta answered ${res.status}`, { code: e.code ?? null, status: res.status });
    }
    return data;
  };
  const call = async (method, path, params = {}) => { await pageTokenReady(); return raw(method, path, params, token); };
  let igName = null;
  const igUsername = async () => {
    if (!igUserId) return null;
    if (!igName) igName = (await call('GET', igUserId, { fields: 'username' })).username || null;
    return igName;
  };

  return {
    pageId, igUserId: igUserId || null,
    async verify() {
      tokenKind = null; token = pageToken; // check afresh: the token may have been replaced or revoked
      const page = await call('GET', pageId, { fields: 'name' });
      return { page: page.name, instagram: igUserId ? await igUsername() : null, token: tokenKind };
    },
    /**
     * When the token in META_PAGE_TOKEN stops working, in ms since 1970: the earlier of its expiry and its data-access
     * expiry; 0 when it never expires; null when Meta won't say.
     */
    async tokenExpiry() {
      try {
        const d = (await raw('GET', 'debug_token', { input_token: pageToken }, pageToken)).data || {};
        if (d.is_valid === false) return Date.now() - 1;
        const at = [d.expires_at, d.data_access_expires_at].map(Number).filter((n) => n > 0);
        return at.length ? Math.min(...at) * 1000 : 0;
      } catch { return null; }
    },
    /** A feed post, Story or Reel on the Page. imageUrl (a JPEG, or an MP4 for a Reel) must be public: Meta downloads it. */
    async publishFacebook({ caption, imageUrl, format = 'post' }) {
      if (format === 'story') {
        const { id: photo } = await call('POST', `${pageId}/photos`, { url: imageUrl, published: false });
        const r = await call('POST', `${pageId}/photo_stories`, { photo_id: photo });
        return { id: r.post_id || photo, url: null };
      }
      if (format === 'reel') {
        const { video_id: video } = await call('POST', `${pageId}/video_reels`, { upload_phase: 'start' });
        const up = await fetchImpl(`https://rupload.facebook.com/video-upload/${version}/${video}`, { method: 'POST', headers: { Authorization: `OAuth ${pageToken}`, file_url: imageUrl } });
        let upData = null; try { upData = await up.json(); } catch { /* not JSON */ }
        if (!up.ok || upData?.error) throw new MetaError(upData?.error?.message || `The Reel upload failed (${up.status}).`, { code: upData?.error?.code ?? null, status: up.status });
        await call('POST', `${pageId}/video_reels`, { upload_phase: 'finish', video_id: video, video_state: 'PUBLISHED', description: caption });
        return { id: video, url: `https://www.facebook.com/reel/${video}` };
      }
      const r = await call('POST', `${pageId}/photos`, { url: imageUrl, message: caption, published: true });
      const id = r.post_id || r.id;
      let url = null;
      try { url = (await call('GET', id, { fields: 'permalink_url' })).permalink_url || null; } catch { /* the post is up; the link is a nice-to-have */ }
      return { id, url };
    },
    /** An Instagram feed post: make the container, wait until Meta has the picture, then publish it. */
    async publishInstagram({ caption, imageUrl, format = 'post', audioId = null }) {
      if (!igUserId) throw new MetaError('Instagram is not connected: set META_IG_USER_ID.');
      // A Reel can carry a track from Instagram's own licensed music (the Audio API): Meta wants it as a JSON string.
      const params = format === 'story' ? { media_type: 'STORIES', image_url: imageUrl }
        : format === 'reel' ? { media_type: 'REELS', video_url: imageUrl, caption, share_to_feed: true, ...(audioId ? { audio_configuration: JSON.stringify({ audio_id: String(audioId) }) } : {}) }
          : { image_url: imageUrl, caption };
      const { id: creation } = await call('POST', `${igUserId}/media`, params);
      // Pictures are ready in seconds; videos can take a couple of minutes.
      for (let i = 0; i < (format === 'reel' ? 40 : 10); i++) {
        const { status_code: s } = await call('GET', creation, { fields: 'status_code' });
        if (s === 'FINISHED' || !s) break;
        if (s === 'ERROR' || s === 'EXPIRED') throw new MetaError(`Instagram couldn't use the picture (${s}).`);
        await sleep(format === 'reel' ? 5000 : 3000);
      }
      const { id } = await call('POST', `${igUserId}/media_publish`, { creation_id: creation });
      let url = null;
      try { url = (await call('GET', id, { fields: 'permalink' })).permalink || null; } catch { /* fine */ }
      return { id, url };
    },
    /** Comments on the Page's recent posts (replies included), leaving out the Page's own. */
    async facebookComments() {
      const r = await call('GET', `${pageId}/feed`, { limit: 15,
        fields: 'id,message,permalink_url,created_time,comments.limit(50).filter(stream).order(reverse_chronological){id,from{id,name},message,created_time,parent{id}}' });
      const out = [];
      for (const post of r.data || []) {
        for (const c of post.comments?.data || []) {
          if (!c.message || c.from?.id === pageId) continue;
          out.push({ platform: 'facebook', id: c.id, post_id: post.id, post_text: post.message || '', post_url: post.permalink_url || null, parent_id: c.parent?.id || null,
            author: c.from?.name || 'Someone', author_id: c.from?.id || null, text: c.message, at: c.created_time });
        }
      }
      return out;
    },
    /** Comments and replies on the Instagram account's recent posts, leaving out its own. */
    async instagramComments() {
      if (!igUserId) return [];
      const me = await igUsername();
      const r = await call('GET', `${igUserId}/media`, { limit: 15,
        fields: 'id,caption,permalink,timestamp,comments.limit(50){id,text,username,timestamp,replies.limit(50){id,text,username,timestamp}}' });
      const out = [];
      for (const m of r.data || []) {
        for (const c of m.comments?.data || []) {
          const add = (x, parent) => { if (x.text && x.username !== me) out.push({ platform: 'instagram', id: x.id, post_id: m.id, post_text: m.caption || '', post_url: m.permalink || null, parent_id: parent, author: x.username || 'someone', author_id: x.username || null, text: x.text, at: x.timestamp }); };
          add(c, null);
          for (const rep of c.replies?.data || []) add(rep, c.id);
        }
      }
      return out;
    },
    /**
     * Music Instagram lets apps put on a Reel: tracks for a search, or what's trending now when there's no search.
     * Only tracks cleared for third-party publishing come back, and the list depends on the account's country.
     */
    async searchMusic(query = '') {
      if (!igUserId) return [];
      const r = await call('GET', 'ig_audio', { audio_type: 'music', user_id: igUserId, ...(query ? { search_query: String(query).slice(0, 100) } : {}) });
      return (r.audio || r.data || []).filter((a) => a.audio_id).map((a) => ({ id: String(a.audio_id), title: a.title || '', artist: a.display_artist || '',
        duration_ms: a.duration_in_ms || null, trending: !query }));
    },
    /** How a post did: reactions or likes, comments and shares, and for Instagram also reach, saves and views. */
    async postMetrics(platform, id) {
      if (platform === 'instagram') {
        const r = await call('GET', id, { fields: 'like_count,comments_count' });
        const out = { likes: r.like_count || 0, comments: r.comments_count || 0, shares: 0 };
        try {
          const ins = await call('GET', `${id}/insights`, { metric: 'reach,saved,shares,views' });
          for (const x of ins.data || []) {
            const v = x.values?.[0]?.value ?? x.total_value?.value ?? 0;
            if (x.name === 'reach') out.reach = v; else if (x.name === 'saved') out.saves = v; else if (x.name === 'shares') out.shares = v; else if (x.name === 'views') out.views = v;
          }
        } catch { /* insights need instagram_manage_insights; the counts above still work without it */ }
        return out;
      }
      const r = await call('GET', id, { fields: 'reactions.summary(true).limit(0),comments.summary(true).limit(0),shares' });
      return { likes: r.reactions?.summary?.total_count || 0, comments: r.comments?.summary?.total_count || 0, shares: r.shares?.count || 0 };
    },
    /** New private messages on Messenger and Instagram, leaving out the Page's own. */
    async directMessages() {
      const out = [];
      for (const platform of igUserId ? ['messenger', 'instagram'] : ['messenger']) {
        const r = await call('GET', `${pageId}/conversations`, { platform, limit: 20, fields: 'id,updated_time,messages.limit(5){id,message,from,created_time}' });
        for (const conv of r.data || []) {
          for (const m of conv.messages?.data || []) {
            const from = m.from || {};
            if (!m.message || from.id === pageId || (igUserId && from.id === igUserId)) continue;
            out.push({ platform, kind: 'dm', id: m.id, thread_id: conv.id, author: from.name || from.username || 'Someone', author_id: from.id || null, text: m.message, at: m.created_time });
          }
        }
      }
      return out;
    },
    /** A reply in a private conversation. Meta only allows it within 24 hours of their last message. */
    async sendMessage(recipientId, text) {
      const r = await call('POST', `${pageId}/messages`, { recipient: JSON.stringify({ id: recipientId }), messaging_type: 'RESPONSE', message: JSON.stringify({ text }) });
      return { id: r.message_id || null };
    },
    async reply(platform, commentId, message) {
      const r = platform === 'instagram' ? await call('POST', `${commentId}/replies`, { message }) : await call('POST', `${commentId}/comments`, { message });
      return { id: r.id };
    },
    async hide(platform, commentId) {
      await call('POST', commentId, platform === 'instagram' ? { hide: true } : { is_hidden: true });
      return { ok: true };
    },
  };
}
