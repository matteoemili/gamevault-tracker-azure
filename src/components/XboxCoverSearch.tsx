import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { searchXboxCovers } from '@/lib/xbox-covers';
import type { XboxCover } from '@/lib/xbox-covers';

interface XboxCoverSearchProps {
  initialQuery: string;
  onSelect: (cover: XboxCover) => void;
}

export function XboxCoverSearch({ initialQuery, onSelect }: XboxCoverSearchProps) {
  const [query, setQuery] = useState(initialQuery);
  const [results, setResults] = useState<XboxCover[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string>();
  const [searched, setSearched] = useState(false);

  const handleSearch = async () => {
    if (!query.trim()) {
      setResults([]);
      setSearched(false);
      setError('Enter a game title to search.');
      return;
    }

    setLoading(true);
    setSearched(false);
    setError(undefined);
    setResults([]);
    try {
      setResults(await searchXboxCovers(query));
      setSearched(true);
    } catch (searchError) {
      setError(searchError instanceof Error ? searchError.message : 'Could not search Xbox covers.');
    } finally {
      setLoading(false);
    }
  };

  const handleQueryChange = (value: string) => {
    setQuery(value);
    setResults([]);
    setSearched(false);
    setError(undefined);
  };

  return (
    <div className="flex flex-col gap-2 rounded-md border p-3">
      <p className="text-sm font-medium">Find an Original Xbox cover on GitHub</p>
      <div className="flex gap-2">
        <Input
          aria-label="Search Original Xbox covers"
          value={query}
          onChange={event => handleQueryChange(event.target.value)}
          onKeyDown={event => {
            if (event.key === 'Enter') {
              event.preventDefault();
              void handleSearch();
            }
          }}
          placeholder="Search by game title"
        />
        <Button type="button" variant="outline" onClick={() => void handleSearch()} disabled={loading}>
          {loading ? 'Searching…' : 'Search'}
        </Button>
      </div>
      {error && <p role="alert" className="text-xs text-destructive">{error}</p>}
      {!error && !searched && results.length === 0 && !loading && (
        <p className="text-xs text-muted-foreground">Search the community catalog by game title.</p>
      )}
      {results.length > 0 && (
        <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {results.map(cover => (
            <li key={cover.cover_url} className="flex flex-col gap-1 rounded border p-2">
              <img
                src={cover.cover_url}
                alt={`${cover.title} cover`}
                loading="lazy"
                className="h-28 w-full rounded object-contain"
              />
              <span className="line-clamp-2 text-xs">{cover.title}</span>
              <Button type="button" variant="outline" size="sm" onClick={() => onSelect(cover)}>
                Use cover
              </Button>
            </li>
          ))}
        </ul>
      )}
      {searched && results.length === 0 && !error && !loading && (
        <p className="text-xs text-muted-foreground">No matching covers found.</p>
      )}
      <p className="text-xs text-muted-foreground">
        Covers provided by the <a className="underline" href="https://github.com/igiteam/xbox-covers" target="_blank" rel="noreferrer">igiteam Xbox database</a>.
      </p>
    </div>
  );
}
