import { Pencil, Star, Trash } from '@phosphor-icons/react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { useTheme } from '@/contexts/theme-context';
import { PLATFORM_LOGOS, type Hardware } from '@/lib/types';
import type { PlatformCategory } from './CategoryDialog';
import { CoverImage } from './CoverImage';
import { PlatformLogo } from './PlatformLogo';

interface HardwareCardProps {
  item: Hardware;
  category?: PlatformCategory;
  available: boolean;
  onEdit: () => void;
  onDelete: () => void;
}

export function HardwareCard({ item, category, available, onEdit, onDelete }: HardwareCardProps) {
  return (
    <Dialog>
      <HardwareCardContent item={item} category={category} available={available} onEdit={onEdit} onDelete={onDelete} />
        <DialogContent aria-describedby={undefined} className="max-w-2xl max-h-[90vh] overflow-y-auto p-0">
          <div className="flex flex-col sm:flex-row">
            <div className="sm:w-56 flex-shrink-0 bg-muted/40 flex items-center justify-center p-6">
              <CoverImage platform={item.platform} coverUrl={item.coverUrl} alt={`${item.name} image`}
                className="w-full rounded shadow-lg" style={{ objectFit: 'contain', maxHeight: '280px' }} />
            </div>
            <div className="flex-1 p-6 min-w-0">
              <DialogHeader className="mb-4">
                <div className="flex items-center gap-2 mb-1">
                  {(category?.logoUrl || PLATFORM_LOGOS[item.platform]) && <PlatformLogo platform={item.platform} size="sm" logoUrl={category?.logoUrl} />}
                  <span className="text-xs text-muted-foreground font-medium">{category?.name ?? item.platform}</span>
                </div>
                <DialogTitle className="text-xl leading-snug break-words">{item.name}</DialogTitle>
              </DialogHeader>
              <div className="flex flex-wrap gap-1.5 mb-5">
                {item.acquired !== false ? (
                  <Badge className="bg-indigo-600 text-white dark:bg-indigo-500">Owned</Badge>
                ) : (
                  <Badge variant="outline">Wishlist</Badge>
                )}
                {item.acquired === false && item.priority && (
                  <Badge className="bg-amber-100 text-amber-800 border border-amber-300 dark:bg-amber-900/40 dark:text-amber-300 dark:border-amber-700/50">
                    <Star weight="fill" size={10} /> Priority
                  </Badge>
                )}
              </div>
              <dl className="space-y-2 text-sm">
                <HardwareDetailRow label="Type">{item.kind === 'console' ? 'Console' : 'Accessory'}</HardwareDetailRow>
                <HardwareDetailRow label="Quantity">{item.quantity}</HardwareDetailRow>
                {item.serial && <HardwareDetailRow label="Serial">{item.serial}</HardwareDetailRow>}
                {item.purchasePrice != null && <HardwareDetailRow label="Purchase price">£{item.purchasePrice.toFixed(2)}</HardwareDetailRow>}
                {item.notes && (
                  <div className="pt-2">
                    <dt className="text-xs font-medium text-muted-foreground mb-1 uppercase tracking-wide">Notes</dt>
                    <dd className="text-foreground whitespace-pre-wrap break-words rounded bg-muted/50 p-3 text-sm leading-relaxed">{item.notes}</dd>
                  </div>
                )}
              </dl>
            </div>
          </div>
        </DialogContent>
    </Dialog>
  );
}

function HardwareDetailRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex gap-3">
      <dt className="w-32 flex-shrink-0 text-xs font-medium text-muted-foreground uppercase tracking-wide pt-0.5">{label}</dt>
      <dd className="text-foreground font-medium break-words min-w-0">{children}</dd>
    </div>
  );
}

