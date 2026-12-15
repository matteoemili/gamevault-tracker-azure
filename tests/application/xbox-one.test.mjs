import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

let server;
let categories;
let types;
let suggestions;
let csv;
let covers;
let xboxCovers;
let Calendar;

before(async () => {
  server = await createServer({
    configFile: false,
    optimizeDeps: { noDiscovery: true, include: [] },
    resolve: {
      alias: { '@': fileURLToPath(new URL('../../src', import.meta.url)) },
    },
    server: { middlewareMode: true },
  });
  [categories, types, suggestions, csv, covers, xboxCovers, { Calendar }] = await Promise.all([
    server.ssrLoadModule('/src/lib/categories.ts'),
    server.ssrLoadModule('/src/lib/types.ts'),
    server.ssrLoadModule('/src/lib/platform-suggestions.ts'),
    server.ssrLoadModule('/src/lib/csv.ts'),
    server.ssrLoadModule('/src/lib/covers.ts'),
    server.ssrLoadModule('/src/lib/xbox-covers.ts'),
    server.ssrLoadModule('/src/components/ui/calendar.tsx'),
  ]);
});

after(async () => {
  await server?.close();
});

test('Xbox One is a separate default platform from the original Xbox', () => {
  const xboxOne = categories.DEFAULT_CATEGORIES.filter(category => category.id === 'XBOXONE');
  assert.equal(xboxOne.length, 1);
  assert.deepEqual(xboxOne[0], categories.XBOX_ONE_CATEGORY);
  assert.equal(xboxOne[0].name, types.PLATFORM_NAMES.XBOXONE);
  assert.equal(xboxOne[0].logoUrl, types.PLATFORM_LOGOS.XBOXONE);
  assert.equal(categories.DEFAULT_CATEGORIES.find(category => category.id === 'XBOX').name, 'Xbox');
});

test('Xbox One has exactly three unique suggestions, not saved game records', () => {
  const platformSuggestions = suggestions.PLATFORM_SUGGESTIONS.XBOXONE;
  const titles = [...platformSuggestions.topRated, ...platformSuggestions.mostCollectible];
  assert.deepEqual(titles, [
    'Halo: The Master Chief Collection',
    'Forza Horizon 4',
    'Gears 5',
  ]);
  assert.equal(new Set(titles).size, 3);
  assert.ok(titles.every(title => typeof title === 'string'));
});

test('CSV round-trips Xbox One games without changing ownership or original Xbox', () => {
  const games = [
    { id: 'one', name: 'Xbox One example', platform: 'XBOXONE', acquired: false },
    { id: 'original', name: 'Xbox example', platform: 'XBOX', acquired: true },
  ];
  const parsed = csv.parseCSV(
    csv.exportGamesToCSV(games),
    categories.DEFAULT_CATEGORIES.map(category => category.id),
  );
  assert.deepEqual(parsed.errors, []);
  assert.deepEqual(
    parsed.games.map(({ name, platform, acquired }) => ({ name, platform, acquired })),
    games.map(({ name, platform, acquired }) => ({ name, platform, acquired })),
  );
});

test('Xbox One uses placeholder covers without affecting supported serial lookups', () => {
  assert.equal(covers.buildCoverUrl('XBOXONE', 'EXAMPLE'), null);
  assert.equal(covers.buildCoverUrl('PS1', 'sces00001'),
    'https://raw.githubusercontent.com/xlenore/psx-covers/main/covers/default/SCES-00001.jpg');
});

