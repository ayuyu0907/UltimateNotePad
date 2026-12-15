/* Local-only utilities. User-supplied markup is rendered with DOM text nodes, never innerHTML. */
import { renderMarkdown as renderNote, formatSelection } from '../notes/note-markdown.mjs';
import { node, t, getPrefs, options, safe, notify } from '../core/shared.js';
import {
  renderDiscordMarkdown,
  refreshDiscordTimes,
  DISCORD_STYLES,
  PREVIEW_LIMIT,
  formatDiscordTime,
} from './discord-markdown.js';
import { FG, BG, ansiBlock, encodeAnsi, renderAnsi, contrastRatio } from './discord-ansi.js';
const lang = (ja, en) => (getPrefs().language === 'en' ? en : ja);
export const utilityNames = {
  epoch: ['Unix時間・JST', 'Unix time / JST'],
  markdown: ['Markdownエディター', 'Markdown editor'],
  discord: ['Discord Markdown', 'Discord Markdown'],
  ansi: ['Discord カラー文字', 'Discord colored text'],
  scratch: ['一時メモ', 'Scratchpad'],
  discordTime: ['Discordタイムスタンプ', 'Discord timestamps'],
  json: ['JSON整形・検証', 'JSON formatter'],
  base64: ['Base64', 'Base64'],
  url: ['URLエンコード', 'URL encoding'],
  hash: ['SHA-256 / SHA-512', 'SHA-256 / SHA-512'],
  uuid: ['UUID生成', 'UUID generator'],
  password: ['パスワード生成', 'Password generator'],
  text: ['文字数・テキスト加工', 'Text utilities'],
  color: ['カラー・コントラスト', 'Color & contrast'],
  snowflake: ['Discord Snowflake', 'Discord snowflake'],
  regex: ['文字列検索・置換', 'Literal find / replace'],
};
export const utilityLabel = (k) => lang(...utilityNames[k]);
const memory = {}; // intentionally RAM only; never localStorage or server
export function clearUtilityMemory() {
  for (const k of Object.keys(memory)) delete memory[k];
}
const label = (s, e) => node('label', {}, node('span', { text: s }), e);
const input = (type = 'text', value = '', attrs = {}) => node('input', { type, value, ...attrs });
const area = (value = '', attrs = {}) => {
  const el = node('textarea', { rows: 8, ...attrs });
  el.value = value;
  return el;
};
const button = (s, fn) => node('button', { type: 'button', text: s, on: { click: fn } });
const output = () => node('pre', { class: 'utility-output', 'aria-live': 'polite' });
async function copy(s) {
  if (navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(s);
      return;
    } catch {}
  }
  const e = document.createElement('textarea');
  e.value = s;
  e.setAttribute('readonly', '');
  e.style.position = 'fixed';
  e.style.opacity = '0';
  const active = document.activeElement;
  document.body.append(e);
  try {
    e.select();
    if (!document.execCommand('copy')) throw new Error('network');
  } finally {
    e.remove();
    active?.focus();
  }
}
function copyButton(out, title = lang('コピー', 'Copy')) {
  let timer;
  const control = button(title, () =>
    safe(async () => {
      const text = out.value ?? out.textContent;
      if (text) await copy(text);
      clearTimeout(timer);
      control.textContent = text ? lang('コピー済み', 'Copied') : lang('空です', 'Empty');
      timer = setTimeout(() => {
        control.textContent = title;
      }, 1400);
    }),
  );
  control.setAttribute('aria-live', 'polite');
  return control;
}
function card(k, ...children) {
  return node(
    'section',
    { class: 'panel utility-panel' },
    node('h2', { text: utilityLabel(k) }),
    ...children,
  );
}
function utcJst(date) {
  if (!Number.isFinite(date.getTime())) throw new Error('invalid_date');
  const j = new Date(date.getTime() + 9 * 3600000);
  return j.toISOString().slice(0, 19).replace('T', ' ') + ' JST';
}
export function epochDate(raw, unit = 's') {
  if (!/^-?\d+(\.\d+)?$/.test(String(raw).trim())) throw new Error('invalid_number');
  const n = Number(raw) * (unit === 's' ? 1000 : 1);
  const d = new Date(n);
  if (!Number.isFinite(d.getTime())) throw new Error('out_of_range');
  return d;
}
export function jstDate(raw) {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?$/.test(raw)) throw new Error('invalid_date');
  const value = raw.length === 16 ? raw + ':00' : raw;
  const d = new Date(value + '+09:00');
  if (utcJst(d).slice(0, 19).replace(' ', 'T') !== value) throw new Error('invalid_date');
  return d;
}
function epoch(discord = false) {
  const a = input('text', String(Math.floor(Date.now() / 1000)), { inputmode: 'decimal' }),
    unit = options(
      node('select', { 'aria-label': 'Unix unit' }),
      [
        ['s', 'seconds'],
        ['ms', 'milliseconds'],
      ],
      's',
    ),
    b = input('datetime-local', utcJst(new Date()).slice(0, 19).replace(' ', 'T'), { step: 1 }),
    out = output();
  function show(d) {
    const s = Math.floor(d.getTime() / 1000);
    out.textContent = discord
      ? DISCORD_STYLES.map((x) => `<t:${s}:${x}>`).join('\n')
      : `Unix s: ${d.getTime() / 1000}\nUnix ms: ${d.getTime()}\n${utcJst(d)}\nUTC: ${d.toISOString()}`;
    b.value = utcJst(d).slice(0, 19).replace(' ', 'T');
    a.value = String(unit.value === 's' ? d.getTime() / 1000 : d.getTime());
  }
  const run = (fn) => () => safe(() => show(fn()));
  return card(
    discord ? 'discordTime' : 'epoch',
    node('p', {
      class: 'muted',
      text: lang(
        '日本標準時 (UTC+09:00) 固定。Discord用は表示形式9種類を出力。',
        'Japan standard time (UTC+09:00). Discord output includes nine styles.',
      ),
    }),
    node('div', { class: 'field-row' }, label('Unix', a), label(lang('単位', 'Unit'), unit)),
    button(
      lang('Unixから変換', 'Convert Unix'),
      run(() => epochDate(a.value, unit.value)),
    ),
    label('JST', b),
    node(
      'div',
      { class: 'form-actions' },
      button(
        lang('JSTから変換', 'Convert JST'),
        run(() => jstDate(b.value)),
      ),
      button(
        lang('現在時刻', 'Now'),
        run(() => new Date()),
      ),
    ),
    out,
    copyButton(out),
  );
}
// Share rendering and selection semantics with the editor. Discord uses its own grammar.
export function renderMarkdown(target, raw, discord = false) {
  if (discord) return renderDiscordMarkdown(target, raw, { locale: lang('ja-JP', 'en-US') });
  renderNote(raw.slice(0, 200000), target);
}
function discordStudio() {
  const k = 'discord',
    a = area(memory[k] ?? '', {
      'aria-label': utilityLabel(k),
      maxlength: PREVIEW_LIMIT,
      spellcheck: false,
    }),
    preview = node('div', { class: 'markdown-preview discord-preview' }),
    counter = node('span', { class: 'dc-counter', role: 'status' }),
    locale = lang('ja-JP', 'en-US');
  const zone = options(
    node('select', { 'aria-label': lang('表示タイムゾーン', 'Preview time zone') }),
    [
      ['Asia/Tokyo', 'JST (UTC+09:00)'],
      ['local', lang('端末の時刻', 'Device time')],
      ['UTC', 'UTC'],
    ],
    'Asia/Tokyo',
  );
  const cfg = () => ({
    locale,
    timeZone:
      zone.value === 'local' ? Intl.DateTimeFormat().resolvedOptions().timeZone : zone.value,
  });
  let frame;
  function update() {
    memory[k] = a.value;
    counter.textContent = `${a.value.length.toLocaleString()} / ${PREVIEW_LIMIT.toLocaleString()}`;
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(() => renderDiscordMarkdown(preview, a.value, cfg()));
  }
  a.oninput = update;
  zone.onchange = update;
  function insert(left, right = left, example = 'text') {
    const start = a.selectionStart,
      end = a.selectionEnd,
      selected = a.value.slice(start, end) || example;
    const value = left + selected + right;
    if (a.value.length - (end - start) + value.length > PREVIEW_LIMIT) return;
    a.setRangeText(value, start, end, 'end');
    a.focus();
    update();
  }
  function prefix(mark) {
    const selStart = a.selectionStart,
      selEnd = a.selectionEnd;
    const start = selStart === 0 ? 0 : a.value.lastIndexOf('\n', selStart - 1) + 1;
    const effectiveEnd = selEnd > selStart && a.value[selEnd - 1] === '\n' ? selEnd - 1 : selEnd;
    const newline = a.value.indexOf('\n', effectiveEnd),
      end = newline < 0 ? a.value.length : newline;
    const lines = a.value.slice(start, end).split('\n');
    const remove = lines.every((x) => x.startsWith(mark));
    const value = lines
      .map((x) => (remove ? x.slice(mark.length) : x.startsWith(mark) ? x : mark + x))
      .join('\n');
    if (a.value.length - (end - start) + value.length > PREVIEW_LIMIT) return;
    a.setRangeText(value, start, end, 'select');
    a.focus();
    update();
  }
  function block(left, right = '', example = lang('テキスト', 'text')) {
    const start = a.selectionStart,
      end = a.selectionEnd,
      selected = a.value.slice(start, end) || example;
    const value =
      (start > 0 && a.value[start - 1] !== '\n' ? '\n' : '') +
      left +
      selected +
      right +
      (end < a.value.length && a.value[end] !== '\n' ? '\n' : '');
    if (a.value.length - (end - start) + value.length > PREVIEW_LIMIT) return;
    a.setRangeText(value, start, end, 'end');
    a.focus();
    update();
  }
  const groups = [
    [
      lang('文字の装飾', 'Text styles'),
      [
        [lang('太文字', 'Bold'), () => insert('**'), '**'],
        [lang('斜体', 'Italic'), () => insert('*'), '*'],
        [lang('下線', 'Underline'), () => insert('__'), '__'],
        [lang('取り消し線', 'Strikethrough'), () => insert('~~'), '~~'],
        [lang('太字＋斜体', 'Bold italic'), () => insert('***'), '***'],
        [lang('下線＋太字', 'Underline bold'), () => insert('__**', '**__'), '__**'],
        [lang('下線＋斜体', 'Underline italic'), () => insert('__*', '*__'), '__*'],
        [
          lang('下線＋太字＋斜体', 'Underline bold italic'),
          () => insert('__***', '***__'),
          '__***',
        ],
      ],
    ],
    [
      lang('行・段落', 'Lines & paragraphs'),
      [
        [lang('大見出し', 'Heading 1'), () => prefix('# '), '# '],
        [lang('中見出し', 'Heading 2'), () => prefix('## '), '## '],
        [lang('小見出し', 'Heading 3'), () => prefix('### '), '### '],
        [lang('小声（サブテキスト）', 'Subtext'), () => prefix('-# '), '-# '],
        [lang('箇条書き', 'Bullet list'), () => prefix('- '), '- '],
        [lang('番号付きリスト', 'Ordered list'), () => prefix('1. '), '1. '],
        [lang('引用', 'Quote'), () => prefix('> '), '> '],
        [lang('複数行引用', 'Multiline quote'), () => block('>>> '), '>>> '],
      ],
    ],
    [
      lang('コード・その他', 'Code & more'),
      [
        [lang('インラインコード', 'Inline code'), () => insert('`'), '`'],
        [lang('コードブロック', 'Code block'), () => block('```js\n', '\n```'), '```'],
        [
          lang('マスクリンク', 'Masked link'),
          () => insert('[', '](https://example.com)'),
          '[ ]( )',
        ],
        [lang('スポイラー', 'Spoiler'), () => insert('||'), '||'],
      ],
    ],
  ];
  const toolbar = node(
    'div',
    { class: 'dc-toolbar-groups' },
    groups.map(([heading, items]) =>
      node(
        'section',
        { class: 'dc-toolbar-group', role: 'group', 'aria-label': heading },
        node('h3', { text: heading }),
        node(
          'div',
          { class: 'utility-actions dc-toolbar' },
          items.map(([title, fn, syntax]) =>
            node('button', {
              type: 'button',
              text: title,
              title: syntax,
              'aria-label': title,
              on: { click: fn },
            }),
          ),
        ),
      ),
    ),
  );
  const style = options(
    node('select', { 'aria-label': lang('時刻表示形式', 'Timestamp style') }),
    DISCORD_STYLES.map((x) => [
      x,
      `${x} · ${formatDiscordTime(Math.floor(Date.now() / 1000), x, locale)}`,
    ]),
    'f',
  );
  const time = input('datetime-local', utcJst(new Date()).slice(0, 19).replace(' ', 'T'), {
    step: 1,
    'aria-label': 'JST',
  });
  const stamp = () =>
    safe(() => {
      const code = `<t:${Math.floor(jstDate(time.value).getTime() / 1000)}:${style.value}>`;
      const start = a.selectionStart,
        end = a.selectionEnd;
      if (a.value.length - (end - start) + code.length <= PREVIEW_LIMIT) {
        a.setRangeText(code, start, end, 'end');
        a.focus();
        update();
      }
    });
  const examples = [
    '# ' + lang('お知らせ', 'Announcement'),
    '## ' + lang('イベント', 'Event'),
    '### ' + lang('詳細', 'Details'),
    '-# ' + lang('補足情報', 'Extra information'),
    '**太字** *italic* _italic_ __underline__ __***combined***__ ~~old~~',
    '- Item A',
    '  - Item B',
    '1. First',
    '2. Second',
    '> ' + lang('引用文', 'Quote'),
    '[Discord](https://discord.com) **' +
      lang('注意', 'Note') +
      '** ||' +
      lang('ネタバレ', 'Spoiler') +
      '||',
    '`**literal**`',
    '```diff',
    '+ added',
    '- removed',
    '```',
    '<@123456789012345678> <#123456789012345678> <:wave:123456789012345678>',
    '<t:1796083200:S> <t:1796083200:R>',
  ].join('\n');
  const timer = setInterval(() => {
    if (!preview.isConnected) {
      clearInterval(timer);
      return;
    }
    refreshDiscordTimes(preview, cfg());
  }, 30000);
  update();
  return card(
    k,
    node('p', {
      class: 'muted',
      text: lang(
        'Discord公式書式対応のローカル近似プレビュー。名前・絵文字・埋め込みは実データを取得しません。',
        'Local preview of documented Discord formatting. Names, custom emoji and embeds are not fetched.',
      ),
    }),
    toolbar,
    node('p', {
      class: 'dc-subtext-help',
      text: lang(
        '小声は行頭に -# と半角スペース。ボタンでも行単位で切り替えできます。カラー文字は専用ツールで作成できます。',
        'Subtext uses -# followed by a space at the start of a line. Use the colored text tool for ANSI blocks.',
      ),
    }),
    node(
      'details',
      { class: 'dc-options' },
      node('summary', {
        text: lang('タイムスタンプを挿入・表示設定', 'Insert timestamp / display settings'),
      }),
      node(
        'div',
        { class: 'field-row' },
        label('JST', time),
        label(lang('形式', 'Style'), style),
        label(lang('表示タイムゾーン', 'Time zone'), zone),
      ),
      button(lang('挿入', 'Insert'), stamp),
    ),
    node(
      'div',
      { class: 'utility-actions dc-secondary' },
      copyButton(a),
      button(lang('サンプル', 'Example'), () => {
        if (
          !a.value ||
          confirm(lang('入力をサンプルで置き換えますか？', 'Replace input with example?'))
        ) {
          a.value = examples;
          update();
        }
      }),
      button(lang('消去', 'Clear'), () => {
        a.value = '';
        update();
      }),
      counter,
    ),
    node(
      'div',
      { class: 'markdown-split' },
      label(lang('入力', 'Editor'), a),
      node(
        'section',
        { class: 'preview-wrap' },
        node('h3', { text: lang('Discord プレビュー', 'Discord preview') }),
        preview,
      ),
    ),
    node('p', {
      class: 'muted dc-footnote',
      text: lang(
        '20,000文字まで確認できます。Discordへの送信上限はアカウント等によって異なります。表示はローカルのみ。',
        'Preview limit: 20,000 characters. Discord sending limits vary by account and context. Local only.',
      ),
    }),
  );
}
function markdown(k) {
  if (k === 'discord') return discordStudio();
  const editor = area(memory[k] ?? '', {
    'aria-label': utilityLabel(k),
    maxlength: 200000,
    spellcheck: false,
  });
  const preview = node('div', { class: 'markdown-preview note-md-preview' });
  let frame;
  function update() {
    memory[k] = editor.value;
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(() => {
      if (!preview.isConnected) return;
      if (!editor.value.trim())
        preview.replaceChildren(node('p', { class: 'muted', text: t('mdEmpty') }));
      else renderMarkdown(preview, editor.value);
    });
  }
  editor.oninput = update;
  function format(kind) {
    const result = formatSelection(editor.value, editor.selectionStart, editor.selectionEnd, kind);
    if (result.value.length > editor.maxLength) {
      notify('out_of_range');
      return;
    }
    editor.value = result.value;
    editor.focus();
    editor.setSelectionRange(result.start, result.end);
    update();
  }
  const controls = [
    ['mdBold', 'bold'],
    ['mdItalic', 'italic'],
    ['mdStrike', 'strike'],
    ['mdH1', 'h1'],
    ['mdH2', 'h2'],
    ['mdTask', 'task'],
    ['mdCode', 'code'],
    ['mdFence', 'fence'],
  ];
  update();
  return card(
    k,
    node(
      'div',
      { class: 'utility-actions' },
      controls.map(([title, kind]) => button(t(title), () => format(kind))),
      copyButton(editor),
      button(lang('消去', 'Clear'), () => {
        editor.value = '';
        update();
      }),
    ),
    node(
      'div',
      { class: 'markdown-split' },
      label(lang('入力', 'Editor'), editor),
      node(
        'section',
        { class: 'preview-wrap' },
        node('h3', { text: lang('プレビュー', 'Preview') }),
        preview,
      ),
    ),
    node('p', {
      class: 'muted',
      text: lang(
        'メモと同じ書式で確認できます。HTMLと外部画像は無効です。',
        'Uses the note renderer. HTML and remote images are disabled.',
      ),
    }),
  );
}
// ANSI generator uses independently editable segments rather than invisible escape bytes in the input.
function ansiStudio() {
  const blank = () => ({ text: '', fg: 37, bg: 0, bold: false, underline: false });
  const runs = (memory.ansi ??= [
    { ...blank(), text: lang('お知らせ', 'Announcement'), fg: 37, bg: 40, bold: true },
    { ...blank(), text: lang('\nイベント開催！', '\nEvent starting!'), fg: 36, bg: 40 },
  ]);
  const list = node('div', { class: 'ansi-segments' }),
    preview = node('pre', {
      class: 'ansi-preview',
      'aria-label': lang('カラープレビュー', 'Color preview'),
    }),
    out = area('', {
      readonly: true,
      rows: 5,
      'aria-label': lang('Discord用コード', 'Discord code'),
    }),
    status = node('p', { class: 'ansi-status', role: 'status' }),
    copyCode = copyButton(out, lang('Discord用コードをコピー', 'Copy Discord code'));
  const insertCode = button(lang('Markdown入力に追加', 'Append to Markdown editor'), () => {
    const old = memory.discord || '',
      next = old + (old ? '\n\n' : '') + out.value;
    if (next.length > PREVIEW_LIMIT) {
      status.textContent = lang('Markdown入力の上限を超えます。', 'Markdown limit exceeded.');
      return;
    }
    memory.discord = next;
    status.textContent = lang(
      'Discord Markdownに追加しました。ツールを切り替えて確認できます。',
      'Added to Discord Markdown. Switch tools to view.',
    );
  });
  function update() {
    const raw = encodeAnsi(runs),
      warnings = runs.filter(
        (r) =>
          contrastRatio(
            FG.find((x) => x[0] === r.fg)?.[3] || '#dbdee1',
            BG.find((x) => x[0] === r.bg)?.[3] || '#2b2d31',
          ) < 4.5 && r.text.trim(),
      ).length;
    renderAnsi(preview, raw);
    let valid = true;
    try {
      out.value = ansiBlock(runs);
      if (out.value.length > PREVIEW_LIMIT) throw new Error('limit');
    } catch {
      valid = false;
      out.value = '';
    }
    copyCode.disabled = insertCode.disabled = !valid;
    status.textContent = !valid
      ? lang(
          '文字数上限または ``` が含まれています。',
          'Text limit exceeded or triple backticks present.',
        )
      : lang(
          `${out.value.length} 文字（制御コードを含む）${warnings ? ' · コントラスト不足 ' + warnings + ' 区間' : ''}`,
          `${out.value.length} characters (including control codes)${warnings ? ' · ' + warnings + ' low-contrast segment(s)' : ''}`,
        );
    status.classList.toggle('ansi-warning', warnings > 0 || !valid);
  }
  function draw() {
    list.replaceChildren(
      ...runs.map((r, i) => {
        const fieldText = area(r.text, {
          rows: 2,
          maxlength: PREVIEW_LIMIT,
          'aria-label': lang(`区間 ${i + 1} の文字`, `Segment ${i + 1} text`),
        });
        fieldText.oninput = () => {
          r.text = fieldText.value;
          update();
        };
        const colorSelect = (key, colors) => {
          const e = options(
            node('select', {}),
            [
              [0, lang('標準色', 'Default')],
              ...colors.map(([n, ja, en]) => [n, `${lang(ja, en)} (${n})`]),
            ],
            r[key],
          );
          e.onchange = () => {
            r[key] = Number(e.value);
            update();
          };
          return e;
        };
        const toggle = (key, title) => {
          const e = node('input', { type: 'checkbox', checked: r[key] });
          e.onchange = () => {
            r[key] = e.checked;
            update();
          };
          return node('label', { class: 'ansi-check' }, e, title);
        };
        const move = (delta) => {
          const j = i + delta;
          if (j < 0 || j >= runs.length) return;
          [runs[i], runs[j]] = [runs[j], runs[i]];
          draw();
        };
        return node(
          'section',
          { class: 'ansi-segment' },
          node(
            'div',
            { class: 'ansi-segment-head' },
            node('h3', { text: lang(`区間 ${i + 1}`, `Segment ${i + 1}`) }),
            node(
              'div',
              { class: 'utility-actions' },
              node('button', {
                type: 'button',
                text: lang('上へ', 'Up'),
                disabled: i === 0,
                on: { click: () => move(-1) },
              }),
              node('button', {
                type: 'button',
                text: lang('下へ', 'Down'),
                disabled: i === runs.length - 1,
                on: { click: () => move(1) },
              }),
              node('button', {
                type: 'button',
                text: lang('削除', 'Remove'),
                class: 'danger',
                disabled: runs.length === 1,
                on: {
                  click: () => {
                    runs.splice(i, 1);
                    draw();
                  },
                },
              }),
            ),
          ),
          fieldText,
          node(
            'div',
            { class: 'ansi-controls' },
            label(lang('文字色', 'Text color'), colorSelect('fg', FG)),
            label(lang('背景色', 'Background'), colorSelect('bg', BG)),
            toggle('bold', lang('太文字', 'Bold')),
            toggle('underline', lang('下線', 'Underline')),
          ),
        );
      }),
    );
    add.disabled = runs.length >= 50;
    update();
  }
  const add = button(lang('区間を追加', 'Add segment'), () => {
    if (runs.length < 50) {
      runs.push(blank());
      draw();
      list.lastElementChild.querySelector('textarea').focus();
    }
  });
  draw();
  return card(
    'ansi',
    node('p', {
      class: 'notice',
      text: lang(
        'DiscordのANSIコードブロック用。区間ごとに文字色・背景色・太文字・下線を設定します。通常のチャット本文に自由な色を付ける機能ではありません。',
        'Create ANSI code blocks for Discord. Set text and background colors, bold and underline for each segment. Ordinary chat text cannot be freely colored.',
      ),
    }),
    node(
      'div',
      { class: 'ansi-layout' },
      node('div', { class: 'ansi-editor' }, list, add),
      node(
        'section',
        { class: 'ansi-result' },
        node('h3', { text: lang('リアルタイムプレビュー', 'Live preview') }),
        preview,
        status,
        node('div', { class: 'utility-actions' }, copyCode, insertCode),
        label(
          lang(
            'コピー用のコード（実際のESC文字を含む）',
            'Copyable code (contains real ESC characters)',
          ),
          out,
        ),
        node('p', {
          class: 'muted',
          text: lang(
            '配色は近似です。Discordのモバイル版などで色が表示されない場合があります。',
            'Colors are approximate. Some Discord clients, including mobile, may not display ANSI colors.',
          ),
        }),
      ),
    ),
  );
}
function scratch() {
  const a = area(memory.scratch || '', { 'aria-label': utilityLabel('scratch') });
  a.oninput = () => (memory.scratch = a.value);
  return card(
    'scratch',
    node('p', {
      class: 'notice',
      text: lang(
        '保存されません。ページ再読み込み・ログアウトで消えます。',
        'Not saved. Reloading or logging out clears the text.',
      ),
    }),
    a,
    node(
      'div',
      { class: 'utility-actions' },
      copyButton(a),
      button(lang('消去', 'Clear'), () => {
        a.value = '';
        memory.scratch = '';
      }),
    ),
  );
}
function transform(k, actions, initial = '') {
  const a = area(memory[k] ?? initial, { 'aria-label': lang('入力', 'Input'), maxlength: 200000 }),
    out = output();
  let sequence = 0;
  a.oninput = () => {
    memory[k] = a.value;
    sequence++;
    out.textContent = '';
  };
  return card(
    k,
    a,
    node(
      'div',
      { class: 'utility-actions' },
      ...actions.map(([name, fn]) =>
        button(name, () =>
          safe(async () => {
            const current = ++sequence,
              value = String(await fn(a.value));
            if (current === sequence) out.textContent = value;
          }),
        ),
      ),
      copyButton(out),
    ),
    out,
  );
}
function randomString(length, alphabet) {
  const bytes = new Uint32Array(length);
  crypto.getRandomValues(bytes);
  const limit = 2 ** 32 - (2 ** 32 % alphabet.length);
  return Array.from(bytes, (n) => {
    while (n >= limit) n = crypto.getRandomValues(new Uint32Array(1))[0];
    return alphabet[n % alphabet.length];
  }).join('');
}
function generator(k) {
  const len = input('number', k === 'uuid' ? '5' : '24', {
      min: k === 'uuid' ? 1 : 12,
      max: k === 'uuid' ? 100 : 128,
      step: 1,
    }),
    out = output();
  return card(
    k,
    label(k === 'uuid' ? lang('個数', 'Count') : lang('文字数', 'Length'), len),
    button(lang('生成', 'Generate'), () =>
      safe(() => {
        const n = Number(len.value);
        if (!Number.isInteger(n) || n < Number(len.min) || n > Number(len.max))
          throw new Error('invalid');
        out.textContent =
          k === 'uuid'
            ? Array.from({ length: n }, () => crypto.randomUUID()).join('\n')
            : randomString(
                n,
                'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789!@#$%_-+=',
              );
      }),
    ),
    out,
    copyButton(out),
  );
}
function colors() {
  const a = input('color', '#ffffff'),
    b = input('color', '#242424'),
    out = output();
  const lum = (hex) => {
    const v = hex
      .slice(1)
      .match(/../g)
      .map((x) => parseInt(x, 16) / 255)
      .map((x) => (x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4));
    return v[0] * 0.2126 + v[1] * 0.7152 + v[2] * 0.0722;
  };
  const update = () => {
    const x = lum(a.value),
      y = lum(b.value),
      ratio = (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
    out.textContent = `${a.value} / ${b.value}\n${ratio.toFixed(2)}:1 · WCAG AA (normal text): ${ratio >= 4.5 ? 'PASS' : 'FAIL'}`;
    out.style.color = a.value;
    out.style.background = b.value;
  };
  a.oninput = b.oninput = update;
  update();
  return card(
    'color',
    label(lang('文字色', 'Text color'), a),
    label(lang('背景色', 'Background'), b),
    out,
    copyButton(out),
  );
}
function replace() {
  const a = area(memory.regex || '', { 'aria-label': lang('入力', 'Input') }),
    find = input(),
    to = input(),
    out = output();
  a.oninput = () => {
    memory.regex = a.value;
    out.textContent = '';
  };
  find.oninput = to.oninput = () => {
    out.textContent = '';
  };
  return card(
    'regex',
    a,
    label(lang('検索文字列（正規表現なし）', 'Find (literal)'), find),
    label(lang('置換文字列', 'Replace with'), to),
    button(lang('置換', 'Replace'), () =>
      safe(() => {
        if (!find.value) throw new Error('invalid');
        if (a.value.length > 200000 || to.value.length > 1000) throw new Error('out_of_range');
        const count = a.value.split(find.value).length - 1;
        if (a.value.length + count * to.value.length > 2000000) throw new Error('out_of_range');
        out.textContent = a.value.split(find.value).join(to.value);
      }),
    ),
    out,
    copyButton(out),
  );
}
export function utility(k) {
  switch (k) {
    case 'ansi':
      return ansiStudio();
    case 'epoch':
      return epoch();
    case 'discordTime':
      return epoch(true);
    case 'markdown':
    case 'discord':
      return markdown(k);
    case 'scratch':
      return scratch();
    case 'json':
      return transform(k, [
        [lang('整形', 'Format'), (s) => JSON.stringify(JSON.parse(s), null, 2)],
        [lang('圧縮', 'Minify'), (s) => JSON.stringify(JSON.parse(s))],
      ]);
    case 'url':
      return transform(k, [
        [lang('エンコード', 'Encode'), encodeURIComponent],
        [lang('デコード', 'Decode'), decodeURIComponent],
      ]);
    case 'base64':
      return transform(k, [
        [
          lang('エンコード', 'Encode'),
          (s) => {
            const b = new TextEncoder().encode(s);
            let raw = '';
            for (let i = 0; i < b.length; i += 4096)
              raw += String.fromCharCode(...b.slice(i, i + 4096));
            return btoa(raw);
          },
        ],
        [
          lang('デコード', 'Decode'),
          (s) =>
            new TextDecoder('utf-8', { fatal: true }).decode(
              Uint8Array.from(atob(s), (c) => c.charCodeAt(0)),
            ),
        ],
      ]);
    case 'hash':
      return transform(
        k,
        ['SHA-256', 'SHA-512'].map((a) => [
          a,
          async (s) =>
            Array.from(
              new Uint8Array(await crypto.subtle.digest(a, new TextEncoder().encode(s))),
              (x) => x.toString(16).padStart(2, '0'),
            ).join(''),
        ]),
      );
    case 'uuid':
    case 'password':
      return generator(k);
    case 'text':
      return transform(k, [
        [
          lang('文字数', 'Count'),
          (s) =>
            `Characters: ${[...s].length}\nBytes: ${new TextEncoder().encode(s).length}\nLines: ${s ? s.split(/\r?\n/).length : 0}\nWords: ${s.trim() ? s.trim().split(/\s+/).length : 0}`,
        ],
        ['UPPER', (s) => s.toUpperCase()],
        ['lower', (s) => s.toLowerCase()],
        [
          lang('空行除去', 'Remove empty lines'),
          (s) =>
            s
              .split(/\r?\n/)
              .filter((x) => x.trim())
              .join('\n'),
        ],
        [lang('重複行除去', 'Deduplicate lines'), (s) => [...new Set(s.split(/\r?\n/))].join('\n')],
      ]);
    case 'color':
      return colors();
    case 'snowflake':
      return transform(k, [
        [
          lang('作成日時', 'Creation time'),
          (s) => {
            if (!/^\d{1,20}$/.test(s.trim())) throw new Error('invalid');
            const id = BigInt(s.trim());
            if (id <= 0n || id > 18446744073709551615n) throw new Error('invalid');
            const d = new Date(Number((id >> 22n) + 1420070400000n));
            return `${utcJst(d)}\n${d.toISOString()}`;
          },
        ],
      ]);
    case 'regex':
      return replace();
    default:
      return card(k);
  }
}
