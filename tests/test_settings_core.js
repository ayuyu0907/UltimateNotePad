// Offline regression check against the actual preference module.
const assert = require('node:assert/strict');
const values = new Map();
const root = { dataset: {}, lang: 'ja' };
globalThis.document = {
  documentElement: root,
  querySelectorAll: () => [],
  dispatchEvent: () => {},
};
globalThis.matchMedia = () => ({ matches: false, addEventListener() {} });
globalThis.localStorage = { getItem: (k) => values.get(k), setItem: (k, v) => values.set(k, v) };
(async () => {
  const { getPrefs, setPrefs, t, commonApiPath } =
    await import('../static/workspace/core/shared.js');
  assert.equal(getPrefs().theme, 'system');
  assert.equal(getPrefs().language, 'ja');
  assert.equal(getPrefs().editor.autosave, true);
  assert.equal(
    setPrefs({
      version: 1,
      theme: 'dark',
      language: 'en',
      editor: { autosave: false, compact: true },
    }),
    true,
  );
  assert.equal(root.dataset.theme, 'dark');
  assert.equal(root.dataset.density, 'compact');
  assert.equal(root.lang, 'en');
  assert.equal(t('dirty'), 'Unsaved');
  assert.equal(t('saving'), 'Saving…');
  assert.equal(t('settings'), 'Settings');
  assert.equal(JSON.parse(values.get('unp.preferences.v1')).editor.autosave, false);
  setPrefs({ version: 1, theme: 'invalid', language: 'xx', editor: { autosave: 'bad' } });
  assert.equal(getPrefs().theme, 'system');
  assert.equal(getPrefs().language, 'ja');
  assert.equal(getPrefs().editor.autosave, true);
  globalThis.localStorage.setItem = () => {
    throw Error('unavailable');
  };
  assert.equal(setPrefs({ theme: 'light' }), false);
  assert.equal(commonApiPath('/notes/5/favorite'), '/api/v1/notes/5/favorite');
  assert.equal(commonApiPath('/api/workspace?q=hello'), '/api/v1/workspace?q=hello');
  console.log('PASS settings, storage failure and API paths');
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
