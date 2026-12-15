import { renderAnsi } from './discord-ansi.js';
/* Discord-specific renderer. User strings enter DOM via textContent only.
 * Reference: support.discord.com/hc/ja/articles/210298617 and docs.discord.com/developers/reference
 * No network requests, embeds, HTML parsing or actual notifications. */
export const DISCORD_STYLES = ['t', 'T', 'd', 'D', 'f', 'F', 's', 'S', 'R'];
export const PREVIEW_LIMIT = 20000;
const element = (tag, text, cls) => {
  const e = document.createElement(tag);
  if (text !== undefined) e.textContent = text;
  if (cls) e.className = cls;
  return e;
};
const txt = (p, s) => {
  if (s) p.append(document.createTextNode(s));
};
const opts = {
  t: { hour: '2-digit', minute: '2-digit' },
  T: { hour: '2-digit', minute: '2-digit', second: '2-digit' },
  d: { dateStyle: 'short' },
  D: { dateStyle: 'long' },
  f: { dateStyle: 'long', timeStyle: 'short' },
  F: { dateStyle: 'full', timeStyle: 'short' },
  s: { dateStyle: 'short', timeStyle: 'short' },
  S: { dateStyle: 'short', timeStyle: 'medium' },
};
export function formatDiscordTime(
  seconds,
  style = 'f',
  locale = 'ja-JP',
  timeZone = 'Asia/Tokyo',
  now = Date.now(),
) {
  const n = Number(seconds),
    d = new Date(n * 1000);
  if (!Number.isSafeInteger(n) || !Number.isFinite(d.getTime()) || !DISCORD_STYLES.includes(style))
    return null;
  if (style === 'R') {
    const delta = (d.getTime() - now) / 1000;
    const units = [
      ['year', 31557600],
      ['month', 2629800],
      ['week', 604800],
      ['day', 86400],
      ['hour', 3600],
      ['minute', 60],
      ['second', 1],
    ];
    const [unit, scale] = units.find((x) => Math.abs(delta) >= x[1]) ?? units.at(-1);
    return new Intl.RelativeTimeFormat(locale, { numeric: 'auto' }).format(
      Math.round(delta / scale),
      unit,
    );
  }
  return new Intl.DateTimeFormat(locale, { ...opts[style], timeZone }).format(d);
}
function safeURL(s) {
  try {
    const u = new URL(s);
    return ['https:', 'http:'].includes(u.protocol) && !u.username && !u.password ? u.href : null;
  } catch {
    return null;
  }
}
function link(p, label, url) {
  const href = safeURL(url);
  if (!href) return false;
  const a = element('a', undefined, 'dc-link');
  a.href = href;
  a.target = '_blank';
  a.rel = 'noopener noreferrer';
  a.title = href;
  txt(a, label);
  p.append(a);
  return true;
}
function token(p, s, config) {
  let m;
  if ((m = /^<t:(-?\d{1,16})(?::([tTdDfFsSR]))?>$/.exec(s))) {
    const style = m[2] || 'f';
    const value = formatDiscordTime(m[1], style, config.locale, config.timeZone);
    if (value === null) return false;
    const e = element('time', value, 'dc-timestamp');
    e.dateTime = new Date(Number(m[1]) * 1000).toISOString();
    e.title = s;
    if (style === 'R') e.dataset.dcRelative = m[1];
    p.append(e);
    return true;
  }
  if ((m = /^<https?:\/\/[^<>\s]+>$/.exec(s))) return link(p, s.slice(1, -1), s.slice(1, -1));
  const patterns = [
    [/^<@!?([0-9]{1,20})>$/, '@user'],
    [/^<@&([0-9]{1,20})>$/, '@role'],
    [/^<#([0-9]{1,20})>$/, '#channel'],
    [/^<@\$([0-9]{1,20})>$/, '@game'],
  ];
  for (const [rx, label] of patterns) {
    if ((m = rx.exec(s))) {
      const e = element('span', `${label}:${m[1]}`, 'dc-mention');
      e.title = s;
      p.append(e);
      return true;
    }
  }
  if ((m = /^<\/(\w[\w -]{0,99}):([0-9]{1,20})>$/.exec(s))) {
    const e = element('span', '/' + m[1], 'dc-mention');
    e.title = s;
    p.append(e);
    return true;
  }
  if ((m = /^<(a?):([\w]{1,32}):([0-9]{1,20})>$/.exec(s))) {
    const e = element('span', `:${m[2]}: ${m[1] ? '▸' : ''}`, 'dc-emoji');
    e.title = s;
    e.setAttribute('aria-label', `Custom emoji ${m[2]}`);
    p.append(e);
    return true;
  }
  if ((m = /^<id:(customize|browse|guide|linked-roles)(?::([0-9]{1,20}))?>$/.exec(s))) {
    if (m[2] && m[1] !== 'linked-roles') return false;
    const e = element('span', `#${m[1]}${m[2] ? ':' + m[2] : ''}`, 'dc-mention');
    e.title = s;
    p.append(e);
    return true;
  }
  return false;
}
const marks = [
  ['__***', ['u', 'strong', 'em']],
  ['__**', ['u', 'strong']],
  ['__*', ['u', 'em']],
  ['***', ['strong', 'em']],
  ['**', ['strong']],
  ['__', ['u']],
  ['~~', ['del']],
  ['||', []],
  ['*', ['em']],
  ['_', ['em']],
];
const closingMark = { '__***': '***__', '__**': '**__', '__*': '*__' };
function findClose(s, mark, from) {
  let i = from;
  while ((i = s.indexOf(mark, i)) !== -1) {
    let slash = 0;
    for (let j = i - 1; j >= 0 && s[j] === '\\'; j--) slash++;
    if (slash % 2 === 0) return i;
    i += mark.length;
  }
  return -1;
}
function spoiler(p, body, c, depth) {
  const wrap = element('span', undefined, 'dc-spoiler');
  const toggle = element(
    'button',
    c.locale.startsWith('ja') ? 'ネタバレを表示' : 'Reveal spoiler',
    'dc-spoiler-toggle',
  );
  toggle.type = 'button';
  toggle.setAttribute('aria-expanded', 'false');
  const hidden = element('span', undefined, 'dc-spoiler-body');
  hidden.hidden = true;
  inline(hidden, body, c, depth + 1);
  toggle.onclick = () => {
    const show = hidden.hidden;
    hidden.hidden = !show;
    toggle.setAttribute('aria-expanded', String(show));
    toggle.textContent = c.locale.startsWith('ja')
      ? show
        ? '隠す'
        : 'ネタバレを表示'
      : show
        ? 'Hide'
        : 'Reveal spoiler';
  };
  wrap.append(toggle, hidden);
  p.append(wrap);
}
/* Bounded recursion and bounded source prevent pathological input. */
function inline(p, s, c, depth = 0) {
  if (depth >= 12) {
    txt(p, s);
    return;
  }
  let i = 0,
    plain = '';
  const flush = () => {
    txt(p, plain);
    plain = '';
  };
  while (i < s.length) {
    const ch = s[i];
    if (ch === '\\' && i + 1 < s.length && /[\\`*_~|#>\[\]()<>!+.-]/.test(s[i + 1])) {
      plain += s[i + 1];
      i += 2;
      continue;
    }
    if (ch === '`') {
      const run = /^`+/.exec(s.slice(i))[0];
      let end = s.indexOf(run, i + run.length);
      while (end >= 0 && (s[end - 1] === '`' || s[end + run.length] === '`'))
        end = s.indexOf(run, end + run.length);
      if (end >= 0 && end > i + run.length) {
        flush();
        p.append(element('code', s.slice(i + run.length, end), 'dc-inline-code'));
        i = end + run.length;
        continue;
      }
    }
    if (ch === '<') {
      const end = s.indexOf('>', i + 1);
      if (end >= 0 && end - i <= 2048) {
        const raw = s.slice(i, end + 1);
        const frag = document.createDocumentFragment();
        if (token(frag, raw, c)) {
          flush();
          p.append(frag);
          i = end + 1;
          continue;
        }
      }
    }
    if (ch === '[') {
      const m = /^\[([^\]\n]+)\]\((https?:\/\/[^\s<>)]*(?:\([^\s<>)]*\)[^\s<>)]*)*)\)/.exec(
        s.slice(i),
      );
      if (m) {
        const frag = document.createDocumentFragment();
        if (link(frag, m[1], m[2])) {
          flush();
          p.append(frag);
          i += m[0].length;
          continue;
        }
      }
    }
    if ((ch === 'h' || ch === 'H') && /^https?:\/\//i.test(s.slice(i, i + 8))) {
      const m = /^https?:\/\/[^\s<>`|]+/i.exec(s.slice(i));
      if (m) {
        const url = m[0].replace(/[.,!?;:]+$/, '').replace(/\)+$/, (v) => {
          let n = (m[0].match(/\(/g) || []).length - (m[0].match(/\)/g) || []).length;
          return n < 0 ? v.slice(0, Math.max(0, v.length + n)) : v;
        });
        const frag = document.createDocumentFragment();
        if (link(frag, url, url)) {
          flush();
          p.append(frag);
          i += url.length;
          continue;
        }
      }
    }
    if (ch === '@') {
      const m = /^@(everyone|here)(?![\w])/.exec(s.slice(i));
      if (m) {
        flush();
        p.append(element('span', m[0], 'dc-mention'));
        i += m[0].length;
        continue;
      }
    }
    let matched = false;
    for (const [mark, tags] of marks) {
      if (!s.startsWith(mark, i)) continue;
      const endMark = closingMark[mark] || mark,
        start = i + mark.length;
      if (start >= s.length || /\s/.test(s[start])) continue;
      if (mark === '_' && i > 0 && /[\p{L}\p{N}]/u.test(s[i - 1]) && /[\p{L}\p{N}]/u.test(s[start]))
        continue;
      let end = findClose(s, endMark, start);
      if (end <= start || /\s/.test(s[end - 1])) continue;
      flush();
      const body = s.slice(start, end);
      if (mark === '||') spoiler(p, body, c, depth);
      else {
        let outer = null,
          inner = null;
        for (const tag of tags) {
          const e = element(tag);
          if (inner) inner.append(e);
          else outer = e;
          inner = e;
        }
        inline(inner, body, c, depth + 1);
        p.append(outer);
      }
      i = end + endMark.length;
      matched = true;
      break;
    }
    if (matched) continue;
    plain += ch;
    i++;
  }
  flush();
}
function codeBlock(p, lines, language) {
  const pre = element('pre', undefined, 'dc-codeblock'),
    code = element('code');
  if (language) {
    const name = element('span', language, 'dc-code-language');
    pre.append(name);
  }
  if (language.toLowerCase() === 'ansi') {
    renderAnsi(code, lines.join('\n'));
  } else if (language.toLowerCase() === 'diff') {
    lines.forEach((line, i) => {
      const el = element(
        'span',
        line,
        line.startsWith('+') ? 'dc-diff-add' : line.startsWith('-') ? 'dc-diff-del' : '',
      );
      code.append(el);
      if (i < lines.length - 1) txt(code, '\n');
    });
  } else txt(code, lines.join('\n'));
  pre.append(code);
  p.append(pre);
}
function blocks(p, lines, c, depth = 0) {
  let list = [];
  const reset = () => {
    list = [];
  };
  for (let i = 0; i < lines.length; i++) {
    let line = lines[i],
      m;
    if ((m = /^\s*```([\w+-]{0,30})\s*$/.exec(line))) {
      reset();
      let body = [];
      while (++i < lines.length && !/^\s*```\s*$/.test(lines[i])) body.push(lines[i]);
      codeBlock(p, body, m[1]);
      continue;
    }
    if (depth < 6 && line.startsWith('>>> ')) {
      reset();
      const q = element('blockquote');
      blocks(q, [line.slice(4), ...lines.slice(i + 1)], c, depth + 1);
      p.append(q);
      return;
    }
    if (depth < 6 && line.startsWith('> ')) {
      reset();
      const q = element('blockquote');
      let body = [line.slice(2)];
      while (i + 1 < lines.length && lines[i + 1].startsWith('> ')) body.push(lines[++i].slice(2));
      blocks(q, body, c, depth + 1);
      p.append(q);
      continue;
    }
    if ((m = /^( *)([-*]|\d{1,9}\.) +(.+)$/.exec(line))) {
      let level = Math.min(8, Math.floor(m[1].length / 2));
      level = Math.min(level, list.length);
      const ordered = m[2].endsWith('.'),
        tag = ordered ? 'ol' : 'ul';
      if (level > 0 && !list[level - 1]?.lastElementChild) level = 0;
      if (!list[level] || list[level].tagName !== tag.toUpperCase()) {
        list = list.slice(0, level);
        const l = element(tag);
        if (ordered) l.start = Number(m[2].slice(0, -1));
        (level ? list[level - 1].lastElementChild : p).append(l);
        list[level] = l;
      } else list = list.slice(0, level + 1);
      const li = element('li');
      inline(li, m[3], c);
      list[level].append(li);
      continue;
    }
    reset();
    if (!line) {
      p.append(element('div', undefined, 'dc-blank'));
      continue;
    }
    m = /^(#{1,3}) +(.+)$/.exec(line);
    const e = m
      ? element('h' + m[1].length)
      : line.startsWith('-# ')
        ? element('div', undefined, 'dc-subtext')
        : element('div', undefined, 'dc-line');
    inline(e, m ? m[2] : line.startsWith('-# ') ? line.slice(3) : line, c);
    p.append(e);
  }
}
export function renderDiscordMarkdown(
  target,
  raw,
  { locale = 'ja-JP', timeZone = 'Asia/Tokyo' } = {},
) {
  const c = { locale, timeZone };
  target.classList.add('discord-preview');
  const frag = document.createDocumentFragment();
  blocks(frag, String(raw).slice(0, PREVIEW_LIMIT).replace(/\r\n?/g, '\n').split('\n'), c);
  target.replaceChildren(frag);
}
export function refreshDiscordTimes(target, { locale = 'ja-JP', timeZone = 'Asia/Tokyo' } = {}) {
  target.querySelectorAll('[data-dc-relative]').forEach((e) => {
    e.textContent = formatDiscordTime(e.dataset.dcRelative, 'R', locale, timeZone) ?? e.title;
  });
}
