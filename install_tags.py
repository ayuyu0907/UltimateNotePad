#!/usr/bin/env python3
"""UltimateNotePad 10-3: verified source patch, source + SQLite backup, migration."""
from __future__ import annotations
import argparse
import ast
from contextlib import closing
from datetime import datetime, timezone
import hashlib
import json
from pathlib import Path
import shutil
import sqlite3
import subprocess
import sys
import tempfile
import zipfile

PACKAGE = Path(__file__).resolve().parent
MARK = 'UNP_TAGS_V1'
EXPECTED = {
    'app.py': '37e6df67d295e75cd9156de7699dc5613f4bda12',
    'templates/index.html': 'f4716ac621bfd75dec94f989cb09d0363158a474',
    'static/js/app.js': 'f67825b38e3c0b3c7ab106e6c35c225ea6f17b72',
    'static/css/app.css': '714087effc75c7a9ce2e85e83af8a9d7385db6b9',
    'README.md': 'cea9855567dd90cf7d788ef92b21a53bdd536052',
}
MIGRATION = 'migrations/003_add_tags.py'
MIGRATION_SHA = '9ff52a9484c5d2719a4ef1d9925f36dfcf92c4f3'
TEST = 'tests/test_tags.py'
ICON = '<svg aria-hidden="true" focusable="false" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M20 13l-7 7a2 2 0 0 1-3 0L3 13V4h9l8 8a1 1 0 0 1 0 1z"/><circle cx="8" cy="8" r="1.4"/></svg>'
CHIP = '''<span class="unp-tag-chip" title="{{ tag.name }}"><span class="unp-tag-dot" style="--unp-tag-color:{{ tag.color }}" aria-hidden="true"></span><span class="unp-tag-chip-label">{{ tag.name }}</span></span>'''
FILTER = '''        <div class="unp-tag-filterbar">
          <label class="visually-hidden" for="unp-tag-filter" data-unp-i18n="tag.filter">タグで絞り込む</label>
          <select id="unp-tag-filter" name="tag" form="note-search-form" aria-label="タグで絞り込む">
            <option value="0" {% if not tag_id %}selected{% endif %} data-unp-i18n="tag.all">すべてのタグ</option>
            {% for tag in tags %}<option value="{{ tag.id }}" {% if tag_id == tag.id %}selected{% endif %}>{{ tag.name }}</option>{% endfor %}
          </select>
          <button id="unp-tags-open" type="button" class="unp-tag-icon-button" title="タグ管理" aria-label="タグ管理" aria-haspopup="dialog" aria-controls="unp-tag-dialog">'''+ICON+'''</button>
        </div>
'''
EDITOR = '''        <div class="unp-editor-tags" id="unp-editor-tags" data-note-id="{{ selected_note.id }}">
          <button type="button" id="unp-tags-assign" class="unp-tag-icon-button" aria-haspopup="dialog" aria-controls="unp-tag-dialog">'''+ICON+'''<span data-unp-i18n="tag.assign">メモのタグ</span></button>
          <div class="unp-tag-chips">{% for tag in selected_note.tags %}'''+CHIP+'''{% endfor %}</div>
        </div>
'''
JA = {
    'tag.all':'すべてのタグ','tag.filter':'タグで絞り込む','tag.manage':'タグ管理','tag.assign':'メモのタグ',
    'tag.name':'タグ名','tag.color':'色','tag.create':'タグを作成','tag.save':'変更を保存','tag.cancel':'キャンセル',
    'tag.edit':'編集','tag.delete':'削除','tag.deleteConfirm':'「{name}」を削除しますか？メモ本体は削除されません。',
    'tag.empty':'タグはまだありません','tag.emptyAssign':'タグ管理からタグを作成してください。',
    'tag.noNote':'選択中のメモがありません。','tag.emptyTitle':'該当するメモはありません','tag.emptyDesc':'タグや検索条件を変更してください。',
    'tag.error.invalid':'タグ名（1〜40文字）と色を確認してください。','tag.error.duplicate':'同じ名前のタグが存在します。',
    'tag.error.not_found':'対象が見つかりません。','tag.error.database':'データベースエラーが発生しました。',
    'tag.error.uncertain':'状態を確認できません。メモを保存してから再読み込みしてください。',
}
EN = {
    'tag.all':'All tags','tag.filter':'Filter by tag','tag.manage':'Manage tags','tag.assign':'Note tags',
    'tag.name':'Tag name','tag.color':'Color','tag.create':'Create tag','tag.save':'Save changes','tag.cancel':'Cancel',
    'tag.edit':'Edit','tag.delete':'Delete','tag.deleteConfirm':'Delete “{name}”? Notes will not be deleted.',
    'tag.empty':'No tags yet','tag.emptyAssign':'Create a tag in Manage tags first.',
    'tag.noNote':'No note selected.','tag.emptyTitle':'No matching notes','tag.emptyDesc':'Try changing your tag or search filters.',
    'tag.error.invalid':'Check the name (1–40 characters) and color.','tag.error.duplicate':'A tag with this name already exists.',
    'tag.error.not_found':'The item was not found.','tag.error.database':'A database error occurred.',
    'tag.error.uncertain':'Could not confirm the state. Save your note, then reload.',
}

