"""Run with PYTHONPATH=. python tests/tools_browser.py after installing Playwright.
Uses a temporary local Flask server, database and user accounts.
CHROMIUM_PATH optionally points to a local Chromium executable.
"""
import os
import secrets
import tempfile
import threading
from pathlib import Path

from playwright.sync_api import expect, sync_playwright
from werkzeug.serving import make_server


def exercise(browser, url, theme, language):
    page = browser.new_page(viewport={"width": 1180, "height": 757}, color_scheme=theme)
    page.set_default_timeout(5000)
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.goto(url)
    page.fill('[name=username]', theme)
    page.fill('[name=password]', 'temporary-password-123')
    page.click("button[type=submit]")
    page.wait_for_selector("#home-screen")
    page.evaluate("""async language => {
      const {setPrefs, getPrefs, api, localDate} = await import('/static/workspace/core/shared.js');
      setPrefs({...getPrefs(), language});
      await api('/api/tasks/create', {title:'Test task', due_date:localDate()});
      await api('/api/calendar/create', {title:'Test event', event_date:localDate()});
      // Delay acknowledgements deterministically. Actual writes reach the temporary DB.
      const original = window.fetch;
      window.reads = 0;
      window.writes = 0;
      window.fetch = async (...args) => {
        const url = String(args[0]);
        if(url.endsWith('/tasks')) window.reads++;
        if(url.endsWith('/complete')){
          window.writes++;
          if(window.writes===3) throw Error('network');
          if([1,4].includes(window.writes)){
            await new Promise(res=>window.release=res);
          }
        }
        return original(...args);
      };
    }""", language)

    page.click('.app-nav [data-screen=tasks]')
    row = page.locator('.task-row')
    box = row.locator('input')
    expect(box).not_to_be_checked()
    before = row.bounding_box()
    box.click()
    expect(row).to_have_attribute('aria-busy', 'true')
    expect(box).to_be_checked()
    expect(page.locator('.task-progress span')).to_have_text('100%')
    assert row.bounding_box() == before
    box.click()
    expect(box).not_to_be_checked()
    page.evaluate('window.release()')
    expect(row).to_have_attribute('aria-busy', 'false')
    assert page.evaluate('window.writes===2 && window.reads===1')
    box.click()
    expect(row.locator('.task-status.failure')).to_be_visible()
    expect(box).not_to_be_checked()
    page.click('button[data-filter=done]')
    expect(page.locator('.task-empty')).to_be_visible()
    page.click('button[data-filter=all]')
    box.click()
    expect(box).to_be_checked()
    page.click('.app-nav [data-screen=calendar]')
    expect(page.locator('#tools-screen')).to_have_attribute('data-view', 'calendar')
    page.evaluate('window.release()')
    expect(page.locator('.day-agenda .item.done strong')).to_have_text('Test task')
    expect(page.locator('.day-agenda')).to_contain_text('Test event')
    page.locator('.calendar-day[aria-pressed=true]').press('ArrowLeft')
    expect(page.locator('.calendar-day[aria-pressed=true]')).to_be_focused()
    page.click('.back-today')
    expect(page.locator('.calendar-day.today')).to_have_attribute('aria-pressed','true')
    print(theme, 'PASS immediate toggles, reversal, rollback, navigation and calendar selection')

    # Hold the previous screen's request while failing and retrying the next.
    page.evaluate("""() => {
      const send = window.fetch;
      let fail = true;
      window.fetch = async (...args) => {
        if (String(args[0]).endsWith('/tasks')) {
          document.body.dataset.held='true';
          await new Promise(resolve => window.releaseRead=resolve);
          const response = await send(...args);
          document.body.dataset.finished='true';
          return response;
        }
        if (fail && String(args[0]).includes('/calendar?')) {
          fail = false;
          throw Error('temporary');
        }
        return send(...args);
      };
    }""")
    page.click('.app-nav [data-screen=tasks]')
    panel = page.locator('#tools-screen')
    expect(page.locator('body')).to_have_attribute('data-held','true')
    page.wait_for_timeout(2000)
    expect(panel).to_have_attribute('aria-busy','true')
    expect(panel.locator('h1')).to_be_visible()
    expect(panel.locator('.load-state[role=status]')).to_be_visible()
    page.click('.app-nav [data-screen=calendar]')
    panel.locator('.load-state[role=alert] button').click()
    expect(panel.locator('.day-agenda')).to_contain_text('Test event')
    page.evaluate('releaseRead()')
    expect(page.locator('body')).to_have_attribute('data-finished','true')
    page.wait_for_timeout(200)
    expect(panel).to_have_attribute('aria-busy','false')
    expect(panel.locator('.day-agenda')).to_contain_text('Test event')
    print(theme, 'PASS 2s delay, visible loading, retry and stale response ignored')

    page.click('.app-nav [data-screen=tools]')
    page.locator('.calculator-keys button:text-is("2")').click()
    page.keyboard.type('+3=')
    expect(page.locator('#calc-output')).to_have_text('5')
    page.set_viewport_size({"width":320, "height":757})
    page.click('#tool-picker summary')
    keys = page.locator('.tool-group button').evaluate_all("xs=>xs.map(x=>x.dataset.tool)")
    assert len(keys) >= 19
    for key in keys:
        page.click(f'#tool-picker button[data-tool="{key}"]')
        page.wait_for_selector(f'#tools-screen>[data-tool="{key}"]')
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth'), key
        if key == 'markdown':
            page.fill('.markdown-split textarea', '## Heading\n\n**Text**')
            expect(page.locator('.markdown-split .note-md-preview strong')).to_have_text('Text')
        page.click('#tool-picker summary')
    page.fill('.tool-search input','ｊｓｏｎ')
    page.press('.tool-search input','Enter')
    page.wait_for_selector('#tools-screen>[data-tool=json]')
    assert not errors, errors
    print(theme, 'PASS keypad, all tool screens at 320px, Markdown preview and tool search')
    page.close()

def main():
    # Import in this isolated process after installing a temporary key so app
    # startup cannot create a signing key in the user's data directory.
    from unp.core import app
    app.secret_key = secrets.token_hex(32)
    import app as application
    from unp.accounts import create_user, initialize_private

    with tempfile.TemporaryDirectory() as tmp, sync_playwright() as pw:
        root = Path(tmp)
        application.app.config.update(UNP_DATA_DIR=root, SESSION_COOKIE_SECURE=False)
        initialize_private(root / 'notes.db')
        for theme in ('light', 'dark'):
            create_user(root, theme, 'temporary-password-123', owner=theme=='light')
        server = make_server("127.0.0.1", 0, application.app, threaded=True)
        thread = threading.Thread(target=server.serve_forever, daemon=True)
        thread.start()
        try:
            browser = pw.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH'))
            for theme, language in [('light', 'ja'), ('dark', 'en')]:
                exercise(browser, f'http://127.0.0.1:{server.server_port}/', theme, language)
            browser.close()
        finally:
            server.shutdown()
            thread.join()
            server.server_close()


if __name__ == '__main__':
    main()
