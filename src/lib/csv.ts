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
];

export function generateBlankCSV(): string {
  return CSV_HEADERS.join(',') + '\n';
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
  ].map(escapeCSVField).join(','));
  return [HARDWARE_CSV_HEADERS.join(','), ...rows].join('\n');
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