def read(name):
    return (PACKAGE/name).read_text(encoding='utf-8')


def once(s,old,new,label):
    if s.count(old)!=1: raise ValueError(f'{label}: expected one matching anchor')
    return s.replace(old,new,1)


def patch_app(s):
    s=once(s,'import sqlite3\n','import sqlite3\nimport re\nfrom contextlib import closing\n','imports')
    # Existing connections use the central FK-enabled helper; old tests keep relative paths.
    if s.count('sqlite3.connect("data/notes.db")')!=6: raise ValueError('Unexpected DB connection sites')
    s=s.replace('sqlite3.connect("data/notes.db")','connect_db()')
    s=once(s,'    favorite_only = favorite == 1\n','''    favorite_only = favorite == 1
    tags = load_tags()
    tag_id = request.args.get("tag", default=0, type=int)
    if tag_id not in {tag["id"] for tag in tags}:
        tag_id = 0
''','index filter')
    s=once(s,'        sort=sort,\n        favorite_only=favorite_only\n    )','''        sort=sort,
        favorite_only=favorite_only,
        tag_id=tag_id
    )
    note_tags = load_note_tags(note["id"] for note in notes)
    for note in notes:
        note["tags"] = note_tags[note["id"]]''','load visible note tags')
    s=once(s,'        favorite_only=favorite_only\n    )','''        favorite_only=favorite_only,
        tag_id=tag_id,
        tags=tags
    )''','template arguments')
    s=once(s,'def load_notes(keyword="", sort="new", favorite_only=False):','def load_notes(keyword="", sort="new", favorite_only=False, tag_id=0):','load_notes signature')
    s=once(s,'        sql += f" ORDER BY is_pinned DESC, {order}"','''        if tag_id:
            sql += " AND EXISTS (SELECT 1 FROM note_tags WHERE note_id = notes.id AND tag_id = ?)"
            params += (tag_id,)

        sql += f" ORDER BY is_pinned DESC, {order}"''','tag filter SQL')
    marker="if __name__ == '__main__':"
    s=once(s,marker,read('tag_backend.py.part')+marker,'backend routes')
    ast.parse(s)
    return s


def patch_html(s):
    s=once(s,'        <div class="section-heading unp-list-heading">',FILTER+'        <div class="section-heading unp-list-heading">','tag filter toolbar')
    s=once(s,'favorite=0) }}','favorite=0, tag=tag_id) }}','all link')
    s=once(s,'favorite=1) }}','favorite=1, tag=tag_id) }}','favorites link')
    s=once(s,'favorite=1 if favorite_only else 0) }}','favorite=1 if favorite_only else 0, tag=tag_id) }}','note link')
    s=once(s,'data-favorite-only="{{ 1 if favorite_only else 0 }}">','data-favorite-only="{{ 1 if favorite_only else 0 }}" data-tag-id="{{ tag_id }}">','list filter state')
    s=once(s,'            >{{ note.updated_at|default(\'\') }}</time>','''            >{{ note.updated_at|default('') }}</time>
            {% if note.tags %}<span class="unp-tag-chips">{% for tag in note.tags %}'''+CHIP+'''{% endfor %}</span>{% endif %}''','note chips')
    s=once(s,'            {% elif favorite_only %}','''            {% elif tag_id %}
            <strong>該当するメモはありません</strong>
            <span>タグや検索条件を変更してください。</span>
            {% elif favorite_only %}''','tag empty list')
    s=once(s,'        <!-- 見出しを重複表示せず、タイトル入力欄を見出しとして扱う -->',EDITOR+'        <!-- 見出しを重複表示せず、タイトル入力欄を見出しとして扱う -->','editor tags')
    dialog=read('tag-ui.html.part').replace('aria-labelledby="unp-tag-title">','''aria-labelledby="unp-tag-title"
  data-state-url="{{ url_for('tag_state') }}" data-create-url="{{ url_for('create_tag') }}"
  data-update-url="{{ url_for('update_tag', tag_id=0) }}" data-delete-url="{{ url_for('delete_tag', tag_id=0) }}"
  data-assign-url="{{ url_for('set_note_tag', note_id=0, tag_id=0) }}">''')
    s=once(s,'</body>',dialog+'</body>','tag dialog')
    return s


