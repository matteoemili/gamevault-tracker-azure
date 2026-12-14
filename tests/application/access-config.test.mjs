import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';

test('Static Web Apps limits application routes to invited members', async () => {
  const config = JSON.parse(await readFile(new URL('../../public/staticwebapp.config.json', import.meta.url), 'utf8'));
  const routes = config.routes;
  assert.deepEqual(routes.find(route => route.route === '/*').allowedRoles, ['member']);
  assert.equal(routes.at(-1).route, '/*');
  assert.deepEqual(routes.slice(0, -1).map(route => route.route), [
    '/.auth/login/github', '/access-denied.html',
  ]);
  assert.equal(routes[0].statusCode, 404);
  assert.equal(config.navigationFallback, undefined);
  assert.equal(config.responseOverrides['401'].redirect, '/access-denied.html');
  assert.equal(config.responseOverrides['403'].rewrite, '/access-denied.html');
  const accessPage = await readFile(new URL('../../public/access-denied.html', import.meta.url), 'utf8');
  assert.match(accessPage, /\/\.auth\/logout/);
  assert.match(accessPage, /\/\.auth\/login\/aad/);
});
