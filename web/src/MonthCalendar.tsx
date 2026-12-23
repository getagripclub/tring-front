import { useQuery } from '@tanstack/react-query';
import type { MouseEventHandler, ReactNode } from 'react';

import { CalendarAgenda } from './CalendarAgenda';
import { DdayRetry } from './DdayViews';
import { groupSchedules, scheduleQuery } from './api';
import {
  formatCalendarDate, getMonthCells, getSeoulToday, isCalendarMonth, selectMonth, shiftMonth,
  type CalendarDate, type CalendarMonth,
} from './calendar-date';
import { countMarkers, markerLabels, type Marker } from './calendar-holidays';
import { ChevronDown, ChevronLeft, ChevronRight, DdayIcon } from './components/icons';
import { dataEnabled } from './mode';
import { MonthPicker } from './MonthPicker';
import { useMonthSwipe } from './useMonthSwipe';

const weekdays = ['일', '월', '화', '수', '목', '금', '토'];

function isSameDate(first: CalendarDate, second: CalendarDate): boolean {
  return first.year === second.year && first.month === second.month && first.day === second.day;
}

type MonthCalendarProps = {
  savedId?: string;
  selectedDate: CalendarDate;
  onSelectDate: (date: CalendarDate) => void;
  monthPickerOpen: boolean;
  onMonthPickerChange: (open: boolean) => void;
  ddayAction: ReactNode;
  onNavigate: MouseEventHandler<HTMLAnchorElement>;
};

export function MonthCalendar({
  selectedDate, onSelectDate, monthPickerOpen, onMonthPickerChange, ddayAction, onNavigate, savedId,
}: MonthCalendarProps) {
  const today = getSeoulToday();
  const previous = shiftMonth(selectedDate, -1);
  const next = shiftMonth(selectedDate, 1);
  const swipe = useMonthSwipe(selectedDate, moveToMonth);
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

  function moveToMonth(month: CalendarMonth) {
    const date = selectMonth(selectedDate, month);
    if (date !== selectedDate) onSelectDate(date);
  }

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

  function renderMonth(month: CalendarMonth, preview?: 'previous' | 'next') {
    const cells = getMonthCells(month);
    const weeks = Array.from({ length: cells.length / 7 }, (_, week) => cells.slice(week * 7, (week + 1) * 7));
    return (
      <table
        className="calendar-table"
        aria-labelledby={preview ? undefined : 'calendar-month'}
        aria-hidden={preview ? true : undefined}
        data-preview={preview}
      >
        <thead>
          <tr>
            {weekdays.map((weekday) => <th key={weekday} scope="col" aria-label={`${weekday}요일`}>{weekday}</th>)}
          </tr>
        </thead>
        <tbody>
          {weeks.map((week, weekIndex) => (
            <tr key={weekIndex}>
              {week.map((date, weekdayIndex) => (
                <td key={weekdays[weekdayIndex]}>
                  {date && (preview ? date.day : renderDay(date, weekdays[weekdayIndex]))}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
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
          <h2 id="calendar-month">
            <button
              type="button"
              className="calendar-month-trigger"
              aria-haspopup="dialog"
              aria-expanded={monthPickerOpen}
              onClick={(event) => {
                event.currentTarget.focus({ preventScroll: true });
                onMonthPickerChange(true);
              }}
            >
              {selectedDate.year}년 {selectedDate.month}월
              <ChevronDown size={20} aria-hidden="true" />
            </button>
          </h2>
          <div className="calendar-controls">
            <button type="button" aria-label="이전 달" disabled={!previous} onClick={() => previous && moveToMonth(previous)}>
              <ChevronLeft aria-hidden="true" />
            </button>
            <button type="button" className="calendar-today" disabled={!isCalendarMonth(today)} onClick={() => onSelectDate(getSeoulToday())}>
              <span>오늘</span>
            </button>
            <button type="button" aria-label="다음 달" disabled={!next} onClick={() => next && moveToMonth(next)}>
              <ChevronRight aria-hidden="true" />
            </button>
          </div>
        </div>
        {monthPickerOpen ? (
          <MonthPicker
            initialMonth={selectedDate}
            onDismiss={() => onMonthPickerChange(false)}
            onConfirm={(month) => {
              moveToMonth(month);
              onMonthPickerChange(false);
            }}
          />
        ) : null}
        <div className="calendar-viewport" {...swipe.handlers}>
          <div className="calendar-track" ref={swipe.track}>
            {renderMonth(selectedDate)}
            {previous && renderMonth(previous, 'previous')}
            {next && renderMonth(next, 'next')}
          </div>
        </div>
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
