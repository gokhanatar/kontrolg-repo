export const WHATS_NEW_VERSION = '1.2';

export const ITEMS = [{ id: 'dark' }, { id: 'sync' }];

const SEEN_KEY = 'lastSeenVersion';

export function shouldShow(firstInstall: boolean, stored: string | null): boolean {
  if (firstInstall) {
    markSeen();
    return false;
  }
  return stored !== WHATS_NEW_VERSION;
}

export function markSeen(): void {
  localStorage.setItem(SEEN_KEY, WHATS_NEW_VERSION);
}

export function show(dialog: HTMLDialogElement): void {
  dialog.style.color = 'var(--brand)';
  if ('showModal' in dialog) dialog.showModal();
  else dialog.setAttribute('open', '');
}
