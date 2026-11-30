"""Single source of truth for filtering, sorting and page boundaries."""
from contextlib import closing
import sqlite3
from .db import connect_db
ORDERS={'new':'updated_at DESC','old':'updated_at ASC','title':'title ASC'}
PAGE_SIZE=15

def criteria(keyword='',sort='new',favorite_only=False,tag_id=0,folder_id=0,view='active'):
    conditions=['(title LIKE ? OR content LIKE ?)']; params=[f'%{keyword}%']*2
    if view=='trash': conditions.append('deleted_at IS NOT NULL')
    elif view=='archive': conditions.append('deleted_at IS NULL AND is_archived=1')
    else: conditions.append('deleted_at IS NULL AND is_archived=0')
    if folder_id==-1: conditions.append('folder_id IS NULL')
    elif folder_id: conditions.append('folder_id=?'); params.append(folder_id)
    if favorite_only: conditions.append('is_favorite=1')
    if tag_id: conditions.append('EXISTS (SELECT 1 FROM note_tags WHERE note_id=notes.id AND tag_id=?)'); params.append(tag_id)
    return ' AND '.join(conditions),params,'is_pinned DESC, '+ORDERS.get(sort,ORDERS['new'])+', id DESC'

def load_notes(keyword='',sort='new',favorite_only=False,tag_id=0,folder_id=0,view='active'):
    where,params,order=criteria(keyword,sort,favorite_only,tag_id,folder_id,view)
    with closing(connect_db()) as c:
        c.row_factory=sqlite3.Row
        return [dict(r) for r in c.execute(f'SELECT * FROM notes WHERE {where} ORDER BY {order}',params)]

def page_notes(c, *, keyword='',sort='new',favorite_only=False,tag_id=0,folder_id=0,view='active',page=1,selected_id=None):
    where,params,order=criteria(keyword,sort,favorite_only,tag_id,folder_id,view)
    total=c.execute(f'SELECT COUNT(*) FROM notes WHERE {where}',params).fetchone()[0]
    if selected_id:
        row=c.execute(f'SELECT rn FROM (SELECT id, ROW_NUMBER() OVER (ORDER BY {order}) AS rn FROM notes WHERE {where}) WHERE id=?',(*params,selected_id)).fetchone()
        if row: page=(row[0]-1)//PAGE_SIZE+1
    pages=max(1,(total+PAGE_SIZE-1)//PAGE_SIZE); page=max(1,min(page,pages))
    rows=[dict(r) for r in c.execute(f'SELECT * FROM notes WHERE {where} ORDER BY {order} LIMIT ? OFFSET ?',(*params,PAGE_SIZE,(page-1)*PAGE_SIZE))]
    return rows,total,page,pages
