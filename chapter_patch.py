import ast
import json
from pathlib import Path
import install_tags as tags

P=Path(__file__).resolve().parent
MARK='UNP_CHAPTER10_V1'

def read(p):return (P/p).read_text(encoding='utf-8')
def one(s,a,b):return tags.once(s,a,b,a[:60])

def patch_app(s):
    s=one(s,'    # ② 検索・並べ替えを実行','''    folders = load_catalog('folders')
    folder_names = {f['id']: f['name'] for f in folders}
    folder_id = request.args.get('folder', default=0, type=int)
    if folder_id not in (-1, 0) and folder_id not in folder_names:
        folder_id = 0
    view = request.args.get('view', 'active')
    if view not in ('active', 'archive', 'trash'):
        view = 'active'

    # ② 検索・並べ替えを実行''')
    s=one(s,'        tag_id=tag_id\n    )','        tag_id=tag_id, folder_id=folder_id, view=view\n    )')
    s=one(s,'        note["tags"] = note_tags[note["id"]]','        note["tags"] = note_tags[note["id"]]\n        note["folder_name"] = folder_names.get(note["folder_id"], "")')
    s=one(s,'        tags=tags\n    )','        tags=tags, folders=folders, folder_id=folder_id, view=view\n    )')
    s=one(s,'def load_notes(keyword="", sort="new", favorite_only=False, tag_id=0):','def load_notes(keyword="", sort="new", favorite_only=False, tag_id=0, folder_id=0, view="active"):')
    s=one(s,'        params = (pattern, pattern)','''        params = (pattern, pattern)
        if view == 'trash':
            sql += ' AND deleted_at IS NOT NULL'
        elif view == 'archive':
            sql += ' AND deleted_at IS NULL AND is_archived = 1'
        else:
            sql += ' AND deleted_at IS NULL AND is_archived = 0'
        if folder_id == -1:
            sql += ' AND folder_id IS NULL'
        elif folder_id:
            sql += ' AND folder_id = ?'
            params += (folder_id,)''')
    s=one(s,'        sql += f" ORDER BY is_pinned DESC, {order}"','        sql += f" ORDER BY is_pinned DESC, {order}, id DESC"')
    s=one(s,'UPDATE notes SET title = ?, content = ?, updated_at = ? WHERE id = ?', 'UPDATE notes SET title = ?, content = ?, updated_at = ? WHERE id = ? AND deleted_at IS NULL')
    s=one(s,'"DELETE FROM notes WHERE id = ?",\n            (note_id,)','"UPDATE notes SET deleted_at = ? WHERE id = ? AND deleted_at IS NULL",\n            (now_text(), note_id)')
    s=one(s,'UPDATE notes SET is_favorite = ? WHERE id = ?', 'UPDATE notes SET is_favorite = ? WHERE id = ? AND deleted_at IS NULL')
    s=one(s,'        WHERE id = ?;','        WHERE id = ? AND deleted_at IS NULL;')
    # Pin/favorite redirects must contain the changed note even when archived.
    s=s.replace('return redirect(url_for("index", id=note_id))','return redirect_note(note_id)')
    # Assignment cannot mutate trashed notes; GET state still provides read access.
    s=one(s,'if (connection.execute("SELECT 1 FROM notes WHERE id = ?", (note_id,)).fetchone() is None','if (connection.execute("SELECT 1 FROM notes WHERE id = ? AND deleted_at IS NULL", (note_id,)).fetchone() is None')
    s=one(s,"if __name__ == '__main__':",read('chapter_backend.py.part')+'''def redirect_note(note_id):
    with closing(connect_db()) as c:
        row = c.execute('SELECT is_archived FROM notes WHERE id=?', (note_id,)).fetchone()
    return redirect(url_for('index', id=note_id, view='archive' if row and row[0] else 'active'))


if __name__ == '__main__':''')
    # Create normal note in the selected folder when possible; new note is always active.
    s=one(s,'        cursor.execute(\n            "INSERT INTO notes (title, content, created_at, updated_at) VALUES (?, ?, ?, ?)",\n            (title, content, now_str, now_str)\n        )','''        folder_id = request.form.get('folder_id', default=0, type=int)
        if folder_id and (not valid_id(folder_id) or not cursor.execute('SELECT 1 FROM folders WHERE id=?', (folder_id,)).fetchone()):
            connection.close()
            return 'Invalid folder', 400
        cursor.execute(
            "INSERT INTO notes (title, content, created_at, updated_at, folder_id) VALUES (?, ?, ?, ?, ?)",
            (title, content, now_str, now_str, folder_id or None)
        )''')
    ast.parse(s);return s

