import { mountMarkdown } from './note-markdown.mjs';
import {
  $,
  $$,
  node,
  btn,
  icon,
  chip,
  t,
  api,
  safe,
  notify,
  options,
  field,
  modal,
  showDialog,
  dateLabel,
  getPrefs,
  feedback,
} from '../core/shared.js';
let state = JSON.parse($('#workspace-state').textContent); // exactly one page, at most 15 bodies

let current = state.selected_id,
  detached = null,
  initialized = false;
let dirty = false,
  version = 0,
  savePromise = null,
  saveTimer = null,
  composing = false;
let busy = false,
  saveError = '',
  editorLanguage = getPrefs().language;
let pendingFilters = null,
  searchVersion = 0;
const selected = () =>
  state.notes.find((n) => n.id === current) || (detached?.id === current ? detached : null);
const retryable = (code) => code === 'network' || code === 'database';
const needsCopy = () => saveError === 'conflict' || saveError === 'not_found';
const activeView = () => ({ q: '', sort: 'new', favorite: 0, tag: 0, folder: 0, view: 'active' });
const noTitle = () => $('#note-title')?.value.trim() === '';
function saveStatus(status) {
  const title = $('#note-title'),
    el = $('#save-state'),
    button = $('#header-save');
  const issue = dirty && noTitle() ? 'titleRequired' : saveError;
  el.dataset.state = status;
  const label = status ? t(status) : '';
  if (el.textContent !== label) el.textContent = label;
  button.hidden = !title;
  const action = retryable(issue) ? 'retry' : 'save';
  if (button.dataset.tip !== t(action)) {
    button.dataset.label = action;
    button.dataset.i18n = action;
    button.textContent = t(action);
    button.setAttribute('aria-label', t(action));
    button.dataset.tip = t(action);
  }
  button.disabled = status === 'saving' || busy || issue === 'conflict' || issue === 'not_found';
  if (!title) return;
  const detail = $('#save-detail');
  detail.hidden = !issue;
  if (issue === 'titleRequired') {
    title.setAttribute('aria-invalid', 'true');
    title.setAttribute('aria-describedby', 'save-detail');
  } else {
    title.removeAttribute('aria-invalid');
    title.removeAttribute('aria-describedby');
  }
  if (detail.dataset.issue === issue && detail.lang === getPrefs().language) {
    const button = detail.querySelector('button');
    if (button) button.disabled = busy;
    return;
  }
  detail.dataset.issue = issue;
  detail.lang = getPrefs().language;
  if (issue === 'conflict' || issue === 'not_found') {
    detail.replaceChildren(
      t(issue === 'conflict' ? 'changedElsewhere' : 'noteMissing'),
      ' ',
      btn('saveCopy', () => safe(saveCopy), { class: 'primary', disabled: busy }),
    );
  } else detail.textContent = issue ? t(retryable(issue) ? 'saveRetryHint' : issue) : '';
}
function showDraftStatus() {
  saveStatus(
    !$('#note-title')
      ? ''
      : dirty && (saveError || noTitle())
        ? 'error'
        : savePromise
          ? 'saving'
          : dirty
            ? 'dirty'
            : 'saved',
  );
}
function emptyState() {
  const f = state.filters,
    reset = { q: '', tag: 0, folder: 0, favorite: 0, view: 'active' };
  if (f.q) return [t('noSearch') + ' · ' + f.q, t('clearSearch'), () => changeFilter({ q: '' })];
  if (f.tag || f.folder) return [t('noFiltered'), t('resetFilters'), () => changeFilter(reset)];
  if (f.favorite) return [t('noFavorite'), t('all'), () => changeFilter(reset)];
  if (f.view === 'trash' || f.view === 'archive')
    return [t(f.view === 'trash' ? 'noTrash' : 'noArchive'), t('all'), () => changeFilter(reset)];
  return [t('firstNote'), t('newNote'), newNote];
}
function emptyActions() {
  const [message, label, action] = emptyState();
  return node(
    'div',
    { class: 'empty-actions' },
    node('p', { text: message }),
    node('button', {
      type: 'button',
      class: 'primary',
      text: label,
      on: { click: () => safe(action) },
    }),
  );
}

