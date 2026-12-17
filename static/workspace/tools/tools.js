import { utility, utilityNames, utilityLabel } from './utilities.js';
import {
  $,
  node,
  icon,
  btn,
  t,
  api,
  safe,
  notify,
  options,
  field,
  modal,
  getPrefs,
  localDate,
} from '../core/shared.js';
const lang = (ja, en) => (getPrefs().language === 'en' ? en : ja);
const root = () => $('#tools-screen');
let screen = 'tools',
  tool = 'calculator',
  generation = 0,
  calc = { current: '0', left: null, operator: null, fresh: false, expression: '' },
  taskFilter = 'all',
  month = localDate().slice(0, 7),
  day = localDate(),
  timerMode = 'timer';
let unitsCache = null;
function panel(title, ...content) {
  return node('section', { class: 'panel' }, node('h2', { text: t(title) }), ...content);
}
function heading(title, subtitle, action) {
  return node(
    'header',
    { class: 'tool-heading' },
    node(
      'div',
      {},
      node('h1', { text: t(title) }),
      subtitle ? node('p', { class: 'muted', text: subtitle }) : null,
    ),
    action,
  );
}
function itemText(title, desc) {
  return node(
    'div',
    { class: 'item-text' },
    node('strong', { text: title }),
    desc ? node('p', { text: desc }) : null,
  );
}
function render(items, version) {
  if (version !== generation) return;
  root().replaceChildren(...items);
  root().setAttribute('aria-busy', 'false');
}
function calcDisplay() {
  const output = $('#calc-output'),
    hist = $('#calc-expression');
  if (output) output.textContent = calc.current;
  if (hist) hist.textContent = calc.expression;
}
// Dispatch key presses in order, including digits typed while a result is in flight.
let calcQueue = Promise.resolve();
function calcKey(k) {
  calcQueue = calcQueue.then(() => safe(() => applyKey(k)));
}
async function applyKey(k) {
  if (k === 'AC') {
    calc = { current: '0', left: null, operator: null, fresh: false, expression: '' };
  } else if (k === '⌫') {
    if (!calc.fresh) calc.current = calc.current.slice(0, -1).replace(/^-$/, '') || '0';
  } else if (k === '±') {
    if (calc.current !== '0')
      calc.current = calc.current.startsWith('-') ? calc.current.slice(1) : '-' + calc.current;
  } else if (k === '%') {
    const r = await api('/api/calculator', { left: calc.current, operator: '/', right: '100' });
    calc.current = r.result;
    calc.fresh = true;
    calc.expression = r.expression;
    void loadHistory();
  } else if (/^[0-9.]$/.test(k)) {
    if (calc.fresh) {
      calc.current = '0';
      calc.fresh = false;
    }
    if (k === '.' && !calc.current.includes('.') && !/[eE]/.test(calc.current)) calc.current += '.';
    else if (k !== '.' && calc.current.length < 30)
      calc.current = calc.current === '0' ? k : calc.current + k;
  } else {
    const op = { '÷': '/', '×': '*', '−': '-', '+': '+', '=': '=' }[k];
    if (!op) return;
    if (calc.operator && calc.left !== null && (!calc.fresh || op === '=')) {
      const r = await api('/api/calculator', {
        left: calc.left,
        operator: calc.operator,
        right: calc.current,
      });
      calc.current = r.result;
      calc.expression = r.expression + ' =';
      void loadHistory();
    }
    if (op === '=') {
      calc.left = null;
      calc.operator = null;
      calc.fresh = true;
    } else {
      calc.left = calc.current;
      calc.operator = op;
      calc.fresh = true;
      calc.expression = calc.left + ' ' + k;
    }
  }
  calcDisplay();
}
let historyRequest = 0;
async function loadHistory() {
  const list = $('#calc-history');
  if (!list) return;
  const request = ++historyRequest;
  try {
    const { items } = await api('/api/calculator/history');
    if (!list.isConnected || request !== historyRequest) return;
    $('#clear-history').hidden = !items.length;
    list.replaceChildren(
      ...(items.length
        ? items.map((x) =>
            node(
              'div',
              { class: 'item' },
              itemText(x.expression + ' =', x.result),
              btn(
                'apply',
                () => {
                  calc.current = x.result;
                  calc.fresh = true;
                  calc.left = null;
                  calc.operator = null;
                  calc.expression = x.expression + ' =';
                  calcDisplay();
                },
                { icon: 'arrow', iconOnly: true, class: 'icon' },
              ),
            ),
          )
        : [
            node(
              'div',
              { class: 'history-empty' },
              icon('history'),
              node('p', {
                text: lang('計算結果がここに表示されます', 'Your calculations will appear here'),
              }),
            ),
          ]),
    );
  } catch (err) {
    if (list.isConnected && request === historyRequest)
      list.replaceChildren(node('p', { text: t(err.message) }), btn('retry', loadHistory));
  }
}
function calculator() {
  const keys = [
    'AC',
    '±',
    '⌫',
    '÷',
    '7',
    '8',
    '9',
    '×',
    '4',
    '5',
    '6',
    '−',
    '1',
    '2',
    '3',
    '+',
    '0',
    '.',
    '%',
    '=',
  ];
  const clear = btn(
    'clearHistory',
    () =>
      safe(async () => {
        if (confirm(t('confirmHistory'))) {
          await api('/api/calculator/history/clear', {});
          await loadHistory();
        }
      }),
    { class: 'icon danger', icon: 'trash', iconOnly: true },
  );
  clear.id = 'clear-history';
  clear.hidden = true;
  return node(
    'div',
    { class: 'tool-grid calc-workspace' },
    panel(
      'calculator',
      node(
        'div',
        { class: 'calc-screen' },
        node('div', { class: 'calc-expression', id: 'calc-expression', text: calc.expression }),
        node('output', {
          class: 'result-output',
          id: 'calc-output',
          text: calc.current,
          'aria-live': 'polite',
        }),
      ),
      node(
        'div',
        { class: 'calculator-keys' },
        keys.map((k) =>
          node('button', {
            type: 'button',
            class: k === '=' ? 'primary' : /[0-9.]/.test(k) ? '' : 'operator',
            text: k,
            on: { click: () => calcKey(k) },
          }),
        ),
      ),
    ),
    node(
      'section',
      { class: 'panel' },
      node('header', { class: 'history-heading' }, node('h2', { text: t('history') }), clear),
      node('div', { class: 'item-list', id: 'calc-history' }, node('p', { text: t('loading') })),
    ),
  );
}
export function taskModal(item = null, { due = '', saved } = {}) {
  const view = screen;
  modal(
    item ? 'edit' : 'addTask',
    [
      field('title', 'title', item?.title || '', 'text', { required: true, maxlength: 300 }),
      field(lang('説明（任意）', 'Description (optional)'), 'description', item?.description || '', 'textarea', {
        rows: 3,
        placeholder: lang('手順や持ち物などをメモ', 'Add instructions or a short reminder'),
        maxlength: 20000,
      }),
      field('due', 'due_date', item?.due_date || due, 'date'),
      node(
        'label',
        { class: 'check' },
        node('input', {
          type: 'checkbox',
          name: 'completed',
          value: '1',
          checked: !!item?.completed,
        }),
        t('completed'),
      ),
    ],
    async (data) => {
      const result = await api('/api/tasks/' + (item ? item.id + '/update' : 'create'), {
        ...data,
        completed: data.completed || 0,
      });
      if (saved) {
        saved({ ...data, id: result.id, completed: Number(data.completed || 0), title: data.title.trim() });
        return;
      }
      if (!item && view === 'tasks' && taskFilter !== 'all')
        taskFilter = data.completed ? 'done' : 'open';
      await refreshCurrent(view);
    },
    item ? 'save' : 'create',
  );
}
// A write may finish after navigating away. Never repaint another screen.
function refreshCurrent(view) {
  if (!root().hidden && screen === view) return renderScreen(view);
}
function deleteItem(url, view) {
  return btn(
    'delete',
    (e) =>
      safe(async () => {
        if (!confirm(t('confirmDelete'))) return;
        const control = e.currentTarget;
        control.disabled = true;
        try {
          await api(url, {});
          await refreshCurrent(view);
        } finally {
          control.disabled = false;
        }
      }),
    { icon: 'trash', iconOnly: true, class: 'icon danger' },
  );
}
function editItem(action) {
  return btn('edit', action, { icon: 'edit', iconOnly: true, class: 'icon' });
}
function formatDate(iso, options) {
  return new Intl.DateTimeFormat(lang('ja-JP', 'en-US'), options).format(
    new Date(iso + 'T00:00:00'),
  );
}
// Coalesce rapid toggles per row. Other rows and the active filter stay usable.
// Reopening the task list waits for outstanding writes before the next GET.
const taskWrites = new Map();
export async function waitForTaskWrites() {
  if (taskWrites.size) await Promise.all([...taskWrites.values()].map((x) => x.pending));
}
export function selectAgenda(section) {
  if(section==='tasks')taskFilter='all';
  if(section==='calendar'){day=localDate();month=day.slice(0,7)}
}
export function toggleTask(item, checked, paint) {
  const queued = taskWrites.get(item.id);
  if (queued) {
    queued.desired = checked;
    paint(checked, true);
    return;
  }
  const entry = { desired: checked };
  let confirmed = Boolean(item.completed);
  taskWrites.set(item.id, entry);
  paint(checked, true);
  entry.pending = safe(async () => {
    let failure = '';
    try {
      while (confirmed !== entry.desired) {
        const next = entry.desired;
        await api('/api/tasks/' + item.id + '/complete', { completed: next ? 1 : 0 });
        confirmed = next;
      }
    } catch (err) {
      failure = t('error') + ' · ' + t(err.message || 'network');
    } finally {
      taskWrites.delete(item.id);
      paint(confirmed, false, failure);
    }
  });
}
function taskRow(item, update) {
  const row = node('div', { class: 'item task-row' });
  const box = node('input', {
    type: 'checkbox',
    id: 'task-' + item.id,
    'aria-label': t('completed') + ' · ' + item.title,
  });
  const detail = itemText(item.title);
  if (item.description?.trim()) {
    const description = node('button', {
      type: 'button',
      class: 'task-description',
      text: item.description,
      'aria-expanded': 'false',
      title: lang('説明を展開', 'Expand description'),
    });
    description.onclick = () => {
      const expand = description.getAttribute('aria-expanded') === 'false';
      description.setAttribute('aria-expanded', String(expand));
      description.title = expand ? lang('説明を折りたたむ', 'Collapse description') : lang('説明を展開', 'Expand description');
    };
    detail.append(description);
  }
  const status = node('span', { class: 'task-status', role: 'status' });
  const due = node('time', { class: 'task-due', datetime: item.due_date });
  if (item.due_date) detail.append(due);
  const edit = editItem(() => taskModal(item));
  const remove = deleteItem('/api/tasks/' + item.id + '/delete', 'tasks');
  function paint(checked, pending, failure = '') {
    item.completed = checked;
    box.checked = checked;
    edit.disabled = remove.disabled = pending;
    row.classList.toggle('done', checked);
    row.setAttribute('aria-busy', String(pending));
    status.textContent = pending ? t('saving') : failure;
    status.classList.toggle('failure', Boolean(failure));
    if (item.due_date) {
      const overdue = !checked && item.due_date < localDate();
      const date =
        item.due_date === localDate()
          ? t('today')
          : formatDate(item.due_date, { year: 'numeric', month: 'short', day: 'numeric' });
      due.classList.toggle('overdue', overdue);
      due.replaceChildren(
        icon('calendar'),
        overdue ? lang('期限超過', 'Overdue') + ' · ' + date : date,
      );
    }
    if (row.isConnected && !root().hidden) update(row);
    else if (failure) notify(failure);
  }
  box.onchange = () => toggleTask(item, box.checked, paint);
  paint(Boolean(item.completed), false);
  detail.append(status);
  row.append(node('label', { class: 'task-check' }, box), detail, edit, remove);
  return row;
}
async function tasks(version) {
  await waitForTaskWrites();
  if (version !== generation) return;
  const { items } = await api('/api/tasks');
  if (version !== generation) return;
  const tabs = node('div', { class: 'task-filters', role: 'group', 'aria-label': t('filter') });
  const add = () => btn('addTask', () => taskModal(), { class: 'primary', icon: 'plus' });
  const emptyText = node('strong');
  const empty = node(
    'div',
    { class: 'task-empty' },
    icon('tasks'),
    emptyText,
    items.length
      ? btn(lang('すべて表示', 'Show all'), () => {
          tabs.firstElementChild.focus();
          filterBy('all');
        })
      : add(),
  );
  const progress = node('progress', { max: items.length || 1, 'aria-label': t('completed') });
  const percent = node('span');
  const rows = items.map((item) => taskRow(item, update));
  function update(changedRow) {
    const done = items.filter((x) => x.completed).length;
    const counts = { all: items.length, open: items.length - done, done };
    for (const tab of tabs.children) tab.lastElementChild.textContent = counts[tab.dataset.filter];
    progress.value = done;
    percent.textContent = Math.round((done / (items.length || 1)) * 100) + '%';
    const matches = (item) =>
      taskFilter === 'all' || (taskFilter === 'done' ? item.completed : !item.completed);
    let visible = 0;
    rows.forEach((row, i) => {
      // Keep the pending row clickable so a second tap reverses a change.
      const hide = !matches(items[i]) && row.getAttribute('aria-busy') !== 'true';
      if (hide && row === changedRow && row.contains(document.activeElement))
        $('[aria-pressed=true]', tabs).focus({ preventScroll: true });
      row.hidden = hide;
      if (!hide) visible++;
    });
    empty.hidden = visible > 0;
  }
  function filterBy(key) {
    taskFilter = key;
    for (const tab of tabs.children)
      tab.setAttribute('aria-pressed', String(tab.dataset.filter === key));
    emptyText.textContent =
      key === 'all'
        ? t('taskEmpty')
        : key === 'done'
          ? lang('完了したタスクはありません', 'No completed tasks')
          : lang('未完了のタスクはありません', 'No open tasks');
    update();
  }
  if (!items.length) taskFilter = 'all';
  for (const [key, label] of [
    ['all', lang('すべて', 'All')],
    ['open', t('open')],
    ['done', t('completed')],
  ]) {
    tabs.append(
      node(
        'button',
        { type: 'button', 'data-filter': key, on: { click: () => filterBy(key) } },
        label,
        node('span'),
      ),
    );
  }
  filterBy(taskFilter);
  const stats = items.length
    ? node(
        'div',
        { class: 'task-stats' },
        tabs,
        node('div', { class: 'task-progress' }, progress, percent),
      )
    : null;
  const list = node('div', { class: 'item-list task-list' }, rows, empty);
  render(
    [
      heading('tasks', null, items.length ? add() : null),
      node('section', { class: 'task-workspace' }, stats, list),
    ],
    version,
  );
}
function eventModal(item = null) {
  modal(
    item ? 'edit' : 'addEvent',
    [
      field('title', 'title', item?.title || '', 'text', { required: true, maxlength: 300 }),
      field('date', 'event_date', item?.event_date || day, 'date', { required: true }),
      field('time', 'event_time', item?.event_time || '', 'time'),
      field('description', 'description', item?.description || '', 'textarea', {
        rows: 4,
        maxlength: 20000,
      }),
    ],
    async (data) => {
      await api('/api/calendar/' + (item ? item.id + '/update' : 'create'), data);
      day = data.event_date;
      month = day.slice(0, 7);
      await refreshCurrent('calendar');
    },
    item ? 'save' : 'create',
  );
}
function changeMonth(next, focus) {
  day = next;
  month = day.slice(0, 7);
  safe(async () => {
    const pending = renderScreen('calendar'),
      request = generation;
    await pending;
    if (request === generation && document.activeElement === document.body)
      $(focus, root())?.focus({ preventScroll: true });
  });
}
function monthShift(offset) {
  const d = new Date(month + '-01T00:00:00');
  d.setMonth(d.getMonth() + offset);
  const next = localDate(d);
  if (next.length !== 10 || next.startsWith('0000')) return;
  changeMonth(next, offset < 0 ? '.previous-month' : '.next-month');
}
function agenda(entries) {
  const events = entries.events.map((x) =>
    node(
      'div',
      { class: 'item' },
      itemText((x.event_time ? x.event_time + ' · ' : '') + x.title, x.description),
      editItem(() => eventModal(x)),
      deleteItem('/api/calendar/' + x.id + '/delete', 'calendar'),
    ),
  );
  const tasks = entries.tasks.map((x) =>
    node(
      'div',
      { class: 'item' + (x.completed ? ' done' : '') },
      itemText(x.title, t('taskDue') + (x.completed ? ' · ' + t('completed') : '')),
      editItem(() => taskModal(x)),
    ),
  );
  return node(
    'section',
    { class: 'day-agenda', 'aria-live': 'polite' },
    node(
      'h2',
      {},
      icon('calendar'),
      formatDate(day, { month: 'long', day: 'numeric', weekday: 'short' }),
    ),
    events.length || tasks.length
      ? [...events, ...tasks]
      : node('p', { class: 'muted', text: t('noEvents') }),
  );
}
async function calendar(version) {
  await waitForTaskWrites();
  if (version !== generation) return;
  const results = await api('/api/calendar?month=' + encodeURIComponent(month));
  if (version !== generation) return;
  const first = new Date(month + '-01T00:00:00');
  const last = new Date(first);
  last.setMonth(last.getMonth() + 1, 0);
  const today = localDate(),
    days = last.getDate();
  const byDate = new Map(
    Array.from({ length: days }, (_, i) => [
      month + '-' + String(i + 1).padStart(2, '0'),
      { events: [], tasks: [] },
    ]),
  );
  for (const x of results.events) byDate.get(x.event_date)?.events.push(x);
  for (const x of results.tasks) byDate.get(x.due_date)?.tasks.push(x);
  const weekday = lang(
    ['日', '月', '火', '水', '木', '金', '土'],
    ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
  );
  const grid = node(
    'div',
    { class: 'calendar-grid' },
    weekday.map((w) => node('span', { class: 'weekday', text: w })),
    Array.from({ length: first.getDay() }, () => node('span', { 'aria-hidden': 'true' })),
  );
  const detail = node('div', { class: 'calendar-detail' }, agenda(byDate.get(day)));
  function select(button) {
    const previous = $('[aria-pressed=true]', grid);
    previous.setAttribute('aria-pressed', 'false');
    previous.tabIndex = -1;
    day = button.dataset.day;
    button.setAttribute('aria-pressed', 'true');
    button.tabIndex = 0;
    detail.replaceChildren(agenda(byDate.get(day)));
  }
  for (const [date, { events, tasks }] of byDate) {
    const count = events.length + tasks.length;
    const entry = node(
      'button',
      {
        class: 'calendar-day' + (date === today ? ' today' : ''),
        type: 'button',
        'data-day': date,
        'aria-current': date === today ? 'date' : null,
        tabindex: date === day ? 0 : -1,
        'aria-pressed': String(date === day),
        'aria-label': date + ' · ' + count + lang('件', ' items'),
        on: { click: (e) => select(e.currentTarget) },
      },
      node('strong', { text: Number(date.slice(-2)) }),
      count
        ? node(
            'small',
            { class: 'day-summary' },
            node('span', { text: events[0]?.title || tasks[0].title }),
            count > 1 ? node('b', { text: '+' + (count - 1) }) : null,
          )
        : null,
    );
    grid.append(entry);
  }
  grid.onkeydown = (e) => {
    const delta = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[e.key];
    if (!delta || e.altKey || e.metaKey || e.ctrlKey) return;
    e.preventDefault();
    const date = new Date(day + 'T00:00:00');
    date.setDate(date.getDate() + delta);
    const next = localDate(date);
    if (next.length !== 10 || next.startsWith('0000')) return;
    const entry = $('[data-day="' + next + '"]', grid);
    if (!entry) {
      changeMonth(next, '[aria-pressed=true]');
      return;
    }
    select(entry);
    entry.focus();
  };
  const controls = node(
    'div',
    { class: 'month-controls' },
    node('h2', { text: formatDate(month + '-01', { year: 'numeric', month: 'long' }) }),
    btn(lang('前の月', 'Previous month'), () => monthShift(-1), {
      icon: 'left',
      iconOnly: true,
      class: 'icon previous-month',
    }),
    btn('today', () => changeMonth(localDate(), '.back-today'), { class: 'back-today' }),
    btn(lang('次の月', 'Next month'), () => monthShift(1), {
      icon: 'right',
      iconOnly: true,
      class: 'icon next-month',
    }),
  );
  render(
    [
      heading(
        'calendar',
        null,
        btn('addEvent', () => eventModal(), { class: 'primary', icon: 'plus' }),
      ),
      node(
        'div',
        { class: 'calendar-layout' },
        node('section', { class: 'month-panel' }, controls, grid),
        detail,
      ),
    ],
    version,
  );
}
const TIMER_KEY =
  'unp.timers.v2.' + (JSON.parse($('#workspace-state').textContent).account_id || 0);
