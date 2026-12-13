import { Game, Hardware, Platform } from './types';
import { isValidCoverUrl } from './covers';

const CSV_HEADERS = [
  'Name',
  'Platform',
  'Serial',
  'Acquired',
  'Target Price',
  'Priority',
  'Purchase Price',
  'Acquisition Date',
  'Seller',
  'Notes',
  'Cover URL'
];

const HARDWARE_CSV_HEADERS = [
  'Name',
  'Platform',
  'Type',
  'Quantity',
  'Serial',
  'Purchase Price',
  'Image URL',
  'Notes',
  'Acquired',
  'Priority',
];

export function generateBlankCSV(): string {
  return CSV_HEADERS.join(',') + '\n';
}

export function generateBlankHardwareCSV(): string {
  return HARDWARE_CSV_HEADERS.join(',') + '\n';
}

export function exportGamesToCSV(games: Game[]): string {
  const rows = [CSV_HEADERS.join(',')];
  
  games.forEach(game => {
    const row = [
      escapeCSVField(game.name),
      game.platform,
      escapeCSVField(game.serial || ''),
      game.acquired ? 'Yes' : 'No',
      game.targetPrice?.toString() || '',
      game.priority ? 'Yes' : 'No',
      game.purchasePrice?.toString() || '',
      game.acquisitionDate || '',
      escapeCSVField(game.seller || ''),
      escapeCSVField(game.notes || ''),
      escapeCSVField(game.coverUrl || '')
    ];
    rows.push(row.join(','));
  });
  
  return rows.join('\n');
}

export function exportHardwareToCSV(items: Hardware[]): string {
  const rows = items.map(item => [
    item.name,
    item.platform,
    item.kind,
    String(item.quantity),
    item.serial ?? '',
    item.purchasePrice?.toString() ?? '',
    item.coverUrl ?? '',
    item.notes ?? '',
    item.acquired !== false ? 'Yes' : 'No',
    item.priority ? 'Yes' : 'No',
  ].map(escapeCSVField).join(','));
  return [HARDWARE_CSV_HEADERS.join(','), ...rows].join('\n');
}

