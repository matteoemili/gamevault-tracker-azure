import { useCallback, useEffect, useMemo, useState } from 'react';
import { AzureTableStorageService } from '@/lib/azure-storage';
import type { AzureConfig } from '@/lib/azure-config';
import { HardwareRepository } from '@/lib/hardware';
import type { Hardware } from '@/lib/types';

export function useHardware(config: AzureConfig) {
  const repository = useMemo(() => new HardwareRepository(
    new AzureTableStorageService({
      accountName: config.accountName,
      sasToken: config.sasToken,
      accountKey: config.accountKey,
      tablesEndpoint: config.endpoint,
    }),
    config.tables.games,
  ), [config.accountName, config.sasToken, config.accountKey, config.endpoint, config.tables.games]);
  const [items, setItems] = useState<Hardware[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string>();
  const [attempt, setAttempt] = useState(0);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setLoadError(undefined);
    repository.list().then(result => {
      if (active) setItems(result);
    }).catch(error => {
      if (active) setLoadError(error instanceof Error ? error.message : 'Unable to load hardware.');
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, [repository, attempt]);

  const save = useCallback(async (item: Hardware) => {
    setSaving(true);
    try {
      await repository.save(item);
      setItems(current => [...current.filter(existing => existing.id !== item.id), item]);
    } finally {
      setSaving(false);
    }
  }, [repository]);

  const remove = useCallback(async (id: string) => {
    setSaving(true);
    try {
      await repository.remove(id);
      setItems(current => current.filter(item => item.id !== id));
    } finally {
      setSaving(false);
    }
  }, [repository]);

  const importItems = useCallback(async (incoming: Hardware[]): Promise<{ saved: number; error?: string }> => {
    setSaving(true);
    let saved = 0;
    try {
      for (const item of incoming) {
        await repository.save(item);
        saved++;
        setItems(current => [...current.filter(existing => existing.id !== item.id), item]);
      }
      return { saved };
    } catch (error) {
      return { saved, error: error instanceof Error ? error.message : 'Unable to save hardware.' };
    } finally {
      setSaving(false);
    }
  }, [repository]);

  return { items, loading, loadError, saving, save, remove, importItems, retry: () => setAttempt(value => value + 1) };
}
