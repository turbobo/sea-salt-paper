import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { CSSProperties, KeyboardEvent as ReactKeyboardEvent, PointerEvent as ReactPointerEvent } from 'react';
import { createPortal } from 'react-dom';
import { CardView } from './CardView';
import { useModalFocus } from '../hooks/useModalFocus';
import type { Action, PrivateState, PublicState } from '../../core/types';
import { CARD_NAMES } from '../i18n/strings.zh';
import { prefersReducedMotion } from '../motion';
import { describeOrderChange } from '../steal-move';

const EMOTE_OPTIONS = [
  { emoji: '😅', label: '看这边' },
  { emoji: '🫣', label: '求你了' },
  { emoji: '😏', label: '随你挑' },
  { emoji: '🫠', label: '别拿那张' },
];

function shortenName(name: string, limit = 6): string {
  return name.length > limit ? `${name.slice(0, limit)}…` : name;
}

export function StealRitual({
  publicState,
  privateState,
  viewSeat,
  onAction,
}: {
  publicState: PublicState;
  privateState: PrivateState;
  viewSeat: number;
  onAction: (action: Action) => void;
}) {
  const pending = publicState.pendingSteal;
  const panelRef = useRef<HTMLDivElement>(null);
  const cardRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const dragRef = useRef<{
    index: number;
    startX: number;
    pointerId: number;
    rects: DOMRect[];
    target: number;
    move: (event: PointerEvent) => void;
    end: () => void;
  } | null>(null);
  const dropTargetRef = useRef<number | null>(null);
  const cardPositionsRef = useRef(new Map<string, DOMRect>());
  const previousOrderVersionRef = useRef<number | null>(null);
  const previousStageRef = useRef<string | null>(pending?.stage ?? null);
  const [viewportWidth, setViewportWidth] = useState(() =>
    typeof window === 'undefined' ? 390 : window.innerWidth,
  );
  const [waveKey, setWaveKey] = useState(0);
  const [order, setOrder] = useState<number[]>(pending?.order ?? []);
  const [selectedSlot, setSelectedSlot] = useState<number | null>(
    pending?.selectedSlot ?? null,
  );
  const [swapIndex, setSwapIndex] = useState<number | null>(null);
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [dragDx, setDragDx] = useState(0);
  const [dropIndex, setDropIndex] = useState<number | null>(null);
  const [remaining, setRemaining] = useState(() =>
    pending ? Math.max(0, pending.deadlineAt - Date.now()) : 0,
  );
  const [bubble, setBubble] = useState<{ id: number; seat: number; emoji: string } | null>(
    null,
  );
  const [sealing, setSealing] = useState(false);
  const [sealNotice, setSealNotice] = useState('');
  const [moveMarks, setMoveMarks] = useState<{
    moved: number;
    changed: number[];
    label: string;
    seq: number;
  } | null>(null);
  const [moveLog, setMoveLog] = useState<{ id: number; label: string }[]>([]);
  const moveSeqRef = useRef(0);
  const moveTimerRef = useRef<number | null>(null);
  const prevOrderRef = useRef<number[] | null>(null);
  const moveOverlayRef = useRef<HTMLDivElement>(null);
  const sealTimerRef = useRef<number | null>(null);
  const emojiSeenRef = useRef<number | null>(publicState.emojiEvent?.id ?? null);

  const isThief = Boolean(pending && pending.thiefSeat === viewSeat);
  const isVictim = Boolean(pending && pending.victimSeat === viewSeat);
  const isParticipant = isThief || isVictim;
  const isArrange = pending?.stage === 'arrange';
  const isWatch = isThief && isArrange;

  useEffect(() => {
    const onResize = () => setViewportWidth(window.innerWidth);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  useEffect(() => {
    const previous = previousStageRef.current;
    previousStageRef.current = pending?.stage ?? null;
    if (previous === 'arrange' && pending?.stage === 'choose') {
      setWaveKey((value) => value + 1);
    }
  }, [pending?.stage]);

  useModalFocus(panelRef, undefined, '.sr-primary', isParticipant);

  useEffect(() => {
    if (!isParticipant) {
      return undefined;
    }
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = previous;
    };
  }, [isParticipant]);

  useEffect(() => {
    if (pending?.stage !== 'arrange') {
      setSealing(false);
      setSealNotice('');
      if (sealTimerRef.current !== null) {
        window.clearTimeout(sealTimerRef.current);
        sealTimerRef.current = null;
      }
    }
  }, [pending?.stage]);

  useEffect(
    () => () => {
      if (sealTimerRef.current !== null) {
        window.clearTimeout(sealTimerRef.current);
        sealTimerRef.current = null;
      }
    },
    [],
  );

  useEffect(() => {
    if (pending?.stage === 'arrange') {
      return;
    }
    setMoveMarks(null);
    setMoveLog([]);
    prevOrderRef.current = null;
    if (moveOverlayRef.current) {
      moveOverlayRef.current.innerHTML = '';
    }
  }, [pending?.stage]);

  useEffect(
    () => () => {
      if (moveTimerRef.current !== null) {
        window.clearTimeout(moveTimerRef.current);
        moveTimerRef.current = null;
      }
    },
    [],
  );

  const orderKey = pending?.order.join(',') ?? '';
  useEffect(() => {
    if (!pending || dragRef.current) {
      return;
    }
    setOrder([...pending.order]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [orderKey]);

  useEffect(() => {
    setSelectedSlot(pending?.selectedSlot ?? null);
    setSwapIndex(null);
  }, [pending?.stage, pending?.selectedSlot]);

  useEffect(() => {
    if (!pending) {
      return undefined;
    }
    const tick = () => {
      setRemaining(Math.max(0, pending.deadlineAt - Date.now()));
    };
    tick();
    const timer = window.setInterval(tick, 120);
    return () => window.clearInterval(timer);
  }, [pending?.deadlineAt, pending]);

  const emojiId = publicState.emojiEvent?.id ?? null;
  useEffect(() => {
    const event = publicState.emojiEvent;
    if (!event || !pending) {
      return undefined;
    }
    if (event.seat !== pending.victimSeat && event.seat !== pending.thiefSeat) {
      return undefined;
    }
    if (event.id === emojiSeenRef.current) {
      return undefined;
    }
    emojiSeenRef.current = event.id;
    setBubble(event);
    const timer = window.setTimeout(() => {
      setBubble((current) => (current?.id === event.id ? null : current));
    }, 1800);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [emojiId]);

  useEffect(
    () => () => {
      const drag = dragRef.current;
      if (drag) {
        window.removeEventListener('pointermove', drag.move);
        window.removeEventListener('pointerup', drag.end);
        window.removeEventListener('pointercancel', drag.end);
      }
    },
    [],
  );

  const watchWidth = useMemo(() => {
    const count = pending?.order.length ?? 0;
    if (count === 0) {
      return 52;
    }
    const mobile = viewportWidth <= 760;
    const panelWidth = mobile ? viewportWidth : Math.min(960, viewportWidth - 40);
    const rowWidth = mobile ? panelWidth - 32 : panelWidth - 60;
    const gap = mobile ? 3 : 10;
    const max = mobile ? 52 : 72;
    const min = mobile ? 20 : 24;
    return Math.max(min, Math.min(max, Math.floor((rowWidth - gap * (count - 1)) / count)));
  }, [pending?.order.length, viewportWidth]);

  const stageCardWidth = useMemo(() => {
    const count = pending?.order.length ?? 0;
    if (count === 0 || viewportWidth > 760) {
      return null;
    }
    const rowWidth = viewportWidth - 32;
    const gap = 6;
    const padding = 6;
    const fit = Math.floor((rowWidth - padding - gap * (count - 1)) / count);
    return Math.max(50, Math.min(68, fit));
  }, [pending?.order.length, viewportWidth]);

  const drawMoveOverlay = (
    elements: HTMLButtonElement[],
    beforeMap: Map<string, DOMRect>,
    afterMap: Map<string, DOMRect>,
    movedSlot: number,
    changedSlots: number[],
  ) => {
    const layer = moveOverlayRef.current;
    if (!layer) {
      return;
    }
    layer.innerHTML = '';
    const base = layer.getBoundingClientRect();
    const movedEl = elements[movedSlot];
    const movedKey = movedEl?.dataset.cardKey;
    const from = movedKey ? beforeMap.get(movedKey) : undefined;
    const to = movedKey ? afterMap.get(movedKey) : undefined;
    if (from && to) {
      const x1 = from.left + from.width / 2 - base.left;
      const y1 = from.top + from.height / 2 - base.top;
      const x2 = to.left + to.width / 2 - base.left;
      const y2 = to.top - base.top - 3;
      const midX = (x1 + x2) / 2;
      const lift = Math.min(y1, y2) - 24;
      const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      svg.setAttribute('class', 'sr-move-svg');
      svg.setAttribute('viewBox', `0 0 ${base.width} ${base.height}`);
      const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      path.setAttribute('d', `M ${x1} ${y1} C ${midX} ${lift}, ${midX} ${lift}, ${x2} ${y2}`);
      path.setAttribute('class', 'sr-move-path');
      svg.appendChild(path);
      const origin = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
      origin.setAttribute('cx', String(x1));
      origin.setAttribute('cy', String(y1));
      origin.setAttribute('r', '3');
      origin.setAttribute('class', 'sr-move-origin');
      svg.appendChild(origin);
      const angle = Math.atan2(y2 - lift, x2 - midX);
      const head = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      head.setAttribute('d', 'M 0 0 L -8 -3.6 L -8 3.6 Z');
      head.setAttribute(
        'transform',
        `translate(${x2} ${y2}) rotate(${(angle * 180) / Math.PI})`,
      );
      head.setAttribute('class', 'sr-move-head');
      svg.appendChild(head);
      const chip = document.createElementNS('http://www.w3.org/2000/svg', 'g');
      const circle = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
      circle.setAttribute('cx', String(midX));
      circle.setAttribute('cy', String(lift + 10));
      circle.setAttribute('r', '8');
      circle.setAttribute('class', 'sr-move-chip');
      const text = document.createElementNS('http://www.w3.org/2000/svg', 'text');
      text.setAttribute('x', String(midX));
      text.setAttribute('y', String(lift + 13));
      text.setAttribute('text-anchor', 'middle');
      text.setAttribute('class', 'sr-move-chip-text');
      text.textContent = '1';
      chip.append(circle, text);
      svg.appendChild(chip);
      layer.appendChild(svg);
    }
    let num = 2;
    changedSlots
      .filter((slot) => slot !== movedSlot)
      .sort((a, b) => a - b)
      .forEach((slot) => {
        const el = elements[slot];
        const key = el?.dataset.cardKey;
        const before = key ? beforeMap.get(key) : undefined;
        const after = key ? afterMap.get(key) : undefined;
        if (!before || !after) {
          return;
        }
        const dx = after.left - before.left;
        if (Math.abs(dx) < 1) {
          return;
        }
        const chip = document.createElement('span');
        chip.className = 'sr-move-chevron';
        chip.style.left = `${after.left + after.width / 2 - base.left}px`;
        chip.style.top = `${after.bottom - base.top + 2}px`;
        chip.innerHTML = `${dx < 0 ? '‹' : '›'}<small>${num}</small>`;
        num += 1;
        layer.appendChild(chip);
      });
    if (moveTimerRef.current !== null) {
      window.clearTimeout(moveTimerRef.current);
    }
    moveTimerRef.current = window.setTimeout(() => {
      moveTimerRef.current = null;
      setMoveMarks(null);
      if (moveOverlayRef.current) {
        moveOverlayRef.current.innerHTML = '';
      }
    }, 1800);
  };

  useLayoutEffect(() => {
    if (!pending) {
      cardPositionsRef.current.clear();
      previousOrderVersionRef.current = null;
      prevOrderRef.current = null;
      return;
    }
    const elements = cardRefs.current.filter((element): element is HTMLButtonElement =>
      Boolean(element),
    );
    const beforeMap = new Map(cardPositionsRef.current);
    const next = new Map<string, DOMRect>();
    elements.forEach((element) => {
      const key = element.dataset.cardKey;
      if (key) {
        next.set(key, element.getBoundingClientRect());
      }
    });
    const version = pending.orderVersion;
    if (!prevOrderRef.current) {
      prevOrderRef.current = [...pending.order];
    }
    const orderChanged =
      isWatch &&
      previousOrderVersionRef.current !== null &&
      previousOrderVersionRef.current !== version;
    if (orderChanged) {
      const prevOrder = prevOrderRef.current ?? pending.order;
      const nextOrder = pending.order;
      prevOrderRef.current = [...nextOrder];
      const change = describeOrderChange(prevOrder, nextOrder);
      if (change) {
        moveSeqRef.current += 1;
        const seq = moveSeqRef.current;
        setMoveMarks({
          moved: change.moved,
          changed: change.changed,
          label: change.label,
          seq,
        });
        setMoveLog((log) => [{ id: seq, label: change.label }, ...log].slice(0, 3));
        drawMoveOverlay(elements, beforeMap, next, change.moved, change.changed);
      }
    }
    if (orderChanged && !prefersReducedMotion()) {
      let maxDx = 0;
      elements.forEach((element) => {
        const key = element.dataset.cardKey;
        if (!key) {
          return;
        }
        const before = beforeMap.get(key);
        const after = next.get(key);
        if (before && after) {
          maxDx = Math.max(maxDx, Math.abs(before.left - after.left));
        }
      });
      elements.forEach((element) => {
        const key = element.dataset.cardKey;
        if (!key) {
          return;
        }
        const before = beforeMap.get(key);
        const after = next.get(key);
        if (!before || !after) {
          return;
        }
        const dx = before.left - after.left;
        const dy = before.top - after.top;
        if (Math.abs(dx) < 1 && Math.abs(dy) < 1) {
          return;
        }
        const isMoved = Math.abs(Math.abs(before.left - after.left) - maxDx) < 1;
        if (isMoved) {
          element.animate(
            [
              { transform: `translate(${dx}px, ${dy}px)` },
              { transform: `translate(${dx / 2}px, ${dy / 2 - 10}px) rotate(2deg) scale(1.03)`, offset: 0.6 },
              { transform: 'translate(0, 0)' },
            ],
            { duration: 320, easing: 'cubic-bezier(.25,.7,.3,1)' },
          );
        } else {
          element.animate(
            [
              { transform: `translate(${dx}px, ${dy}px)` },
              { transform: 'translate(0, 0)' },
            ],
            { duration: 300, easing: 'cubic-bezier(.34,1.2,.64,1)' },
          );
        }
      });
    }
    previousOrderVersionRef.current = version;
    cardPositionsRef.current = next;
  }, [pending?.orderVersion, pending?.stage, isWatch, viewportWidth]);

  if (!pending) {
    return null;
  }

  const seconds = Math.ceil(remaining / 1000);
  const victim = publicState.players[pending.victimSeat];
  const thief = publicState.players[pending.thiefSeat];
  const victimName = victim?.name ?? '对手';
  const thiefName = thief?.name ?? '偷牌者';
  const thiefShortName = shortenName(thiefName, viewportWidth <= 360 ? 4 : 6);
  const mobileLayout = viewportWidth <= 960;
  const stageCopy = (() => {
    if (isVictim && isArrange) {
      return {
        eyebrow: 'STEP 01 · 整理 / THE VICTIM ARRANGES',
        lede: `${thiefName} 打出了 鲨鱼 + 游泳者。排好你的手牌；${thiefName} 会实时看到你的排列。`,
        caption: '你的手牌',
        hint: mobileLayout
          ? '点两张交换位置，或拖动牌顶的把手；牌多时左右滑动。封牌后不能再改。'
          : '点两张交换位置；也可以用 Alt + 左右键移动。封牌后不能再改。',
      };
    }
    if (isThief && isArrange) {
      return {
        eyebrow: 'STEP 01 · 等待 / THE VICTIM ARRANGES',
        lede: `${victimName} 正在整理手牌。潮水停住之前，你只能等。`,
        caption: pending.reveal === 'open' ? '对方的明牌' : '对方的牌背',
        hint:
          pending.orderVersion > 0
            ? `${victimName} 已换 ${pending.orderVersion} 次牌；封牌后你才能悬起一张。`
            : '对方封牌后，你才能悬起一张。',
      };
    }
    if (isVictim) {
      return {
        eyebrow: 'STEP 02 · 被偷 / THE THIEF CHOOSES',
        lede: `你已封牌。${thiefName} 正在悬起一张；你可以发表情。`,
        caption: '你的手牌',
        hint: pending.selectedSlot === null
          ? `${thiefName} 还没落下手指。`
          : `${thiefName} 悬起了第 ${pending.selectedSlot + 1} 张。`,
      };
    }
    return {
      eyebrow: 'STEP 02 · 悬牌 / THE THIEF CHOOSES',
      lede:
        pending.reveal === 'open'
          ? '牌面已经摊在潮线上。点一张悬起，再确认偷走。'
          : '你只看到牌背。点一张悬起，再确认偷走；对方可以发表情。',
      caption: pending.reveal === 'open' ? '对方的明牌' : '牌背',
      hint: selectedSlot === null
        ? '点一张牌，它会浮起来；再确认才会真的拿走。'
        : `第 ${selectedSlot + 1} 张已悬起。你还可以换一张，或确认。`,
    };
  })();

  const faceHand = isVictim
    ? privateState.hand
    : isThief && pending.reveal === 'open'
      ? privateState.stealHand
      : null;
  const cardCount = pending.order.length;
  const displayOrder = isVictim ? order : pending.order;
  const canSeeFaces = Boolean(faceHand);
  const activeSlot = selectedSlot;
  const tideTotal = activeSlot !== null ? 10_000 : 18_000;

  const moveCard = (from: number, to: number) => {
    if (from === to || !isVictim || !isArrange) {
      return;
    }
    const next = [...order];
    const [item] = next.splice(from, 1);
    if (item === undefined) {
      return;
    }
    next.splice(Math.max(0, Math.min(to, next.length)), 0, item);
    setOrder(next);
    onAction({ kind: 'steal-preview', seat: pending.victimSeat, order: next });
  };

  const resetOrder = () => {
    const next = Array.from({ length: cardCount }, (_, index) => index);
    setOrder(next);
    setSwapIndex(null);
    onAction({ kind: 'steal-preview', seat: pending.victimSeat, order: next });
  };

  const seal = () => {
    if (sealing) {
      return;
    }
    setSealing(true);
    setSealNotice('');
    onAction({ kind: 'steal-ready', seat: pending.victimSeat, order });
    if (sealTimerRef.current !== null) {
      window.clearTimeout(sealTimerRef.current);
    }
    sealTimerRef.current = window.setTimeout(() => {
      sealTimerRef.current = null;
      setSealing(false);
      setSealNotice('未收到确认，请重新封牌');
    }, 2600);
  };

  const pick = (slot: number) => {
    if (!isThief || isArrange) {
      return;
    }
    setSelectedSlot(slot);
    onAction({ kind: 'steal-pick', seat: pending.thiefSeat, slot });
  };

  const confirm = () => {
    if (!isThief || activeSlot === null) {
      return;
    }
    onAction({ kind: 'steal-confirm', seat: pending.thiefSeat, slot: activeSlot });
  };

  const sendEmote = (emoji: string) => {
    onAction({ kind: 'steal-emote', seat: pending.victimSeat, emoji });
  };

  const onCardClick = (index: number) => {
    if (isVictim && isArrange) {
      if (swapIndex === null) {
        setSwapIndex(index);
        return;
      }
      if (swapIndex === index) {
        setSwapIndex(null);
        return;
      }
      moveCard(swapIndex, index);
      setSwapIndex(null);
      return;
    }
    if (isThief && !isArrange) {
      pick(index);
    }
  };

  const onCardKey = (event: ReactKeyboardEvent<HTMLButtonElement>, index: number) => {
    if (isVictim && isArrange && event.altKey && (event.key === 'ArrowLeft' || event.key === 'ArrowRight')) {
      event.preventDefault();
      moveCard(index, index + (event.key === 'ArrowLeft' ? -1 : 1));
    }
  };

  const startDrag = (event: ReactPointerEvent<HTMLElement>, index: number) => {
    if (!isVictim || !isArrange || event.button !== 0) {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    const rects = cardRefs.current.map((element) => element?.getBoundingClientRect());
    if (rects.some((rect) => !rect)) {
      return;
    }
    const startX = event.clientX;
    const pointerId = event.pointerId;
    const move = (moveEvent: PointerEvent) => {
      if (moveEvent.pointerId !== pointerId) {
        return;
      }
      setDragDx(moveEvent.clientX - startX);
      const others = rects
        .map((rect, cardIndex) => ({ rect, cardIndex }))
        .filter((item) => item.cardIndex !== index);
      let target = others.length;
      others.forEach((item, otherIndex) => {
        if (item.rect && moveEvent.clientX < item.rect.left + item.rect.width / 2) {
          target = Math.min(target, otherIndex);
        }
      });
      dropTargetRef.current = target;
      setDropIndex(target);
    };
    const end = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', end);
      window.removeEventListener('pointercancel', end);
      const target = dropTargetRef.current;
      dragRef.current = null;
      dropTargetRef.current = null;
      setDragIndex(null);
      setDragDx(0);
      setDropIndex(null);
      if (target !== null && target !== index) {
        moveCard(index, target);
      }
    };
    dropTargetRef.current = index;
    dragRef.current = {
      index,
      startX,
      pointerId,
      rects: rects as DOMRect[],
      target: index,
      move,
      end,
    };
    setDragIndex(index);
    setDragDx(0);
    setDropIndex(index);
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', end);
    window.addEventListener('pointercancel', end);
  };

  const cards = Array.from({ length: cardCount }, (_, slot) => {
    const handIndex = displayOrder[slot];
    const card = canSeeFaces && handIndex !== undefined ? faceHand?.[handIndex] : undefined;
    const cardKey = card?.cardId ?? `back-${handIndex ?? slot}`;
    const selected = !isArrange && activeSlot === slot;
    const swapping = isVictim && isArrange && swapIndex === slot;
    const dragging = dragIndex === slot;
    const drop = dropIndex === slot;
    const changed = moveMarks?.changed.includes(slot) ?? false;
    const moved = moveMarks?.moved === slot;
    return (
      <button
        key={cardKey}
        data-card-key={cardKey}
        ref={(element) => {
          cardRefs.current[slot] = element;
        }}
        type="button"
        className={`sr-card${selected ? ' is-selected' : ''}${swapping ? ' is-swapping' : ''}${dragging ? ' is-dragging' : ''}${drop ? ' is-drop' : ''}${moved ? ' is-moved' : ''}${changed && !moved ? ' is-shifted' : ''}`}
        style={
          dragging
            ? { transform: `translate(${dragDx}px, -14px) rotate(1.2deg) scale(1.035)`, zIndex: 9 }
            : undefined
        }
        aria-pressed={isVictim && isArrange ? swapping : selected}
        tabIndex={isThief && isArrange ? -1 : 0}
        aria-label={
          isVictim && isArrange
            ? `第 ${slot + 1} 张，${card ? CARD_NAMES[card.type] : '手牌'}；点按选择交换，Alt 加左右键移动`
            : isThief && !isArrange
              ? `第 ${slot + 1} 张，${canSeeFaces && card ? CARD_NAMES[card.type] : '牌背'}；点按悬起`
              : `第 ${slot + 1} 张`
        }
        onClick={() => onCardClick(slot)}
        onKeyDown={(event) => onCardKey(event, slot)}
      >
        {isVictim && isArrange && (
          <span
            className="sr-card__grip"
            aria-hidden="true"
            onPointerDown={(event) => startDrag(event, slot)}
            onClick={(event) => event.stopPropagation()}
            title="拖动调整顺序"
          >
            <i />
            <i />
          </span>
        )}
        <span className="sr-card__slot">{String(slot + 1).padStart(2, '0')}</span>
        <span className="sr-card__art">
          {card ? (
            <CardView
              type={card.type}
              color={card.color}
              size="hand"
              rule="short"
              num=""
            />
          ) : (
            <CardView type="crab" color="deepBlue" size="hand" back />
          )}
        </span>
        {selected && <span className="sr-card__seal">悬</span>}
        {swapping && <span className="sr-card__swap">移</span>}
        {changed && <span className="sr-card__change">换</span>}
      </button>
    );
  });

  if (!isParticipant) {
    return createPortal(
      <div
        className="sr-watch"
        role="status"
        aria-live="polite"
        title={`${thief?.name ?? '偷牌者'} 正从 ${victim?.name ?? '对手'} 偷一张 · 旁观者看不到牌面`}
      >
        <span className="sr-watch__dot" aria-hidden="true" />
        <span className="sr-watch__text">
          {thief?.name ?? '偷牌者'} 正从 {victim?.name ?? '对手'} 偷一张 ·{' '}
          {pending.stage === 'arrange' ? `整理 · 换牌 ${pending.orderVersion} 次` : '悬牌'} ·{' '}
          {pending.reveal === 'veil' ? '牌背 · 牌面不公开' : '明牌 · 双方可见'}
        </span>
        <b>{seconds}s</b>
      </div>,
      document.body,
    );
  }

  return createPortal(
    <div className="sr-overlay">
      <div
        className="sr-panel"
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label={`偷牌仪式：${thief?.name ?? '偷牌者'} 从 ${victim?.name ?? '对手'} 偷一张`}
      >
        <header className="sr-head">
          <div className="sr-eyebrow">{stageCopy.eyebrow}</div>
          <div className="sr-title-row">
            <h2>偷一张</h2>
            <div>
              <p className="sr-lede">{stageCopy.lede}</p>
              <span className="sr-privacy">
                <i />
                {pending.reveal === 'veil' ? '牌背 · 只有被偷者看牌面' : '明牌 · 双方可见'}
              </span>
            </div>
          </div>
        </header>

        <div className="sr-cast">
          <div className={`sr-actor${isThief ? ' is-live' : ''}`}>
            <span className="sr-actor__pin sr-actor__pin--thief">
              {thief?.name?.charAt(0) ?? '偷'}
            </span>
            <span className="sr-actor__text">
              <b title={thief?.name}>{thief?.name ?? '偷牌者'}</b>
              <small>
                {isArrange
                  ? '等待封牌'
                  : activeSlot === null
                    ? '正在挑'
                    : `悬起第 ${activeSlot + 1} 张`}
              </small>
            </span>
            {bubble?.seat === pending.thiefSeat && (
              <span className="sr-bubble" aria-live="polite">
                {bubble.emoji}
              </span>
            )}
          </div>
          <span className={`sr-cast__thread${activeSlot !== null ? ' is-taut' : ''}`} aria-hidden="true">
            <i />
          </span>
          <div className={`sr-actor${isVictim ? ' is-live' : ''}`}>
            <span className="sr-actor__pin sr-actor__pin--victim">
              {victim?.name?.charAt(0) ?? '你'}
            </span>
            <span className="sr-actor__text">
              <b title={victim?.name}>{victim?.name ?? '对手'}</b>
              <small>{isArrange ? '整理手牌' : '可以发表情'}</small>
            </span>
            {bubble?.seat === pending.victimSeat && (
              <span className="sr-bubble" aria-live="polite">
                {bubble.emoji}
              </span>
            )}
          </div>
        </div>

        <div className="sr-guide" role="note">
          <b>新手提示</b>
          <span>
            {isArrange
              ? '封牌 = 锁定手牌顺序，封牌后不能再改；潮水 = 倒计时，超时自动封牌。'
              : '悬起 = 先指一张，还没拿走；确认才真的拿走；潮水 = 倒计时，超时未确认会自动选一张。'}
          </span>
          <span>表情只影响气氛，不改变偷牌结果。</span>
        </div>

        <div className="sr-stage">
          <div className="sr-caption">
            <span>
              <b>{stageCopy.caption}</b> · {cardCount} 张
            </span>
            {isArrange ? (
              <span className="sr-caption__count">
                <span key={pending.orderVersion} className="sr-swap-count" aria-live="polite">
                  换牌 {pending.orderVersion} 次
                </span>
                {isWatch && moveMarks && (
                  <span key={moveMarks.seq} className="sr-move-label">
                    {moveMarks.label}
                  </span>
                )}
              </span>
            ) : (
              <span>悬牌 / CHOOSE</span>
            )}
          </div>
          <div
            className={`sr-cards${isArrange ? ' is-arrange' : ''}${isWatch ? ' sr-cards--watch' : ''}${!isArrange && isThief && pending.reveal === 'open' ? ' sr-cards--inspect' : ''}`}
            style={
              isWatch
                ? ({ '--sr-watch-w': `${watchWidth}px` } as CSSProperties)
                : stageCardWidth !== null
                  ? ({ '--sr-hand-w': `${stageCardWidth}px` } as CSSProperties)
                  : undefined
            }
          >
            {cards}
          </div>
          <div ref={moveOverlayRef} className="sr-move-overlay" aria-hidden="true" />
          {isWatch && moveLog.length > 0 && (
            <div className="sr-movelog">
              <span className="sr-movelog__label">换牌记录</span>
              {moveLog.map((entry) => (
                <span key={entry.id} className="sr-movelog__chip">
                  #{entry.id} {entry.label}
                </span>
              ))}
            </div>
          )}
          {waveKey > 0 && <span key={waveKey} className="sr-wave" aria-hidden="true" />}
        </div>

        {isVictim && !isArrange && (
          <div className="sr-emotes" aria-label="发表情">
            <span>发表情 · {thiefName} 会看到 · 不影响结果</span>
            {EMOTE_OPTIONS.map((item) => (
              <button
                key={item.emoji}
                type="button"
                onClick={() => sendEmote(item.emoji)}
                aria-label={`发送表情 ${item.label}`}
              >
                <em>{item.emoji}</em>
                {item.label}
              </button>
            ))}
          </div>
        )}

        <div className="sr-actions">
          <div className="sr-hint">
            {isThief && isArrange && (
              <span className="sr-wait">
                <i />
                <i />
                <i />
              </span>
            )}
            {isVictim && isArrange
              ? sealing
                ? `已封牌，等待 ${thiefShortName} 选牌…`
                : sealNotice || stageCopy.hint
              : stageCopy.hint}
          </div>
          <div className="sr-buttons">
            {isVictim && isArrange && (
              <>
                <button
                  type="button"
                  className="sr-btn sr-btn--ghost"
                  onClick={resetOrder}
                  disabled={sealing}
                >
                  恢复原序
                </button>
                <button
                  type="button"
                  className="sr-btn sr-btn--primary sr-primary"
                  aria-label={sealing ? `已封牌，等待 ${thiefName} 选牌` : `封牌 · 交给 ${thiefName}`}
                  onClick={seal}
                  disabled={sealing}
                >
                  {sealing ? `已封牌 · 等 ${thiefShortName} 选…` : `封牌 · 交给 ${thiefShortName}`}
                </button>
              </>
            )}
            {isThief && !isArrange && (
              <button
                type="button"
                className="sr-btn sr-btn--gold sr-primary"
                disabled={activeSlot === null}
                onClick={confirm}
              >
                {activeSlot === null ? '先悬起一张' : `确认偷走 · 第 ${activeSlot + 1} 张`}
              </button>
            )}
            {isVictim && !isArrange && (
              <span className="sr-waiting">
                <i />
                {thiefShortName} 正在选…
              </span>
            )}
            {isThief && isArrange && (
              <span className="sr-waiting">等待对方封牌…</span>
            )}
          </div>
        </div>

        <div className={`sr-tide${seconds <= 5 ? ' is-low' : ''}`} role="timer">
          <div className="sr-tide__track">
            <div
              className="sr-tide__fill"
              style={{ width: `${Math.min(100, Math.max(0, (remaining / tideTotal) * 100))}%` }}
            />
          </div>
          <span>{seconds <= 5 ? `潮水 ${seconds}s` : `${Math.ceil(remaining / 1000)}s`}</span>
        </div>
      </div>
    </div>,
    document.body,
  );
}