import { isValidCoverUrl } from './covers';

export interface XboxCover {
  title: string;
  cover_url: string;
  serial: string;
}

const CATALOG_URL = 'https://raw.githubusercontent.com/igiteam/xbox-covers/main/xboxgames.json';
const COVER_URL_PREFIX = 'https://raw.githubusercontent.com/igiteam/xbox-covers/master/';

let catalogPromise: Promise<XboxCover[]> | undefined;

function isXboxCover(value: unknown): value is XboxCover {
  if (!value || typeof value !== 'object') return false;
  const cover = value as Partial<XboxCover>;
  return typeof cover.title === 'string'
    && typeof cover.serial === 'string'
    && typeof cover.cover_url === 'string'
    && cover.cover_url.startsWith(COVER_URL_PREFIX)
    && isValidCoverUrl(cover.cover_url);
}

function loadCatalog(): Promise<XboxCover[]> {
  if (!catalogPromise) {
    catalogPromise = fetch(CATALOG_URL)
      .then(response => {
        if (!response.ok) throw new Error(`Xbox cover catalog request failed (${response.status}).`);
        return response.json() as Promise<unknown>;
      })
      .then(data => {
        if (!Array.isArray(data)) throw new Error('Xbox cover catalog has an invalid format.');
        return data.filter(isXboxCover).map(cover => ({
          ...cover,
          cover_url: cover.cover_url.replace(
            COVER_URL_PREFIX,
            'https://raw.githubusercontent.com/igiteam/xbox-covers/main/',
          ),
        }));
      })
      .catch(error => {
        catalogPromise = undefined;
        throw error;
      });
  }
  return catalogPromise;
}

function normaliseTitle(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

export async function searchXboxCovers(query: string): Promise<XboxCover[]> {
  const terms = normaliseTitle(query).split(/\s+/).filter(Boolean);
  if (terms.length === 0) return [];

  const catalog = await loadCatalog();
  return catalog
    .filter(cover => {
      const title = normaliseTitle(cover.title);
      return terms.every(term => title.includes(term));
    })
    .slice(0, 12);
}

function titleIdFromSerial(serial: string): string | undefined {
  const normalized = serial.trim().replace(/^0x/i, '').toUpperCase();
  if (/^[A-F0-9]{8}$/.test(normalized)) return normalized.toLowerCase();

  const match = normalized.match(/^([A-Z]{2})-?(\d{3})(?:\d{2}[A-Z])?$/);
  if (!match) return undefined;

  const publisherId = [...match[1]]
    .map(character => character.charCodeAt(0).toString(16).padStart(2, '0'))
    .join('');
  const gameId = Number(match[2]).toString(16).padStart(4, '0');
  return `${publisherId}${gameId}`;
}

export async function findXboxCovers(name?: string, serial?: string): Promise<{
  titleUrl?: string;
  serialUrl?: string;
}> {
  const title = normaliseTitle(name ?? '');
  const titleId = serial ? titleIdFromSerial(serial) : undefined;
  if (!title && !titleId) return {};

  const catalog = await loadCatalog();
  const titleMatches = title
    ? catalog.filter(cover => cover.title.split('~').some(variant => normaliseTitle(variant) === title))
    : [];
  const titleUrls = new Set(titleMatches.map(cover => cover.cover_url));
  return {
    titleUrl: titleUrls.size === 1 ? titleMatches[0].cover_url : undefined,
    serialUrl: titleId ? catalog.find(cover => cover.serial.toLowerCase() === titleId)?.cover_url : undefined,
  };
}

export async function findXboxCoverBySerial(serial: string): Promise<XboxCover | undefined> {
  const titleId = titleIdFromSerial(serial);
  if (!titleId) return undefined;

  const catalog = await loadCatalog();
  return catalog.find(cover => cover.serial.toLowerCase() === titleId);
}
