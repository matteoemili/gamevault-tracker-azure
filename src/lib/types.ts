import xboxOneLogo from '@/assets/xbox-one-logo.svg';

export type Platform = string;
export type StatusFilter = 'all' | 'owned' | 'wanted' | 'priority';

export interface Game {
  id: string;
  name: string;
  platform: Platform;
  /** Optional platform-specific cover lookup ID (e.g. SCES-00001 for PS1 or a Title ID for Xbox). */
  serial?: string;
  coverUrl?: string;
  acquired: boolean;
  targetPrice?: number;
  priority?: boolean;
  purchasePrice?: number;
  acquisitionDate?: string;
  seller?: string;
  notes?: string;
}

export interface Hardware {
  id: string;
  name: string;
  platform: Platform;
  kind: 'console' | 'accessory';
  quantity: number;
  /** Records created before ownership tracking are considered owned. */
  acquired?: boolean;
  priority?: boolean;
  serial?: string;
  purchasePrice?: number;
  coverUrl?: string;
  notes?: string;
}

export const PLATFORM_LOGOS: Record<string, string> = {
  PS1: 'https://upload.wikimedia.org/wikipedia/commons/4/4e/Playstation_logo_colour.svg',
  PS2: 'https://upload.wikimedia.org/wikipedia/commons/thumb/7/76/PlayStation_2_logo.svg/500px-PlayStation_2_logo.svg.png',
  PS3: 'https://upload.wikimedia.org/wikipedia/commons/thumb/0/05/PlayStation_3_logo_%282009%29.svg/500px-PlayStation_3_logo_%282009%29.svg.png',
  PSP: 'https://upload.wikimedia.org/wikipedia/commons/0/0e/PSP_Logo.svg',
  PC: 'https://upload.wikimedia.org/wikipedia/commons/thumb/3/38/Pc_game_logo.png/600px-Pc_game_logo.png',
  XBOX: 'https://upload.wikimedia.org/wikipedia/commons/4/43/Xbox_Logo.svg',
  XBOXONE: xboxOneLogo,
  WII: 'https://upload.wikimedia.org/wikipedia/commons/b/bc/Wii.svg',
  SWITCH: 'https://upload.wikimedia.org/wikipedia/commons/5/5d/Nintendo_Switch_Logo.svg',
};

export const PLATFORM_NAMES: Record<string, string> = {
  PS1: 'PlayStation',
  PS2: 'PlayStation 2',
  PS3: 'PlayStation 3',
  PSP: 'PlayStation Portable',
  PC: 'PC',
  XBOX: 'Xbox',
  XBOXONE: 'Xbox One',
  WII: 'Wii',
  SWITCH: 'Nintendo Switch',
};
