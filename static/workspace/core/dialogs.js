// Native dialogs retain their focus trap, Escape behavior and return focus.
// An outside drag started in a field (text selection) is not a dismissal.
const drafts = new WeakMap();
function snapshot(form) {
  return JSON.stringify([...new FormData(form)]);
}
function dismiss(dialog) {
  if (dialog.getAttribute('aria-busy') === 'true') return;
  const form = dialog.querySelector('#modal-form');
  const previous = drafts.get(dialog);
  if (form && previous && snapshot(form) !== previous.data && !confirm(previous.message)) return;
  dialog.close();
}
export function initDialogs() {
  for (const dialog of document.querySelectorAll('dialog')) {
    const outside = (e) => {
      if (e.target !== dialog) return false;
      const r = dialog.getBoundingClientRect();
      return (
        e.clientX < r.left || e.clientX >= r.right || e.clientY < r.top || e.clientY >= r.bottom
      );
    };
    let start = null;
    dialog.addEventListener('pointerdown', (e) => {
      start = e.isPrimary && e.button === 0 && outside(e) ? e.pointerId : null;
    });
    dialog.addEventListener('pointercancel', () => {
      start = null;
    });
    dialog.addEventListener('click', (e) => {
      const backdrop =
        start !== null && (e.pointerId == null || e.pointerId === start) && outside(e);
      start = null;
      if (backdrop || e.target.closest('[data-close]')) dismiss(dialog);
    });
    dialog.addEventListener('cancel', (e) => {
      e.preventDefault();
      dismiss(dialog);
    });
    dialog.addEventListener('close', () => {
      if (!dialog.open) drafts.delete(dialog);
      start = null;
      if (document.activeElement === document.body && !document.querySelector('dialog[open]')) {
        const target = [
          ...document.querySelectorAll('#note-title,.tool-heading button,main[tabindex],#new-note'),
        ].find((el) => el.getClientRects().length);
        target?.focus({ preventScroll: true });
      }
    });
  }
}

export function showDialog(dialog) {
  if (!dialog.open) {
    dialog.showModal();
    dialog.scrollTop = 0;
  }
}
export function bindForm(dialog, form, message) {
  drafts.set(dialog, { data: snapshot(form), message });
  return () => dismiss(dialog);
}
