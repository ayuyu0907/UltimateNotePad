/**
 * UltimateNotePad UI controller
 * Search, dialogs, and date display share a single DOM-ready entry point.
 * Autosave remains a separate module because it owns its retry/queue lifecycle.
 */
(() => {
  "use strict";

  const select = (selector, scope = document) => scope.querySelector(selector);
  const selectAll = (selector, scope = document) => scope.querySelectorAll(selector);

  // Keep the modal's animation and focus behavior in one place.
  function bindDialog({ id, openers, closers, initialFocus, resetOnOpen = false, animateClose = false }) {
    const dialog = select(id);
    if (!dialog) return;

    const form = select("form", dialog);
    const openButtons = openers.map((id) => select(id)).filter(Boolean);
    const closeButtons = closers.map((id) => select(id)).filter(Boolean);
    const reduceMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)");
    let closeTimer = null;
    let lastOpener = null;

    function openDialog(opener) {
      if (dialog.open) return;
      if (closeTimer !== null) {
        window.clearTimeout(closeTimer);
        closeTimer = null;
      }
      delete dialog.dataset.closing;
      if (resetOnOpen) form?.reset();
      lastOpener = opener;
      dialog.showModal();
      select(initialFocus, dialog)?.focus();
    }

    function closeDialog() {
      if (!dialog.open || Object.hasOwn(dialog.dataset, "closing")) return;
      if (!animateClose || reduceMotion?.matches) {
        dialog.close();
        return;
      }
      dialog.dataset.closing = "";
      closeTimer = window.setTimeout(() => {
        closeTimer = null;
        if (dialog.open) dialog.close();
      }, 200);
    }

    openButtons.forEach((button) => {
      button.addEventListener("click", () => openDialog(button));
    });
    closeButtons.forEach((button) => {
      button.addEventListener("click", closeDialog);
    });

    // Only a click outside the dialog's visible rectangle closes it.
    dialog.addEventListener("click", (event) => {
      if (event.target !== dialog) return;
      const rect = dialog.getBoundingClientRect();
      const outside = event.clientX < rect.left || event.clientX > rect.right ||
        event.clientY < rect.top || event.clientY > rect.bottom;
      if (outside) closeDialog();
    });

    if (animateClose) {
      dialog.addEventListener("cancel", (event) => {
        event.preventDefault();
        closeDialog();
      });
    }
    dialog.addEventListener("close", () => {
      if (closeTimer !== null) {
        window.clearTimeout(closeTimer);
        closeTimer = null;
      }
      delete dialog.dataset.closing;
      lastOpener?.focus();
    });
  }

  function initDialogs() {
    bindDialog({
      id: "#create-note-dialog",
      openers: ["#create-note-open", "#welcome-create-note"],
      closers: ["#create-note-close", "#create-note-cancel"],
      initialFocus: "#create-title",
      resetOnOpen: true,
      animateClose: true
    });
    bindDialog({
      id: "#delete-note-dialog",
      openers: ["#delete-note-open"],
      closers: ["#delete-note-cancel"],
      initialFocus: "#delete-note-cancel"
    });
  }

  // UNP_SIDEBAR_REFINEMENT_V1: native GET form, no background search requests.
  function initSearch() {
    const form = select("#note-search-form");
    const sort = select("#note-sort");
    const input = select("#note-search");
    const clear = select("#unp-search-clear");
    if (!form || !sort || !input || !clear) return;
    const appliedQuery = input.defaultValue;
    form.dataset.enhanced = "true";
    const updateClear = () => { clear.hidden = input.value.length === 0; };
    updateClear();
    input.addEventListener("input", updateClear);
    sort.addEventListener("change", () => form.requestSubmit());
    clear.addEventListener("click", () => {
      input.value = "";
      updateClear();
      input.focus({preventScroll: true});
      // Clear applied search results, not just the input. If the text was
      // only a draft, no navigation is required.
      if (appliedQuery !== "") form.requestSubmit();
    });
    document.addEventListener("keydown", event => {
      if (event.key !== "/" || event.defaultPrevented || event.isComposing ||
          event.repeat || event.ctrlKey || event.altKey || event.metaKey || event.shiftKey) return;
      if (document.querySelector("dialog[open]")) return;
      const target = event.target;
      if (target instanceof Element && (target.closest("input, textarea, select, button, a, [contenteditable]:not([contenteditable='false']), [role='textbox']") || target.isContentEditable)) return;
      event.preventDefault();
      input.focus();
      input.select();
    });
    window.addEventListener("pageshow", updateClear);
  }

  // Existing DB values are interpreted as UTC, and displayed in Tokyo time.
  const jstFormatter = new Intl.DateTimeFormat("ja-JP", {
    timeZone: "Asia/Tokyo",
    year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", hourCycle: "h23"
  });

  function parseUTC(value) {
    if (!value) return null;
    const match = String(value).trim().match(
      /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})(?::(\d{2}))?(?:Z)?$/
    );
    if (!match) return null;
    const [, year, month, day, hour, minute, second = "00"] = match;
    const date = new Date(`${year}-${month}-${day}T${hour}:${minute}:${second}Z`);
    if (!Number.isFinite(date.getTime())) return null;
    if (date.getUTCFullYear() !== Number(year) ||
        date.getUTCMonth() + 1 !== Number(month) ||
        date.getUTCDate() !== Number(day) ||
        date.getUTCHours() !== Number(hour) ||
        date.getUTCMinutes() !== Number(minute) ||
        date.getUTCSeconds() !== Number(second)) return null;
    return date;
  }

  function formatJST(date) {
    const parts = Object.fromEntries(jstFormatter.formatToParts(date)
      .filter((part) => part.type !== "literal")
      .map((part) => [part.type, part.value]));
    return `${parts.year}/${parts.month}/${parts.day} ${parts.hour}:${parts.minute}`;
  }

  function initDates(scope = document) {
    for (const element of selectAll("[data-utc]", scope)) {
      const date = parseUTC(element.dataset.utc);
      if (!date) continue;
      const display = formatJST(date);
      element.textContent = element.classList.contains("last-updated")
        ? `最終更新：${display}` : display;
      if (element.tagName === "TIME") element.dateTime = date.toISOString();
      element.title = `${display} (JST)`;
    }
  }

  window.UNPFormatDates = initDates;
  function init() {
    initDialogs();
    initSearch();
    initDates();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init, { once: true });
  } else {
    init();
  }
})();

/* UNP_SETTINGS_MODULE_BEGIN */
/*
 * UltimateNotePad — Preferences, theme, locale, and settings UI (v1)
 * Bundled into static/js/app.js by install_settings.py. No new runtime JS files.
 * Account sync is intentionally NOT implemented. Preferences remain local-only.
 */
