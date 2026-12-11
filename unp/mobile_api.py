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
