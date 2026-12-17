const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const url = 'http://127.0.0.1:' + Number(process.env.UNP_TEST_PORT || 3001) + '/';

(async () => {
  const browser = await chromium.launch({
    headless: true,
    executablePath: process.env.CHROMIUM_BIN,
  });
  try {
    const page = await browser.newPage({
      viewport: { width: 1440, height: 900 },
      colorScheme: 'dark',
    });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.setDefaultTimeout(6000);
    await page.goto(url);
    await page.locator('[name=username]').fill('tester');
    await page.locator('[name=password]').fill('test-password-123');
    await page.locator('button[type=submit]').click();
    await page.waitForURL(url);
    await page.evaluate(async () => {
      let t = document.querySelector('meta[name=csrf-token]').content;
      let r = await fetch('/notes/create', {
        method: 'POST',
        headers: { 'X-CSRF-Token': t, 'X-Requested-With': 'XMLHttpRequest' },
        body: new URLSearchParams({ title: 'Markdownテスト', content: '# 見出し\n\n太文字テスト' }),
      });
      if (!r.ok) throw Error('create ' + r.status);
    });
    await page.reload();
    await page.locator('button[data-screen=notes]').click();
    let body = page.locator('#note-content');
    await page.locator('.note-md-preview h1').waitFor();
    assert.equal(await body.isVisible(), false);
    await page.locator('[data-mode=edit]').click();
    assert(await body.evaluate((el) => document.activeElement === el));
    await body.evaluate((e) => e.setSelectionRange(e.value.indexOf('太'), e.value.length));
    await page.getByRole('button', { name: '太文字', exact: true }).click();
    if (!(await body.inputValue()).includes('**太文字テスト**')) throw Error('bold');
    await page.locator('[data-mode=split]').click();
    await page.locator('.note-md-preview strong').waitFor();
    if ((await page.locator('.note-md-preview strong').textContent()) !== '太文字テスト')
      throw Error('render');
    await body.fill(
      '# 見出し\n\n**太文字**\n\n- [x] 完了\n\n[bad](javascript:alert(1))\n\n<img src=x onerror=alert(1)>',
    );
    await page.locator('.note-md-preview input:checked').waitFor();
    if (await page.locator('.note-md-preview a[href]').count()) throw Error('unsafe href');
    if (await page.locator('.note-md-preview img').count()) throw Error('unsafe image');
    const source = 'const note = "タイトル";';
    await body.fill((await body.inputValue()) + '\n\n```js\n' + source + '\n```');
    await page.locator('.note-md-preview pre .hljs-keyword').waitFor();
    assert.equal((await page.locator('.note-md-preview pre').textContent()).trim(), source);
    await page.locator('#header-save').click();
    await page.waitForFunction(
      () => document.querySelector('#save-state').dataset.state === 'saved',
    );

    await page.reload();
    await page.locator('button[data-screen=notes]').click();
    if (!(await page.locator('#note-content').inputValue()).includes('**太文字**'))
      throw Error('save');
    await page.locator('.note-md-preview strong').waitFor();
    assert.equal(await body.isVisible(), false);
    for (const language of ['ja', 'en']) {
      if (language === 'en') {
        await page.evaluate(() =>
          localStorage.setItem('unp.preferences.v1', JSON.stringify({ language: 'en' })),
        );
        await page.reload();
        await page.locator('button[data-screen=notes]').click();
        await page.waitForSelector('html[lang=en]');
      }
      for (const colorScheme of ['light', 'dark']) {
        await page.emulateMedia({ colorScheme });
        for (const width of [1440, 1180, 761, 760, 430, 393, 375, 320]) {
          await page.setViewportSize({ width, height: width === 1440 ? 900 : 757 });
          if (!(await page.locator('.note-md-toolbar').isVisible())) await page.locator('.note-row').first().click();
          await page.locator('[data-mode=split]').click();
          await page.locator('.note-md-preview pre .hljs-keyword').waitFor();
          await page.evaluate(
            () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))),
          );
          const metrics = await page.evaluate(() => {
            const rect = (sel) => document.querySelector(sel).getBoundingClientRect();
            const toolbar = document.querySelector('.note-md-toolbar');
            return [
              toolbar.scrollWidth - toolbar.clientWidth,
              toolbar.offsetHeight,
              Math.abs(rect('#note-title').left - rect('.note-md-toolbar').left),
              document.documentElement.scrollWidth - innerWidth,
            ];
          });
          assert(
            metrics[0] <= 1 && metrics[1] < 70 && metrics[2] < 1 && metrics[3] <= 1,
            `${width} toolbar ${metrics}`,
          );
          const more = page.locator('.md-more summary');
          await more.focus();
          await page.keyboard.press('Enter');
          await page.locator('.md-more[open] [data-format=rule]').waitFor();
          await page.keyboard.press('Escape');
          assert.equal(await page.locator('.md-more[open]').count(), 0);
          assert(await more.evaluate((node) => document.activeElement === node));
          await page.locator('[data-mode=edit]').click();
        }
      }
    }
    assert.deepEqual(errors, []);
    console.log(
      'PASS: login, bold, split preview, task list, XSS filtering, manual save, reload, highlight, responsive toolbar + keyboard in light/dark, ja/en',
    );
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