NAV='''        <input form="note-search-form" type="hidden" name="view" value="{{ view }}">
        <nav class="unp-view-nav" aria-label="メモの状態">
          {% for key, text in [('active','メモ'), ('archive','保管済み'), ('trash','ゴミ箱')] %}
          <a href="{{ url_for('index', view=key, folder=folder_id, tag=tag_id, q=keyword, sort=sort, favorite=1 if favorite_only else 0) }}" {% if view == key %}aria-current="page"{% endif %}><span data-unp-i18n="chapter.{{ key }}">{{ text }}</span></a>
          {% endfor %}
        </nav>
        <div class="unp-folder-filterbar">
          <label class="visually-hidden" for="unp-folder-filter" data-unp-i18n="chapter.folders">フォルダー</label>
          <select id="unp-folder-filter" name="folder" form="note-search-form">
            <option value="0" {% if folder_id == 0 %}selected{% endif %} data-unp-i18n="chapter.allFolders">すべてのフォルダー</option>
            <option value="-1" {% if folder_id == -1 %}selected{% endif %} data-unp-i18n="chapter.unfiled">未分類</option>
            {% for folder in folders %}<option value="{{ folder.id }}" {% if folder.id == folder_id %}selected{% endif %}>{{ folder.name }}</option>{% endfor %}
          </select>
          <button type="button" class="unp-organize-button" data-open-organize="folders" aria-haspopup="dialog" data-unp-i18n="chapter.manage">管理</button>
        </div>
        <button type="button" class="unp-organize-button" data-open-organize="templates" aria-haspopup="dialog" data-unp-i18n="chapter.templates">テンプレート</button>
        {% if view == 'trash' %}<button type="button" class="unp-organize-button unp-organize-danger" data-chapter-action="empty" data-url="{{ url_for('empty_trash') }}" data-next="{{ url_for('index', view='trash') }}" data-unp-i18n="chapter.emptyTrash">ゴミ箱を空にする</button>{% endif %}
'''
EDITOR='''        <div id="unp-note-organize" class="unp-note-organize" data-note-id="{{ selected_note.id }}">
          <label class="visually-hidden" for="unp-note-folder" data-unp-i18n="chapter.move">フォルダー移動</label>
          <select id="unp-note-folder" data-url="{{ url_for('set_note_folder', note_id=selected_note.id) }}">
            <option value="0" data-unp-i18n="chapter.unfiled">未分類</option>
            {% for folder in folders %}<option value="{{ folder.id }}" {% if selected_note.folder_id == folder.id %}selected{% endif %}>{{ folder.name }}</option>{% endfor %}
          </select>
          <button type="button" class="unp-organize-button" data-chapter-action="archive" data-value="{{ 0 if selected_note.is_archived else 1 }}" data-url="{{ url_for('set_archive', note_id=selected_note.id) }}" data-next="{{ url_for('index', view='active' if selected_note.is_archived else 'archive', id=selected_note.id) }}" data-unp-i18n="chapter.{{ 'unarchive' if selected_note.is_archived else 'archiveAction' }}">{{ 'アーカイブ解除' if selected_note.is_archived else 'アーカイブ' }}</button>
          <button type="button" class="unp-organize-button" data-open-organize="templates" data-unp-i18n="chapter.templates">テンプレート</button>
        </div>
'''
TRASH='''        {% if selected_note and view == 'trash' %}
        <div id="unp-note-organize" class="unp-note-organize" data-note-id="{{ selected_note.id }}">
          <button type="button" class="unp-organize-button" data-chapter-action="restore" data-url="{{ url_for('restore_note', note_id=selected_note.id) }}" data-next="{{ url_for('index', view='archive' if selected_note.is_archived else 'active', id=selected_note.id) }}" data-unp-i18n="chapter.restore">復元</button>
          <button type="button" class="unp-organize-button unp-organize-danger" data-chapter-action="purge" data-url="{{ url_for('purge_note', note_id=selected_note.id) }}" data-next="{{ url_for('index', view='trash') }}" data-unp-i18n="chapter.purge">完全削除</button>
        </div>
        <h1 class="unp-trash-title">{{ selected_note.title }}</h1>
        <div class="unp-trash-content">{{ selected_note.content }}</div>
        {% elif selected_note %}'''