function selectField(id, items, value) {
  options($(id), items, value);
}
function renderFilters(preserveSearch = false) {
  const f = state.filters;
  if (!preserveSearch) $('#search').value = f.q;
  $('#sort').value = f.sort;
  selectField(
    '#unp-folder-filter',
    [[0, t('allFolders')], [-1, t('unfiled')], ...state.folders.map((x) => [x.id, x.name])],
    f.folder,
  );
  selectField('#tag-filter', [[0, t('allTags')], ...state.tags.map((x) => [x.id, x.name])], f.tag);
  $$('[data-view]').forEach((b) => {
    if (b.dataset.view === f.view && Number(b.dataset.favorite) === f.favorite)
      b.setAttribute('aria-current', 'page');
    else b.removeAttribute('aria-current');
  });
  let n = Number(f.folder !== 0) + Number(f.tag !== 0);
  $('#filter-count').textContent = n;
  $('#filter-count').hidden = !n;
  $('#empty-trash').hidden = f.view !== 'trash' || !state.total;
  renderCount();
  $('#page-label').textContent = `${state.page} / ${state.pages}`;
  $('#prev-page').disabled = state.page <= 1;
  $('#next-page').disabled = state.page >= state.pages;
}

// A bounded text excerpt, without parsing complete documents on every save.
function excerpt(content = '') {
  return Array.from(
    content
      .slice(0, 512)
      .replace(/^\s*(?:```|~~~).*$/gm, ' ')
      .replace(/^[ \t]*(?:#{1,6}|>|[-*+]|\d+\.)[ \t]+(?:\[[ xX]\][ \t]+)?/gm, '')
      .replace(/!?\[([^\]\n]+)\]\([^)\n]+\)/g, '$1')
      .replace(/(\*\*?|~~|__|`)([^\n]+?)\1/g, '$2')
      .replace(/\s+/g, ' ')
      .trim(),
  )
    .slice(0, 100)
    .join('');
}

