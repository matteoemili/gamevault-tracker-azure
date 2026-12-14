import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

let server;
let HardwareRepository;
let hardwareSections;
let matchesHardwareFilters;
let HardwareCard;
let HardwareCollection;
let ThemeProvider;

before(async () => {
  server = await createServer({
    configFile: false,
    optimizeDeps: { noDiscovery: true, include: [] },
    resolve: { alias: { '@': fileURLToPath(new URL('../../src', import.meta.url)) } },
    ssr: { noExternal: ['lucide-react'] },
    server: { middlewareMode: true, ws: false },
  });
  ({ HardwareRepository, hardwareSections, matchesHardwareFilters } = await server.ssrLoadModule('/src/lib/hardware.ts'));
  ({ HardwareCard } = await server.ssrLoadModule('/src/components/HardwareCard.tsx'));
  ({ HardwareCollection } = await server.ssrLoadModule('/src/components/HardwareCollection.tsx'));
  ({ ThemeProvider } = await server.ssrLoadModule('/src/contexts/theme-context.tsx'));
});

after(async () => {
  await server?.close();
});

test('hardware CRUD uses its own partition without affecting games', async () => {
  const game = { PartitionKey: 'default', RowKey: 'game-1', data: '{"name":"Game"}' };
  const rows = new Map([['default/game-1', game]]);
  const service = {
    async queryEntities(table, options) {
      assert.equal(table, 'games');
      assert.equal(options.filter, "PartitionKey eq 'hardware'");
      return [...rows.values()].filter(row => row.PartitionKey === 'hardware');
    },
    async upsertEntity(table, entity) {
      assert.equal(table, 'games');
      rows.set(`${entity.PartitionKey}/${entity.RowKey}`, entity);
    },
    async deleteEntity(table, partition, id) {
      assert.equal(table, 'games');
      rows.delete(`${partition}/${id}`);
    },
  };
  const repository = new HardwareRepository(service, 'games');
  const item = { id: 'hardware-1', name: 'Controller', platform: 'PS2', kind: 'accessory', quantity: 2,
    purchasePrice: 19.99, coverUrl: 'https://example.com/controller.jpg', notes: 'Black' };
  await repository.save(item);
  assert.deepEqual(await repository.list(), [item]);
  await repository.save({ ...item, serial: 'ABC-123' });
  assert.deepEqual(await repository.list(), [{ ...item, serial: 'ABC-123' }]);
  await repository.save({ ...item, acquired: false, priority: true });
  assert.deepEqual(await repository.list(), [{ ...item, acquired: false, priority: true }]);
  await repository.save({ ...item, quantity: 3, platform: 'PS1', purchasePrice: undefined, coverUrl: undefined });
  assert.deepEqual(await repository.list(), [{ id: 'hardware-1', name: 'Controller', platform: 'PS1',
    kind: 'accessory', quantity: 3, notes: 'Black' }]);
  await repository.remove(item.id);
  assert.deepEqual(await repository.list(), []);
  assert.deepEqual([...rows.values()], [game]);
});

test('hardware rejects invalid or corrupt records and propagates storage failures', async () => {
  let writes = 0;
  const service = {
    async queryEntities() { return [{ RowKey: 'x', data: '{' }]; },
    async upsertEntity() { writes++; },
    async deleteEntity() { throw new Error('Storage unavailable'); },
  };
  const repository = new HardwareRepository(service, 'games');
  await assert.rejects(repository.list(), /invalid data/);
  await assert.rejects(repository.save({ id: 'x', name: 'Controller', platform: 'PS2', kind: 'accessory', quantity: 0 }), /valid hardware/);
  await assert.rejects(repository.save({ id: 'x', name: 'Controller', platform: 'PS2', kind: 'accessory', quantity: 1, serial: 123 }), /valid hardware/);
  await assert.rejects(repository.save({ id: 'x', name: 'Controller', platform: 'PS2', kind: 'accessory', quantity: 1, acquired: 'no' }), /valid hardware/);
  await assert.rejects(repository.save({ id: 'x', name: 'Controller', platform: 'PS2', kind: 'accessory', quantity: 1, priority: 'yes' }), /valid hardware/);
  assert.equal(writes, 0);
  await assert.rejects(repository.remove('x'), /Storage unavailable/);
});

test('hardware accepts free items and rejects invalid prices or image URLs', async () => {
  let writes = 0;
  const service = {
    async queryEntities() { return []; },
    async upsertEntity() { writes++; },
    async deleteEntity() {},
  };
  const repository = new HardwareRepository(service, 'games');
  const item = { id: '1', name: 'Console', platform: 'PS1', kind: 'console', quantity: 1 };
  await repository.save({ ...item, purchasePrice: 0, coverUrl: 'HTTPS://example.com/image.jpg' });
  await assert.rejects(repository.save({ ...item, purchasePrice: -1 }), /valid hardware/);
  await assert.rejects(repository.save({ ...item, purchasePrice: Infinity }), /valid hardware/);
  await assert.rejects(repository.save({ ...item, coverUrl: 'javascript:alert(1)' }), /valid hardware/);
  assert.equal(writes, 1);
});

test('hardware sections cover custom platforms and retain removed categories', () => {
  const categories = [{ id: 'PS1', name: 'PlayStation' }, { id: 'CUSTOM', name: 'Custom console' }];
  const items = [
    { id: '1', name: 'Console', platform: 'OLD', kind: 'console', quantity: 1 },
    { id: '2', name: 'Controller', platform: 'OLD', kind: 'accessory', quantity: 2 },
  ];
  assert.deepEqual(hardwareSections(categories, items), [
    { id: 'PS1', name: 'PlayStation', removed: false },
    { id: 'CUSTOM', name: 'Custom console', removed: false },
    { id: 'OLD', name: 'OLD (removed category)', removed: true },
  ]);
});