def patch_html(s):
    s=one(s,'        <div class="unp-tag-filterbar">',NAV+'        <div class="unp-tag-filterbar">')
    s=one(s,'      <section class="editor-panel" aria-label="メモ編集画面">','      <section class="editor-panel" aria-label="メモ編集画面">\n        <p id="unp-chapter-status" class="unp-chapter-status" role="status" aria-live="polite"></p>')
    # Preserve all filter dimensions for native navigation.
    s=s.replace('tag=tag_id) }}','tag=tag_id, folder=folder_id, view=view) }}')
    s=one(s,'data-tag-id="{{ tag_id }}">','data-tag-id="{{ tag_id }}" data-folder-id="{{ folder_id }}" data-view="{{ view }}">')
    s=one(s,'            {% if note.tags %}','            {% if note.folder_name %}<span class="unp-note-folder">{{ note.folder_name }}</span>{% endif %}\n            {% if note.tags %}')
    s=one(s,'          <form class="unp-favorite-form"','          {% if view != "trash" %}\n          <form class="unp-favorite-form"')
    s=one(s,'          </form>\n          </div>\n          {% else %}','          </form>\n          {% endif %}\n          </div>\n          {% else %}')
    s=one(s,'            {% if keyword %}','            {% if view == "trash" %}\n            <strong>ゴミ箱にメモはありません</strong><span>復元・完全削除ができます。</span>\n            {% elif view == "archive" %}\n            <strong>アーカイブ済みのメモはありません</strong><span>メモをアーカイブするとここに表示されます。</span>\n            {% elif keyword %}')
    s=one(s,'        {% if selected_note %}\n        <span\n          id="save-status"','        {% if selected_note and view != "trash" %}\n        <span\n          id="save-status"')
    s=one(s,'        {% if selected_note %}\n        <!-- メタ情報',TRASH+'\n        <!-- メタ情報')
    s=one(s,'        <div class="unp-editor-tags"',EDITOR+'        <div class="unp-editor-tags"')
    s=one(s,'        {% if selected_note %}\n        入力内容','        {% if selected_note and view != "trash" %}\n        入力内容')
    s=one(s,'  {% if selected_note %}\n  <dialog','  {% if selected_note and view != "trash" %}\n  <dialog')
    s=one(s,'        メモを削除しますか？','        ゴミ箱に移動しますか？')
    s=one(s,'        この操作は元に戻せません。','        ゴミ箱から復元できます。')
    s=one(s,'「{{ selected_note.title }}」を削除します。','「{{ selected_note.title }}」をゴミ箱に移動します。')
    s=one(s,'      action="{{ url_for(\'create_note\') }}"\n    >','      action="{{ url_for(\'create_note\') }}"\n    >\n      <input type="hidden" name="folder_id" value="{{ folder_id if folder_id > 0 else 0 }}">')
    # Dialog's endpoint templates use explicit Flask routes, not hardcoded origins.
    attrs={'state-url':"url_for('chapter_state')",'folders-create':"url_for('create_folder')",'folders-update':"url_for('update_folder', folder_id=0)",'folders-delete':"url_for('delete_folder', folder_id=0)",'templates-create':"url_for('create_template')",'templates-update':"url_for('update_template', template_id=0)",'templates-delete':"url_for('delete_template', template_id=0)",'templates-use':"url_for('use_template', template_id=0)"}
    dialog=read('chapter_ui.html.part').replace('aria-labelledby="unp-organize-title">','aria-labelledby="unp-organize-title" '+' '.join('data-'+k+'="{{ '+v+' }}"' for k,v in attrs.items())+'>')
    s=one(s,'</body>',dialog+'</body>')
    return s

