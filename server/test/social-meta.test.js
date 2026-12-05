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
