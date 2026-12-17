"""Run against the isolated local fixture tests/note_markdown_browser_server.py."""
from pathlib import Path
import os
from playwright.sync_api import sync_playwright, expect

ROOT='http://127.0.0.1:3001'
def shot(page, name):
    if os.getenv('SHOTS'):
        page.screenshot(path=Path(os.environ['SHOTS'])/(name+'.png'))

with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH'))
    page=browser.new_page(color_scheme='dark', timezone_id='America/Los_Angeles')
    page.set_default_timeout(4000)
    errors=[]
    page.on('pageerror', lambda err: errors.append(str(err)))
    page.on('response',lambda r: errors.append(r.url) if '/static/' in r.url and r.status>=400 else None)
    page.goto(ROOT+'/login')
    page.wait_for_selector('#time span:first-child:not(:empty)')
    page.evaluate('document.fonts.ready')
    assert page.locator('#time').text_content()==page.evaluate("""new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Tokyo',hourCycle:'h23',hour:'2-digit',minute:'2-digit'}).format(new Date())""")
    for width,height in [(1366,768),(1920,1080),(1180,757),(761,650),(760,700),(430,900),(393,852),(375,667),(320,568),(844,390)]:
        page.set_viewport_size(dict(width=width,height=height))
        assert page.evaluate('document.documentElement.scrollWidth<=innerWidth'),width
        if width in [1366,393]: shot(page,str(width))
        page.click('#focus')
        page.wait_for_selector('body.clean')
        expect(page.locator('form')).to_be_hidden()
        page.evaluate('document.fonts.ready')
        for sel in ['#time','#time span:nth-child(2)','#date','#dial']:
            box=page.locator(sel).bounding_box()
            assert abs(box['x']+box['width']/2-width/2)<0.6,(sel,box,width)
            if sel=='#dial':
                assert abs(box['y']+box['height']/2-height/2)<0.6,(box,height)
        if width in [1366,393]: shot(page,'clock'+str(width))
        page.keyboard.press('Escape')
        page.wait_for_selector('form')
        print('Centered',width,height)
    page.set_viewport_size({'width':1366,'height':768})
    page.click('#theme')
    expect(page.locator('html')).to_have_attribute('data-theme','light')
    shot(page,'light')
    page.click('#scene')
    page.click('[data-s=mono]')
    assert page.locator('.scenic').evaluate("e=>getComputedStyle(e).filter")=='grayscale(1)'
    page.click('#scene')
    page.click('[data-s=ink]')
    expect(page.locator('body')).to_have_class('ink')
    page.set_input_files('#file','static/images/icon.webp')
    page.wait_for_selector('.scenic[style*="data:image/webp"]')
    page.click('#lang')
    expect(page.locator('h1')).to_have_text('Welcome back')
    page.fill('#username','tester')
    page.fill('#password','example-wrong-pass')
    page.click('#eye')
    expect(page.locator('#password')).to_have_attribute('type','text')
    page.click('#eye')
    page.click('#enter')
    expect(page.locator('#login-error')).to_have_text('Incorrect username or password.')
    expect(page.locator('#password')).to_have_value('')
    page.fill('#username','tester')
    page.fill('#password','test-password-123')
    page.press('#password','Enter')
    expect(page.locator('.home-header h1')).to_have_text('Your workspace today')
    expect(page.locator('html')).to_have_attribute('data-theme','light')
    assert not errors,errors
    print('PASS JST, themes, wallpaper, language, error, authentication')
    browser.close()
