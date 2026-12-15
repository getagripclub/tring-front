import { useInfiniteQuery } from '@tanstack/react-query';
import type { MouseEventHandler } from 'react';

import { collectDdays, ddayListQuery } from './api';
import TreeRings from './assets/illustrations/tree-rings.svg?react';
import { formatCalendarDate, formatIsoCalendarDate, getSeoulToday, type CalendarDate } from './calendar-date';
import { formatDdayLabel, getDdayDetailPath, type Dday } from './dday';
import { dataEnabled } from './mode';

export function DdayRetry({ message, retry }: { message: string; retry: () => void }) {
  return (
    <div className="dday-notice">
      <p role="alert">{message}</p>
      <button type="button" className="action action-primary" onClick={retry}>다시 시도</button>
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
        <button type="button" className="action dday-more" disabled={list.isFetching} onClick={loadMore}>
          {list.isFetchingNextPage ? '불러오는 중…' : '더보기'}
        </button>
      ) : null}
    </>
  );
}

export function DdayDetail({ entry, today }: { entry: Dday; today: CalendarDate }) {
  const label = formatDdayLabel(entry.date, today);
  return (
    <div className="dday-countdown">
      <div className={label.length > 7 ? 'dday-rings dday-stacked' : 'dday-rings'} data-length={label.length}>
        <TreeRings aria-hidden="true" />
        <strong>{label}</strong>
      </div>
      <p>기준일 <DdayDate date={entry.date} /></p>
    </div>
  );
}
