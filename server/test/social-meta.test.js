import test from 'node:test';
import assert from 'node:assert/strict';
import { createMeta } from '../server/social-meta.js';

const fake = (meId, { pageToken = null, seen = [] } = {}) => async (url) => {
  const u = new URL(url);
  const node = u.pathname.split('/').pop(); const tok = u.searchParams.get('access_token'); seen.push({ node, tok, fields: u.searchParams.get('fields') });
  // The system user's token answers as the system user; asked for the Page's token, it gets it (if it manages the Page).
  const asPage = tok === 'page-token' || meId === '1379';
  const body = node === 'debug_token' ? { data: { is_valid: true, expires_at: 0, data_access_expires_at: 0 } }
    : node === 'me' ? { id: asPage ? '1379' : meId }
    : u.searchParams.get('fields') === 'access_token' ? (pageToken ? { access_token: pageToken, id: '1379' } : { id: '1379' })
    : node === '17841' ? { username: 'pairmundo' } : { name: 'PairMundo', id: '1379' };
  return { ok: true, status: 200, json: async () => body };
};

test('the Meta check passes with the Page token and names the Page and Instagram', async () => {
  const meta = createMeta({ pageId: '1379', pageToken: 't', igUserId: '17841', fetchImpl: fake('1379') });
  assert.deepEqual(await meta.verify(), { page: 'PairMundo', instagram: 'pairmundo', token: 'page' });
  assert.equal(await meta.tokenExpiry(), 0);
});

test('a system user token (never expires) works too: the Page token is fetched with it and used from then on', async () => {
  const seen = [];
  const meta = createMeta({ pageId: '1379', pageToken: 'system', igUserId: '17841', fetchImpl: fake('555', { pageToken: 'page-token', seen }) });
  assert.deepEqual(await meta.verify(), { page: 'PairMundo', instagram: 'pairmundo', token: 'system user or person' });
  assert.ok(seen.filter((x) => x.node !== 'me' && x.fields !== 'access_token').every((x) => x.tok === 'page-token'));
});

test('the Meta check says so when the token can\'t manage the Page', async () => {
  const meta = createMeta({ pageId: '1379', pageToken: 't', igUserId: '17841', fetchImpl: fake('999') });
  await assert.rejects(meta.verify(), (e) => /can't manage the Page/.test(e.message) && e.auth);
});

test('Reel music: searched in Instagram\'s catalogue and attached as audio_configuration; insights add reach, saves and views', async () => {
  const seen = [];
  const fetchImpl = async (url, opts = {}) => {
    const u = new URL(url); seen.push({ path: u.pathname, q: Object.fromEntries(u.searchParams), body: opts.body ? Object.fromEntries(new URLSearchParams(opts.body)) : null });
    const node = u.pathname.split('/').slice(2).join('/');
    if (node === 'me') return { ok: true, status: 200, json: async () => ({ id: '1379' }) };
    const body = node === 'ig_audio' ? { audio: [{ audio_id: 77, title: 'Sunny', display_artist: 'Ola', duration_in_ms: 30000 }, { title: 'no id' }] }
      : node === '17841/media' ? { id: 'c1' } : node === 'c1' ? { status_code: 'FINISHED' } : node === '17841/media_publish' ? { id: 'm1' }
      : node === 'm9' ? { like_count: 5, comments_count: 2 } : node === 'm9/insights' ? { data: [{ name: 'reach', values: [{ value: 300 }] }, { name: 'saved', values: [{ value: 4 }] }, { name: 'shares', values: [{ value: 3 }] }, { name: 'views', values: [{ value: 900 }] }] }
      : { permalink: 'https://instagram.com/p/x' };
    return { ok: true, status: 200, json: async () => body };
  };
  const meta = createMeta({ pageId: '1379', pageToken: 't', igUserId: '17841', fetchImpl, sleep: async () => {} });
  assert.deepEqual(await meta.searchMusic('upbeat pop'), [{ id: '77', title: 'Sunny', artist: 'Ola', duration_ms: 30000, trending: false }]);
  const audio = seen.find((x) => x.path.endsWith('/ig_audio'));
  assert.deepEqual(audio.q.audio_type, 'music'); assert.equal(audio.q.user_id, '17841'); assert.equal(audio.q.search_query, 'upbeat pop');
  await meta.publishInstagram({ caption: 'Hi', imageUrl: 'https://x.io/r.mp4', format: 'reel', audioId: '77' });
  const create = seen.find((x) => x.path.endsWith('/17841/media'));
  assert.deepEqual(JSON.parse(create.body.audio_configuration), { audio_id: '77' });
  assert.deepEqual(await meta.postMetrics('instagram', 'm9'), { likes: 5, comments: 2, shares: 3, reach: 300, saves: 4, views: 900 });
});