// A removed favorite stays available to the live editor and to an immediate undo.
// Its row is hidden only while the favorites filter is active.
function filteredOut(n) {
  return !!state.filters.favorite && !n.is_favorite;
}
function renderCount() {
  const count = state.total - state.notes.filter(filteredOut).length;
  $('#list-count').textContent = `${count} ${t('count')}`;
}
function syncEmptyState() {
  const list = $('#note-list'),
    empty = $('.empty-actions', list);
  if (state.notes.every(filteredOut)) {
    if (!empty) list.append(emptyActions());
  } else empty?.remove();
}
function renderList() {
  const list = $('#note-list'),
    scroll = list.scrollTop,
    focused = document.activeElement?.closest('.unp-note-row')?.dataset.unpNoteId;
  list.replaceChildren(
    ...state.notes.map((n) => {
      const a = node(
        'button',
        {
          type: 'button',
          class: 'note-row',
          'aria-current': n.id === current ? 'page' : undefined,
          on: { click: () => safe(() => selectNote(n.id)) },
        },
        node('span', { class: 'row-number', text: n.number }),
        node(
          'span',
          { class: 'row-body' },
          node('strong', { text: n.title }),
          node('small', {
            text: excerpt(n.content || ''),
          }),
          node(
            'span',
            { class: 'row-meta' },
            n.is_pinned ? node('span', { class: 'pinned', title: t('pin') }, icon('pin')) : null,
            n.is_favorite
              ? node('span', { class: 'starred', title: t('favorite') }, icon('star'))
              : null,
            node('span', { class: 'row-updated', text: dateLabel(n.updated_at) }),
            n.folder_id
              ? node('span', { text: state.folders.find((f) => f.id === n.folder_id)?.name || '' })
              : null,
          ),
          node(
            'span',
            { class: 'chips' },
            n.tags.slice(0, 3).map(chip),
            n.tags.length > 3
              ? node('span', { class: 'chip', text: `+${n.tags.length - 3}` })
              : null,
          ),
        ),
      );
      return node(
        'div',
        { class: 'unp-note-row', 'data-unp-note-id': n.id, hidden: filteredOut(n) },
        a,
      );
    }),
  );
  syncEmptyState();
  list.scrollTop = scroll;
  if (focused)
    list.querySelector(`[data-unp-note-id="${focused}"] .note-row`)?.focus({ preventScroll: true });
}
function controls(n) {
  $('#crumb').textContent = n?.title || '';
  ['#editor-pin', '#editor-favorite', '#organize-open'].forEach(
    (s) => ($(s).hidden = !n || Boolean(n.deleted_at)),
  );
  $('#editor-pin').setAttribute('aria-pressed', String(!!n?.is_pinned));
  $('#editor-favorite').setAttribute('aria-pressed', String(!!n?.is_favorite));
}
function expiration(s) {
  const d = new Date(String(s).replace(' ', 'T') + '+09:00');
  d.setUTCDate(d.getUTCDate() + 30);
  return Number.isNaN(d.getTime())
    ? ''
    : d.toLocaleDateString(getPrefs().language === 'ja' ? 'ja-JP' : 'en-US', { timeZone: 'Asia/Tokyo' });
}
// Rebuilds for metadata updates retain the current note's reading or writing mode.
// A newly selected note always starts in preview, except immediately after creation.
let switchMode = null;
function renderEditor(requestedMode) {
  const target = $('#editor-content'),
    n = selected();
  const previous = target.querySelector('.note-edit-form');
  const mode = requestedMode ?? (previous?.dataset.noteId === String(n?.id)
    ? previous.dataset.markdownMode
    : 'preview');
  switchMode = null;
  controls(n);
  clearTimeout(saveTimer);
  dirty = false;
  composing = false;
  saveError = '';
  version = 0;
  target.scrollTop = 0;
  target.replaceChildren();
  if (!n) {
    saveStatus('');
    target.append(node('div', { class: 'welcome' },
      node('img', { src: $('#home-open img').getAttribute('src'), alt: '', width: 52, height: 52 }),
      emptyActions()));
    return;
  }
  if (n.deleted_at) {
    saveStatus('');
    target.append(
      node(
        'section',
        { class: 'paper' },
        node(
          'div',
          { class: 'notice danger' },
          t('trashNotice'),
          ' ',
          t('expires'),
          ': ',
          expiration(n.deleted_at),
        ),
        node('h2', { text: n.title }),
        node('div', { class: 'chips' }, n.tags.map(chip)),
        node('pre', { text: n.content }),
        node(
          'div',
          { class: 'editor-actions' },
          btn('restore', () => safe(() => lifecycle('restore')), { class: 'primary' }),
          btn('purge', () => safe(() => lifecycle('purge')), { class: 'danger' }),
        ),
      ),
    );
    target.querySelector('button').dataset.chapterAction = 'restore';
    return;
  }
  const title = node('input', {
      name: 'title',
      id: 'note-title',
      required: true,
      maxlength: 300,
      value: n.title,
      'aria-label': t('title'),
      placeholder: t('title'),
      autocomplete: 'off',
    }),
    body = node('textarea', {
      name: 'content',
      id: 'note-content',
      rows: 12,
      maxlength: 2000000,
      'aria-label': t('body'),
      placeholder: t('body'),
    });
  body.value = n.content;
  const tags = node(
    'div',
    { class: 'chips', id: 'unp-editor-tags', 'data-note-id': n.id },
    n.tags.map(chip),
    btn('addTag', openOrganize, { class: 'meta-add', icon: 'tag' }),
  );
  const form = node(
    'form',
    {
      class: 'note-edit-form',
      id: 'note-edit-form',
      'data-note-id': n.id,
      novalidate: '',
      on: {
        submit: (e) => {
          e.preventDefault();
          if (!busy) safe(() => flush(true));
        },
        input: (e) => {
          if (e.target === title || e.target === body) markDirty();
        },
        compositionstart: () => {
          composing = true;
          clearTimeout(saveTimer);
        },
        compositionend: () => {
          composing = false;
          schedule();
        },
      },
    },
    title,
    node('p', { id: 'save-detail', class: 'save-detail', role: 'status', hidden: true }),
    node(
      'div',
      { class: 'note-meta' },
      node('span', { id: 'note-updated', text: `${t('updated')} ${dateLabel(n.updated_at)}` }),
      n.folder_id
        ? node(
            'span',
            {},
            icon('folder'),
            state.folders.find((f) => f.id === n.folder_id)?.name || '',
          )
        : null,
      tags,
    ),
    body,
    node(
      'div',
      { class: 'editor-actions' },
      node('button', { type: 'submit', class: 'primary', text: t('save') }),
    ),
  );
  target.append(form);
  switchMode = mountMarkdown(body, form, mode);
  saveStatus('saved');
}