export function parseHardwareCSV(content: string): { items: Hardware[]; errors: string[] } {
  const parsed = parseHardwareRecords(content.replace(/^\uFEFF/, ''));
  if ('error' in parsed) return { items: [], errors: [parsed.error] };
  const [header, ...records] = parsed.records;
  if (!header) return { items: [], errors: ['CSV file is empty.'] };

  const columns = new Map<string, number>();
  const errors: string[] = [];
  header.values.forEach((value, index) => {
    const name = value.trim().toLowerCase();
    if (columns.has(name)) errors.push(`Duplicate column: ${value}.`);
    columns.set(name, index);
  });
  for (const name of ['name', 'platform', 'type', 'quantity']) {
    if (!columns.has(name)) errors.push(`Missing required column: ${name}.`);
  }
  if (errors.length) return { items: [], errors };

  const items: Hardware[] = [];
  for (const record of records) {
    const get = (name: string) => record.values[columns.get(name) ?? -1] ?? '';
    const name = get('name').trim();
    const platform = get('platform').trim();
    const kind = get('type').trim().toLowerCase();
    const quantityText = get('quantity').trim();
    const quantity = Number(quantityText);
    const priceText = get('purchase price').trim();
    const purchasePrice = priceText ? Number(priceText) : undefined;
    const coverUrl = get('image url').trim();
    const acquiredText = get('acquired').trim().toLowerCase();
    const priorityText = get('priority').trim().toLowerCase();
    const parseOptionalBoolean = (value: string) => value === '' ? undefined
      : ['yes', 'true', '1'].includes(value) ? true
      : ['no', 'false', '0'].includes(value) ? false : null;
    const acquired = parseOptionalBoolean(acquiredText);
    const priority = parseOptionalBoolean(priorityText);
    const rowErrors: string[] = [];
    if (!name) rowErrors.push('name is required');
    if (!platform) rowErrors.push('platform is required');
    if (kind !== 'console' && kind !== 'accessory') rowErrors.push('type must be console or accessory');
    if (!/^\d+$/.test(quantityText) || !Number.isSafeInteger(quantity) || quantity < 1) {
      rowErrors.push('quantity must be a positive whole number');
    }
    if (priceText && (!/^(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(priceText) || purchasePrice === undefined || !Number.isFinite(purchasePrice) || purchasePrice < 0)) {
      rowErrors.push('purchase price must be a non-negative number');
    }
    if (coverUrl && !isValidCoverUrl(coverUrl)) rowErrors.push('image URL must be a valid HTTP or HTTPS URL');
    if (acquired === null) rowErrors.push('acquired must be yes or no');
    if (priority === null) rowErrors.push('priority must be yes or no');
    if (rowErrors.length || (kind !== 'console' && kind !== 'accessory')) {
      errors.push(`Line ${record.line}: ${rowErrors.join('; ')}.`);
      continue;
    }
    items.push({
      id: crypto.randomUUID(),
      name, platform, kind, quantity, purchasePrice,
      ...(acquired === null || acquired === undefined ? {} : { acquired }),
      ...(priority === null || priority === undefined ? {} : { priority }),
      serial: get('serial').trim() || undefined,
      coverUrl: coverUrl || undefined,
      notes: get('notes') || undefined,
    });
  }
  return { items, errors };
}

function parseHardwareRecords(content: string): { records: { values: string[]; line: number }[] } | { error: string } {
  const records: { values: string[]; line: number }[] = [];
  let values: string[] = [];
  let field = '';
  let state: 'start' | 'unquoted' | 'quoted' | 'closed' = 'start';
  let line = 1;
  let recordLine = 1;
  const finishRecord = () => {
    values.push(field);
    if (values.length > 1 || values[0] !== '') records.push({ values, line: recordLine });
    values = [];
    field = '';
    state = 'start';
  };

  for (let i = 0; i < content.length; i++) {
    const char = content[i];
    if (state === 'quoted') {
      if (char === '"') {
        if (content[i + 1] === '"') { field += '"'; i++; }
        else state = 'closed';
      } else {
        field += char;
        if (char === '\n' || (char === '\r' && content[i + 1] !== '\n')) line++;
      }
    } else if (char === ',' || char === '\r' || char === '\n') {
      if (char === ',') {
        values.push(field);
        field = '';
        state = 'start';
      } else {
        if (char === '\r' && content[i + 1] === '\n') i++;
        finishRecord();
        recordLine = ++line;
      }
    } else if (char === '"' && state === 'start') {
      state = 'quoted';
    } else if (state === 'closed' || char === '"') {
      return { error: `Line ${line}: malformed CSV quoting.` };
    } else {
      field += char;
      state = 'unquoted';
    }
  }
  if (state === 'quoted') return { error: `Line ${recordLine}: unterminated quoted field.` };
  if (field || values.length || state === 'closed') finishRecord();
  return { records };
}

export function parseCSV(
  csvContent: string,
  allowedPlatforms: string[]
): { games: Game[], errors: string[] } {
  const lines = csvContent.split('\n').filter(line => line.trim());
  const errors: string[] = [];
  const games: Game[] = [];
  const platformMap = new Map<string, Platform>();

  allowedPlatforms.forEach((platform) => {
    if (platform) {
      platformMap.set(platform.trim().toUpperCase(), platform as Platform);
    }
  });
  
  if (lines.length === 0) {
    errors.push('CSV file is empty');
    return { games, errors };
  }
  
  const headerRow = parseCSVLine(lines[0]);

  // Build a case-insensitive map of column name → index.
  // This makes the parser resilient to column additions/reordering: old CSVs
  // without the Serial column will simply return '' for that field, and new
  // CSVs with Serial are read correctly by name rather than position.
  const colIdx = new Map<string, number>();
  headerRow.forEach((h, i) => colIdx.set(h.trim().toLowerCase(), i));

  // Read a named column value from a parsed row, defaulting to '' when absent.
  const col = (values: string[], colName: string): string => {
    const idx = colIdx.get(colName.toLowerCase());
    return idx !== undefined ? (values[idx] ?? '') : '';
  };

  for (let i = 1; i < lines.length; i++) {
    const lineNum = i + 1;
    const values = parseCSVLine(lines[i]);

    if (values.length === 0) continue;

    // No strict column-count gate: header-based lookup handles extra or missing
    // columns gracefully. Name and Platform are validated explicitly below.

    const name         = col(values, 'name');
    const platform     = col(values, 'platform');
    const serial       = col(values, 'serial');
    const acquired     = col(values, 'acquired');
    const targetPrice  = col(values, 'target price');
    const priority     = col(values, 'priority');
    const purchasePrice = col(values, 'purchase price');
    const acquisitionDate = col(values, 'acquisition date');
    const seller       = col(values, 'seller');
    const notes        = col(values, 'notes');
    const coverUrl     = col(values, 'cover url').trim();
    
    if (!name || !name.trim()) {
      errors.push(`Line ${lineNum}: Game name is required`);
      continue;
    }

    if (coverUrl && !isValidCoverUrl(coverUrl)) {
      errors.push(`Line ${lineNum}: Cover URL must be a valid http or https URL`);
      continue;
    }
    
    const normalizedPlatform = platform?.trim().toUpperCase();
    const canonicalPlatform = normalizedPlatform ? platformMap.get(normalizedPlatform) : undefined;

    if (!canonicalPlatform) {
      const allowedList = Array.from(new Set(platformMap.values()));
      const allowedLabel = allowedList.length > 0 ? allowedList.join(', ') : 'your configured categories';
      errors.push(`Line ${lineNum}: Invalid platform "${platform}". Must match one of: ${allowedLabel}`);
      continue;
    }
    
    const isAcquired = acquired.toLowerCase() === 'yes' || acquired === '1' || acquired.toLowerCase() === 'true';
    const isPriority = priority.toLowerCase() === 'yes' || priority === '1' || priority.toLowerCase() === 'true';
    
    const game: Game = {
      id: crypto.randomUUID(),
      name: name.trim(),
       platform: canonicalPlatform,
      serial: serial?.trim() || undefined,
      coverUrl: coverUrl || undefined,
      acquired: isAcquired,
      targetPrice: targetPrice ? parseFloat(targetPrice) : undefined,
      priority: isPriority || undefined,
      purchasePrice: purchasePrice ? parseFloat(purchasePrice) : undefined,
      acquisitionDate: acquisitionDate || undefined,
      seller: seller || undefined,
      notes: notes || undefined
    };
    
    games.push(game);
  }
  
  return { games, errors };
}

function escapeCSVField(field: string): string {
  if (field.includes(',') || field.includes('"') || field.includes('\n') || field.includes('\r')) {
    return `"${field.replace(/"/g, '""')}"`;
  }
  return field;
}

function parseCSVLine(line: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;
  
  for (let i = 0; i < line.length; i++) {
    const char = line[i];
    const nextChar = line[i + 1];
    
    if (char === '"') {
      if (inQuotes && nextChar === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (char === ',' && !inQuotes) {
      result.push(current);
      current = '';
    } else {
      current += char;
    }
  }
  
  result.push(current);
  return result;
}

export function downloadCSV(content: string, filename: string): void {
  const blob = new Blob([content], { type: 'text/csv;charset=utf-8;' });
  const link = document.createElement('a');
  const url = URL.createObjectURL(blob);
  
  link.setAttribute('href', url);
  link.setAttribute('download', filename);
  link.style.visibility = 'hidden';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}
