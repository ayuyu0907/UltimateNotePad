"""Exercise new and pre-today API responses on a disposable Flask test server."""
import os
from playwright.sync_api import sync_playwright, expect
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'))
    page = browser.new_page(timezone_id='America/Los_Angeles')
    page.set_default_timeout(5000)
    page.goto('http://127.0.0.1:3001/')
    page.fill('[name=username]', 'tester')
    page.fill('[name=password]', 'test-password-123')
    page.click('button[type=submit]')
    page.wait_for_selector('.home-task-add')
    page.evaluate("""async () => {
       const {api,localDate} = await import('/static/workspace/core/shared.js');
       await api('/api/tasks/create',{title:'Out of scope',due_date:'2020-01-01'});
       for(let i=0;i<7;i++) await api('/api/tasks/create',{
        title:'Task '+i,completed:i%2,due_date:localDate(),description:'Details '+i
       });
    }""")
    mode='normal'
    count=0
    def home(route):
        response=route.fetch()
        data=response.json()
        if mode=='missing': data.pop('today_tasks',None)
        if mode=='null': data['today_tasks']=None
        if mode=='invalid': data['today_tasks']={}
        route.fulfill(response=response,json=data)
    def catalog(route):
        global count
        count+=1
        if fail: route.fulfill(status=503,json={'ok':False,'error':'database'})
        else: route.continue_()
    fail=False
    page.route('**/api/v1/home?*',home)
    page.route('**/api/v1/tasks',catalog)
    for mode in ['normal','missing','null','invalid']:
        page.reload()
        rows=page.locator('.home-task')
        expect(rows).to_have_count(7)
        expect(rows.first).to_contain_text('Details 6')
        expect(page.locator('.home-task input:checked')).to_have_count(3)
        expect(page.locator('.home-overview')).not_to_contain_text('not iterable')
        if mode=='normal': assert count==0
        print('PASS',mode,count)
    fail=True
    page.reload()
    expect(page.locator('.home-agenda [role=alert]')).to_be_visible()
    expect(page.locator('.home-overview .home-card')).to_have_count(3)
    fail=False
    page.locator('.home-agenda .home-card').first.locator('button').last.click()
    expect(rows).to_have_count(7)
    rows.first.locator('input').check()
    expect(rows.first).to_have_attribute('aria-busy','false')
    page.reload()
    expect(page.locator('.home-task input:checked')).to_have_count(4)
    print('PASS retry, completion, persistence')
    browser.close()
