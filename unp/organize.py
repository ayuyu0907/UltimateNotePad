"""Folder, lifecycle and template routes (Chapter 10 contracts)."""
import sqlite3
from contextlib import closing
from flask import request,jsonify,url_for,redirect
from .core import app
from .db import connect_db, valid_id, now_text, MAX_ID, next_note_id, ensure_sequence

def load_catalog(table):
    if table not in ('folders', 'note_templates'):
        raise ValueError('Unknown catalog')
    with closing(connect_db()) as c:
        c.row_factory = sqlite3.Row
        return [dict(r) for r in c.execute(f'SELECT * FROM {table} ORDER BY name COLLATE NOCASE, id')]


def catalog_name():
    name = request.form.get('name', '').strip()
    return name if 1 <= len(name) <= 60 and not any(ord(x) < 32 or ord(x) == 127 for x in name) else None


def chapter_error(code, status):
    return jsonify(ok=False, error=code), status


def chapter_result(**values):
    return jsonify(ok=True, **values)


def catalog_write(sql, params, *, create=False):
    try:
        with closing(connect_db()) as c, c:
            if sql.startswith('DELETE FROM notes'):
                c.execute('BEGIN IMMEDIATE')
                ensure_sequence(c)
            cursor = c.execute(sql, params)
            if not create and cursor.rowcount == 0:
                return chapter_error('not_found', 404)
            new_id = cursor.lastrowid if create else None
        return (chapter_result(id=new_id), 201) if create else chapter_result()
    except sqlite3.IntegrityError:
        return chapter_error('duplicate', 409)
    except sqlite3.Error:
        app.logger.exception('Chapter 10 catalog write failed')
        return chapter_error('database', 500)


@app.post('/folders/create')
def create_folder():
    name = catalog_name()
    if name is None:
        return chapter_error('invalid', 400)
    return catalog_write('INSERT INTO folders(name, created_at) VALUES (?, ?)', (name, now_text()), create=True)


@app.post('/folders/<int:folder_id>/update')
def update_folder(folder_id):
    name = catalog_name()
    if not valid_id(folder_id):
        return chapter_error('not_found', 404)
    if name is None:
        return chapter_error('invalid', 400)
    return catalog_write('UPDATE folders SET name=? WHERE id=?', (name, folder_id))


@app.post('/folders/<int:folder_id>/delete')
def delete_folder(folder_id):
    if not valid_id(folder_id):
        return chapter_error('not_found', 404)
    # ON DELETE SET NULL preserves all notes, including archived and trashed.
    return catalog_write('DELETE FROM folders WHERE id=?', (folder_id,))


@app.post('/notes/<int:note_id>/folder')
def set_note_folder(note_id):
    folder_id = request.form.get('folder_id', type=int)
    if folder_id is None or folder_id < 0 or folder_id > MAX_ID:
        return chapter_error('invalid', 400)
    if not valid_id(note_id):
        return chapter_error('not_found', 404)
    try:
        with closing(connect_db()) as c, c:
            c.execute('BEGIN IMMEDIATE')
            if folder_id and not c.execute('SELECT 1 FROM folders WHERE id=?', (folder_id,)).fetchone():
                return chapter_error('not_found', 404)
            cursor = c.execute('UPDATE notes SET folder_id=? WHERE id=? AND deleted_at IS NULL', (folder_id or None, note_id))
            if not cursor.rowcount:
                return chapter_error('not_found', 404)
        return chapter_result(folder_id=folder_id)
    except sqlite3.Error:
        app.logger.exception('Folder move failed')
        return chapter_error('database', 500)


@app.post('/notes/<int:note_id>/archive')
def set_archive(note_id):
    value = request.form.get('is_archived', type=int)
    if value not in (0, 1):
        return chapter_error('invalid', 400)
    if not valid_id(note_id):
        return chapter_error('not_found', 404)
    return catalog_write('UPDATE notes SET is_archived=? WHERE id=? AND deleted_at IS NULL', (value, note_id))


