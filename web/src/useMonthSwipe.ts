import { useLayoutEffect, useRef, type MouseEvent, type PointerEvent } from 'react';

import { shiftMonth, type CalendarMonth } from './calendar-date';
import { dragAxis, swipeTarget } from './calendar-swipe';

type Drag = {
  id: number;
  x: number;
  y: number;
  width: number;
  distance?: number;
};

const transition = { duration: 230, easing: 'cubic-bezier(.2,.75,.25,1)' };
const translate = (distance: number) => `translateX(${distance * 100}%)`;
const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

export function useMonthSwipe(month: CalendarMonth, onChange: (month: CalendarMonth) => void) {
  const track = useRef<HTMLDivElement>(null);
  const drag = useRef<Drag | null>(null);
  const suppressClick = useRef(false);
  const monthIndex = month.year * 12 + month.month;
  const previousMonth = useRef(monthIndex);

  useLayoutEffect(() => {
    const element = track.current!;
    const direction = Math.sign(monthIndex - previousMonth.current);
    previousMonth.current = monthIndex;
    const distance = drag.current?.distance;
    drag.current = null;
    element.style.transform = '';
    if (!direction || reducedMotion()) return;

    // The new month is now centered. Continue from the position of its preview.
    const animation = distance === undefined
      ? element.querySelector('.calendar-table:not([data-preview]) tbody')?.animate([
          { transform: `translateX(${direction * 18}px)`, opacity: 0.5 },
          { transform: 'translateX(0)', opacity: 1 },
        ], transition)
      : element.animate([{ transform: translate(direction + distance) }, { transform: translate(0) }], transition);
    return () => animation?.cancel();
  }, [monthIndex]);

  function cancelDrag() {
    const distance = drag.current?.distance;
    drag.current = null;
    const element = track.current!;
    element.style.transform = '';
    if (distance && !reducedMotion()) {
      element.animate([{ transform: translate(distance) }, { transform: translate(0) }], transition);
    }
  }

  function onPointerDown(event: PointerEvent<HTMLDivElement>) {
    if (!event.isPrimary) {
      cancelDrag();
      return;
    }
    if (event.button !== 0) return;
    suppressClick.current = false;
    const { clientX: x, clientY: y, pointerId: id } = event;
    if (event.pointerType === 'touch' && (x < 16 || x > window.innerWidth - 16)) return;
    drag.current = { id, x, y, width: event.currentTarget.clientWidth };
  }

  function onPointerMove(event: PointerEvent<HTMLDivElement>) {
    const current = drag.current;
    if (!current || event.pointerId !== current.id) return;
    const dx = event.clientX - current.x;
    if (current.distance === undefined) {
      if (!event.buttons) {
        drag.current = null;
        return;
      }
      const axis = dragAxis(dx, event.clientY - current.y);
      if (axis === 'pending') return;
      if (axis === 'vertical') {
        drag.current = null;
        return;
      }
      event.currentTarget.setPointerCapture(current.id);
      suppressClick.current = true;
      track.current!.getAnimations().forEach((animation) => animation.cancel());
    }
    const available = shiftMonth(month, dx < 0 ? 1 : -1);
    current.distance = available ? Math.max(-1, Math.min(1, dx / current.width)) : 0;
    track.current!.style.transform = translate(current.distance);
  }

  function onPointerUp(event: PointerEvent<HTMLDivElement>) {
    const current = drag.current;
    if (!current || event.pointerId !== current.id) return;
    const target = current.distance !== undefined && swipeTarget(month, (event.clientX - current.x) / current.width);
    if (!target) {
      cancelDrag();
      return;
    }
    onChange(target);
  }

  function onClickCapture(event: MouseEvent) {
    if (suppressClick.current && event.detail !== 0) {
      event.preventDefault();
      event.stopPropagation();
      suppressClick.current = false;
    }
  }

  return {
    track,
    handlers: {
      onPointerDown, onPointerMove, onPointerUp, onClickCapture,
      onPointerCancel: cancelDrag,
      onLostPointerCapture(event: PointerEvent<HTMLDivElement>) {
        if (event.target === event.currentTarget && drag.current?.id === event.pointerId) cancelDrag();
      },
    },
  };
}
