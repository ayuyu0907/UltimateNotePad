"""Run from project root with PYTHONPATH=. ; see verification/README.md."""
from pathlib import Path
import os,sys,subprocess,threading,secrets,tempfile,json,zipfile,mimetypes
from datetime import datetime, timedelta, timezone
from playwright.sync_api import sync_playwright,expect
from werkzeug.serving import make_server
from unp.core import app
app.secret_key=secrets.token_hex(32)
import app as loaded
from unp.accounts import initialize_private,create_user

kit=Path(os.environ['TEST_KIT']).resolve()
apk=zipfile.ZipFile(sys.argv[1])
assets={name[7:]:apk.read(name) for name in apk.namelist() if name.startswith('assets/')}
def assets_route(route):
    name=route.request.url.split('/')[-1]
    if name not in assets:return route.abort()
    kind='text/javascript' if name.endswith('js') else mimetypes.guess_type(name)[0]
    route.fulfill(body=assets[name],content_type=kind)
with tempfile.TemporaryDirectory() as temp, sync_playwright() as pw:
    data=Path(temp)
    app.config.update(UNP_DATA_DIR=data,SESSION_COOKIE_SECURE=True)
    initialize_private(data/'notes.db')
    create_user(data,'tester','test-password-123',owner=True)
    server=make_server('127.0.0.1',0,app,threaded=True,ssl_context=(str(kit/'local.crt'),str(kit/'local.key')))
    threading.Thread(target=server.serve_forever,daemon=True).start()
    base='https://127.0.0.1:'+str(server.server_port)
    web=app.test_client()
    def post(path,fields):
        result=web.post('/api/v1/'+path,base_url=base,headers={'X-CSRF-Token':csrf},data=fields)
        assert result.status_code<300,(path,result.status_code)
        return result.json
    def get(path):
        return web.get('/api/v1/'+path,base_url=base).json
    csrf=get('session')['csrf_token']
    csrf=post('session',dict(username='tester',password='test-password-123'))['csrf_token']
    today=datetime.now(timezone(timedelta(hours=9))).date().isoformat()
    for t in ['読書ノート｜デザインの原則','プロジェクトの企画メモ','冬の京都、日帰りの旅']:
        n=post('notes',dict(title=t,content='## 行きたい場所\n\n朝の静かな時間に、**嵐山**を散歩する。\n\n- [x] 列車の時間を調べる\n- [ ] 写真を撮る'))
    nid=str(n['id'])
    post('tasks/create',dict(title='旅行のルートを調べる',description='出発時刻と乗換駅',due_date=today))
    post('calendar/create',dict(title='デザインレビュー',event_date=today,event_time='14:00'))
    proc=subprocess.Popen(['java','-Djavax.net.ssl.trustStore='+str(kit/'testtrust'),'-Djavax.net.ssl.trustStorePassword=changeit','-cp',str(kit/'build/check')+os.pathsep+str(kit/'json-20240303.jar'),'jp.ultimate.notepad.Bridge'],stdin=subprocess.PIPE,stdout=subprocess.PIPE,text=True)
    offline=False
    def bridge(path,form):
        if offline:return '{"ok":false,"error":"network"}'
        proc.stdin.write(json.dumps(dict(path=path,form=form))+'\n');proc.stdin.flush()
        line=proc.stdout.readline()
        if not line:raise RuntimeError('Java exited')
        print(path, json.loads(line).get('error','OK'),flush=True)
        return line
    b=pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'))
    p=b.new_page(viewport={'width':393,'height':780})
    p.set_default_timeout(4200)
    errors=[]
    p.on('pageerror',lambda e:(errors.append(str(e)),print('ERROR',e)))
    p.on('console',lambda m:print('UI',m.text) if m.type=='error' else None)
    p.route('https://appassets.androidplatform.net/**',assets_route)
    p.expose_function('bridge',bridge)
    p.add_init_script("""window.Device={theme(){},background(){},releases(){},request(id,path,form){window.bridge(path,form).then(data=>window.reply(id,data,true))}}""")
    p.goto('https://appassets.androidplatform.net/index.html')
    def click(a):p.locator('[data-a="'+a+'"]').first.click()
    def shot(name):
        if 'SHOTS' in os.environ:p.screenshot(path=Path(os.environ['SHOTS'])/(name+'.png'))
    def login():
        p.fill('#host',base);p.fill('#user','tester');p.fill('#pass','test-password-123')
        p.click('#login [type=submit]');p.wait_for_selector('.row')
    shot('login')
    login()
    shot('home')
    click('done:0')
    expect(p.locator('.done')).to_be_visible()
    expect(p.locator('.done .task-description')).to_have_text('出発時刻と乗換駅')
    click('star:'+nid)
    click('note:'+nid)
    expect(p.locator('.md strong')).to_have_text('嵐山')
    shot('markdown')
    click('preview')
    p.fill('#body','Android first');click('save')
    expect(p.locator('#state')).to_have_text('保存済み')
    assert get('notes/'+nid)['note']['content']=='Android first'
    assert get('notes/'+nid)['note']['is_favorite']==1
    assert get('tasks')['items'][0]['completed']==1
    print('PASS login, home, favorite, task, markdown and Android -> Web')
    post('notes/'+nid,dict(title='Web changed',content='Web version',if_revision=get('notes/'+nid)['revision']))
    p.fill('#body','Android second');click('save')
    expect(p.locator('.sheet')).to_contain_text('Web version')
    shot('conflict')
    click('copy');expect(p.locator('#state')).to_have_text('保存済み')
    assert {'Web version','Android second'}<={x['content'] for x in get('workspace')['notes']}
    print('PASS conflict -> preserve both')
    click('back');click('new')
    p.fill('#title','自動保存');p.fill('#body','auto')
    expect(p.locator('#state')).to_have_text('保存済み')
    offline=True
    p.fill('#body','queued');click('save');expect(p.locator('#state')).to_have_text('再試行')
    offline=False
    p.reload();login();p.wait_for_timeout(450)
    assert 'queued' in {x['content'] for x in get('workspace')['notes']}
    print('PASS new, autosave, offline edit, login and retry')
    click('calendar');p.wait_for_selector('.event');click('event:-1');p.fill('#name','Live meeting');click('submit')
    expect(p.locator('.scroll')).to_contain_text('Live meeting')
    click('tasks');click('task:-1');p.fill('#name','Live task');click('submit')
    expect(p.locator('.scroll')).to_contain_text('Live task')
    click('more');click('settings');click('mode:dark');click('lang');click('home')
    expect(p.locator('.overview')).to_contain_text('Recent notes')
    shot('english')
    for w in [320,360,393,430]:
        p.set_viewport_size({'width':w,'height':700})
        for view in ['notes','tasks','calendar','more','tools','home']:
            click(view)
            assert p.evaluate("document.documentElement.scrollWidth<=innerWidth && document.querySelector('#app').scrollWidth<=innerWidth"),(w,view)
    click('more');click('account');click('logout');click('signout')
    expect(p.locator('#login')).to_be_visible()
    assert not errors,errors
    print('PASS calendar, tasks, language, theme, widths and logout')
    b.close();proc.terminate();server.shutdown()
