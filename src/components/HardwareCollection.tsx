import { useMemo, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { DownloadSimple, Pencil, Plus, Trash, UploadSimple } from '@phosphor-icons/react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { hardwareSections } from '@/lib/hardware';
import { isValidCoverUrl } from '@/lib/covers';
import { downloadCSV, exportHardwareToCSV, parseHardwareCSV } from '@/lib/csv';
import type { Hardware } from '@/lib/types';
import type { PlatformCategory } from './CategoryDialog';
import { CoverImage } from './CoverImage';

interface HardwareCollectionProps {
  categories: PlatformCategory[];
  platform: string;
  onPlatformChange: (platform: string) => void;
  items: Hardware[];
  loading: boolean;
  loadError?: string;
  saving: boolean;
  onRetry: () => void;
  onSave: (item: Hardware) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
  onImport: (items: Hardware[]) => Promise<{ saved: number; error?: string }>;
}

export function HardwareCollection({
  categories, platform, onPlatformChange, items, loading, loadError, saving, onRetry, onSave, onDelete, onImport,
}: HardwareCollectionProps) {
  const [search, setSearch] = useState('');
  const [draft, setDraft] = useState<{ item?: Hardware; platform: string } | null>(null);
  const [deleting, setDeleting] = useState<Hardware | null>(null);
  const [importReview, setImportReview] = useState<{ items: Hardware[]; errors: string[] } | null>(null);
  const [importError, setImportError] = useState('');
  const fileInput = useRef<HTMLInputElement>(null);

  const sections = useMemo(() => hardwareSections(categories, items), [categories, items]);
  const query = search.trim().toLowerCase();
  const available = !loading && !loadError && !saving;
  const visibleSections = sections.filter(section => platform === 'all' || section.id === platform);

  const exportHardware = () => {
    downloadCSV(exportHardwareToCSV(items), `hardware-collection-${new Date().toISOString().split('T')[0]}.csv`);
    toast.success(`Exported ${items.length} hardware ${items.length === 1 ? 'item' : 'items'}`);
  };

  const readImport = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    try {
      setImportError('');
      setImportReview(parseHardwareCSV(await file.text()));
    } catch (error) {
      toast.error('Could not read hardware CSV', {
        description: error instanceof Error ? error.message : 'Please try again.',
      });
    }
  };

  const importHardware = async () => {
    if (!importReview || importReview.errors.length || !importReview.items.length) return;
    const result = await onImport(importReview.items);
    if (result.error) {
      setImportReview({ items: importReview.items.slice(result.saved), errors: [] });
      setImportError(`Imported ${result.saved} of ${importReview.items.length} items. ${result.error}`);
      toast.error('Hardware import incomplete', {
        description: `Imported ${result.saved} of ${importReview.items.length} items. ${result.error}`,
      });
    } else {
      setImportReview(null);
      setImportError('');
      toast.success(`Imported ${result.saved} hardware ${result.saved === 1 ? 'item' : 'items'}`);
    }
  };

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
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-xl font-semibold">Hardware Collection</h2>
            <p className="text-sm text-muted-foreground">Owned consoles and accessories by platform</p>
            <p className="text-xs text-muted-foreground">Game CSV imports and exports do not include hardware.</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <input ref={fileInput} type="file" accept=".csv,text/csv" className="hidden"
              onChange={event => void readImport(event)} />
            <Button variant="outline" disabled={!available} onClick={() => fileInput.current?.click()}>
              <UploadSimple size={16} className="mr-1" /> Import Hardware
            </Button>
            <Button variant="outline" disabled={!available || items.length === 0}
              onClick={exportHardware} title="Export all hardware as CSV">
              <DownloadSimple size={16} className="mr-1" /> Export Hardware
            </Button>
            <Button
              disabled={!available || categories.length === 0}
              onClick={() => setDraft({ platform: categories.some(category => category.id === platform) ? platform : categories[0].id })}
            >
              <Plus size={16} className="mr-1" /> Add Hardware
            </Button>
          </div>
        </div>
        <div className="mt-4 mb-6 flex flex-col gap-3 sm:flex-row">
          <Input aria-label="Search hardware" placeholder="Search hardware..." value={search} onChange={event => setSearch(event.target.value)} />
          <Select value={platform} onValueChange={onPlatformChange}>
            <SelectTrigger aria-label="Hardware platform" className="w-full sm:w-56"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All platforms</SelectItem>
              {sections.map(section => <SelectItem key={section.id} value={section.id}>{section.name}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
        {loading ? (
          <p role="status" className="text-muted-foreground">Loading hardware...</p>
        ) : loadError ? (
          <div role="alert" className="space-y-3">
            <p>Could not load hardware: {loadError}</p>
            <Button variant="outline" onClick={onRetry}>Retry</Button>
          </div>
        ) : visibleSections.length === 0 ? (
          <p className="text-muted-foreground">No matching platform. Select another platform or add a category in Games.</p>
        ) : visibleSections.map(section => {
          const matching = items.filter(item => item.platform === section.id &&
            (!query || `${item.name} ${item.kind} ${item.notes || ''}`.toLowerCase().includes(query)))
            .sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }));
          return (
            <section key={section.id} className="mb-8" aria-label={`${section.name} hardware`}>
              <div className="mb-3 flex items-center justify-between gap-2">
                <h2 className="text-lg font-semibold">{section.name} / Hardware <span className="text-sm font-normal text-muted-foreground">({matching.length})</span></h2>
                {!section.removed && (
                  <Button size="sm" variant="outline" disabled={!available} onClick={() => setDraft({ platform: section.id })}>
                    <Plus size={14} className="mr-1" /> Add
                  </Button>
                )}
              </div>
              {matching.length === 0 ? (
                <p className="text-sm text-muted-foreground">{query ? 'No matching hardware.' : 'No hardware recorded yet.'}</p>
              ) : (
                <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
                  {matching.map(item => (
                    <Card key={item.id} className="p-4">
                      <div className="flex items-start justify-between gap-3">
                        <CoverImage
                          platform={item.platform}
                          coverUrl={item.coverUrl}
                          alt={`${item.name} image`}
                          className="h-16 w-12 shrink-0 rounded"
                          style={{ objectFit: 'contain' }}
                        />
                        <div className="min-w-0 flex-1">
                          <h3 className="font-semibold break-words">{item.name}</h3>
                          <p className="text-sm text-muted-foreground">
                            {item.kind === 'console' ? 'Console' : 'Accessory'} · Quantity: {item.quantity}
                          </p>
                          {item.serial && (
                            <p className="break-all text-sm text-muted-foreground">Serial number: {item.serial}</p>
                          )}
                          {item.purchasePrice != null && (
                            <p className="text-sm text-muted-foreground">Paid: £{item.purchasePrice.toFixed(2)}</p>
                          )}
                          {item.notes && <p className="mt-2 whitespace-pre-wrap break-words text-sm">{item.notes}</p>}
                        </div>
                        <div className="flex shrink-0 gap-1">
                          <Button size="icon" variant="ghost" aria-label={`Edit ${item.name}`} disabled={!available}
                            onClick={() => setDraft({ item, platform: item.platform })}><Pencil size={16} /></Button>
                          <Button size="icon" variant="ghost" aria-label={`Delete ${item.name}`} disabled={!available}
                            onClick={() => setDeleting(item)}><Trash size={16} /></Button>
                        </div>
                      </div>
                    </Card>
                  ))}
                </div>
              )}
            </section>
          );
        })}
      </main>

      {draft && (
        <HardwareDialog
          categories={categories}
          initialPlatform={draft.platform}
          item={draft.item}
          saving={saving}
          onClose={() => setDraft(null)}
          onSave={onSave}
        />
      )}
      <Dialog open={!!importReview} onOpenChange={open => { if (!open && !saving) setImportReview(null); }}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Import Hardware</DialogTitle>
            <DialogDescription>
              Imports add new records and can create duplicates. Unknown platforms remain visible as removed categories.
            </DialogDescription>
          </DialogHeader>
          {importReview && (
            <div className="space-y-2">
              <p>{importReview.items.length} {importReview.items.length === 1 ? 'item' : 'items'} ready to import.</p>
              {importReview.errors.length > 0 && (
                <div role="alert" className="max-h-48 overflow-y-auto text-sm text-destructive">
                  <p>Correct these errors before importing:</p>
                  <ul className="list-disc pl-5">
                    {importReview.errors.map((error, index) => <li key={index}>{error}</li>)}
                  </ul>
                </div>
              )}
              {importError && <p role="alert" className="text-sm text-destructive">{importError} Retry to import the remaining items.</p>}
            </div>
          )}
          <DialogFooter>
            <Button type="button" variant="outline" disabled={saving} onClick={() => setImportReview(null)}>Cancel</Button>
            <Button type="button" disabled={saving || !importReview?.items.length || !!importReview.errors.length}
              onClick={() => void importHardware()}>{saving ? 'Importing...' : 'Import Hardware'}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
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
          <DialogDescription>Record an owned console or accessory.</DialogDescription>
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