def patch_js(s):
    def dictionary(data):
        return ''.join('      '+json.dumps(key,ensure_ascii=False)+':'+json.dumps(value,ensure_ascii=False)+',\n' for key,value in data.items())
    s=once(s,"      'pin.label':'ピン留め'",dictionary(JA)+"      'pin.label':'ピン留め'",'ja tag labels')
    s=once(s,"      'pin.label':'Pin note'",dictionary(EN)+"      'pin.label':'Pin note'",'en tag labels')
    s=once(s,'  function initDates() {\n    for (const element of selectAll("[data-utc]")) {','  function initDates(scope = document) {\n    for (const element of selectAll("[data-utc]", scope)) {','scoped date formatting')
    s=once(s,'  function init() {\n    initDialogs();','  window.UNPFormatDates = initDates;\n  function init() {\n    initDialogs();','date hook')
    s=once(s,"const prefix = hasSearch ? 'nav.emptySearch' : favoriteOnly ? 'favorite.empty' : 'nav.empty';","const prefix = hasSearch ? 'nav.emptySearch' : list.dataset.tagId !== '0' ? 'tag.empty' : favoriteOnly ? 'favorite.empty' : 'nav.empty';",'empty state')
    s=once(s,"snapshot.dataset.favoriteOnly !== list.dataset.favoriteOnly ||","snapshot.dataset.favoriteOnly !== list.dataset.favoriteOnly || snapshot.dataset.tagId !== list.dataset.tagId ||",'filter verification')
    s=once(s,'      if (busy || uncertain) return;','''      if (list.dataset.tagUncertain === 'true') {show('favorite.actionError');return;}
      if (busy || uncertain || list.dataset.tagBusy === 'true') return;''','shared mutation guard')
    s=once(s,"        uncertain = true;\n        show('favorite.actionError');","        uncertain = true;\n        list.dataset.actionUncertain = 'true';\n        show('favorite.actionError');",'shared uncertainty')
    s=once(s,"    window.addEventListener('unp:preferenceschange', translateActions);","    window.addEventListener('unp:preferenceschange', translateActions);\n    window.addEventListener('unp:tags-list-updated', translateActions);",'tag refresh translation')
    return s.rstrip()+'\n\n'+read('tag.js')


