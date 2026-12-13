import type { ReactNode } from 'react';

import { formatCalendarDate, getMonthCells, getSeoulToday, shiftMonth, type CalendarDate } from './calendar-date';

const weekdays = ['일', '월', '화', '수', '목', '금', '토'];

function isSameDate(first: CalendarDate, second: CalendarDate): boolean {
  return first.year === second.year && first.month === second.month && first.day === second.day;
}

type MonthCalendarProps = {
  selectedDate: CalendarDate;
  onSelectDate: (date: CalendarDate) => void;
  ddayAction: ReactNode;
};

export function MonthCalendar({ selectedDate, onSelectDate, ddayAction }: MonthCalendarProps) {
  const today = getSeoulToday();
  const cells = getMonthCells(selectedDate);
  const weeks = Array.from({ length: cells.length / 7 }, (_, week) => cells.slice(week * 7, (week + 1) * 7));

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
                    {date ? (
                      <button
                        type="button"
                        className="calendar-day"
                        aria-label={`${formatCalendarDate(date)} ${weekdays[weekdayIndex]}요일`}
                        aria-pressed={isSameDate(date, selectedDate)}
                        aria-current={isSameDate(date, today) ? 'date' : undefined}
                        onClick={() => onSelectDate(date)}
                      >
                        {date.day}
                      </button>
                    ) : null}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </section>
      <section className="calendar-agenda" aria-labelledby="agenda-date">
        <h2 id="agenda-date" aria-live="polite" aria-atomic="true">{formatCalendarDate(selectedDate)} 일정</h2>
        {ddayAction}
      </section>
    </>
  );
}
