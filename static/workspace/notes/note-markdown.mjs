import { marked, Renderer } from '../vendor/marked.mjs';
import { icon, t } from '../core/shared.js';

// Highlight.js is a progressive enhancement for fenced, explicitly labelled code.
// Keep the original text for unsupported languages, long blocks or loading failures.
async function highlightBlocks(blocks) {
  const { default: hljs } = await import('../vendor/highlight-11.11.1.min.mjs');
  for (const code of blocks) {
    if (!code.isConnected) continue;
    const language = code.parentNode.dataset.language;
    if (!hljs.getLanguage(language)) continue;
    const raw = code.textContent;
    const output = document.createElement('template');
    output.innerHTML = hljs.highlight(raw, { language, ignoreIllegals: true }).value;
    if (output.content.textContent !== raw) continue;
    // Only copy token classes from the highlighter, never markup supplied by the user.
    function copyTokens(source, dest) {
      for (const token of source.childNodes) {
        if (token.nodeType === 3) dest.append(token.data);
        else if (token.nodeName === 'SPAN') {
          const span = document.createElement('span');
          span.className = Array.from(token.classList)
            .filter((c) => /^hljs-[a-z0-9_-]+$/i.test(c))
            .join(' ');
          copyTokens(token, span);
          dest.append(span);
        } else dest.append(token.textContent);
      }
    }
    const result = document.createDocumentFragment();
    copyTokens(output.content, result);
    code.replaceChildren(result);
  }
}