JA={'chapter.organize':'整理','chapter.folders':'フォルダー','chapter.templates':'テンプレート','chapter.name':'名前','chapter.add':'追加','chapter.manage':'管理','chapter.active':'メモ','chapter.archive':'保管済み','chapter.trash':'ゴミ箱','chapter.allFolders':'すべてのフォルダー','chapter.unfiled':'未分類','chapter.move':'フォルダー移動','chapter.archiveAction':'アーカイブ','chapter.unarchive':'アーカイブ解除','chapter.restore':'復元','chapter.purge':'完全削除','chapter.emptyTrash':'ゴミ箱を空にする','chapter.copy':'編集中のメモをコピー','chapter.use':'使用','chapter.empty':'まだ登録されていません','chapter.deleteFolder':'フォルダーを削除しますか？メモは未分類に移動します。','chapter.deleteTemplate':'テンプレートを削除しますか？作成済みメモは残ります。','chapter.emptyConfirm':'すべてのゴミ箱内メモを完全削除しますか？復元できません。','chapter.purgeConfirm':'このメモを完全削除しますか？復元できません。','chapter.saveFirst':'編集中の変更を保存してから操作してください。','chapter.duplicate':'同じ名前が存在します。','chapter.invalid':'入力値を確認してください。','chapter.notFound':'対象が見つかりません。','chapter.trashTitle':'ゴミ箱にメモはありません','chapter.trashDesc':'復元・完全削除ができます。','chapter.archiveTitle':'アーカイブ済みのメモはありません','chapter.archiveDesc':'アーカイブするとここに表示されます。','chapter.folderTitle':'該当するメモはありません','chapter.folderDesc':'フォルダーや検索条件を変更してください。'}
EN=dict(zip(JA, ['Organize','Folders','Templates','Name','Add','Manage','Notes','Archive','Trash','All folders','Unfiled','Move to folder','Archive','Unarchive','Restore','Delete permanently','Empty trash','Copy current note','Use','Nothing here yet','Delete this folder? Notes will become unfiled.','Delete this template? Existing notes are kept.','Permanently delete every note in trash? This cannot be undone.','Permanently delete this note? This cannot be undone.','Save your edits before continuing.','This name already exists.','Check the input.','Item not found.','Trash is empty','Restore or permanently delete notes here.','No archived notes','Archived notes appear here.','No matching notes','Try changing the folder or filters.']))

