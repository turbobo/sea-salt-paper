import { useEffect, useRef, type RefObject } from 'react';

const FOCUSABLE =
  'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
const modalStack: HTMLElement[] = [];

export function useModalFocus(
  containerRef: RefObject<HTMLElement | null>,
  onEscape?: () => void,
  initialFocus?: string,
  enabled = true,
) {
  const escapeRef = useRef(onEscape);
  escapeRef.current = onEscape;
  const initialFocusRef = useRef(initialFocus);
  initialFocusRef.current = initialFocus;

  useEffect(() => {
    const container = containerRef.current;
    if (!enabled || !container) {
      return;
    }
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    modalStack.push(container);
    const getFocusable = () =>
      Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(
        (element) => element.getClientRects().length > 0,
      );
    const initial = initialFocusRef.current
      ? container.querySelector<HTMLElement>(initialFocusRef.current) ?? getFocusable()[0]
      : getFocusable()[0];
    initial?.focus();

    const onKeyDown = (event: KeyboardEvent) => {
      if (modalStack[modalStack.length - 1] !== container || event.defaultPrevented) {
        return;
      }
      if (event.key === 'Escape' && escapeRef.current) {
        event.preventDefault();
        escapeRef.current();
        return;
      }
      if (event.key !== 'Tab') {
        return;
      }
      const items = getFocusable();
      if (items.length === 0) {
        return;
      }
      const first = items[0];
      const last = items[items.length - 1];
      if (!first || !last) {
        return;
      }
      if (!container.contains(document.activeElement)) {
        event.preventDefault();
        (event.shiftKey ? last : first).focus();
      } else if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      const wasTop = modalStack[modalStack.length - 1] === container;
      modalStack.splice(modalStack.lastIndexOf(container), 1);
      const top = modalStack[modalStack.length - 1];
      if (wasTop && previous?.isConnected && (!top || top.contains(previous))) {
        previous.focus();
      }
    };
  }, [containerRef, enabled]);
}
