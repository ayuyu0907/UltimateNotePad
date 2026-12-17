"""Server-rendered initial view and paged workspace JSON (15 note bodies)."""
import sqlite3
from contextlib import closing
from flask import request, jsonify, render_template, g
from .core import app
from .db import connect_db, valid_id, purge_expired, revision, jst_today, public_times
from .query import page_notes, ORDERS
from .tags import tag_dict

def state():
    q=request.args.get('q','')[:500]
    sort=request.args.get('sort','new'); sort=sort if sort in ORDERS else 'new'
    favorite=request.args.get('favorite',default=0,type=int)==1
    tag=request.args.get('tag',default=0,type=int); folder=request.args.get('folder',default=0,type=int)
    view=request.args.get('view','active'); view=view if view in ('active','archive','trash') else 'active'
    selected=request.args.get('id',type=int); selected=selected if valid_id(selected) else None
    page=request.args.get('page',default=1,type=int)
    with closing(connect_db()) as c:
        c.row_factory=sqlite3.Row; c.execute('BEGIN')
        tags=[tag_dict(r) for r in c.execute('SELECT * FROM tags ORDER BY name COLLATE NOCASE,id')]
        folders=[dict(r) for r in c.execute('SELECT * FROM folders ORDER BY name COLLATE NOCASE,id')]
        templates=[dict(r) for r in c.execute('SELECT * FROM note_templates ORDER BY name COLLATE NOCASE,id')]
        tag=tag if tag in {t['id'] for t in tags} else 0
        folder=folder if folder in {-1,0,*[f['id'] for f in folders]} else 0
        notes,total,page,pages=page_notes(c,keyword=q,sort=sort,favorite_only=favorite,tag_id=tag,folder_id=folder,view=view,page=page,selected_id=selected)
        by_id={n['id']:n for n in notes}
        for i,n in enumerate(notes):
            n['number']=(page-1)*15+i+1; n['tags']=[]; n['revision']=revision(n)
        if by_id:
            sql='SELECT nt.note_id,t.* FROM note_tags nt JOIN tags t ON nt.tag_id=t.id WHERE nt.note_id IN ('+','.join('?' for _ in by_id)+') ORDER BY t.name COLLATE NOCASE,t.id'
            for r in c.execute(sql,list(by_id)):
                item=tag_dict(r); by_id[item.pop('note_id')]['tags'].append(item)
    selected=selected if selected in by_id else (notes[0]['id'] if notes else None)
    return dict(notes=notes,total=total,page=page,pages=pages,selected_id=selected,filters=dict(q=q,sort=sort,favorite=int(favorite),tag=tag,folder=folder,view=view),tags=tags,folders=folders,templates=templates)

@app.before_request
def retention():
    # Also handles an app that was stopped at the 30-day boundary.
    if request.endpoint not in ('static','login','logout'):
        purge_expired()

@app.get('/home')
@app.get('/home/')
@app.get('/')
def index():
    data=public_times(state())
    data['account_id']=getattr(g,'account',{}).get('id',0)
    return render_template('workspace.html', state=data, selected=next((n for n in data['notes'] if n['id']==data['selected_id']),None), account_name=getattr(g,'account',{}).get('username',''))

@app.get('/api/workspace')
def workspace_api():
    response=jsonify(ok=True,**state()); response.headers['Cache-Control']='no-store'; return response


@app.get('/api/home')
def home_api():
    """Small, authenticated dashboard; only metadata, never note bodies."""
    from datetime import date
    day = request.args.get('day', jst_today().isoformat())
    try:
        day = date.fromisoformat(day).isoformat()
    except (TypeError, ValueError):
        return jsonify(ok=False,error='invalid_date'),400
    with closing(connect_db()) as c:
        c.row_factory=sqlite3.Row
        c.execute('BEGIN')
        recent=[dict(r) for r in c.execute('SELECT id,title,updated_at,is_pinned FROM notes WHERE deleted_at IS NULL AND is_archived=0 ORDER BY updated_at DESC,id DESC LIMIT 5')]
        note_count=c.execute('SELECT COUNT(*) FROM notes WHERE deleted_at IS NULL AND is_archived=0').fetchone()[0]
        tasks=[dict(r) for r in c.execute('SELECT id,title,due_date FROM tasks WHERE completed=0 ORDER BY due_date IS NULL,due_date,id DESC LIMIT 5')]
        task_count=c.execute('SELECT COUNT(*) FROM tasks WHERE completed=0').fetchone()[0]
        # Preserve the legacy pending list, but do not use its five-item cap for today's agenda.
        today_tasks = [dict(row) for row in c.execute(
            'SELECT id,title,description,due_date,completed FROM tasks WHERE due_date=? ORDER BY id DESC',
            (day,),
        )]
        events=[dict(r) for r in c.execute('SELECT id,title,event_time FROM calendar_events WHERE event_date=? ORDER BY event_time,id LIMIT 5',(day,))]
    response=jsonify(ok=True,recent=recent,note_count=note_count,tasks=tasks,task_count=task_count,today_tasks=today_tasks,events=events,day=day)
    response.headers['Cache-Control']='no-store, private'
    return response