(() => {
  'use strict';

  const KEY = 'unp.preferences.v1';
  const DEFAULT = Object.freeze({
    version: 1,
    theme: 'system',
    language: 'ja',
    editor: { autosave: true, compact: false }
  });

  const messages = {
    ja: {
      'settings.open':'設定を開く', 'settings.title':'設定',
      'settings.subtitle':'UltimateNotePadの使い方をカスタマイズ',
      'settings.close':'設定を閉じる',
      'settings.appearance':'外観と言語', 'settings.editor':'エディター',
      'settings.data':'データと同期',
      'theme.heading':'テーマ', 'theme.help':'画面の配色を選択します。',
      'theme.system':'システム設定', 'theme.light':'ライト', 'theme.dark':'ダーク',
      'language.heading':'表示言語', 'language.help':'画面の固定メッセージに適用されます。メモの内容は翻訳しません。',
      'language.ja':'日本語', 'language.en':'English（英語）',
      'editor.autosave':'自動保存',
      'editor.autosaveHelp':'入力停止から約1秒後に保存します。無効の場合は手動保存してください。',
      'editor.compact':'コンパクトな編集画面',
      'editor.compactHelp':'右側の編集領域の余白を小さくします。',
      'editor.notes':'編集設定はこの端末のみに保存されます。',
      'data.local':'現在はローカル設定',
      'data.localDesc':'設定はこのブラウザにのみ保存されます。メモ本体は既存のSQLiteデータベースに保存されます。',
      'data.export':'設定をエクスポート',
      'data.import':'設定をインポート',
      'data.reset':'初期設定に戻す',
      'data.sync':'将来のアカウント同期',
      'data.syncDesc':'アカウント・端末間同期は未実装です。ログイン、クラウド同期、メモのバックアップが有効になったわけではありません。',
      'data.exportSuccess':'設定ファイルを出力しました。',
      'data.importSuccess':'設定を読み込みました。',
      'data.importError':'設定ファイルを読み込めません。有効なJSONを選択してください。',
      'data.resetSuccess':'設定を初期化しました。',
      'data.resetConfirm':'すべての表示設定を初期状態に戻しますか？（メモは削除されません）',
      'settings.saved':'設定を保存しました。',
      'nav.all':'すべてのメモ', 'nav.notes':'メモ',
      'nav.emptyTitle':'メモはまだありません',
      'nav.emptyDesc':'右上の「＋」から最初のメモを作成しましょう。',
      'nav.emptySearchTitle':'該当するメモはありません',
      'nav.emptySearchDesc':'検索条件を変更してもう一度お試しください。',
      'nav.searchLabel':'メモを検索', 'nav.searchPlaceholder':'タイトル・本文を検索...',
      'nav.search':'検索', 'nav.sortLabel':'並べ替え',
      'nav.sortNew':'新しい順','nav.sortOld':'古い順', 'nav.sortTitle':'タイトル順',
      'nav.sortHelp':'更新日時またはタイトルで並べ替え', 'nav.clear':'検索をクリア',
      'nav.selectNote':'メモを選択してください',
      'editor.lastUpdated':'最終更新：',
      'editor.titleLabel':'メモのタイトル','editor.titlePlaceholder':'無題のメモ',
      'editor.contentLabel':'メモの本文','editor.contentPlaceholder':'ここにメモを書き始めましょう...',
      'editor.delete':'ゴミ箱に移動','editor.save':'変更を保存',
      'editor.welcomeTitle':'書き留める、整理する。',
      'editor.welcomeBody':'左側からメモを選ぶか、新しいメモを作成してください。',
      'editor.welcomeCreate':'＋ 新しいメモを作成',
      'editor.footer':'入力内容は自動的に保存されます。手動保存も利用できます。',
      'editor.footerManual':'自動保存は無効です。変更は「変更を保存」で保存してください。',
      'create.title':'新しいメモ','create.subtitle':'アイデアを書き留めましょう。',
      'create.labelTitle':'タイトル','create.labelContent':'本文（任意）',
      'create.placeholderTitle':'例：今日の授業ノート','create.placeholderContent':'メモの内容を入力...',
      'create.cancel':'キャンセル','create.submit':'＋ メモを作成',
      'delete.title':'ゴミ箱に移動しますか？','delete.description':'「{title}」をゴミ箱に移動します。後から復元できます。',
      'delete.cancel':'キャンセル','delete.confirm':'ゴミ箱に移動',
      'save.saved':'保存済み','save.saving':'保存中...','save.dirty':'未保存の変更',
      'save.error':'保存失敗','save.retry':'再試行中 ({number}/{max})',
      'save.reconnected':'再接続しました','save.emptyTitle':'タイトルを入力してください',
      'accessibility.openSettings':'設定',
      'accessibility.newNote':'新しいメモを作成', 'accessibility.close':'閉じる',
      'accessibility.noteList':'メモ一覧', 'accessibility.editor':'メモ編集画面',
      'accessibility.bold':'太字（後日実装）','accessibility.italic':'斜体（後日実装）',
      'accessibility.underline':'下線（後日実装）','accessibility.heading':'見出し（後日実装）',
      'accessibility.list':'箇条書き（後日実装）',
      'favorite.all':'すべて','favorite.label':'お気に入り','favorite.filter':'メモの表示範囲',
      'favorite.on':'お気に入りに登録','favorite.off':'お気に入りから解除',
      'favorite.emptyTitle':'お気に入りはありません','favorite.emptyDesc':'すべてのメモから星を選択してください。',
      'favorite.actionError':'状態を確認できません。メモを保存してからページを再読み込みしてください。',
      "tag.all":"すべてのタグ",
      "tag.filter":"タグで絞り込む",
      "tag.manage":"タグ管理",
      "tag.assign":"メモのタグ",
      "tag.name":"タグ名",
      "tag.color":"色",
      "tag.create":"タグを作成",
      "tag.save":"変更を保存",
      "tag.cancel":"キャンセル",
      "tag.edit":"編集",
      "tag.delete":"削除",
      "tag.deleteConfirm":"「{name}」を削除しますか？メモ本体は削除されません。",
      "tag.empty":"タグはまだありません",
      "tag.emptyAssign":"タグ管理からタグを作成してください。",
      "tag.noNote":"選択中のメモがありません。",
      "tag.emptyTitle":"該当するメモはありません",
      "tag.emptyDesc":"タグや検索条件を変更してください。",
      "tag.error.invalid":"タグ名（1〜40文字）と色を確認してください。",
      "tag.error.duplicate":"同じ名前のタグが存在します。",
      "tag.error.not_found":"対象が見つかりません。",
      "tag.error.database":"データベースエラーが発生しました。",
      "tag.error.uncertain":"状態を確認できません。メモを保存してから再読み込みしてください。",
      "chapter.organize":"整理",
      "chapter.folders":"フォルダー",
      "chapter.templates":"テンプレート",
      "chapter.name":"名前",
      "chapter.add":"追加",
      "chapter.manage":"管理",
      "chapter.active":"メモ",
      "chapter.archive":"保管済み",
      "chapter.trash":"ゴミ箱",
      "chapter.allFolders":"すべてのフォルダー",
      "chapter.unfiled":"未分類",
      "chapter.move":"フォルダー移動",
      "chapter.archiveAction":"アーカイブ",
      "chapter.unarchive":"アーカイブ解除",
      "chapter.restore":"復元",
      "chapter.purge":"完全削除",
      "chapter.emptyTrash":"ゴミ箱を空にする",
      "chapter.copy":"編集中のメモをコピー",
      "chapter.use":"使用",
      "chapter.empty":"まだ登録されていません",
      "chapter.deleteFolder":"フォルダーを削除しますか？メモは未分類に移動します。",
      "chapter.deleteTemplate":"テンプレートを削除しますか？作成済みメモは残ります。",
      "chapter.emptyConfirm":"すべてのゴミ箱内メモを完全削除しますか？復元できません。",
      "chapter.purgeConfirm":"このメモを完全削除しますか？復元できません。",
      "chapter.saveFirst":"編集中の変更を保存してから操作してください。",
      "chapter.duplicate":"同じ名前が存在します。",
      "chapter.invalid":"入力値を確認してください。",
      "chapter.notFound":"対象が見つかりません。",
      "chapter.trashTitle":"ゴミ箱にメモはありません",
      "chapter.trashDesc":"復元・完全削除ができます。",
      "chapter.archiveTitle":"アーカイブ済みのメモはありません",
      "chapter.archiveDesc":"アーカイブするとここに表示されます。",
      "chapter.folderTitle":"該当するメモはありません",
      "chapter.folderDesc":"フォルダーや検索条件を変更してください。",
      'pin.label':'ピン留め', 'pin.on':'ピン留めする', 'pin.off':'ピン留めを解除',
      'pin.saving':'ピン留めを更新中…', 'pin.pinned':'ピン留めしました', 'pin.unpinned':'ピン留めを解除しました',
      'pin.error':'状態を確認できません。メモを保存してからページを再読み込みしてください。',
    },
    en: {
      'settings.open':'Open settings', 'settings.title':'Settings',
      'settings.subtitle':'Customize your UltimateNotePad experience',
      'settings.close':'Close settings',
      'settings.appearance':'Appearance & language','settings.editor':'Editor',
      'settings.data':'Data & sync',
      'theme.heading':'Theme','theme.help':'Choose the color scheme for the app.',
      'theme.system':'Use system setting','theme.light':'Light','theme.dark':'Dark',
      'language.heading':'Display language','language.help':'Changes interface labels only. Your note contents are never translated.',
      'language.ja':'日本語 (Japanese)','language.en':'English',
      'editor.autosave':'Autosave',
      'editor.autosaveHelp':'Save about one second after typing stops. When off, use Save changes.',
      'editor.compact':'Compact editor layout',
      'editor.compactHelp':'Reduce padding inside the editor panel.',
      'editor.notes':'Editor preferences are stored on this device only.',
      'data.local':'Local settings only',
      'data.localDesc':'Preferences are saved only in this browser. Notes still live in the existing SQLite database.',
      'data.export':'Export preferences',
      'data.import':'Import preferences',
      'data.reset':'Reset preferences',
      'data.sync':'Future account sync',
      'data.syncDesc':'Accounts and cross-device sync are not implemented. This does not enable login, cloud sync or note backups.',
      'data.exportSuccess':'Preferences file exported.',
      'data.importSuccess':'Preferences imported.',
      'data.importError':'Cannot read this preferences file. Select a valid JSON file.',
      'data.resetSuccess':'Preferences reset to defaults.',
      'data.resetConfirm':'Reset display preferences to defaults? (Notes will not be deleted.)',
      'settings.saved':'Settings saved.',
      'nav.all':'All notes','nav.notes':'Notes',
      'nav.emptyTitle':'No notes yet',
      'nav.emptyDesc':'Use the + button above to create your first note.',
      'nav.emptySearchTitle':'No matching notes',
      'nav.emptySearchDesc':'Try changing your search filters.',
      'nav.searchLabel':'Search notes','nav.searchPlaceholder':'Search titles and content...',
      'nav.search':'Search','nav.sortLabel':'Sort by',
      'nav.sortNew':'Newest','nav.sortOld':'Oldest','nav.sortTitle':'Title',
      'nav.sortHelp':'Sort by last update or title', 'nav.clear':'Clear search',
      'nav.selectNote':'Select a note',
      'editor.lastUpdated':'Last updated: ',
      'editor.titleLabel':'Note title','editor.titlePlaceholder':'Untitled note',
      'editor.contentLabel':'Note content','editor.contentPlaceholder':'Start writing your note...',
      'editor.delete':'Move to trash','editor.save':'Save changes',
      'editor.welcomeTitle':'Capture it. Organize it.',
      'editor.welcomeBody':'Choose a note on the left or create a new note.',
      'editor.welcomeCreate':'+ Create a new note',
      'editor.footer':'Your changes are saved automatically. You can also save manually.',
      'editor.footerManual':'Autosave is off. Use “Save changes” to save edits.',
      'create.title':'New note','create.subtitle':'Capture an idea while it is fresh.',
      'create.labelTitle':'Title','create.labelContent':'Content (optional)',
      'create.placeholderTitle':'e.g. Today’s class notes','create.placeholderContent':'Write a note...',
      'create.cancel':'Cancel','create.submit':'+ Create note',
      'delete.title':'Move to trash?','delete.description':'Move “{title}” to trash? You can restore it later.',
      'delete.cancel':'Cancel','delete.confirm':'Move to trash',
      'save.saved':'Saved','save.saving':'Saving...','save.dirty':'Unsaved changes',
      'save.error':'Save failed','save.retry':'Retrying ({number}/{max})',
      'save.reconnected':'Reconnected','save.emptyTitle':'Please enter a title',
      'accessibility.openSettings':'Settings',
      'accessibility.newNote':'Create new note','accessibility.close':'Close',
      'accessibility.noteList':'Notes list', 'accessibility.editor':'Note editor',
      'accessibility.bold':'Bold (planned)','accessibility.italic':'Italic (planned)',
      'accessibility.underline':'Underline (planned)','accessibility.heading':'Heading (planned)',
      'accessibility.list':'Bulleted list (planned)',
      'favorite.all':'All','favorite.label':'Favorites','favorite.filter':'Note collection',
      'favorite.on':'Add to favorites','favorite.off':'Remove from favorites',
      'favorite.emptyTitle':'No favorites yet','favorite.emptyDesc':'Choose a star in All notes.',
      'favorite.actionError':'Could not confirm note state. Save your note, then reload the page.',
      "tag.all":"All tags",
      "tag.filter":"Filter by tag",
      "tag.manage":"Manage tags",
      "tag.assign":"Note tags",
      "tag.name":"Tag name",
      "tag.color":"Color",
      "tag.create":"Create tag",
      "tag.save":"Save changes",
      "tag.cancel":"Cancel",
      "tag.edit":"Edit",
      "tag.delete":"Delete",
      "tag.deleteConfirm":"Delete “{name}”? Notes will not be deleted.",
      "tag.empty":"No tags yet",
      "tag.emptyAssign":"Create a tag in Manage tags first.",
      "tag.noNote":"No note selected.",
      "tag.emptyTitle":"No matching notes",
      "tag.emptyDesc":"Try changing your tag or search filters.",
      "tag.error.invalid":"Check the name (1–40 characters) and color.",
      "tag.error.duplicate":"A tag with this name already exists.",
      "tag.error.not_found":"The item was not found.",
      "tag.error.database":"A database error occurred.",
      "tag.error.uncertain":"Could not confirm the state. Save your note, then reload.",
      "chapter.organize":"Organize",
      "chapter.folders":"Folders",
      "chapter.templates":"Templates",
      "chapter.name":"Name",
      "chapter.add":"Add",
      "chapter.manage":"Manage",
      "chapter.active":"Notes",
      "chapter.archive":"Archive",
      "chapter.trash":"Trash",
      "chapter.allFolders":"All folders",
      "chapter.unfiled":"Unfiled",
      "chapter.move":"Move to folder",
      "chapter.archiveAction":"Archive",
      "chapter.unarchive":"Unarchive",
      "chapter.restore":"Restore",
      "chapter.purge":"Delete permanently",
      "chapter.emptyTrash":"Empty trash",
      "chapter.copy":"Copy current note",
      "chapter.use":"Use",
      "chapter.empty":"Nothing here yet",
      "chapter.deleteFolder":"Delete this folder? Notes will become unfiled.",
      "chapter.deleteTemplate":"Delete this template? Existing notes are kept.",
      "chapter.emptyConfirm":"Permanently delete every note in trash? This cannot be undone.",
      "chapter.purgeConfirm":"Permanently delete this note? This cannot be undone.",
      "chapter.saveFirst":"Save your edits before continuing.",
      "chapter.duplicate":"This name already exists.",
      "chapter.invalid":"Check the input.",
      "chapter.notFound":"Item not found.",
      "chapter.trashTitle":"Trash is empty",
      "chapter.trashDesc":"Restore or permanently delete notes here.",
      "chapter.archiveTitle":"No archived notes",
      "chapter.archiveDesc":"Archived notes appear here.",
      "chapter.folderTitle":"No matching notes",
      "chapter.folderDesc":"Try changing the folder or filters.",
      'pin.label':'Pin note', 'pin.on':'Pin note', 'pin.off':'Unpin note',
      'pin.saving':'Updating pin…', 'pin.pinned':'Note pinned', 'pin.unpinned':'Note unpinned',
      'pin.error':'Could not confirm pin state. Save your note, then reload the page.',
    }
  };

  // This adapter is the only persistence boundary. Future API-based account
  // synchronization can replace this implementation without changing UI logic.
  const storage = {
    read() {
      try { return JSON.parse(window.localStorage.getItem(KEY) || 'null'); }
      catch { return null; }
    },
    write(value) {
      try { window.localStorage.setItem(KEY, JSON.stringify(value)); return true; }
      catch { return false; }
    }
  };
  function normalize(value) {
    const v = value && typeof value === 'object' && !Array.isArray(value) ? value : {};
    const e = v.editor && typeof v.editor === 'object' && !Array.isArray(v.editor) ? v.editor : {};
    return {
      version: 1,
      theme: ['system', 'light', 'dark'].includes(v.theme) ? v.theme : DEFAULT.theme,
      language: ['ja', 'en'].includes(v.language) ? v.language : DEFAULT.language,
      editor: {
        autosave: typeof e.autosave === 'boolean' ? e.autosave : DEFAULT.editor.autosave,
        compact: typeof e.compact === 'boolean' ? e.compact : DEFAULT.editor.compact
      }
    };
  }
  let prefs = normalize(storage.read());
  const t = (key, params = {}) => {
    const entry = messages[prefs.language][key] ?? messages.ja[key] ?? key;
    return entry.replace(/\{(\w+)\}/g, (_, name) => String(params[name] ?? ''));
  };
  function updateAppearance() {
    const osDark = window.matchMedia?.('(prefers-color-scheme: dark)')?.matches ?? false;
    const dark = prefs.theme === 'dark' || (prefs.theme === 'system' && osDark);
    document.documentElement.dataset.theme = dark ? 'dark' : 'light';
    document.documentElement.dataset.density = prefs.editor.compact ? 'compact' : 'comfortable';
    document.documentElement.lang = prefs.language;
    document.documentElement.style.colorScheme = dark ? 'dark' : 'light';
  }
  function statusText(state, original = '') {
    const retryMatch = /(?:再試行中|Retrying)\s*\((\d+)\/(\d+)\)/.exec(original);
    if (retryMatch) return t('save.retry', { number: retryMatch[1], max: retryMatch[2] });
    if (/再接続|Reconnected/.test(original)) return t('save.reconnected');
    if (/タイトルを入力|enter a title/.test(original)) return t('save.emptyTitle');
    return t({saved:'save.saved',saving:'save.saving',dirty:'save.dirty',error:'save.error'}[state] || 'save.saved');
  }
  function get() { return normalize(prefs); }
  function broadcast() {
    updateAppearance();
    updateTranslatedUI();
    window.dispatchEvent(new CustomEvent('unp:preferenceschange', {detail: get()}));
  }
  function set(value) {
    prefs = normalize(value);
    storage.write(prefs);
    broadcast();
  }
  window.UNPSettings = Object.freeze({ get, set, translate:t, statusText, storageVersion:1 });

  const $ = (query, parent = document) => parent.querySelector(query);
  const $$ = (query, parent = document) => [...parent.querySelectorAll(query)];
  const labels = [
    ['.section-heading > span:first-child','nav.notes'],
    ['.search-wrap label[for="note-search"]','nav.searchLabel'],
    ['.note-filter__label[for="note-search"]','nav.searchLabel'],
    ['.unp-search-submit-label','nav.search'],
    ['.search-wrap label[for="note-sort"]','nav.sortLabel'],
    ['.note-filter__label[for="note-sort"]','nav.sortLabel'],
    ['#note-sort option[value="new"]','nav.sortNew'],
    ['#note-sort option[value="old"]','nav.sortOld'],
    ['#note-sort option[value="title"]','nav.sortTitle'],
    ['.mode-label','nav.selectNote'],
    ['.note-edit-form label[for="note-title"]','editor.titleLabel'],
    ['.note-edit-form label[for="note-content"]','editor.contentLabel'],
    ['#delete-note-open','editor.delete'],
    ['.note-edit-form .save-button','editor.save'],
    ['.welcome-editor h1','editor.welcomeTitle'],
    ['.welcome-editor p','editor.welcomeBody'],
    ['#welcome-create-note','editor.welcomeCreate'],
    ['#create-note-heading','create.title'],
    ['.dialog-header p','create.subtitle'],
    ['.dialog-field label[for="create-title"]','create.labelTitle'],
    ['.dialog-field label[for="create-content"]','create.labelContent'],
    ['#create-note-cancel','create.cancel'],
    ['.dialog-submit','create.submit'],
    ['#delete-note-heading','delete.title'],
    ['#delete-note-cancel','delete.cancel'],
    ['.delete-confirm','delete.confirm'],
  ];
  const placeholders = [
    ['#note-search','nav.searchLabel'],
    ['#note-title','editor.titlePlaceholder'],
    ['#note-content','editor.contentPlaceholder'],
    ['#create-title','create.placeholderTitle'],
    ['#create-content','create.placeholderContent'],
  ];

  let currentDeletionTitle = null;
  function updateTranslatedUI() {
    for (const [selector, key] of labels) {
      const el = $(selector);
      if (!el) continue;
      // Retain markup (e.g. the required-field asterisk in create title labels).
      if (el.matches('label') && el.querySelector('span')) {
        const node = [...el.childNodes].find(n => n.nodeType === Node.TEXT_NODE);
        if (node) node.textContent = t(key) + ' ';
      } else {
        el.textContent = t(key);
      }
    }
    for (const [selector, key] of placeholders) {
      const el = $(selector);
      if (el) el.placeholder = t(key);
    }
    const searchSubmit = $('.note-filter__button');
    if (searchSubmit) searchSubmit.title = t('nav.search');
    const searchInput = $('#note-search');
    if (searchInput) searchInput.title = t('nav.searchPlaceholder');
    const searchClear = $('#unp-search-clear');
    if (searchClear) {
      searchClear.title = t('nav.clear');
      searchClear.setAttribute('aria-label', t('nav.clear'));
    }
    const searchSort = $('#note-sort');
    if (searchSort) searchSort.title = t('nav.sortHelp');
    const open = $('#unp-settings-open');
    if (open) { open.setAttribute('aria-label', t('settings.open')); open.title=t('settings.open'); }
    const close = $('#unp-settings-close');
    if (close) close.setAttribute('aria-label', t('settings.close'));
    const noteOpen = $('#create-note-open');
    if (noteOpen) {
      noteOpen.setAttribute('aria-label', t('accessibility.newNote'));
      noteOpen.title = t('accessibility.newNote');
    }
    const createClose = $('#create-note-close');
    if (createClose) createClose.setAttribute('aria-label', t('accessibility.close'));
    const sidebar = $('.sidebar');
    if (sidebar) sidebar.setAttribute('aria-label', t('accessibility.noteList'));
    const noteList = $('.note-list');
    if (noteList) noteList.setAttribute('aria-label', t('nav.notes'));
    const editorPanel = $('.editor-panel');
    if (editorPanel) editorPanel.setAttribute('aria-label', t('accessibility.editor'));
    $$('.editor-toolbar button[title]').forEach((button, i) => {
      const keys = ['accessibility.bold','accessibility.italic','accessibility.underline',
                    'accessibility.heading','accessibility.list'];
      if (keys[i]) button.title = t(keys[i]);
    });
    for (const el of $$('[data-unp-i18n]')) {
      el.textContent = t(el.dataset.unpI18n);
    }
    const crumb = $('.breadcrumb');
    if (crumb) {
      const tail = [...crumb.childNodes].reverse().find(n => n.nodeType === Node.TEXT_NODE);
      if (tail) tail.textContent = ` ${t('nav.notes')}`;
    }
    const empty = $('.empty-list');
    if (empty) {
      const hasSearch = Boolean($('#note-search')?.value.trim());
      const heading = $('strong', empty);
      const hint = $('span:last-child', empty);
      if (heading) heading.textContent = t(hasSearch ? 'nav.emptySearchTitle' : 'nav.emptyTitle');
      if (hint) hint.textContent = t(hasSearch ? 'nav.emptySearchDesc' : 'nav.emptyDesc');
    }
    const status = $('#save-status');
    if (status) status.textContent = statusText(status.dataset.state || 'saved', status.textContent);
    const updated = $('.last-updated');
    if (updated) {
      const display = updated.textContent.replace(/^(最終更新[：:]|Last updated:)\s*/, '').trim();
      updated.textContent = t('editor.lastUpdated') + display;
    }
    const footer = $('.workspace-footer');
    if (footer && $('.note-edit-form')) footer.textContent = t(prefs.editor.autosave ? 'editor.footer' : 'editor.footerManual');
    const deleteDescription = $('#delete-note-description');
    if (deleteDescription) {
      if (currentDeletionTitle === null) {
        const original = deleteDescription.textContent.trim();
        const match = original.match(/^「([\s\S]*)」を(?:削除します|ゴミ箱に移動します)/);
        currentDeletionTitle = match ? match[1] : '';
      }
      if (currentDeletionTitle) deleteDescription.textContent = t('delete.description', {title:currentDeletionTitle});
    }
    $$('input[name="unp-theme"]').forEach(el => {el.checked = el.value === prefs.theme;});
    const language = $('#unp-language');
    if (language) language.value = prefs.language;
    const autosave = $('#unp-autosave');
    if (autosave) autosave.checked = prefs.editor.autosave;
    const compact = $('#unp-compact');
    if (compact) compact.checked = prefs.editor.compact;
  }

  function init() {
    updateAppearance();
    updateTranslatedUI();
    const dialog = $('#unp-settings-dialog');
    const open = $('#unp-settings-open');
    const close = $('#unp-settings-close');
    if (!dialog || !open || !close) return;
    let lastFocus = null;
    open.addEventListener('click', () => {
      lastFocus = document.activeElement;
      dialog.showModal();
      const selectedTab = $('[role="tab"][aria-selected="true"]', dialog);
      selectedTab?.focus();
    });
    close.addEventListener('click', () => dialog.close());
    dialog.addEventListener('close', () => lastFocus?.focus?.());
    dialog.addEventListener('click', (event) => {
      if (event.target !== dialog) return;
      const rect = dialog.getBoundingClientRect();
      if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) dialog.close();
    });

    const tabs = $$('[role="tab"]', dialog);
    function selectTab(tab, focus = false) {
      tabs.forEach(item => {
        const active = item === tab;
        item.setAttribute('aria-selected', String(active));
        item.tabIndex = active ? 0 : -1;
      });
      $$('[role="tabpanel"]', dialog).forEach(panel => {panel.hidden = panel.id !== tab.getAttribute('aria-controls');});
      if (focus) tab.focus();
    }
    tabs.forEach((tab, i) => {
      tab.addEventListener('click', () => selectTab(tab));
      tab.addEventListener('keydown', (event) => {
        const next = event.key === 'ArrowRight' || event.key === 'ArrowDown' ? i + 1 :
          event.key === 'ArrowLeft' || event.key === 'ArrowUp' ? i - 1 :
          event.key === 'Home' ? 0 : event.key === 'End' ? tabs.length - 1 : null;
        if (next === null) return;
        event.preventDefault();
        selectTab(tabs[(next + tabs.length) % tabs.length], true);
      });
    });

    $$('input[name="unp-theme"]',dialog).forEach(input => input.addEventListener('change', () => {
      if (input.checked) set({...prefs, theme: input.value});
    }));
    $('#unp-language')?.addEventListener('change', event => set({...prefs, language: event.target.value}));
    $('#unp-autosave')?.addEventListener('change', event => set({...prefs, editor:{...prefs.editor, autosave:event.target.checked}}));
    $('#unp-compact')?.addEventListener('change', event => set({...prefs, editor:{...prefs.editor, compact:event.target.checked}}));

    const feedback = $('#unp-settings-feedback');
    const notify = key => {if (feedback) feedback.textContent=t(key);};
    $('#unp-reset')?.addEventListener('click', () => {
      if (!window.confirm(t('data.resetConfirm'))) return;
      set(DEFAULT);
      notify('data.resetSuccess');
    });
    $('#unp-export')?.addEventListener('click', () => {
      const blob = new Blob([JSON.stringify(get(), null, 2) + '\n'], {type:'application/json'});
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'UltimateNotePad-preferences.json';
      document.body.append(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      notify('data.exportSuccess');
    });
    const file = $('#unp-import-file');
    $('#unp-import')?.addEventListener('click', () => file?.click());
    file?.addEventListener('change', async () => {
      const candidate = file.files?.[0];
      file.value='';
      if (!candidate) return;
      if (candidate.size > 100_000) { notify('data.importError'); return; }
      try {
        const json = JSON.parse(await candidate.text());
        if (!json || json.version !== 1 || typeof json !== 'object' || Array.isArray(json)) throw new Error('schema version');
        set(json);
        notify('data.importSuccess');
      } catch (error) {
        console.warn('Preferences import failed', error);
        notify('data.importError');
      }
    });

    const mq = window.matchMedia?.('(prefers-color-scheme: dark)');
    mq?.addEventListener?.('change', () => {if (prefs.theme === 'system') updateAppearance();});
    window.addEventListener('storage', event => {
      if (event.key === KEY) {prefs = normalize(storage.read()); broadcast();}
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, {once:true});
  else init();
})();
/* UNP_SETTINGS_MODULE_END */

/* UNP_PIN_UI_V1 — shared, server-authoritative note actions */
/* UNP_PIN_MOTION_V2 */
/* UNP_FAVORITES_V1 */
(() => {
  'use strict';
  function initNoteActions() {
    const list = document.querySelector('.note-list');
    const status = document.querySelector('#unp-pin-status');
    const count = document.querySelector('.unp-list-heading .count');
    const filters = document.querySelector('.unp-favorite-filter');
    if (!list || !status || !count || !filters) return;
    const favoriteOnly = list.dataset.favoriteOnly === '1';
    const motion = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    const rowAnimations = new WeakMap();
    const t = key => window.UNPSettings.translate(key);
    const buttons = () => [...list.querySelectorAll('.unp-pin-button, .unp-favorite-button')];
    const rowsOf = scope => [...scope.querySelectorAll('.unp-note-row[data-unp-note-id]')];
    let busy = false;
    let uncertain = false;
    let statusKey = '';

    function translateActions() {
      filters.setAttribute('aria-label', t('favorite.filter'));
      for (const button of buttons()) {
        const key = button.classList.contains('unp-favorite-button') ? 'favorite' : 'pin';
        button.setAttribute('aria-label', t(`${key}.label`));
        button.title = t(`${key}.${button.getAttribute('aria-pressed') === 'true' ? 'off' : 'on'}`);
      }
      const empty = list.querySelector('.empty-list');
      if (empty) {
        const hasSearch = Boolean(document.querySelector('#note-search')?.defaultValue.trim());
        const prefix = hasSearch ? 'nav.emptySearch' : list.dataset.tagId !== '0' ? 'tag.empty' : list.dataset.folderId !== '0' ? 'chapter.folder' : favoriteOnly ? 'favorite.empty' : list.dataset.view === 'trash' ? 'chapter.trash' : list.dataset.view === 'archive' ? 'chapter.archive' : 'nav.empty';
        empty.querySelector('strong').textContent = t(`${prefix}Title`);
        empty.querySelector('span:last-child').textContent = t(`${prefix}Desc`);
      }
      status.textContent = statusKey ? t(statusKey) : '';
    }
    function show(key = '') {
      statusKey = key;
      status.dataset.error = String(Boolean(key));
      translateActions();
    }
    function setState(row, data) {
      row.dataset.pinned = data.dataset.pinned;
      row.dataset.favorite = data.dataset.favorite;
      row.querySelector('.unp-pin-button').setAttribute('aria-pressed', String(data.dataset.pinned === '1'));
      row.querySelector('.unp-favorite-button').setAttribute('aria-pressed', String(data.dataset.favorite === '1'));
      row.querySelector('.unp-favorite-form input[name="is_favorite"]').value = data.dataset.favorite === '1' ? '0' : '1';
    }
    function reconcile(snapshot, {id, kind, expected}) {
      const local = rowsOf(list);
      const remote = rowsOf(snapshot);
      const lookup = new Map(local.map(row => [row.dataset.unpNoteId, row]));
      const ids = new Set(remote.map(row => row.dataset.unpNoteId));
      const remove = favoriteOnly && kind === 'favorite' && expected === '0';
      const target = lookup.get(id);
      const remoteTarget = remote.find(row => row.dataset.unpNoteId === id);
      const stateField = kind === 'pin' ? 'pinned' : 'favorite';
      if (!target || snapshot.dataset.favoriteOnly !== list.dataset.favoriteOnly || snapshot.dataset.tagId !== list.dataset.tagId || snapshot.dataset.folderId !== list.dataset.folderId || snapshot.dataset.view !== list.dataset.view ||
          ids.size !== remote.length || remote.length !== local.length - Number(remove) ||
          remote.some(row => !lookup.has(row.dataset.unpNoteId) ||
            !['0','1'].includes(row.dataset.pinned) || !['0','1'].includes(row.dataset.favorite)) ||
          local.some(row => !ids.has(row.dataset.unpNoteId) && !(remove && row === target)) ||
          (remove ? Boolean(remoteTarget) : !remoteTarget || remoteTarget.dataset[stateField] !== expected)) {
        throw new Error('List membership or action state changed; reload required');
      }
      const empty = remote.length === 0 ? snapshot.querySelector('.empty-list') : null;
      if (remote.length === 0 && !empty) throw new Error('Empty state missing');
      const oldState = target.dataset[stateField];
      const focus = document.activeElement;
      const focusRemoved = remove && target.contains(focus);
      const oldIndex = local.indexOf(target);
      const before = new Map(local.map(row => [row, row.getBoundingClientRect().top]));
      for (const row of local) rowAnimations.get(row)?.cancel();
      // Only the intended removal is permitted. Never replace the editor or other rows.
      if (remove) target.remove();
      let position = list.firstElementChild;
      for (const next of remote) {
        const row = lookup.get(next.dataset.unpNoteId);
        setState(row, next);
        if (row !== position) list.insertBefore(row, position);
        position = row.nextElementSibling;
      }
      if (empty) list.append(empty.cloneNode(true));
      count.textContent = String(remote.length);
      if (focusRemoved) {
        const remaining = rowsOf(list);
        const fallback = remaining[Math.min(oldIndex, remaining.length - 1)]?.querySelector('.unp-favorite-button') || filters.querySelector('[aria-current="page"]');
        fallback?.focus({preventScroll:true});
      } else if (focus && list.contains(focus) && document.activeElement !== focus) {
        focus.focus({preventScroll:true});
      }
      if (!motion?.matches) {
        for (const row of rowsOf(list)) {
          const dy = before.get(row) - row.getBoundingClientRect().top;
          if (Math.abs(dy) > 1 && typeof row.animate === 'function') {
            rowAnimations.set(row, row.animate([{transform:`translateY(${dy}px)`},{transform:'translateY(0)'}],
              {duration:230,easing:'cubic-bezier(.2,.75,.25,1)'}));
          }
        }
        const icon = target.querySelector(`.unp-${kind}-button svg`);
        if (!remove && oldState !== expected && typeof icon?.animate === 'function') {
          icon.animate([{scale:'.82'},{scale:'1.18',offset:.48},{scale:'1'}],{duration:230,easing:'ease-out'});
        }
      }
    }
    list.addEventListener('submit', async event => {
      const form = event.target;
      if (!form.matches('.unp-pin-form, .unp-favorite-form')) return;
      event.preventDefault();
      if (list.dataset.tagUncertain === 'true') {show('favorite.actionError');return;}
      if (busy || uncertain || list.dataset.tagBusy === 'true' || list.dataset.chapterBusy === 'true' || list.dataset.chapterUncertain === 'true') return;
      const row = form.closest('.unp-note-row');
      const id = row.dataset.unpNoteId;
      const kind = form.classList.contains('unp-favorite-form') ? 'favorite' : 'pin';
      const targetButton = form.querySelector(`.unp-${kind}-button`);
      const body = new FormData(form);
      const expected = kind === 'pin' ? (row.dataset.pinned === '1' ? '0' : '1') : body.get('is_favorite');
      if (!['0','1'].includes(expected)) return;
      busy = true;
      for (const b of buttons()) b.setAttribute('aria-disabled','true');
      list.setAttribute('aria-busy','true');
      targetButton.dataset.pending = 'true';
      show();
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 20000);
      const options = {credentials:'same-origin', cache:'no-store', signal:controller.signal};
      try {
        // Never retry the pin toggle or automatically repeat an uncertain mutation.
        const response = await fetch(form.action, {...options, method:'POST', body});
        if (!response.ok || !response.redirected || new URL(response.url).origin !== location.origin) throw new Error(`Action response: ${response.status}`);
        // Existing routes redirect to the full list; confirm the persisted action,
        // including an unstarred note that will be absent from the filtered list.
        const parser = new DOMParser();
        const result = parser.parseFromString(await response.text(), 'text/html');
        const persisted = rowsOf(result).find(r => r.dataset.unpNoteId === id);
        if (!persisted || persisted.dataset[kind === 'pin' ? 'pinned' : 'favorite'] !== expected) throw new Error('Action not confirmed');
        const current = new URL(location.href);
        current.hash = '';
        const refresh = await fetch(current, options);
        if (!refresh.ok) throw new Error(`List refresh: ${refresh.status}`);
        const snapshot = parser.parseFromString(await refresh.text(), 'text/html').querySelector('.note-list');
        if (!snapshot) throw new Error('Note list missing');
        reconcile(snapshot, {id,kind,expected});
        show();
      } catch (error) {
        console.warn('Note action state uncertain:', error);
        uncertain = true;
        list.dataset.actionUncertain = 'true';
        show('favorite.actionError');
      } finally {
        clearTimeout(timeout);
        delete targetButton.dataset.pending;
        busy = false;
        list.removeAttribute('aria-busy');
        for (const b of buttons()) {
          if (uncertain) b.setAttribute('aria-disabled','true');
          else b.removeAttribute('aria-disabled');
        }
      }
    });
    // A single in-flight action for both controls. Prevent accidental navigation
    // from the sidebar during this short request; normal unload protection remains.
    document.querySelector('.sidebar-content')?.addEventListener('click', event => {
      if (busy && event.target instanceof Element && event.target.closest('a')) event.preventDefault();
    });
    document.querySelector('#note-search-form')?.addEventListener('submit', event => {
      if (busy) event.preventDefault();
    });
    window.addEventListener('unp:preferenceschange', translateActions);
    window.addEventListener('unp:tags-list-updated', translateActions);
    translateActions();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initNoteActions, {once:true});
  else initNoteActions();
})();

/* UNP_TAGS_V1 — tag dialog; no editor replacement, no automatic mutation retries */
(() => {
  'use strict';
  function initTags() {
    const $ = (selector, scope = document) => scope.querySelector(selector);
    const dialog = $('#unp-tag-dialog');
    const list = $('.note-list');
    const filter = $('#unp-tag-filter');
    const form = $('#unp-tag-form');
    const name = $('#unp-tag-name');
    const color = $('#unp-tag-color');
    const submit = $('#unp-tag-submit');
    const cancel = $('#unp-tag-cancel');
    const status = $('#unp-tag-status');
    const tabs = {assign:$('#unp-tag-tab-assign'), manage:$('#unp-tag-tab-manage')};
    const panels = {assign:$('#unp-tag-assign-panel'), manage:$('#unp-tag-manage-panel')};
    const catalog = $('#unp-tag-catalog');
    const assignment = $('#unp-tag-assign-list');
    const editor = $('#unp-editor-tags');
    const noteId = editor?.dataset.noteId || '';
    const stateUrl = new URL(dialog?.dataset.stateUrl || '/api/tags', location.href);
    const t = (key, params) => window.UNPSettings.translate(key, params);
    if (!dialog || !list || !filter || !form) return;
    let state = {tags:[], assigned:[], note_exists:false};
    let editId = null, busy = false, uncertain = false, mode = 'manage', opener = null, errorKey = '';
    const el = (tag, className, text) => {
      const node = document.createElement(tag);
      if (className) node.className = className;
      if (text !== undefined) node.textContent = text;
      return node;
    };
    const dot = tag => {
      const node = el('span','unp-tag-dot');
      node.setAttribute('aria-hidden','true');
      node.style.setProperty('--unp-tag-color', /^#[0-9a-f]{6}$/i.test(tag.color) ? tag.color : '#64748b');
      return node;
    };
    function label(key) { return el('div','unp-tag-empty',t(key)); }
    function chip(tag) {
      const node = el('span','unp-tag-chip');
      node.title = tag.name;
      node.append(dot(tag),el('span','unp-tag-chip-label',tag.name));
      return node;
    }
    function show(key = '') { errorKey = key; status.textContent = key ? t(key) : ''; }
    function resetForm() {
      editId = null;
      form.reset();
      submit.dataset.unpI18n = 'tag.create';
      submit.textContent = t('tag.create');
      cancel.hidden = true;
    }
    function edit(tag) {
      editId = tag.id;
      name.value = tag.name;
      color.value = tag.color;
      submit.dataset.unpI18n = 'tag.save';
      submit.textContent = t('tag.save');
      cancel.hidden = false;
      name.focus();
    }
    function switchMode(next) {
      mode = next === 'assign' && noteId ? 'assign' : 'manage';
      for (const key of Object.keys(tabs)) {
        tabs[key].setAttribute('aria-pressed', String(key === mode));
        panels[key].hidden = key !== mode;
      }
      $('#unp-tag-title').dataset.unpI18n = `tag.${mode}`;
      $('#unp-tag-title').textContent = t(`tag.${mode}`);
    }
    function render() {
      const focus = document.activeElement;
      const focusId = focus?.dataset.tagId;
      const focusAction = focus?.dataset.action;
      const scroll = catalog.scrollTop, assignScroll = assignment.scrollTop;
      catalog.replaceChildren();
      assignment.replaceChildren();
      for (const tag of state.tags) {
        const row = el('div','unp-tag-row');
        row.append(dot(tag),el('span','unp-tag-chip-label',tag.name));
        row.querySelector('.unp-tag-chip-label').title = tag.name;
        for (const action of ['edit','delete']) {
          const button = el('button',`unp-tag-${action}`,t(`tag.${action}`));
          button.type = 'button'; button.dataset.tagId = String(tag.id); button.dataset.action = action;
          button.setAttribute('aria-label',`${t(`tag.${action}`)}: ${tag.name}`);
          row.append(button);
        }
        catalog.append(row);
        const checkRow = el('label','unp-tag-row');
        const checkbox = el('input'); checkbox.type = 'checkbox';
        checkbox.checked = state.assigned.includes(tag.id);
        checkbox.dataset.tagId = String(tag.id); checkbox.dataset.action = 'assign';
        checkRow.append(checkbox,dot(tag),el('span','unp-tag-chip-label',tag.name));
        assignment.append(checkRow);
      }
      if (!state.tags.length) catalog.append(label('tag.empty'));
      if (!state.note_exists) assignment.replaceChildren(label('tag.noNote'));
      else if (!state.tags.length) assignment.append(label('tag.emptyAssign'));
      editor?.querySelector('.unp-tag-chips')?.replaceChildren(...state.tags.filter(tag=>state.assigned.includes(tag.id)).map(chip));
      catalog.scrollTop = scroll; assignment.scrollTop = assignScroll;
      if (focusId) {
        const next = [...dialog.querySelectorAll('[data-tag-id]')].find(n=>n.dataset.tagId===focusId && n.dataset.action===focusAction);
        next?.focus({preventScroll:true});
      }
      show(errorKey);
    }
    function lock(on) {
      busy = on;
      if (on) list.dataset.tagBusy = 'true'; else delete list.dataset.tagBusy;
      dialog.setAttribute('aria-busy',String(on));
      for (const node of dialog.querySelectorAll('button,input')) {
        if (node.id === 'unp-tag-close') node.disabled = on;
        else node.disabled = on || uncertain || (node === tabs.assign && !noteId);
      }
    }
    async function requestJson(url, options) {
      const response = await fetch(url, options);
      if (new URL(response.url || url, location.href).origin !== location.origin) throw new Error('origin');
      const json = await response.json();
      if (!response.ok || json.ok !== true) {
        const error = new Error(json.error || 'database');
        error.rejected = [400,404,409].includes(response.status) && json.ok === false;
        throw error;
      }
      return json;
    }
    async function readState(options) {
      const url = new URL(stateUrl);
      if (noteId) url.searchParams.set('note_id',noteId);
      const value = await requestJson(url,options);
      if (!Array.isArray(value.tags) || !Array.isArray(value.assigned)) throw new Error('invalid response');
      state = value;
    }
    function refreshFilter(activeTag) {
      const option = el('option','',t('tag.all')); option.value = '0'; option.dataset.unpI18n = 'tag.all';
      filter.replaceChildren(option);
      for (const tag of state.tags) {
        const node = el('option','',tag.name); node.value = String(tag.id); filter.append(node);
      }
      filter.value = activeTag;
      filter.dataset.applied = activeTag;
    }
    async function refreshSidebar(options) {
      const url = new URL(location.href); url.hash = '';
      let activeTag = list.dataset.tagId || '0';
      if (!state.tags.some(tag=>String(tag.id)===activeTag)) {
        activeTag = '0'; url.searchParams.delete('tag');
      }
      if (activeTag !== '0') url.searchParams.set('tag',activeTag);
      if (noteId) url.searchParams.set('id',noteId);
      const response = await fetch(url,options);
      if (!response.ok || new URL(response.url || url,location.href).origin !== location.origin) throw new Error('list refresh');
      const doc = new DOMParser().parseFromString(await response.text(),'text/html');
      const snapshot = $('.note-list',doc);
      if (!snapshot || snapshot.dataset.tagId !== activeTag || snapshot.dataset.favoriteOnly !== list.dataset.favoriteOnly || snapshot.dataset.folderId !== list.dataset.folderId || snapshot.dataset.view !== list.dataset.view) throw new Error('list snapshot');
      const scroll = list.scrollTop;
      const nodes = [...snapshot.children].map(node=>document.importNode(node,true));
      for (const node of nodes) {
        if (!node.matches('.unp-note-row')) continue;
        const link = $('.note-card',node);
        const selected = node.dataset.unpNoteId === noteId;
        link.classList.toggle('active',selected);
        if (selected) link.setAttribute('aria-current','page'); else link.removeAttribute('aria-current');
      }
      list.replaceChildren(...nodes);
      list.dataset.tagId = activeTag;
      $('.unp-list-heading .count').textContent = String(list.querySelectorAll('.unp-note-row').length);
      list.scrollTop = scroll;
      refreshFilter(activeTag);
      for (const link of document.querySelectorAll('.unp-favorite-filter a,.unp-view-nav a')) {
        const href = new URL(link.href);
        if (activeTag === '0') href.searchParams.delete('tag'); else href.searchParams.set('tag',activeTag);
        if (noteId) href.searchParams.set('id',noteId);
        link.href = href;
      }
      // Keep the browser URL consistent when the active tag is deleted.
      if ((new URL(location.href).searchParams.get('tag') || '0') !== activeTag) {
        const locationUrl = new URL(location.href);
        if (activeTag === '0') locationUrl.searchParams.delete('tag'); else locationUrl.searchParams.set('tag',activeTag);
        history.replaceState(history.state,'',locationUrl);
      }
      window.UNPFormatDates?.(list);
      window.dispatchEvent(new Event('unp:tags-list-updated'));
    }
    async function run(action, refresh = true) {
      if (busy || uncertain || list.getAttribute('aria-busy')==='true' || list.dataset.actionUncertain==='true' || list.dataset.chapterBusy==='true' || list.dataset.chapterUncertain==='true') return;
      show(); lock(true);
      const controller = new AbortController();
      const timeout = setTimeout(()=>controller.abort(),20000);
      const options = {credentials:'same-origin', cache:'no-store', signal:controller.signal};
      try {
        if (action) await action(options);
        await readState(options);
        if (refresh) await refreshSidebar(options);
        render();
      } catch (error) {
        if (error.rejected) {
          show(`tag.error.${['invalid','duplicate','not_found'].includes(error.message)?error.message:'database'}`);
          render(); // restore checkboxes to last confirmed values
        } else {
          console.warn('Tag state uncertain',error);
          uncertain = true;
          list.dataset.tagUncertain = 'true';
          show('tag.error.uncertain');
        }
      } finally { clearTimeout(timeout); lock(false); }
    }
    async function open(next, button) {
      if (list.getAttribute('aria-busy')==='true' || list.dataset.actionUncertain==='true' || list.dataset.chapterBusy==='true' || list.dataset.chapterUncertain==='true') return;
      opener = button;
      if (!dialog.open) dialog.showModal();
      switchMode(next);
      if (!uncertain) { resetForm(); await run(null,false); }
    }
    $('#unp-tags-open').addEventListener('click',event=>void open('manage',event.currentTarget));
    $('#unp-tags-assign')?.addEventListener('click',event=>void open('assign',event.currentTarget));
    $('#unp-tag-close').addEventListener('click',()=>{if(!busy)dialog.close();});
    dialog.addEventListener('cancel',event=>{if(busy)event.preventDefault();});
    dialog.addEventListener('close',()=>opener?.focus());
    for (const [key,button] of Object.entries(tabs)) button.addEventListener('click',()=>switchMode(key));
    tabs.assign.disabled = !noteId;
    cancel.addEventListener('click',resetForm);
    const post = (url,body,options) => requestJson(url,{...options,method:'POST',body});
    const endpoint = (kind,id) => dialog.dataset[kind].replace('/0/',`/${encodeURIComponent(id)}/`);
    form.addEventListener('submit',event=>{
      event.preventDefault();
      const body = new FormData(form);
      const url = editId === null ? dialog.dataset.createUrl : endpoint('updateUrl',editId);
      void run(async options=>{await post(url,body,options);resetForm();});
    });
    catalog.addEventListener('click',event=>{
      const button = event.target.closest('button[data-tag-id]');
      if (!button || busy || uncertain) return;
      const tag = state.tags.find(item=>String(item.id)===button.dataset.tagId);
      if (!tag) return;
      if (button.dataset.action === 'edit') {edit(tag);return;}
      if (button.dataset.action === 'delete' && window.confirm(t('tag.deleteConfirm',{name:tag.name}))) {
        void run(async options=>{await post(endpoint('deleteUrl',tag.id),new FormData(),options);if(editId===tag.id)resetForm();});
      }
    });
    assignment.addEventListener('change',event=>{
      const checkbox = event.target;
      if (!checkbox.matches('input[data-tag-id]')) return;
      const tagId = checkbox.dataset.tagId;
      const body = new FormData();body.set('assigned',checkbox.checked?'1':'0');
      const url = dialog.dataset.assignUrl.replace('/0/tags/0',`/${encodeURIComponent(noteId)}/tags/${encodeURIComponent(tagId)}`);
      void run(options=>post(url,body,options));
    });
    filter.dataset.applied = filter.value;
    filter.addEventListener('change',()=>{
      if (list.getAttribute('aria-busy')==='true' || busy) {filter.value=filter.dataset.applied;return;}
      $('#note-search-form').requestSubmit();
    });
    function translate() {
      $('#unp-tags-open').title = t('tag.manage'); $('#unp-tags-open').setAttribute('aria-label',t('tag.manage'));
      $('#unp-tags-assign')?.setAttribute('aria-label',t('tag.assign'));
      $('#unp-tag-close').setAttribute('aria-label',t('accessibility.close'));
      filter.setAttribute('aria-label',t('tag.filter')); filter.title=t('tag.filter');
      $('.unp-tag-tabs').setAttribute('aria-label',t('tag.manage'));
      if (dialog.open) {render(); lock(busy);}
    }
    window.addEventListener('unp:preferenceschange',translate);
    translate();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded',initTags,{once:true});
  else initTags();
})();

/* UNP_CHAPTER10_V1 — folder and template dialogs, safe lifecycle mutations */
(() => {
  'use strict';
  function initChapter() {
    const $ = (s,root=document) => root.querySelector(s);
    const list = $('.note-list'), dialog = $('#unp-organize-dialog');
    if (!list || !dialog) return;
    const filter = $('#unp-folder-filter'), editor = $('#unp-note-organize');
    const noteId = editor?.dataset.noteId || '';
    const folderForm = $('#unp-folder-form'), templateForm = $('#unp-template-form');
    const forms = {folders:folderForm,templates:templateForm};
    const catalogs = {folders:$('#unp-folder-catalog'),templates:$('#unp-template-catalog')};
    const t = key => window.UNPSettings.translate(key);
    let state = {folders:[],templates:[],note:null}, busy=false, uncertain=false, opener=null, tab='folders';
    const editing = {folders:null,templates:null};
    const status = $('#unp-organize-status'), outside = $('#unp-chapter-status');
    let errorKey='';
    const dirty = () => {const s=$('#save-status');return !!s && s.dataset.state!=='saved';};
    const otherBusy=()=>list.getAttribute('aria-busy')==='true'||list.dataset.tagBusy==='true';
    function show(key='') {errorKey=key;status.textContent=key?t(key):'';if(outside)outside.textContent=dialog.open?'':status.textContent;}
    function element(tag,cls,text){const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n;}
    function button(key,action,id,danger=false){const b=element('button',danger?'unp-organize-danger':'',t(key));b.type='button';b.dataset.action=action;b.dataset.id=id;return b;}
    function reset(kind){editing[kind]=null;const f=forms[kind];f.reset();const b=$('[type=submit]',f);b.dataset.unpI18n='chapter.add';b.textContent=t('chapter.add');$('[data-organize-reset]',f).hidden=true;}
    function edit(kind,item){const f=forms[kind];editing[kind]=item.id;f.elements.name.value=item.name;if(kind==='templates'){f.elements.title.value=item.title;f.elements.content.value=item.content;}const b=$('[type=submit]',f);b.dataset.unpI18n='tag.save';b.textContent=t('tag.save');$('[data-organize-reset]',f).hidden=false;f.elements.name.focus();}
    function setTab(kind){tab=kind;for(const b of dialog.querySelectorAll('[data-organize-tab]'))b.setAttribute('aria-pressed',String(b.dataset.organizeTab===kind));$('#unp-folder-panel').hidden=kind!=='folders';$('#unp-template-panel').hidden=kind!=='templates';}
    function render(){for(const kind of ['folders','templates']){const nodes=state[kind].map(item=>{const row=element('div','unp-organize-row');const name=element('strong','',item.name);name.title=item.name;row.append(name);if(kind==='templates')row.append(button('chapter.use','use',item.id));row.append(button('tag.edit','edit',item.id),button('tag.delete','delete',item.id,true));return row;});catalogs[kind].replaceChildren(...nodes);if(!nodes.length)catalogs[kind].append(element('p','unp-tag-empty',t('chapter.empty')));}show(errorKey);}
    function setBusy(value){busy=value;if(value)list.dataset.chapterBusy='true';else delete list.dataset.chapterBusy;dialog.setAttribute('aria-busy',String(value));for(const b of dialog.querySelectorAll('button,input,textarea'))b.disabled=value||(uncertain&&b.id!=='unp-organize-close');if(!value&&!uncertain)$('#unp-copy-template').disabled=!$('#note-title');}
    async function json(url,options={}){const r=await fetch(url,{credentials:'same-origin',cache:'no-store',...options});const data=await r.json();if(!r.ok||!data.ok){const e=new Error(data.error||'database');e.rejected=[400,404,409].includes(r.status);throw e;}return data;}
    const post=(url,body,signal)=>json(url,{method:'POST',body,signal});
    async function load(signal){const url=new URL(dialog.dataset.stateUrl,location.href);if(noteId)url.searchParams.set('note_id',noteId);state=await json(url,{signal});if(!Array.isArray(state.folders)||!Array.isArray(state.templates))throw new Error('bad state');}
    function urlFor(kind,action,id){return dialog.dataset[`${kind}${action}`].replace('/0/',`/${encodeURIComponent(id)}/`);}
    async function refresh(signal){
      const url=new URL(location.href);url.hash='';const active=list.dataset.folderId||'0';
      const folder=active==='-1'||state.folders.some(f=>String(f.id)===active)?active:'0';
      url.searchParams.set('folder',folder);if(noteId)url.searchParams.set('id',noteId);
      const response=await fetch(url,{credentials:'same-origin',cache:'no-store',signal});if(!response.ok)throw new Error('refresh');
      const doc=new DOMParser().parseFromString(await response.text(),'text/html');const snap=$('.note-list',doc);
      if(!snap||snap.dataset.folderId!==folder||snap.dataset.view!==list.dataset.view||snap.dataset.tagId!==list.dataset.tagId||snap.dataset.favoriteOnly!==list.dataset.favoriteOnly)throw new Error('snapshot');
      const scroll=list.scrollTop;const nodes=[...snap.children].map(n=>document.importNode(n,true));
      for(const n of nodes){const a=$('.note-card',n);if(!a)continue;const active=n.dataset.unpNoteId===noteId;a.classList.toggle('active',active);if(active)a.setAttribute('aria-current','page');else a.removeAttribute('aria-current');}
      list.replaceChildren(...nodes);list.dataset.folderId=folder;list.scrollTop=scroll;$('.unp-list-heading .count').textContent=String(list.querySelectorAll('.unp-note-row').length);
      const newFilter=$('#unp-folder-filter',doc);filter.replaceChildren(...[...newFilter.children].map(n=>document.importNode(n,true)));filter.value=folder;filter.dataset.applied=folder;for(const o of filter.querySelectorAll('[data-unp-i18n]'))o.textContent=t(o.dataset.unpI18n);const createFolder=$('form.dialog-form input[name=folder_id]');if(createFolder)createFolder.value=Number(folder)>0?folder:'0';
      const move=$('#unp-note-folder');if(move&&state.note){const zero=element('option','',t('chapter.unfiled'));zero.value='0';zero.dataset.unpI18n='chapter.unfiled';move.replaceChildren(zero,...state.folders.map(f=>{const n=element('option','',f.name);n.value=f.id;return n;}));move.value=String(state.note.folder_id||0);move.dataset.applied=move.value;}
      for(const a of document.querySelectorAll('.unp-favorite-filter a,.unp-view-nav a')){const u=new URL(a.href);u.searchParams.set('folder',folder);a.href=u;}
      if((new URL(location.href).searchParams.get('folder')||'0')!==folder)history.replaceState(history.state,'',url);
      window.UNPFormatDates?.(list);window.dispatchEvent(new Event('unp:tags-list-updated'));
    }
    async function run(action,refreshList=false){if(busy||uncertain||otherBusy()||list.dataset.tagUncertain==='true'||list.dataset.actionUncertain==='true')return;show();setBusy(true);const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),20000);try{const result=await action?.(controller.signal);if(result?.navigate){location.assign(result.navigate);return;}await load(controller.signal);if(refreshList)await refresh(controller.signal);render();}catch(e){if(e.rejected){show(e.message==='duplicate'?'chapter.duplicate':e.message==='invalid'?'chapter.invalid':'chapter.notFound');}else{console.warn('Chapter 10 state uncertain',e);uncertain=true;list.dataset.chapterUncertain='true';show('tag.error.uncertain');}}finally{clearTimeout(timer);setBusy(false);}}
    for(const b of document.querySelectorAll('[data-open-organize]'))b.addEventListener('click',()=>{if(busy||otherBusy()||dialog.open)return;opener=b;setTab(b.dataset.openOrganize);dialog.showModal();if(!uncertain){reset('folders');reset('templates');void run(null);}else show('tag.error.uncertain');});
    $('#unp-organize-close').addEventListener('click',()=>{if(!busy)dialog.close();});dialog.addEventListener('cancel',e=>{if(busy)e.preventDefault();});dialog.addEventListener('close',()=>{opener?.focus();show(errorKey);});
    for(const b of dialog.querySelectorAll('[data-organize-tab]'))b.addEventListener('click',()=>setTab(b.dataset.organizeTab));
    for(const kind of ['folders','templates']){
      const form=forms[kind];$('[data-organize-reset]',form).addEventListener('click',()=>reset(kind));
      form.addEventListener('submit',e=>{e.preventDefault();const body=new FormData(form);const endpoint=editing[kind]===null?dialog.dataset[`${kind}Create`]:urlFor(kind,'Update',editing[kind]);void run(async signal=>{await post(endpoint,body,signal);reset(kind);},kind==='folders');});
      catalogs[kind].addEventListener('click',e=>{const b=e.target.closest('button[data-action]');if(!b||busy||uncertain)return;const item=state[kind].find(x=>String(x.id)===b.dataset.id);if(!item)return;if(b.dataset.action==='edit'){edit(kind,item);return;}if(b.dataset.action==='delete'){if(!confirm(t(kind==='folders'?'chapter.deleteFolder':'chapter.deleteTemplate')))return;void run(async signal=>{await post(urlFor(kind,'Delete',item.id),new FormData(),signal);reset(kind);},kind==='folders');}if(b.dataset.action==='use'){if(dirty()){show('chapter.saveFirst');return;}const body=new FormData();if(Number(list.dataset.folderId)>0)body.set('folder_id',list.dataset.folderId);void run(async signal=>{const result=await post(urlFor(kind,'Use',item.id),body,signal);return {navigate:result.url};});}});
    }
    $('#unp-copy-template').addEventListener('click',()=>{if(!$('#note-title'))return;templateForm.elements.title.value=$('#note-title').value;templateForm.elements.content.value=$('#note-content').value;if(!templateForm.elements.name.value)templateForm.elements.name.value=$('#note-title').value.slice(0,60);});
    filter.dataset.applied=filter.value;filter.addEventListener('change',()=>{if(busy||otherBusy()){filter.value=filter.dataset.applied;return;}$('#note-search-form').requestSubmit();});
    const move=$('#unp-note-folder');if(move){move.dataset.applied=move.value;move.addEventListener('change',()=>{if(busy||otherBusy()||uncertain){move.value=move.dataset.applied;return;}const body=new FormData();body.set('folder_id',move.value);void run(signal=>post(move.dataset.url,body,signal),true).finally(()=>{move.value=move.dataset.applied;});});}
    for(const b of document.querySelectorAll('[data-chapter-action]'))b.addEventListener('click',()=>{if(busy||otherBusy()||uncertain)return;if(dirty()){show('chapter.saveFirst');return;}const action=b.dataset.chapterAction;if(['purge','empty'].includes(action)&&!confirm(t(action==='empty'?'chapter.emptyConfirm':'chapter.purgeConfirm')))return;const body=new FormData();if(action==='archive')body.set('is_archived',b.dataset.value);if(['purge','empty'].includes(action))body.set('confirm','1');void run(async signal=>{await post(b.dataset.url,body,signal);return {navigate:b.dataset.next};});});
    document.querySelector('#note-search-form')?.addEventListener('submit',e=>{if(busy||otherBusy())e.preventDefault();});
    document.querySelector('.sidebar-content')?.addEventListener('click',e=>{if(busy&&e.target.closest('a'))e.preventDefault();});
    document.querySelector('.delete-dialog-actions')?.addEventListener('submit',e=>{if(dirty()||busy||otherBusy()){e.preventDefault();alert(t('chapter.saveFirst'));}});
    window.addEventListener('unp:preferenceschange',()=>{if(dialog.open)render();else show(errorKey);});
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',initChapter,{once:true});else initChapter();
})();