function markDirty() {
  dirty = true;
  version++;
  showDraftStatus();
  schedule();
}
function schedule() {
  clearTimeout(saveTimer);
  if (
    getPrefs().editor.autosave &&
    dirty &&
    !busy &&
    !composing &&
    !savePromise &&
    !saveError &&
    !noTitle()
  )
    saveTimer = setTimeout(() => safe(() => flush()), 1000);
}
// Retry only revision-checked updates. A lost acknowledgement for a create request
// is ambiguous and must never trigger another automatic POST.
async function writeSnapshot(n, values) {
  for (let attempt = 0; ; attempt++) {
    try {
      return await api(`/notes/${n.id}/update`, values);
    } catch (e) {
      if (attempt === 2 || !retryable(e.message)) throw e;
      await new Promise((resolve) => setTimeout(resolve, 350 * (attempt + 1)));
    }
  }
}
async function flush(manual = false) {
  clearTimeout(saveTimer);
  if (savePromise) {
    await savePromise;
    if (dirty && manual && !saveError && !noTitle()) return flush(true);
    return;
  }
  if (!dirty || composing) return;
  const n = selected(),
    title = $('#note-title'),
    body = $('#note-content');
  if (!n || !title || !body) throw new Error('invalid');
  if (noTitle() || needsCopy()) {
    showDraftStatus();
    return;
  }
  saveError = '';
  const snapshot = version,
    values = { title: title.value, content: body.value, if_revision: n.revision };
  saveStatus('saving');
  savePromise = writeSnapshot(n, values)
    .then((r) => {
      Object.assign(n, {
        title: r.title,
        content: values.content,
        updated_at: r.updated_at,
        revision: r.revision,
      });
      dirty = version !== snapshot;
      if (!dirty && document.activeElement !== title) title.value = n.title;
      $('#note-updated').textContent = `${t('updated')} ${dateLabel(n.updated_at)}`;
      controls(n);
      const row = $(`[data-unp-note-id="${n.id}"]`);
      if (row) {
        $('strong', row).textContent = n.title;
        $('small', row).textContent = excerpt(n.content);
        $('.row-updated', row).textContent = dateLabel(n.updated_at);
        orderRows();
      }
    })
    .catch((e) => {
      dirty = true;
      saveError = e.message || 'database';
    })
    .finally(() => {
      savePromise = null;
      showDraftStatus();
      if (!dirty) feedback($('#save-state'));
      if (dirty) schedule();
    });
  await savePromise;
  if (dirty && manual && !saveError && !noTitle()) return flush(true);
}
function finishAction() {
  busy = false;
  showDraftStatus();
  schedule();
  if (pendingFilters) {
    const next = pendingFilters;
    pendingFilters = null;
    void safe(() => changeFilter(next));
  }
}
// A filter or navigation must either save the current note completely or leave
// the draft editable. Never rerender the form under an in-flight write.
async function guarded(fn, { copy = false } = {}) {
  if (busy || composing) return false;
  busy = true;
  $('#header-save').disabled = true;
  const form = $('.note-edit-form');
  if (form) form.inert = true;
  try {
    if (!copy && (dirty || savePromise)) {
      if (dirty && !getPrefs().editor.autosave && !confirm(t('confirmSave'))) return false;
      await flush(true);
      if (dirty) {
        if (matchMedia('(max-width:760px)').matches) $('#shell').dataset.mobileEditor = 'true';
        return false;
      }
    }
    await fn();
    return true;
  } finally {
    if (form) form.inert = false;
    finishAction();
    if (dirty && !busy && !document.querySelector('dialog[open]')) {
      const target = noTitle() ? $('#note-title') : $('#save-detail button') || $('#header-save');
      target?.focus();
    }
  }
}
async function saveCopy() {
  if (!needsCopy() || noTitle()) return;
  const suffix = t('copySuffix');
  const title = $('#note-title').value.trim();
  const data = {
    title: title.length + suffix.length <= 300 ? title + suffix : title,
    content: $('#note-content').value,
  };
  await guarded(() => createAndOpen(data), { copy: true });
}
async function createAndOpen(data) {
  const r = await api('/notes/create', data);
  try {
    await fetchState(activeView(), 1, r.id, 'edit');
  } catch (e) {
    // The POST succeeded. Do not offer a second create if the list refresh failed.
    current = state.selected_id = r.id;
    detached = {
      ...r,
      content: data.content || '',
      tags: [],
      folder_id: Number(data.folder_id) || null,
      is_pinned: 0,
      is_favorite: 0,
      is_archived: 0,
      deleted_at: null,
    };
    renderList();
    renderEditor('edit');
    notify(e.message);
  }
  focusNewNote(r.id);
}
function focusNewNote(id) {
  $('#shell').dataset.mobileEditor = 'true';
  const focus = () => {
    const body = $('#note-content');
    if (current !== id || !body || body.hidden || $('#notes-screen').hidden || $('dialog[open]')) return;
    body.focus();
    body.setSelectionRange(body.value.length, body.value.length);
  };
  const dialog = $('dialog[open]');
  if (dialog) dialog.addEventListener('close', focus, { once: true });
  else focus();
}
function enterEditor() {
  $('#shell').dataset.mobileEditor = 'true';
  // Let a reader inspect the note before summoning the on-screen keyboard.
  if (matchMedia('(max-width:760px)').matches) $('#main-content').focus({ preventScroll: true });
}
async function selectNote(id) {
  if (id === current) {
    enterEditor();
    return;
  }
  await guarded(async () => {
    current = id;
    detached = null;
    state.selected_id = id;
    $$('.unp-note-row').forEach((row) => {
      const a = $('.note-row', row);
      if (Number(row.dataset.unpNoteId) === id) a.setAttribute('aria-current', 'page');
      else a.removeAttribute('aria-current');
    });
    renderEditor();
    enterEditor();
  });
}
async function fetchState(filters = state.filters, page = state.page, id = current, mode) {
  const start = searchVersion;
  // Only a server-backed view change needs to wait. Typing, saving and local
  // note selection stay available during a pending pin or favorite update.
  if (metadata.size) await Promise.all([...metadata.values()].map((job) => job.done));
  const q = new URLSearchParams({
    ...filters,
    page: String(page),
    ...(id ? { id: String(id) } : {}),
  });
  const data = await api('/api/workspace?' + q);
  state = data;
  detached = null;
  current = data.selected_id;
  renderFilters(start !== searchVersion);
  renderList();
  $('#note-list').scrollTop = 0;
  renderEditor(mode);
}

