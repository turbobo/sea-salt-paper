import type { CSSProperties } from 'react';
import { COLOR_META, TYPE_META, type CardColor, type CardType } from '../../core/cards';
import { CARD_BADGES, CARD_EN_NAMES, CARD_NAMES, COLOR_NAMES, UI } from '../i18n/strings.zh';
import { CardIcon, ColorGlyphIcon } from '../icons/CardIcon';
import { CARD_RULES } from '../card-rules';

// 位图卡面素材（逐步替换 SVG 图标）：type → public 下的相对路径
const CARD_ART: Partial<Record<CardType, string>> = {
  fish: 'cards/fish-origami.png',
};

export type CardSize = 'lg' | 'hand' | 'mini';

export interface CardViewProps {
  type: CardType;
  color: CardColor;
  size?: CardSize;
  num?: string;
  compact?: boolean;
  back?: boolean;
  rule?: 'short' | 'tag';
  showHandName?: boolean;
  className?: string;
}

export function CardView({
  type,
  color,
  size = 'lg',
  num,
  compact = false,
  back = false,
  rule,
  showHandName = false,
  className,
}: CardViewProps) {
  const colorMeta = COLOR_META[color];
  const typeMeta = TYPE_META[type];
  const cardNum = num !== undefined ? num : `01/${String(typeMeta.total).padStart(2, '0')}`;
  const ruleMeta = CARD_RULES[type];
  const classes = [
    'card',
    `card--${size}`,
    compact ? 'card--compact' : '',
    back ? 'card--back' : '',
    className ?? '',
  ]
    .filter(Boolean)
    .join(' ');
  const style = {
    '--card-accent': `var(--gc-${color})`,
    '--tape-ink': colorMeta.ink,
  } as CSSProperties;

  if (back) {
    return (
      <div className={classes} style={style} aria-label={UI.cardBack} role="img">
        <div className="card__back-art">
          <svg viewBox="0 0 200 280" preserveAspectRatio="none" aria-hidden="true">
            <defs>
              <pattern id="ssap-wave" width="40" height="28" patternUnits="userSpaceOnUse">
                <path
                  d="M0 20 Q10 12 20 20 T40 20"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.4"
                  opacity="0.35"
                />
              </pattern>
              <pattern
                id="ssap-fold"
                width="36"
                height="36"
                patternUnits="userSpaceOnUse"
                patternTransform="rotate(45)"
              >
                <path
                  d="M0 36 L18 18 L36 36 Z"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1"
                  opacity="0.3"
                />
              </pattern>
            </defs>
            <rect width="200" height="280" fill="url(#ssap-wave)" />
            <rect className="card__back-fold" width="200" height="280" fill="url(#ssap-fold)" />
            <rect
              className="card__back-rim"
              x="9"
              y="9"
              width="182"
              height="262"
              rx="5"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.4"
              opacity="0.55"
            />
            <rect
              className="card__back-rim"
              x="14"
              y="14"
              width="172"
              height="252"
              rx="3"
              fill="none"
              stroke="currentColor"
              strokeWidth="0.7"
              opacity="0.3"
            />
          </svg>
        </div>
        <div className="card__back-mark">
          <span className="card__back-mark-inner">{UI.appName}</span>
        </div>
      </div>
    );
  }

  return (
    <div
      className={classes}
      style={style}
      role="img"
      aria-label={[
        CARD_NAMES[type],
        COLOR_NAMES[color],
        cardNum,
        rule ? ruleMeta.band.join('，') : '',
      ]
        .filter(Boolean)
        .join('，')}
    >
      {rule && (
        <span className={`card__corner-mark is-${ruleMeta.tone}`} aria-hidden="true">
          {ruleMeta.tag}
        </span>
      )}
      <div className="card__tape">
        <span className="card__num">{cardNum}</span>
        <span className="card__glyph">
          <ColorGlyphIcon glyph={colorMeta.glyph} />
        </span>
      </div>
      {showHandName && (
        <div className="card__hand-name" aria-hidden="true">
          <i />
          <span>{CARD_NAMES[type]} · {COLOR_NAMES[color]}</span>
        </div>
      )}
      <div className="card__art">
        {CARD_ART[type] ? (
          <img
            className="card__art-img"
            src={`${import.meta.env.BASE_URL}${CARD_ART[type]}`}
            alt=""
            draggable={false}
          />
        ) : (
          <CardIcon type={type} strokeWidth={size === 'mini' ? 5 : size === 'hand' ? 4 : 3} />
        )}
      </div>
      {!compact && (
        <>
          <div className="card__meta">
            <div className="card__name">{CARD_NAMES[type]}</div>
            <div className="card__en">{CARD_EN_NAMES[type]}</div>
          </div>
          <div className="card__badge">{CARD_BADGES[type]}</div>
        </>
      )}
      {rule === 'short' && (
        <span className={`card__rule-band is-${ruleMeta.tone}`}>
          <b>{ruleMeta.band[0]}</b>
          <span>{ruleMeta.band[1]}</span>
        </span>
      )}
    </div>
  );
}
