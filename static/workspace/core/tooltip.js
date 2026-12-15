// Single tooltip layer. Uses text nodes; no untrusted HTML and no native title overlap.
const tip = document.createElement('div');
tip.className = 'outline-tip';
tip.id = 'outline-tooltip';
tip.role = 'tooltip';
tip.hidden = true;
document.body.append(tip);
let active = null,
  wait,
  hideTimer,
  oldDescription,
  oldTitle;
function closePopover() {
  if (tip.hidePopover && tip.matches(':popover-open'))
    try {
      tip.hidePopover();
    } catch {}
  tip.hidden = true;
}
function hide() {
  clearTimeout(wait);
  clearTimeout(hideTimer);
  if (active) {
    if (oldTitle !== null) active.setAttribute('title', oldTitle);
    if (oldDescription === null) active.removeAttribute('aria-describedby');
    else active.setAttribute('aria-describedby', oldDescription);
  }
  active = null;
  tip.dataset.visible = 'false';
  hideTimer = setTimeout(closePopover, 150);
}
function show(el) {
  if (!el || el === active || el.disabled) return;
  hide();
  clearTimeout(hideTimer);
  closePopover();
  const label =
    el.dataset.tip ||
    el.getAttribute('aria-label') ||
    el.getAttribute('title') ||
    el.querySelector('.row-body strong')?.textContent ||
    el.textContent.trim();
  if (!label) return;
  active = el;
  oldTitle = el.getAttribute('title');
  oldDescription = el.getAttribute('aria-describedby');
  el.removeAttribute('title');
  wait = setTimeout(() => {
    if (!el.isConnected || active !== el || !el.getClientRects().length) {
      hide();
      return;
    }
    tip.replaceChildren(
      document.createTextNode(label.length > 120 ? label.slice(0, 119) + '…' : label),
    );
    if (el.dataset.shortcut) {
      const k = document.createElement('kbd');
      k.textContent = el.dataset.shortcut;
      tip.append(k);
    }
    tip.hidden = false;
    if (typeof tip.showPopover === 'function') {
      tip.setAttribute('popover', 'manual');
      try {
        tip.showPopover();
      } catch {
        tip.removeAttribute('popover');
      }
    }
    el.setAttribute('aria-describedby', [oldDescription, tip.id].filter(Boolean).join(' '));
    const r = el.getBoundingClientRect(),
      b = tip.getBoundingClientRect();
    tip.style.left =
      Math.max(8, Math.min(innerWidth - b.width - 8, r.left + (r.width - b.width) / 2)) + 'px';
    tip.style.top =
      Math.max(
        8,
        Math.min(
          innerHeight - b.height - 8,
          r.top > b.height + 12 ? r.top - b.height - 6 : r.bottom + 6,
        ),
      ) + 'px';
    requestAnimationFrame(() => {
      if (active === el) tip.dataset.visible = 'true';
    });
  }, 350);
}
const target = (e) =>
  e.target instanceof Element
    ? e.target.closest('button,summary,[role=button],a[aria-label]')
    : null;
document.addEventListener('pointerover', (e) => {
  if (e.pointerType === 'mouse') show(target(e));
});
document.addEventListener('pointerout', (e) => {
  if (active && !active.contains(e.relatedTarget)) hide();
});
document.addEventListener('focusin', (e) => {
  const el = target(e);
  if (el?.matches(':focus-visible')) show(el);
});
document.addEventListener('focusout', hide);
document.addEventListener('click', hide);
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') hide();
});
window.addEventListener('resize', hide);
window.addEventListener('scroll', hide, true);
