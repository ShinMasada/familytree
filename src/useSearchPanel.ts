import { useEffect, useRef, useState } from 'react';

type ResultTouch = {
  button: HTMLButtonElement;
  id: number;
  x: number;
  y: number;
};

function withinTap(touch: Touch, start: ResultTouch) {
  return touch.identifier === start.id && Math.hypot(touch.clientX - start.x, touch.clientY - start.y) < 12;
}

export function useSearchPanel<T extends HTMLElement>(onSelect: (id: string) => void) {
  const panel = useRef<T>(null);
  const select = useRef(onSelect);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    select.current = onSelect;
  }, [onSelect]);

  useEffect(() => {
    const element = panel.current;
    if (!open || !element) return;
    let tabbing = false;
    let start: ResultTouch | undefined;

    function dismissOnPress(event: PointerEvent) {
      tabbing = false;
      if (event.target instanceof Node && !element!.contains(event.target)) setOpen(false);
    }

    function trackTab(event: KeyboardEvent) {
      tabbing = event.key === 'Tab';
    }

    function dismissOnTab(event: FocusEvent) {
      if (tabbing && event.target instanceof Node && !element!.contains(event.target)) setOpen(false);
      tabbing = false;
    }

    function startTap(event: TouchEvent) {
      start = undefined;
      const target = event.target instanceof Element ? event.target.closest<HTMLButtonElement>('button[data-search-result]') : null;
      if (!target || event.touches.length !== 1) return;
      const touch = event.touches[0];
      start = { button: target, id: touch.identifier, x: touch.clientX, y: touch.clientY };
    }

    function trackTap(event: TouchEvent) {
      if (start && (event.touches.length !== 1 || !withinTap(event.touches[0], start))) start = undefined;
    }

    function cancelTap() {
      start = undefined;
    }

    function selectTap(event: TouchEvent) {
      const tap = start;
      start = undefined;
      if (!tap || event.touches.length || !event.cancelable) return;
      if (!Array.from(event.changedTouches).some((touch) => withinTap(touch, tap))) return;
      const id = tap.button.dataset.searchResult;
      if (!id || !element!.contains(tap.button)) return;
      // WebKit can drop the synthetic click when tapping blurs the search input.
      event.preventDefault();
      select.current(id);
    }

    document.addEventListener('pointerdown', dismissOnPress, true);
    document.addEventListener('keydown', trackTab, true);
    document.addEventListener('focusin', dismissOnTab);
    element.addEventListener('touchstart', startTap, { passive: true });
    element.addEventListener('touchmove', trackTap, { passive: true });
    element.addEventListener('touchcancel', cancelTap);
    element.addEventListener('touchend', selectTap, { passive: false });
    return () => {
      document.removeEventListener('pointerdown', dismissOnPress, true);
      document.removeEventListener('keydown', trackTab, true);
      document.removeEventListener('focusin', dismissOnTab);
      element.removeEventListener('touchstart', startTap);
      element.removeEventListener('touchmove', trackTap);
      element.removeEventListener('touchcancel', cancelTap);
      element.removeEventListener('touchend', selectTap);
    };
  }, [open]);

  return { panel, open, setOpen };
}
