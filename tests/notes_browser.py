"""Real Flask/SQLite note regressions. Run with PYTHONPATH=. python tests/notes_browser.py
after installing Playwright and Chromium. CHROMIUM_PATH can override bundled Chromium.
"""
import os
from pathlib import Path
import secrets
import tempfile
import threading

from playwright.sync_api import sync_playwright, expect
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
      const shared = await import('/static/workspace/core/shared.js');
      shared.setPrefs({...shared.getPrefs(),language});
      for (const name of ['Alpha','Beta'])
        await shared.api('/notes/create',{title:name,content:name+' body'});
    }""", language)
    page.reload()
    page.click('.app-nav [data-screen=notes]')

    title = page.locator("#note-title")
    body = page.locator("#note-content")
    save = page.locator("#header-save")
    state = page.locator("#save-state")
    rows = page.locator(".note-row")
    search = page.locator("#search")
    copy = page.locator("#save-detail button")
    # Add deterministic network latency before requests reach the test server.
    page.evaluate("""() => {
      const original=window.fetch;
      window.slow=null;
      window.calls=[];
      window.fetch=async (path,...args)=>{
        window.calls.push(path);
        if(window.slow&&path.includes(window.slow)){
          window.slow=null;
          await new Promise(resolve=>{window.resume=()=>{window.resume=null;resolve();}});
        }
        return original(path,...args);
      }
    }""")

    def delay(part):
        page.evaluate("value=>window.slow=value", part)

    def resume():
        page.wait_for_function("()=>!!window.resume")
        page.evaluate("()=>window.resume()")

    def notes():
        return page.evaluate("""async()=> (await (await fetch('/api/v1/workspace')).json())
          .notes.map(n=>[n.title,n.content])""")

    def prefs(autosave):
        page.evaluate("""async autosave=>{
          const shared=await import('/static/workspace/core/shared.js');
          const p=shared.getPrefs();
          shared.setPrefs({...p,editor:{...p.editor,autosave}});
        }""", autosave)

    expect(title).to_have_value("Beta")
    expect(page.locator(".note-md-preview")).to_have_text("Beta body")
    expect(body).to_be_hidden()
    page.click('[data-mode=edit]')
    expect(body).to_be_focused()
    title.fill(" ")
    expect(title).to_have_attribute("aria-invalid", "true")
    rows.last.click()
    expect(title).to_have_value(" ")
    expect(body).to_have_value("Beta body")
    title.fill("Beta")
    page.evaluate("()=>document.querySelector('#note-updated').textContent='stale'")
    delay('/notes/2')
    body.fill("first")
    body.press("Control+s")
    expect(state).to_have_attribute("data-state", "saving")
    body.fill("second")
    expect(state).not_to_have_attribute("data-state", "saved")
    resume()
    expect(state).to_have_attribute("data-state", "saved")
    expect(page.locator('#note-updated')).not_to_have_text('stale')
    assert ["Beta", "second"] in notes()
    print(theme, 'PASS title validation, save shortcut, queued edit and timestamp')
    page.evaluate("""()=>document.querySelector('#note-content').dispatchEvent(
        new CompositionEvent('compositionstart',{bubbles:true}))""")
    body.fill('変換途中')
    page.wait_for_timeout(1200)
    assert ["Beta", "second"] in notes()
    page.evaluate("""()=>document.querySelector('#note-content').dispatchEvent(
        new CompositionEvent('compositionend',{bubbles:true}))""")
    expect(state).to_have_attribute("data-state", "saved")
    assert ["Beta", "変換途中"] in notes()
    prefs(False)
    delay('/pin')
    page.click('#editor-pin')
    pin = page.locator('#editor-pin')
    favorite = page.locator('#editor-favorite')
    expect(pin).to_have_attribute('aria-pressed', 'true')
    expect(rows.first.locator('.pinned')).to_be_visible()
    # Triple press before acknowledgement should issue just one POST.
    pin.click()
    expect(pin).to_have_attribute('aria-pressed', 'false')
    pin.click()
    expect(pin).to_have_attribute('aria-pressed', 'true')
    body.fill("manual only")
    resume()
    expect(save).to_be_enabled()
    assert page.evaluate("()=>calls.filter(url=>url.endsWith('/pin')).length") == 1
    page.once('dialog', lambda dialog: dialog.dismiss())
    rows.last.click()
    expect(body).to_have_value("manual only")
    page.once('dialog', lambda dialog: dialog.accept())
    rows.last.click()
    expect(title).to_have_value('Alpha')
    expect(page.locator('.note-md-preview')).to_have_text('Alpha body')
    expect(body).to_be_hidden()
    assert ["Beta", "manual only"] in notes()
    assert ["Alpha", "Alpha body"] in notes()
    print(theme, 'PASS IME events, metadata during edit, manual mode and guarded switch')
    prefs(True)
    delay('workspace?')
    search.fill('Alpha')
    search.press('Enter')
    search.fill('Beta')
    search.press('Enter')
    resume()
    expect(rows).to_have_count(1)
    expect(title).to_have_value('Beta')
    expect(search).to_have_value('Beta')
    search.fill("missing")
    search.press('Enter')
    page.click('#note-list .empty-actions button')
    expect(rows).to_have_count(2)
    expect(search).to_have_value("")
    print(theme, 'PASS concurrent search, zero results, reset')
    failures = []
    def refuse(route):
        failures.append(1)
        route.abort()

    page.route('**/api/v1/notes/2', refuse)
    page.click('[data-mode=edit]')
    body.fill("retained draft")
    save.click()
    expect(state).to_have_attribute("data-state", "error")
    expect(body).to_have_value("retained draft")
    assert len(failures) == 3
    page.unroute('**/api/v1/notes/2')
    save.click()
    expect(state).to_have_attribute("data-state", "saved")
    assert ["Beta", "retained draft"] in notes()
    page.evaluate("""async()=>{
      const {api}=await import('/static/workspace/core/shared.js');
      const {notes}=await api('/api/workspace');
      const n=notes.find(x=>x.title==='Beta');
      await api('/notes/'+n.id+'/update',{title:n.title,content:'remote',if_revision:n.revision});
    }""")
    body.fill("local")
    save.click()
    expect(copy).to_be_visible()
    title.fill("")
    title.fill("Recovered")
    expect(copy).to_be_visible()
    copy.click()
    expect(state).to_have_attribute("data-state", "saved")
    expect(body).to_have_value("local")
    persisted = notes()
    assert ['Beta', 'remote'] in persisted
    assert any(name.startswith('Recovered') and text=='local' for name,text in persisted)
    assert len(persisted)==3
    print(theme, 'PASS failed saves and retry, 409 conflict with both versions preserved')
    page.evaluate('''()=>{
      window.calls=[];
      window.editor=document.querySelector('#note-content');
      window.row=document.querySelector('[data-unp-note-id="3"]');
    }''')
    delay('/favorite')
    favorite.click()
    expect(page.locator('[data-unp-note-id="3"] .starred')).to_be_visible()
    expect(favorite).to_have_attribute('aria-pressed', 'true')
    favorite.click()
    expect(favorite).to_have_attribute('aria-pressed', 'false')
    expect(page.locator('[data-unp-note-id="3"] .starred')).to_have_count(0)
    with page.expect_response(lambda r: r.url.endswith('/notes/3/favorite') and
                              'is_favorite=0' in (r.request.post_data or '')):
        resume()
    assert page.evaluate('''()=>editor===document.querySelector('#note-content')&&
          row===document.querySelector('[data-unp-note-id="3"]')''')
    assert not page.evaluate("()=>calls.some(url=>url.includes('/workspace'))")
    assert page.evaluate("()=>calls.filter(url=>url.endsWith('/favorite')).length")==2
    print(theme, 'PASS instant indicators, rapid requests coalesced, stable DOM, no list reload')

    # Reordering and rollback must affect only the original note when switching.
    rows.first.click()
    expect(title).to_have_value('Beta')
    page.route('**/api/v1/notes/2/pin', refuse)
    delay('/pin')
    pin.click()
    expect(pin).to_have_attribute('aria-pressed', 'false')
    expect(page.locator('[data-unp-note-id="2"] .pinned')).to_have_count(0)
    page.locator('[data-unp-note-id="3"] .note-row').click()
    resume()
    expect(page.locator('#error-text')).to_contain_text('ピン' if language=='ja' else 'Pin')
    expect(page.locator('[data-unp-note-id="2"] .pinned')).to_be_visible()
    expect(pin).to_have_attribute('aria-pressed', 'false')
    expect(body).to_have_value('local')
    page.click('#error-close')
    page.unroute('**/api/v1/notes/2/pin')
    with page.expect_response('**/api/v1/notes/3/favorite'):
        favorite.click()
    page.click('[data-favorite="1"]')
    expect(rows).to_have_count(1)
    page.route('**/api/v1/notes/3/favorite', refuse)
    delay('/favorite')
    favorite.click()
    expect(rows.first).to_be_hidden()
    expect(page.locator('#note-list .empty-actions')).to_be_visible()
    expect(page.locator('#list-count')).to_contain_text('0')
    resume()
    expect(page.locator('#error-text')).to_contain_text('お気に入り' if language=='ja' else 'Favorite')
    expect(rows.first).to_be_visible()
    expect(page.locator('#list-count')).to_contain_text('1')
    expect(favorite).to_have_attribute('aria-pressed', 'true')
    print(theme, 'PASS pin rollback after switch, favorite filter counter and rollback')
    page.click('#error-close')
    page.unroute('**/api/v1/notes/3/favorite')
    # Pinning an item on page two moves it to page one. The open editor
    # stays on that note, even after its row is no longer on the current page.
    page.evaluate('''async()=>{
       const {api}=await import('/static/workspace/core/shared.js');
       for(let i=0;i<14;i++)await api('/notes/create',{title:'extra '+i,content:'## Title\\n- [x] **Done**'});
    }''')
    page.click('[data-view="active"][data-favorite="0"]')
    expect(rows).to_have_count(15)
    expect(rows.nth(1).locator('small')).to_have_text('Title Done')
    page.click('#next-page')
    expect(rows).to_have_count(2)
    page.locator('[data-unp-note-id="1"] button').click()
    expect(title).to_have_value('Alpha')
    page.evaluate('''()=>{window.editor=document.querySelector('#note-content');}''')
    delay('/pin')
    pin.click()
    expect(rows.first.locator('.pinned')).to_be_visible()
    page.click('[data-mode=edit]')
    body.fill('editing across pages')
    resume()
    expect(page.locator('[data-unp-note-id="1"]')).to_have_count(0)
    assert page.evaluate("()=>window.editor===document.querySelector('#note-content')")
    expect(body).to_have_value('editing across pages')
    body.press('Control+s')
    expect(state).to_have_attribute('data-state','saved')
    assert ['Alpha','editing across pages'] in notes()
    print(theme, 'PASS page boundary pin, Markdown excerpts, detached editor save')
    page.set_viewport_size({'width':393,'height':800})
    page.click('#mobile-back')
    search.fill('extra')
    search.press('Enter')
    expect(rows).to_have_count(14)
    chosen = rows.nth(1)
    label = chosen.locator('strong').inner_text()
    chosen.click()
    expect(title).to_have_value(label)
    expect(page.locator('#main-content')).to_be_focused()
    page.click('#mobile-back')
    expect(chosen).to_be_focused()
    expect(search).to_have_value('extra')
    print(theme, 'PASS 393px mobile editor focus and return to filtered row')
    assert not errors, errors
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
