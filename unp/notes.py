"""Note write routes, stable IDs, old form/redirect compatibility."""
import sqlite3
from contextlib import closing
from flask import request, jsonify, redirect, url_for, render_template
from .core import app
from .db import connect_db, public_times, now_text, valid_id, next_note_id, revision
from .query import load_notes
from .tags import load_tags, load_note_tags
from .organize import load_catalog, redirect_note

def ajax(): return request.path.startswith('/api/v1/') or request.headers.get('X-Requested-With')=='XMLHttpRequest'
def result(note_id,code=200,**extra):
    if ajax(): return jsonify(ok=True,success=True,note_id=note_id,id=note_id,**extra),code
    return redirect_note(note_id)

def error(status): return jsonify(ok=False,error={400:'invalid',404:'not_found',500:'database'}[status]),status

def fields():
    title=request.form.get('title','').strip(); content=request.form.get('content','')
    return (title,content) if title and len(title)<=300 and len(content)<=2000000 else None

@app.post('/api/v1/notes')
@app.post('/notes/create')
def create_note():
    values=fields(); folder=request.form.get('folder_id','0')
    if not values: return error(400)
    try: folder=int(folder)
    except ValueError: return error(400)
    if folder!=0 and not valid_id(folder): return error(400)
    try:
        with closing(connect_db()) as c,c:
            c.execute('BEGIN IMMEDIATE')
            if folder and not c.execute('SELECT 1 FROM folders WHERE id=?',(folder,)).fetchone(): return error(400)
            note_id=next_note_id(c); now=now_text()
            c.execute('INSERT INTO notes(id,title,content,created_at,updated_at,folder_id) VALUES (?,?,?,?,?,?)',(note_id,*values,now,now,folder or None))
        return result(note_id,201,revision=revision(dict(title=values[0],content=values[1],updated_at=now)),updated_at=now,title=values[0])
    except sqlite3.Error: app.logger.exception('Create note failed'); return error(500)

@app.post('/api/v1/notes/<int:note_id>')
@app.post('/notes/<int:note_id>/update')
def update_note(note_id):
    if not valid_id(note_id): return error(404)
    values=fields()
    if not values: return error(400)
    try:
        with closing(connect_db()) as c,c:
            c.row_factory=sqlite3.Row
            c.execute('BEGIN IMMEDIATE')
            old=c.execute('SELECT * FROM notes WHERE id=? AND deleted_at IS NULL',(note_id,)).fetchone()
            if old is None: return error(404)
            expected=request.form.get('if_revision')
            if request.path.startswith('/api/v1/') and not expected:return jsonify(ok=False,error='revision_required'),428
            if expected is not None and expected!=revision(old):
                if (old['title'],old['content'])==values:
                    return result(note_id,updated_at=old['updated_at'],title=old['title'],revision=revision(old),message='保存成功！')
                return jsonify(ok=False,error='conflict'),409
            now=now_text(); row=c.execute('UPDATE notes SET title=?,content=?,updated_at=? WHERE id=? AND deleted_at IS NULL',(*values,now,note_id))
            if not row.rowcount: return error(404)
        return result(note_id,updated_at=now,title=values[0],revision=revision(dict(title=values[0],content=values[1],updated_at=now)),message='保存成功！')
    except sqlite3.Error: app.logger.exception('Update note failed'); return error(500)

def write_note(note_id,sql,params=(),delete=False):
    if not valid_id(note_id): return error(404)
    try:
        with closing(connect_db()) as c,c:
            row=c.execute(sql,(*params,note_id))
            if not row.rowcount: return error(404)
        if delete and not ajax(): return redirect(url_for('index'))
        return result(note_id)
    except sqlite3.Error: app.logger.exception('Note write failed'); return error(500)

@app.post('/notes/<int:note_id>/delete')
def delete_note(note_id):
    return write_note(note_id,'UPDATE notes SET deleted_at=? WHERE id=? AND deleted_at IS NULL',(now_text(),),delete=True)

@app.post('/notes/<int:note_id>/favorite')
def set_favorite(note_id):
    value=request.form.get('is_favorite',type=int)
    if value not in (0,1): return error(400)
    return write_note(note_id,'UPDATE notes SET is_favorite=? WHERE id=? AND deleted_at IS NULL',(value,))

@app.post('/notes/<int:note_id>/pin')
def toggle_pin(note_id):
    value=request.form.get('is_pinned')
    if value is not None:
        if value not in ('0','1'):return error(400)
        return write_note(note_id,'UPDATE notes SET is_pinned=? WHERE id=? AND deleted_at IS NULL',(int(value),))
    return write_note(note_id,'UPDATE notes SET is_pinned=CASE WHEN is_pinned=1 THEN 0 ELSE 1 END WHERE id=? AND deleted_at IS NULL')

@app.get('/classic')
def classic_index():
    """Old write-capable UI is disabled because it cannot send CSRF tokens."""
    from .auth import test_bypass
    if not test_bypass():return redirect(url_for('index'))
    keyword=request.args.get('q',''); sort=request.args.get('sort','new'); favorite_only=request.args.get('favorite',type=int,default=0)==1
    tags=load_tags(); tag_id=request.args.get('tag',type=int,default=0); tag_id=tag_id if tag_id in {t['id'] for t in tags} else 0
    folders=load_catalog('folders'); names={f['id']:f['name'] for f in folders}; folder_id=request.args.get('folder',type=int,default=0); folder_id=folder_id if folder_id in {-1,0,*names} else 0
    view=request.args.get('view','active'); view=view if view in ('active','archive','trash') else 'active'
    notes=public_times(load_notes(keyword,sort,favorite_only,tag_id,folder_id,view)); assigned=load_note_tags(n['id'] for n in notes)
    for note in notes: note['tags']=assigned[note['id']]; note['folder_name']=names.get(note['folder_id'],'')
    selected=next((n for n in notes if n['id']==request.args.get('id',type=int)),notes[0] if notes else None)
    def classic_url_for(endpoint, **values):
        return url_for('classic_index' if endpoint=='index' else endpoint, **values)
    return render_template('index.html',url_for=classic_url_for,notes=notes,selected_note=selected,keyword=keyword,sort=sort,favorite_only=favorite_only,tag_id=tag_id,tags=tags,folders=folders,folder_id=folder_id,view=view)
