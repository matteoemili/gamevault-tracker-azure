import { useState, useMemo, useEffect, useRef } from 'react';
import { isValid } from 'date-fns';
import { useAzureTableList } from '@/hooks/use-azure-table';
import { useHardware } from '@/hooks/use-hardware';
import { getAzureConfig } from '@/lib/azure-config';
import { Button } from '@/components/ui/button';
import { Game, Platform, type StatusFilter } from '@/lib/types';
import { GameCard } from '@/components/GameCard';
import { HardwareCollection } from '@/components/HardwareCollection';
import { CollectionFilters } from '@/components/CollectionFilters';
import { EmptyCategoryState } from '@/components/EmptyCategoryState';
import { GameDialog } from '@/components/GameDialog';
import { ImportExportMenu } from '@/components/ImportExportMenu';
import { PlatformCategory } from '@/components/CategoryDialog';
import { DEFAULT_CATEGORIES } from '@/lib/categories';
import { hardwareSections } from '@/lib/hardware';
import { Plus } from '@phosphor-icons/react';
import { Toaster } from '@/components/ui/sonner';
import { toast } from 'sonner';
import { CollectionThemeControls, type Collection } from '@/components/CollectionThemeControls';
import { DarkModeToggle } from '@/components/DarkModeToggle';
import { AccountControl } from '@/components/AccountControl';
import { useTheme } from '@/contexts/theme-context';
import { collectionGridClass } from '@/lib/themes';
import { CollectionShelf, type ShelfDetails } from '@/components/CollectionShelf';
import { loadActiveView, loadCollectionViews, resolveView, saveActiveView, saveCollectionViews, type CollectionView, type CollectionViews, type ViewCollection } from '@/lib/collection-views';
import { formatDate } from '@/lib/utils';

const money = (value?: number | null) => value == null ? undefined : `£${value.toFixed(2)}`;

function describeGame(game: Game): ShelfDetails {
  const facts = [
    { label: game.acquired ? 'Paid' : 'Target price', value: money(game.acquired ? game.purchasePrice : game.targetPrice) },
    { label: 'Acquired', value: game.acquired && game.acquisitionDate ? formatDate(game.acquisitionDate, 'd MMM yyyy') : undefined },
    { label: 'Seller', value: game.seller },
    { label: 'Serial', value: game.serial },
  ].filter((fact): fact is { label: string; value: string } => Boolean(fact.value));
  return { status: game.acquired ? 'owned' : game.priority ? 'priority' : 'wanted', facts, notes: game.notes };
}

