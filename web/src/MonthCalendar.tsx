import type { MouseEventHandler, ReactNode } from 'react';

import { CalendarAgenda } from './CalendarAgenda';
import { formatCalendarDate, getMonthCells, getSeoulToday, shiftMonth, type CalendarDate } from './calendar-date';
import { getHolidayLabel, type CalendarHoliday } from './calendar-holidays';
import type { Dday } from './dday';

const weekdays = ['일', '월', '화', '수', '목', '금', '토'];

function isSameDate(first: CalendarDate, second: CalendarDate): boolean {
  return first.year === second.year && first.month === second.month && first.day === second.day;
}

type MonthCalendarProps = {
  selectedDate: CalendarDate;
  onSelectDate: (date: CalendarDate) => void;
  ddays: readonly Dday[];
  holidays: readonly CalendarHoliday[];
  ddayAction: ReactNode;
  onNavigate: MouseEventHandler<HTMLAnchorElement>;
};

export function MonthCalendar({ selectedDate, onSelectDate, ddays, holidays, ddayAction, onNavigate }: MonthCalendarProps) {
  const today = getSeoulToday();
  const cells = getMonthCells(selectedDate);
  const weeks = Array.from({ length: cells.length / 7 }, (_, week) => cells.slice(week * 7, (week + 1) * 7));

  function getDateItems(date: CalendarDate) {
    return {
      ddays: ddays.filter((dday) => isSameDate(dday.date, date)),
      holidays: holidays.filter((holiday) => isSameDate(holiday.date, date)),
    };
  }

  function renderDay(date: CalendarDate, weekday: string) {
    const { ddays: dateDdays, holidays: dateHolidays } = getDateItems(date);
    const counts = new Map<string, number>();
    if (dateDdays.length) counts.set('디데이', dateDdays.length);
    for (const holiday of dateHolidays) {
      const label = getHolidayLabel(holiday);
      counts.set(label, (counts.get(label) ?? 0) + 1);
    }
    const accessibleName = [
      `${formatCalendarDate(date)} ${weekday}요일`,
      ...Array.from(counts, ([label, count]) => `${label} ${count}개`),
    ].join(', ');

    return (
      <button
        type="button"
        className="calendar-day"
        aria-label={accessibleName}
        aria-pressed={isSameDate(date, selectedDate)}
        aria-current={isSameDate(date, today) ? 'date' : undefined}
        onClick={() => onSelectDate(date)}
      >
        <span>{date.day}</span>
        {counts.size > 0 ? (
          <span className="calendar-day-labels" aria-hidden="true">
            {Array.from(counts.keys(), (label) => <span key={label}>{label}</span>)}
          </span>
        ) : null}
      </button>
    );
  }

  function moveMonth(offset: number) {
    onSelectDate({ ...shiftMonth(selectedDate, offset), day: 1 });
  }

  return (
    <>
      <section aria-labelledby="calendar-month">
        <div className="calendar-toolbar">
          <h2 id="calendar-month">{selectedDate.year}년 {selectedDate.month}월</h2>
          <div className="calendar-controls">
            <button type="button" aria-label="이전 달" onClick={() => moveMonth(-1)}>
              <span aria-hidden="true">‹</span>
            </button>
            <button type="button" onClick={() => onSelectDate(getSeoulToday())}>오늘</button>
            <button type="button" aria-label="다음 달" onClick={() => moveMonth(1)}>
              <span aria-hidden="true">›</span>
            </button>
          </div>
        </div>
        {import.meta.env.DEV ? <p className="calendar-example-note">개발용 예시 일정</p> : null}
        <table className="calendar-table" aria-labelledby="calendar-month">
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
                    {date ? renderDay(date, weekdays[weekdayIndex]) : null}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </section>
      <CalendarAgenda
        date={selectedDate}
        today={today}
        {...getDateItems(selectedDate)}
        actions={ddayAction}
        onNavigate={onNavigate}
      />
    </>
  );
}