const allowed = new Set(
  'P BR HR H1 H2 H3 H4 H5 H6 STRONG EM DEL BLOCKQUOTE PRE CODE UL OL LI TABLE THEAD TBODY TR TH TD A INPUT'.split(
    ' ',
  ),
);
export function renderMarkdown(source, target) {
  // Parse into inert template. Only freshly created allowlisted nodes enter the document.
  const template = document.createElement('template');
  const renderer = new Renderer();
  const blocks = [];
  let highlightBudget = 32000;
  renderer.html = (token) =>
    token.text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
  template.innerHTML = marked.parse(source, { gfm: true, breaks: true, async: false, renderer });
  function copy(n, parent) {
    if (n.nodeType === 3) {
      parent.append(document.createTextNode(n.data));
      return;
    }
    if (n.nodeType !== 1) return;
    if (!allowed.has(n.tagName)) {
      parent.append(
        document.createTextNode(n.tagName === 'IMG' ? n.getAttribute('alt') || '' : n.textContent),
      );
      return;
    }
    const el = document.createElement(n.tagName.toLowerCase());
    if (n.tagName === 'A') {
      try {
        const url = new URL(n.getAttribute('href'));
        if (['https:', 'http:', 'mailto:'].includes(url.protocol)) {
          el.href = url.href;
          el.target = '_blank';
          el.rel = 'noopener noreferrer';
        }
      } catch {}
    }
    if (n.tagName === 'INPUT') {
      if (n.type !== 'checkbox') return;
      el.type = 'checkbox';
      el.disabled = true;
      el.checked = n.hasAttribute('checked');
    }
    if (n.tagName === 'OL' && /^\d{1,9}$/.test(n.getAttribute('start') || ''))
      el.start = Number(n.getAttribute('start'));
    if (
      ['TH', 'TD'].includes(n.tagName) &&
      ['left', 'center', 'right'].includes(n.getAttribute('align'))
    )
      el.style.textAlign = n.getAttribute('align');
    for (const child of n.childNodes) copy(child, el);
    if (n.tagName === 'CODE' && parent.tagName === 'PRE') {
      const language = /^language-([a-z0-9_+#.-]{1,24})$/i.exec(n.className)?.[1];
      if (language) {
        parent.dataset.language = language;
        const size = el.textContent.length;
        if (blocks.length < 40 && size <= Math.min(12000, highlightBudget)) {
          blocks.push(el);
          highlightBudget -= size;
        }
      }
    }
    parent.append(el);
  }
  const fragment = document.createDocumentFragment();
  for (const child of template.content.childNodes) copy(child, fragment);
  target.replaceChildren(fragment);
  if (blocks.length) void highlightBlocks(blocks).catch(() => {});
}

export function formatSelection(value, start, end, kind) {
  const pairs = {
    bold: ['**', '**'],
    italic: ['*', '*'],
    strike: ['~~', '~~'],
    code: ['`', '`'],
    link: ['[', '](https://example.com)'],
    fence: ['```\n', '\n```'],
  };
  if (pairs[kind]) {
    const [a, b] = pairs[kind],
      s = value.slice(start, end);
    // A single asterisk inside a bold pair isn't an italic delimiter.
    const withinBold =
      kind === 'italic' &&
      value.slice(Math.max(0, start - 2), start) === '**' &&
      value.slice(end, end + 2) === '**' &&
      value.slice(Math.max(0, start - 3), start) !== '***';
    const wholeBold =
      kind === 'italic' && s.startsWith('**') && s.endsWith('**') && !s.startsWith('***');
    if (!wholeBold && s.startsWith(a) && s.endsWith(b) && s.length >= a.length + b.length)
      return {
        value: value.slice(0, start) + s.slice(a.length, -b.length) + value.slice(end),
        start,
        end: end - a.length - b.length,
      };
    if (
      !withinBold &&
      value.slice(Math.max(0, start - a.length), start) === a &&
      value.slice(end, end + b.length) === b
    )
      return {
        value: value.slice(0, start - a.length) + s + value.slice(end + b.length),
        start: start - a.length,
        end: end - a.length,
      };
    return {
      value: value.slice(0, start) + a + s + b + value.slice(end),
      start: start + a.length,
      end: end + a.length,
    };
  }
  const prefixes = {
    h1: '# ',
    h2: '## ',
    h3: '### ',
    bullet: '- ',
    ordered: '1. ',
    task: '- [ ] ',
    quote: '> ',
  };
  if (kind === 'rule') {
    const insertion = '\n\n---\n\n';
    return {
      value: value.slice(0, start) + insertion + value.slice(end),
      start: start + insertion.length,
      end: start + insertion.length,
    };
  }
  const prefix = prefixes[kind];
  if (!prefix) return { value, start, end };
  const from = start === 0 ? 0 : value.lastIndexOf('\n', start - 1) + 1;
  const until = value.indexOf('\n', end > start && value[end - 1] === '\n' ? end - 1 : end);
  const to = until < 0 ? value.length : until;
  const lines = value.slice(from, to).split('\n');
  const isTask = (line) => /^- \[[ xX]\] /.test(line);
  const isList = ['task', 'bullet', 'ordered'].includes(kind);
  const isHeading = /^h[123]$/.test(kind);
  const remove = lines.every((line) => {
    if (kind === 'task') return isTask(line);
    if (kind === 'bullet' && isTask(line)) return false;
    return line.startsWith(prefix);
  });
  const changed = lines
    .map((line) => {
      if (remove) return line.slice(prefix.length);
      if (isHeading) return prefix + line.replace(/^#{1,6}\s+/, '');
      if (kind === 'task' && isTask(line)) return line;
      if (isList) return prefix + line.replace(/^(- (?:\[[ xX]\] )?|1\. )/, '');
      return prefix + line;
    })
    .join('\n');
  return {
    value: value.slice(0, from) + changed + value.slice(to),
    start: from,
    end: from + changed.length,
  };
}

export function headingTokens(source) {
  let cursor = 0;
  const headings = [];
  for (const token of marked.lexer(source, { gfm: true })) {
    const raw = token.raw || '';
    const found = raw ? source.indexOf(raw, cursor) : -1;
    const start = found < 0 ? cursor : found;
    if (token.type === 'heading') headings.push({ ...token, sourceOffset: start });
    cursor = Math.min(source.length, start + raw.length);
  }
  return headings;
}
// Lucide-static 1.91.0. See vendor/lucide-LICENSE.txt.
const symbols = {
  bold: '<path d="M6 12h9a4 4 0 0 1 0 8H7a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1h7a4 4 0 0 1 0 8" />',
  italic:
    '<line x1="19" x2="10" y1="4" y2="4" /> <line x1="14" x2="5" y1="20" y2="20" /> <line x1="15" x2="9" y1="4" y2="20" />',
  strike:
    '<path d="M16 4H9a3 3 0 0 0-2.83 4" /> <path d="M14 12a4 4 0 0 1 0 8H6" /> <line x1="4" x2="20" y1="12" y2="12" />',
  h1: '<path d="M4 12h8" /> <path d="M4 18V6" /> <path d="M12 18V6" /> <path d="m17 12 3-2v8" />',
  h2: '<path d="M4 12h8" /> <path d="M4 18V6" /> <path d="M12 18V6" /> <path d="M21 18h-4c0-4 4-3 4-6 0-1.5-2-2.5-4-1" />',
  h3: '<path d="M4 12h8" /> <path d="M4 18V6" /> <path d="M12 18V6" /> <path d="M17.5 10.5c1.7-1 3.5 0 3.5 1.5a2 2 0 0 1-2 2" /> <path d="M17 17.5c2 1.5 4 .3 4-1.5a2 2 0 0 0-2-2" />',
  bullet:
    '<path d="M3 5h.01" /> <path d="M3 12h.01" /> <path d="M3 19h.01" /> <path d="M8 5h13" /> <path d="M8 12h13" /> <path d="M8 19h13" />',
  ordered:
    '<path d="M11 5h10" /> <path d="M11 12h10" /> <path d="M11 19h10" /> <path d="M4 4h1v5" /> <path d="M4 9h2" /> <path d="M6.5 20H3.4c0-1 2.6-1.925 2.6-3.5a1.5 1.5 0 0 0-2.6-1.02" />',
  task: '<path d="M13 5h8" /> <path d="M13 12h8" /> <path d="M13 19h8" /> <path d="m3 17 2 2 4-4" /> <rect x="3" y="4" width="6" height="6" rx="1" />',
  quote:
    '<path d="M16 3a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2 1 1 0 0 1 1 1v1a2 2 0 0 1-2 2 1 1 0 0 0-1 1v2a1 1 0 0 0 1 1 6 6 0 0 0 6-6V5a2 2 0 0 0-2-2z" /> <path d="M5 3a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2 1 1 0 0 1 1 1v1a2 2 0 0 1-2 2 1 1 0 0 0-1 1v2a1 1 0 0 0 1 1 6 6 0 0 0 6-6V5a2 2 0 0 0-2-2z" />',
  code: '<path d="m16 18 6-6-6-6" /> <path d="m8 6-6 6 6 6" />',
  fence:
    '<path d="m10 9-3 3 3 3" /> <path d="m14 15 3-3-3-3" /> <rect x="3" y="3" width="18" height="18" rx="2" />',
  link: '<path d="m11 6 1.5-1.5a5 5 0 0 1 8.415 3.51A5 5 0 0 1 19.5 11.5L18 13" /> <path d="m13 18-1.5 1.5a5 5 0 0 1-8.415-3.51A5 5 0 0 1 4.5 12.5L6 11" /> <path d="m9 15 6-6" />',
  rule: '<path d="M5 12h14" />',
  more: '<circle cx="12" cy="12" r="1" /> <circle cx="19" cy="12" r="1" /> <circle cx="5" cy="12" r="1" />',
};
function symbol(key) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  svg.innerHTML = symbols[key];
  return svg;
}
const labels = {
  bold: 'mdBold',
  italic: 'mdItalic',
  strike: 'mdStrike',
  h1: 'mdH1',
  h2: 'mdH2',
  h3: 'mdH3',
  bullet: 'mdBullet',
  ordered: 'mdOrdered',
  task: 'mdTask',
  quote: 'mdQuote',
  code: 'mdCode',
  fence: 'mdFence',
  link: 'mdLink',
  rule: 'mdRule',
};
export function localizeMarkdown(form) {
  if (!form) return;
  const toolbar = form.querySelector('.note-md-toolbar');
  if (!toolbar) return;
  toolbar.setAttribute('aria-label', t('formatting'));
  for (const b of toolbar.querySelectorAll('[data-format]')) {
    const label = t(labels[b.dataset.format]);
    b.setAttribute('aria-label', label);
    b.dataset.tip = label;
    const text = b.querySelector('.format-label');
    if (text) text.textContent = label;
  }
  for (const b of toolbar.querySelectorAll('[data-mode]')) {
    const key = { edit: 'mdEdit', split: 'mdSplit', preview: 'mdPreview' }[b.dataset.mode];
    b.textContent = t(key);
    if (b.dataset.mode === 'edit') b.prepend(icon('edit'));
    b.setAttribute('aria-label', t(key));
    b.dataset.tip = t(key);
  }
  const more = toolbar.querySelector('.md-more summary');
  if (more) {
    more.setAttribute('aria-label', t('formatMore'));
    more.dataset.tip = t('formatMore');
  }
  const preview = form.querySelector('.note-md-preview');
  if (preview) {
    preview.setAttribute('aria-label', t('mdPreview'));
    if (!form.querySelector('textarea').value) preview.textContent = t('mdEmpty');
  }
}
export function mountMarkdown(body, form, initialMode = 'preview') {
  const toolbar = document.createElement('div');
  toolbar.className = 'note-md-toolbar';
  toolbar.setAttribute('role', 'group');
  toolbar.setAttribute('aria-label', t('formatting'));
  const controls = document.createElement('div');
  controls.className = 'note-md-buttons';
  const modes = document.createElement('div');
  modes.className = 'note-md-modes';
  const preview = document.createElement('div');
  preview.className = 'note-md-preview';
  preview.setAttribute('aria-label', t('mdPreview'));
  preview.tabIndex = 0;
  function button(text, title, handler) {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = text;
    b.dataset.tip = title;
    b.setAttribute('aria-label', title);
    b.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'mouse') e.preventDefault();
    });
    b.addEventListener('click', handler);
    return b;
  }
  let timer;
  function refresh() {
    clearTimeout(timer);
    if (!preview.hidden) {
      try {
        renderMarkdown(body.value, preview);
      } catch {
        preview.textContent = body.value;
      }
      if (!body.value) preview.textContent = t('mdEmpty');
    }
  }
  function apply(kind) {
    if (body.disabled || body.readOnly) return;
    const r = formatSelection(body.value, body.selectionStart, body.selectionEnd, kind);
    if (r.value.length > body.maxLength) return;
    // A single replacement via the native editor preserves undo on supporting browsers.
    const old = body.value;
    let left = 0,
      right = 0;
    while (left < old.length && left < r.value.length && old[left] === r.value[left]) left++;
    while (
      right < old.length - left &&
      right < r.value.length - left &&
      old[old.length - 1 - right] === r.value[r.value.length - 1 - right]
    )
      right++;
    body.focus();
    body.setSelectionRange(left, old.length - right);
    const replacement = r.value.slice(left, r.value.length - right);
    if (!document.execCommand?.('insertText', false, replacement) || body.value !== r.value) {
      body.value = r.value;
      body.dispatchEvent(new Event('input', { bubbles: true }));
    }
    body.setSelectionRange(r.start, r.end);
    refresh();
  }
  const more = document.createElement('details');
  more.className = 'md-more';
  const summary = document.createElement('summary');
  summary.append(symbol('more'));
  summary.setAttribute('aria-label', t('formatMore'));
  more.append(summary);
  const extra = document.createElement('div');
  more.append(extra);
  const actions = [];
  for (const key of [
    'bold',
    'italic',
    'strike',
    'h1',
    'h2',
    'h3',
    'bullet',
    'ordered',
    'task',
    'link',
    'quote',
    'code',
    'fence',
    'rule',
  ]) {
    const labelKey = labels[key];
    const label = t(labelKey),
      b = button('', label, () => {
        more.open = false;
        apply(key);
      });
    b.dataset.format = key;

    if (key === 'bold' || key === 'italic') {
      const k = key === 'bold' ? 'B' : 'I';
      b.dataset.shortcut = 'Ctrl+' + k;
      b.setAttribute('aria-keyshortcuts', 'Control+' + k + ' Meta+' + k);
    }
    const text = document.createElement('span');
    text.className = 'format-label';
    text.textContent = label;
    b.append(symbol(key), text);
    extra.append(b);
    actions.push(b);
  }

  // Keep one instance of each action. The available width changes with the
  // library, language, mobile keyboard and the split button's current label.
  let previousCount = -1;
  function fitActions() {
    if (controls.hidden || !toolbar.clientWidth) return;
    const unit = summary.offsetWidth;
    if (!unit) return;
    const space =
      toolbar.clientWidth - modes.offsetWidth - parseFloat(getComputedStyle(toolbar).columnGap);
    const count = Math.min(10, Math.max(0, Math.floor(space / unit) - 1));
    if (count === previousCount) return;
    previousCount = count;
    const focused = document.activeElement;
    for (const [i, b] of actions.entries()) {
      if (i < count) controls.insertBefore(b, more);
      else extra.append(b);
    }
    if (actions.includes(focused)) {
      if (extra.contains(focused) && !more.open) summary.focus({ preventScroll: true });
      else focused.focus({ preventScroll: true });
    }
    more.classList.toggle('md-align-start', (count + 1) * unit < 240);
  }
  const observer = new ResizeObserver(fitActions);
  observer.observe(toolbar);
  observer.observe(modes);
  observer.observe(summary);
  more.addEventListener('toggle', () => {
    if (!more.open) return;
    const r = summary.getBoundingClientRect();
    const bottom = matchMedia('(max-width:760px)').matches ? 80 : 16;
    const top = r.top - 120;
    const below = innerHeight - r.bottom - bottom;
    more.classList.toggle('md-above', below < 230 && top > below);
    extra.style.setProperty('--room', Math.max(96, Math.max(below, below < 230 ? top : 0)) + 'px');
  });
  form.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && more.open) {
      more.open = false;
      summary.focus();
    }
  });
  toolbar.addEventListener('focusout', (e) => {
    if (more.open && !more.contains(e.relatedTarget) && e.relatedTarget !== body) more.open = false;
  });
  form.addEventListener('click', (e) => {
    if (more.open && !more.contains(e.target)) more.open = false;
  });
  controls.append(more);
  const modeButtons = [];
  function setMode(next) {
    if (form.dataset.markdownMode === next) return;
    more.open = false;
    const title = form.querySelector('#note-title');
    if (title) title.readOnly = next === 'preview' && !!title.value.trim();
    body.hidden = next === 'preview';
    controls.hidden = body.hidden;
    preview.hidden = next === 'edit';
    form.dataset.markdownMode = next;
    for (const b of modeButtons) b.setAttribute('aria-pressed', String(b.dataset.mode === next));
    refresh();
    form.dispatchEvent(new CustomEvent('unp:markdownmode', { bubbles: true, detail: next }));
  }
  for (const [key, label] of [
    ['edit', t('mdEdit')],
    ['split', t('mdSplit')],
    ['preview', t('mdPreview')],
  ]) {
    const b = button(label, label, () => {
      setMode(key);
      if (key === 'edit') body.focus({ preventScroll: true });
      else if (key === 'preview') preview.focus({ preventScroll: true });
    });
    b.dataset.mode = key;
    modeButtons.push(b);
    modes.append(b);
  }
  toolbar.append(controls, modes);
  // Keep the original textarea and form structure so autosave and guards remain unchanged.
  body.before(toolbar);
  body.after(preview);
  body.addEventListener('input', () => {
    clearTimeout(timer);
    timer = setTimeout(refresh, 100);
  });
  body.addEventListener('keydown', (e) => {
    if (
      (e.ctrlKey || e.metaKey) &&
      !e.altKey &&
      !e.shiftKey &&
      ['b', 'i'].includes(e.key.toLowerCase())
    ) {
      e.preventDefault();
      apply(e.key.toLowerCase() === 'b' ? 'bold' : 'italic');
    }
  });
  localizeMarkdown(form);
  setMode(initialMode);
  fitActions();
  return setMode;
}
