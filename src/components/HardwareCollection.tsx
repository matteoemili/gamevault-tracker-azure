import { useMemo, useState, type FormEvent } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { Switch } from '@/components/ui/switch';
import { hardwareSections, matchesHardwareFilters } from '@/lib/hardware';
import { isValidCoverUrl } from '@/lib/covers';
import type { Hardware, StatusFilter } from '@/lib/types';
import type { PlatformCategory } from './CategoryDialog';
import { HardwareCard } from './HardwareCard';
import { useTheme } from '@/contexts/theme-context';
import { collectionGridClass } from '@/lib/themes';
import { CollectionShelf, type ShelfDetails } from './CollectionShelf';
import type { CollectionView } from '@/lib/collection-views';

export function describeHardware(item: Hardware): ShelfDetails {
  const facts = [
    { label: 'Type', value: item.kind === 'console' ? 'Console' : 'Accessory' },
    { label: 'Quantity', value: item.quantity > 1 ? String(item.quantity) : undefined },
    { label: 'Paid', value: item.purchasePrice == null ? undefined : `£${item.purchasePrice.toFixed(2)}` },
    { label: 'Serial', value: item.serial },
  ].filter((fact): fact is { label: string; value: string } => Boolean(fact.value));
  const owned = item.acquired !== false;
  return { status: owned ? 'owned' : item.priority ? 'priority' : 'wanted', facts, notes: item.notes };
}

interface HardwareCollectionProps {
  categories: PlatformCategory[];
  platform: string;
  search: string;
  status: StatusFilter;
  addOpen: boolean;
  onAddClose: () => void;
  items: Hardware[];
  loading: boolean;
  loadError?: string;
  saving: boolean;
  onRetry: () => void;
  onSave: (item: Hardware) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
  view?: CollectionView;
}