let clocks = {
  timer: { running: false, remaining: 300000, duration: 300000, end: 0 },
  stopwatch: { running: false, elapsed: 0, start: 0 },
};
try {
  const data = JSON.parse(localStorage.getItem(TIMER_KEY) || 'null');
  for (const mode of ['timer', 'stopwatch']) {
    const v = data?.[mode];
    if (v && typeof v.running === 'boolean') {
      const next = { ...clocks[mode] };
      for (const k of Object.keys(next))
        if (typeof next[k] === 'number' && Number.isFinite(v[k]) && v[k] >= 0 && v[k] <= 9e15)
          next[k] = v[k];
      next.running = v.running;
      clocks[mode] = next;
    }
  }
} catch {}
function persist() {
  try {
    localStorage.setItem(TIMER_KEY, JSON.stringify(clocks));
  } catch {}
}
function elapsed(mode) {
  const c = clocks[mode];
  return mode === 'timer'
    ? Math.max(0, c.running ? c.end - Date.now() : c.remaining)
    : c.elapsed + (c.running ? Math.max(0, Date.now() - c.start) : 0);
}
function clockText(ms, mode) {
  let s = mode === 'timer' ? Math.ceil(ms / 1000) : Math.floor(ms / 1000),
    h = Math.floor(s / 3600),
    m = Math.floor((s % 3600) / 60),
    sec = s % 60;
  return [h, m, sec].map((x) => String(x).padStart(2, '0')).join(':');
}
function tick() {
  let c = clocks.timer;
  if (c.running && elapsed('timer') === 0) {
    c.running = false;
    c.remaining = 0;
    persist();
  }
  const el = $('#timer-display');
  if (!el) return;
  const clock = clocks[timerMode];
  let ms = elapsed(timerMode);
  const time = clockText(ms, timerMode);
  if (el.textContent !== time) el.textContent = time;
  const status = $('#timer-status');
  const nextStatus = timerMode === 'timer' && !ms ? t('finished') : '';
  if (status.textContent !== nextStatus) status.textContent = nextStatus;
  const progress = $('#timer-progress');
  if (progress) progress.value = clock.duration ? Math.min(1, ms / clock.duration) : 0;
  const start = $('#clock-start');
  if (start && start.textContent !== t(clock.running ? 'pause' : 'start')) {
    start.textContent = t(clock.running ? 'pause' : 'start');
    start.setAttribute('aria-label', start.textContent);
  }
}
setInterval(tick, 200);
function timer() {
  const c = clocks[timerMode];
  const select = node(
    'div',
    { class: 'tool-tabs' },
    ['timer', 'stopwatch'].map((mode) => {
      const b = btn(mode, () => {
        timerMode = mode;
        safe(() => renderScreen('tools'));
      });
      b.setAttribute('aria-pressed', String(mode === timerMode));
      return b;
    }),
  );
  const form = node(
    'form',
    {
      class: 'tool-form',
      on: {
        submit: (e) => {
          e.preventDefault();
          const data = Object.fromEntries(new FormData(e.target));
          let seconds =
            Number(data.hours) * 3600 + Number(data.minutes) * 60 + Number(data.seconds);
          if (!Number.isInteger(seconds) || seconds < 1 || seconds > 359999) {
            notify('invalid');
            return;
          }
          clocks.timer = {
            running: false,
            duration: seconds * 1000,
            remaining: seconds * 1000,
            end: 0,
          };
          persist();
          tick();
        },
      },
    },
    node(
      'div',
      { class: 'field-row' },
      field('hours', 'hours', Math.floor(c.duration / 3600000) || 0, 'number', {
        min: 0,
        max: 99,
        required: true,
      }),
      field('minutes', 'minutes', Math.floor(((c.duration || 0) % 3600000) / 60000), 'number', {
        min: 0,
        max: 59,
        required: true,
      }),
      field('seconds', 'seconds', Math.floor(((c.duration || 0) % 60000) / 1000), 'number', {
        min: 0,
        max: 59,
        required: true,
      }),
    ),
    node('button', { type: 'submit', text: t('apply') }),
  );
  const start = btn(
    c.running ? 'pause' : 'start',
    () => {
      const clock = clocks[timerMode];
      if (timerMode === 'timer') {
        if (clock.running) {
          clock.remaining = elapsed('timer');
          clock.running = false;
        } else {
          if (!clock.remaining) clock.remaining = clock.duration;
          clock.end = Date.now() + clock.remaining;
          clock.running = true;
        }
      } else {
        if (clock.running) {
          clock.elapsed = elapsed('stopwatch');
          clock.running = false;
        } else {
          clock.start = Date.now();
          clock.running = true;
        }
      }
      persist();
      tick();
    },
    { class: 'primary' },
  );
  start.id = 'clock-start';
  return panel(
    timerMode,
    select,
    timerMode === 'timer' ? form : null,
    node('output', {
      id: 'timer-display',
      class: 'timer-digits',
      text: clockText(elapsed(timerMode), timerMode),
    }),
    timerMode === 'timer'
      ? node('progress', {
          id: 'timer-progress',
          class: 'timer-progress',
          max: 1,
          value: c.duration ? elapsed('timer') / c.duration : 0,
        })
      : null,
    node('p', { id: 'timer-status', class: 'muted', role: 'status', 'aria-live': 'polite' }),
    node(
      'div',
      { class: 'timer-controls' },
      start,
      btn('resetTimer', () => {
        if (timerMode === 'timer')
          clocks.timer = {
            ...clocks.timer,
            running: false,
            remaining: clocks.timer.duration,
            end: 0,
          };
        else clocks.stopwatch = { running: false, elapsed: 0, start: 0 };
        persist();
        tick();
      }),
    ),
  );
}
let conversionState = { category: 'length', source: 'm', target: 'km', value: '1', result: '' };
async function converter(version) {
  if (!unitsCache) unitsCache = (await api('/api/units')).units;
  if (version !== generation) return;
  const c = conversionState,
    category = node('select', {
      name: 'category',
      on: {
        change: (e) => {
          c.category = e.target.value;
          const u = unitsCache[c.category];
          c.source = u[0];
          c.target = u[1];
          c.result = '';
          safe(() => renderScreen('tools'));
        },
      },
    });
  options(
    category,
    Object.keys(unitsCache).map((k) => [k, t(k)]),
    c.category,
  );
  let revision = 0;
  function update(key, v) {
    c[key] = v;
    c.result = '';
    result.textContent = '';
    revision++;
  }
  const from = node('select', {
      name: 'source',
      on: { change: (e) => update('source', e.target.value) },
    }),
    to = node('select', {
      name: 'target',
      on: { change: (e) => update('target', e.target.value) },
    });
  const u = unitsCache[c.category];
  options(
    from,
    u.map((x) => [x, x]),
    c.source,
  );
  options(
    to,
    u.map((x) => [x, x]),
    c.target,
  );
  const value = field('value', 'value', c.value, 'text', { inputmode: 'decimal', required: true });
  $('input', value).oninput = (e) => update('value', e.target.value);
  const result = node('output', { class: 'result-output', 'aria-live': 'polite', text: c.result });
  const form = node(
    'form',
    {
      class: 'tool-form',
      on: {
        submit: (e) => {
          e.preventDefault();
          safe(async () => {
            const current = ++revision;
            const r = await api('/api/convert', Object.fromEntries(new FormData(e.target)));
            if (current !== revision || !result.isConnected) return;
            c.result = r.result;
            result.textContent = r.result;
          });
        },
      },
    },
    node('label', {}, t('category'), category),
    value,
    node(
      'div',
      { class: 'field-row' },
      node('label', {}, t('from'), from),
      node('label', {}, t('to'), to),
    ),
    node('button', { type: 'submit', class: 'primary', text: t('convert') }),
    result,
  );
  return panel('converter', form);
}
export const toolGroups = [
  ['calculator', 'timer', 'converter'],
  ['epoch', 'discordTime', 'snowflake'],
  ['markdown', 'discord', 'ansi', 'scratch'],
  ['json', 'base64', 'url', 'hash', 'uuid', 'password', 'text', 'color', 'regex'],
];
export const toolLabel = (k) => (utilityNames[k] ? utilityLabel(k) : t(k));
let directoryOpen = false;
export function showToolDirectory() {
  directoryOpen = true;
  const picker = $('#tool-picker');
  if (!picker) return;
  picker.open = true;
  picker.scrollIntoView({ block: 'nearest' });
  $('input', picker).focus();
}
export function setTool(k) {
  if (!toolGroups.some((g) => g.includes(k))) return false;
  tool = k;
  directoryOpen = false;
  return true;
}
export async function renderScreen(which) {
  screen = which;
  const version = ++generation;
  root().dataset.view = which;
  root().setAttribute('aria-busy', 'true');
  root().replaceChildren(
    heading(which),
    node('div', { class: 'load-state', role: 'status' }, node('p', { text: t('loading') })),
  );
  try {
    await renderSelected(which, version);
  } catch (e) {
    if (version !== generation) return;
    render(
      [
        heading(which),
        node(
          'div',
          { class: 'load-state', role: 'alert' },
          node('p', { text: t(e.message || 'network') }),
          btn('retry', () => safe(() => renderScreen(which)), { class: 'primary' }),
        ),
      ],
      version,
    );
  } finally {
    if (version === generation) root().setAttribute('aria-busy', 'false');
  }
}
function toolDirectory() {
  const chooser = node('details', { class: 'tool-picker', id: 'tool-picker' });
  chooser.open = directoryOpen;
  const summary = node(
    'summary',
    {},
    icon('grid'),
    t('browseTools'),
    node('span', { class: 'tool-picker-chevron', 'aria-hidden': 'true' }, icon('chevron')),
  );
  const hint = lang('ツールを検索', 'Search tools');
  const input = node('input', { type: 'search', 'aria-label': hint, placeholder: hint });
  const empty = node('p', {
    class: 'muted',
    role: 'status',
    text: lang('一致するツールがありません', 'No matching tools'),
    hidden: true,
  });
  const groups = lang(
    ['基本ツール', '時刻・Discord', '文章', '開発ツール'],
    ['Essentials', 'Time & Discord', 'Writing', 'Developer'],
  );
  function select(key) {
    setTool(key);
    chooser.open = false;
    safe(async () => {
      await renderScreen('tools');
      if (screen === 'tools' && !root().hidden) $('#tool-picker summary')?.focus();
    });
  }
  const sections = toolGroups.map((group, i) =>
    node(
      'section',
      { class: 'tool-group', 'data-group': i },
      node('h2', {}, icon(['calculator', 'clock', 'type', 'code'][i]), groups[i]),
      node(
        'div',
        { class: 'tool-tabs' },
        group.map((key) =>
          node(
            'button',
            {
              type: 'button',
              'data-tool': key,
              'aria-pressed': String(key === tool),
              on: { click: () => select(key) },
            },
            toolLabel(key),
            key === tool ? icon('check') : null,
          ),
        ),
      ),
    ),
  );
  const tabs = node(
    'div',
    { class: 'tool-directory' },
    node('label', { class: 'tool-search' }, icon('search'), input),
    empty,
    ...sections,
  );
  chooser.append(summary, tabs);
  input.oninput = () => {
    const term = input.value.trim().normalize('NFKC').toLowerCase();
    for (const section of sections) {
      for (const option of section.querySelectorAll('button')) {
        const key = option.dataset.tool;
        const words = [key, option.textContent, ...(utilityNames[key] || [])]
          .join(' ')
          .normalize('NFKC')
          .toLowerCase();
        option.hidden = !words.includes(term);
      }
      section.hidden = !section.querySelector('button:not([hidden])');
    }
    empty.hidden = sections.some((x) => !x.hidden);
  };
  chooser.onkeydown = (e) => {
    if (e.isComposing) return;
    if (e.key === 'Escape' && chooser.open) {
      e.preventDefault();
      chooser.open = false;
      summary.focus();
    }
    if (e.key === 'Enter' && e.target === input) {
      e.preventDefault();
      $('button:not([hidden])', tabs)?.click();
    }
  };
  chooser.addEventListener('toggle', () => {
    if (!chooser.isConnected) return;
    directoryOpen = chooser.open;
    if (!chooser.open) {
      input.value = '';
      input.oninput();
    }
  });
  return chooser;
}
async function renderSelected(which, version) {
  if (which === 'tasks') return tasks(version);
  if (which === 'calendar') return calendar(version);
  const chooser = toolDirectory();
  let content;
  if (tool === 'calculator') content = calculator();
  else if (tool === 'timer') content = timer();
  else if (tool === 'converter') content = await converter(version);
  else content = utility(tool);
  if (!content || version !== generation) return;
  content.dataset.tool = tool;
  render([node('div', { class: 'tool-hub' }, heading('tools'), chooser), content], version);
  if (tool === 'calculator') await loadHistory();
  if (tool === 'timer') tick();
}
export function cancelTools() {
  generation++;
}
export function initTools() {
 window.addEventListener('beforeunload', e=>{if(taskWrites.size){e.preventDefault();e.returnValue='';}});
  document.addEventListener('keydown', (e) => {
    if (
      screen !== 'tools' ||
      tool !== 'calculator' ||
      root().hidden ||
      e.ctrlKey ||
      e.metaKey ||
      e.altKey ||
      e.target.matches('input,textarea,select,summary,button:not(.calculator-keys button)') ||
      (e.key === 'Enter' && e.target.matches('button')) ||
      $('#tool-picker')?.open ||
      document.querySelector('dialog[open]') ||
      !$('#account-menu').hidden ||
      !$('#home-screen').hidden
    )
      return;
    const k =
      { Enter: '=', Escape: 'AC', Backspace: '⌫', '*': '×', '/': '÷', '-': '−' }[e.key] || e.key;
    if (/^[0-9.+%=]$/.test(k) || ['AC', '⌫', '×', '÷', '−'].includes(k)) {
      e.preventDefault();
      calcKey(k);
    }
  });
}
