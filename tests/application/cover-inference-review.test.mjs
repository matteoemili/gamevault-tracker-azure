import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { createServer } from 'vite';

let server;
let catalog;

before(async () => {
  server = await createServer({
    configFile: false,
    optimizeDeps: { noDiscovery: true, include: [] },
    server: { middlewareMode: true, hmr: false },
  });
  catalog = await server.ssrLoadModule('/src/lib/cover-catalog.ts');
});

after(async () => {
  await server?.close();
});

test('matches DAT language and revision suffixes without stripping edition names', async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => new Response(
    'game (\n name "Quantum of Solace (Europe) (En,Fr,De) (Rev 1)"\n serial "BLES-00401"\n)\n' +
    'game (\n name "Quantum of Solace (Special Edition) (Europe)"\n serial "BLES-00402"\n)\n',
  );
  try {
    assert.equal((await catalog.findCatalogCovers('PS3', 'Quantum of Solace')).titleUrl,
      'https://raw.githubusercontent.com/SvenGDK/PSMT-Covers/main/PS3/BLES00401.JPG');
    assert.equal((await catalog.findCatalogCovers('PS3', 'Quantum of Solace (Special Edition)')).titleUrl,
      'https://raw.githubusercontent.com/SvenGDK/PSMT-Covers/main/PS3/BLES00402.JPG');
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('checks and caches the non-alphabetic store shard after a title miss', async () => {
  const originalFetch = globalThis.fetch;
  const requests = [];
  globalThis.fetch = async url => {
    requests.push(url);
    return Response.json(url.endsWith('/_.json') ? [{
      name: '[PROTOTYPE]', type: 'game',
      image: 'https://store-images.s-microsoft.com/prototype.jpg', platforms: ['Xbox One'],
    }] : []);
  };
  try {
    assert.equal((await catalog.findCatalogCovers('XBOXONE', 'Prototype')).titleUrl,
      'https://store-images.s-microsoft.com/prototype.jpg');
    assert.equal((await catalog.findCatalogCovers('XBOXONE', 'Prototype')).titleUrl,
      'https://store-images.s-microsoft.com/prototype.jpg');
    assert.equal(requests.length, 2);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('matches complete titles containing tildes as well as aliases', async () => {
  const originalFetch = globalThis.fetch;
  const image = 'https://shared.akamai.steamstatic.com/qualia.jpg';
  globalThis.fetch = async () => Response.json([{
    name: 'QUALIA ~The Path of Promise~', type: 'game',
    image, platforms: ['Windows'],
  }, {
    name: 'Quest One ~ Quest Two', type: 'game',
    image: 'https://shared.akamai.steamstatic.com/quest.jpg', platforms: ['Windows'],
  }]);
  try {
    assert.equal((await catalog.findCatalogCovers('PC', 'QUALIA ~The Path of Promise~')).titleUrl, image);
    assert.equal((await catalog.findCatalogCovers('PC', 'QUALIA')).titleUrl, image);
    assert.equal((await catalog.findCatalogCovers('PC', 'Quest One')).titleUrl,
      'https://shared.akamai.steamstatic.com/quest.jpg');
    assert.equal((await catalog.findCatalogCovers('PC', 'Quest Two')).titleUrl,
      'https://shared.akamai.steamstatic.com/quest.jpg');
    assert.equal((await catalog.findCatalogCovers('PC', 'Quest')).titleUrl, undefined);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('indexed lookups preserve aliases, duplicate matches and regional preference', async () => {
  const originalFetch = globalThis.fetch;
  const requests = [];
  globalThis.fetch = async url => {
    requests.push(url);
    if (url.includes('libretro-database')) return new Response(
      'game (\n name "Shared Title ~ Alternate Title (Europe)"\n serial "ULES-00001"\n)\n' +
      'game (\n name "Shared Title ~ Alternate Title (USA)"\n serial "ULUS-00002"\n)\n',
    );
    return Response.json([
      { name: 'Both Names ~ Shared', type: 'game', image: 'https://shared.akamai.steamstatic.com/one.jpg', platforms: ['Windows'] },
      { name: 'Both Names ~ Shared', type: 'game', image: 'https://shared.akamai.steamstatic.com/two.jpg', platforms: ['Windows'] },
    ]);
  };
  try {
    const expected = 'https://raw.githubusercontent.com/Andiweli/HexFlow-Covers/main/Covers/PSP/ULUS00002.png';
    assert.equal((await catalog.findCatalogCovers('PSP', 'Shared Title')).titleUrl, expected);
    assert.equal((await catalog.findCatalogCovers('PSP', 'Alternate Title')).titleUrl, expected);
    assert.equal((await catalog.findCatalogCovers('PC', 'Both Names')).titleUrl, undefined);
    assert.equal((await catalog.findCatalogCovers('PC', 'Both Names')).titleUrl, undefined);
    assert.equal(requests.length, 2);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('PS1 title matching prefers PAL releases and falls back when none exist', async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => new Response(
    'game (\n name "Regional Game (USA)"\n serial "SLUS-00001"\n)\n' +
    'game (\n name "Regional Game (Europe) (Disc 2)"\n serial "SCES-00002"\n)\n' +
    'game (\n name "Regional Game (Europe) (Disc 1)"\n serial "SCES-00001"\n)\n' +
    'game (\n name "Australian Game (USA)"\n serial "SLUS-00003"\n)\n' +
    'game (\n name "Australian Game (Australia)"\n serial "SCES-00003"\n)\n' +
    'game (\n name "US Only (USA)"\n serial "SLUS-00004"\n)\n',
  );
  try {
    const url = serial => `https://raw.githubusercontent.com/xlenore/psx-covers/main/covers/default/${serial}.jpg`;
    assert.equal((await catalog.findCatalogCovers('PS1', 'Regional Game')).titleUrl, url('SCES-00001'));
    assert.equal((await catalog.findCatalogCovers('PS1', 'Australian Game')).titleUrl, url('SCES-00003'));
    assert.equal((await catalog.findCatalogCovers('PS1', 'US Only')).titleUrl, url('SLUS-00004'));
    assert.equal((await catalog.findCatalogCovers('PS1', 'Regional Game (USA)')).titleUrl, url('SLUS-00001'));
  } finally {
    globalThis.fetch = originalFetch;
  }
});
