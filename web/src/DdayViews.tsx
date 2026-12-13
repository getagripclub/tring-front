import type { MouseEventHandler } from 'react';

import { formatCalendarDate, formatIsoCalendarDate, type CalendarDate } from './calendar-date';
import { formatDdayLabel, getDdayDetailPath, type Dday } from './dday';

type DdayListProps = {
  entries: readonly Dday[];
  today: CalendarDate;
  entryPath: string;
  onNavigate: MouseEventHandler<HTMLAnchorElement>;
};

function DdayDate({ date, today }: { date: CalendarDate; today: CalendarDate }) {
  return (
    <>
      <time dateTime={formatIsoCalendarDate(date)}>{formatCalendarDate(date)}</time>
      <span className="dday-card-label">{formatDdayLabel(date, today)}</span>
    </>
  );
}

export function DdayList({ entries, today, entryPath, onNavigate }: DdayListProps) {
  return (
    <>
      {entries.length > 0 ? (
        <ul className="dday-list">
          {entries.map((entry) => (
            <li key={entry.id}>
              <a className="dday-card" href={getDdayDetailPath(entry.id)} onClick={onNavigate}>
                <span className="dday-card-name">{entry.name}</span>
                <DdayDate date={entry.date} today={today} />
              </a>
            </li>
          ))}
        </ul>
      ) : (
        <p>등록된 디데이가 없습니다.</p>
      )}
      <a href={entryPath} onClick={onNavigate}>디데이 추가</a>
    </>
  );
}

export function DdayDetail({ entry, today }: { entry: Dday; today: CalendarDate }) {
  return (
    <div className="dday-card">
      <DdayDate date={entry.date} today={today} />
    </div>
  );
}
