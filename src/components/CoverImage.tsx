import { useEffect, useState, CSSProperties } from 'react';
import { coverCandidates } from '@/lib/covers';
import { findXboxCoverBySerial } from '@/lib/xbox-covers';
import placeholderSrc from '@/assets/cover-placeholder.svg';

interface CoverImageProps {
  platform: string;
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
 * Displays the serial-based cover, falling back to a custom URL and then a
 * neutral placeholder.
 *
 * Cover images use <img> requests to avoid CORS preflights. Original Xbox
 * Title IDs are resolved through a cached catalog lookup.
 */
export function CoverImage({ platform, serial, coverUrl, alt, className, style, onClick }: CoverImageProps) {
  const [resolvedXboxCover, setResolvedXboxCover] = useState<{ serial: string; url?: string } | null>(null);

  useEffect(() => {
    let active = true;
    setResolvedXboxCover(null);

    if (platform.toUpperCase() !== 'XBOX' || !serial) {
      return () => { active = false; };
    }

    void findXboxCoverBySerial(serial)
      .then(cover => {
        if (active) setResolvedXboxCover({ serial, url: cover?.cover_url });
      })
      .catch(error => {
        if (active) console.error('Could not resolve Original Xbox cover by Title ID.', error);
      });

    return () => { active = false; };
  }, [platform, serial]);

  const resolvedXboxCoverUrl = resolvedXboxCover && resolvedXboxCover.serial === serial
    ? resolvedXboxCover.url
    : undefined;
  const candidates = coverCandidates(platform, serial, coverUrl, resolvedXboxCoverUrl);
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
