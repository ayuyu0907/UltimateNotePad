import { marked, Renderer } from './marked.mjs';


// Highlight.js is a progressive enhancement for fenced, explicitly labelled code.
// Keep the original text for unsupported languages, long blocks or loading failures.
async function highlightBlocks(blocks) {
  const { default: hljs } = await import('./highlight-11-11-1-min.mjs');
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

