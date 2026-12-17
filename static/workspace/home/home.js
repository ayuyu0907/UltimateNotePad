import {
  $,
  node,
  btn,
  icon,
  t,
  api,
  safe,
  notify,
  localDate,
  dateLabel,
  getPrefs,
} from '../core/shared.js';
import {
  toolLabel,
  waitForTaskWrites,
  toggleTask,
  taskModal,
  selectAgenda,
} from '../tools/tools.js';
let generation = 0,
  dayTimer;
export function cancelHome() {
  clearInterval(dayTimer);
  generation++;
}
const quick = [
  'discord',
  'ansi',
  'markdown',
  'epoch',
  'discordTime',
  'converter',
  'scratch',
  'json',
];

function section(title, key, action, count, content) {
  const heading = node(
    'h2',
    {},
    t(title),
    count == null ? null : node('span', { class: 'home-count', text: count }),
  );
  const link = node(
    'button',
    { class: 'home-link', type: 'button', on: { click: action } },
    t(key),
    icon('right'),
  );
  return node('section', { class: 'home-card' }, node('header', {}, heading, link), content);
}
function item(glyph, label, sub, action) {
  const button = node(
    'button',
    { type: 'button', class: 'home-item', on: { click: action }, 'data-tip': label },
    node('span', { class: 'item-icon' }, icon(glyph)),
    node('strong', { text: label }),
    sub ? node('small', { text: sub }) : null,
  );
  return button;
}
function empty(key, glyph) {
  return node('p', { class: 'home-empty' }, icon(glyph), t(key));
}

// Old /home responses only include the first five pending tasks. The full
// catalog also contains completed items and descriptions. Only fetch it when
// an older server (or a malformed response) omits a usable daily list.
function validTasks(rows) {
  return (
    Array.isArray(rows) &&
    rows.every(
      (row) =>
        Number.isInteger(row?.id) &&
        typeof row.title === 'string' &&
        (row.description == null || typeof row.description === 'string'),
    )
  );
}

async function dailyTasks(data, day) {
  if (validTasks(data.today_tasks) && (!data.day || data.day === day)) {
    return data.today_tasks;
  }
  const { items } = await api('/api/tasks');
  if (!validTasks(items)) throw new Error('database');
  return items.filter((row) => row.due_date === day).sort((a, b) => b.id - a.id);
}

