import { useLayoutEffect, useRef, useState } from 'react';

import { firstCalendarYear, lastCalendarYear, type CalendarMonth } from './calendar-date';
import { ChevronDown, ChevronLeft, ChevronRight } from './components/icons';

const years = Array.from({ length: lastCalendarYear - firstCalendarYear + 1 }, (_, index) => firstCalendarYear + index);

type MonthPickerProps = {
  initialMonth: CalendarMonth;
  onConfirm: (month: CalendarMonth) => void;
  onDismiss: () => void;
};

export function MonthPicker({ initialMonth, onConfirm, onDismiss }: MonthPickerProps) {
  const [year, setYear] = useState(initialMonth.year);
  const [month, setMonth] = useState(initialMonth.month);
  const dialog = useRef<HTMLDialogElement>(null);

  useLayoutEffect(() => {
    const element = dialog.current!;
    element.showModal();
    return () => element.close();
  }, []);

  return (
    <dialog
      ref={dialog}
      className="month-picker"
      aria-labelledby="month-picker-title"
      onCancel={(event) => {
        event.preventDefault();
        onDismiss();
      }}
    >
      <h2 id="month-picker-title">연도와 월 선택</h2>
      <div className="month-picker-year">
        <button type="button" aria-label="이전 연도" disabled={year === firstCalendarYear} onClick={() => setYear(year - 1)}>
          <ChevronLeft aria-hidden="true" />
        </button>
        <label>
          <select aria-label="연도" value={year} onChange={(event) => setYear(Number(event.target.value))}>
            {years.map((value) => <option key={value} value={value}>{value}년</option>)}
          </select>
          <ChevronDown size={18} aria-hidden="true" />
        </label>
        <button type="button" aria-label="다음 연도" disabled={year === lastCalendarYear} onClick={() => setYear(year + 1)}>
          <ChevronRight aria-hidden="true" />
        </button>
      </div>
      <div className="month-picker-months" role="group" aria-label="월">
        {Array.from({ length: 12 }, (_, index) => (
          <button key={index} type="button" aria-pressed={month === index + 1} onClick={() => setMonth(index + 1)}>
            {index + 1}월
          </button>
        ))}
      </div>
      <div className="month-picker-actions">
        <button type="button" className="action" onClick={onDismiss}>취소</button>
        <button type="button" className="action action-primary" onClick={() => onConfirm({ year, month })}>확인</button>
      </div>
    </dialog>
  );
}