def patch_readme(s):
    # Use anchors from current README, not a replacement with stale material.
    edits=[
        ('- SQLite によるメモの永続化','- 複数タグの作成・色変更・名前変更・削除、メモへの付与・解除\n- タグ絞り込み（検索・お気に入り・並べ替えと併用）\n- タグ操作中も現在のエディター・自動保存を維持\n- SQLite によるメモの永続化'),
        ('新規環境でも両方の実行が必要です。','003 は `tags`・`note_tags` とインデックスを作成します。新規環境でも全マイグレーションを実行してください。'),
        ('│   └── 002_add_is_favorite.py','│   ├── 002_add_is_favorite.py\n│   └── 003_add_tags.py'),
        ('# UI・検索・設定・ピン留め・お気に入り','# UI・検索・設定・ピン留め・お気に入り・タグ'),
        ('│   └── test_pin.py                # 一時DBによるピン留め・検索・並べ替えテスト','│   ├── test_pin.py                # 一時DBによるピン留め・検索・並べ替えテスト\n│   ├── test_favorite.py           # お気に入りの unittest\n│   └── test_tags.py               # タグ CRUD・関連・絞り込み・回帰テスト'),
        ('## Flask ルーティング','''### `tags` テーブル

| 列 | 型 | 内容 |
| --- | --- | --- |
| `id` | INTEGER PRIMARY KEY | タグID |
| `name` | TEXT NOT NULL UNIQUE | 名前（前後空白を除き1〜40文字、大文字小文字を区別） |
| `color` | TEXT NOT NULL DEFAULT '#64748b' | #RRGGBB |
| `created_at` | TEXT NOT NULL | 作成日時 |

### `note_tags` テーブル

`note_id` / `tag_id` は INTEGER NOT NULL、複合主キーです。両外部キーは `ON DELETE CASCADE`。`tag_id` にインデックスを設定しています。アプリの全DB接続で外部キーを有効化します。タグやメモの削除で関連付けのみ自動整理され、タグ削除ではメモ本体を削除しません。タグ操作でメモの `updated_at` は更新しません。

## Flask ルーティング'''),
        ('\n\n### 一覧のクエリパラメーター','''
| GET | `/api/tags` | タグ一覧・任意の `note_id` の付与済みID |
| POST | `/tags/create` | `name`, `color` で作成（201） |
| POST | `/tags/<tag_id>/update` | `name`, `color` を更新（200） |
| POST | `/tags/<tag_id>/delete` | タグと関連付けを削除（200） |
| POST | `/notes/<note_id>/tags/<tag_id>` | `assigned=0/1` で解除・付与（200、冪等） |

タグAPIは JSON (`ok` と結果、失敗時 `error`) を返します。不正値400、対象なし404、タグ名重複409、DBエラー500です。

### 一覧のクエリパラメーター'''),
        ('| `favorite` | `1` のときお気に入りのみ。それ以外は全メモ |','| `favorite` | `1` のときお気に入りのみ。それ以外は全メモ |\n| `tag` | タグID。0・未指定・存在しないIDは全タグ |'),
        ('例：`/?favorite=1&q=Python&sort=title`','例：`/?favorite=1&q=Python&sort=title&tag=2`'),
        ('## テスト','''タグ管理はサイドバーのタグアイコン、付与・解除はエディターの「メモのタグ」から行います。タグ操作はJSで実行し、現在の検索・ソート・お気に入り・タグ条件を維持して一覧だけを更新します。編集中のメモが絞り込み対象から外れてもエディターを次の画面遷移まで維持します。絞り込み中のタグ自体を削除すると全タグに戻ります。タグ管理・付与にはJSが必要です。正常時のテキスト通知は出さず、エラー時のみ表示します。

## テスト'''),
        ('お気に入り専用の自動テストは課題10-2Eで追加予定です。','''お気に入り（課題10-2E）の11件の自動テスト、およびタグのテスト：

```bash
python3 -m unittest tests.test_favorite -v
python3 -m unittest tests.test_tags -v
```

両方ともテストごとに一時DBを作成します。タグテストは 003 の再実行、CRUD、入力検証、重複、関連付け、複合フィルター、削除時のCASCADE、既存のルート・テンプレート連携を確認します。個別モジュールで順番に実行してください。'''),
        ('- [ ] お気に入りの自動テスト（課題 10-2E）\n- [ ] タグ','- [x] お気に入りの自動テスト（課題 10-2E）\n- [x] タグ（DB・バックエンド・UI・自動テスト、課題10-3）'),
        ('<!-- UNP_FAVORITES_V1 -->','- 2026-11-27 / 10-3: タグのCRUD、複数関連付け、絞り込み、日英・テーマ対応、外部キー・テスト追加。\n\n<!-- UNP_FAVORITES_V1 -->\n<!-- UNP_TAGS_V1 -->'),
    ]
    for old,new in edits: s=once(s,old,new,'README '+old[:45])
    if s.count('python3 migrations/002_add_is_favorite.py\n```') != 2: raise ValueError('README migration commands changed')
    s=s.replace('python3 migrations/002_add_is_favorite.py\n```','python3 migrations/002_add_is_favorite.py\npython3 migrations/003_add_tags.py\n```')
    return s


def patch(sources):
    return {'app.py':patch_app(sources['app.py']), 'templates/index.html':patch_html(sources['templates/index.html']),
            'static/js/app.js':patch_js(sources['static/js/app.js']), 'static/css/app.css':sources['static/css/app.css'].rstrip()+'\n\n'+read('tag.css'),
            'README.md':patch_readme(sources['README.md']), TEST:read('test_tags.py')}


def git_blob(data):
    return hashlib.sha1(b'blob '+str(len(data)).encode()+b'\0'+data).hexdigest()