def patch_js(s):
    def d(v):return ''.join('      '+json.dumps(k,ensure_ascii=False)+':'+json.dumps(x,ensure_ascii=False)+',\n' for k,x in v.items())
    s=one(s,"      'pin.label':'ピン留め'",d(JA)+"      'pin.label':'ピン留め'")
    s=one(s,"      'pin.label':'Pin note'",d(EN)+"      'pin.label':'Pin note'")
    s=one(s,"'delete.title':'メモを削除しますか？','delete.description':'「{title}」を削除します。この操作は元に戻せません。'","'delete.title':'ゴミ箱に移動しますか？','delete.description':'「{title}」をゴミ箱に移動します。後から復元できます。'")
    s=one(s,"'delete.title':'Delete this note?','delete.description':'Delete “{title}”? This cannot be undone.'","'delete.title':'Move to trash?','delete.description':'Move “{title}” to trash? You can restore it later.'")
    # Existing delete description parser expects the old wording; retain extracted note name.
    s=s.replace('original.match(/^「([\\s\\S]*)」を削除します/)','original.match(/^「([\\s\\S]*)」を(?:削除します|ゴミ箱に移動します)/)')
    s=one(s,"const prefix = hasSearch ? 'nav.emptySearch' : list.dataset.tagId !== '0' ? 'tag.empty' : favoriteOnly ? 'favorite.empty' : 'nav.empty';","const prefix = hasSearch ? 'nav.emptySearch' : list.dataset.tagId !== '0' ? 'tag.empty' : list.dataset.folderId !== '0' ? 'chapter.folder' : favoriteOnly ? 'favorite.empty' : list.dataset.view === 'trash' ? 'chapter.trash' : list.dataset.view === 'archive' ? 'chapter.archive' : 'nav.empty';")
    s=one(s,'snapshot.dataset.tagId !== list.dataset.tagId ||','snapshot.dataset.tagId !== list.dataset.tagId || snapshot.dataset.folderId !== list.dataset.folderId || snapshot.dataset.view !== list.dataset.view ||')
    s=one(s,"if (busy || uncertain || list.dataset.tagBusy === 'true') return;","if (busy || uncertain || list.dataset.tagBusy === 'true' || list.dataset.chapterBusy === 'true' || list.dataset.chapterUncertain === 'true') return;")
    s=one(s,"snapshot.dataset.favoriteOnly !== list.dataset.favoriteOnly) throw new Error('list snapshot');","snapshot.dataset.favoriteOnly !== list.dataset.favoriteOnly || snapshot.dataset.folderId !== list.dataset.folderId || snapshot.dataset.view !== list.dataset.view) throw new Error('list snapshot');")
    s=s.replace("list.dataset.actionUncertain==='true') return;","list.dataset.actionUncertain==='true' || list.dataset.chapterBusy==='true' || list.dataset.chapterUncertain==='true') return;")
    s=s.replace("document.querySelectorAll('.unp-favorite-filter a')","document.querySelectorAll('.unp-favorite-filter a,.unp-view-nav a')")
    s=s.replace("'delete.confirm':'削除する'","'delete.confirm':'ゴミ箱に移動'").replace("'delete.confirm':'Delete'","'delete.confirm':'Move to trash'")
    s=s.replace("'editor.delete':'メモを削除'","'editor.delete':'ゴミ箱に移動'").replace("'editor.delete':'Delete note'","'editor.delete':'Move to trash'")
    # Translate newly imported option labels after folder mutation.
    return s.rstrip()+'\n\n'+read('chapter.js')

