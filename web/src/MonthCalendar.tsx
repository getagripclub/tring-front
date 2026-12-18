import { useQuery } from '@tanstack/react-query';
import { useLayoutEffect, useRef, type MouseEventHandler, type ReactNode } from 'react';

import { CalendarAgenda } from './CalendarAgenda';
import { DdayRetry } from './DdayViews';
import { groupSchedules, scheduleQuery } from './api';
import { formatCalendarDate, getMonthCells, getSeoulToday, isCalendarMonth, shiftMonth, type CalendarDate } from './calendar-date';
import { countMarkers, markerLabels, type Marker } from './calendar-holidays';
import { ChevronLeft, ChevronRight, DdayIcon } from './components/icons';
import { dataEnabled } from './mode';

const weekdays = ['일', '월', '화', '수', '목', '금', '토'];

function isSameDate(first: CalendarDate, second: CalendarDate): boolean {
  return first.year === second.year && first.month === second.month && first.day === second.day;
}

type MonthCalendarProps = {
  savedId?: string;
  selectedDate: CalendarDate;
  onSelectDate: (date: CalendarDate) => void;
  ddayAction: ReactNode;
  onNavigate: MouseEventHandler<HTMLAnchorElement>;
};

export function MonthCalendar({ selectedDate, onSelectDate, ddayAction, onNavigate, savedId }: MonthCalendarProps) {
  const today = getSeoulToday();
  const previous = shiftMonth(selectedDate, -1);
  const next = shiftMonth(selectedDate, 1);
  const cells = getMonthCells(selectedDate);
  const weeks = Array.from({ length: cells.length / 7 }, (_, week) => cells.slice(week * 7, (week + 1) * 7));
  const enabled = dataEnabled && isCalendarMonth(selectedDate);
  const schedule = useQuery({ ...scheduleQuery(selectedDate), enabled, select: groupSchedules });
  const days = schedule.isError ? undefined : schedule.data;
  const selected = days?.get(selectedDate.day);
  const markers = new Map<number, Map<Marker, number>>();
  const legend = new Set<Marker>();
  days?.forEach(({ ddays, holidays }, day) => {
    const counts = countMarkers(ddays.length, holidays);
    markers.set(day, counts);
    counts.forEach((_, marker) => legend.add(marker));
  });

  const grid = useRef<HTMLTableSectionElement>(null);
  const monthIndex = selectedDate.year * 12 + selectedDate.month;
  const previousMonth = useRef(monthIndex);
  useLayoutEffect(() => {
    const direction = Math.sign(monthIndex - previousMonth.current);
    previousMonth.current = monthIndex;
    if (!direction || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const slide = grid.current?.animate([
      { transform: `translateX(${direction * 18}px)`, opacity: 0.5 },
      { transform: 'translateX(0)', opacity: 1 },
    ], { duration: 230, easing: 'cubic-bezier(.2,.75,.25,1)' });
    return () => slide?.cancel();
  }, [monthIndex]);

  function renderDay(date: CalendarDate, weekday: string) {
    const counts = markers.get(date.day);
    const selected = isSameDate(date, selectedDate);
    const accessibleName = [
      `${formatCalendarDate(date)} ${weekday}요일`,
      ...Array.from(counts ?? [], ([marker, count]) => `${markerLabels[marker]} ${count}개`),
    ].join(', ');

    return (
      <button
        type="button"
        className="calendar-day"
        aria-label={accessibleName}
        aria-pressed={selected}
        aria-current={isSameDate(date, today) ? 'date' : undefined}
        onClick={() => onSelectDate(date)}
      >
        <span className="calendar-number">
          {selected ? <DdayIcon aria-hidden="true" /> : null}
          {date.day}
        </span>
        {counts ? (
          <span className="calendar-marks" aria-hidden="true">
            {Array.from(counts.keys(), (marker) => <span key={marker} className={`mark mark-${marker}`} />)}
          </span>
        ) : null}
      </button>
    );
  }

  const status = enabled && schedule.isPending ? (
    <p className="calendar-agenda-empty" role="status">일정을 불러오는 중입니다.</p>
  ) : schedule.isError ? (
    <DdayRetry message="일정을 불러오지 못했습니다." retry={() => schedule.refetch()} />
  ) : null;

  return (
    <>
      <section className="calendar-month" aria-labelledby="calendar-month">
        <div className="calendar-toolbar">
          <h2 id="calendar-month">{selectedDate.year}년 {selectedDate.month}월</h2>
          <div className="calendar-controls">
            <button type="button" aria-label="이전 달" disabled={!previous} onClick={() => previous && onSelectDate({ ...previous, day: 1 })}>
              <ChevronLeft aria-hidden="true" />
            </button>
            <button type="button" className="calendar-today" disabled={!isCalendarMonth(today)} onClick={() => onSelectDate(getSeoulToday())}>
              <span>오늘</span>
            </button>
            <button type="button" aria-label="다음 달" disabled={!next} onClick={() => next && onSelectDate({ ...next, day: 1 })}>
              <ChevronRight aria-hidden="true" />
            </button>
          </div>
        </div>
        <table className="calendar-table" aria-labelledby="calendar-month">
          <thead>
            <tr>
              {weekdays.map((weekday) => <th key={weekday} scope="col" aria-label={`${weekday}요일`}>{weekday}</th>)}
            </tr>
          </thead>
          <tbody ref={grid}>
            {weeks.map((week, weekIndex) => (
              <tr key={weekIndex}>
                {week.map((date, weekdayIndex) => (
                  <td key={weekdays[weekdayIndex]}>
                    {date ? renderDay(date, weekdays[weekdayIndex]) : null}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
        {legend.size > 0 ? (
          <ul className="calendar-legend" aria-label="일정 표시">
            {Array.from(legend, (marker) => (
              <li key={marker}><span className={`mark mark-${marker}`} />{markerLabels[marker]}</li>
            ))}
          </ul>
        ) : null}
      </section>
      <CalendarAgenda
        savedId={savedId}
        date={selectedDate}
        today={today}
        ddays={selected?.ddays ?? []}
        holidays={selected?.holidays ?? []}
        status={status}
        onNavigate={onNavigate}
      />
      {ddayAction}
    </>
  );
}
