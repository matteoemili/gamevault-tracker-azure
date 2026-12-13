import { FunnelSimple, MagnifyingGlass, Plus } from '@phosphor-icons/react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import type { ThemeName } from '@/lib/themes';
import type { Collection } from './CollectionThemeControls';

interface CollectionFiltersProps {
  theme: ThemeName;
  collection: Collection;
  search: string;
  onSearchChange: (value: string) => void;
  status: string;
  onStatusChange: (value: string) => void;
  platform: string;
  onPlatformChange: (value: string) => void;
  categories: { id: string; name: string }[];
  counts: Record<string, number>;
  onAdd: () => void;
  addDisabled?: boolean;
}

export function CollectionFilters({
  theme, collection, search, onSearchChange, status, onStatusChange,
  platform, onPlatformChange, categories, counts, onAdd, addDisabled,
}: CollectionFiltersProps) {
  const dashboard = theme === 'dashboard-pro';
  const neon = theme === 'neon-arcade';
  const minimal = theme === 'clean-minimal';
  const options = collection === 'hardware'
    ? [{ value: 'all', label: 'All hardware' }, { value: 'console', label: 'Consoles' }, { value: 'accessory', label: 'Accessories' }]
    : neon
      ? [{ value: 'all', label: 'ALL' }, { value: 'owned', label: 'ACQUIRED' }, { value: 'wanted', label: 'HUNTING' }, { value: 'priority', label: 'PRIORITY' }]
      : [{ value: 'all', label: minimal ? 'All games' : theme === 'retro-collector' ? 'All Entries' : 'All' }, { value: 'owned', label: 'Owned' }, { value: 'wanted', label: minimal ? 'Wishlist' : 'Wanted' }, { value: 'priority', label: 'Priority' }];

  return (
    <>
      <div className={`flex flex-col sm:flex-row ${minimal || theme === 'retro-collector' ? 'gap-3' : 'gap-2'}`}>
        <div className="relative flex-1">
          <MagnifyingGlass className={`absolute top-1/2 -translate-y-1/2 text-muted-foreground ${dashboard ? 'left-2.5' : 'left-3'}`} size={dashboard ? 13 : 14} />
          <Input aria-label={`Search ${collection}`} placeholder={collection === 'hardware' ? 'Search hardware…' : neon ? 'SEARCH_QUERY...' : dashboard ? 'Filter games…' : theme === 'retro-collector' ? 'Search entries…' : 'Search your collection…'}
            value={search} onChange={event => onSearchChange(event.target.value)} className={dashboard ? 'pl-8 h-7 text-xs' : neon ? 'pl-9' : 'pl-10'} />
        </div>
        <Select value={status} onValueChange={onStatusChange}>
          <SelectTrigger aria-label={collection === 'games' ? 'Game ownership' : 'Hardware type'} className={dashboard ? 'w-full sm:w-36 h-7 text-xs' : 'w-full sm:w-44'}>
            {!dashboard && <FunnelSimple size={14} className="mr-2" />}<SelectValue />
          </SelectTrigger>
          <SelectContent>
            {options.map(option => <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>)}
          </SelectContent>
        </Select>
      </div>
      <div className={`${minimal ? 'mt-4' : dashboard ? 'mt-2' : 'mt-3'} flex items-start gap-3`}>
        {dashboard ? (
          <Select value={platform} onValueChange={onPlatformChange}>
            <SelectTrigger aria-label="Platform" className="min-w-0 flex-1 sm:w-36 sm:flex-none h-7 text-xs"><SelectValue placeholder="Platform" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All platforms</SelectItem>
              {categories.map(category => <SelectItem key={category.id} value={category.id}>{category.name} ({counts[category.id] ?? 0})</SelectItem>)}
            </SelectContent>
          </Select>
        ) : (
          <div className={`flex min-w-0 flex-1 flex-wrap ${neon ? 'gap-1.5' : 'gap-2'}`}>
            {[{ id: 'all', name: 'All' }, ...categories].map(category => (
              <Button key={category.id} variant={platform === category.id ? 'default' : minimal ? 'ghost' : 'outline'}
                onClick={() => onPlatformChange(category.id)} size="sm"
                className={neon ? 'max-w-full font-mono text-xs h-7 px-3' : minimal ? 'max-w-full rounded-full text-xs h-7 px-4' : 'max-w-full'}>
                <span className="truncate">{neon ? `[${category.name.toUpperCase()}] (${counts[category.id] ?? 0})` : minimal ? `${category.name} ${counts[category.id] ?? 0}` : `${category.name} (${counts[category.id] ?? 0})`}</span>
              </Button>
            ))}
          </div>
        )}
        <Button className="ml-auto shrink-0" onClick={onAdd} disabled={addDisabled}>
          <Plus size={16} className="mr-1.5" /> Add {collection === 'games' ? 'Game' : 'Hardware'}
        </Button>
      </div>
    </>
  );
}
