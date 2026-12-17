if (document.documentElement.lang === 'en') {
  document.title = 'Sign in · UltimateNotePad';
  for (const el of document.querySelectorAll('[data-en]')) el.textContent = el.dataset.en;
}