// One writer per (note, field). Repeated presses change the desired value
// immediately. The writer only sends another request if the final value differs.
const metadata = new Map();
let reconcilePage = false,
  pageSequence = 0;
function compareRows(a, b) {
  const pin = b.is_pinned - a.is_pinned;
  if (pin) return pin;
  const key = state.filters.sort === 'title' ? 'title' : 'updated_at';
  const sign = state.filters.sort === 'new' ? -1 : 1;
  return (a[key] > b[key] ? 1 : a[key] < b[key] ? -1 : 0) * sign || b.id - a.id;
}
function orderRows() {
  const list = $('#note-list');
  state.notes.sort(compareRows);
  const rows = new Map(
    $$('.unp-note-row', list).map((row) => [Number(row.dataset.unpNoteId), row]),
  );
  state.notes.forEach((n, i) => {
    const row = rows.get(n.id);
    if (!row) return;
    const number = (state.page - 1) * 15 + i + 1;
    if (number !== n.number) {
      n.number = number;
      $('.row-number', row).textContent = number;
    }
    if (list.children[i] !== row) {
      if (list.moveBefore) list.moveBefore(row, list.children[i] || null);
      else list.insertBefore(row, list.children[i] || null);
    }
  });
}
function paintMeta(n, kind) {
  if (current === n.id) controls(n);
  const row = $(`[data-unp-note-id="${n.id}"]`);
  if (!row) return;
  const meta = $('.row-meta', row);
  if (kind === 'pin') {
    $('.pinned', meta)?.remove();
    if (n.is_pinned) meta.prepend(node('span', { class: 'pinned', title: t('pin') }, icon('pin')));
    orderRows();
  } else {
    $('.starred', meta)?.remove();
    if (n.is_favorite) {
      const star = node('span', { class: 'starred', title: t('favorite') }, icon('star'));
      const pin = $('.pinned', meta);
      if (pin) pin.after(star);
      else meta.prepend(star);
    }
    row.hidden = filteredOut(n);
    renderCount();
    syncEmptyState();
  }
}
async function reconcileRows() {
  // The server alone knows which row crosses a page boundary. On a single
  // page there is no follow-up GET. Never replace the form or the draft.
  const snapshot = state,
    seq = ++pageSequence;
  const q = new URLSearchParams({ ...snapshot.filters, page: String(snapshot.page) });
  const next = await api('/api/workspace?' + q);
  if (seq !== pageSequence || state !== snapshot || busy) return;
  const live = selected();
  const existing = new Map(snapshot.notes.map((n) => [n.id, n]));
  if (live) existing.set(live.id, live);
  next.notes = next.notes.map((n) => {
    const known = existing.get(n.id);
    if (!known) return n;
    known.number = n.number;
    return known;
  });
  detached = live && !next.notes.includes(live) ? live : null;
  state = next;
  state.selected_id = current;
  renderFilters(true);
  renderList();
}
async function writeMeta(job) {
  const { n, key, kind, token } = job;
  try {
    while (job.confirmed !== n[key]) {
      const value = n[key];
      try {
        await api(`/notes/${n.id}/${kind}`, { [key]: value });
        job.confirmed = value;
        if (state.pages > 1 && (kind === 'pin' || state.filters.favorite)) reconcilePage = true;
      } catch (e) {
        if (n[key] !== job.confirmed) {
          n[key] = job.confirmed;
          paintMeta(n, kind);
          notify(t(kind === 'pin' ? 'pinFailed' : 'favoriteFailed') + ' ' + t(e.message));
        }
        return;
      }
    }
  } finally {
    metadata.delete(token);
    if (!metadata.size && reconcilePage) {
      reconcilePage = false;
      if (!busy) void safe(reconcileRows);
    }
  }
}
function toggleMeta(kind) {
  const n = selected();
  if (busy || !n || n.deleted_at) return;
  const key = kind === 'pin' ? 'is_pinned' : 'is_favorite';
  const token = `${n.id}:${kind}`;
  const confirmed = n[key] ? 1 : 0;
  n[key] = confirmed ? 0 : 1;
  if (kind === 'pin' || state.filters.favorite) pageSequence++;
  paintMeta(n, kind);
  feedback(kind === 'pin' ? $('#editor-pin') : $('#editor-favorite'));
  if (metadata.has(token)) return;
  const job = { token, n, key, kind, confirmed };
  metadata.set(token, job);
  job.done = writeMeta(job);
}

