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
import { toolLabel, waitForTaskWrites, toggleTask, selectAgenda } from '../tools/tools.js';
let generation = 0;
export function cancelHome() {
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

// Keep a failed row actionable. Successful checks remove only that row.
function pendingPanel(data, open) {
  const panel = section('pendingTasks', 'openTasks', open, data.task_count, []);
  const count = $('.home-count', panel);
  const emptyRow = empty('noPending', 'tasks');
  const more = btn('showAll', open, { icon: 'arrow' });
  more.hidden = true;
  panel.append(emptyRow, more);
  emptyRow.hidden = Boolean(data.task_count);
  const update = () => {
    const remaining = data.task_count - data.tasks.filter((x) => x.completed).length;
    count.textContent = remaining;
    const hasRows = Boolean(panel.querySelector('label'));
    emptyRow.hidden = remaining !== 0 || hasRows;
    more.hidden = !remaining || hasRows;
  };
  for (const task of data.tasks) {
    const check = node('input', {
      type: 'checkbox',
      'aria-label': t('completed') + ' · ' + task.title,
    });
    const row = node(
      'label',
      { class: 'home-item home-task' },
      check,
      node('strong', { text: task.title }),
      task.due_date
        ? node('small', { text: task.due_date === localDate() ? t('today') : task.due_date })
        : null,
    );
    check.onchange = () =>
      toggleTask(task, check.checked, (checked, pending, failure) => {
        check.checked = task.completed = checked;
        row.setAttribute('aria-busy', String(pending));
        if (failure) notify(failure);
        if (checked && !pending) {
          if (document.activeElement === check) $('button', panel).focus({ preventScroll: true });
          row.remove();
        }
        update();
      });
    panel.append(row);
  }
  return panel;
}
function overviewContent(r, actions) {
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
      pendingPanel(r, () => agenda('tasks')),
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
  const format = new Intl.DateTimeFormat(getPrefs().language === 'ja' ? 'ja-JP' : 'en-US', {
    dateStyle: 'full',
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
    overview.replaceChildren(...overviewContent(r, actions));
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
