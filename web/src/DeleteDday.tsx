import { useIsMutating, useMutation } from '@tanstack/react-query';
import { useRef, type RefObject } from 'react';

import { ApiError, deleteDdayMutation } from './api';
import { Trash2 } from './components/icons';
import type { Dday } from './dday';

type DeleteDdayProps = {
  entry: Dday;
  dialog: RefObject<HTMLDialogElement | null>;
  onDeleted: () => void;
};

export function DeleteDday({ entry, dialog, onDeleted }: DeleteDdayProps) {
  const trigger = useRef<HTMLButtonElement>(null);
  const submitting = useRef(false);
  const options = deleteDdayMutation(entry);
  const remove = useMutation(options);
  const deleting = useIsMutating({ mutationKey: options.mutationKey }) > 0;
  const saving = useIsMutating({ mutationKey: ['ddays', 'save', entry.id] }) > 0;
  const missing = remove.error instanceof ApiError && remove.error.status === 404;

  function confirm() {
    if (submitting.current || deleting || saving) return;
    submitting.current = true;
    remove.mutate(undefined, {
      onSuccess: onDeleted,
      onError: () => { submitting.current = false; },
    });
  }

  return (
    <>
      <button
        type="button"
        className="action dday-delete"
        ref={trigger}
        aria-haspopup="dialog"
        disabled={saving || deleting}
        onClick={() => {
          remove.reset();
          dialog.current?.showModal();
        }}
      >
        <Trash2 size={20} aria-hidden="true" />
        삭제
      </button>
      <dialog
        className="delete-dialog"
        ref={dialog}
        aria-labelledby="delete-heading"
        aria-describedby="delete-description"
        aria-busy={deleting}
        onCancel={(event) => { if (submitting.current) event.preventDefault(); }}
        onClose={() => trigger.current?.focus({ preventScroll: true })}
      >
        <div className="delete-message">
          <h2 id="delete-heading">디데이를 삭제할까요?</h2>
          <p id="delete-description"><strong>{entry.name}</strong>삭제한 디데이는 복구할 수 없습니다.</p>
        </div>
        {remove.isError ? (
          <p className="dday-error" role="alert">
            {missing ? '삭제할 디데이를 찾을 수 없습니다.' : '삭제하지 못했습니다. 다시 시도해 주세요.'}
          </p>
        ) : null}
        <div className="delete-actions">
          <button type="button" className="action" disabled={deleting} onClick={() => dialog.current?.close()}>취소</button>
          <button type="button" className="action action-danger" disabled={deleting || missing} onClick={confirm}>
            {deleting ? '삭제 중…' : remove.isError && !missing ? '다시 시도' : '삭제하기'}
          </button>
        </div>
      </dialog>
    </>
  );
}
