import { useEffect, useState } from 'react';
import type { CardType } from '../../core/cards';
import { CardIcon } from '../icons/CardIcon';

export function CardArtImage({
  type,
  src,
  iconStrokeWidth = 3,
  loading = 'eager',
}: {
  type: CardType;
  src: string;
  iconStrokeWidth?: number;
  loading?: 'eager' | 'lazy';
}) {
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setLoaded(false);
    setFailed(false);
  }, [src]);

  return (
    <span
      className={`card__art-media${loaded ? ' is-loaded' : ''}${failed ? ' is-failed' : ''}`}
      data-art-state={failed ? 'fallback' : loaded ? 'loaded' : 'loading'}
    >
      <span className="card__art-fallback" aria-hidden="true">
        <CardIcon type={type} strokeWidth={iconStrokeWidth} />
      </span>
      {!failed && (
        <img
          className="card__art-img"
          src={src}
          alt=""
          draggable={false}
          loading={loading}
          decoding="async"
          onLoad={() => setLoaded(true)}
          onError={() => setFailed(true)}
        />
      )}
    </span>
  );
}
