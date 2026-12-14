import { useInfiniteQuery } from '@tanstack/react-query';
import type { MouseEventHandler } from 'react';

import { collectDdays, ddayListQuery } from './api';
import { formatCalendarDate, formatIsoCalendarDate, getSeoulToday, type CalendarDate } from './calendar-date';
import { formatDdayLabel, getDdayDetailPath, type Dday } from './dday';
import { dataEnabled } from './mode';

export function DdayRetry({ message, retry }: { message: string; retry: () => void }) {
  return (
    <div className="dday-notice">
      <p role="alert">{message}</p>
      <button type="button" onClick={retry}>다시 시도</button>
    </div>
  );
}

function DdayDate({ date }: { date: CalendarDate }) {
  return <time dateTime={formatIsoCalendarDate(date)}>{formatCalendarDate(date)}</time>;
}

export function DdayList({ onNavigate, savedId }: { onNavigate: MouseEventHandler<HTMLAnchorElement>; savedId?: string }) {
  const list = useInfiniteQuery({ ...ddayListQuery(), enabled: dataEnabled, select: collectDdays });
  const today = getSeoulToday();

  if (dataEnabled && list.isPending) {
    return <p className="dday-notice" role="status">디데이 목록을 불러오는 중입니다.</p>;
  }
  if (list.isError && !list.data?.length) {
    return <DdayRetry message="목록을 불러오지 못했습니다." retry={() => list.refetch()} />;
  }
  if (!list.data?.length) {
    return <p className="dday-notice" role="status">등록된 디데이가 없습니다.</p>;
  }

  function loadMore() {
    void list.fetchNextPage({ cancelRefetch: false });
  }

  return (
    <>
      <ul className="dday-list">
        {list.data.map(({ id, name, date }) => (
          <li key={id}>
            <a className="dday-card" data-saved={savedId === id} href={getDdayDetailPath(id)} onClick={onNavigate}>
              <span className="dday-card-info">
                <span className="dday-card-name">{name}</span>
                <DdayDate date={date} />
              </span>
              <span className="dday-card-label">{formatDdayLabel(date, today)}</span>
            </a>
          </li>
        ))}
      </ul>
      {list.isError ? (
        <DdayRetry
          message={list.isFetchNextPageError ? '다음 목록을 불러오지 못했습니다.' : '목록을 새로 불러오지 못했습니다.'}
          retry={list.isFetchNextPageError ? loadMore : () => list.refetch()}
        />
      ) : list.hasNextPage ? (
        <button type="button" className="dday-more" disabled={list.isFetching} onClick={loadMore}>
          {list.isFetchingNextPage ? '불러오는 중…' : '더보기'}
        </button>
      ) : null}
    </>
  );
}

export function DdayDetail({ entry, today }: { entry: Dday; today: CalendarDate }) {
  return (
    <div className="dday-countdown">
      <div className="dday-orbit">
        <svg aria-hidden="true" viewBox="0 0 260 260" fill="none">
          <circle cx="130" cy="130" r="119" stroke="currentColor" opacity=".28" strokeDasharray="3 5" />
          <circle cx="130" cy="130" r="104" stroke="currentColor" opacity=".14" />
          <circle cx="224" cy="57" r="7" fill="currentColor" />
          <circle cx="50" cy="218" r="5" fill="#e29a64" />
          <path d="M42 31Q43 47 59 48Q43 49 42 65Q41 49 25 48Q41 47 42 31" fill="currentColor" />
          <path d="M215 193Q216 206 229 207Q216 208 215 221Q214 208 201 207Q214 206 215 193" fill="#b599e8" />
        </svg>
        <strong>{formatDdayLabel(entry.date, today)}</strong>
      </div>
      <p>기준일 <DdayDate date={entry.date} /></p>
    </div>
  );
}
