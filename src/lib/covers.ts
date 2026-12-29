/**
 * Cover art resolution via serial number.
 *
 * Confirmed cover sources:
 *   PS1 → https://github.com/xlenore/psx-covers      (covers/default/<SERIAL>.jpg, dashed)
 *   PS2 → https://github.com/xlenore/ps2-covers      (covers/default/<SERIAL>.jpg, dashed)
 *   PS3 → https://github.com/SvenGDK/PSMT-Covers     (PS3/<SERIALNODASH>.JPG, no dash, uppercase .JPG)
 *   PSP → https://github.com/Andiweli/HexFlow-Covers  (Covers/PSP/<SERIALNODASH>.png, no dash, lowercase .png)
 *   Wii → https://www.gametdb.com/ (region-specific covers keyed by game ID)
 *
 * Images are fetched directly by the browser — nothing is saved locally.
 * For any other platform, buildCoverUrl returns null.
 *
 * NOTE: If a serial resolves to a 404 (the cover simply isn't in the
 * repository yet) the <CoverImage> component handles that via its fallback.
 */

/** Canonical serial form: uppercase, hyphen-separated, e.g. "SCES-00001". */
function normaliseSerial(raw: string): string {
  // Strip surrounding whitespace, uppercase everything.
  const trimmed = raw.trim().toUpperCase();

  // Accept dash-separated (SLUS-20152), underscore-separated (SLUS_20152),
  // or no-separator (SLUS20152) forms and always return the dashed variant.
  const match = trimmed.match(/^([A-Z]{3,4})[_-]?(\d{5,6}[A-Z0-9]*)$/);
  if (match) {
    return `${match[1]}-${match[2]}`;
  }

  // Return the cleaned string as-is if it doesn't match the pattern; the
  // cover lookup will simply return null or fall through to a 404, which the
  // image component handles with the fallback.
  return trimmed;
}

/**
 * URL templates per confirmed platform.
 * Each template receives the canonical dashed serial and is responsible for
 * any platform-specific transformation (e.g. PS3 strips the dash).
 */
const COVER_URL_TEMPLATES: Record<string, (serial: string) => string> = {
  PS1: (serial) =>
    `https://raw.githubusercontent.com/xlenore/psx-covers/main/covers/default/${serial}.jpg`,
  PS2: (serial) =>
    `https://raw.githubusercontent.com/xlenore/ps2-covers/main/covers/default/${serial}.jpg`,
  // PS3 repo (SvenGDK/PSMT-Covers) uses no-dash filenames with an uppercase
  // .JPG extension — e.g. canonical BCES-00569 → BCES00569.JPG
  PS3: (serial) =>
    `https://raw.githubusercontent.com/SvenGDK/PSMT-Covers/main/PS3/${serial.replace(/-/g, '')}.JPG`,
  // PSP repo (Andiweli/HexFlow-Covers) also uses no-dash filenames, but with a
  // lowercase .png extension — e.g. canonical NPJH-50647 → NPJH50647.png
  PSP: (serial) =>
    `https://raw.githubusercontent.com/Andiweli/HexFlow-Covers/main/Covers/PSP/${serial.replace(/-/g, '')}.png`,
};

const WII_COVER_REGIONS: Record<string, string> = {
  E: 'US', P: 'EN', J: 'JA', K: 'KO', D: 'DE', F: 'FR', I: 'IT', S: 'ES', U: 'AU',
};

/**
 * Returns a candidate cover-art URL for the given platform + serial, or null
 * when no cover source is available for that platform.
 *
 * @param platform  The game's platform identifier (e.g. "PS2", "PC").
 * @param serial    The raw serial string entered by the user.
 */
export function buildCoverUrl(platform: string, serial: string): string | null {
  if (platform.toUpperCase() === 'WII') {
    const gameId = serial.trim().toUpperCase();
    if (!/^[A-Z0-9]{6}$/.test(gameId)) return null;
    const region = WII_COVER_REGIONS[gameId[3]];
    return region ? `https://art.gametdb.com/wii/cover/${region}/${gameId}.png` : null;
  }
  const template = COVER_URL_TEMPLATES[platform.toUpperCase()];
  if (!template) return null;

  const normalisedSerial = normaliseSerial(serial);
  if (!normalisedSerial) return null;

  return template(normalisedSerial);
}

export function isValidCoverUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return /^https?:\/\//i.test(value.trim()) && (url.protocol === 'https:' || url.protocol === 'http:');
  } catch {
    return false;
  }
}

const STEAM_HEADER = /^(https:\/\/[^/]+\/(?:store_item_assets\/)?steam\/apps\/\d+)\/header\.jpg(?:\?.*)?$/;

/** Steam's portrait box-art capsule for a store header URL, when it can be derived. */
export function steamPortraitUrl(headerUrl: string): string | null {
  const match = headerUrl.match(STEAM_HEADER);
  return match ? `${match[1]}/library_600x900.jpg` : null;
}

export function coverCandidates(
  platform: string,
  serial?: string,
  customUrl?: string,
  inferredUrl?: string,
  resolvedSerialUrl?: string,
): string[] {
  const custom = customUrl?.trim();
  const automatic = resolvedSerialUrl ?? (serial ? buildCoverUrl(platform, serial) : null);
  const inferred = inferredUrl && isValidCoverUrl(inferredUrl) ? inferredUrl : null;
  const portrait = platform.toUpperCase() === 'PC' && inferred ? steamPortraitUrl(inferred) : null;
  const serialCover = automatic && isValidCoverUrl(automatic) ? automatic : null;
  return [...new Set([
    ...(platform.toUpperCase() === 'PS1' ? [serialCover, inferred] : [portrait, inferred, serialCover]),
    custom && isValidCoverUrl(custom) ? custom : null,
  ]
    .filter((url): url is string => !!url))];
}
