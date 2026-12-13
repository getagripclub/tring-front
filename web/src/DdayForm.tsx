import { useEffect, useRef, useState, type SubmitEvent } from 'react';

import { formatCalendarDate, getSeoulToday, type CalendarDate } from './calendar-date';
import { formatDdayLabel, parseDdayDate } from './dday';

type Field = 'title' | 'date';
type Errors = Partial<Record<Field, string>>;
type Preview = { title: string; date: CalendarDate; label: string };

const maxTitleLength = 100;
const invalidDateError = '유효한 기준일을 입력해 주세요.';

function getTitleError(title: string): string | undefined {
  if (!title) return '제목을 입력해 주세요.';
  if (title.length > maxTitleLength) return `제목은 ${maxTitleLength}자 이하로 입력해 주세요.`;
}

function formatInputDate({ year, month, day }: CalendarDate): string {
  return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

export function DdayForm({ initialDate }: { initialDate: CalendarDate }) {
  const titleInput = useRef<HTMLInputElement>(null);
  const dateInput = useRef<HTMLInputElement>(null);
  const fieldToFocus = useRef<Field | null>(null);
  const [errors, setErrors] = useState<Errors>({});
  const [preview, setPreview] = useState<Preview | null>(null);

  useEffect(() => {
    if (fieldToFocus.current === 'title') titleInput.current?.focus();
    if (fieldToFocus.current === 'date') dateInput.current?.focus();
    fieldToFocus.current = null;
  }, [errors]);

  function handleEdit(field: Field, error: string | undefined) {
    setPreview(null);
    setErrors((current) => current[field] && current[field] !== error ? { ...current, [field]: error } : current);
  }

  function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const title = titleInput.current?.value.trim() ?? '';
    const titleError = getTitleError(title);
    const date = parseDdayDate(dateInput.current?.value ?? '');

    if (titleError || !date) {
      fieldToFocus.current = titleError ? 'title' : 'date';
      setErrors({
        title: titleError,
        date: date ? undefined : invalidDateError,
      });
      setPreview(null);
      return;
    }

    setErrors({});
    setPreview({ title, date, label: formatDdayLabel(date, getSeoulToday()) });
  }

  return (
    <>
      <form className="dday-form" aria-labelledby="day-entry-heading" noValidate onSubmit={handleSubmit}>
        <div className="dday-field">
          <label htmlFor="dday-title">제목 <span aria-hidden="true">*</span></label>
          <input
            id="dday-title"
            name="title"
            ref={titleInput}
            type="text"
            required
            aria-invalid={Boolean(errors.title)}
            aria-describedby={errors.title ? 'dday-title-error' : undefined}
            onChange={({ currentTarget }) => handleEdit('title', getTitleError(currentTarget.value.trim()))}
          />
          {errors.title ? <p id="dday-title-error" className="dday-error">{errors.title}</p> : null}
        </div>
        <div className="dday-field">
          <label htmlFor="dday-date">기준일 <span aria-hidden="true">*</span></label>
          <input
            id="dday-date"
            name="date"
            ref={dateInput}
            type="date"
            min="0001-01-01"
            max="9999-12-31"
            required
            defaultValue={formatInputDate(initialDate)}
            aria-invalid={Boolean(errors.date)}
            aria-describedby={errors.date ? 'dday-date-error' : undefined}
            onChange={({ currentTarget }) => handleEdit('date', parseDdayDate(currentTarget.value) ? undefined : invalidDateError)}
          />
          {errors.date ? <p id="dday-date-error" className="dday-error">{errors.date}</p> : null}
        </div>
        <button type="submit" className="dday-submit">미리보기</button>
      </form>
      <div role="status" aria-atomic="true">
        {preview ? (
          <section className="dday-preview" aria-labelledby="dday-preview-heading">
            <h2 id="dday-preview-heading">미리보기</h2>
            <p>{preview.title}</p>
            <time dateTime={formatInputDate(preview.date)}>{formatCalendarDate(preview.date)}</time>
            <p className="dday-label">{preview.label}</p>
          </section>
        ) : null}
      </div>
    </>
  );
}