export function HardwareCollection({
  categories, platform, search, status, addOpen, onAddClose, items, loading, loadError, saving, onRetry, onSave, onDelete, view = 'grid',
}: HardwareCollectionProps) {
  const { theme } = useTheme();
  const [draft, setDraft] = useState<{ item?: Hardware; platform: string } | null>(null);
  const [deleting, setDeleting] = useState<Hardware | null>(null);

  const sections = useMemo(() => hardwareSections(categories, items), [categories, items]);
  const query = search.trim().toLowerCase();
  const available = !loading && !loadError && !saving;
  const visibleSections = sections.filter(section => platform === 'all' || section.id === platform);
  const visibleItems = visibleSections.flatMap(section =>
    items.filter(item => item.platform === section.id && matchesHardwareFilters(item, search, status))
      .sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' })),
  );
  const activeDraft = draft ?? (addOpen && categories.length > 0
    ? { platform: categories.some(category => category.id === platform) ? platform : categories[0].id }
    : null);

  const deleteItem = async () => {
    if (!deleting) return;
    try {
      await onDelete(deleting.id);
      setDeleting(null);
      toast.success('Hardware deleted');
    } catch (error) {
      toast.error('Could not delete hardware', {
        description: error instanceof Error ? error.message : 'Please try again.',
      });
    }
  };

  return (
    <>
      <main className="container mx-auto max-w-7xl px-4 py-6">
        {loading ? (
          <p role="status" className="text-muted-foreground">Loading hardware...</p>
        ) : loadError ? (
          <div role="alert" className="space-y-3">
            <p>Could not load hardware: {loadError}</p>
            <Button variant="outline" onClick={onRetry}>Retry</Button>
          </div>
        ) : visibleSections.length === 0 ? (
          <p className="text-muted-foreground">No matching platform. Select another platform or add a category in Games.</p>
        ) : visibleItems.length === 0 ? (
          <p className="text-sm text-muted-foreground">{query || status !== 'all' ? 'No matching hardware.' : 'No hardware recorded yet.'}</p>
        ) : view === 'wall' ? (
          <CollectionShelf<Hardware> items={visibleItems} categories={sections} kind="hardware" describe={describeHardware}
            actionsDisabled={!available} onEdit={item => setDraft({ item, platform: item.platform })} onDelete={setDeleting} />
        ) : (
          <div className={collectionGridClass(theme)}>
            {visibleItems.map(item => (
              <HardwareCard key={item.id} item={item} category={categories.find(category => category.id === item.platform)}
                available={available} onEdit={() => setDraft({ item, platform: item.platform })} onDelete={() => setDeleting(item)} />
            ))}
          </div>
        )}
      </main>

      {activeDraft && (
        <HardwareDialog
          categories={categories}
          initialPlatform={activeDraft.platform}
          item={'item' in activeDraft ? activeDraft.item : undefined}
          saving={saving}
          onClose={() => { setDraft(null); onAddClose(); }}
          onSave={onSave}
        />
      )}
      <AlertDialog open={!!deleting} onOpenChange={open => { if (!open && !saving) setDeleting(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete hardware?</AlertDialogTitle>
            <AlertDialogDescription>Remove {deleting?.name} from your hardware collection?</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={saving}>Cancel</AlertDialogCancel>
            <AlertDialogAction disabled={saving} onClick={event => { event.preventDefault(); void deleteItem(); }}>Delete</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

interface HardwareDialogProps {
  categories: PlatformCategory[];
  initialPlatform: string;
  item?: Hardware;
  saving: boolean;
  onClose: () => void;
  onSave: (item: Hardware) => Promise<void>;
}

function HardwareDialog({ categories, initialPlatform, item, saving, onClose, onSave }: HardwareDialogProps) {
  const [name, setName] = useState(item?.name ?? '');
  const [platform, setPlatform] = useState(item?.platform ?? initialPlatform);
  const [kind, setKind] = useState<Hardware['kind']>(item?.kind ?? 'console');
  const [quantity, setQuantity] = useState(String(item?.quantity ?? 1));
  const [acquired, setAcquired] = useState(item?.acquired !== false);
  const [priority, setPriority] = useState(item?.priority ?? false);
  const [serial, setSerial] = useState(item?.serial ?? '');
  const [purchasePrice, setPurchasePrice] = useState(item?.purchasePrice?.toString() ?? '');
  const [coverUrl, setCoverUrl] = useState(item?.coverUrl ?? '');
  const [notes, setNotes] = useState(item?.notes ?? '');

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const count = Number(quantity);
    const price = purchasePrice === '' ? undefined : Number(purchasePrice);
    const imageUrl = coverUrl.trim();
    if (!name.trim() || !platform || !Number.isSafeInteger(count) || count < 1) {
      toast.error('Enter a name, platform and whole quantity of at least one.');
      return;
    }
    if ((price !== undefined && (!Number.isFinite(price) || price < 0)) ||
        (imageUrl && !isValidCoverUrl(imageUrl))) {
      toast.error('Enter a valid purchase price and HTTP or HTTPS image URL.');
      return;
    }
    try {
      await onSave({
        id: item?.id ?? crypto.randomUUID(),
        name: name.trim(),
        platform,
        kind,
        quantity: count,
        acquired,
        priority,
        serial: serial.trim() || undefined,
        purchasePrice: price,
        coverUrl: imageUrl || undefined,
        notes: notes.trim() || undefined,
      });
      toast.success(item ? 'Hardware updated' : 'Hardware added');
      onClose();
    } catch (error) {
      toast.error('Could not save hardware', {
        description: error instanceof Error ? error.message : 'Please try again.',
      });
    }
  };

  return (
    <Dialog open onOpenChange={open => { if (!open && !saving) onClose(); }}>
      <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{item ? 'Edit Hardware' : 'Add Hardware'}</DialogTitle>
          <DialogDescription>Record a console or accessory in your collection or wishlist.</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="flex flex-col gap-4">
          <div className="flex flex-col gap-2">
            <Label htmlFor="hardware-name">Name *</Label>
            <Input id="hardware-name" value={name} onChange={event => setName(event.target.value)} required />
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="hardware-platform">Platform *</Label>
            <Select value={platform} onValueChange={setPlatform}>
              <SelectTrigger id="hardware-platform"><SelectValue placeholder="Select platform" /></SelectTrigger>
              <SelectContent>
                {!categories.some(category => category.id === platform) && platform && (
                  <SelectItem value={platform}>{platform} (removed category)</SelectItem>
                )}
                {categories.map(category => <SelectItem key={category.id} value={category.id}>{category.name}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="hardware-kind">Type *</Label>
            <Select value={kind} onValueChange={value => {
              if (value === 'console' || value === 'accessory') setKind(value);
            }}>
              <SelectTrigger id="hardware-kind"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="console">Console</SelectItem>
                <SelectItem value="accessory">Accessory</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="hardware-quantity">Quantity *</Label>
            <Input id="hardware-quantity" type="number" min="1" step="1" value={quantity}
              onChange={event => setQuantity(event.target.value)} required />
          </div>
          <div className="flex items-center gap-2">
            <Switch id="hardware-acquired" checked={acquired} onCheckedChange={setAcquired} />
            <Label htmlFor="hardware-acquired">Acquired</Label>
          </div>
          {!acquired && <div className="flex items-center gap-2">
            <Switch id="hardware-priority" checked={priority} onCheckedChange={setPriority} />
            <Label htmlFor="hardware-priority">Priority Purchase</Label>
          </div>}
          <div className="flex flex-col gap-2">
            <Label htmlFor="hardware-serial">Serial Number</Label>
            <Input id="hardware-serial" value={serial} onChange={event => setSerial(event.target.value)} />
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="hardware-price">Purchase Price</Label>
            <Input id="hardware-price" type="number" min="0" step="0.01" value={purchasePrice}
              onChange={event => setPurchasePrice(event.target.value)} placeholder="Leave empty if untracked" />
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="hardware-image-url">Custom Image URL</Label>
            <Input id="hardware-image-url" type="url" pattern="[hH][tT][tT][pP][sS]?://.+"
              title="Enter an http or https URL" value={coverUrl}
              onChange={event => setCoverUrl(event.target.value)} placeholder="https://example.com/image.jpg" />
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="hardware-notes">Notes</Label>
            <Textarea id="hardware-notes" value={notes} onChange={event => setNotes(event.target.value)} rows={3} />
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" disabled={saving} onClick={onClose}>Cancel</Button>
            <Button type="submit" disabled={saving}>{saving ? 'Saving...' : 'Save Hardware'}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
