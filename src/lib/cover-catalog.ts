import { buildCoverUrl, isValidCoverUrl } from './covers';
import { findXboxCovers } from './xbox-covers';

interface CatalogCover {
  title: string;
  url: string;
  serial?: string;
  region?: string;
}

const serialCatalogs: Record<string, string> = {
  PS1: 'metadat/Sony%20-%20PlayStation.dat',
  PS2: 'metadat/Sony%20-%20PlayStation%202.dat',
  PS3: 'dat/Sony%20-%20PlayStation%203.dat',
  PSP: 'metadat/Sony%20-%20PlayStation%20Portable.dat',
  WII: 'dat/Nintendo%20-%20Wii.dat',
};

const catalogCache = new Map<string, Promise<Map<string, CatalogCover[]>>>();

function normaliseTitle(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

function titleWithoutRegion(value: string): string {
  const suffix = /\s*\((?:USA|Europe|Japan|Asia|Australia|World|Korea|Canada|France|Germany|Italy|Spain|UK|Disc \d+(?: of \d+)?|(?:En|Fr|De|Es|It|Ja|Ko|Nl|Pt|Ru|Sv|No|Da|Fi|Zh)(?:,(?:En|Fr|De|Es|It|Ja|Ko|Nl|Pt|Ru|Sv|No|Da|Fi|Zh))*|Rev(?:ision)?\s*[A-Z0-9.]+|Version\s*[A-Z0-9.]+)\)\s*$/i;
  let title = value;
  while (suffix.test(title)) title = title.replace(suffix, '');
  return title;
}

function indexCatalog(covers: CatalogCover[]): Map<string, CatalogCover[]> {
  const index = new Map<string, CatalogCover[]>();
  for (const cover of covers) {
    const keys = new Set([cover.title, ...cover.title.split('~')].flatMap(variant => [
      normaliseTitle(variant),
      normaliseTitle(titleWithoutRegion(variant)),
    ]));
    for (const key of keys) {
      if (!key) continue;
      const matches = index.get(key);
      if (matches) matches.push(cover);
      else index.set(key, [cover]);
    }
  }
  return index;
}

function parseSerialCatalog(platform: string, text: string): CatalogCover[] {
  const covers: CatalogCover[] = [];
  for (const match of text.matchAll(/^game \(\s*\n([\s\S]*?)^\)/gm)) {
    const name = match[1].match(/^\s*name "([^"\n]+)"/m)?.[1];
    const serial = match[1].match(/^\s*serial "([^"\n]+)"/m)?.[1];
    const url = serial && buildCoverUrl(platform, serial);
    if (name && serial && url) {
      covers.push({ title: name, serial, url, region: name.match(/\((USA|Europe|Japan|Asia|Australia|World|Korea|Canada|France|Germany|Italy|Spain|UK)\)/i)?.[1] });
    }
  }
  if (!covers.length) throw new Error(`Invalid ${platform} cover catalog.`);
  return covers;
}

function parseStoreCatalog(platform: string, data: unknown): CatalogCover[] {
  if (!Array.isArray(data)) throw new Error(`Invalid ${platform} cover catalog.`);
  return data.flatMap((entry: unknown) => {
    if (!entry || typeof entry !== 'object') return [];
    const { name, image, platforms, type } = entry as Record<string, unknown>;
    if (typeof name !== 'string' || typeof image !== 'string' || !isValidCoverUrl(image)
      || type !== 'game' || !Array.isArray(platforms)
      || !platforms.includes(platform === 'PC' ? 'Windows' : platform === 'SWITCH' ? 'Switch' : 'Xbox One')) return [];
    const hostname = new URL(image).hostname;
    if (platform === 'PC'
      ? !['shared.akamai.steamstatic.com', 'cdn.akamai.steamstatic.com', 'cdn.cloudflare.steamstatic.com'].includes(hostname)
      : hostname !== (platform === 'SWITCH' ? 'assets.nintendo.com' : 'store-images.s-microsoft.com')) return [];
    return [{ title: name, url: image }];
  });
}

function loadCatalog(platform: string, name: string): Promise<Map<string, CatalogCover[]>> | undefined {
  let url: string;
  let key = platform;
  if (serialCatalogs[platform]) {
    url = `https://raw.githubusercontent.com/libretro/libretro-database/master/${serialCatalogs[platform]}`;
  } else if (platform === 'XBOXONE' || platform === 'PC' || platform === 'SWITCH') {
    const first = name.trim().charAt(0).toLowerCase();
    const partition = /^[a-z]$/.test(first) ? first : '_';
    key = `${platform}:${partition}`;
    const directory = platform === 'PC' ? 'steam' : platform === 'SWITCH' ? 'nintendo' : 'xbox-console';
    url = `https://raw.githubusercontent.com/Ephellon/game-store-catalog/main/${directory}/${partition}.json`;
  } else {
    return undefined;
  }
  let promise = catalogCache.get(key);
  if (!promise) {
    promise = fetch(url).then(async response => {
      if (!response.ok) throw new Error(`${platform} cover catalog request failed (${response.status}).`);
      if (serialCatalogs[platform]) return indexCatalog(parseSerialCatalog(platform, await response.text()));
      const data: unknown = await response.json();
      return indexCatalog(parseStoreCatalog(platform, data));
    }).catch(error => {
      catalogCache.delete(key);
      throw error;
    });
    catalogCache.set(key, promise);
  }
  return promise;
}

export async function findCatalogCovers(platform: string, name?: string, serial?: string): Promise<{
  titleUrl?: string;
  serialUrl?: string;
}> {
  const system = platform.toUpperCase() === 'NSW' ? 'SWITCH' : platform.toUpperCase();
  if (system === 'XBOX') return findXboxCovers(name, serial);
  const title = normaliseTitle(name ?? '');
  if (!title) return {};
  const catalogPromise = loadCatalog(system, name ?? '');
  if (!catalogPromise) return {};
  const catalog = await catalogPromise;
  let matches = catalog.get(title) ?? [];
  if (!matches.length && ['XBOXONE', 'PC', 'SWITCH'].includes(system) && /^[a-z]/i.test((name ?? '').trim())) {
    const additionalCatalog = loadCatalog(system, '_');
    if (additionalCatalog) matches = (await additionalCatalog).get(title) ?? [];
  }
  let titleUrl: string | undefined;
  if (serialCatalogs[system] && matches.length) {
    const rank = (region?: string) => {
      if (system === 'PS1' && /^(Europe|Australia|France|Germany|Italy|Spain|UK)$/i.test(region ?? '')) return 0;
      const index = ['USA', 'Europe', 'World', 'Japan'].indexOf(region ?? '');
      return index === -1 ? (system === 'PS1' ? 5 : 4) : index + (system === 'PS1' ? 1 : 0);
    };
    const disc = (value: string) => Number(value.match(/\(Disc (\d+)/i)?.[1] ?? 1);
    matches = [...matches].sort((a, b) => rank(a.region) - rank(b.region) || disc(a.title) - disc(b.title)
      || (a.serial ?? '').localeCompare(b.serial ?? ''));
    titleUrl = matches[0].url;
  } else {
    const urls = new Set(matches.map(cover => cover.url));
    if (urls.size === 1) titleUrl = matches[0].url;
  }
  return { titleUrl };
}
