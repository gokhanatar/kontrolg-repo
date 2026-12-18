export const WHATS_NEW_VERSION = '1.1';

export const ITEMS = [{ id: 'dark' }, { id: 'sync' }];

export function show(dialog: HTMLDialogElement): void {
  dialog.style.color = 'var(--wn-accent)';
  dialog.showModal();
}
