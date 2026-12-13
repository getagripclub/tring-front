import type { MouseEventHandler, ReactNode } from 'react';

import { formatCalendarDate, type CalendarDate } from './calendar-date';
import { getHolidayLabel, type CalendarHoliday } from './calendar-holidays';
import { formatDdayLabel, getDdayDetailPath, type Dday } from './dday';

type CalendarAgendaProps = {
  date: CalendarDate;
  today: CalendarDate;
  ddays: readonly Dday[];
  holidays: readonly CalendarHoliday[];
  actions: ReactNode;
  onNavigate: MouseEventHandler<HTMLAnchorElement>;
};

export function CalendarAgenda({ date, today, ddays, holidays, actions, onNavigate }: CalendarAgendaProps) {
  return (
    <section className="calendar-agenda" aria-labelledby="agenda-date">
      <div className="calendar-agenda-header">
        <h2 id="agenda-date" aria-live="polite" aria-atomic="true">{formatCalendarDate(date)} 일정</h2>
        {actions}
      </div>
      {ddays.length || holidays.length ? (
        <ul className="calendar-agenda-list">
          {ddays.map((dday) => (
            <li key={dday.id}>
              <a className="calendar-agenda-item" href={getDdayDetailPath(dday.id)} onClick={onNavigate}>
                <span>{dday.name}</span>
                <span>{formatDdayLabel(dday.date, today)}</span>
              </a>
            </li>
          ))}
          {holidays.map((holiday) => (
            <li key={`${holiday.kind}-${holiday.name}`}>
              <div className="calendar-agenda-item">
                <span>{holiday.name}</span>
                <span className="calendar-agenda-kind">{getHolidayLabel(holiday)}</span>
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <p className="calendar-agenda-empty">선택한 날짜에 일정이 없습니다.</p>
      )}
    </section>
  );
}
