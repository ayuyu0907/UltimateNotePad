// Run before the first paint on all Web screens.
(() => {
  try {
    const p = JSON.parse(localStorage.getItem('unp.preferences.v1') || '{}') || {};
    const root = document.documentElement;
    const system = matchMedia('(prefers-color-scheme: dark)');
    const update = () => {
      if (root.dataset.userTheme) return;
      const dark = p.theme === 'dark' || (p.theme !== 'light' && system.matches);
      root.dataset.theme = dark ? 'dark' : 'light';
    };
    update();
    root.lang = p.language === 'en' ? 'en' : 'ja';
    root.dataset.density = p.editor?.compact ? 'compact' : 'comfortable';
    // Workspace and classic implement their own live preference changes.
    if (document.currentScript.hasAttribute('data-login')) {
      system.addEventListener('change', update);
    }
  } catch {
    document.documentElement.dataset.theme = 'light';
  }
})();
