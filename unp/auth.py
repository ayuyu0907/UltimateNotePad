"""Session boundary: all note/tool routes run in the authenticated user's database."""
import hmac, os, secrets, sqlite3, hashlib, time
from datetime import timedelta
from contextlib import closing
from pathlib import Path
from flask import request, session, g, jsonify, redirect, url_for, render_template, abort, has_request_context
from .core import app, ROOT
from .accounts import connect_accounts,user_db,verify,password_hash,normalize_username,rate_allowed

app.config.update(UNP_DATA_DIR=ROOT/'data',SESSION_COOKIE_HTTPONLY=True,SESSION_COOKIE_SAMESITE='Lax',SESSION_COOKIE_SECURE=os.getenv('UNP_SECURE_COOKIE','1' if os.getenv('CODESPACES')=='true' else '0')=='1',PERMANENT_SESSION_LIFETIME=timedelta(hours=12),SESSION_REFRESH_EACH_REQUEST=False)

def configure_secret():
    if app.secret_key:return
    directory=Path(app.config['UNP_DATA_DIR']);directory.mkdir(parents=True,exist_ok=True)
    path=directory/'session.key'
    if not path.exists():
        try:
            fd=os.open(path,os.O_CREAT|os.O_EXCL|os.O_WRONLY,0o600)
            with os.fdopen(fd,'w') as f:f.write(secrets.token_hex(32));f.flush();os.fsync(f.fileno())
        except FileExistsError:pass
    if path.is_symlink():raise RuntimeError('Unsafe session.key path')
    os.chmod(path,0o600)
    value=path.read_text().strip()
    if len(value)!=64 or any(ch not in '0123456789abcdef' for ch in value):raise RuntimeError('Invalid session.key; restore or regenerate securely')
    app.secret_key=value

# Called before the server starts; also works with WSGI. Tests may set a separate key.
configure_secret()

def csrf_token():
    if 'csrf' not in session:session['csrf']=secrets.token_urlsafe(32)
    return session['csrf']

app.jinja_env.globals['csrf_token']=csrf_token

def test_bypass():return app.testing and app.config.get('UNP_LEGACY_TESTS') is True

def failure(code,status):return jsonify(ok=False,error=code),status

def token_digest(token):return hashlib.sha256(token.encode()).hexdigest()

@app.before_request
def authorize():
    if test_bypass() or request.endpoint=='static':return
    if request.method not in ('GET','HEAD','OPTIONS'):
        value=request.headers.get('X-CSRF-Token') or request.form.get('_csrf','')
        expected=session.get('csrf')
        if not isinstance(expected,str) or not isinstance(value,str) or not hmac.compare_digest(value.encode('utf-8'),expected.encode('utf-8')):return failure('csrf',403)
    if request.endpoint=='login':return
    uid=session.get('uid');token=session.get('sid')
    if type(uid) is int and isinstance(token,str) and len(token)<=128:
        with closing(connect_accounts(app.config['UNP_DATA_DIR'])) as c:
            row=c.execute('SELECT u.id,u.username,u.legacy,u.epoch FROM users u JOIN sessions s ON s.user_id=u.id WHERE u.id=? AND s.token_hash=? AND s.expires>?',(uid,token_digest(token),int(time.time()))).fetchone()
        if row and row['epoch']==session.get('epoch'):
            path=user_db(app.config['UNP_DATA_DIR'],row)
            if not path.is_file():return failure('database',503)
            g.account=dict(row);g.note_db=path;return
    session.clear()
    if request.path.startswith('/api/') or request.method!='GET' or request.headers.get('X-Requested-With')=='XMLHttpRequest':return failure('auth_required',401)
    return redirect(url_for('login'))

@app.after_request
def private_headers(response):
    if request.endpoint!='static':response.headers['Cache-Control']='no-store, private'
    response.headers['Content-Security-Policy']="default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'"
    response.headers['X-Content-Type-Options']='nosniff';response.headers['Referrer-Policy']='same-origin';response.headers['X-Frame-Options']='DENY'
    return response

