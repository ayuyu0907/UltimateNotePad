/* Discord ANSI SGR subset. No HTML or network. Color palette approximates Discord desktop. */
export const ESC = '\u001b';
export const FG = [
  [30, '灰色', 'Gray', '#4f545c'],
  [31, '赤', 'Red', '#dc322f'],
  [32, '緑', 'Green', '#859900'],
  [33, '黄色', 'Yellow', '#b58900'],
  [34, '青', 'Blue', '#268bd2'],
  [35, 'ピンク', 'Pink', '#d33682'],
  [36, '水色', 'Cyan', '#2aa198'],
  [37, '白', 'White', '#ffffff'],
];
export const BG = [
  [40, '濃紺', 'Dark blue', '#002b36'],
  [41, 'オレンジ', 'Orange', '#cb4b16'],
  [42, '濃灰色', 'Dark gray', '#586e75'],
  [43, '灰色', 'Gray', '#657b83'],
  [44, '薄灰色', 'Light gray', '#839496'],
  [45, '藍色', 'Indigo', '#6c71c4'],
  [46, '明灰色', 'Pale gray', '#93a1a1'],
  [47, '白', 'White', '#ffffff'],
];
const defaults = () => ({ fg: 0, bg: 0, bold: false, underline: false });
export function parseAnsi(raw) {
  const source = String(raw).slice(0, 20000),
    result = [];
  let state = defaults(),
    pos = 0;
  const push = (text) => {
    if (text) result.push({ ...state, text: text.replace(/[\x00-\x08\x0b-\x1f\x7f]/g, '') });
  };
  // Only CSI sequences are interpreted. Unsupported SGR parameters are ignored, not CSS.
  for (const m of source.matchAll(/\x1b\[([0-?]*)([ -/]*)([@-~])/g)) {
    push(source.slice(pos, m.index));
    pos = m.index + m[0].length;
    if (m[3] !== 'm' || m[2] || !/^[\d;]*$/.test(m[1])) continue;
    const codes = m[1].split(';').map((x) => Number(x || 0));
    for (let i = 0; i < codes.length; i++) {
      const n = codes[i];
      if (n === 38 || n === 48) {
        if (codes[i + 1] === 2) i += 4;
        else if (codes[i + 1] === 5) i += 2;
        continue;
      }
      if (n === 0) state = defaults();
      else if (n === 1) state.bold = true;
      else if (n === 4) state.underline = true;
      else if (n === 22) state.bold = false;
      else if (n === 24) state.underline = false;
      else if (n === 39) state.fg = 0;
      else if (n === 49) state.bg = 0;
      else if (n >= 30 && n <= 37) state.fg = n;
      else if (n >= 40 && n <= 47) state.bg = n;
    }
  }
  push(source.slice(pos));
  return result;
}
export function renderAnsi(target, raw) {
  target.replaceChildren();
  target.classList.add('dc-ansi');
  const fragment = document.createDocumentFragment();
  for (const run of parseAnsi(raw)) {
    const span = document.createElement('span');
    span.textContent = run.text;
    if (run.fg) span.classList.add('ansi-fg-' + run.fg);
    if (run.bg) span.classList.add('ansi-bg-' + run.bg);
    if (run.bold) span.classList.add('ansi-bold');
    if (run.underline) span.classList.add('ansi-underlined');
    fragment.append(span);
  }
  target.append(fragment);
}
export function encodeAnsi(runs) {
  return runs
    .map((run) => {
      const text = String(run.text ?? '')
        .replace(/\x1b\[[0-?]*[ -/]*[@-~]/g, '')
        .replace(/[\x00-\x08\x0b-\x1f\x7f]/g, '');
      const codes = [
        run.bold ? 1 : 0,
        ...(run.underline ? [4] : []),
        ...(FG.some((x) => x[0] === Number(run.fg)) ? [Number(run.fg)] : []),
        ...(BG.some((x) => x[0] === Number(run.bg)) ? [Number(run.bg)] : []),
      ];
      return `${ESC}[${codes.join(';')}m${text}${ESC}[0m`;
    })
    .join('');
}
export function ansiBlock(runs) {
  const body = encodeAnsi(runs);
  if (body.length > 19988) throw new Error('limit');
  if (/```/.test(body)) throw new Error('ansi_fence');
  return '```ansi\n' + body + '\n```';
}
export function contrastRatio(fg, bg) {
  const lum = (h) => {
    const v = h
      .slice(1)
      .match(/../g)
      .map((x) => parseInt(x, 16) / 255)
      .map((x) => (x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4));
    return v[0] * 0.2126 + v[1] * 0.7152 + v[2] * 0.0722;
  };
  const a = lum(fg),
    b = lum(bg);
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}
