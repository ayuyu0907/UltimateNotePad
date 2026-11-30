#!/usr/bin/env python3
"""One-shot Chapter 10 installer. Verify, test on a copy, back up, migrate, apply."""
from __future__ import annotations
import argparse, ast, hashlib, importlib.util, json, os, shutil, sqlite3, subprocess, sys, tempfile, zipfile
from contextlib import closing
from datetime import datetime, timezone
from pathlib import Path
import chapter_patch as ch
import install_tags as tags

PACKAGE=Path(__file__).resolve().parent
BASE=dict(tags.EXPECTED)
TAG=json.loads((PACKAGE/'tag_hashes.json').read_text())
OLD_TESTS={'tests/test_pin.py':'e5c8023b754641aaeb766b3ed4aa185d8b5a4501','tests/test_favorite.py':'12c0c37b90f0f093cb60e45144d82e9d9a063c16'}
UNCHANGED={'migrations/001_add_is_pinned.py':'19000f2e07899100731251d66740058d6ccc3900','migrations/002_add_is_favorite.py':'40f28da590b23306d2c91e181a7a2fcc0f4c7ce5','migrations/003_add_tags.py':tags.MIGRATION_SHA,'database.py':'8e3782790e5d6f0094119167f09d9d9b574bc887','static/js/autosave.js':'e9e311c45807d754125717f9839cb133d4b6b101','tests/test_routes.py':'1741abcb58733e5da1c82f653c040aab03cc86dc'}
NEW_MIG='migrations/004_complete_chapter10.py'
NEW_TEST='tests/test_chapter10.py'
TAG_TEST='tests/test_tags.py'
MANIFEST='chapter10-install.json'

def normalized(data):return data.decode('utf-8').replace('\r\n','\n')
def blob(s):return tags.git_blob(s.encode('utf-8'))
def sha(data):return hashlib.sha256(data).hexdigest()
def read(root,p):return (root/p).read_bytes()
def validate_path(root,p):
    target=root/p
    if any(x.is_symlink() for x in [target,*target.parents] if x!=root and root in x.parents):raise ValueError(f'Symlink not supported: {p}')

def sources(root):
    for p in (*BASE,*OLD_TESTS,*UNCHANGED,NEW_MIG,NEW_TEST,TAG_TEST,MANIFEST,'data/notes.db','.refactor-backups'):
        validate_path(root,p)
    if (root/MANIFEST).exists():
        manifest=json.loads((root/MANIFEST).read_text())
        if manifest.get('version')!=1 or not all((root/p).is_file() and sha(read(root,p))==h for p,h in manifest.get('files',{}).items()) or set(manifest.get('files',{}))!=set((*BASE,*OLD_TESTS,NEW_MIG,NEW_TEST,TAG_TEST)):
            raise ValueError('Chapter 10 was previously installed but files have changed. No overwrite.')
        print('Chapter 10 already applied; no changes.');return None,None
    original={p:read(root,p) for p in (*BASE,*OLD_TESTS)}
    s={p:normalized(b) for p,b in original.items()}
    base_ok=all(blob(s[p])==h for p,h in BASE.items())
    # Support the exact previous Tags-v1 install too. Its CSS appended a known suffix.
    css=s['static/css/app.css'];suffix='\n\n'+tags.read('tag.css')
    css_ok=False
    if css.endswith(suffix):
        prefix=css[:-len(suffix)]
        css_ok=any(blob(prefix+ending)==BASE['static/css/app.css'] for ending in ('','\n','\n\n','\n\n\n'))
    tag_ok=css_ok and all(blob(s[p])==TAG[p] for p in BASE if p!='static/css/app.css')
    if not (base_ok or tag_ok):
        print('Source hashes (current):')
        for p in BASE: print(p,blob(s[p]))
        raise ValueError('Files differ from verified GitHub or exact Tags-v1 output. No files changed.')
    for p,h in OLD_TESTS.items():
        if blob(s[p])!=h:raise ValueError(f'Locally modified {p}. No files changed.')
    for p,h in UNCHANGED.items():
        if blob(normalized(read(root,p)))!=h:raise ValueError(f'Unexpected version of {p}. No files changed.')
    if any((root/p).exists() for p in (NEW_MIG,NEW_TEST)):raise ValueError('Conflicting chapter10 files already exist')
    if tag_ok:
        if not (root/TAG_TEST).is_file() or blob(normalized(read(root,TAG_TEST)))!=TAG[TAG_TEST]:raise ValueError('Unexpected tag test')
        original[TAG_TEST]=read(root,TAG_TEST)
        base={p:s[p] for p in BASE}
        print('Detected: Tags v1 already applied')
    else:
        if (root/TAG_TEST).exists():raise ValueError('Unexpected test_tags.py; possible partial install')
        base=tags.patch({p:s[p] for p in BASE})
        print('Detected: GitHub favorites baseline; applying tags automatically')
    changed={'app.py':ch.patch_app(base['app.py']),'templates/index.html':ch.patch_html(base['templates/index.html']),'static/js/app.js':ch.patch_js(base['static/js/app.js']),'static/css/app.css':base['static/css/app.css'].rstrip()+'\n\n'+ch.read('chapter.css'),'README.md':ch.patch_readme(base['README.md']),TAG_TEST:ch.read('test_tags_chapter.py'),NEW_TEST:ch.read('test_chapter10.py'),NEW_MIG:ch.read('004_complete_chapter10.py')}
    for p in OLD_TESTS:changed[p]=ch.patch_legacy_test(s[p],pin=p.endswith('test_pin.py'))
    changed={p:v.encode('utf-8') for p,v in changed.items()}
    changed[MANIFEST]=(json.dumps({'version':1,'files':{p:sha(v) for p,v in changed.items()}},indent=2)+'\n').encode()
    return original,changed

