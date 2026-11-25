import { useCallback, useEffect, useRef, useState } from 'react';
import { prefersReducedMotion } from '../motion';

export interface ScrollAffordanceState {
  left: boolean;
  right: boolean;
  scrollLeft: number;
  clientWidth: number;
  leftCount: number;
  rightCount: number;
}

interface UseScrollAffordanceOptions {
  itemSelector: string;
  stepSelector: string;
  gap: number;
  updateKey?: unknown;
}

const EMPTY_STATE: ScrollAffordanceState = {
  left: false,
  right: false,
  scrollLeft: 0,
  clientWidth: 0,
  leftCount: 0,
  rightCount: 0,
};

export function useScrollAffordance<T extends HTMLElement>({
  itemSelector,
  stepSelector,
  gap,
  updateKey,
}: UseScrollAffordanceOptions) {
  const ref = useRef<T | null>(null);
  const [state, setState] = useState<ScrollAffordanceState>(EMPTY_STATE);

  const update = useCallback(() => {
    const el = ref.current;
    if (!el) {
      return;
    }
    const container = el.getBoundingClientRect();
    const items = Array.from(el.querySelectorAll<HTMLElement>(itemSelector)).filter((item) => {
      const rect = item.getBoundingClientRect();
      return rect.width > 0 && rect.height > 0;
    });
    let leftCount = 0;
    let rightCount = 0;
    let left = false;
    let right = false;
    for (const item of items) {
      const rect = item.getBoundingClientRect();
      if (rect.left < container.left - 2) {
        left = true;
        leftCount += 1;
      }
      if (rect.right > container.right + 2) {
        right = true;
        rightCount += 1;
      }
    }
    const next: ScrollAffordanceState = {
      left,
      right,
      scrollLeft: el.scrollLeft,
      clientWidth: el.clientWidth,
      leftCount,
      rightCount,
    };
    setState((prev) =>
      prev.left === next.left &&
      prev.right === next.right &&
      prev.scrollLeft === next.scrollLeft &&
      prev.clientWidth === next.clientWidth &&
      prev.leftCount === next.leftCount &&
      prev.rightCount === next.rightCount
        ? prev
        : next,
    );
  }, [itemSelector]);

  useEffect(() => {
    const el = ref.current;
    if (!el) {
      return;
    }
    update();
    const onScroll = () => update();
    el.addEventListener('scroll', onScroll, { passive: true });
    const resizeObserver = new ResizeObserver(() => update());
    resizeObserver.observe(el);
    if (el.firstElementChild) {
      resizeObserver.observe(el.firstElementChild);
    }
    const mutationObserver = new MutationObserver(() => {
      window.requestAnimationFrame(update);
    });
    mutationObserver.observe(el, { childList: true, subtree: true });
    window.addEventListener('resize', update);
    return () => {
      el.removeEventListener('scroll', onScroll);
      resizeObserver.disconnect();
      mutationObserver.disconnect();
      window.removeEventListener('resize', update);
    };
  }, [update, updateKey]);

  const scrollByStep = useCallback(
    (direction: -1 | 1) => {
      const el = ref.current;
      if (!el) {
        return;
      }
      const stepEl = el.querySelector<HTMLElement>(stepSelector) ?? el.firstElementChild;
      if (!stepEl) {
        return;
      }
      const step = stepEl.getBoundingClientRect().width + gap;
      el.scrollBy({
        left: direction * step,
        behavior: prefersReducedMotion() ? 'auto' : 'smooth',
      });
    },
    [gap, stepSelector],
  );

  return { ref, state, update, scrollByStep };
}

export function ScrollAffordance({
  state,
  onLeft,
  onRight,
  tone,
  showCount = false,
  countUnit = '张',
}: {
  state: ScrollAffordanceState;
  onLeft: () => void;
  onRight: () => void;
  tone: 'hand' | 'table';
  showCount?: boolean;
  countUnit?: string;
}) {
  if (!state.left && !state.right) {
    return null;
  }
  const noun = tone === 'hand' ? '手牌' : '对子';
  const leftLabel = showCount && state.leftCount > 0
    ? `向左查看更多${noun}，还有 ${state.leftCount} ${countUnit}`
    : `向左查看更多${noun}`;
  const rightLabel = showCount && state.rightCount > 0
    ? `向右查看更多${noun}，还有 ${state.rightCount} ${countUnit}`
    : `向右查看更多${noun}`;
  return (
    <div
      className="gt-scroll-overlay"
      style={{
        width: state.clientWidth,
        transform: `translateX(${state.scrollLeft}px)`,
      }}
    >
      {state.left && <span className="gt-scroll-fade left" aria-hidden="true" />}
      {state.right && <span className="gt-scroll-fade right" aria-hidden="true" />}
      {state.left && (
        <button
          type="button"
          className={`gt-scroll-arrow left tone-${tone}`}
          aria-label={leftLabel}
          onClick={onLeft}
        >
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M15 5l-7 7 7 7" />
          </svg>
          {showCount && state.leftCount > 0 && (
            <span className="gt-scroll-arrow__badge">{state.leftCount}</span>
          )}
        </button>
      )}
      {state.right && (
        <button
          type="button"
          className={`gt-scroll-arrow right tone-${tone}`}
          aria-label={rightLabel}
          onClick={onRight}
        >
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M9 5l7 7-7 7" />
          </svg>
          {showCount && state.rightCount > 0 && (
            <span className="gt-scroll-arrow__badge">{state.rightCount}</span>
          )}
        </button>
      )}
    </div>
  );
}
