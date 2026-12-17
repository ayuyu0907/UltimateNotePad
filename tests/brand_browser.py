"""Run only against the disposable tests/note_markdown_browser_server.py fixture."""
import os
from playwright.sync_api import sync_playwright, expect

def verify(page, selector, width):
    logo = page.locator(selector)
    expect(logo).to_be_visible()
    page.wait_for_function('s=>document.querySelector(s)?.naturalWidth > 0',arg=selector)
    assert logo.evaluate('img=>img.naturalWidth')==width,selector
    assert logo.evaluate("img=>getComputedStyle(img).filter")=='none',selector
    bounds=logo.bounding_box()
    assert abs(bounds['height']-bounds['width'])<1, (selector,bounds)
    assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')

with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'))
    for theme in ('light','dark'):
        page=browser.new_page(viewport={'width':1366,'height':768},color_scheme=theme)
        errors=[]
        page.set_default_timeout(5000)
        page.on('pageerror',lambda err:errors.append(str(err)))
        page.on('response',lambda r: errors.append(r.url) if '/static/' in r.url and r.status>=400 else None)
        page.goto('http://127.0.0.1:3001/')
        verify(page,'.mark img',192)
        assert page.request.get(page.locator('link[rel=icon]').evaluate('icon=>icon.href')).ok
        page.fill('[name=username]','tester')
        page.fill('[name=password]','test-password-123')
        page.click('button[type=submit]')
        page.wait_for_selector('.home-task-add')
        assert 'brand-a1' in page.locator('link[rel=icon]').get_attribute('href')
        for screen in ['home','notes','tasks','calendar','tools']:
            page.click(f'.app-nav [data-screen={screen}]')
            verify(page,'#home-open img',192)
            if screen=='notes': verify(page,'.welcome img',192)
        page.click('#settings-open')
        page.click('#settings-about')
        verify(page,'.about-brand img',800)
        page.wait_for_function("document.querySelector('.about>img').naturalWidth===1800")
        page.mouse.move(2,2)
        if os.getenv('SHOTS'):
            page.locator('#about-dialog').screenshot(path=os.environ['SHOTS']+'/about-'+theme+'.png')
        page.keyboard.press('Escape')
        page.keyboard.press('Escape')
        for w in [320,393,760,761,1180]:
            page.set_viewport_size({'width':w,'height':800})
            if w<=760:
                verify(page,'.app-nav .mobile-brand',192)
                expect(page.locator('.app-nav [data-icon=home]')).to_be_hidden()
                page.click('.app-nav [data-screen=home]')
                expect(page.locator('#home-screen')).to_be_visible()
            else:
                verify(page,'#home-open img',192)
                expect(page.locator('.app-nav .mobile-brand')).to_be_hidden()
        assert not errors,errors
        print('PASS',theme,'login, favicon, navigation, empty notes, banner, logo, widths')
        page.close()
    browser.close()
