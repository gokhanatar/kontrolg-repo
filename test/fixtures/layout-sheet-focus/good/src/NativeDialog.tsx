export function openNative(el: HTMLDialogElement) {
  el.showModal();
  el.addEventListener('cancel', () => el.close());
}

export const Native = () => <dialog role="dialog" onCancel={() => {}}>Hello</dialog>;
