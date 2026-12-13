import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { createServer } from 'vite';

let server;
let HardwareRepository;
let hardwareSections;

before(async () => {
  server = await createServer({
    configFile: false,
    optimizeDeps: { noDiscovery: true, include: [] },
    server: { middlewareMode: true, ws: false },
  });
  ({ HardwareRepository, hardwareSections } = await server.ssrLoadModule('/src/lib/hardware.ts'));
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
  const item = { id: 'hardware-1', name: 'Controller', platform: 'PS2', kind: 'accessory', quantity: 2, notes: 'Black' };
  await repository.save(item);
  assert.deepEqual(await repository.list(), [item]);
  await repository.save({ ...item, quantity: 3, platform: 'PS1' });
  assert.equal((await repository.list())[0].quantity, 3);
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
  assert.equal(writes, 0);
  await assert.rejects(repository.remove('x'), /Storage unavailable/);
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
