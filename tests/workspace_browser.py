"""UI regression on the temporary note_markdown_browser_server.py fixture only."""
from pathlib import Path
import os
from playwright.sync_api import sync_playwright, expect

base = 'http://127.0.0.1:3001/'
widths = (1180, 1440, 761, 760, 430, 393, 375, 320)
art = os.getenv("UNP_SCREENSHOTS")


def sample(page):
    page.evaluate("""async () => {
      const {api, localDate}=await import('/static/workspace/core/shared.js');
      const day=localDate();
      for(const [title,content] of [
        ['週末の買い物','コーヒー豆、レモン、食パン'],
        ['打ち合わせ記録','試作版のフィードバックを集める'],
        ['新しいアイデア','旅行中に立ち寄りたい場所を地図に記録する。'],
        ['プロジェクトの企画メモ','## 企画の方向性を整理する\\n\\nまずは **使いやすさ** を優先して、試作を進めます。\\n\\n- [x] 必要な機能をリストアップ\\n- [ ] スケジュールの決定\\n- [ ] デザインの確認\\n\\n### 次回の打ち合わせ\\n\\n試作した画面を持ち寄り、操作の流れを確認します。']
      ]) await api('/notes/create',{title,content});
      await api('/api/tasks/create',{title:'参考資料を整理する',due_date:day});
      await api('/api/tasks/create',{title:'企画書の下書き'});
      await api('/api/calendar/create',{title:'デザインレビュー',event_date:day,event_time:'14:00'});
    }""")
    page.reload()


def dimensions(page, name, w, theme):
    page.wait_for_timeout(200)
    result=page.evaluate("""() => {
      const html=document.documentElement;
      const nav=[...document.querySelectorAll('nav.app-nav button')].filter(el=>el.offsetWidth);
      const bad=nav.filter(el=>{
        const r=el.getBoundingClientRect();
        return r.width<44||r.height<44||el.scrollWidth>el.clientWidth+1;
      });
      const dialog=document.querySelector('dialog[open]');
      return [html.scrollWidth-innerWidth,nav.length,bad.length,dialog?dialog.scrollWidth-dialog.clientWidth:0];
    }""")
    assert result==[0,5,0,0], (theme,w,name,result)
    if art and w in (1180,393):
        page.mouse.move(0,0)
        page.screenshot(path=Path(art)/f'{name}-{w}-{theme}.png')


def open_aux(page, w, key):
    if w>760:
        page.click('.app-nav [data-screen=tools]' if key=='tools' else '#'+key+'-open')
    else:
        page.click('#mobile-more')
        page.click('[data-mobile-action='+key+']')


def checks(browser, theme, seed):
    page=browser.new_page(color_scheme=theme)
    page.set_default_timeout(4000)
    errors=[]
    page.on("pageerror", lambda e: errors.append(e.message))
    page.goto(base)
    for w in widths:
        page.set_viewport_size(dict(width=w,height=900 if w==1440 else 757))
        assert page.evaluate('document.documentElement.scrollWidth===innerWidth')
        if art and w in (1180,393):
            page.screenshot(path=Path(art)/f'login-{w}-{theme}.png')
    page.fill('[name=username]','tester')
    page.fill('[name=password]','test-password-123')
    page.click('button[type=submit]')
    page.wait_for_selector('#home-screen')
    if seed:
        sample(page)
    for w in widths:
        page.set_viewport_size(dict(width=w,height=900 if w==1440 else 757))
        page.click('.app-nav [data-screen=home]')
        page.wait_for_selector('.home-item')
        dimensions(page,'home',w,theme)
        page.click('.app-nav [data-screen=notes]')
        if not page.is_visible('#note-content'):
            page.locator('.note-row').first.click()
        dimensions(page,'notes',w,theme)
        if w>760:
            page.click('#write-mode')
            assert not page.is_visible('.rail')
            page.keyboard.press('Escape')
            assert page.is_visible('.rail')
        page.click('[data-mode=split]')
        dimensions(page,'split',w,theme)
        if w==1180:
            assert page.get_attribute('#shell','data-split-direction')=='side'
            page.click('#outline-library-toggle')
            assert page.get_attribute('#shell','data-split-direction')=='side'
        page.click('[data-mode=edit]')
        if w<=760:
            page.click('#mobile-back')
            page.wait_for_selector('#search')
            dimensions(page,'list',w,theme)
        for screen in ['tasks','calendar','tools']:
            if screen=='tools':
                open_aux(page,w,'tools')
            else:
                page.click('.app-nav [data-screen='+screen+']')
            page.wait_for_selector('#tools-screen[aria-busy=false]')
            dimensions(page,screen,w,theme)
        open_aux(page,w,'account')
        page.wait_for_selector('#account-menu')
        dimensions(page,'account',w,theme)
        page.keyboard.press('Escape')
        open_aux(page,w,'settings')
        page.wait_for_selector('#settings-dialog[open]')
        dimensions(page,'settings',w,theme)
        page.mouse.click(3,3)
        page.wait_for_selector('#settings-dialog:not([open])',state='attached')
        page.wait_for_timeout(200)
        assert page.evaluate("document.activeElement.id") == ('settings-open' if w>760 else 'mobile-more')
        print(theme, w, 'OK',flush=True)
    page.set_viewport_size(dict(width=1180,height=757))
    page.click('.app-nav [data-screen=notes]')
    page.click('#new-note')
    page.wait_for_timeout(200)
    page.fill('#modal-form input[name=title]','途中')
    page.once('dialog', lambda d: d.dismiss())
    page.mouse.click(5,5)
    expect(page.locator('#modal-form input[name=title]')).to_have_value('途中')
    page.once('dialog', lambda d: d.accept())
    page.keyboard.press('Escape')
    expect(page.locator('#form-dialog')).not_to_be_visible()
    page.click('#settings-open')
    page.click('[data-theme-choice=dark]')
    expect(page.locator('html')).to_have_attribute('data-theme','dark')
    page.click('[data-theme-choice=light]')
    page.click('[data-theme-choice=system]')
    page.select_option('#language','en')
    page.click('#compact')
    page.keyboard.press('Escape')
    page.reload()
    expect(page.locator('html')).to_have_attribute('lang','en')
    expect(page.locator('html')).to_have_attribute('data-theme',theme)
    expect(page.locator('html')).to_have_attribute('data-density','compact')
    assert not errors,errors
    page.close()


if __name__=='__main__':
    with sync_playwright() as pw:
        b=pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'))
        for theme in ('light','dark'):
            checks(b,theme,theme=='light')
        b.close()
