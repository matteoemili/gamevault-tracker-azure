import type { AzureTableStorageService, TableEntity } from './azure-storage';
import type { Hardware, StatusFilter } from './types';
import { isValidCoverUrl } from './covers';

export const HARDWARE_PARTITION = 'hardware';

export function matchesHardwareFilters(item: Hardware, search: string, status: StatusFilter) {
  const query = search.trim().toLowerCase();
  const owned = item.acquired !== false;
  return (status === 'all' || (status === 'owned' && owned)
    || (status === 'wanted' && !owned) || (status === 'priority' && !owned && item.priority === true))
    && (!query || `${item.name} ${item.kind} ${item.notes || ''}`.toLowerCase().includes(query));
}

export function hardwareSections(categories: { id: string; name: string }[], items: Hardware[]) {
  const known = new Set(categories.map(category => category.id));
  const missing = [...new Set(items.map(item => item.platform).filter(id => !known.has(id)))];
  return [
    ...categories.map(category => ({ id: category.id, name: category.name, removed: false })),
    ...missing.map(id => ({ id, name: `${id} (removed category)`, removed: true })),
  ];
}

interface HardwareEntity extends TableEntity {
  data: string;
}

function isHardware(value: unknown): value is Hardware {
  if (!value || typeof value !== 'object') return false;
  const item = value as Record<string, unknown>;
  return typeof item.id === 'string' && item.id.length > 0
    && typeof item.name === 'string' && item.name.trim().length > 0
    && typeof item.platform === 'string' && item.platform.length > 0
    && (item.kind === 'console' || item.kind === 'accessory')
    && typeof item.quantity === 'number' && Number.isSafeInteger(item.quantity) && item.quantity > 0
    && (item.acquired === undefined || typeof item.acquired === 'boolean')
    && (item.priority === undefined || typeof item.priority === 'boolean')
    && (item.serial === undefined || typeof item.serial === 'string')
    && (item.purchasePrice === undefined || (typeof item.purchasePrice === 'number' && Number.isFinite(item.purchasePrice) && item.purchasePrice >= 0))
    && (item.coverUrl === undefined || (typeof item.coverUrl === 'string' && isValidCoverUrl(item.coverUrl)))
    && (item.notes === undefined || typeof item.notes === 'string');
}

export class HardwareRepository {
  constructor(
    private service: Pick<AzureTableStorageService, 'queryEntities' | 'upsertEntity' | 'deleteEntity'>,
    private table: string,
  ) {}

  async list(): Promise<Hardware[]> {
    const entities = await this.service.queryEntities<HardwareEntity>(this.table, {
      filter: `PartitionKey eq '${HARDWARE_PARTITION}'`,
    });
    return entities.map(entity => {
      let item: unknown;
      try {
        item = JSON.parse(entity.data);
      } catch {
        throw new Error('A hardware record contains invalid data.');
      }
      if (!isHardware(item) || item.id !== entity.RowKey) {
        throw new Error('A hardware record contains invalid data.');
      }
      return item;
    });
  }

  async save(item: Hardware): Promise<void> {
    if (!isHardware(item)) throw new Error('Enter valid hardware details, price and image URL.');
    await this.service.upsertEntity<HardwareEntity>(this.table, {
      PartitionKey: HARDWARE_PARTITION,
      RowKey: item.id,
      data: JSON.stringify(item),
    });
  }

  async remove(id: string): Promise<void> {
    await this.service.deleteEntity(this.table, HARDWARE_PARTITION, id);
  }
}
