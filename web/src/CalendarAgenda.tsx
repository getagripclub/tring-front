import type { MouseEventHandler, ReactNode } from 'react';

import { formatCalendarDate, type CalendarDate } from './calendar-date';
import { getHolidayLabel, type CalendarHoliday } from './calendar-holidays';
import { ChevronRight, DdayIcon } from './components/icons';
import { formatDdayLabel, getDdayDetailPath, type Dday } from './dday';

type CalendarAgendaProps = {
  savedId?: string;
  date: CalendarDate;
  today: CalendarDate;
  ddays: readonly Dday[];
  holidays: readonly CalendarHoliday[];
  status: ReactNode;
  onNavigate: MouseEventHandler<HTMLAnchorElement>;
};

export function CalendarAgenda({ date, today, ddays, holidays, status, onNavigate, savedId }: CalendarAgendaProps) {
  return (
    <section className="calendar-agenda" aria-labelledby="agenda-date">
      <h2 id="agenda-date" aria-live="polite" aria-atomic="true">{formatCalendarDate(date)} 일정</h2>
      {status ?? (ddays.length || holidays.length ? (
        <ul className="calendar-agenda-list">
          {ddays.map((dday) => (
            <li key={dday.id}>
              <a className="calendar-agenda-item" data-saved={savedId === dday.id} href={getDdayDetailPath(dday.id)} onClick={onNavigate}>
                <DdayIcon width={20} height={20} aria-hidden="true" />
                <span>{dday.name}</span>
                <strong>
                  {formatDdayLabel(dday.date, today)}
                  <ChevronRight size={16} aria-hidden="true" />
                </strong>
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
      ))}
    </section>
  );
}
