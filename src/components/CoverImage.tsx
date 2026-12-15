import { useEffect, useState, CSSProperties } from 'react';
import { coverCandidates } from '@/lib/covers';
import { findXboxCovers } from '@/lib/xbox-covers';
import placeholderSrc from '@/assets/cover-placeholder.svg';

interface CoverImageProps {
  platform: string;
  /** Game title used for Original Xbox cover lookup. */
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
}

/**
 * Displays the title-based Xbox cover, then the serial-based cover, a custom
 * URL, and finally a neutral placeholder.
 *
 * Cover images use <img> requests to avoid CORS preflights. Original Xbox
 * Title IDs are resolved through a cached catalog lookup.
 */
export function CoverImage({ platform, name, serial, coverUrl, alt, className, style, onClick }: CoverImageProps) {
  const [resolvedXboxCover, setResolvedXboxCover] = useState<{
    name?: string; serial?: string; titleUrl?: string; serialUrl?: string;
  } | null>(null);

  useEffect(() => {
    let active = true;
    setResolvedXboxCover(null);

    if (platform.toUpperCase() !== 'XBOX' || (!name && !serial)) {
      return () => { active = false; };
    }

    void findXboxCovers(name, serial)
      .then(covers => {
        if (active) setResolvedXboxCover({ name, serial, ...covers });
      })
      .catch(error => {
        if (active) console.error('Could not resolve Original Xbox cover.', error);
      });

    return () => { active = false; };
  }, [platform, name, serial]);

  const resolved = platform.toUpperCase() === 'XBOX'
    && resolvedXboxCover?.name === name && resolvedXboxCover?.serial === serial
    ? resolvedXboxCover : null;
  const candidates = coverCandidates(platform, serial, coverUrl, resolved?.serialUrl, resolved?.titleUrl);
  return (
    <CoverImageWithFallback
      key={JSON.stringify(candidates)}
      candidates={candidates}
      serial={serial}
      alt={alt}
      className={className}
      style={style}
      onClick={onClick}
    />
  );
}

function CoverImageWithFallback({
  candidates, serial, alt, className, style, onClick,
}: Omit<CoverImageProps, 'platform' | 'coverUrl'> & { candidates: string[] }) {
  const [index, setIndex] = useState(0);
  const imgSrc = candidates[index] ?? placeholderSrc;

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
      className={className}
      onClick={onClick}
      title={serial ? `Serial: ${serial}` : undefined}
      // Merge caller-provided styles with the base rules so e.g. RetroCard's
      // border treatment is applied alongside the required objectFit/display.
      style={{ objectFit: 'cover', display: 'block', ...style }}
    />
  );
}
