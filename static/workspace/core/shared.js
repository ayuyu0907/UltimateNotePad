import { paths } from './icons.js';
import { bindForm, initDialogs, showDialog } from './dialogs.js';
export { showDialog };
export const $ = (s, p = document) => p.querySelector(s),
  $$ = (s, p = document) => [...p.querySelectorAll(s)];
const ja = {
  moreNav: 'その他',
  appearanceGroup: '外観',
  editorGroup: '編集',
  dataGroup: 'データ管理',
  autosaveHint: '入力が止まって約1秒後に保存します。',
  resetHint: '初期化はブラウザの表示・編集設定のみを対象とします。',
  resetPreferences: '設定を初期化',
  libraryOpen: 'メモ一覧を開く',
  libraryClose: 'メモ一覧を閉じる',
  libraryLabel: 'メモ一覧',
  splitSide: '左右に分割',
  splitStack: '上下に分割',
  splitSideShort: '左右',
  splitStackShort: '上下',
  noSearch: '一致するメモがありません',
  noFiltered: '条件に一致するメモがありません',
  noFavorite: 'お気に入りのメモはありません',
  noTrash: 'ゴミ箱は空です',
  noArchive: 'アーカイブは空です',
  firstNote: '最初のメモを作成しましょう',
  clearSearch: '検索を解除',
  resetFilters: '絞り込みをリセット',
  titleRequired: 'タイトルを入力してください。',
  retry: '再試行',
  quickToolLinks: 'ツールのショートカット',
  formatting: '文字装飾',
  formatMore: 'その他の装飾',
  mdEdit: '編集',
  mdPreview: 'プレビュー',
  mdSplit: '分割',
  mdEmpty: 'プレビューする内容がありません。',
  mdBold: '太文字',
  mdItalic: '斜体',
  mdStrike: '取り消し線',
  mdH1: '見出し',
  mdH2: '小見出し',
  mdH3: '小見出し 3',
  mdBullet: '箇条書き',
  mdOrdered: '番号付き',
  mdTask: 'チェックリスト',
  mdQuote: '引用',
  mdCode: 'コード',
  mdFence: 'コードブロック',
  mdLink: 'リンク',
  mdRule: '区切り線',
  contents: 'このメモの目次',
  saveRetryHint: '保存できませんでした。入力は保持されています。保存を再試行してください。',
  taskEmpty: 'タスクがありません。',
  clearDraftHint: '編集中の内容は維持されています。',
  skip: '編集エリアへ',
  notes: 'メモ',
  tasks: 'タスク',
  calendar: 'カレンダー',
  tools: '便利ツール',
  settings: '設定',
  workspace: 'ワークスペース',
  newNote: '新しいメモ',
  search: 'メモを検索',
  all: 'すべて',
  favorites: 'お気に入り',
  archive: 'アーカイブ',
  trash: 'ゴミ箱',
  filters: '絞り込み・整理',
  folder: 'フォルダー',
  tag: 'タグ',
  foldersManage: 'フォルダー管理',
  tagsManage: 'タグ管理',
  templates: 'テンプレート',
  emptyTrash: '空にする',
  sort: '並べ替え',
  newest: '新しい順',
  oldest: '古い順',
  titleOrder: 'タイトル順',
  noNotes: 'メモがありません',
  previous: '前のページ',
  next: '次のページ',
  back: '一覧へ',
  pin: 'ピン留め',
  favorite: 'お気に入り',
  organize: 'メモの整理',
  welcome: 'ひらめきを、ここに。',
  welcomeBody: 'メモを選ぶか、新しいメモを作成してください。',
  close: '閉じる',
  theme: 'テーマ',
  system: 'システム',
  light: 'ライト',
  dark: 'ダーク',
  language: '言語',
  autosave: '自動保存',
  compact: 'コンパクト表示',
  export: '設定を出力',
  import: '設定を読込',
  reset: '初期化',
  localSettings: '設定はこのブラウザに保存されます。',
  aboutTitle: '書く・まとめる・管理する。',
  aboutBody:
    'メモ、タスク、カレンダー、便利ツールをひとつに。バナーには将来構想（チーム共有、ファイル添付、同期）も含まれます。これらは現在未実装です。',
  classic: '旧UI（確認用）',
  save: '保存',
  saving: '保存中…',
  saved: '保存済み',
  dirty: '未保存',
  error: '保存失敗',
  title: 'タイトル',
  body: '本文',
  name: '名前',
  color: '色',
  create: '作成',
  edit: '編集',
  delete: '削除',
  cancel: 'キャンセル',
  unfiled: '未分類',
  allFolders: 'すべてのフォルダー',
  allTags: 'すべてのタグ',
  addTag: 'タグを設定',
  restore: '復元',
  purge: '完全削除',
  unarchive: 'アーカイブ解除',
  toTrash: 'ゴミ箱へ移動',
  archiveNote: 'アーカイブする',
  trashNotice: 'ゴミ箱のメモは読み取り専用です。移動から30日で完全削除されます。',
  expires: '削除予定',
  deleted: 'ゴミ箱への移動',
  count: '件',
  useTemplate: 'このテンプレートで作成',
  confirmDelete: 'この項目を削除しますか？',
  confirmPurge: '完全削除しますか？元に戻せません。',
  confirmTrash: 'このメモをゴミ箱へ移動しますか？',
  confirmEmpty: 'ゴミ箱のすべてのメモを完全削除しますか？',
  confirmSave: '未保存の変更があります。保存して移動しますか？（キャンセルで編集を続ける）',
  confirmReset: '表示・編集設定を初期化しますか？ メモやタスクのデータは削除されません。',
  invalid: '入力内容を確認してください。',
  not_found: '対象が見つかりません。',
  duplicate: '同じ名前がすでに存在します。',
  database: 'データベースエラーが発生しました。',
  network: '通信できません。接続を確認して再試行してください。',
  conflict: '別の画面でメモが変更されました。編集内容をコピーしてから再読込してください。',
  division_by_zero: '0で割ることはできません。',
  invalid_number: '数値を確認してください。',
  invalid_operator: '演算子を確認してください。',
  out_of_range: '数値が範囲外です。',
  below_absolute_zero: '絶対零度未満です。',
  invalid_unit: '単位を確認してください。',
  invalid_date: '日付を確認してください。',
  description: '詳細',
  due: '期限',
  date: '日付',
  time: '時刻',
  completed: '完了',
  open: '未完了',
  addTask: 'タスク追加',
  addEvent: '予定追加',
  noItems: 'まだ項目がありません',
  today: '今日',
  calculator: '電卓',
  timer: 'タイマー',
  stopwatch: 'ストップウォッチ',
  converter: '単位変換',
  history: '計算履歴',
  clearHistory: '履歴を消去',
  calculate: '計算',
  convert: '変換',
  category: '種類',
  from: '変換元',
  to: '変換先',
  value: '数値',
  length: '長さ',
  mass: '質量',
  volume: '体積',
  temperature: '温度',
  data: 'データ容量',
  start: '開始',
  pause: '一時停止',
  resume: '再開',
  resetTimer: 'リセット',
  minutes: '分',
  seconds: '秒',
  hours: '時間',
  finished: '時間になりました',
  noEvents: 'この日の予定はありません',
  taskDue: 'タスク期限',
  allTasks: 'すべてのタスク',
  activeTasks: '未完了のみ',
  doneTasks: '完了のみ',
  newFromTemplate: 'テンプレートから作成',
  filter: '絞り込み',
  loading: '読み込み中…',
  updated: '更新',
  reload: '再読込',
  confirmHistory: '計算履歴を消去しますか？',
  apply: '適用',
  about: 'アプリについて',
};
const en = {
  moreNav: 'More',
  appearanceGroup: 'Appearance',
  editorGroup: 'Editor',
  dataGroup: 'Data management',
  autosaveHint: 'Saves about one second after you stop typing.',
  resetHint: "Reset affects only this browser's appearance and editor preferences.",
  resetPreferences: 'Reset preferences',
  libraryOpen: 'Open note list',
  libraryClose: 'Close note list',
  libraryLabel: 'Notes list',
  splitSide: 'Split side by side',
  splitStack: 'Split vertically',
  splitSideShort: 'Side by side',
  splitStackShort: 'Stacked',
  noSearch: 'No matching notes',
  noFiltered: 'No notes match these filters',
  noFavorite: 'No favorite notes',
  noTrash: 'Trash is empty',
  noArchive: 'Archive is empty',
  firstNote: 'Create your first note',
  clearSearch: 'Clear search',
  resetFilters: 'Reset filters',
  titleRequired: 'Enter a title.',
  retry: 'Retry',
  quickToolLinks: 'Tool shortcuts',
  formatting: 'Formatting',
  formatMore: 'More formatting',
  mdEdit: 'Edit',
  mdPreview: 'Preview',
  mdSplit: 'Split',
  mdEmpty: 'Nothing to preview.',
  mdBold: 'Bold',
  mdItalic: 'Italic',
  mdStrike: 'Strikethrough',
  mdH1: 'Heading',
  mdH2: 'Subheading',
  mdH3: 'Heading 3',
  mdBullet: 'Bulleted list',
  mdOrdered: 'Numbered list',
  mdTask: 'Checklist',
  mdQuote: 'Quote',
  mdCode: 'Inline code',
  mdFence: 'Code block',
  mdLink: 'Link',
  mdRule: 'Horizontal rule',
  contents: 'Contents',
  saveRetryHint: 'Save failed. Your draft is intact. Try saving again.',
  taskEmpty: 'No tasks yet.',
  clearDraftHint: 'Your draft is intact.',
  skip: 'Skip to editor',
  notes: 'Notes',
  tasks: 'Tasks',
  calendar: 'Calendar',
  tools: 'Tools',
  settings: 'Settings',
  workspace: 'Workspace',
  newNote: 'New note',
  search: 'Search notes',
  all: 'All notes',
  favorites: 'Favorites',
  archive: 'Archive',
  trash: 'Trash',
  filters: 'Filter & organize',
  folder: 'Folder',
  tag: 'Tag',
  foldersManage: 'Manage folders',
  tagsManage: 'Manage tags',
  templates: 'Templates',
  emptyTrash: 'Empty trash',
  sort: 'Sort',
  newest: 'Newest',
  oldest: 'Oldest',
  titleOrder: 'Title',
  noNotes: 'No notes found',
  previous: 'Previous page',
  next: 'Next page',
  back: 'Back to list',
  pin: 'Pin note',
  favorite: 'Favorite',
  organize: 'Organize note',
  welcome: 'A place for your ideas.',
  welcomeBody: 'Select a note or create a new one.',
  close: 'Close',
  theme: 'Theme',
  system: 'System',
  light: 'Light',
  dark: 'Dark',
  language: 'Language',
  autosave: 'Autosave',
  compact: 'Compact layout',
  export: 'Export settings',
  import: 'Import settings',
  reset: 'Reset settings',
  localSettings: 'Settings are stored in this browser.',
  aboutTitle: 'Write. Organize. Manage.',
  aboutBody:
    'Notes, tasks, calendar and tools in one place. File attachments, team sharing and sync shown in the banner are planned, not implemented.',
  classic: 'Classic UI (diagnostics)',
  save: 'Save',
  saving: 'Saving…',
  saved: 'Saved',
  dirty: 'Unsaved',
  error: 'Save failed',
  title: 'Title',
  body: 'Content',
  name: 'Name',
  color: 'Color',
  create: 'Create',
  edit: 'Edit',
  delete: 'Delete',
  cancel: 'Cancel',
  unfiled: 'Unfiled',
  allFolders: 'All folders',
  allTags: 'All tags',
  addTag: 'Set tags',
  restore: 'Restore',
  purge: 'Delete permanently',
  unarchive: 'Unarchive',
  toTrash: 'Move to trash',
  archiveNote: 'Archive note',
  trashNotice: 'Trashed notes are read-only and permanently deleted after 30 days.',
  expires: 'Expires',
  deleted: 'Moved to trash',
  count: 'notes',
  useTemplate: 'Create from template',
  confirmDelete: 'Delete this item?',
  confirmPurge: 'Permanently delete? This cannot be undone.',
  confirmTrash: 'Move this note to trash?',
  confirmEmpty: 'Permanently delete all trashed notes?',
  confirmSave: 'Unsaved changes. Save and continue? Cancel to keep editing.',
  confirmReset: 'Reset appearance and editor preferences? Notes and tasks will not be deleted.',
  invalid: 'Check the input values.',
  not_found: 'Item not found.',
  duplicate: 'That name already exists.',
  database: 'A database error occurred.',
  network: 'Connection failed. Check your connection and try again.',
  conflict: 'This note changed elsewhere. Copy your draft before reloading.',
  division_by_zero: 'Cannot divide by zero.',
  invalid_number: 'Enter a valid number.',
  invalid_operator: 'Invalid operator.',
  out_of_range: 'Number out of range.',
  below_absolute_zero: 'Below absolute zero.',
  invalid_unit: 'Invalid unit.',
  invalid_date: 'Invalid date.',
  description: 'Description',
  due: 'Due date',
  date: 'Date',
  time: 'Time',
  completed: 'Completed',
  open: 'Open',
  addTask: 'New task',
  addEvent: 'New event',
  noItems: 'Nothing here yet',
  today: 'Today',
  calculator: 'Calculator',
  timer: 'Timer',
  stopwatch: 'Stopwatch',
  converter: 'Unit converter',
  history: 'Calculation history',
  clearHistory: 'Clear history',
  calculate: 'Calculate',
  convert: 'Convert',
  category: 'Category',
  from: 'From',
  to: 'To',
  value: 'Value',
  length: 'Length',
  mass: 'Mass',
  volume: 'Volume',
  temperature: 'Temperature',
  data: 'Data',
  start: 'Start',
  pause: 'Pause',
  resume: 'Resume',
  resetTimer: 'Reset',
  minutes: 'Minutes',
  seconds: 'Seconds',
  hours: 'Hours',
  finished: 'Time is up',
  noEvents: 'No events for this day',
  taskDue: 'Task due',
  allTasks: 'All tasks',
  activeTasks: 'Open tasks',
  doneTasks: 'Completed tasks',
  newFromTemplate: 'New from template',
  filter: 'Filter',
  loading: 'Loading…',
  updated: 'Updated',
  reload: 'Reload',
  confirmHistory: 'Clear calculation history?',
  apply: 'Apply',
  about: 'About',
};
Object.assign(ja, {
  account: 'アカウント',
  logout: 'ログアウト',
  dataExport: '自分のデータをJSONで出力',
  changePassword: 'パスワード変更',
  currentPassword: '現在のパスワード',
  newPassword: '新しいパスワード（12文字以上）',
  auth_required: 'ログイン期限が切れました。未保存内容をコピーして再ログインしてください。',
  csrf: 'セッションが変更されました。編集内容を保存してから再読込してください。',
  wrong_password: '現在のパスワードが違います。',
  password_length: 'パスワードは12〜256文字です。',
  rate_limit: '試行上限です。時間をおいてください。',
  pleaseWait: '操作中です。少し待って再試行してください。',
});
Object.assign(en, {
  account: 'Account',
  logout: 'Log out',
  dataExport: 'Export my data (JSON)',
  changePassword: 'Change password',
  currentPassword: 'Current password',
  newPassword: 'New password (12+ characters)',
  auth_required: 'Session expired. Copy unsaved work before signing in again.',
  csrf: 'Session changed. Copy unsaved work before reloading.',
  wrong_password: 'Incorrect current password.',
  password_length: 'Use 12–256 characters.',
  rate_limit: 'Too many attempts. Try again later.',
  pleaseWait: 'An operation is in progress. Try again shortly.',
});
Object.assign(ja, {
  home: 'ホーム',
  homeTitle: '今日のワークスペース',
  recentNotes: '最近のメモ',
  pendingTasks: '未完了タスク',
  todayEvents: '今日の予定',
  openNotes: 'メモを開く',
  openTasks: 'タスクを開く',
  openCalendar: 'カレンダーを開く',
  browseTools: 'ツール一覧',
  quickTools: 'よく使うツール',
  currentTool: '使用中のツール',
  homeReload: '最新情報に更新',
  skip: 'メインコンテンツへ',
});
Object.assign(en, {
  home: 'Home',
  homeTitle: 'Your workspace today',
  recentNotes: 'Recent notes',
  pendingTasks: 'Open tasks',
  todayEvents: 'Today’s events',
  openNotes: 'Open notes',
  openTasks: 'View tasks',
  openCalendar: 'Open calendar',
  browseTools: 'Tool directory',
  quickTools: 'Useful tools',
  currentTool: 'Current tool',
  homeReload: 'Refresh overview',
  skip: 'Skip to main content',
});
Object.assign(ja, {
  pinFailed: 'ピン留めを変更できなかったため、元に戻しました。',
  favoriteFailed: 'お気に入りを変更できなかったため、元に戻しました。',
  discardForm: '入力した内容を破棄して閉じますか？',
  saveCopy: '別のメモとして保存',
  changedElsewhere: '別の画面で更新されました。入力を別のメモとして保存できます。',
  copySuffix: '（コピー）',
  noteMissing: '元のメモが見つかりません。入力を別のメモとして保存できます。',
  showAll: 'すべて見る',
  noPending: '未完了のタスクはありません',
  nothingToday: '今日の予定はありません',
  firstDraft: '最初のメモを書いてみましょう',
  compactHint: '一覧の本文とタグを隠して、一度に表示する件数を増やします。',
  workspace: 'ワークスペース',
  focusWrite: '集中モード',
  exitWrite: '集中モードを終了',
  navCalendar: '予定',
  otherGroup: 'その他',
  navApp: 'アプリ',
  navActions: '機能',
  navViews: '表示範囲',
  invalidPrefs: '設定ファイルを読み込めません。形式を確認してください。',
  prefsError: 'このブラウザに設定を保存できません。再読み込みすると変更が失われます。',
});
Object.assign(en, {
  pinFailed: 'Pin change failed and was reverted.',
  favoriteFailed: 'Favorite change failed and was reverted.',
  discardForm: 'Discard your changes and close?',
  saveCopy: 'Save as new note',
  changedElsewhere: 'This note changed elsewhere. You can save your draft as a new note.',
  copySuffix: ' (copy)',
  noteMissing: 'The original note is unavailable. You can save your draft as a new note.',
  showAll: 'View all',
  noPending: 'No open tasks',
  nothingToday: 'No events today',
  firstDraft: 'Write your first note',
  compactHint: 'Hide excerpts and tags to fit more notes in the list.',
  workspace: 'Workspace',
  focusWrite: 'Focus mode',
  exitWrite: 'Exit focus mode',
  navCalendar: 'Events',
  otherGroup: 'Other',
  navApp: 'Application',
  navActions: 'Navigation',
  navViews: 'Views',
  invalidPrefs: 'Could not read these settings. Check the file format.',
  prefsError: 'Unable to save preferences in this browser. Changes will be lost on reload.',
});
const defaults = {
  version: 1,
  theme: 'system',
  language: 'ja',
  editor: { autosave: true, compact: false },
};
const key = 'unp.preferences.v1';
export function normalize(x) {
  return {
    version: 1,
    theme: ['system', 'light', 'dark'].includes(x?.theme) ? x.theme : 'system',
    language: x?.language === 'en' ? 'en' : 'ja',
    editor: {
      autosave: typeof x?.editor?.autosave === 'boolean' ? x.editor.autosave : true,
      compact: x?.editor?.compact === true,
    },
  };
}
let prefs;
try {
  prefs = normalize(JSON.parse(localStorage.getItem(key) || '{}'));
} catch {
  prefs = normalize(defaults);
}
export const getPrefs = () => prefs;
export function syncLanguage() {
  let next;
  try { next = normalize(JSON.parse(localStorage.getItem(key) || '{}')); }
  catch { return; }
  if (next.language === prefs.language) return;
  prefs = next;
  appearance();
  document.dispatchEvent(new CustomEvent('unp:preferenceschange'));
}
export function t(k) {
  return (prefs.language === 'en' ? en : ja)[k] ?? ja[k] ?? k;
}
export function translate(root = document) {
  $$('[data-i18n]', root).forEach((x) => (x.textContent = t(x.dataset.i18n)));
  $$('[data-label]', root).forEach((x) => {
    x.setAttribute('aria-label', t(x.dataset.label));
    if (x.matches('button')) x.title = t(x.dataset.label);
  });
  $$('[data-placeholder]', root).forEach((x) => (x.placeholder = t(x.dataset.placeholder)));
}
export function appearance() {
  let dark =
    prefs.theme === 'dark' ||
    (prefs.theme === 'system' && matchMedia('(prefers-color-scheme:dark)').matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  document.documentElement.dataset.density = prefs.editor.compact ? 'compact' : 'comfortable';
  if (document.documentElement.lang !== prefs.language)
    document.documentElement.lang = prefs.language;
  translate();
}
export function setPrefs(x) {
  prefs = normalize(x);
  let stored = true;
  try {
    localStorage.setItem(key, JSON.stringify(prefs));
  } catch {
    stored = false;
  }
  appearance();
  document.dispatchEvent(new CustomEvent('unp:preferenceschange'));
  return stored;
}
matchMedia('(prefers-color-scheme:dark)').addEventListener('change', appearance);
export function icon(name) {
  const span = document.createElement('span');
  span.innerHTML = `<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${paths[name] || paths.notes}</svg>`;
  return span;
}
export function icons(root = document) {
  $$('[data-icon]', root).forEach((el) => el.replaceChildren(icon(el.dataset.icon)));
}
export function node(tag, attrs = {}, ...children) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === undefined || v === null) continue;
    if (k === 'class') e.className = v;
    else if (k === 'text') e.textContent = v;
    else if (k === 'on') Object.entries(v).forEach(([event, fn]) => e.addEventListener(event, fn));
    else if (k === 'checked' || k === 'disabled' || k === 'hidden' || k === 'required')
      e[k] = Boolean(v);
    else if (k === 'value') e.value = v;
    else e.setAttribute(k, String(v));
  }
  for (const c of children.flat(Infinity)) {
    if (c !== null && c !== undefined)
      e.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
  return e;
}
export function btn(label, fn, opts = {}) {
  return node(
    'button',
    {
      type: 'button',
      class: opts.class || '',
      title: t(label),
      'aria-label': t(label),
      disabled: opts.disabled,
      on: { click: fn },
    },
    opts.icon ? icon(opts.icon) : null,
    opts.iconOnly ? null : t(label),
  );
}
export function options(select, items, value) {
  select.replaceChildren(...items.map((x) => node('option', { value: String(x[0]), text: x[1] })));
  select.value = String(value);
  return select;
}
export function field(label, name, value = '', type = 'text', attrs = {}) {
  const e = node(type === 'textarea' ? 'textarea' : 'input', {
    name,
    type: type === 'textarea' ? undefined : type,
    value,
    ...attrs,
  });
  if (type === 'textarea') e.value = value;
  return node('label', {}, node('span', { text: t(label) }), e);
}
export function chip(tag) {
  let dot = node('span', { class: 'chip-dot' });
  if (/^#[0-9a-f]{6}$/i.test(tag.color || '')) dot.style.setProperty('--tag', tag.color);
  return node('span', { class: 'chip' }, dot, tag.name);
}
export function notify(code) {
  $('#error-text').textContent = t(code);
  $('#error-region').hidden = false;
}
export function commonApiPath(path) {
  const [base, ...rest] = path.split('?');
  const q = rest.length ? '?' + rest.join('?') : '';
  if (base.startsWith('/api/v1/')) return path;
  if (base === '/notes/create') return '/api/v1/notes' + q;
  if (/^\/notes\/\d+\/update$/.test(base)) return '/api/v1' + base.replace(/\/update$/, '') + q;
  if (
    /^\/notes\/\d+\/(?:pin|favorite|delete|archive|restore|purge|folder|tags\/\d+)$/.test(base) ||
    /^\/(?:tags|folders|templates)\/(?:create|\d+\/(?:update|delete|use))$/.test(base) ||
    base === '/trash/empty'
  )
    return '/api/v1' + base + q;
  if (base === '/account/logout') return '/api/v1/logout' + q;
  if (base === '/api/chapter10') return '/api/v1/catalog' + q;
  if (
    /^\/api\/(?:workspace|home|tags|account(?:\/(?:password|export))?|tasks(?:\/(?:create|\d+\/(?:update|delete|complete)))?|calendar(?:\/(?:create|\d+\/(?:update|delete)))?|calculator(?:\/history(?:\/clear)?)?|units|convert)$/.test(
      base,
    )
  )
    return '/api/v1' + base.slice(4) + q;
  return path;
}
export async function api(path, data) {
  path = commonApiPath(path);
  let response;
  try {
    response = await fetch(path, {
      method: data === undefined ? 'GET' : 'POST',
      headers:
        data === undefined
          ? {}
          : {
              'X-Requested-With': 'XMLHttpRequest',
              'X-CSRF-Token': document.querySelector('meta[name="csrf-token"]')?.content || '',
            },
      body:
        data === undefined
          ? undefined
          : new URLSearchParams(Object.entries(data).map(([k, v]) => [k, v ?? ''])),
      cache: 'no-store',
      credentials: 'same-origin',
    });
  } catch {
    throw new Error('network');
  }
  let json;
  try {
    json = await response.json();
  } catch {
    throw new Error(
      response.status === 401
        ? 'auth_required'
        : response.status === 403
          ? 'csrf'
          : response.status === 404
            ? 'not_found'
            : 'database',
    );
  }
  if (!response.ok || json.ok === false) throw new Error(json.error || 'database');
  return json;
}
export async function safe(fn) {
  try {
    return await fn();
  } catch (e) {
    notify(e.message || 'network');
    return undefined;
  }
}
export function feedback(el) {
  if (!el || !el.animate || matchMedia('(prefers-reduced-motion:reduce)').matches) return;
  el.getAnimations().forEach((a) => a.cancel());
  el.animate(
    [
      { opacity: 0.72, transform: 'scale(.97)' },
      { opacity: 1, transform: 'scale(1)' },
    ],
    { duration: 180, easing: 'ease-out' },
  );
}

export function modal(title, fields, submit, action = 'save') {
  const d = $('#form-dialog'),
    form = $('#modal-form');
  $('#form-heading').textContent = t(title);
  const error = node('p', { class: 'inline-error', role: 'alert', hidden: true });
  const ok = node('button', { type: 'submit', class: 'primary', text: t(action) });
  form.replaceChildren(
    ...fields,
    error,
    node(
      'div',
      { class: 'form-actions' },
      btn('cancel', () => cancel()),
      ok,
    ),
  );
  const cancel = bindForm(d, form, t('discardForm'));
  form.onsubmit = async (e) => {
    e.preventDefault();
    if (ok.disabled) return;
    ok.disabled = true;
    error.hidden = true;
    d.setAttribute('aria-busy', 'true');
    const fieldsToLock = [...form.elements].filter((el) => !el.disabled);
    try {
      const data = Object.fromEntries(new FormData(form));
      for (const el of fieldsToLock) el.disabled = true;
      await submit(data);
      d.close();
    } catch (err) {
      error.textContent = t(err.message);
      error.hidden = false;
    } finally {
      for (const el of fieldsToLock) el.disabled = false;
      ok.disabled = false;
      d.removeAttribute('aria-busy');
    }
  };
  showDialog(d);
}
const japanDay = new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'Asia/Tokyo', year: 'numeric', month: '2-digit', day: '2-digit',
});
export function localDate(d) {
  // Calendar navigation passes a date-only local calendar value, not an instant.
  if (d === undefined) return japanDay.format(new Date());
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
export function dateLabel(v) {
  if (!v) return '';
  const raw = String(v).replace(' ', 'T');
  const d = new Date(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?$/.test(raw) ? raw + '+09:00' : raw);
  return Number.isNaN(d.getTime())
    ? String(v)
    : d.toLocaleString(getPrefs().language === 'ja' ? 'ja-JP' : 'en-US', {
        timeZone: 'Asia/Tokyo',
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });
}
export function initSettings() {
  appearance();
  icons();
  initDialogs();
  $('#error-close').onclick = () => ($('#error-region').hidden = true);
  const dialog = $('#settings-dialog');
  $('#settings-about').onclick = () => showDialog($('#about-dialog'));
  const theme = $('#theme');
  // Retain the native select as a no-JS fallback and preference binding.
  const choices = node('div', {
    class: 'theme-choices',
    role: 'group',
    'data-label': 'theme',
    'aria-label': t('theme'),
  });
  for (const option of theme.options) {
    const k = option.value;
    choices.append(
      node(
        'button',
        {
          type: 'button',
          'data-theme-choice': k,
          on: {
            click: () => {
              theme.value = k;
              theme.dispatchEvent(new Event('change', { bubbles: true }));
            },
          },
        },
        icon(k),
        node('span', { 'data-i18n': k, text: t(k) }),
      ),
    );
  }
  theme.parentElement.after(choices);
  theme.parentElement.hidden = true;
  const sync = () => {
    const p = getPrefs();
    theme.value = p.theme;
    $('#language').value = p.language;
    $('#autosave').checked = p.editor.autosave;
    $('#compact').checked = p.editor.compact;
    for (const button of choices.children)
      button.setAttribute('aria-pressed', String(button.dataset.themeChoice === p.theme));
  };
  document.addEventListener("unp:preferenceschange", sync);
  function apply(x) {
    const ok = setPrefs(x);
    const error = $('#prefs-error');
    error.hidden = ok;
    if (!ok) {
      error.textContent = t('prefsError');
      error.scrollIntoView({ block: 'nearest' });
    }
    sync();
  }
  $('#settings-open').onclick = () => {
    sync();
    showDialog(dialog);
  };
  for (const id of ['theme', 'language', 'autosave', 'compact']) {
    $('#' + id).onchange = () =>
      apply({
        theme: theme.value,
        language: $('#language').value,
        editor: { autosave: $('#autosave').checked, compact: $('#compact').checked },
      });
  }
  $('#settings-reset').onclick = () => {
    if (confirm(t('confirmReset'))) apply(defaults);
  };
  $('#settings-export').onclick = () => {
    const url = URL.createObjectURL(
      new Blob([JSON.stringify(prefs, null, 2)], { type: 'application/json' }),
    );
    node('a', { href: url, download: 'ultimate-notepad-settings.json' }).click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  $('#settings-import').onclick = () => $('#settings-file').click();
  $('#settings-file').onchange = async (e) => {
    try {
      const file = e.target.files[0];
      if (!file) return;
      if (file.size > 100000) throw new Error();
      const x = JSON.parse(await file.text());
      if (
        x?.version !== 1 ||
        !['system', 'light', 'dark'].includes(x.theme) ||
        !['ja', 'en'].includes(x.language) ||
        typeof x.editor?.autosave !== 'boolean' ||
        typeof x.editor?.compact !== 'boolean'
      )
        throw new Error();
      apply(x);
    } catch {
      const error = $('#prefs-error');
      error.hidden = false;
      error.textContent = t('invalidPrefs');
      error.scrollIntoView({ block: 'nearest' });
    } finally {
      e.target.value = '';
    }
  };
}
