export type ThemeName =
  | 'clean-minimal'
  | 'neon-arcade'
  | 'retro-collector'
  | 'dashboard-pro';

export interface ThemeConfig {
  name: ThemeName;
  label: string;
  emoji: string;
  description: string;
  defaultDark: boolean;
}

export function collectionGridClass(theme: ThemeName) {
  return theme === 'dashboard-pro'
    ? 'grid grid-cols-1 lg:grid-cols-2 gap-2'
    : 'grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4';
}

export const THEMES: ThemeConfig[] = [
  {
    name: 'clean-minimal',
    label: 'Clean Minimal',
    emoji: '🌿',
    description: 'Light, airy & professional',
    defaultDark: false,
  },
  {
    name: 'neon-arcade',
    label: 'Neon Arcade',
    emoji: '🎮',
    description: 'Dark cyberpunk with neon glow',
    defaultDark: true,
  },
  {
    name: 'retro-collector',
    label: 'Retro Collector',
    emoji: '🟠',
    description: 'Warm amber vintage catalog',
    defaultDark: false,
  },
  {
    name: 'dashboard-pro',
    label: 'Dashboard Pro',
    emoji: '🖤',
    description: 'Dark slate with teal accents',
    defaultDark: true,
  },
];
