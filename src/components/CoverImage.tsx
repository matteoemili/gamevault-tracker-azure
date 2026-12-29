import { useEffect, useState, type CSSProperties, type ReactNode } from 'react';
import { coverCandidates } from '@/lib/covers';
import { findCatalogCovers } from '@/lib/cover-catalog';
import placeholderSrc from '@/assets/cover-placeholder.svg';

interface CoverImageProps {
  platform: string;
  /** Game title used for catalog-based cover inference. */
  name?: string;
  /** Optional serial or platform-specific lookup ID used to resolve the cover URL. */
  serial?: string;
  coverUrl?: string;
  /** Accessible alt text for the image. */
  alt: string;
  className?: string;
  /** Additional inline styles merged with the base objectFit/display rules. */
  style?: CSSProperties;
  /** Optional click handler — used to open the game detail modal. */
  onClick?: () => void;
  /** Rendered instead of the generic placeholder when no cover can be loaded. */
  fallback?: ReactNode;
}

/**
 * Displays an inferred or serial-based cover, then a custom URL or placeholder.
 * PS1 serial-based covers take precedence over title inference.
 *
 * Catalog requests are shared; images use normal browser caching.
 */
export function CoverImage({ platform, name, serial, coverUrl, alt, className, style, onClick, fallback }: CoverImageProps) {
  const [resolved, setResolved] = useState<{
    platform: string; name?: string; serial?: string; titleUrl?: string; serialUrl?: string;
  } | null>(null);

  useEffect(() => {
    let active = true;
    if (name || (platform.toUpperCase() === 'XBOX' && serial)) {
      void findCatalogCovers(platform, name, serial).then(result => {
        if (active) setResolved({ platform, name, serial, ...result });
      }).catch(error => {
        if (active) console.error(`Could not resolve ${platform} cover.`, error);
      });
    }
    return () => { active = false; };
  }, [platform, name, serial]);

  const current = resolved?.platform === platform && resolved.name === name && resolved.serial === serial
    ? resolved : null;
  const candidates = coverCandidates(platform, serial, coverUrl, current?.titleUrl, current?.serialUrl);
  return (
    <CoverImageWithFallback
      key={JSON.stringify(candidates)}
      candidates={candidates}
      serial={serial}
      alt={alt}
      className={className}
      style={style}
      onClick={onClick}
      fallback={fallback}
    />
  );
}

function CoverImageWithFallback({
  candidates, serial, alt, className, style, onClick, fallback,
}: Omit<CoverImageProps, 'platform' | 'name' | 'coverUrl'> & { candidates: string[] }) {
  const [index, setIndex] = useState(0);
  const [landscape, setLandscape] = useState(false);
  const imgSrc = candidates[index] ?? placeholderSrc;
  if (fallback !== undefined && index >= candidates.length) return <>{fallback}</>;

  const handleError = () => {
    if (index < candidates.length) {
      setIndex(index + 1);
    }
  };

  return (
    <img
      src={imgSrc}
      alt={alt}
      loading="lazy"
      onError={handleError}
      onLoad={event => setLandscape(event.currentTarget.naturalWidth > event.currentTarget.naturalHeight * 1.2)}
      data-orientation={landscape ? 'landscape' : undefined}
      className={className}
      onClick={onClick}
      role={onClick ? 'button' : undefined}
      tabIndex={onClick ? 0 : undefined}
      onKeyDown={onClick ? event => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          onClick();
        }
      } : undefined}
      title={serial ? `Serial: ${serial}` : undefined}
      // Merge caller-provided styles with the base rules so e.g. RetroCard's
      // border treatment is applied alongside the required objectFit/display.
      style={{ objectFit: 'cover', display: 'block', ...style }}
    />
  );
}