def patch_readme(s):
    s=one(s,'- SQLite によるメモの永続化','''- フォルダーの作成・名前変更・削除・移動、未分類の絞り込み
- アーカイブ・解除、ゴミ箱への移動・復元・個別完全削除・ゴミ箱を空にする
- 再利用できるメモテンプレートの作成・編集・削除・新規メモへの適用
- SQLite によるメモの永続化''')
    s=s.replace('・リッチテキスト編集・ゴミ箱は未実装','・リッチテキスト編集は未実装')
    s=s.replace('python3 migrations/003_add_tags.py\n```','python3 migrations/003_add_tags.py\npython3 migrations/004_complete_chapter10.py\n```')
    s=s.replace('003 は `tags`・`note_tags` とインデックスを作成します。','003 は `tags`・`note_tags` とインデックスを作成します。004 はフォルダー・アーカイブ・ゴミ箱・テンプレートを追加します。')
    s=s.replace('├── README.md\n','├── README.md\n├── chapter10-install.json         # 適用済みファイルの照合情報\n')
    s=s.replace('│   └── 003_add_tags.py','│   ├── 003_add_tags.py\n│   └── 004_complete_chapter10.py')
    s=s.replace('│   └── test_tags.py               # タグ CRUD・関連・絞り込み・回帰テスト','│   ├── test_tags.py               # タグ CRUD・関連・絞り込み・回帰テスト\n│   └── test_chapter10.py          # フォルダー・ライフサイクル・テンプレート')
    s=s.replace('# UI・検索・設定・ピン留め・お気に入り・タグ','# UI・設定・第10章の整理機能')
    s=one(s,'新しいメモは未固定・お気に入り未登録で作成されます。','''| `folder_id` | INTEGER NULL REFERENCES folders(id) ON DELETE SET NULL | 所属フォルダー・未分類はNULL |
| `is_archived` | INTEGER NOT NULL DEFAULT 0 | 1 = アーカイブ済み |
| `deleted_at` | TEXT NULL | NULL = ゴミ箱外、日時 = ゴミ箱内 |

新しいメモは未固定・お気に入り未登録で作成されます。''')
    # Insert before routes heading after tag docs.
    s=one(s,'## Flask ルーティング','''### `folders` / `note_templates` テーブル

- `folders`: `id` (PK), `name` (UNIQUE, 1〜60文字), `created_at`。フォルダーはフラットな構成で、1メモにつき最大1つ。削除は所属メモを未分類に戻すだけです。
- `note_templates`: `id` (PK), `name` (UNIQUE, 1〜60文字), `title` (1〜300文字), `content` (最大200,000文字), `created_at`, `updated_at`。すべてTEXT NOT NULL（id除く）。名前は前後空白を除去、大文字小文字を区別します。

通常メモは `deleted_at IS NULL AND is_archived=0`、アーカイブは `deleted_at IS NULL AND is_archived=1`、ゴミ箱は `deleted_at IS NOT NULL`。ゴミ箱からの復元はアーカイブ状態・タグ・フォルダー・お気に入り・ピンを維持します。完全削除時は関連付けをCASCADEで整理します。ゴミ箱の自動削除期限は設けていません。

## Flask ルーティング''')
    s=s.replace('| POST | `/notes/<note_id>/delete` | メモの削除 |','| POST | `/notes/<note_id>/delete` | ゴミ箱へ移動（302） |')
    s=one(s,'### 一覧のクエリパラメーター','''### 第10章の追加JSONルート

| メソッド | パス | フォーム入力・処理 |
| --- | --- | --- |
| GET | `/api/chapter10` | フォルダー・テンプレート一覧、任意 `note_id` の状態 |
| POST | `/folders/create` | `name`（201） |
| POST | `/folders/<folder_id>/update` | `name` |
| POST | `/folders/<folder_id>/delete` | フォルダー削除・所属メモを未分類に戻す |
| POST | `/notes/<note_id>/folder` | `folder_id`（0で未分類） |
| POST | `/notes/<note_id>/archive` | `is_archived=0/1` |
| POST | `/notes/<note_id>/restore` | ゴミ箱から復元 |
| POST | `/notes/<note_id>/purge` | ゴミ箱内のみ完全削除、`confirm=1` 必須 |
| POST | `/trash/empty` | ゴミ箱全体の完全削除、`confirm=1` 必須 |
| POST | `/templates/create` | `name`, `title`, `content`（201） |
| POST | `/templates/<template_id>/update` | `name`, `title`, `content` |
| POST | `/templates/<template_id>/delete` | テンプレートだけ削除 |
| POST | `/templates/<template_id>/use` | 新規メモを作成、任意 `folder_id`、`id` と `url` を返す |

JSONは `ok` と結果、失敗時は `error`。通常成功200、不正値400、対象なし404、重複409、DBエラー500。ゴミ箱内のメモは本文更新・ピン・お気に入り・タグ付与・フォルダー移動・アーカイブ操作を受け付けません。通常のメモ作成は任意の `folder_id` も受け取ります。テンプレートを適用しても既存メモは上書きしません。

### 一覧のクエリパラメーター''')
    s=one(s,'| `tag` | タグID。0・未指定・存在しないIDは全タグ |','''| `tag` | タグID。0・未指定・存在しないIDは全タグ |
| `folder` | 0 = 全フォルダー、-1 = 未分類、正のID = 特定フォルダー |
| `view` | `active`（既定）、`archive`、`trash` |''')
    s=s.replace('例：`/?favorite=1&q=Python&sort=title&tag=2`','例：`/?favorite=1&q=Python&sort=title&tag=2&folder=1&view=active`')
    s=one(s,'## テスト','''### 整理機能の操作

- 左側の状態切り替え（メモ・保管済み・ゴミ箱）とフォルダー、タグ、星、検索、並べ替えを組み合わせられます。
- フォルダーの管理から追加・名前変更・削除。編集欄上部のセレクトでメモを移動します。新規作成・テンプレート使用時に選択中のフォルダーを初期所属にできます。
- アーカイブと解除は編集欄上部から。従来の削除ボタンはゴミ箱への移動に変更しています。ゴミ箱は読み取り専用で復元・完全削除ができます。ゴミ箱を空にする操作は全フォルダー・全検索条件のゴミ箱内メモが対象です。
- テンプレート画面で名前・タイトル・本文を登録し、編集・削除・使用ができます。編集中のメモからのコピーは現在の入力内容を転記するだけで、本文を変更しません。
- タグ・フォルダー操作はエディターを差し替えず一覧を更新します。アーカイブ・復元・テンプレート使用等は画面遷移します。未保存・保存中・保存失敗の場合は先に保存を求めます。通常の検索やフィルター変更は既存の離脱警告を利用します。追加の管理操作にはJavaScriptが必要です。

## テスト''')
    s=s.replace('python3 -m unittest tests.test_tags -v\n```','python3 -m unittest tests.test_tags -v\npython3 -m unittest tests.test_chapter10 -v\n```')
    s=s.replace('両方ともテストごとに一時DBを作成します。','これらの unittest はテストごとに一時DBを作成します。')
    s=s.replace('個別モジュールで順番に実行してください。','第10章のテストは004の再実行、フォルダー、複合フィルター、アーカイブ、ゴミ箱、テンプレート、既存保存処理を確認します。個別モジュールで順番に実行してください。')
    s=s.replace('- [ ] フォルダー\n- [ ] アーカイブ・ゴミ箱\n- [ ] メモテンプレート','- [x] フォルダー（10-4）\n- [x] アーカイブ・ゴミ箱（10-5）\n- [x] メモテンプレート（10-6）')
    s=s.replace('- メモを削除すると DB から直接削除されます。現時点では復元機能はありません。','- ゴミ箱への移動は復元できます。完全削除・ゴミ箱を空にする操作は復元できません。定期的にDBバックアップを取得してください。')
    s=one(s,'<!-- UNP_TAGS_V1 -->','''<!-- UNP_TAGS_V1 -->
<!-- UNP_CHAPTER10_V1 -->''')
    s=s.replace('<!-- UNP_FAVORITES_V1 -->','- 2026-11-27 / 10-4〜10-6: フォルダー・アーカイブ・ゴミ箱・テンプレート、004マイグレーションと統合テスト。次の学習範囲は第11章（便利ツール）。\n\n<!-- UNP_FAVORITES_V1 -->')
    return s


def patch_legacy_test(s, pin=False):
    col='            is_pinned INTEGER NOT NULL DEFAULT 0' if pin else '            is_favorite INTEGER NOT NULL DEFAULT 0'
    new=col+',\n'+('            is_favorite INTEGER NOT NULL DEFAULT 0,\n' if pin else '')+'            folder_id INTEGER,\n            is_archived INTEGER NOT NULL DEFAULT 0,\n            deleted_at TEXT'
    s=one(s,col+'\n        )',new+'\n        )')
    return '# UNP_CHAPTER10_V1 — fixture schema updated; original assertions unchanged.\n'+s
