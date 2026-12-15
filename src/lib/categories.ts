import type { PlatformCategory } from '@/components/CategoryDialog';
import { PLATFORM_LOGOS, PLATFORM_NAMES } from '@/lib/types';

export const XBOX_ONE_CATEGORY: PlatformCategory = {
  id: 'XBOXONE',
  name: PLATFORM_NAMES.XBOXONE,
  logoUrl: PLATFORM_LOGOS.XBOXONE
};

export const NINTENDO_CATEGORIES: PlatformCategory[] = ['WII', 'SWITCH'].map(id => ({
  id,
  name: PLATFORM_NAMES[id],
  logoUrl: PLATFORM_LOGOS[id],
}));

export function availableNintendoCategories(categories: PlatformCategory[]): PlatformCategory[] {
  return NINTENDO_CATEGORIES.filter(preset =>
    !categories.some(category => category.id.toUpperCase() === preset.id
      || (preset.id === 'SWITCH' && category.id.toUpperCase() === 'NSW'))
  );
}

export const DEFAULT_CATEGORIES: PlatformCategory[] = [
  {
    id: 'PS1',
    name: 'PlayStation',
    logoUrl: 'https://upload.wikimedia.org/wikipedia/commons/4/4e/Playstation_logo_colour.svg'
  },
  {
    id: 'PS2',
    name: 'PlayStation 2',
    logoUrl: 'https://upload.wikimedia.org/wikipedia/commons/thumb/7/76/PlayStation_2_logo.svg/500px-PlayStation_2_logo.svg.png'
  },
  {
    id: 'PS3',
    name: 'PlayStation 3',
    logoUrl: 'https://upload.wikimedia.org/wikipedia/commons/thumb/0/05/PlayStation_3_logo_%282009%29.svg/500px-PlayStation_3_logo_%282009%29.svg.png'
  },
  {
    id: 'PSP',
    name: 'PlayStation Portable',
    logoUrl: 'https://upload.wikimedia.org/wikipedia/commons/0/0e/PSP_Logo.svg'
  },
  {
    id: 'PC',
    name: 'PC',
    logoUrl: 'https://upload.wikimedia.org/wikipedia/commons/thumb/3/38/Pc_game_logo.png/600px-Pc_game_logo.png'
  },
  {
    id: 'XBOX',
    name: 'Xbox',
    logoUrl: 'https://upload.wikimedia.org/wikipedia/commons/4/43/Xbox_Logo.svg'
  },
  XBOX_ONE_CATEGORY,
  ...NINTENDO_CATEGORIES,
];
