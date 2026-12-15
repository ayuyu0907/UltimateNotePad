"""Run against the disposable server from tests/note_markdown_browser_server.py."""
import os
from playwright.sync_api import sync_playwright, expect

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'))
    page = browser.new_page(viewport={"width":1180,"height":757})
    page.set_default_timeout(4500)
    errors = []
    page.on('pageerror',lambda e: errors.append(e.message))
    page.goto('http://127.0.0.1:3001/')
    page.fill('[name=username]', 'tester')
    page.fill('[name=password]', 'test-password-123')
    page.click('button[type=submit]')
    page.wait_for_selector('.home-first')
    page.evaluate("""async()=>{
      const {api}=await import('/static/workspace/core/shared.js');
      await api('/api/tasks/create',{title:'Home quick task'});
    }""")
    page.reload()
    page.wait_for_selector('.home-task')
    page.evaluate("""()=>{
      const send=fetch;window.reads=0;
      window.fetch=async (url,...args)=>{
        if(url.includes('/home?'))window.reads++;
        if(url.endsWith('/complete')){
          await new Promise(resolve=>window.ack=resolve);
          if(window.fail)throw Error('offline');
        }
        return send(url,...args);
      };
      window.fail=true;
    }""")
    box=page.locator('.home-task input')
    count=page.locator('.home-agenda .home-count')
    box.click()
    expect(count).to_have_text('0')
    expect(box).to_be_checked()
    page.evaluate('ack()')
    expect(count).to_have_text('1')
    expect(box).not_to_be_checked()
    page.click('#error-close')
    page.evaluate('window.fail=false')
    box.click()
    page.evaluate('ack()')
    expect(box).to_have_count(0)
    expect(count).to_have_text('0')
    assert page.evaluate('reads')==0
    print('PASS home task delayed, failure, success and no reload')
    page.click('#settings-open')
    dialog=page.locator('#settings-dialog')
    page.wait_for_timeout(210)
    page.click('[data-theme-choice=dark]')
    page.click('#compact')
    assert page.evaluate('reads')==0
    page.click('#settings-about')
    page.wait_for_timeout(210)
    page.mouse.click(5,5)
    expect(page.locator('#about-dialog')).not_to_have_attribute('open','')
    expect(dialog).to_have_attribute('open','')
    page.wait_for_timeout(220)
    page.keyboard.press('Escape')
    page.wait_for_timeout(210)
    expect(dialog).not_to_be_visible()
    assert page.evaluate("document.activeElement.id")== 'settings-open'
    print('PASS nested dismissal, focus, theme and compact without extra GET')
    for mode in ['no-preference','reduce']:
        page.emulate_media(reduced_motion=mode)
        page.evaluate("""()=>{
          window.runs=[];
          const d=document.querySelector('#settings-dialog');
          d.ontransitionrun=e=>{if(!e.pseudoElement)runs.push([e.propertyName,d.open])};
          document.querySelector('#settings-open').click()
        }""")
        page.wait_for_timeout(220)
        r=dialog.bounding_box()
        page.mouse.move(r['x']+50,r['y']+32)
        page.mouse.down()
        page.mouse.move(1,1,steps=6)
        page.mouse.up()
        expect(dialog).to_have_attribute('open','')
        page.mouse.click(5,5)
        page.wait_for_timeout(240)
        expect(dialog).not_to_be_visible()
        events=page.evaluate("runs")
        if mode=='no-preference':
            assert ['opacity',True] in events and ['opacity',False] in events,events
        else:
            assert ['opacity',True] not in events,events
        print('PASS dialog motion',mode,events)
    page.click('.app-nav [data-screen=notes]')
    page.click('#outline-library-toggle')
    page.reload()
    page.click('.app-nav [data-screen=notes]')
    expect(page.locator('.library')).not_to_be_visible()
    page.keyboard.press('/')
    expect(page.locator('#search')).to_be_focused()
    print('PASS sidebar preference and search')
    assert not errors,errors
    browser.close()
