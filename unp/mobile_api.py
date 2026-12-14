"""Versioned, account-scoped API for connected clients. Existing session/CSRF boundary applies."""
from contextlib import closing
import sqlite3
from flask import jsonify, request
from .core import app
from .db import connect_db, valid_id, revision

@app.get('/api/v1/notes')
def list_notes_v1():
    page=max(1,min(request.args.get('page',1,type=int),1000000))
    with closing(connect_db()) as db:
        db.row_factory=sqlite3.Row
        db.execute('BEGIN')
        total=db.execute('SELECT COUNT(*) FROM notes WHERE deleted_at IS NULL AND is_archived=0').fetchone()[0]
        rows=db.execute('SELECT id,title,updated_at,is_pinned,is_favorite FROM notes WHERE deleted_at IS NULL AND is_archived=0 ORDER BY updated_at DESC,id DESC LIMIT 50 OFFSET ?',((page-1)*50,))
        return jsonify(ok=True,notes=[dict(r) for r in rows],page=page,total=total,has_more=page*50<total)

@app.get('/api/v1/notes/<int:note_id>')
def get_note_v1(note_id):
    if not valid_id(note_id):return jsonify(ok=False,error='not_found'),404
    with closing(connect_db()) as db:
        db.row_factory=sqlite3.Row
        row=db.execute('SELECT * FROM notes WHERE id=? AND deleted_at IS NULL',(note_id,)).fetchone()
        if row is None:return jsonify(ok=False,error='not_found'),404
        return jsonify(ok=True,note=dict(row),revision=revision(row))

# Common API: aliases of the existing validated, account-scoped handlers.
# Explicit allowlist; no arbitrary dispatch or database query duplication.
# app.py loads the original modules before mobile_api. Imports also support
# direct import in WSGI/test environments without changing authentication.
from . import auth, notes, organize, tags, tools, workspace  # noqa: F401

# (method, new path, existing endpoint). The original route names and URLs stay intact.
COMMON_ROUTES = (
    ('GET', '/workspace', 'workspace_api'),
    ('GET', '/home', 'home_api'),
    ('GET', '/catalog', 'chapter_state'),
    ('GET', '/tags', 'tag_state'),
    ('GET', '/account', 'account'),
    ('POST', '/account/password', 'change_password'),
    ('GET', '/account/export', 'export_data'),
    ('POST', '/notes/<int:note_id>/delete', 'delete_note'),
    ('POST', '/notes/<int:note_id>/favorite', 'set_favorite'),
    ('POST', '/notes/<int:note_id>/pin', 'toggle_pin'),
    ('POST', '/notes/<int:note_id>/folder', 'set_note_folder'),
    ('POST', '/notes/<int:note_id>/archive', 'set_archive'),
    ('POST', '/notes/<int:note_id>/restore', 'restore_note'),
    ('POST', '/notes/<int:note_id>/purge', 'purge_note'),
    ('POST', '/notes/<int:note_id>/tags/<int:tag_id>', 'set_note_tag'),
    ('POST', '/trash/empty', 'empty_trash'),
    ('POST', '/folders/create', 'create_folder'),
    ('POST', '/folders/<int:folder_id>/update', 'update_folder'),
    ('POST', '/folders/<int:folder_id>/delete', 'delete_folder'),
    ('POST', '/tags/create', 'create_tag'),
    ('POST', '/tags/<int:tag_id>/update', 'update_tag'),
    ('POST', '/tags/<int:tag_id>/delete', 'delete_tag'),
    ('POST', '/templates/create', 'create_template'),
    ('POST', '/templates/<int:template_id>/update', 'update_template'),
    ('POST', '/templates/<int:template_id>/delete', 'delete_template'),
    ('POST', '/templates/<int:template_id>/use', 'use_template'),
    ('GET', '/tasks', 'tasks'),
    ('POST', '/tasks/create', 'task_create'),
    ('POST', '/tasks/<int:item_id>/update', 'task_update'),
    ('POST', '/tasks/<int:item_id>/delete', 'task_delete'),
    ('POST', '/tasks/<int:item_id>/complete', 'task_complete'),
    ('GET', '/calendar', 'calendar'),
    ('POST', '/calendar/create', 'event_create'),
    ('POST', '/calendar/<int:item_id>/update', 'event_update'),
    ('POST', '/calendar/<int:item_id>/delete', 'event_delete'),
    ('POST', '/calculator', 'calculator'),
    ('GET', '/calculator/history', 'calculator_history'),
    ('POST', '/calculator/history/clear', 'clear_history'),
    ('GET', '/units', 'units'),
    ('POST', '/convert', 'conversion'),
)
for _method, _path, _endpoint in COMMON_ROUTES:
    app.add_url_rule('/api/v1' + _path, endpoint='common_v1_' + _endpoint,
                     view_func=app.view_functions[_endpoint], methods=[_method])

@app.get('/api/v1')
def common_api_info():
    return jsonify(ok=True, version=1, authentication='session-cookie', csrf=True,
                   resources=['session','logout','account','workspace','home','notes',
                              'catalog','tags','folders','templates','trash','tasks',
                              'calendar','calculator','units','convert'])