test('Xbox covers try title, serial, then custom URL; other platforms keep serial first', () => {
  const automatic = covers.buildCoverUrl('PS1', 'sces00001');
  const custom = 'https://example.com/cover.jpg';
  const xboxAutomatic = 'https://raw.githubusercontent.com/igiteam/xbox-covers/master/titles/MS/004/cover_front_thumbnail.jpg';
  const xboxTitle = 'https://raw.githubusercontent.com/igiteam/xbox-covers/master/titles/MS/100/cover_front_thumbnail.jpg';
  assert.deepEqual(covers.coverCandidates('PS1', 'sces00001', custom), [automatic, custom]);
  assert.deepEqual(covers.coverCandidates('PS1', 'sces00001'), [automatic]);
  assert.deepEqual(covers.coverCandidates('XBOX', 'MS00402A', custom, xboxAutomatic), [xboxAutomatic, custom]);
  assert.deepEqual(covers.coverCandidates('XBOX', 'MS00402A', custom, xboxAutomatic, xboxTitle), [xboxTitle, xboxAutomatic, custom]);
  assert.deepEqual(covers.coverCandidates('XBOX', 'MS00402A', custom, xboxAutomatic, xboxAutomatic), [xboxAutomatic, custom]);
  assert.deepEqual(covers.coverCandidates('PS1', 'sces00001', custom, xboxAutomatic, xboxTitle), [automatic, custom]);
  assert.deepEqual(covers.coverCandidates('XBOX', '4d530004', undefined, xboxAutomatic), [xboxAutomatic]);
  assert.deepEqual(covers.coverCandidates('PC', undefined, custom), [custom]);
  assert.deepEqual(covers.coverCandidates('PC'), []);
  assert.deepEqual(covers.coverCandidates('PS1', 'sces00001', automatic), [automatic]);
  assert.deepEqual(covers.coverCandidates('PS1', 'sces00001', 'javascript:alert(1)'), [automatic]);
});

