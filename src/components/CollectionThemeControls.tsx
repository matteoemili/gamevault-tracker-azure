import { Button } from '@/components/ui/button';
import { ThemeSelector } from './ThemeSelector';

export type Collection = 'games' | 'hardware';

interface CollectionThemeControlsProps {
  collection: Collection;
  onCollectionChange: (collection: Collection) => void;
}

export function CollectionThemeControls({ collection, onCollectionChange }: CollectionThemeControlsProps) {
  return (
    <div className="flex items-center gap-2">
      <nav aria-label="Collection" className="flex items-center gap-2">
        <Button size="sm" variant={collection === 'games' ? 'default' : 'ghost'}
          aria-pressed={collection === 'games'} onClick={() => onCollectionChange('games')}>Games</Button>
        <Button size="sm" variant={collection === 'hardware' ? 'default' : 'ghost'}
          aria-pressed={collection === 'hardware'} onClick={() => onCollectionChange('hardware')}>Hardware</Button>
      </nav>
      <ThemeSelector />
    </div>
  );
}
