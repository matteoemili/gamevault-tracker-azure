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