@app.post('/notes/<int:note_id>/restore')
def restore_note(note_id):
    if not valid_id(note_id):
        return chapter_error('not_found', 404)
    return catalog_write('UPDATE notes SET deleted_at=NULL WHERE id=? AND deleted_at IS NOT NULL', (note_id,))


@app.post('/notes/<int:note_id>/purge')
def purge_note(note_id):
    if request.form.get('confirm') != '1':
        return chapter_error('invalid', 400)
    if not valid_id(note_id):
        return chapter_error('not_found', 404)
    return catalog_write('DELETE FROM notes WHERE id=? AND deleted_at IS NOT NULL', (note_id,))


@app.post('/trash/empty')
def empty_trash():
    if request.form.get('confirm') != '1':
        return chapter_error('invalid', 400)
    try:
        with closing(connect_db()) as c, c:
            c.execute('BEGIN IMMEDIATE')
            ensure_sequence(c)
            count = c.execute('DELETE FROM notes WHERE deleted_at IS NOT NULL').rowcount
        return chapter_result(deleted=count)
    except sqlite3.Error:
        app.logger.exception('Empty trash failed')
        return chapter_error('database', 500)


def template_fields():
    name = catalog_name()
    title = request.form.get('title', '').strip()
    content = request.form.get('content', '')
    if name is None or not 1 <= len(title) <= 300 or len(content) > 200000:
        return None
    return name, title, content


@app.post('/templates/create')
def create_template():
    fields = template_fields()
    if fields is None:
        return chapter_error('invalid', 400)
    now = now_text()
    return catalog_write('INSERT INTO note_templates(name,title,content,created_at,updated_at) VALUES (?,?,?,?,?)', (*fields, now, now), create=True)


@app.post('/templates/<int:template_id>/update')
def update_template(template_id):
    fields = template_fields()
    if not valid_id(template_id):
        return chapter_error('not_found', 404)
    if fields is None:
        return chapter_error('invalid', 400)
    return catalog_write('UPDATE note_templates SET name=?,title=?,content=?,updated_at=? WHERE id=?', (*fields, now_text(), template_id))


@app.post('/templates/<int:template_id>/delete')
def delete_template(template_id):
    if not valid_id(template_id):
        return chapter_error('not_found', 404)
    return catalog_write('DELETE FROM note_templates WHERE id=?', (template_id,))


@app.post('/templates/<int:template_id>/use')
def use_template(template_id):
    if not valid_id(template_id):
        return chapter_error('not_found', 404)
    folder_id = request.form.get('folder_id', default=0, type=int)
    if not 0 <= folder_id <= MAX_ID:
        return chapter_error('invalid', 400)
    try:
        with closing(connect_db()) as c, c:
            c.execute('BEGIN IMMEDIATE')
            template = c.execute('SELECT title,content FROM note_templates WHERE id=?', (template_id,)).fetchone()
            if not template or (folder_id and not c.execute('SELECT 1 FROM folders WHERE id=?', (folder_id,)).fetchone()):
                return chapter_error('not_found', 404)
            now = now_text()
            note_id = next_note_id(c)
            c.execute('INSERT INTO notes(id,title,content,created_at,updated_at,folder_id) VALUES (?,?,?,?,?,?)', (note_id,*template,now,now,folder_id or None))
        return chapter_result(id=note_id, url=url_for('index', id=note_id))
    except sqlite3.Error:
        app.logger.exception('Use template failed')
        return chapter_error('database', 500)


@app.get('/api/chapter10')
def chapter_state():
    note_id = request.args.get('note_id', default=0, type=int)
    note = None
    if valid_id(note_id):
        with closing(connect_db()) as c:
            c.row_factory = sqlite3.Row
            row = c.execute('SELECT id, folder_id, is_archived, deleted_at FROM notes WHERE id=?', (note_id,)).fetchone()
            note = dict(row) if row else None
    return chapter_result(folders=load_catalog('folders'), templates=load_catalog('note_templates'), note=note)




def redirect_note(note_id):
    with closing(connect_db()) as c:
        row=c.execute("SELECT is_archived FROM notes WHERE id=?",(note_id,)).fetchone()
    return redirect(url_for("index",id=note_id,view="archive" if row and row[0] else "active"))