function App() {
  const azureConfig = getAzureConfig();
  const { theme } = useTheme();
  const [games, setGames, gamesLoading] = useAzureTableList<Game>(azureConfig.tables.games, []);
  const [categories, setCategories, categoriesLoading, categoriesError] = useAzureTableList<PlatformCategory>(azureConfig.tables.categories, DEFAULT_CATEGORIES);
  const hardware = useHardware(azureConfig);
  const [collection, setCollection] = useState<Collection>('games');
  const [viewSettings, setViewSettings] = useState<Record<ViewCollection, CollectionViews>>(() => ({
    games: loadCollectionViews('games'),
    hardware: loadCollectionViews('hardware'),
  }));
  const [activeViews, setActiveViews] = useState<Record<ViewCollection, CollectionView>>(() => ({
    games: loadActiveView('games'),
    hardware: loadActiveView('hardware'),
  }));
  const gamesView = resolveView(viewSettings.games, activeViews.games);
  const hardwareView = resolveView(viewSettings.hardware, activeViews.hardware);
  const collectionView = collection === 'games' ? gamesView : hardwareView;
  const changeCollectionViews = (target: ViewCollection, views: CollectionViews) => {
    setViewSettings(current => ({ ...current, [target]: views }));
    saveCollectionViews(target, views);
  };
  const showView = (view: CollectionView) => {
    setActiveViews(current => ({ ...current, [collection]: view }));
    saveActiveView(collection, view);
  };
  const [searchQuery, setSearchQuery] = useState('');
  const [hardwareSearch, setHardwareSearch] = useState('');
  const [hardwareStatus, setHardwareStatus] = useState<StatusFilter>('all');
  const [hardwareAddOpen, setHardwareAddOpen] = useState(false);
  const [platformFilter, setPlatformFilter] = useState<Platform | 'all'>('all');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingGame, setEditingGame] = useState<Game | undefined>();

  // One-shot migration: a previous CSV import without the Serial column shifted
  // every column from position 2 onward by one, causing two distinct corruption
  // patterns that are detected and repaired here on first load.
  const hasHealed = useRef(false);
  useEffect(() => {
    if (gamesLoading || hasHealed.current || !games?.length) return;
    hasHealed.current = true;

    // Values that are valid CSV booleans but never valid serial numbers.
    const boolLike = new Set(['yes', 'no', 'true', 'false', '1', '0']);
    let needsFix = false;

    const healed = games.map(g => {
      let record = { ...g };

      // ── Pass 1 ───────────────────────────────────────────────────────────
      // serial = "Yes"/"No" means the old Acquired column shifted into serial.
      // Restore acquired from that value and clear the bogus serial.
      if (record.serial && boolLike.has(record.serial.trim().toLowerCase())) {
        needsFix = true;
        const wasAcquired = ['yes', 'true', '1'].includes(record.serial.trim().toLowerCase());
        record = { ...record, acquired: wasAcquired, serial: undefined };
      }

      // ── Pass 2 ───────────────────────────────────────────────────────────
      // purchasePrice is a bare year integer (2000–2030) and acquisitionDate is
      // not a valid ISO date string → the old Acquisition Date string ("2025-03-15")
      // was parsed by parseFloat into the purchasePrice slot, and the Seller name
      // slipped into acquisitionDate while Notes landed in seller.
      //
      // Recovery:
      //   • real seller  = current acquisitionDate (the text that was there)
      //   • real notes   = current seller
      //   • purchasePrice and acquisitionDate are cleared (original values unrecoverable)
      const yearLike =
        record.purchasePrice != null &&
        Number.isInteger(record.purchasePrice) &&
        record.purchasePrice >= 2000 &&
        record.purchasePrice <= 2030;

      const dateFieldInvalid =
        record.acquisitionDate != null &&
        !isValid(new Date(record.acquisitionDate));

      if (yearLike && dateFieldInvalid) {
        needsFix = true;
        record = {
          ...record,
          purchasePrice: undefined,
          acquisitionDate: undefined,
          // Slot that held the seller name (shifted from the original Seller column)
          seller: record.acquisitionDate ?? undefined,
          // Slot that held the notes text (shifted from the original Notes column)
          notes: record.seller ?? record.notes ?? undefined,
        };
      }

      return record;
    });

    if (needsFix) {
      setGames(healed);
      toast.info('Stored data corrected — prices, dates and seller info restored.');
    }
  }, [gamesLoading, games]);

  const filteredGames = useMemo(() => {
    if (!games) return [];
    return games
      .filter(game => {
        const matchesSearch = game.name.toLowerCase().includes(searchQuery.toLowerCase());
        const matchesPlatform = platformFilter === 'all' || game.platform === platformFilter;
        let matchesStatus = true;
        if (statusFilter === 'owned') matchesStatus = game.acquired;
        else if (statusFilter === 'wanted') matchesStatus = !game.acquired;
        else if (statusFilter === 'priority') matchesStatus = !game.acquired && game.priority === true;
        return matchesSearch && matchesPlatform && matchesStatus;
      })
      .sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }));
  }, [games, searchQuery, platformFilter, statusFilter]);

  const handleSaveGame = (game: Game) => {
    setGames(current => {
      const arr = current || [];
      const idx = arr.findIndex(g => g.id === game.id);
      if (idx >= 0) { const u = [...arr]; u[idx] = game; return u; }
      return [...arr, game];
    });
    toast.success(editingGame ? 'Game updated' : 'Game added');
    setEditingGame(undefined);
  };

  const handleEditGame = (game: Game) => { setEditingGame(game); setDialogOpen(true); };
  const handleDeleteGame = (id: string) => { setGames(c => (c || []).filter(g => g.id !== id)); toast.success('Game deleted'); };
  const handleAddNew = () => { setEditingGame(undefined); setDialogOpen(true); };
  const handleImport = (imported: Game[]) => setGames(c => [...(c || []), ...imported]);

  // Upsert: replace any game that matches by name+platform, add the rest as new.
  // This lets the user restore from an old CSV without creating duplicates.
  const handleRefresh = (refreshed: Game[]) => {
    setGames(current => {
      const base = [...(current || [])];
      refreshed.forEach(incoming => {
        const idx = base.findIndex(
          g =>
            g.name.toLowerCase() === incoming.name.toLowerCase() &&
            g.platform === incoming.platform
        );
        if (idx >= 0) {
          // Preserve the existing id so Azure keeps the same row key.
          base[idx] = { ...incoming, id: base[idx].id };
        } else {
          base.push(incoming);
        }
      });
      return base;
    });
  };
  const handleCategoriesChange = (nc: PlatformCategory[]) => { setCategories(nc); toast.success('Categories updated'); };
  const handleDialogClose = (open: boolean) => { setDialogOpen(open); if (!open) setEditingGame(undefined); };

  const platformCounts = useMemo(() => {
    const counts: Record<string, number> = { all: games?.length || 0 };
    (categories || DEFAULT_CATEGORIES).forEach(c => { counts[c.id] = 0; });
    games?.forEach(g => { if (counts[g.platform] !== undefined) counts[g.platform]++; });
    return counts;
  }, [games, categories]);

  const stats = useMemo(() => {
    const all = games || [];
    return {
      total: all.length,
      owned: all.filter(g => g.acquired).length,
      wanted: all.filter(g => !g.acquired).length,
      priority: all.filter(g => !g.acquired && g.priority).length,
    };
  }, [games]);

  const catList = categories || DEFAULT_CATEGORIES;
  const emptyCategory = !gamesLoading && !categoriesLoading && !searchQuery && statusFilter === 'all'
    && platformFilter !== 'all' && platformCounts[platformFilter] === 0
    ? catList.find(category => category.id === platformFilter)
    : undefined;
  const hardwareMenuProps = {
    hardwareItems: hardware.items,
    hardwareAvailable: !hardware.loading && !hardware.loadError && !hardware.saving && !categoriesLoading && !categoriesError,
    hardwareSaving: hardware.saving,
    onImportHardware: hardware.importItems,
    views: viewSettings,
    onViewsChange: changeCollectionViews,
  };
  const hardwareCategories = hardwareSections(catList, hardware.items);
  const hardwareCounts: Record<string, number> = { all: hardware.items.length };
  hardwareCategories.forEach(category => { hardwareCounts[category.id] = 0; });
  hardware.items.forEach(item => { hardwareCounts[item.platform]++; });
  const hardwareOwned = hardware.items.filter(item => item.acquired !== false).length;
  const hardwareWanted = hardware.items.length - hardwareOwned;
  const hardwarePriority = hardware.items.filter(item => item.acquired === false && item.priority).length;
  const hardwareAvailable = !hardware.loading && !hardware.loadError && !hardware.saving && !categoriesLoading && !categoriesError;
  const filters = (
    <CollectionFilters
      theme={theme}
      collection={collection}
      search={collection === 'games' ? searchQuery : hardwareSearch}
      onSearchChange={collection === 'games' ? setSearchQuery : setHardwareSearch}
      status={collection === 'games' ? statusFilter : hardwareStatus}
      onStatusChange={value => {
        if (value === 'all' || value === 'owned' || value === 'wanted' || value === 'priority') {
          if (collection === 'games') setStatusFilter(value);
          else setHardwareStatus(value);
        }
      }}
      platform={platformFilter}
      onPlatformChange={setPlatformFilter}
      categories={collection === 'games' ? catList : hardwareCategories}
      counts={collection === 'games' ? platformCounts : hardwareCounts}
      onAdd={collection === 'games' ? handleAddNew : () => setHardwareAddOpen(true)}
      addDisabled={collection === 'hardware' && (!hardwareAvailable || catList.length === 0)}
    />
  );

  return (
    <div className="min-h-screen bg-background">
      <Toaster />
      {/* ── NEON ARCADE HEADER ── */}
      {theme === 'neon-arcade' && (
        <header style={{ borderBottom: '1px solid rgba(167,139,250,0.2)', background: 'rgba(15,13,26,0.95)', backdropFilter: 'blur(8px)' }}>
          <div className="container mx-auto px-4 py-5 max-w-7xl">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
              <div>
                <div className="font-mono text-xs mb-1" style={{ color: 'rgba(167,139,250,0.5)' }}>// GAMEVAULT v2.0 SYSTEM ONLINE</div>
                <h1 className="font-mono font-black text-2xl tracking-wide"
                  style={{ background: 'linear-gradient(90deg, #a78bfa, #38bdf8)', WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent' }}>
                  GAME_VAULT.EXE
                </h1>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <CollectionThemeControls collection={collection} onCollectionChange={setCollection} />
                <DarkModeToggle />
                <AccountControl />
                <ImportExportMenu games={games || []} onImport={handleImport} onRefresh={handleRefresh} categories={catList} onCategoriesChange={handleCategoriesChange} {...hardwareMenuProps} />
              </div>
            </div>
            {collection === 'games' && stats.total > 0 && (
              <div className="font-mono text-xs mb-4 flex gap-4" style={{ color: 'var(--muted-foreground)' }}>
                <span>TOTAL: <span style={{ color: '#a78bfa' }}>{stats.total}</span></span>
                <span>OWNED: <span style={{ color: '#4ade80' }}>{stats.owned}</span></span>
                <span>HUNTING: <span style={{ color: '#a78bfa' }}>{stats.wanted}</span></span>
                {stats.priority > 0 && <span>PRIORITY: <span style={{ color: '#fb923c' }}>{stats.priority}</span></span>}
              </div>
            )}
            {collection === 'hardware' && hardware.items.length > 0 && (
              <div className="font-mono text-xs mb-4 flex gap-4" style={{ color: 'var(--muted-foreground)' }}>
                <span>TOTAL: <span style={{ color: '#a78bfa' }}>{hardware.items.length}</span></span>
                <span>OWNED: <span style={{ color: '#4ade80' }}>{hardwareOwned}</span></span>
                <span>HUNTING: <span style={{ color: '#a78bfa' }}>{hardwareWanted}</span></span>
                {hardwarePriority > 0 && <span>PRIORITY: <span style={{ color: '#fb923c' }}>{hardwarePriority}</span></span>}
              </div>
            )}
            {filters}
          </div>
        </header>
      )}

      {/* ── CLEAN MINIMAL HEADER ── */}
      {theme === 'clean-minimal' && (
        <header style={{ borderBottom: '1px solid var(--border)' }}>
          <div className="container mx-auto px-6 py-6 max-w-7xl">
            <div className="flex flex-wrap items-end justify-between gap-3 mb-6">
              <div>
                <p className="text-xs font-medium uppercase tracking-widest text-muted-foreground mb-1">Personal Collection</p>
                <h1 className="text-3xl font-bold tracking-tight">Game Vault</h1>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <CollectionThemeControls collection={collection} onCollectionChange={setCollection} />
                <DarkModeToggle />
                <AccountControl />
                <ImportExportMenu games={games || []} onImport={handleImport} onRefresh={handleRefresh} categories={catList} onCategoriesChange={handleCategoriesChange} {...hardwareMenuProps} />
              </div>
            </div>
            {collection === 'games' && stats.total > 0 && (
              <div className="stats-bar mb-5">
                <span className="stats-bar-item"><span className="stats-bar-dot" style={{ background: '#6366f1' }} />{stats.total} games</span>
                <span className="stats-bar-item"><span className="stats-bar-dot" style={{ background: '#22c55e' }} />{stats.owned} owned</span>
                <span className="stats-bar-item"><span className="stats-bar-dot" style={{ background: '#a78bfa' }} />{stats.wanted} wishlist</span>
                {stats.priority > 0 && <span className="stats-bar-item"><span className="stats-bar-dot" style={{ background: '#f59e0b' }} />{stats.priority} priority</span>}
              </div>
            )}
            {collection === 'hardware' && hardware.items.length > 0 && (
              <div className="stats-bar mb-5">
                <span className="stats-bar-item"><span className="stats-bar-dot" style={{ background: '#6366f1' }} />{hardware.items.length} hardware</span>
                <span className="stats-bar-item"><span className="stats-bar-dot" style={{ background: '#22c55e' }} />{hardwareOwned} owned</span>
                <span className="stats-bar-item"><span className="stats-bar-dot" style={{ background: '#a78bfa' }} />{hardwareWanted} wishlist</span>
                {hardwarePriority > 0 && <span className="stats-bar-item"><span className="stats-bar-dot" style={{ background: '#f59e0b' }} />{hardwarePriority} priority</span>}
              </div>
            )}
            {filters}
          </div>
        </header>
      )}

      {/* ── RETRO COLLECTOR HEADER ── */}
      {theme === 'retro-collector' && (
        <header style={{ background: '#f5edd8', borderBottom: '3px double #c5a572' }}>
          <div className="container mx-auto px-6 py-6 max-w-7xl">
            <div className="text-center mb-5" style={{ borderBottom: '1px dashed #c5a572', paddingBottom: '16px' }}>
              <p className="text-xs uppercase tracking-widest font-bold mb-1" style={{ color: 'var(--primary)', fontFamily: 'ui-monospace, monospace' }}>Personal Registry</p>
              <h1 className="text-4xl font-black tracking-tight" style={{ fontFamily: 'Georgia, serif', color: 'var(--foreground)' }}>The Game Vault</h1>
              <p className="text-sm mt-1" style={{ color: 'var(--muted-foreground)', fontFamily: 'Georgia, serif', fontStyle: 'italic' }}>A collector's personal ledger</p>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
              <div className="stats-bar">
                {collection === 'games' && stats.total > 0 && <>
                  <span className="stats-bar-item" style={{ fontFamily: 'Georgia, serif' }}>
                    <span className="stats-bar-dot" style={{ background: '#b45309' }} />
                    {stats.total} entries
                  </span>
                  <span className="stats-bar-item" style={{ fontFamily: 'Georgia, serif' }}>
                    <span className="stats-bar-dot" style={{ background: '#166534' }} />
                    {stats.owned} owned
                  </span>
                  <span className="stats-bar-item" style={{ fontFamily: 'Georgia, serif' }}>
                    <span className="stats-bar-dot" style={{ background: '#92400e' }} />
                    {stats.wanted} wanted
                  </span>
                </>}
                {collection === 'hardware' && hardware.items.length > 0 && <>
                  <span className="stats-bar-item" style={{ fontFamily: 'Georgia, serif' }}>
                    <span className="stats-bar-dot" style={{ background: '#b45309' }} />{hardware.items.length} entries
                  </span>
                  <span className="stats-bar-item" style={{ fontFamily: 'Georgia, serif' }}>
                    <span className="stats-bar-dot" style={{ background: '#166534' }} />{hardwareOwned} owned
                  </span>
                  <span className="stats-bar-item" style={{ fontFamily: 'Georgia, serif' }}>
                    <span className="stats-bar-dot" style={{ background: '#92400e' }} />{hardwareWanted} wanted
                  </span>
                </>}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <CollectionThemeControls collection={collection} onCollectionChange={setCollection} />
                <DarkModeToggle />
                <AccountControl />
                <ImportExportMenu games={games || []} onImport={handleImport} onRefresh={handleRefresh} categories={catList} onCategoriesChange={handleCategoriesChange} {...hardwareMenuProps} />
              </div>
            </div>
            {filters}
          </div>
        </header>
      )}

      {/* ── DASHBOARD PRO HEADER ── */}
      {theme === 'dashboard-pro' && (
        <header style={{ borderBottom: '1px solid var(--border)', background: 'var(--background)' }}>
          <div className="container mx-auto px-4 py-3 max-w-7xl">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <h1 className="text-base font-semibold">GameVault</h1>
                    <span className="text-xs px-1.5 py-0.5 rounded font-mono" style={{ background: 'var(--muted)', color: 'var(--muted-foreground)' }}>v2</span>
                  </div>
                  {collection === 'games' && stats.total > 0 && (
                    <div className="flex items-center gap-3 mt-0.5">
                      <span className="text-xs font-mono" style={{ color: 'var(--muted-foreground)' }}>{stats.total} games</span>
                      <span className="text-xs font-mono" style={{ color: '#10b981' }}>●&nbsp;{stats.owned} owned</span>
                      <span className="text-xs font-mono" style={{ color: '#f59e0b' }}>●&nbsp;{stats.wanted} wanted</span>
                      {stats.priority > 0 && <span className="text-xs font-mono" style={{ color: '#ef4444' }}>●&nbsp;{stats.priority} priority</span>}
                    </div>
                  )}
                  {collection === 'hardware' && hardware.items.length > 0 && (
                    <div className="flex items-center gap-3 mt-0.5">
                      <span className="text-xs font-mono" style={{ color: 'var(--muted-foreground)' }}>{hardware.items.length} hardware</span>
                      <span className="text-xs font-mono" style={{ color: '#10b981' }}>●&nbsp;{hardwareOwned} owned</span>
                      <span className="text-xs font-mono" style={{ color: '#f59e0b' }}>●&nbsp;{hardwareWanted} wanted</span>
                      {hardwarePriority > 0 && <span className="text-xs font-mono" style={{ color: '#ef4444' }}>●&nbsp;{hardwarePriority} priority</span>}
                    </div>
                  )}
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <CollectionThemeControls collection={collection} onCollectionChange={setCollection} />
                <DarkModeToggle />
                <AccountControl />
                <ImportExportMenu games={games || []} onImport={handleImport} onRefresh={handleRefresh} categories={catList} onCategoriesChange={handleCategoriesChange} {...hardwareMenuProps} />
              </div>
            </div>
          </div>
          <div style={{ borderTop: '1px solid var(--border)' }}>
            <div className="container mx-auto px-4 py-2 max-w-7xl">
              {filters}
            </div>
          </div>
        </header>
      )}

      {viewSettings[collection] === 'both' && (
        <div className="container mx-auto max-w-7xl px-4 pt-5">
          <nav aria-label="Collection view" className="flex items-center gap-2">
            <span className="text-sm text-muted-foreground mr-1">View</span>
            <Button size="sm" variant={collectionView === 'grid' ? 'default' : 'outline'}
              aria-pressed={collectionView === 'grid'} onClick={() => showView('grid')}>Grid</Button>
            <Button size="sm" variant={collectionView === 'wall' ? 'default' : 'outline'}
              aria-pressed={collectionView === 'wall'} onClick={() => showView('wall')}>Wall</Button>
          </nav>
        </div>
      )}

      {/* ── MAIN CONTENT ── */}
      {collection === 'games' ? <main className="container mx-auto px-4 max-w-7xl" style={{
        paddingTop: '24px',
        paddingBottom: '48px',
      }}>
        {emptyCategory ? (
          <EmptyCategoryState
            platformId={emptyCategory.id}
            platformName={emptyCategory.name}
            onAddGame={handleAddNew}
          />
        ) : filteredGames.length === 0 ? (
          <div className="text-center py-20">
            {(games?.length || 0) === 0 ? (
              <div className="max-w-sm mx-auto">
                <div className="text-5xl mb-4">{theme === 'neon-arcade' ? '⬛' : theme === 'retro-collector' ? '📦' : '📭'}</div>
                <h2 className="text-xl font-semibold mb-2">
                  {theme === 'neon-arcade' ? 'VAULT EMPTY' : theme === 'retro-collector' ? 'No Entries Yet' : 'Start Your Collection'}
                </h2>
                <p className="text-muted-foreground mb-6 text-sm">
                  {theme === 'neon-arcade' ? '// Add your first game to begin tracking' : 'Add games to track your collection, wishlist, and purchases.'}
                </p>
                <Button onClick={handleAddNew} size="lg">
                  <Plus size={18} className="mr-2" />
                  {theme === 'neon-arcade' ? 'INSERT FIRST ENTRY' : theme === 'retro-collector' ? 'Record First Entry' : 'Add Your First Game'}
                </Button>
              </div>
            ) : (
              <div className="max-w-sm mx-auto">
                <div className="text-5xl mb-4">🔍</div>
                <h2 className="text-xl font-semibold mb-2">No matches found</h2>
                <p className="text-muted-foreground mb-6 text-sm">Try adjusting your filters or search query.</p>
                <Button variant="outline" onClick={() => { setSearchQuery(''); setPlatformFilter('all'); setStatusFilter('all'); }}>
                  Clear Filters
                </Button>
              </div>
            )}
          </div>
        ) : gamesView === 'wall' ? (
          <CollectionShelf items={filteredGames} categories={catList} kind="games" describe={describeGame}
            onEdit={handleEditGame} onDelete={game => handleDeleteGame(game.id)} />
        ) : (
          <div className={collectionGridClass(theme)}>
            {filteredGames.map(game => (
              <GameCard
                key={game.id}
                game={game}
                onEdit={handleEditGame}
                onDelete={handleDeleteGame}
                categories={catList}
              />
            ))}
          </div>
        )}
      </main> : (
        <HardwareCollection
          categories={catList}
          platform={platformFilter}
          search={hardwareSearch}
          status={hardwareStatus}
          addOpen={hardwareAddOpen}
          onAddClose={() => setHardwareAddOpen(false)}
          items={hardware.items}
          loading={hardware.loading || categoriesLoading}
          loadError={categoriesError ? `Could not load categories: ${categoriesError.message}` : hardware.loadError}
          saving={hardware.saving}
          onRetry={categoriesError ? () => window.location.reload() : hardware.retry}
          onSave={hardware.save}
          onDelete={hardware.remove}
          view={hardwareView}
        />
      )}

      <GameDialog open={dialogOpen} onOpenChange={handleDialogClose} onSave={handleSaveGame} game={editingGame} categories={catList} initialPlatform={platformFilter === 'all' ? undefined : platformFilter} />
    </div>
  );
}

export default App;
