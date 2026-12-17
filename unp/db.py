"""Connections, stable note IDs and trash retention (server-local legacy timestamps)."""
import sqlite3
import hashlib
import json
from pathlib import Path
from datetime import datetime, timedelta, timezone
from contextlib import closing
MAX_ID = 2**63 - 1

def current_path():
    from flask import has_request_context, g
    if has_request_context() and getattr(g,'note_db',None):return g.note_db
    return Path('data/notes.db')

def connect_db(path=None):
    path=Path(path) if path is not None else current_path()
    c = sqlite3.connect(path.resolve().as_uri()+'?mode=rw',uri=True,timeout=10)
    try:
        c.execute('PRAGMA foreign_keys=ON')
        return c
    except BaseException:
        c.close()
        raise

def valid_id(value):
    return isinstance(value,int) and not isinstance(value,bool) and 1 <= value <= MAX_ID

JST = timezone(timedelta(hours=9), 'JST')


def jst_today():
    return datetime.now(JST).date()


def _jst_text(value):
    # Existing SQLite timestamps have no zone. astimezone reads the host's
    # local offset at that date for naive input and respects explicit offsets.
    if not isinstance(value, str) or len(value) < 16:
        return value
    try:
        stamp = datetime.fromisoformat(value)
        return stamp.astimezone(JST).strftime('%Y-%m-%d %H:%M:%S')
    except (ValueError, OverflowError, OSError):
        return value


def public_times(value):
    """Project metadata to Japan time without changing revisions or stored values."""
    if isinstance(value, dict):
        return {k: _jst_text(v) if k in ('created_at', 'updated_at', 'deleted_at')
                else public_times(v) for k, v in value.items()}
    if isinstance(value, (tuple, list)):
        return [public_times(v) for v in value]
    return value


def now_text():
    return datetime.now().strftime('%Y-%m-%d %H:%M:%S')

def ensure_sequence(c):
    c.execute('CREATE TABLE IF NOT EXISTS note_id_sequence (singleton INTEGER PRIMARY KEY CHECK(singleton=1), last_id INTEGER NOT NULL)')
    c.execute('INSERT OR IGNORE INTO note_id_sequence VALUES (1,0)')
    c.execute('UPDATE note_id_sequence SET last_id=MAX(last_id, COALESCE((SELECT MAX(id) FROM notes),0)) WHERE singleton=1')

def next_note_id(c):
    # Call inside BEGIN IMMEDIATE; never reuse a purged highest ID.
    ensure_sequence(c)
    last=c.execute('SELECT last_id FROM note_id_sequence WHERE singleton=1').fetchone()[0]
    if last >= MAX_ID:
        raise sqlite3.IntegrityError('note id exhausted')
    c.execute('UPDATE note_id_sequence SET last_id=? WHERE singleton=1',(last+1,))
    return last+1

def purge_expired(path=None, now=None):
    path=current_path() if path is None else Path(path)
    if not path.is_file():
        return 0
    cutoff=((now or datetime.now())-timedelta(days=30)).strftime('%Y-%m-%d %H:%M:%S')
    with closing(connect_db(path)) as c:
        if 'deleted_at' not in {r[1] for r in c.execute('PRAGMA table_info(notes)')}:
            return 0
        if not c.execute('SELECT 1 FROM notes WHERE deleted_at IS NOT NULL AND datetime(deleted_at)<=datetime(?) LIMIT 1',(cutoff,)).fetchone():
            return 0
        with c:
            c.execute('BEGIN IMMEDIATE')
            ensure_sequence(c)
            return c.execute('DELETE FROM notes WHERE deleted_at IS NOT NULL AND datetime(deleted_at)<=datetime(?)',(cutoff,)).rowcount


def revision(row):
    return hashlib.sha256(json.dumps([row["title"],row["content"],row["updated_at"]],ensure_ascii=False,separators=(",",":")).encode()).hexdigest()