@app.route('/api/v1/session',methods=['GET','POST'])
@app.route('/login',methods=['GET','POST'])
def login():
    error='';status=200
    is_api=request.path=='/api/v1/session'
    if is_api and request.method=='GET':return jsonify(ok=True,csrf_token=csrf_token())
    with closing(connect_accounts(app.config['UNP_DATA_DIR'])) as c:
        empty=not c.execute('SELECT 1 FROM users LIMIT 1').fetchone()
        if request.method=='POST' and not empty:
            try:name=normalize_username(request.form.get('username',''))
            except ValueError:name='!invalid'
            keys=[('ip:'+str(request.remote_addr),40),('user:'+name,8)]
            if not rate_allowed(c,keys):error='試行回数の上限に達しました。15分後に再試行してください。';status=429
            else:
                row=c.execute('SELECT * FROM users WHERE username=?',(name,)).fetchone()
                # Equivalent work for unknown names, without generating a usable account.
                dummy='scrypt1$'+'0'*32+'$'+'0'*128
                good=verify(request.form.get('password',''),row['password'] if row else dummy)
                if row and good and user_db(app.config['UNP_DATA_DIR'],row).is_file():
                    token=secrets.token_urlsafe(32);now=int(time.time())
                    with c:
                        c.execute('DELETE FROM attempts WHERE key=?',('user:'+name,))
                        c.execute('DELETE FROM sessions WHERE expires<=?',(now,))
                        previous=session.get('sid')
                        if isinstance(previous,str):c.execute('DELETE FROM sessions WHERE token_hash=?',(token_digest(previous),))
                        c.execute('INSERT INTO sessions VALUES(?,?,?)',(token_digest(token),row['id'],now+43200))
                    session.clear();session.permanent=True;session['uid']=row['id'];session['epoch']=row['epoch'];session['sid']=token;csrf_token();return jsonify(ok=True,csrf_token=csrf_token(),username=row['username']) if is_api else redirect(url_for('index'))
                error='ユーザー名またはパスワードが正しくありません。';status=401
    if is_api:return failure('setup_required' if empty else 'rate_limit' if status==429 else 'invalid_credentials',503 if empty else status)
    return render_template('login.html',error=error,setup=empty),status

@app.post('/api/v1/logout')
@app.post('/account/logout')
def logout():
    token=session.get('sid')
    if isinstance(token,str):
        with closing(connect_accounts(app.config['UNP_DATA_DIR'])) as c,c:c.execute('DELETE FROM sessions WHERE token_hash=?',(token_digest(token),))
    session.clear();return jsonify(ok=True)

@app.get('/api/account')
def account():
    if test_bypass():return jsonify(ok=True,username='test')
    return jsonify(ok=True,username=g.account['username'])

@app.post('/api/account/password')
def change_password():
    if test_bypass():return failure('auth_required',401)
    current=request.form.get('current','');new=request.form.get('password','')
    with closing(connect_accounts(app.config['UNP_DATA_DIR'])) as c:
        row=c.execute('SELECT * FROM users WHERE id=?',(g.account['id'],)).fetchone()
        if not rate_allowed(c,[('password:'+str(row['id']),8)]):return failure('rate_limit',429)
        if not verify(current,row['password']):return failure('wrong_password',400)
        try:encoded=password_hash(new)
        except ValueError:return failure('password_length',400)
        with c:
            changed=c.execute('UPDATE users SET password=?,epoch=epoch+1 WHERE id=? AND epoch=?',(encoded,row['id'],row['epoch'])).rowcount
            if changed:c.execute('DELETE FROM sessions WHERE user_id=?',(row['id'],))
        if not changed:return failure('auth_required',401)
    session.clear();return jsonify(ok=True)

@app.get('/api/account/export')
def export_data():
    from .db import connect_db
    with closing(connect_db()) as c:
        c.row_factory=sqlite3.Row;c.execute('BEGIN')
        tables=('notes','tags','note_tags','folders','note_templates','tasks','calendar_events','calculator_history')
        data={table:[dict(r) for r in c.execute(f'SELECT * FROM {table}')] for table in tables}
    response=jsonify(version=1,data=data);response.headers['Content-Disposition']='attachment; filename="UltimateNotePad-export.json"';return response
