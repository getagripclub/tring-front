import { shiftMonth, type CalendarMonth } from './calendar-date.ts';

export function dragAxis(dx: number, dy: number) {
  if (Math.max(Math.abs(dx), Math.abs(dy)) < 8) return 'pending';
  return Math.abs(dx) > Math.abs(dy) ? 'horizontal' : 'vertical';
}

// Distance is a fraction of the calendar width. Dragging left reveals the following month.
export function swipeTarget(month: CalendarMonth, distance: number): CalendarMonth | null {
  if (Math.abs(distance) < 0.22) return null;
  return shiftMonth(month, distance < 0 ? 1 : -1);
}
