import './notes/outline.js';
import './core/tooltip.js';
import { clearUtilityMemory } from './tools/utilities.js';
import { $, $$, safe, initSettings, api, t, getPrefs, syncLanguage } from './core/shared.js';
import { initNotes, leaveNotes, openHomeNote, openNewNote } from './notes/notes.js';
import {
  renderScreen,
  cancelTools,
  initTools,
  setTool,
  showToolDirectory,
  waitForTaskWrites,
} from './tools/tools.js';
import { renderHome, cancelHome } from './home/home.js?v=20261217-fuji';
let screen = null,
  busy = false;
const actions = {
  directory: () =>
    safe(async () => {
      if (await show('tools')) showToolDirectory();
    }),
  show: (k) => safe(() => show(k)),
  note: (id) =>
    safe(async () => {
      if (await show('notes')) await openHomeNote(id);
    }),
  newNote: () =>
    safe(async () => {
      if (await show('notes')) openNewNote();
    }),
  tool: (k) => safe(() => show('tools', k)),
};
async function show(which, tool) {
  if (busy || !['home', 'notes', 'tasks', 'calendar', 'tools'].includes(which)) return false;
  if (which === screen && !tool && which !== 'home') {
    if (which === 'tools') showToolDirectory();
    return true;
  }
  busy = true;
  try {
    if (screen === 'notes' && which !== 'notes' && !(await leaveNotes())) return false;
    if (tool && !setTool(tool)) return false;
    closeAccount(false);
    cancelTools();
    cancelHome();
    screen = which;
    $$('[data-screen]').forEach((b) => {
      if (b.dataset.screen === which) b.setAttribute('aria-current', 'page');
      else b.removeAttribute('aria-current');
    });
    $('#home-screen').hidden = which !== 'home';
    $('#notes-screen').hidden = which !== 'notes';
    $('#tools-screen').hidden = which === 'home' || which === 'notes';
    const target =
      which === 'home' ? 'home-screen' : which === 'notes' ? 'main-content' : 'tools-screen';
    $('.skip').href = '#' + target;
    $('#mobile-more').dataset.current = String(which === 'tools');
    if (which === 'tools') $('#mobile-more').setAttribute('aria-current', 'page');
    else $('#mobile-more').removeAttribute('aria-current');
    window.scrollTo(0, 0);
    const main = $('#' + target);
    if (main.getClientRects().length) main.focus({ preventScroll: true });
    else if (which === 'notes') {
      const list = $('.library');
      list.tabIndex = -1;
      $('.skip').href = '#' + list.id;
      list.focus({ preventScroll: true });
    }
    if (which === 'home') void safe(() => renderHome(actions));
    else if (which !== 'notes') {
      $('#tools-screen').replaceChildren();
      void safe(() => renderScreen(which));
    }
    return true;
  } finally {
    busy = false;
  }
}
// Account actions are a disclosure, not a modal. Focus is returned on Escape/close.
const account = $('#account-menu'),
  accountButton = $('#account-open'),
  passwordForm = $('#account-password-form');
let accountBusy = false;
function closeAccount(restoreFocus = false) {
  if (account.hidden) return;
  account.hidden = true;
  accountButton.setAttribute('aria-expanded', 'false');
  $('#account-password').open = false;
  passwordForm.reset();
  $('#account-error').hidden = true;
  if (restoreFocus)
    (matchMedia('(max-width:760px)').matches ? $('#mobile-more') : accountButton).focus({
      preventScroll: true,
    });
}
function openAccount() {
  if (!account.hidden) {
    closeAccount(true);
    return;
  }
  account.hidden = false;
  accountButton.setAttribute('aria-expanded', 'true');
  $('#account-close').focus({ preventScroll: true });
}
accountButton.onclick = openAccount;
$('#account-close').onclick = () => closeAccount(true);
$('#settings-open').addEventListener('click', () => closeAccount(false));
document.addEventListener('pointerdown', (e) => {
  if (
    !account.hidden &&
    !account.contains(e.target) &&
    !accountButton.contains(e.target) &&
    !accountBusy
  )
    closeAccount(false);
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && !account.hidden) {
    e.preventDefault();
    closeAccount(true);
  }
});
document.addEventListener('focusin', (e) => {
  if (
    !account.hidden &&
    !account.contains(e.target) &&
    !accountButton.contains(e.target) &&
    !accountBusy
  )
    closeAccount(false);
});
$('#account-logout').onclick = () =>
  safe(async () => {
    if (accountBusy) return;
    accountBusy = true;
    const b = $('#account-logout');
    b.disabled = true;
    try {
      if (!(await leaveNotes())) return;
      await waitForTaskWrites();
      await api('/account/logout', {});
      clearUtilityMemory();
      location.replace('/login');
    } finally {
      b.disabled = false;
      accountBusy = false;
    }
  });
passwordForm.onsubmit = async (e) => {
  e.preventDefault();
  if (accountBusy) return;
  accountBusy = true;
  const b = $('button[type=submit]', passwordForm),
    error = $('#account-error');
  b.disabled = true;
  error.hidden = true;
  const values = Object.fromEntries(new FormData(passwordForm));
  try {
    if (!(await leaveNotes())) return;
    await waitForTaskWrites();
    await api('/api/account/password', values);
    clearUtilityMemory();
    location.replace('/login');
  } catch (err) {
    error.textContent = t(err.message);
    error.hidden = false;
  } finally {
    b.disabled = false;
    accountBusy = false;
  }
};
account.querySelector('a').addEventListener('click', async (e) => {
  e.preventDefault();
  if (accountBusy) return;
  accountBusy = true;
  try {
    if (!(await leaveNotes())) return;
    await waitForTaskWrites();
    const a = document.createElement('a');
    a.href = '/api/v1/account/export';
    a.download = 'ultimate-notepad.json';
    document.body.append(a);
    a.click();
    a.remove();
    closeAccount(true);
  } finally {
    accountBusy = false;
  }
});
// Preserve old bookmarks on the first load, but consume their query only once.
const legacy = location.pathname === '/' && location.search.length > 1;
if (legacy) history.replaceState(null, '', location.pathname + location.hash);
initSettings();
initNotes();
initTools();
$$('[data-screen]').forEach((b) => (b.onclick = () => safe(() => show(b.dataset.screen))));
let activeLanguage = getPrefs().language;
document.addEventListener('unp:preferenceschange', () => {
  if (activeLanguage === getPrefs().language) return;
  activeLanguage = getPrefs().language;
  if (screen === 'home') safe(() => renderHome(actions));
  else if (screen && screen !== 'notes') safe(() => renderScreen(screen));
});
safe(() => show(legacy ? 'notes' : 'home'));
window.addEventListener('pageshow', (event) => {
  if (event.persisted) location.reload();
});

// A home tab left open must pick up a language change from another tab.
window.addEventListener('storage', event => {
  if (event.key === 'unp.preferences.v1' || event.key === null) syncLanguage();
});
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) syncLanguage();
});
