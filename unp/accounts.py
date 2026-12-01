"""Account storage and private database provisioning. No public self-registration."""
import hashlib, hmac, secrets, sqlite3, re, os, runpy, time
from pathlib import Path
from contextlib import closing

ROOT = Path(__file__).resolve().parents[1]

def password_hash(password):
    if not isinstance(password,str) or not 12 <= len(password) <= 256: raise ValueError('Password must be 12–256 characters')
    salt=secrets.token_hex(16)
    digest=hashlib.scrypt(password.encode(),salt=bytes.fromhex(salt),n=32768,r=8,p=1,maxmem=64*1024*1024).hex()
    return f'scrypt1${salt}${digest}'

def verify(password, encoded):
    try:
        if not isinstance(password,str) or len(password)>256: return False
        method,salt,digest=encoded.split('$')
        if method!='scrypt1': return False
        actual=hashlib.scrypt(password.encode(),salt=bytes.fromhex(salt),n=32768,r=8,p=1,maxmem=64*1024*1024).hex()
        return hmac.compare_digest(actual,digest)
    except (ValueError,TypeError): return False

def normalize_username(username):
    if not isinstance(username,str):raise ValueError('Invalid username')
    name=username.strip().lower()
    if not re.fullmatch(r'[a-z0-9][a-z0-9_.-]{2,39}',name): raise ValueError('Username: 3–40 ASCII letters, digits, ., _, -')
    return name

def connect_accounts(data_dir):
    data_dir=Path(data_dir); data_dir.mkdir(parents=True,exist_ok=True)
    path=data_dir/'accounts.db'
    if path.is_symlink():raise RuntimeError('Unsafe account DB path')
    fd=os.open(path,os.O_CREAT|os.O_RDWR,0o600);os.close(fd)
    os.chmod(path,0o600)
    c=sqlite3.connect(path,timeout=10);c.row_factory=sqlite3.Row;c.execute('PRAGMA foreign_keys=ON')
    try:
        with c:
            c.execute('CREATE TABLE IF NOT EXISTS users(id INTEGER PRIMARY KEY AUTOINCREMENT, username TEXT NOT NULL UNIQUE, password TEXT NOT NULL, legacy INTEGER NOT NULL DEFAULT 0 CHECK(legacy IN(0,1)), epoch INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)')
            c.execute('CREATE UNIQUE INDEX IF NOT EXISTS one_legacy_owner ON users(legacy) WHERE legacy=1')
            c.execute('CREATE TABLE IF NOT EXISTS attempts(key TEXT PRIMARY KEY, count INTEGER NOT NULL, until INTEGER NOT NULL)')
            c.execute('CREATE TABLE IF NOT EXISTS sessions(token_hash TEXT PRIMARY KEY,user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,expires INTEGER NOT NULL)')
            c.execute('CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id)')
        return c
    except BaseException:c.close();raise

def user_db(data_dir,user):
    return Path(data_dir)/('notes.db' if user['legacy'] else f"users/{int(user['id'])}.db")

def initialize_private(path):
    path=Path(path);path.parent.mkdir(parents=True,exist_ok=True,mode=0o700)
    fd=os.open(path,os.O_CREAT|os.O_EXCL|os.O_WRONLY,0o600);os.close(fd)
    with closing(sqlite3.connect(path)) as c,c:
        c.execute('PRAGMA foreign_keys=ON')
        c.execute('CREATE TABLE notes(id INTEGER PRIMARY KEY,title TEXT NOT NULL,content TEXT NOT NULL,created_at TEXT NOT NULL,updated_at TEXT NOT NULL,is_pinned INTEGER NOT NULL DEFAULT 0,is_favorite INTEGER NOT NULL DEFAULT 0)')
        c.execute("CREATE TABLE tags(id INTEGER PRIMARY KEY,name TEXT NOT NULL UNIQUE,color TEXT NOT NULL DEFAULT '#64748b',created_at TEXT NOT NULL)")
        c.execute('CREATE TABLE note_tags(note_id INTEGER NOT NULL REFERENCES notes(id) ON DELETE CASCADE,tag_id INTEGER NOT NULL REFERENCES tags(id) ON DELETE CASCADE,PRIMARY KEY(note_id,tag_id))')
        c.execute('CREATE INDEX idx_note_tags_tag_id ON note_tags(tag_id)')
    for name in ('004_complete_chapter10.py','005_chapter11.py'):
        runpy.run_path(str(ROOT/'migrations'/name))['migrate'](path)

def create_user(data_dir,username,password,owner=False):
    name=normalize_username(username);encoded=password_hash(password);data_dir=Path(data_dir).resolve();new_path=None
    with closing(connect_accounts(data_dir)) as c:
        try:
            with c:
                c.execute('BEGIN IMMEDIATE')
                count=c.execute('SELECT COUNT(*) FROM users').fetchone()[0]
                if owner and count: raise ValueError('Owner can only be created first')
                if not owner and not count: raise ValueError('Create the owner first')
                if owner:
                    path=data_dir/'notes.db'
                    if not path.is_file(): raise ValueError('Existing notes.db required; install/migrate first')
                    with closing(sqlite3.connect(path.as_uri()+'?mode=ro',uri=True)) as legacy:
                        if not {'notes','tags','note_tags','folders','note_templates','tasks','calendar_events','calculator_history','note_id_sequence'} <= {r[0] for r in legacy.execute("SELECT name FROM sqlite_master WHERE type='table'")}:raise ValueError('Chapter 11 migration required')
                uid=c.execute('INSERT INTO users(username,password,legacy) VALUES(?,?,?)',(name,encoded,int(owner))).lastrowid
                if not owner:
                    new_path=data_dir/f'users/{uid}.db'
                    if new_path.exists(): new_path=None;raise ValueError('Private DB already exists; refusing overwrite')
                    initialize_private(new_path)
            return uid
        except BaseException:
            if new_path and new_path.exists():new_path.unlink()
            raise

def rate_allowed(c,keys,now=None):
    now=int(time.time() if now is None else now)
    with c:
        c.execute('BEGIN IMMEDIATE');c.execute('DELETE FROM attempts WHERE until<=?',(now,))
        for key,limit in keys:
            row=c.execute('SELECT count FROM attempts WHERE key=?',(key,)).fetchone()
            if row and row[0]>=limit:return False
        for key,limit in keys:
            c.execute('INSERT INTO attempts VALUES(?,1,?) ON CONFLICT(key) DO UPDATE SET count=count+1',(key,now+900))
    return True
