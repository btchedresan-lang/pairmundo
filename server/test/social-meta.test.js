import test from 'node:test';
import assert from 'node:assert/strict';
import { createMeta } from '../server/social-meta.js';

const fake = (meId) => async (url) => {
  const u = new URL(url);
  const node = u.pathname.split('/').pop();
  const body = node === 'me' ? { id: meId } : node === '17841' ? { username: 'pairmundo' } : { name: 'PairMundo', id: '1379' };
  return { ok: true, status: 200, json: async () => body };
};

test('the Meta check passes with the Page token and names the Page and Instagram', async () => {
  const meta = createMeta({ pageId: '1379', pageToken: 't', igUserId: '17841', fetchImpl: fake('1379') });
  assert.deepEqual(await meta.verify(), { page: 'PairMundo', instagram: 'pairmundo' });
});

test('the Meta check says so when the token is a user token, not the Page token', async () => {
  const meta = createMeta({ pageId: '1379', pageToken: 't', igUserId: '17841', fetchImpl: fake('999') });
  await assert.rejects(meta.verify(), (e) => /user token, not the Page token/.test(e.message) && e.auth);
});

test('Reel music: searched in Instagram\'s catalogue and attached as audio_configuration; insights add reach, saves and views', async () => {
  const seen = [];
  const fetchImpl = async (url, opts = {}) => {
    const u = new URL(url); seen.push({ path: u.pathname, q: Object.fromEntries(u.searchParams), body: opts.body ? Object.fromEntries(new URLSearchParams(opts.body)) : null });
    const node = u.pathname.split('/').slice(2).join('/');
    const body = node === 'ig_audio' ? { audio: [{ audio_id: 77, title: 'Sunny', display_artist: 'Ola', duration_in_ms: 30000 }, { title: 'no id' }] }
      : node === '17841/media' ? { id: 'c1' } : node === 'c1' ? { status_code: 'FINISHED' } : node === '17841/media_publish' ? { id: 'm1' }
      : node === 'm9' ? { like_count: 5, comments_count: 2 } : node === 'm9/insights' ? { data: [{ name: 'reach', values: [{ value: 300 }] }, { name: 'saved', values: [{ value: 4 }] }, { name: 'shares', values: [{ value: 3 }] }, { name: 'views', values: [{ value: 900 }] }] }
      : { permalink: 'https://instagram.com/p/x' };
    return { ok: true, status: 200, json: async () => body };
  };
  const meta = createMeta({ pageId: '1379', pageToken: 't', igUserId: '17841', fetchImpl, sleep: async () => {} });
  assert.deepEqual(await meta.searchMusic('upbeat pop'), [{ id: '77', title: 'Sunny', artist: 'Ola', duration_ms: 30000, trending: false }]);
  assert.deepEqual(seen[0].q.audio_type, 'music'); assert.equal(seen[0].q.user_id, '17841'); assert.equal(seen[0].q.search_query, 'upbeat pop');
  await meta.publishInstagram({ caption: 'Hi', imageUrl: 'https://x.io/r.mp4', format: 'reel', audioId: '77' });
  const create = seen.find((x) => x.path.endsWith('/17841/media'));
  assert.deepEqual(JSON.parse(create.body.audio_configuration), { audio_id: '77' });
  assert.deepEqual(await meta.postMetrics('instagram', 'm9'), { likes: 5, comments: 2, shares: 3, reach: 300, saves: 4, views: 900 });
});
