import { useMemo, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react';
import { CoverImage } from './CoverImage';
import './collection-shelf.css';

interface ShelfItem {
  id: string;
  name: string;
  platform: string;
  serial?: string;
  coverUrl?: string;
}

export interface ShelfDetails {
  status: 'owned' | 'wanted' | 'priority';
  facts: { label: string; value: string }[];
  notes?: string;
}

interface CollectionShelfProps<T extends ShelfItem> {
  items: T[];
  categories: { id: string; name: string }[];
  kind: 'games' | 'hardware';
  describe: (item: T) => ShelfDetails;
  onEdit: (item: T) => void;
  onDelete: (item: T) => void;
  actionsDisabled?: boolean;
}

const PLATFORM_COLORS: Readonly<Record<string, string>> = {
  PS1: '#6964d8',
  PS2: '#3265d6',
  PS3: '#62728b',
  PSP: '#8859c3',
  XBOX: '#20824c',
  XBOXONE: '#20824c',
  PC: '#127c91',
  WII: '#2281ba',
  SWITCH: '#c53849',
};

// Box proportions per platform, so every cover on a shelf shares one height.
const COVER_ASPECTS: Readonly<Record<string, string>> = {
  PS1: '1 / 1',
  PS2: '5 / 7',
  PS3: '4 / 5',
  PSP: '4 / 7',
  XBOX: '5 / 7',
  XBOXONE: '4 / 5',
  PC: '92 / 43',
  WII: '5 / 7',
  SWITCH: '5 / 8',
};

const STATUS_LABEL = { owned: 'Owned', wanted: 'Wishlist', priority: 'Priority' } as const;

function shelfStyle(platform: string, kind: 'games' | 'hardware') {
  const id = platform.toUpperCase();
  const aspect = kind === 'games' ? COVER_ASPECTS[id] ?? '5 / 7' : '1 / 1';
  const [width, height] = aspect.split('/').map(Number);
  const ratio = width / height;
  const wide = ratio > 1.2;
  return {
    '--platform-color': PLATFORM_COLORS[id] ?? '#62728b',
    '--cover-aspect': aspect,
    '--cover-ratio': ratio,
    '--tile-width': wide ? '11rem' : '6.75rem',
  } as CSSProperties;
}

function Cover({ item, kind, className }: { item: ShelfItem; kind: 'games' | 'hardware'; className: string }) {
  return (
    <CoverImage
      platform={item.platform}
      name={kind === 'games' ? item.name : undefined}
      serial={kind === 'games' ? item.serial : undefined}
      coverUrl={item.coverUrl}
      alt=""
      className={className}
      style={kind === 'hardware' ? { objectFit: 'contain' } : undefined}
      fallback={(
        <span className={`${className} shelf-cover-text`} aria-hidden="true">
          <span>{item.platform}</span>
          <strong>{item.name}</strong>
        </span>
      )}
    />
  );
}

export function CollectionShelf<T extends ShelfItem>({
  items, categories, kind, describe, onEdit, onDelete, actionsDisabled = false,
}: CollectionShelfProps<T>) {
  const [selectedId, setSelectedId] = useState<string>();
  // Keeps keyboard focus on the last chosen cover after it is deselected.
  const [anchorId, setAnchorId] = useState<string>();
  const coverRefs = useRef(new Map<string, HTMLButtonElement>());

  const shelves = useMemo(() => {
    const order = categories.map(category => category.id);
    const groups = new Map<string, T[]>();
    items.forEach(item => groups.set(item.platform, [...(groups.get(item.platform) ?? []), item]));
    return [...groups.entries()]
      .sort(([a], [b]) => {
        const left = order.indexOf(a);
        const right = order.indexOf(b);
        return (left < 0 ? order.length : left) - (right < 0 ? order.length : right) || a.localeCompare(b);
      })
      .map(([platform, shelfItems]) => ({
        platform,
        name: categories.find(category => category.id === platform)?.name ?? platform,
        items: shelfItems,
      }));
  }, [items, categories]);

  const ordered = useMemo(() => shelves.flatMap(shelf => shelf.items), [shelves]);
  if (!ordered.length) return null;
  const selected = ordered.find(item => item.id === selectedId);
  const tabStopId = (selected ?? ordered.find(item => item.id === anchorId) ?? ordered[0]).id;

  const noun = kind === 'games' ? 'title' : 'item';

  const select = (id: string) => {
    setSelectedId(id);
    setAnchorId(id);
  };

  const toggle = (id: string) => {
    if (id === selected?.id) setSelectedId(undefined);
    else select(id);
  };

  const deselect = () => {
    if (!selected) return;
    const id = selected.id;
    setSelectedId(undefined);
    requestAnimationFrame(() => coverRefs.current.get(id)?.focus());
  };

  const focusItem = (item: T) => {
    select(item.id);
    requestAnimationFrame(() => coverRefs.current.get(item.id)?.focus());
  };

  const move = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    if (event.key === 'Escape' && selected) {
      event.preventDefault();
      setSelectedId(undefined);
      return;
    }
    const target = {
      ArrowRight: index + 1, ArrowDown: index + 1, ArrowLeft: index - 1, ArrowUp: index - 1,
      Home: 0, End: ordered.length - 1,
    }[event.key];
    if (target === undefined) return;
    event.preventDefault();
    focusItem(ordered[Math.max(0, Math.min(ordered.length - 1, target))]);
  };

  const register = (id: string) => (element: HTMLButtonElement | null) => {
    if (element) coverRefs.current.set(id, element);
    else coverRefs.current.delete(id);
  };

  return (
    <section
      className={selected ? 'library has-selection' : 'library'}
      onKeyDown={event => { if (event.key === 'Escape' && selected) deselect(); }}
      aria-label={`${kind === 'games' ? 'Game' : 'Hardware'} library`}>
      <div className="library-case">
        {shelves.map(shelf => {
          const owned = shelf.items.filter(item => describe(item).status === 'owned').length;
          return (
            <div className="library-shelf" key={shelf.platform} style={shelfStyle(shelf.platform, kind)}>
              <h3 className="library-shelf-heading">
                {shelf.name}<span>{owned} of {shelf.items.length} owned</span>
              </h3>
              <div className="wall-grid" role="listbox" aria-label={`${shelf.name} ${noun}s`}>
                {shelf.items.map(item => {
                  const status = describe(item).status;
                  const isSelected = item.id === selected?.id;
                  return (
                    <button
                      type="button"
                      key={item.id}
                      ref={register(item.id)}
                      role="option"
                      aria-selected={isSelected}
                      aria-label={`${item.name}, ${STATUS_LABEL[status]}`}
                      title={item.name}
                      tabIndex={item.id === tabStopId ? 0 : -1}
                      className={`wall-tile is-${status}`}
                      onClick={() => toggle(item.id)}
                      onKeyDown={event => move(event, ordered.indexOf(item))}
                    >
                      <Cover item={item} kind={kind} className="wall-cover" />
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>

      {selected && (
        <SelectedItemPanel
          item={selected}
          kind={kind}
          platformName={categories.find(category => category.id === selected.platform)?.name ?? selected.platform}
          details={describe(selected)}
          actionsDisabled={actionsDisabled}
          onClose={deselect}
          onEdit={() => onEdit(selected)}
          onDelete={() => onDelete(selected)}
        />
      )}
    </section>
  );
}

interface SelectedItemPanelProps {
  item: ShelfItem;
  kind: 'games' | 'hardware';
  platformName: string;
  details: ShelfDetails;
  actionsDisabled?: boolean;
  onClose: () => void;
  onEdit: () => void;
  onDelete: () => void;
}

export function SelectedItemPanel({
  item, kind, platformName, details, actionsDisabled = false, onClose, onEdit, onDelete,
}: SelectedItemPanelProps) {
  return (
    <aside className="library-stand" style={shelfStyle(item.platform, kind)} aria-label="Selected item">
      <button type="button" className="library-close" aria-label={`Close ${item.name} details`} onClick={onClose}>×</button>
      <div className="library-preview">
        <div key={item.id} className="library-cover">
          <Cover item={item} kind={kind} className="library-cover-image" />
        </div>
      </div>
      <div className="library-details">
        <h3 className="library-title" aria-live="polite">{item.name}</h3>
        <div className="library-meta">
          <span>{platformName}</span>
          <span className={`library-status is-${details.status}`}>{STATUS_LABEL[details.status]}</span>
        </div>
        {details.facts.length > 0 && (
          <dl className="library-facts">
            {details.facts.map(fact => (
              <div key={fact.label}>
                <dt>{fact.label}</dt>
                <dd>{fact.value}</dd>
              </div>
            ))}
          </dl>
        )}
        {details.notes && <p className="library-notes">{details.notes}</p>}
        <div className="library-actions">
          <button type="button" disabled={actionsDisabled} onClick={onEdit}>Edit</button>
          <button type="button" className="is-danger" disabled={actionsDisabled} onClick={onDelete}>Delete</button>
        </div>
      </div>
    </aside>
  );
}
