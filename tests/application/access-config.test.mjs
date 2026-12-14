import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { runInNewContext } from 'node:vm';
import { test } from 'node:test';

test('Static Web Apps limits application routes to invited members', async () => {
  const config = JSON.parse(await readFile(new URL('../../public/staticwebapp.config.json', import.meta.url), 'utf8'));
  const routes = config.routes;
  assert.deepEqual(routes.find(route => route.route === '/*').allowedRoles, ['member']);
  assert.equal(routes.at(-1).route, '/*');
  assert.deepEqual(routes.slice(0, -1).map(route => route.route), [
    '/.auth/login/github', '/access-denied.html', '/access.js',
  ]);
  assert.equal(routes[0].statusCode, 404);
  assert.equal(config.navigationFallback, undefined);
  assert.equal(config.responseOverrides['401'].redirect, '/access-denied.html');
  assert.equal(config.responseOverrides['403'].rewrite, '/access-denied.html');
});

async function renderAccount(response, search = '', initialRedirect = null) {
  const script = await readFile(new URL('../../public/access.js', import.meta.url), 'utf8');
  const nodes = Object.fromEntries(
    ['heading', 'message', 'identity', 'account', 'primary', 'logout', 'retry'].map(id => [
      id, { hidden: true, textContent: '', href: '', addEventListener(_event, handler) { this.handler = handler; } },
    ]),
  );
  const redirects = [];
  let redirectState = initialRedirect;
  const context = {
    document: { getElementById: id => nodes[id] },
    location: { origin: 'https://app.example', search, replace: path => redirects.push(path) },
    sessionStorage: {
      getItem: () => {
        if (redirectState === 'blocked') throw new Error('Storage unavailable');
        return redirectState;
      },
      setItem: (_key, value) => { redirectState = value; },
      removeItem: () => { redirectState = null; },
    },
    fetch: async (url, options) => {
      assert.equal(url, '/.auth/me');
      assert.equal(options.cache, 'no-store');
      return response;
    },
    console: { error() {}, warn() {} },
    URL,
    URLSearchParams,
  };
  runInNewContext(script, context);
  await new Promise(resolve => setImmediate(resolve));
  return { nodes, redirects, redirectState };
}

test('signed-out visitors can sign in and return to the collection', async () => {
  const { nodes, redirects, redirectState } = await renderAccount({ ok: true, json: async () => ({ clientPrincipal: null }) }, '?signed_out=1', 'pending');
  assert.deepEqual(redirects, []);
  assert.equal(redirectState, null);
  assert.equal(nodes.heading.textContent, 'You are signed out');
  assert.equal(nodes.primary.textContent, 'Sign in with Microsoft');
  const url = new URL(nodes.primary.href);
  assert.equal(url.pathname, '/.auth/login/aad');
  assert.equal(url.searchParams.get('post_login_redirect_uri'), 'https://app.example/');
  assert.equal(nodes.logout.hidden, true);
});

test('invited members are taken directly to the collection', async () => {
  const { nodes, redirects, redirectState } = await renderAccount({ ok: true, json: async () => ({
    clientPrincipal: { userDetails: 'member@example.com', userRoles: ['authenticated', 'member'] },
  }) });
  assert.deepEqual(redirects, ['/']);
  assert.equal(redirectState, 'pending');
  assert.equal(nodes.heading.textContent, 'Opening GameVault');
  assert.equal(nodes.account.textContent, 'member@example.com');
  assert.equal(nodes.primary.href, '/');
  assert.equal(nodes.primary.hidden, false);
  assert.equal(new URL(nodes.logout.href).searchParams.get('post_logout_redirect_uri'), 'https://app.example/access-denied.html?signed_out=1');
});

test('a failed automatic redirect does not loop and offers a manual retry', async () => {
  const { nodes, redirects } = await renderAccount({ ok: true, json: async () => ({
    clientPrincipal: { userDetails: 'member@example.com', userRoles: ['authenticated', 'member'] },
  }) }, '', 'pending');
  assert.deepEqual(redirects, []);
  assert.match(nodes.message.textContent, /could not open automatically/);
  assert.equal(nodes.primary.href, '/');
  assert.equal(nodes.logout.hidden, false);
});

test('members can still open the app when session storage is unavailable', async () => {
  const { nodes, redirects } = await renderAccount({ ok: true, json: async () => ({
    clientPrincipal: { userDetails: 'member@example.com', userRoles: ['authenticated', 'member'] },
  }) }, '', 'blocked');
  assert.deepEqual(redirects, []);
  assert.equal(nodes.primary.href, '/');
  assert.equal(nodes.primary.hidden, false);
});

test('uninvited and unavailable sessions show the appropriate next step', async () => {
  const { nodes: denied, redirects } = await renderAccount({ ok: true, json: async () => ({
    clientPrincipal: { userDetails: 'other@example.com', userRoles: ['authenticated'] },
  }) });
  assert.deepEqual(redirects, []);
  assert.equal(denied.heading.textContent, 'Invitation required');
  assert.equal(denied.primary.hidden, true);
  assert.equal(denied.logout.hidden, false);
  const { nodes: failed } = await renderAccount({ ok: false, status: 503 });
  assert.equal(failed.heading.textContent, 'Unable to check your account');
  assert.equal(failed.retry.hidden, false);
  const { nodes: malformed } = await renderAccount({ ok: true, json: async () => ({}) });
  assert.equal(malformed.heading.textContent, 'Unable to check your account');
});