def check_db(db, migrated=False):
    if not db.is_file(): return
    with closing(sqlite3.connect(db.resolve().as_uri()+'?mode=ro',uri=True)) as c:
        if not {'id','is_pinned','is_favorite'} <= {row[1] for row in c.execute('PRAGMA table_info(notes)')}:
            raise ValueError('Run migrations 001 and 002 first.')
        if migrated:
            if not {'id','name','color','created_at'} <= {row[1] for row in c.execute('PRAGMA table_info(tags)')}:
                raise ValueError('Invalid tags schema')
            if not {'note_id','tag_id'} <= {row[1] for row in c.execute('PRAGMA table_info(note_tags)')}:
                raise ValueError('Invalid note_tags schema')
            if c.execute('PRAGMA foreign_key_check').fetchone(): raise ValueError('Existing foreign key violation; repair before using app')


def apply(root,dry_run=False):
    if any((root/p).is_symlink() for p in (*EXPECTED, MIGRATION, TEST, 'data/notes.db')):
        raise ValueError('Symlink targets are not supported by this installer.')
    originals={p:(root/p).read_bytes() for p in EXPECTED}
    sources={p:b.decode('utf-8').replace('\r\n','\n') for p,b in originals.items()}
    flags=[MARK in s for s in sources.values()]
    if all(flags) and (root/TEST).is_file():
        print('Already applied; no changes.');return
    if any(flags) or (root/TEST).exists(): raise ValueError('Partial update or existing tests/test_tags.py. No files changed.')
    for p,s in sources.items():
        if git_blob(s.encode()) != EXPECTED[p]: raise ValueError(f'{p}: differs from verified GitHub version. No files changed.')
    if git_blob((root/MIGRATION).read_text(encoding='utf-8').encode())!=MIGRATION_SHA: raise ValueError('Migration 003 differs from verified version.')
    db=root/'data/notes.db'; check_db(db)
    changed=patch(sources)
    ast.parse(changed[TEST])
    try:
        from jinja2 import Environment
        Environment().parse(changed['templates/index.html'])
    except ImportError: print('Jinja2 unavailable; syntax check skipped.')
    if shutil.which('node'):
        with tempfile.TemporaryDirectory() as td:
            js=Path(td)/'app.js';js.write_text(changed['static/js/app.js'],encoding='utf-8');subprocess.run(['node','--check',str(js)],check=True)
    else: print('Node.js unavailable; JS syntax check skipped.')
    for p in changed: print('Update:',p)
    print('DB:', 'backup then run migration 003' if db.is_file() else 'not present; initialize using README before startup')
    if dry_run: print('Dry run successful. Nothing changed.');return
    stamp=datetime.now(timezone.utc).strftime('%Y%m%d-%H%M%S-%f')
    backup=root/'.refactor-backups'/f'before-tags-{stamp}'
    backup.mkdir(parents=True)
    with zipfile.ZipFile(backup/'source.zip','x',zipfile.ZIP_DEFLATED) as z:
        for p,b in originals.items(): z.writestr(p,b)
    print('Backup:',backup.relative_to(root))
    if db.is_file():
        # SQLite backup API creates a consistent standalone snapshot, even with WAL.
        from contextlib import closing
        with closing(sqlite3.connect(db.resolve().as_uri()+'?mode=ro',uri=True)) as src, closing(sqlite3.connect(backup/'notes.db')) as dst:
            src.backup(dst)
        subprocess.run([sys.executable,str(root/MIGRATION)],cwd=root,check=True)
        check_db(db,migrated=True)
    staged={};written=[]
    try:
        for p,new in changed.items():
            target=root/p;target.parent.mkdir(parents=True,exist_ok=True)
            with tempfile.NamedTemporaryFile(dir=target.parent,prefix='.unp-tags-',delete=False) as f:
                staged[p]=Path(f.name);f.write(new.encode('utf-8'))
            if target.exists(): shutil.copymode(target,staged[p])
            else: staged[p].chmod(0o644)
        if any((root/p).read_bytes()!=b for p,b in originals.items()) or (root/TEST).exists(): raise ValueError('Concurrent source change')
        for p,tmp in staged.items(): tmp.replace(root/p);written.append(p)
    except BaseException:
        for p in written:
            if p in originals: (root/p).write_bytes(originals[p])
            else: (root/p).unlink(missing_ok=True)
        raise
    finally:
        for tmp in staged.values(): tmp.unlink(missing_ok=True)
    print('Tags installed. Existing notes and autosave.js preserved.')

if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--repo',default='.')
    parser.add_argument('--dry-run',action='store_true')
    args=parser.parse_args()
    try: apply(Path(args.repo).resolve(),args.dry_run)
    except Exception as exc: parser.exit(1,f'Installation stopped: {exc}\n')
