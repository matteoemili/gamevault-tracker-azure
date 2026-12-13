import { useState, CSSProperties } from 'react';
import { coverCandidates } from '@/lib/covers';
import placeholderSrc from '@/assets/cover-placeholder.svg';

interface CoverImageProps {
  platform: string;
  /** Optional serial number used to resolve the cover URL. */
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
 * Displays a custom cover, falling back to the serial-based cover and then
 * a neutral placeholder.
 *
 * The browser handles caching via normal HTTP semantics — no extra fetch logic
 * is required here.  The <img> element is used (not a <fetch> call) so that
 * requests to third-party image repos don't trigger CORS preflight issues.
 */
export function CoverImage({ platform, serial, coverUrl, alt, className, style, onClick }: CoverImageProps) {
  const candidates = coverCandidates(platform, serial, coverUrl);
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
