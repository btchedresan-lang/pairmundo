// Meta's Graph API for PairMundo's own Facebook Page and Instagram account: publish a photo post, read new comments,
// reply to them and hide spam. The social agent (social-agent.js) decides what to do; this file only talks to Meta.
//
//   META_PAGE_ID       the Facebook Page's ID (Page → About → Page transparency, or Graph API Explorer)
//   META_PAGE_TOKEN    a long-lived Page access token with pages_manage_posts, pages_manage_engagement,
//                      pages_read_engagement, pages_read_user_engagement, and for Instagram instagram_basic,
//                      instagram_content_publish and instagram_manage_comments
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
  const call = async (method, path, params = {}) => {
    const body = new URLSearchParams({ ...Object.fromEntries(Object.entries(params).filter(([, v]) => v != null).map(([k, v]) => [k, String(v)])), access_token: pageToken });
    const res = method === 'GET' ? await fetchImpl(`${base}/${path}?${body}`) : await fetchImpl(`${base}/${path}`, { method, body, headers: { 'Content-Type': 'application/x-www-form-urlencoded' } });
    let data = null;
    try { data = await res.json(); } catch { /* not JSON */ }
    if (!res.ok || data?.error) {
      const e = data?.error || {};
      throw new MetaError(e.error_user_msg || e.message || `Meta answered ${res.status}`, { code: e.code ?? null, status: res.status });
    }
    return data;
  };
  let igName = null;
  const igUsername = async () => {
    if (!igUserId) return null;
    if (!igName) igName = (await call('GET', igUserId, { fields: 'username' })).username || null;
    return igName;
  };

  return {
    pageId, igUserId: igUserId || null,
    async verify() {
      const page = await call('GET', pageId, { fields: 'name' });
      return { page: page.name, instagram: igUserId ? await igUsername() : null };
    },
    /** A photo post on the Page. imageUrl must be public: Meta downloads it. */
    async publishFacebook({ caption, imageUrl }) {
      const r = await call('POST', `${pageId}/photos`, { url: imageUrl, message: caption, published: true });
      const id = r.post_id || r.id;
      let url = null;
      try { url = (await call('GET', id, { fields: 'permalink_url' })).permalink_url || null; } catch { /* the post is up; the link is a nice-to-have */ }
      return { id, url };
    },
    /** An Instagram feed post: make the container, wait until Meta has the picture, then publish it. */
    async publishInstagram({ caption, imageUrl }) {
      if (!igUserId) throw new MetaError('Instagram is not connected: set META_IG_USER_ID.');
      const { id: creation } = await call('POST', `${igUserId}/media`, { image_url: imageUrl, caption });
      for (let i = 0; i < 10; i++) {
        const { status_code: s } = await call('GET', creation, { fields: 'status_code' });
        if (s === 'FINISHED' || !s) break;
        if (s === 'ERROR' || s === 'EXPIRED') throw new MetaError(`Instagram couldn't use the picture (${s}).`);
        await sleep(3000);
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
    /** How a post did: reactions or likes, comments and shares. */
    async postMetrics(platform, id) {
      if (platform === 'instagram') {
        const r = await call('GET', id, { fields: 'like_count,comments_count' });
        return { likes: r.like_count || 0, comments: r.comments_count || 0, shares: 0 };
      }
      const r = await call('GET', id, { fields: 'reactions.summary(true).limit(0),comments.summary(true).limit(0),shares' });
      return { likes: r.reactions?.summary?.total_count || 0, comments: r.comments?.summary?.total_count || 0, shares: r.shares?.count || 0 };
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
