import { useEffect, useState } from 'react';
import type { CardType } from '../../core/cards';
import { CardIcon } from '../icons/CardIcon';

export function CardArtImage({
  type,
  src,
  placeholderSrc,
  iconStrokeWidth = 3,
  loading = 'eager',
}: {
  type: CardType;
  src: string;
  placeholderSrc?: string;
  iconStrokeWidth?: number;
  loading?: 'eager' | 'lazy';
}) {
  const [fullLoaded, setFullLoaded] = useState(false);
  const [fullFailed, setFullFailed] = useState(false);
  const [placeholderLoaded, setPlaceholderLoaded] = useState(false);
  const [placeholderFailed, setPlaceholderFailed] = useState(false);

  useEffect(() => {
    setFullLoaded(false);
    setFullFailed(false);
    setPlaceholderLoaded(false);
    setPlaceholderFailed(false);
  }, [src, placeholderSrc]);

  const showingFallback = fullFailed && (!placeholderSrc || placeholderFailed);
  const showingPlaceholder = !fullLoaded && !!placeholderSrc && placeholderLoaded;
  const artState = showingFallback
    ? 'fallback'
    : fullLoaded
      ? 'loaded'
      : showingPlaceholder
        ? 'placeholder'
        : 'loading';

  return (
    <span
      className={`card__art-media${fullLoaded ? ' is-loaded' : ''}${showingPlaceholder ? ' is-placeholder' : ''}${showingFallback ? ' is-fallback' : ''}`}
      data-art-state={artState}
    >
      <span className="card__art-skeleton" aria-hidden="true" />
      <span className="card__art-fallback" aria-hidden="true">
        <CardIcon type={type} strokeWidth={iconStrokeWidth} />
      </span>
      {placeholderSrc && !placeholderFailed && (
        <img
          className="card__art-placeholder"
          src={placeholderSrc}
          alt=""
          draggable={false}
          loading="eager"
          decoding="async"
          onLoad={() => setPlaceholderLoaded(true)}
          onError={() => setPlaceholderFailed(true)}
        />
      )}
      {!fullFailed && (
        <img
          className="card__art-img"
          src={src}
          alt=""
          draggable={false}
          loading={loading}
          decoding="async"
          onLoad={() => setFullLoaded(true)}
          onError={() => setFullFailed(true)}
        />
      )}
    </span>
  );
}