async function changeFilter(change) {
  // Coalesce filters submitted while another request owns the editor.
  if (busy) {
    pendingFilters = { ...pendingFilters, ...change };
    return;
  }
  const list = $('#note-list');
  list.setAttribute('aria-busy', 'true');
  let applied = false;
  try {
    await guarded(async () => {
      await fetchState({ ...state.filters, ...change }, 1, null);
      applied = true;
    });
  } finally {
    if (!busy) {
      list.removeAttribute('aria-busy');
      if (!applied) renderFilters(true);
    }
  }
}
async function mutation(path, data, after) {
  await guarded(async () => {
    const r = await api(path, data);
    await (after ? after(r) : fetchState());
  });
}
function folderField(name = 'folder_id', value = 0) {
  const s = node('select', { name });
  options(s, [[0, t('unfiled')], ...state.folders.map((f) => [f.id, f.name])], value || 0);
  return node('label', {}, node('span', { text: t('folder') }), s);
}
function newNote() {
  modal(
    'newNote',
    [
      field('title', 'title', '', 'text', { required: true, maxlength: 300 }),
      field('body', 'content', '', 'textarea', { rows: 5, maxlength: 2000000 }),
      folderField('folder_id', Math.max(0, state.filters.folder)),
    ],
    async (data) => {
      if (!(await guarded(() => createAndOpen(data)))) throw new Error('pleaseWait');
    },
    'create',
  );
}
async function lifecycle(action) {
  const n = selected();
  if (!n) return;
  if (action === 'purge' && !confirm(t('confirmPurge'))) return;
  if (action === 'delete' && !confirm(t('confirmTrash'))) return;
  await mutation(
    `/notes/${n.id}/${action}`,
    action === 'purge'
      ? { confirm: 1 }
      : action === 'archive'
        ? { is_archived: n.is_archived ? 0 : 1 }
        : {},
    async () => {
      $('#unp-organize-dialog').close();
      await fetchState(state.filters, state.page, null);
    },
  );
}
function openOrganize() {
  const n = selected();
  if (!n || n.deleted_at) return;
  const target = $('#organize-body');
  const folder = folderField('folder_id', n.folder_id || 0);
  const assigned = new Set(n.tags.map((x) => x.id));
  const checkboxes = state.tags.map((tag) =>
    node(
      'label',
      { class: 'check' },
      node('input', {
        type: 'checkbox',
        value: tag.id,
        checked: assigned.has(tag.id),
        on: {
          change: (e) =>
            safe(async () => {
              let intended = e.target.checked;
              try {
                await mutation(
                  `/notes/${n.id}/tags/${tag.id}`,
                  { assigned: intended ? 1 : 0 },
                  async () => {
                    await fetchState();
                    if (selected()?.id === n.id) openOrganize();
                    else $('#unp-organize-dialog').close();
                  },
                );
              } catch (err) {
                e.target.checked = !intended;
                throw err;
              }
            }),
        },
      }),
      chip(tag),
    ),
  );
  $('select', folder).onchange = (e) =>
    safe(async () => {
      const value = e.target.value;
      await mutation(`/notes/${n.id}/folder`, { folder_id: value }, async () => {
        await fetchState();
        if (selected()?.id === n.id) openOrganize();
        else $('#unp-organize-dialog').close();
      });
    });
  target.replaceChildren(
    folder,
    node('h3', { text: t('tag') }),
    ...checkboxes,
    btn(
      'tagsManage',
      () => {
        $('#unp-organize-dialog').close();
        openCatalog('tags');
      },
      { icon: 'tag' },
    ),
    node(
      'div',
      { class: 'form-actions' },
      btn(n.is_archived ? 'unarchive' : 'archiveNote', () => safe(() => lifecycle('archive')), {
        icon: 'archive',
      }),
      btn('toTrash', () => safe(() => lifecycle('delete')), { class: 'danger', icon: 'trash' }),
    ),
  );
  showDialog($('#unp-organize-dialog'));
}
function openCatalog(kind) {
  const items = state[kind],
    key = { tags: 'tagsManage', folders: 'foldersManage', templates: 'templates' }[kind],
    d = $('#unp-tag-dialog');
  $('#catalog-heading').textContent = t(key);
  const target = $('#catalog-body');
  const edit = (item) => {
    d.close();
    const fields = [
      field('name', 'name', item?.name || '', 'text', {
        required: true,
        maxlength: kind === 'tags' ? 40 : 60,
      }),
    ];
    if (kind === 'tags') fields.push(field('color', 'color', item?.color || '#64748b', 'color'));
    if (kind === 'templates')
      fields.push(
        field('title', 'title', item?.title || '', 'text', { required: true, maxlength: 300 }),
        field('body', 'content', item?.content || '', 'textarea', { rows: 6, maxlength: 200000 }),
      );
    modal(
      item ? 'edit' : 'create',
      fields,
      async (data) => {
        let done = false;
        await mutation(`/${kind}/${item ? item.id + '/update' : 'create'}`, data, async () => {
          await fetchState();
          done = true;
        });
        if (!done) throw new Error('invalid');
      },
      item ? 'save' : 'create',
    );
  };
  target.replaceChildren(
    btn('create', () => edit(null), { class: 'primary', icon: 'plus' }),
    node(
      'div',
      { class: 'catalog-list' },
      items.length
        ? items.map((x) =>
            node(
              'div',
              { class: 'item' },
              node(
                'div',
                { class: 'item-text' },
                kind === 'tags' ? chip(x) : node('strong', { text: x.name }),
                kind === 'templates' ? node('p', { text: x.title }) : null,
              ),
              kind === 'templates'
                ? btn(
                    'useTemplate',
                    () =>
                      safe(async () => {
                        await mutation(
                          `/templates/${x.id}/use`,
                          { folder_id: Math.max(0, state.filters.folder) },
                          async (r) => {
                            d.close();
                            await fetchState(activeView(), 1, r.id, 'edit');
                            focusNewNote(r.id);
                          },
                        );
                      }),
                    { icon: 'plus', iconOnly: true },
                  )
                : null,
              btn('edit', () => edit(x), { icon: 'edit', iconOnly: true, class: 'icon' }),
              btn(
                'delete',
                () =>
                  safe(async () => {
                    if (!confirm(t('confirmDelete'))) return;
                    await mutation(`/${kind}/${x.id}/delete`, {}, async () => {
                      await fetchState();
                      openCatalog(kind);
                    });
                  }),
                { icon: 'trash', iconOnly: true, class: 'icon danger' },
              ),
            ),
          )
        : node('p', { class: 'empty', text: t('noItems') }),
    ),
  );
  showDialog(d);
}
export async function leaveNotes() {
  if(metadata.size)await Promise.all([...metadata.values()].map(job=>job.done));
  let ok = false;
  await safe(() =>
    guarded(async () => {
      ok = true;
    }),
  );
  return ok;
}
export function refreshLanguage() {
  if (editorLanguage === getPrefs().language) return;
  editorLanguage = getPrefs().language;
  renderFilters(true);
  renderList();
  if (!$('#note-title') && !busy) renderEditor();
  else {
    controls(selected());
    showDraftStatus();
    for (const [id, key] of [
      ['#note-title', 'title'],
      ['#note-content', 'body'],
    ]) {
      const field = $(id);
      if (!field) continue;
      field.setAttribute('aria-label', t(key));
      field.placeholder = t(key);
    }
    const updated = $('#note-updated');
    if (updated) updated.textContent = `${t('updated')} ${dateLabel(selected()?.updated_at)}`;
    const add = $('#unp-editor-tags .meta-add');
    if (add) {
      add.setAttribute('aria-label', t('addTag'));
      add.title = t('addTag');
      add.replaceChildren(icon('tag'), t('addTag'));
    }
    const save = $('.note-edit-form button[type=submit]');
    if (save) save.textContent = t('save');
  }
}
export function initNotes() {
  if (initialized) return;
  initialized = true;
  const screen = $('#notes-screen');
  new MutationObserver(() => {
    if (screen.hidden && !dirty) switchMode?.('preview');
  }).observe(screen, { attributes: true, attributeFilter: ['hidden'] });
  renderFilters();
  renderList();
  renderEditor();
  $('#new-note').onclick = () => safe(() => guarded(newNote));
  $('#mobile-back').onclick = () =>
    safe(() =>
      guarded(async () => {
        $('#shell').dataset.mobileEditor = 'false';
        switchMode?.('preview');
        const active =
          $('.unp-note-row:not([hidden]) .note-row[aria-current="page"]') ||
          $('.view-nav [aria-current="page"]');
        active?.focus({ preventScroll: true });
        active?.scrollIntoView({ block: 'nearest' });
      }),
    );
  $('#search').maxLength = 500;
  $('#search').addEventListener('input', () => {
    searchVersion++;
  });
  $('#search').addEventListener('search', () => {
    if (!$('#search').value && state.filters.q && !busy) safe(() => changeFilter({ q: '' }));
  });
  $('#search-form').onsubmit = (e) => {
    e.preventDefault();
    safe(() => changeFilter({ q: $('#search').value }));
  };
  $('#sort').onchange = (e) => safe(() => changeFilter({ sort: e.target.value }));
  $('#unp-folder-filter').onchange = (e) =>
    safe(() => changeFilter({ folder: Number(e.target.value) }));
  $('#tag-filter').onchange = (e) => safe(() => changeFilter({ tag: Number(e.target.value) }));
  $$('[data-view]').forEach(
    (b) =>
      (b.onclick = () =>
        safe(() => changeFilter({ view: b.dataset.view, favorite: Number(b.dataset.favorite) }))),
  );
  $$('[data-catalog]').forEach((b) => (b.onclick = () => openCatalog(b.dataset.catalog)));
  $('#prev-page').onclick = () =>
    safe(() => guarded(() => fetchState(state.filters, state.page - 1, null)));
  $('#next-page').onclick = () =>
    safe(() => guarded(() => fetchState(state.filters, state.page + 1, null)));
  $('#editor-pin').onclick = () => safe(() => toggleMeta('pin'));
  $('#editor-favorite').onclick = () => safe(() => toggleMeta('favorite'));
  $('#organize-open').onclick = openOrganize;
  $('#empty-trash').onclick = () =>
    safe(async () => {
      if (confirm(t('confirmEmpty')))
        await mutation('/trash/empty', { confirm: 1 }, () => fetchState(state.filters, 1, null));
    });
  $('#header-save').setAttribute('aria-keyshortcuts', 'Control+S Meta+S');
  $('#header-save').dataset.shortcut = /Mac|iPhone|iPad/.test(navigator.platform)
    ? '⌘ S'
    : 'Ctrl+S';
  document.addEventListener('keydown', (e) => {
    if (e.isComposing || $('#notes-screen').hidden || document.querySelector('dialog[open]'))
      return;
    if (
      (e.ctrlKey || e.metaKey) &&
      !e.altKey &&
      !e.shiftKey &&
      e.key.toLowerCase() === 's' &&
      $('#note-title')?.getClientRects().length
    ) {
      e.preventDefault();
      if (!busy && !e.repeat) safe(() => flush(true));
      return;
    }
    if (
      e.key === '/' &&
      !e.ctrlKey &&
      !e.metaKey &&
      !e.altKey &&
      !e.target.matches('input,textarea,select,[contenteditable]')
    ) {
      e.preventDefault();
      $('#shell').dataset.mobileEditor = 'false';
      $('#search').focus();
    }
  });
  window.addEventListener('beforeunload', (e) => {
    if (dirty || savePromise || metadata.size) {
      e.preventDefault();
      e.returnValue = '';
    }
  });
  window.addEventListener('online', () => {
    if (
      !busy &&
      dirty &&
      getPrefs().editor.autosave &&
      ['', 'network', 'database'].includes(saveError)
    )
      safe(() => flush());
  });
  document.addEventListener('unp:preferenceschange', () => {
    schedule();
    refreshLanguage();
  });
}

// Home shortcuts use internal note selection; the address bar never contains IDs.
export async function openHomeNote(id) {
  await guarded(async () => {
    await fetchState(activeView(), 1, id, 'preview');
    enterEditor();
  });
}
export function openNewNote() {
  newNote();
}
