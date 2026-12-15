import { useIsMutating, useMutation } from '@tanstack/react-query';
import { useEffect, useRef, useState, type SubmitEvent } from 'react';

import { ApiError, saveDdayMutation, toDday } from './api';
import { formatCalendarDate, formatIsoCalendarDate, getSeoulToday, type CalendarDate } from './calendar-date';
import { formatDdayLabel, getDdayDateError, getDdayNameError, maxDdayNameLength, parseDdayDate, type Dday } from './dday';
import { dataEnabled } from './mode';

type Field = 'title' | 'date';
type Errors = Partial<Record<Field, string>>;
type Preview = { title: string; date: CalendarDate };
type DdayFormProps = { existing?: Dday; initialDate: CalendarDate; onSaved: (entry: Dday) => void };

export function DdayForm({ existing, initialDate, onSaved }: DdayFormProps) {
  const titleInput = useRef<HTMLInputElement>(null);
  const dateInput = useRef<HTMLInputElement>(null);
  const failure = useRef<HTMLParagraphElement>(null);
  const fieldToFocus = useRef<Field | null>(null);
  const saving = useRef(false);
  const [editedTitle, setTitle] = useState<string>();
  const [editedDate, setDate] = useState<string>();
  const title = editedTitle ?? existing?.name ?? '';
  const dateValue = editedDate ?? formatIsoCalendarDate(initialDate);
  const [errors, setErrors] = useState<Errors>({});
  const dateError = editedDate === undefined ? getDdayDateError(initialDate) : errors.date;
  const [preview, setPreview] = useState<Preview | null>(null);
  const options = dataEnabled ? saveDdayMutation(existing) : undefined;
  const save = useMutation(options ?? {});
  const pending = useIsMutating({ mutationKey: options?.mutationKey }) > 0;
  const missing = Boolean(existing) && save.error instanceof ApiError && save.error.status === 404;

  useEffect(() => {
    if (save.isError) failure.current?.scrollIntoView({ block: 'nearest' });
  }, [save.isError]);

  useEffect(() => {
    if (fieldToFocus.current === 'title') titleInput.current?.focus();
    if (fieldToFocus.current === 'date') dateInput.current?.focus();
    fieldToFocus.current = null;
  }, [errors]);

  function handleEdit(field: Field, error: string | undefined) {
    if (save.isError) save.reset();
    setPreview(null);
    setErrors((current) => current[field] && current[field] !== error ? { ...current, [field]: error } : current);
  }

  function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving.current || pending) return;

    const name = title.trim();
    const date = parseDdayDate(dateValue);
    const titleError = getDdayNameError(name);
    const dateError = getDdayDateError(date);
    if (titleError || dateError || !date) {
      fieldToFocus.current = titleError ? 'title' : 'date';
      setErrors({ title: titleError, date: dateError });
      setPreview(null);
      return;
    }

    setErrors({});
    if (!dataEnabled || event.nativeEvent.submitter?.getAttribute('value') !== 'save') {
      setPreview({ title: name, date });
      return;
    }

    if (missing) return;
    saving.current = true;
    save.mutate({ name, date: formatIsoCalendarDate(date) }, {
      onSuccess: (saved) => onSaved(toDday(saved)),
      onError: () => { saving.current = false; },
    });
  }

  return (
    <form className="dday-form" aria-labelledby="day-entry-heading" autoComplete="off" noValidate onSubmit={handleSubmit}>
      <div className="dday-field">
        <div className="dday-field-header">
          <label htmlFor="dday-title">제목 <span aria-hidden="true">*</span></label>
          <span>{title.trim().length} / {maxDdayNameLength}</span>
        </div>
        <input
          id="dday-title"
          name="title"
          ref={titleInput}
          type="text"
          value={title}
          placeholder="기억하고 싶은 날을 적어 주세요"
          required
          readOnly={pending}
          aria-invalid={Boolean(errors.title)}
          aria-describedby={errors.title ? 'dday-title-error' : undefined}
          onChange={({ currentTarget }) => {
            setTitle(currentTarget.value);
            handleEdit('title', getDdayNameError(currentTarget.value));
          }}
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
          min="1900-01-01"
          max="2100-12-31"
          required
          readOnly={pending}
          value={dateValue}
          aria-invalid={Boolean(dateError)}
          aria-describedby={dateError ? 'dday-date-error' : undefined}
          onChange={({ currentTarget }) => {
            setDate(currentTarget.value);
            handleEdit('date', getDdayDateError(parseDdayDate(currentTarget.value)));
          }}
        />
        {dateError ? <p id="dday-date-error" className="dday-error">{dateError}</p> : null}
      </div>
      {preview ? (
        <div role="status" aria-atomic="true" className="dday-preview">
          <div>
            <h2>미리보기</h2>
            <p>{preview.title}</p>
            <time dateTime={formatIsoCalendarDate(preview.date)}>{formatCalendarDate(preview.date)}</time>
          </div>
          <strong>{formatDdayLabel(preview.date, getSeoulToday())}</strong>
        </div>
      ) : null}
      {save.isError ? (
        <p ref={failure} role="alert" className="dday-error">
          {missing ? '수정할 디데이를 찾을 수 없습니다.' : '저장 여부를 확인할 수 없습니다. 목록을 확인한 뒤 다시 시도해 주세요.'}
        </p>
      ) : null}
      <div className="dday-form-actions">
        <button type="submit" value="preview" className="action" disabled={pending}>미리보기</button>
        {dataEnabled ? (
          <button type="submit" value="save" className="action action-primary" aria-live="polite" disabled={pending || missing}>
            {pending ? '저장 중…' : save.isError && !missing ? '다시 시도' : '저장'}
          </button>
        ) : null}
      </div>
    </form>
  );
}
