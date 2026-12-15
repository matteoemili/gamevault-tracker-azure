import { useState, useEffect, useRef } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { Calendar } from '@/components/ui/calendar';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Game, Platform } from '@/lib/types';
import { findXboxCovers } from '@/lib/xbox-covers';
import type { XboxCover } from '@/lib/xbox-covers';
import { PlatformCategory } from './CategoryDialog';
import { XboxCoverSearch } from './XboxCoverSearch';
import { Calendar as CalendarIcon } from '@phosphor-icons/react';
import { format, parseISO } from 'date-fns';

interface GameDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSave: (game: Game) => void;
  game?: Game;
  categories: PlatformCategory[];
  initialPlatform?: Platform;
}

export function GameDialog({ open, onOpenChange, onSave, game, categories, initialPlatform }: GameDialogProps) {
  const defaultPlatform = categories.find(category => category.id === initialPlatform)?.id
    ?? categories[0]?.id ?? '';
  const [formData, setFormData] = useState<Partial<Game>>(
    game || {
      name: '',
      platform: defaultPlatform,
      serial: '',
      acquired: false,
      priority: false
    }
  );

  // Reset the whole form only when the dialog opens or switches to a different
  // record, so a draft is never discarded by unrelated re-renders.
  const draftKey = useRef<string | null>(null);
  useEffect(() => {
    if (!open) {
      draftKey.current = null;
      return;
    }

    const currentKey = game?.id ?? 'new-game';
    if (draftKey.current === currentKey) return;
    draftKey.current = currentKey;

    setFormData(game ?? {
      name: '',
      platform: defaultPlatform,
      serial: '',
      acquired: false,
      priority: false
    });
    // defaultPlatform is intentionally omitted: it seeds a new draft but must
    // never reset one that is already being edited.
  }, [open, game]);

  // Categories can finish loading after the dialog opens. Fill in the platform
  // only while it is still unset, preserving every field the user has entered.
  useEffect(() => {
    if (!open || !defaultPlatform) return;
    setFormData(prev => (prev.platform ? prev : { ...prev, platform: defaultPlatform }));
  }, [open, defaultPlatform]);

  useEffect(() => {
    if (!open || formData.platform?.toUpperCase() !== 'XBOX' || !formData.name?.trim()) return;

    const timer = window.setTimeout(() => {
      void findXboxCovers(formData.name).catch(error => {
        console.error('Could not search Original Xbox covers.', error);
      });
    }, 400);
    return () => window.clearTimeout(timer);
  }, [open, formData.platform, formData.name]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!formData.name?.trim() || !formData.platform) return;

    const gameData: Game = {
      id: game?.id || crypto.randomUUID(),
      name: formData.name.trim(),
      platform: formData.platform as Platform,
      // Store undefined (not empty string) so Azure Table entities stay clean.
      serial: formData.serial?.trim() || undefined,
      coverUrl: formData.coverUrl?.trim() || undefined,
      acquired: formData.acquired || false,
      // Use ?? undefined to normalise any null that may have arrived from
      // Azure Table Storage JSON round-trips (JSON preserves null; TypeScript
      // optional fields expect undefined). This prevents null from being
      // written back and avoids the .toFixed(null) crash in the cards.
      targetPrice: formData.targetPrice ?? undefined,
      priority: formData.priority,
      purchasePrice: formData.purchasePrice ?? undefined,
      acquisitionDate: formData.acquisitionDate,
      seller: formData.seller,
      notes: formData.notes
    };

    onSave(gameData);
    onOpenChange(false);
    
    if (!game) {
      setFormData({
        name: '',
        platform: defaultPlatform,
        serial: '',
        acquired: false,
        priority: false
      });
    }
  };

  const handleDateSelect = (date: Date | undefined) => {
    setFormData(prev => ({
      ...prev,
      acquisitionDate: date ? format(date, 'yyyy-MM-dd') : undefined
    }));
  };

  const handleXboxCoverSelect = (cover: XboxCover) => {
    setFormData(prev => ({ ...prev, coverUrl: cover.cover_url }));
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{game ? 'Edit Game' : 'Add Game'}</DialogTitle>
        </DialogHeader>
        
        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <div className="flex flex-col gap-2">
            <Label htmlFor="name">Game Name *</Label>
            <Input
              id="name"
              value={formData.name || ''}
              onChange={(e) => setFormData(prev => ({ ...prev, name: e.target.value }))}
              required
            />
          </div>

          <div className="flex flex-col gap-2">
            <Label htmlFor="platform">Platform *</Label>
            <Select
              value={formData.platform}
              onValueChange={(value) => setFormData(prev => ({ ...prev, platform: value as Platform }))}
            >
              <SelectTrigger id="platform">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {categories.map((category) => (
                  <SelectItem key={category.id} value={category.id}>
                    {category.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="flex flex-col gap-2">
            <Label htmlFor="serial">{formData.platform?.toUpperCase() === 'XBOX' ? 'Serial Number / Title ID' : 'Serial Number'}</Label>
            <Input
              id="serial"
              value={formData.serial || ''}
              onChange={(e) => setFormData(prev => ({ ...prev, serial: e.target.value }))}
              placeholder={formData.platform?.toUpperCase() === 'XBOX' ? 'e.g. MS00402A or 4d530004' : 'e.g. SCES-00001'}
            />
            {formData.platform?.toUpperCase() === 'XBOX' && (
              <p className="text-xs text-muted-foreground">
                Read the small mastering code etched around the disc's inner ring (not the barcode), such as{' '}
                <span className="font-mono">MS00402A</span>. Enter that code directly, or its 8-character hexadecimal
                Title ID, such as <span className="font-mono">4d530004</span>. See the{' '}
                <a className="underline" href="https://mobcat.zip/XboxIDs/" target="_blank" rel="noreferrer">
                  Original Xbox Title ID database
                </a>
                {' '}if you need to look up a code.
              </p>
            )}
          </div>

          <div className="flex flex-col gap-2">
            <Label htmlFor="coverUrl">Custom Cover URL</Label>
            <Input
              id="coverUrl"
              type="url"
              pattern="[hH][tT][tT][pP][sS]?://.+"
              title="Enter an http or https URL"
              value={formData.coverUrl || ''}
              onChange={(e) => setFormData(prev => ({ ...prev, coverUrl: e.target.value }))}
              placeholder="https://example.com/cover.jpg"
            />
            <p className="text-xs text-muted-foreground">
              {formData.platform?.toUpperCase() === 'XBOX'
                ? 'Optional fallback if no title or serial-based cover is available.'
                : 'Optional fallback if no serial-based cover is available.'}
            </p>
          </div>

          {formData.platform?.toUpperCase() === 'XBOX' && (
            <XboxCoverSearch
              key={`${game?.id ?? 'new-game'}-${open}`}
              initialQuery={formData.name || ''}
              onSelect={handleXboxCoverSelect}
            />
          )}

          <div className="flex items-center gap-2">
            <Switch
              id="acquired"
              checked={formData.acquired || false}
              onCheckedChange={(checked) => setFormData(prev => ({ ...prev, acquired: checked }))}
            />
            <Label htmlFor="acquired">Acquired</Label>
          </div>

          {!formData.acquired && (
            <>
              <div className="flex flex-col gap-2">
                <Label htmlFor="targetPrice">Target Price</Label>
                <Input
                  id="targetPrice"
                  type="number"
                  step="0.01"
                  min="0"
                  value={formData.targetPrice || ''}
                  onChange={(e) => setFormData(prev => ({ 
                    ...prev, 
                    targetPrice: e.target.value ? parseFloat(e.target.value) : undefined 
                  }))}
                />
              </div>

              <div className="flex items-center gap-2">
                <Switch
                  id="priority"
                  checked={formData.priority || false}
                  onCheckedChange={(checked) => setFormData(prev => ({ ...prev, priority: checked }))}
                />
                <Label htmlFor="priority">Priority Purchase</Label>
              </div>
            </>
          )}

          {formData.acquired && (
            <>
              <div className="flex flex-col gap-2">
                <Label htmlFor="purchasePrice">Purchase Price</Label>
                <Input
                  id="purchasePrice"
                  type="number"
                  step="0.01"
                  min="0"
                  value={formData.purchasePrice || ''}
                  onChange={(e) => setFormData(prev => ({ 
                    ...prev, 
                    purchasePrice: e.target.value ? parseFloat(e.target.value) : undefined 
                  }))}
                  placeholder="Leave empty for pre-owned/gifted"
                />
              </div>

              <div className="flex flex-col gap-2">
                <Label htmlFor="acquisitionDate">Acquisition Date</Label>
                <Popover>
                  <PopoverTrigger asChild>
                    <Button
                      id="acquisitionDate"
                      variant="outline"
                      className="justify-start text-left font-normal"
                    >
                      <CalendarIcon className="mr-2" />
                      {formData.acquisitionDate ? format(parseISO(formData.acquisitionDate), 'PPP') : 'Pick a date'}
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent
                    className="w-auto max-h-[var(--radix-popover-content-available-height)] overflow-y-auto p-0"
                    collisionPadding={8}
                  >
                    <Calendar
                      mode="single"
                      selected={formData.acquisitionDate ? parseISO(formData.acquisitionDate) : undefined}
                      defaultMonth={formData.acquisitionDate ? parseISO(formData.acquisitionDate) : undefined}
                      onSelect={handleDateSelect}
                      initialFocus
                    />
                  </PopoverContent>
                </Popover>
              </div>

              <div className="flex flex-col gap-2">
                <Label htmlFor="seller">Seller</Label>
                <Input
                  id="seller"
                  value={formData.seller || ''}
                  onChange={(e) => setFormData(prev => ({ ...prev, seller: e.target.value }))}
                />
              </div>
            </>
          )}

          <div className="flex flex-col gap-2">
            <Label htmlFor="notes">Notes</Label>
            <Textarea
              id="notes"
              value={formData.notes || ''}
              onChange={(e) => setFormData(prev => ({ ...prev, notes: e.target.value }))}
              rows={3}
            />
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit">{game ? 'Save Changes' : 'Add Game'}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
