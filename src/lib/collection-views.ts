export type CollectionViews = 'grid' | 'wall' | 'both';
export type CollectionView = 'grid' | 'wall';
export type ViewCollection = 'games' | 'hardware';

// Hardware photos suit the wall less well, so it starts on the grid.
const DEFAULT_VIEWS: Readonly<Record<ViewCollection, CollectionViews>> = { games: 'both', hardware: 'grid' };

function read(key: string): string | null {
  try { return localStorage.getItem(key); } catch { return null; }
}

function write(key: string, value: string) {
  try { localStorage.setItem(key, value); } catch { /* storage unavailable: keep in memory only */ }
}

export function loadCollectionViews(collection: ViewCollection): CollectionViews {
  const stored = read(`gamevault-views-${collection}`);
  return stored === 'grid' || stored === 'wall' || stored === 'both' ? stored : DEFAULT_VIEWS[collection];
}

export function saveCollectionViews(collection: ViewCollection, views: CollectionViews) {
  write(`gamevault-views-${collection}`, views);
}

export function loadActiveView(collection: ViewCollection): CollectionView {
  return read(`gamevault-view-${collection}`) === 'wall' ? 'wall' : 'grid';
}

export function saveActiveView(collection: ViewCollection, view: CollectionView) {
  write(`gamevault-view-${collection}`, view);
}

/** The view to render: a single enabled view wins over the remembered toggle choice. */
export function resolveView(views: CollectionViews, active: CollectionView): CollectionView {
  return views === 'both' ? active : views;
}
