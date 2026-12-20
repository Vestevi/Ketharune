import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AlertTriangle, HelpCircle, PencilLine } from 'lucide-react';
import { useStore } from '../store/useStore';
import { t, translate } from '../i18n';
import { setDialogListener, type DialogRequest } from '../utils/dialog';

export function DialogHost() {
  const lang = useStore((s) => s.language);
  const [request, setRequest] = useState<DialogRequest | null>(null);
  const [value, setValue] = useState('');
  const queueRef = useRef<DialogRequest[]>([]);
  const activeRef = useRef<DialogRequest | null>(null);

  const showNext = useCallback(() => {
    const next = queueRef.current.shift() ?? null;
    activeRef.current = next;
    setValue(next?.defaultValue ?? '');
    setRequest(next);
  }, []);

  const close = useCallback((result: unknown) => {
    const current = activeRef.current;
    if (!current) return;
    current.resolve(result);
    showNext();
  }, [showNext]);

  useEffect(() => {
    setDialogListener((next) => {
      if (!activeRef.current) {
        activeRef.current = next;
        setValue(next.defaultValue ?? '');
        setRequest(next);
      } else {
        queueRef.current.push(next);
      }
    });
    return () => setDialogListener(null);
  }, []);

  useEffect(() => {
    if (!request) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        close(request.kind === 'confirm' ? false : request.kind === 'prompt' ? null : undefined);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [request, close]);

  if (!request) return null;

  const message = translate(lang, request.message);
  const title = request.title ? translate(lang, request.title) : '';
  const confirmLabel = request.confirmLabel
    ? translate(lang, request.confirmLabel)
    : request.danger
      ? t(lang, 'Подтвердить')
      : t(lang, 'Готово');
  const cancelLabel = t(lang, 'Отмена');
  const okLabel = t(lang, 'Понятно');
  const placeholder = t(lang, 'Введите значение');
  const Icon = request.kind === 'confirm' ? AlertTriangle : request.kind === 'prompt' ? PencilLine : HelpCircle;

  return createPortal(
    <div
      className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/50 p-4"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && request.kind !== 'prompt') {
          close(request.kind === 'confirm' ? false : undefined);
        }
      }}
    >
      <div className="w-full max-w-md rounded-xl border border-border-light dark:border-dark-border bg-paper dark:bg-dark-bg p-5 shadow-2xl">
        <div className="flex items-start gap-3">
          <div className="mt-0.5 flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-full bg-accent/15 text-accent dark:text-dark-accent">
            <Icon className="h-5 w-5" />
          </div>
          <div className="min-w-0 flex-1">
            {title && <div className="text-base font-semibold text-ink dark:text-dark-text">{title}</div>}
            <div className="mt-1 whitespace-pre-wrap text-sm text-ink-secondary dark:text-dark-text-secondary">{message}</div>
            {request.kind === 'prompt' && (
              <input
                autoFocus
                value={value}
                onChange={(event) => setValue(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') close(value);
                }}
                placeholder={placeholder}
                className="input mt-3 w-full text-sm"
              />
            )}
          </div>
        </div>
        <div className="mt-5 flex justify-end gap-2">
          {request.kind !== 'alert' && (
            <button
              onClick={() => close(request.kind === 'confirm' ? false : null)}
              className="btn btn-secondary text-sm"
            >
              {cancelLabel}
            </button>
          )}
          <button
            autoFocus={request.kind === 'alert'}
            onClick={() => close(request.kind === 'confirm' ? true : request.kind === 'prompt' ? value : undefined)}
            className={`btn text-sm ${request.danger ? 'bg-red-600 text-white hover:bg-red-700' : 'btn-primary'}`}
          >
            {request.kind === 'alert' ? okLabel : confirmLabel}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}