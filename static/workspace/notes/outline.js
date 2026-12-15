import { headingTokens, renderMarkdown, localizeMarkdown } from './note-markdown.mjs';
import { t, icon } from '../core/shared.js';
const shell = document.getElementById('shell');
const editor = document.getElementById('editor-content');
const desktop = matchMedia('(min-width:761px)');
if (shell && editor) {
  const key = 'unp.library.open.v2';
  let manualOpen = true,
    temporary = null,
    lastSplit = false,
    lastWidth = 0;
  try {
    manualOpen = localStorage.getItem(key) !== 'false';
  } catch {}
  const library = shell.querySelector('.library');
  library.id ||= 'outline-library';
  const toggle = document.createElement('button');
  toggle.type = 'button';
  toggle.id = 'outline-library-toggle';
  toggle.className = 'icon';
  toggle.setAttribute('aria-controls', library.id);
  const label = document.createElement('span');
  label.className = 'toggle-label';
  toggle.append(icon('panel'), label);
  document.querySelector('.editor-top').prepend(toggle);
  const notes = document.getElementById('notes-screen');
  const focusButton = document.getElementById('write-mode');
  function focusWrite(active) {
    shell.dataset.focusWrite = String(active);
    focusButton.setAttribute('aria-pressed', String(active));
    focusButton.dataset.label = active ? 'exitWrite' : 'focusWrite';
    focusButton.setAttribute('aria-label', t(focusButton.dataset.label));
    focusButton.dataset.tip = t(focusButton.dataset.label);
    focusButton.replaceChildren(icon(active ? 'exitFocus' : 'focus'));
    chooseSplit(true);
  }
  focusButton.onclick = () => focusWrite(shell.dataset.focusWrite !== 'true');
  desktop.addEventListener('change', () => focusWrite(false));
  document.addEventListener('keydown', (e) => {
    if (
      e.key === 'Escape' &&
      !e.defaultPrevented &&
      !e.isComposing &&
      !notes.hidden &&
      shell.dataset.focusWrite === 'true' &&
      !document.querySelector('dialog[open],.md-more[open]')
    )
      focusWrite(false);
  });

  function sync() {
    const open = temporary ?? manualOpen;
    shell.dataset.libraryOpen = String(open);
    toggle.setAttribute('aria-expanded', String(open));
    toggle.setAttribute('aria-label', t(open ? 'libraryClose' : 'libraryOpen'));
    toggle.dataset.tip = t(open ? 'libraryClose' : 'libraryOpen');
    label.textContent = t('libraryLabel');
  }
  const writeMode = () => shell.dataset.focusWrite === 'true';
  const probe = document.createElement('div');
  probe.style.cssText =
    'position:absolute;width:var(--library-width);height:0;visibility:hidden;pointer-events:none;left:0';
  shell.append(probe);
  function chooseSplit(force = false) {
    const form = editor.querySelector('.note-edit-form');
    const split = form?.dataset.markdownMode === 'split';
    const width = notes.clientWidth;
    if (!width) return;
    if (split !== lastSplit || force || width !== lastWidth) {
      // Measure the column once, including when the library is collapsed.
      const reserve = writeMode() ? 0 : probe.getBoundingClientRect().width;
      const side = desktop.matches && width - reserve >= 755;
      shell.dataset.splitDirection = side ? 'side' : 'stack';
      if (split && !lastSplit) {
        temporary = side && manualOpen && width - reserve < 900 ? false : null;
        sync();
      }
    }
    if (!split && lastSplit) {
      temporary = null;
      sync();
    }
    lastWidth = width;
    lastSplit = split;
    const splitButton = form?.querySelector('[data-mode=split]');
    if (splitButton) {
      const side = shell.dataset.splitDirection === 'side';
      splitButton.textContent = split
        ? t(side ? 'splitSideShort' : 'splitStackShort')
        : t('mdSplit');
      splitButton.setAttribute('aria-label', t(side ? 'splitSide' : 'splitStack'));
      splitButton.dataset.tip = t(side ? 'splitSide' : 'splitStack');
    }
  }
  toggle.addEventListener('click', () => {
    const open = shell.dataset.libraryOpen !== 'true';
    manualOpen = open;
    temporary = null;
    try {
      localStorage.setItem(key, String(open));
    } catch {}
    sync();
    if (!open && library.contains(document.activeElement)) toggle.focus();
  });
  sync();
  document.addEventListener(
    'keydown',
    (e) => {
      if (
        e.key === '/' &&
        !e.ctrlKey &&
        !e.metaKey &&
        !e.altKey &&
        e.target instanceof Element &&
        !e.target.closest('input,textarea,select,[contenteditable]') &&
        !document.querySelector('dialog[open]') &&
        !notes.hidden
      ) {
        if (desktop.matches) {
          if (writeMode()) focusWrite(false);
          if (shell.dataset.libraryOpen === 'false') {
            temporary = true;
            sync();
          }
        }
      }
    },
    true,
  );
  editor.addEventListener('unp:markdownmode', () => chooseSplit(true));
  window.addEventListener('resize', () => chooseSplit(true));
  new MutationObserver(() => {
    if (!notes.hidden) chooseSplit(true);
    else if (writeMode()) focusWrite(false);
  }).observe(notes, { attributes: true, attributeFilter: ['hidden'] });
  const toc = document.createElement('aside');
  toc.className = 'outline-toc';
  let lastBody, lastValue, lastLang;
  function update() {
    const body = editor.querySelector('textarea[name=content]');
    chooseSplit();
    if (!body) {
      toc.remove();
      lastBody = null;
      return;
    }
    if (toc.parentNode !== editor) editor.append(toc);
    const lang = document.documentElement.lang;
    if (lastBody === body && lastValue === body.value && lastLang === lang) return;
    lastBody = body;
    lastValue = body.value;
    lastLang = lang;
    const focused = document.activeElement?.dataset?.headingIndex;
    const title = document.createElement('h2');
    title.textContent = t('contents');
    toc.setAttribute('aria-label', t('contents'));
    toc.replaceChildren(title);
    let tokens;
    try {
      tokens = headingTokens(body.value);
    } catch {
      tokens = [];
    }
    toc.hidden = tokens.length === 0;
    for (const [idx, token] of tokens.entries()) {
      const b = document.createElement('button');
      b.type = 'button';
      b.dataset.headingIndex = String(idx);
      b.dataset.level = String(Math.min(3, token.depth));
      const parsed = document.createElement('div');
      try {
        renderMarkdown(token.raw, parsed);
      } catch {}
      b.textContent = parsed.textContent.trim() || token.text;
      b.addEventListener('click', () => {
        const preview = editor.querySelector('.note-md-preview:not([hidden])');
        const heading =
          preview && Array.from(preview.children).filter((x) => /^H[1-6]$/.test(x.tagName))[idx];
        if (heading) {
          heading.scrollIntoView({ block: 'center' });
          return;
        }
        if (body.hidden) return;
        const pos = Math.max(0, Math.min(body.value.length, token.sourceOffset ?? 0));
        body.focus();
        body.setSelectionRange(pos, pos);
        const mirror = document.createElement('div'),
          cs = getComputedStyle(body);
        for (const k of [
          'font',
          'lineHeight',
          'letterSpacing',
          'padding',
          'boxSizing',
          'whiteSpace',
          'overflowWrap',
          'wordBreak',
          'tabSize',
        ])
          mirror.style[k] = cs[k];
        Object.assign(mirror.style, {
          position: 'fixed',
          visibility: 'hidden',
          width: body.clientWidth + 'px',
          whiteSpace: 'pre-wrap',
          overflowWrap: 'break-word',
          height: 'auto',
        });
        mirror.textContent = body.value.slice(0, pos) + '\u200b';
        document.body.append(mirror);
        body.scrollTop = Math.max(0, mirror.offsetHeight - body.clientHeight / 3);
        mirror.remove();
        body.scrollIntoView({ block: 'nearest' });
      });
      toc.append(b);
    }
    if (focused !== undefined)
      toc.querySelector(`[data-heading-index="${focused}"]`)?.focus({ preventScroll: true });
  }
  let timer;
  const schedule = () => {
    clearTimeout(timer);
    timer = setTimeout(update, 100);
  };
  editor.addEventListener('input', schedule);
  new MutationObserver((records) => {
    if (records.some((r) => r.target === editor)) schedule();
  }).observe(editor, { childList: true });
  new MutationObserver(() => {
    sync();
    focusButton.dataset.tip = t(focusButton.dataset.label);
    localizeMarkdown(editor.querySelector('.note-edit-form'));
    chooseSplit();
    schedule();
  }).observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] });
  update();
}
// Mobile disclosure forwards to the original, guarded navigation/account actions.
const more = document.getElementById('mobile-more'),
  menu = document.getElementById('mobile-more-menu');
if (more && menu) {
  const close = (focus = false) => {
    menu.hidden = true;
    more.setAttribute('aria-expanded', 'false');
    if (focus && !desktop.matches) more.focus({ preventScroll: true });
  };
  more.addEventListener('click', () => {
    if (!menu.hidden) {
      close(true);
      return;
    }
    menu.hidden = false;
    more.setAttribute('aria-expanded', 'true');
    menu.querySelector('button')?.focus({ preventScroll: true });
  });
  menu.addEventListener('click', (e) => {
    const b = e.target.closest('[data-mobile-action]');
    if (!b) return;
    const id = b.dataset.mobileAction;
    close(true);
    const target =
      id === 'tools'
        ? document.querySelector('.app-nav [data-screen=tools]')
        : document.getElementById(id + '-open');
    target?.click();
  });
  document.addEventListener('pointerdown', (e) => {
    if (!menu.hidden && !menu.contains(e.target) && !more.contains(e.target)) close();
  });
  document.addEventListener('focusin', (e) => {
    if (!menu.hidden && !menu.contains(e.target) && !more.contains(e.target)) close();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !menu.hidden) {
      e.preventDefault();
      close(true);
    }
  });
  desktop.addEventListener('change', () => close());
}