test('Xbox cover lookup matches complete titles, handles aliases and falls back to serial', async () => {
  const originalFetch = globalThis.fetch;
  let requests = 0;
  const catalog = [
    {
      title: 'Halo: Combat Evolved',
      serial: '4d530004',
      cover_url: 'https://raw.githubusercontent.com/igiteam/xbox-covers/master/titles/MS/004/cover_front_thumbnail.jpg',
    },
    {
      title: 'Halo 2',
      serial: '4d530064',
      cover_url: 'https://raw.githubusercontent.com/igiteam/xbox-covers/master/titles/MS/100/cover_front_thumbnail.jpg',
    },
    {
      title: 'Halo: Combat Evolved',
      serial: 'invalid',
      cover_url: 'https://example.com/not-from-the-catalog.jpg',
    },
    {
      title: 'Blinx 2: Battle of Time & Space ~ Blinx 2: Masters of Time & Space',
      serial: '4d530065',
      cover_url: 'https://raw.githubusercontent.com/igiteam/xbox-covers/master/titles/MS/101/cover_front_thumbnail.jpg',
    },
    {
      title: 'Duplicate',
      serial: '4d530001',
      cover_url: 'https://raw.githubusercontent.com/igiteam/xbox-covers/master/titles/MS/001/cover_front_thumbnail.jpg',
    },
    {
      title: 'Duplicate',
      serial: '4d530002',
      cover_url: 'https://raw.githubusercontent.com/igiteam/xbox-covers/master/titles/MS/002/cover_front_thumbnail.jpg',
    },
  ];
  globalThis.fetch = async () => {
    requests++;
    return requests === 1
      ? new Response('', { status: 503 })
      : new Response(JSON.stringify(catalog), { status: 200 });
  };

  try {
    const halo = 'https://raw.githubusercontent.com/igiteam/xbox-covers/master/titles/MS/004/cover_front_thumbnail.jpg';
    const halo2 = 'https://raw.githubusercontent.com/igiteam/xbox-covers/master/titles/MS/100/cover_front_thumbnail.jpg';
    assert.deepEqual(await xboxCovers.findXboxCovers('   ', 'not-a-title-id'), {});
    assert.equal(requests, 0);
    await assert.rejects(xboxCovers.findXboxCovers('Halo 2'), /503/);
    assert.deepEqual(await xboxCovers.findXboxCovers(' HALO: Combat Evolved ', 'MS10010W'), { titleUrl: halo, serialUrl: halo2 });
    assert.equal((await xboxCovers.findXboxCovers('Halo', '0x4D530004')).serialUrl, halo);
    assert.equal((await xboxCovers.findXboxCovers('Halo', 'MS00402A')).titleUrl, undefined);
    assert.equal((await xboxCovers.findXboxCovers('', 'MS-004')).serialUrl, halo);
    assert.match((await xboxCovers.findXboxCovers('Blinx 2: Masters of Time & Space')).titleUrl, /MS\/101/);
    assert.equal((await xboxCovers.findXboxCovers('Duplicate', 'MS-004')).titleUrl, undefined);
    assert.equal((await xboxCovers.findXboxCovers('Duplicate', 'MS-004')).serialUrl, halo);
    const results = await xboxCovers.searchXboxCovers('HALO combat');
    assert.deepEqual(results.map(({ title, serial }) => ({ title, serial })), [
      { title: 'Halo: Combat Evolved', serial: '4d530004' },
    ]);
    assert.equal((await xboxCovers.findXboxCoverBySerial('0x4D530004'))?.title, 'Halo: Combat Evolved');
    assert.equal((await xboxCovers.findXboxCoverBySerial('MS00402A'))?.title, 'Halo: Combat Evolved');
    assert.equal((await xboxCovers.findXboxCoverBySerial('MS-004'))?.title, 'Halo: Combat Evolved');
    assert.equal(await xboxCovers.findXboxCoverBySerial('not-a-title-id'), undefined);
    assert.deepEqual(await xboxCovers.searchXboxCovers('   '), []);
    assert.equal(requests, 2);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('hardware CSV exports all details and escapes special characters', () => {
  const csvText = csv.exportHardwareToCSV([
    { id: '1', name: 'Controller, "special"', platform: 'PS2', kind: 'accessory', quantity: 2,
      serial: 'A,B', purchasePrice: 0, coverUrl: 'https://example.com/image.jpg',
      notes: 'First line\r\nSecond line' },
    { id: '2', name: 'Console', platform: 'CUSTOM', kind: 'console', quantity: 1 },
  ]);
  assert.equal(csvText, 'Name,Platform,Type,Quantity,Serial,Purchase Price,Image URL,Notes,Acquired,Priority\n' +
    '"Controller, ""special""",PS2,accessory,2,"A,B",0,https://example.com/image.jpg,"First line\r\nSecond line",Yes,No\n' +
    'Console,CUSTOM,console,1,,,,,Yes,No');
  assert.equal(csv.exportHardwareToCSV([]), 'Name,Platform,Type,Quantity,Serial,Purchase Price,Image URL,Notes,Acquired,Priority');
});

test('hardware CSV template can be filled and imported', () => {
  const template = csv.generateBlankHardwareCSV();
  assert.equal(template, csv.exportHardwareToCSV([]) + '\n');
  const result = csv.parseHardwareCSV(template + 'Console,PS2,console,1,S-1,12.5,https://example.com/image.jpg,Working\n');
  assert.deepEqual(result.errors, []);
  const { id, ...item } = result.items[0];
  assert.ok(id);
  assert.deepEqual(item, {
    name: 'Console', platform: 'PS2', kind: 'console', quantity: 1,
    serial: 'S-1', purchasePrice: 12.5, coverUrl: 'https://example.com/image.jpg', notes: 'Working',
  });
});

test('hardware CSV imports exported records including multiline fields and removed platforms', () => {
  const items = [
    { id: '1', name: 'Controller, "special"', platform: 'PS2', kind: 'accessory', quantity: 2,
      serial: 'A,B', purchasePrice: 0, coverUrl: 'https://example.com/image.jpg',
      notes: 'First line\r\nSecond line' },
    { id: '2', name: 'Console', platform: 'REMOVED', kind: 'console', quantity: 1, purchasePrice: 1e-7 },
  ];
  const result = csv.parseHardwareCSV('\uFEFF' + csv.exportHardwareToCSV(items));
  assert.deepEqual(result.errors, []);
  assert.deepEqual(result.items.map(({ id, ...item }) => Object.fromEntries(
    Object.entries(item).filter(([, value]) => value !== undefined)
  )), items.map(({ id, ...item }) => ({ ...item, acquired: true, priority: false })));
  assert.notEqual(result.items[0].id, result.items[1].id);
  const reordered = csv.parseHardwareCSV('Quantity,Type,Platform,Name\r\n1,CONSOLE,PS1,Example\r\n');
  assert.deepEqual(reordered.errors, []);
  assert.equal(reordered.items[0].name, 'Example');
  assert.equal(reordered.items[0].kind, 'console');
});

test('hardware CSV preserves ownership and priority and accepts legacy files', () => {
  const items = [
    { id: '1', name: 'Wanted', platform: 'PS2', kind: 'console', quantity: 1, acquired: false, priority: true },
    { id: '2', name: 'Owned', platform: 'PS2', kind: 'accessory', quantity: 1, acquired: true, priority: false },
  ];
  const result = csv.parseHardwareCSV(csv.exportHardwareToCSV(items));
  assert.deepEqual(result.errors, []);
  assert.deepEqual(result.items.map(({ acquired, priority }) => ({ acquired, priority })),
    [{ acquired: false, priority: true }, { acquired: true, priority: false }]);
  const legacy = csv.parseHardwareCSV('Name,Platform,Type,Quantity\nOld,PS1,console,1');
  assert.deepEqual(legacy.errors, []);
  assert.notEqual(legacy.items[0].acquired, false);
  assert.match(csv.parseHardwareCSV('Name,Platform,Type,Quantity,Acquired,Priority\nBad,PS1,console,1,maybe,other').errors[0], /acquired.*priority/);
});

test('hardware CSV reports invalid headers, rows, and malformed quoting', () => {
  assert.match(csv.parseHardwareCSV('Name,Platform\nA,PS1').errors.join(' '), /Missing required column: type/);
  assert.match(csv.parseHardwareCSV('Name,Name,Platform,Type,Quantity\nA,B,PS1,console,1').errors.join(' '), /Duplicate column/);
  const result = csv.parseHardwareCSV('Name,Platform,Type,Quantity,Purchase Price,Image URL\n' +
    'Bad,PS1,other,0,-1,javascript:alert(1)\nGood,PS2,console,1,,');
  assert.equal(result.items.length, 1);
  assert.match(result.errors[0], /Line 2:.*type.*quantity.*purchase price.*image URL/);
  assert.match(csv.parseHardwareCSV('Name,Platform,Type,Quantity\n"Unclosed,PS1,console,1').errors[0], /unterminated/);
  assert.match(csv.parseHardwareCSV('Name,Platform,Type,Quantity\n"Bad"x,PS1,console,1').errors[0], /malformed/);
});

test('CSV preserves custom cover URLs and remains compatible with older files', () => {
  const url = 'https://example.com/cover.jpg?size=large,small';
  const game = { id: '1', name: 'Example', platform: 'PS1', acquired: false, coverUrl: url };
  const result = csv.parseCSV(csv.exportGamesToCSV([game]), ['PS1']);
  assert.deepEqual(result.errors, []);
  assert.equal(result.games[0].coverUrl, url);

  const old = csv.parseCSV('Name,Platform,Acquired\nExample,PS1,No', ['PS1']);
  assert.deepEqual(old.errors, []);
  assert.equal(old.games[0].coverUrl, undefined);
});

test('CSV rejects invalid custom cover URLs', () => {
  const result = csv.parseCSV('Name,Platform,Cover URL\nExample,PS1,not-a-url', ['PS1']);
  assert.equal(result.games.length, 0);
  assert.match(result.errors[0], /Cover URL/);
});

test('calendar renders a seven-column date grid with functional navigation controls', () => {
  const selected = new Date(2026, 11, 13);
  const markup = renderToStaticMarkup(React.createElement(Calendar, {
    mode: 'single',
    selected,
    defaultMonth: selected,
  }));
  assert.match(markup, /December 2026/);
  assert.equal((markup.match(/scope="col"/g) || []).length, 7);
  assert.match(markup, /class="flex flex-col gap-2 w-\[252px\]"/);
  assert.match(markup, /<table[^>]*class="[^"]*table-fixed/);
  assert.match(markup, /<button[^>]*aria-label="Go to the Previous Month"/);
  assert.match(markup, /<button[^>]*aria-label="Go to the Next Month"/);
  assert.match(markup, /<td[^>]*aria-selected="true"[^>]*data-day="2026-12-13"/);
  assert.match(markup, /\[&amp;&gt;button\]:bg-primary/);
});

test('calendar reserves an extra column when week numbers are shown', () => {
  const markup = renderToStaticMarkup(React.createElement(Calendar, {
    mode: 'single',
    defaultMonth: new Date(2026, 11, 1),
    showWeekNumber: true,
  }));
  assert.match(markup, /class="flex flex-col gap-2 w-\[288px\]"/);
  assert.equal((markup.match(/scope="col"/g) || []).length, 8);
});