def copy_db(src,dst):
    dst.parent.mkdir(parents=True,exist_ok=True)
    with closing(sqlite3.connect(src.resolve().as_uri()+'?mode=ro',uri=True)) as a,closing(sqlite3.connect(dst)) as b:a.backup(b)

def run(root,*args):
    subprocess.run([sys.executable,*args],cwd=root,check=True,env={**os.environ,'PYTHONOPTIMIZE':'0','PYTHONDONTWRITEBYTECODE':'1'})

def migrate(root,initial=False):
    db=root/'data/notes.db'
    db.parent.mkdir(parents=True,exist_ok=True)
    if initial:run(root,'database.py')
    for name in ('001_add_is_pinned.py','002_add_is_favorite.py','003_add_tags.py'):
        run(root,'migrations/'+name)
    # The 004 implementation is the verified package file, even before source writes.
    spec=importlib.util.spec_from_file_location('chapter10_schema',PACKAGE/'004_complete_chapter10.py');m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m);m.migrate(db)
    with closing(sqlite3.connect(db)) as c:
        if c.execute('PRAGMA foreign_key_check').fetchone():raise RuntimeError('Foreign key check failed')
        if c.execute('PRAGMA quick_check').fetchone()[0]!='ok':raise RuntimeError('SQLite integrity check failed')

def preflight(root,changed,db,skip_tests):
    with tempfile.TemporaryDirectory(prefix='unp-chapter10-check-') as tmp:
        stage=Path(tmp)
        for p in UNCHANGED:
            dest=stage/p;dest.parent.mkdir(parents=True,exist_ok=True);dest.write_bytes(read(root,p))
        for p,b in changed.items():
            dest=stage/p;dest.parent.mkdir(parents=True,exist_ok=True);dest.write_bytes(b)
            if p.endswith('.py'):ast.parse(normalized(b),filename=p)
        try:
            from jinja2 import Environment
            Environment().parse(normalized(changed['templates/index.html']))
        except ImportError:
            if not skip_tests:raise RuntimeError('Install requirements.txt in .venv first')
            print('Jinja2 missing; skipped syntax check')
        if shutil.which('node'):subprocess.run(['node','--check',str(stage/'static/js/app.js')],check=True)
        else:print('Node.js unavailable; JavaScript syntax check skipped')
        if db.is_file():copy_db(db,stage/'data/notes.db')
        migrate(stage,initial=not db.is_file())
        if not skip_tests:
            # All writes occur in temporary fixtures. GET-only test_routes sees the temporary DB clone.
            run(stage,'-m','tests.test_routes')
            run(stage,'-m','tests.test_pin')
            run(stage,'-m','unittest','tests.test_favorite','tests.test_tags','tests.test_chapter10','-v')
            print('Real Flask regression tests passed in isolated staging.')
        else:print('WARNING: real Flask regression tests skipped by explicit option.')

def apply(root,dry=False,skip_tests=False):
    original,changed=sources(root)
    if original is None:return
    db=root/'data/notes.db'
    db_exists=db.is_file()
    if db.exists() and not db_exists:raise ValueError('DB is not a regular file')
    print('Preflight: temporary database and source copy')
    preflight(root,changed,db,skip_tests)
    for p in changed:print('Update:',p)
    if dry:print('Dry run passed. No project files or DB were changed.');return
    # User must stop Flask; recheck every planned source write before touching the DB.
    def unchanged():
        return all((root/p).is_file() and read(root,p)==b for p,b in original.items()) and all(not (root/p).exists() for p in changed if p not in original)
    if not unchanged():raise ValueError('Source changed during preflight; stopped')
    stamp=datetime.now(timezone.utc).strftime('%Y%m%d-%H%M%S-%f');backup=root/'.refactor-backups'/f'before-chapter10-{stamp}';backup.mkdir(parents=True)
    with zipfile.ZipFile(backup/'source.zip','x',zipfile.ZIP_DEFLATED) as z:
        for p,b in original.items():z.writestr(p,b)
    (backup/'added-files.json').write_text(json.dumps([p for p in changed if p not in original],indent=2)+'\n')
    if db_exists:copy_db(db,backup/'notes.db')
    print('Backup:',backup.relative_to(root),flush=True)
    staged={};written=[]
    try:
        for p,b in changed.items():
            dest=root/p;dest.parent.mkdir(parents=True,exist_ok=True)
            with tempfile.NamedTemporaryFile(dir=dest.parent,prefix='.unp-chapter10-',delete=False) as f:f.write(b);staged[p]=Path(f.name)
            if dest.exists():shutil.copymode(dest,staged[p])
            else:staged[p].chmod(0o644)
        if not unchanged():raise ValueError('Concurrent file change')
        migrate(root,initial=not db_exists)
        for p,tmp in staged.items():tmp.replace(root/p);written.append(p)
    except BaseException:
        for p in written:
            if p in original:(root/p).write_bytes(original[p])
            else:(root/p).unlink(missing_ok=True)
        print('Installation interrupted. Source writes rolled back; additive DB migrations may remain. Backup:',backup,file=sys.stderr)
        raise
    finally:
        for tmp in staged.values():tmp.unlink(missing_ok=True)
    print('Chapter 10 installed. Start python3 app.py (127.0.0.1:3000).')

if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__);parser.add_argument('--repo',default='.');parser.add_argument('--dry-run',action='store_true');parser.add_argument('--skip-flask-tests',action='store_true',help='Only for environments without Flask; not recommended')
    args=parser.parse_args()
    try:apply(Path(args.repo).resolve(),args.dry_run,args.skip_flask_tests)
    except Exception as exc:parser.exit(1,f'Installation stopped: {exc}\n')