function HardwareCardContent({ item, category, available, onEdit, onDelete }: HardwareCardProps) {
  const { theme } = useTheme();
  const platformName = category?.name ?? item.platform;
  const kind = item.kind === 'console' ? 'Console' : 'Accessory';
  const price = item.purchasePrice != null ? `£${item.purchasePrice.toFixed(2)}` : undefined;
  const owned = item.acquired !== false;
  const priority = !owned && item.priority === true;
  const statusClass = owned ? 'status-owned' : priority ? 'status-priority' : 'status-wanted';
  const statusColor = owned ? '#4ade80' : priority ? '#fb923c' : '#a78bfa';
  const platformLogo = category?.logoUrl || PLATFORM_LOGOS[item.platform];
  const image = (className: string, retro = false) => (
    <DialogTrigger asChild>
      <button type="button" aria-label={`View ${item.name} details`}
        className={`${className} cursor-pointer hover:opacity-80 transition-opacity focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary`}>
        <CoverImage platform={item.platform} coverUrl={item.coverUrl} alt={`${item.name} image`}
          className="w-full h-full" style={{ objectFit: 'contain', ...(retro ? { border: '2px solid #c5a572' } : {}) }} />
      </button>
    </DialogTrigger>
  );
  const actions = (className: string, buttonClass: string, size: number, outline = false) => (
    <div className={className}>
      <Button size="icon" variant={outline ? 'outline' : 'ghost'} aria-label={`Edit ${item.name}`} disabled={!available}
        onClick={onEdit} className={buttonClass}><Pencil size={size} /></Button>
      <Button size="icon" variant={outline ? 'outline' : 'ghost'} aria-label={`Delete ${item.name}`} disabled={!available}
        onClick={onDelete} className={`${buttonClass} text-destructive`}><Trash size={size} /></Button>
    </div>
  );

  if (theme === 'neon-arcade') {
    return (
      <Card className={`p-5 game-card ${statusClass}`}>
        <div className="flex items-start justify-between gap-3">
          {image('w-10 h-14 rounded flex-shrink-0 opacity-80')}
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 mb-3">
              <span className="text-primary font-mono text-xs opacity-50 break-words">[{platformName.toUpperCase().replace(/\s/g, '_')}]</span>
            </div>
            <h3 className="font-mono font-bold text-sm mb-3 leading-snug break-words" style={{ color: 'var(--primary)' }}>
              <span className="opacity-40 mr-1">&gt;</span>{item.name}
            </h3>
            <div className="font-mono text-xs space-y-1" style={{ color: 'var(--muted-foreground)' }}>
              <div><span className="opacity-50">STATUS:</span> <span className="font-bold" style={{ color: statusColor }}>{owned ? '✓ ACQUIRED' : priority ? '⚡ PRIORITY' : '◈ HUNTING'}</span></div>
              <div><span className="opacity-50">TYPE:</span> {kind.toUpperCase()}</div>
              {item.quantity > 1 && <div><span className="opacity-50">QUANTITY:</span> {item.quantity}</div>}
              {item.serial && <div className="break-all"><span className="opacity-50">SERIAL:</span> {item.serial}</div>}
              {price && <div><span className="opacity-50">COST:</span> <span className="text-primary">{price}</span></div>}
              {item.notes && <p className="mt-2 opacity-70 italic whitespace-pre-wrap break-words">// {item.notes}</p>}
            </div>
          </div>
          {actions('flex flex-col gap-1.5 flex-shrink-0', 'h-7 w-7', 13)}
        </div>
      </Card>
    );
  }

  if (theme === 'dashboard-pro') {
    return (
      <Card className={`game-card ${statusClass}`}>
        <div className="flex items-center gap-3">
          <span className="flex-shrink-0 w-2 h-2 rounded-full" style={{ backgroundColor: owned ? '#10b981' : priority ? '#ef4444' : '#f59e0b' }} title={owned ? 'Owned' : priority ? 'Priority' : 'Wanted'} />
          {image('w-8 h-10 rounded flex-shrink-0')}
          <div className="flex-1 min-w-0">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <h3 className="font-medium text-sm break-words">{item.name}</h3>
                <div className="text-xs mt-0.5" style={{ color: 'var(--muted-foreground)' }}>
                  <span className="font-mono">{platformName}</span> · {kind}{item.quantity > 1 && <> · Quantity: {item.quantity}</>}
                  {price && <> · {price}</>}
                </div>
                {item.serial && <p className="text-xs mt-0.5 break-all text-muted-foreground">Serial number: {item.serial}</p>}
                {item.notes && <p className="text-xs mt-0.5 italic whitespace-pre-wrap break-words text-muted-foreground">{item.notes}</p>}
              </div>
              {actions('flex items-center gap-1 flex-shrink-0', 'h-6 w-6', 11)}
            </div>
          </div>
        </div>
      </Card>
    );
  }

  if (theme === 'retro-collector') {
    return (
      <Card className={`p-5 game-card ${statusClass}`} style={{ fontFamily: 'Georgia, serif' }}>
        <div className="flex items-start justify-between gap-4">
          {image('w-12 h-16 rounded-sm flex-shrink-0', true)}
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 mb-2" style={{ borderBottom: '1px dashed #c5a572', paddingBottom: '8px' }}>
              {platformLogo && <PlatformLogo platform={item.platform} size="sm" logoUrl={platformLogo} />}
              <span className="text-xs uppercase tracking-widest font-bold break-words" style={{ color: 'var(--muted-foreground)', fontFamily: 'ui-monospace, monospace' }}>{platformName}</span>
            </div>
            <h3 className="font-bold text-base mb-3 leading-snug tracking-tight break-words">{item.name}</h3>
            <div className="flex flex-wrap gap-2 mb-3">
              <span className="text-xs font-black uppercase tracking-widest px-2 py-0.5"
                style={{ border: `2px solid ${owned ? '#166534' : '#92400e'}`, color: owned ? '#166534' : '#92400e', borderRadius: '2px', fontFamily: 'ui-monospace, monospace' }}>{owned ? '● OWNED' : '○ WANTED'}</span>
              {priority && <span className="text-xs font-black uppercase tracking-widest px-2 py-0.5"
                style={{ border: '2px solid #b45309', color: '#b45309', borderRadius: '2px', fontFamily: 'ui-monospace, monospace' }}>★ PRIORITY</span>}
            </div>
            <div className="text-sm space-y-0.5" style={{ color: 'var(--muted-foreground)' }}>
              <p>{kind}{item.quantity > 1 && <> · Quantity: {item.quantity}</>}</p>
              {item.serial && <p className="break-all">Serial number — {item.serial}</p>}
              {price && <p>Purchase — <strong>{price}</strong></p>}
              {item.notes && <p className="mt-2 text-xs italic whitespace-pre-wrap break-words">"{item.notes}"</p>}
            </div>
          </div>
          {actions('flex flex-col gap-1 flex-shrink-0', 'h-7 w-7', 13, true)}
        </div>
      </Card>
    );
  }

  return (
    <Card className={`p-6 game-card ${statusClass}`}>
      <div className="flex items-start justify-between gap-4">
        {image('w-12 h-16 rounded flex-shrink-0')}
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 mb-3">
            {platformLogo && <PlatformLogo platform={item.platform} size="sm" logoUrl={platformLogo} />}
            <span className="text-xs text-muted-foreground font-medium break-words">{platformName}</span>
          </div>
          <h3 className="font-semibold text-base mb-3 leading-snug break-words">{item.name}</h3>
          <div className="flex flex-wrap gap-1.5 mb-3">
            {owned ? (
              <Badge className="bg-indigo-600 text-white dark:bg-indigo-500 dark:text-white">Owned</Badge>
            ) : (
              <Badge className="bg-slate-100 text-slate-700 border border-slate-300 dark:bg-zinc-800 dark:text-zinc-300 dark:border-zinc-600">Wishlist</Badge>
            )}
            {priority && <Badge className="bg-amber-100 text-amber-800 border border-amber-300 dark:bg-amber-900/40 dark:text-amber-300 dark:border-amber-700/50 flex items-center gap-1"><Star weight="fill" size={10} /> Priority</Badge>}
          </div>
          <div className="text-sm text-muted-foreground space-y-0.5">
            <p>{kind}{item.quantity > 1 && <> · Quantity: {item.quantity}</>}</p>
            {item.serial && <p className="break-all">Serial number: {item.serial}</p>}
            {price && <p>Paid: <span className="text-foreground font-medium">{price}</span></p>}
            {item.notes && <p className="mt-2 text-xs italic whitespace-pre-wrap break-words">{item.notes}</p>}
          </div>
        </div>
        {actions('flex gap-1.5 flex-shrink-0', 'h-8 w-8', 14)}
      </div>
    </Card>
  );
}