test('hardware search and ownership filters work together', () => {
  const console = { id: '1', name: 'PlayStation', platform: 'PS1', kind: 'console', quantity: 1, notes: 'Silver edition' };
  const accessory = { id: '2', name: 'Controller', platform: 'PS1', kind: 'accessory', quantity: 1, notes: 'Silver', acquired: false, priority: true };
  assert.equal(matchesHardwareFilters(console, ' SILVER ', 'owned'), true);
  assert.equal(matchesHardwareFilters(accessory, ' SILVER ', 'owned'), false);
  assert.equal(matchesHardwareFilters(accessory, 'silver', 'wanted'), true);
  assert.equal(matchesHardwareFilters(accessory, 'silver', 'priority'), true);
  assert.equal(matchesHardwareFilters({ ...accessory, priority: false }, '', 'priority'), false);
  assert.equal(matchesHardwareFilters({ ...accessory, acquired: true }, '', 'priority'), false);
  assert.equal(matchesHardwareFilters(accessory, 'accessory', 'all'), true);
  assert.equal(matchesHardwareFilters(console, 'controller', 'all'), false);
});

test('hardware cards retain details and actions across all themes', () => {
  const previousStorage = globalThis.localStorage;
  const item = { id: '1', name: 'Controller', platform: 'OLD', kind: 'accessory', quantity: 2,
    serial: 'ABC-123', purchasePrice: 0, coverUrl: 'https://example.com/image.jpg', notes: 'Special edition' };
  try {
    for (const theme of ['clean-minimal', 'neon-arcade', 'retro-collector', 'dashboard-pro']) {
      globalThis.localStorage = { getItem: key => key === 'gamevault-theme' ? theme : null };
      const html = renderToStaticMarkup(React.createElement(ThemeProvider, null,
        React.createElement(HardwareCard, { item, available: true, onEdit() {}, onDelete() {} })));
      for (const expected of ['game-card', 'status-owned', 'Controller', 'ABC-123', '£0.00',
        'Special edition', 'https://example.com/image.jpg', 'Edit Controller', 'Delete Controller']) {
        assert.ok(html.includes(expected), `${theme} should include ${expected}`);
      }
      assert.match(html, /<button[^>]*aria-label="View Controller details"[^>]*aria-haspopup="dialog"[^>]*>[\s\S]*?<img[^>]*alt="Controller image"[^>]*>[\s\S]*?<\/button>/);
      assert.match(html, /accessory/i);
      assert.match(html, /OLD/);
      assert.match(html.replace(/<[^>]*>/g, ''), /quantity:\s*2/i);
      const singleHtml = renderToStaticMarkup(React.createElement(ThemeProvider, null,
        React.createElement(HardwareCard, { item: { ...item, quantity: 1 }, available: true, onEdit() {}, onDelete() {} })));
      assert.doesNotMatch(singleHtml, /quantity/i, `${theme} should hide quantity for a single item`);
      const priorityHtml = renderToStaticMarkup(React.createElement(ThemeProvider, null,
        React.createElement(HardwareCard, { item: { ...item, acquired: false, priority: true }, available: true, onEdit() {}, onDelete() {} })));
      assert.match(priorityHtml, /status-priority/);
      assert.match(priorityHtml, /priority/i);
      const wantedHtml = renderToStaticMarkup(React.createElement(ThemeProvider, null,
        React.createElement(HardwareCard, { item: { ...item, acquired: false }, available: true, onEdit() {}, onDelete() {} })));
      assert.match(wantedHtml, /status-wanted/);
      const placeholderHtml = renderToStaticMarkup(React.createElement(ThemeProvider, null,
        React.createElement(HardwareCard, { item: { ...item, coverUrl: undefined }, available: false, onEdit() {}, onDelete() {} })));
      assert.match(placeholderHtml, /<button[^>]*aria-label="View Controller details"[^>]*aria-haspopup="dialog"[^>]*>/);
    }
  } finally {
    if (previousStorage === undefined) delete globalThis.localStorage;
    else globalThis.localStorage = previousStorage;
  }
});

test('hardware collection shows one unlabelled grid and filters by platform', () => {
  const categories = [{ id: 'PS1', name: 'PlayStation' }, { id: 'PS2', name: 'PlayStation 2' }];
  const items = [
    { id: '1', name: 'Console', platform: 'PS1', kind: 'console', quantity: 1 },
    { id: '2', name: 'Controller', platform: 'PS2', kind: 'accessory', quantity: 2 },
    { id: '3', name: 'Legacy', platform: 'OLD', kind: 'console', quantity: 1 },
  ];
  const render = platform => renderToStaticMarkup(React.createElement(ThemeProvider, null,
    React.createElement(HardwareCollection, {
      categories, items, platform, search: '', status: 'all', addOpen: false, loading: false,
      saving: false, onAddClose() {}, onRetry() {}, onSave() {}, onDelete() {},
    })));
  const all = render('all');
  assert.match(all, /Console/);
  assert.match(all, /Controller/);
  assert.match(all, /Legacy/);
  assert.doesNotMatch(all, /\/ Hardware/);
  assert.doesNotMatch(all, />Add</);
  const filtered = render('PS2');
  assert.match(filtered, /Controller/);
  assert.doesNotMatch(filtered, /Legacy|>Console</);
});
