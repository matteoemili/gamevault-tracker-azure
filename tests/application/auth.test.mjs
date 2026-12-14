import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { createServer } from 'vite';

let server;
let getClientPrincipal;

before(async () => {
  server = await createServer({
    configFile: false,
    optimizeDeps: { noDiscovery: true, include: [] },
    server: { middlewareMode: true, ws: false },
  });
  ({ getClientPrincipal } = await server.ssrLoadModule('/src/lib/auth.ts'));
});

after(async () => {
  await server?.close();
});

test('reads anonymous and signed-in Static Web Apps sessions', async t => {
  const originalFetch = globalThis.fetch;
  t.after(() => { globalThis.fetch = originalFetch; });
  let payload = { clientPrincipal: null };
  globalThis.fetch = async (url, options) => {
    assert.equal(url, '/.auth/me');
    assert.equal(options.cache, 'no-store');
    return new Response(JSON.stringify(payload), { status: 200 });
  };
  assert.equal(await getClientPrincipal(), null);
  payload = { clientPrincipal: { identityProvider: 'aad', userId: '123', userDetails: 'user@example.com', userRoles: ['authenticated'] } };
  assert.deepEqual(await getClientPrincipal(), {
    identityProvider: 'aad', userId: '123', userDetails: 'user@example.com',
  });
});

test('surfaces unavailable and invalid authentication responses', async t => {
  const originalFetch = globalThis.fetch;
  t.after(() => { globalThis.fetch = originalFetch; });
  globalThis.fetch = async () => new Response('', { status: 503 });
  await assert.rejects(getClientPrincipal(), /503/);
  globalThis.fetch = async () => new Response(JSON.stringify({ clientPrincipal: {} }), { status: 200 });
  await assert.rejects(getClientPrincipal(), /Invalid authentication response/);
  globalThis.fetch = async () => new Response('<html></html>', { status: 200 });
  await assert.rejects(getClientPrincipal(), SyntaxError);
});
