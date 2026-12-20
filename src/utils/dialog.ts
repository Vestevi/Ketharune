export type DialogKind = 'alert' | 'confirm' | 'prompt';

export interface DialogRequest {
  kind: DialogKind;
  message: string;
  title?: string;
  defaultValue?: string;
  confirmLabel?: string;
  danger?: boolean;
  resolve: (value: any) => void;
}

let listener: ((request: DialogRequest) => void) | null = null;

export function setDialogListener(fn: ((request: DialogRequest) => void) | null): void {
  listener = fn;
}

function open(request: DialogRequest): void {
  if (listener) {
    listener(request);
    return;
  }
  if (request.kind === 'confirm') request.resolve(false);
  else if (request.kind === 'prompt') request.resolve(null);
  else request.resolve(undefined);
}

export function showAlert(message: string, title?: string): Promise<void> {
  return new Promise<void>((resolve) => open({ kind: 'alert', message, title, resolve }));
}

export function showConfirm(
  message: string,
  title?: string,
  options?: { confirmLabel?: string; danger?: boolean },
): Promise<boolean> {
  return new Promise<boolean>((resolve) =>
    open({ kind: 'confirm', message, title, confirmLabel: options?.confirmLabel, danger: options?.danger, resolve }),
  );
}

export function showPrompt(message: string, defaultValue?: string, title?: string): Promise<string | null> {
  return new Promise<string | null>((resolve) => open({ kind: 'prompt', message, defaultValue, title, resolve }));
}