// The checkbox changes only completion. The text opens the full task and its description.
function todayPanel(day, tasks, open, retry) {
  const en = getPrefs().language === 'en';
  const panel = section(en ? 'Today’s tasks' : '今日のタスク', 'openTasks', open, 0, []);
  const count = $('.home-count', panel);
  if (!tasks) {
    count.hidden = true;
    panel.append(
      node('p', {
        class: 'muted',
        role: 'alert',
        text: en ? 'Could not load today’s tasks.' : '今日のタスクを取得できませんでした。',
      }),
      btn('homeReload', retry),
    );
    return panel;
  }
  count.setAttribute('aria-live', 'polite');
  const rows = node('div', { class: 'home-task-list' });
  const none = empty(en ? 'No tasks today' : '今日のタスクはありません', 'tasks');
  const add = btn('addTask', () => edit(null, null), { icon: 'plus', class: 'home-task-add' });
  panel.append(rows, none, add);
  function update() {
    const total = rows.childElementCount;
    count.textContent = rows.querySelectorAll('input:checked').length + ' / ' + total;
    none.hidden = total > 0;
  }
  function edit(task, row) {
    taskModal(task, {
      due: day,
      saved(next) {
        if (next.due_date !== day) {
          row?.remove();
          notify(en ? 'Saved in Tasks' : 'タスク一覧に保存しました');
        } else if (row) {
          const replacement = makeRow(next);
          row.replaceWith(replacement);
          $('#form-dialog').addEventListener(
            'close',
            () => {
              $('.home-task-text', replacement).focus({ preventScroll: true });
            },
            { once: true },
          );
        } else {
          rows.prepend(makeRow(next));
          rows.scrollTop = 0;
        }
        update();
      },
    });
  }
  function makeRow(task) {
    const check = node('input', {
      type: 'checkbox',
      checked: !!task.completed,
      'aria-label': t('completed') + ' · ' + task.title,
    });
    const detail = node(
      'button',
      { class: 'home-task-text', type: 'button', title: t('edit') + ' · ' + task.title },
      node('strong', { text: task.title }),
      task.description?.trim() ? node('span', { text: task.description.trim() }) : null,
    );
    const row = node(
      'div',
      { class: 'home-task' },
      node('label', { class: 'home-task-check' }, check),
      detail,
    );
    detail.onclick = () => edit(task, row);
    check.onchange = () =>
      toggleTask(task, check.checked, (checked, pending, failure) => {
        check.checked = task.completed = checked;
        row.setAttribute('aria-busy', String(pending));
        detail.disabled = pending;
        if (failure) notify(failure);
        update();
      });
    return row;
  }
  for (const task of tasks) rows.append(makeRow(task));
  update();
  return panel;
}
function overviewContent(r, actions, day, tasks) {
  const agenda = (key) => {
    selectAgenda(key);
    actions.show(key);
  };
  const notes = r.recent.map((n) =>
    item(n.is_pinned ? 'pin' : 'file', n.title, dateLabel(n.updated_at), () => actions.note(n.id)),
  );

  const events = r.events.map((x) =>
    item('clock', x.title, x.event_time, () => agenda('calendar')),
  );
  return [
    section(
      'recentNotes',
      'openNotes',
      () => actions.show('notes'),
      r.note_count,
      notes.length
        ? notes
        : node(
            'div',
            { class: 'home-first' },
            empty('firstDraft', 'notes'),
            btn('newNote', actions.newNote, { icon: 'plus' }),
          ),
    ),
    node(
      'div',
      { class: 'home-agenda' },
      todayPanel(
        day,
        tasks,
        () => agenda('tasks'),
        () => safe(() => renderHome(actions)),
      ),
      section(
        'todayEvents',
        'openCalendar',
        () => agenda('calendar'),
        null,
        events.length ? events : empty('nothingToday', 'calendar'),
      ),
    ),
  ];
}
export async function renderHome(actions) {
  const version = ++generation,
    root = $('#home-screen'),
    day = localDate();
  clearInterval(dayTimer);
  dayTimer = setInterval(() => {
    if (!document.hidden && !root.hidden && !$('dialog[open]') && day !== localDate()) {
      safe(() => renderHome(actions));
    }
  }, 30000);
  const format = new Intl.DateTimeFormat(getPrefs().language === 'ja' ? 'ja-JP' : 'en-US', {
    dateStyle: 'full',
    timeZone: 'Asia/Tokyo',
  });
  const header = node(
    'header',
    { class: 'home-header' },
    node('time', { dateTime: day }, icon('calendar'), format.format(new Date())),
    node('h1', { text: t('homeTitle') }),
    btn('newNote', actions.newNote, { class: 'primary', icon: 'plus' }),
  );
  const quickTools = section(
    'quickToolLinks',
    'browseTools',
    actions.directory,
    null,
    node(
      'div',
      { class: 'home-tool-links' },
      quick.map((k) =>
        node(
          'button',
          { type: 'button', on: { click: () => actions.tool(k) } },
          icon(k),
          node('span', { text: toolLabel(k) }),
        ),
      ),
    ),
  );
  const overview = node(
    'div',
    { class: 'home-overview', 'aria-busy': 'true' },
    node('p', { class: 'muted', text: t('loading') }),
  );
  root.replaceChildren(header, overview, quickTools);
  try {
    await waitForTaskWrites();
    if (version !== generation || root.hidden) return;
    const r = await api('/api/home?day=' + encodeURIComponent(day));
    if (version !== generation || root.hidden) return;
    const tasks = await dailyTasks(r, day).catch(() => null);
    if (version !== generation || root.hidden) return;
    overview.replaceChildren(...overviewContent(r, actions, day, tasks));
  } catch (e) {
    if (version !== generation || root.hidden) return;
    overview.replaceChildren(
      node('p', { class: 'muted', role: 'alert', text: t(e.message) }),
      btn('homeReload', () => safe(() => renderHome(actions))),
    );
  } finally {
    overview.setAttribute('aria-busy', 'false');
  }
}
