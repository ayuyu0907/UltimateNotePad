"""Add independent tool tables and a high-water mark; preserve existing IDs."""
import sqlite3
from pathlib import Path
from contextlib import closing

def migrate(path):
    path=Path(path)
    if not path.is_file(): raise FileNotFoundError(path)
    with closing(sqlite3.connect(path)) as c,c:
        c.execute('PRAGMA foreign_keys=ON')
        c.execute('BEGIN IMMEDIATE')
        if not {'id','deleted_at','folder_id','is_archived'} <= {r[1] for r in c.execute('PRAGMA table_info(notes)')}:
            raise RuntimeError('Migration 004 required')
        c.execute('CREATE TABLE IF NOT EXISTS note_id_sequence(singleton INTEGER PRIMARY KEY CHECK(singleton=1),last_id INTEGER NOT NULL)')
        c.execute('INSERT OR IGNORE INTO note_id_sequence VALUES(1,0)')
        c.execute('UPDATE note_id_sequence SET last_id=MAX(last_id,COALESCE((SELECT MAX(id) FROM notes),0)) WHERE singleton=1')
        c.execute('CREATE INDEX IF NOT EXISTS idx_notes_deleted_at ON notes(deleted_at)')
        c.execute('''CREATE TABLE IF NOT EXISTS calculator_history(id INTEGER PRIMARY KEY AUTOINCREMENT, expression TEXT NOT NULL, result TEXT NOT NULL, created_at TEXT NOT NULL)''')
        c.execute('''CREATE TABLE IF NOT EXISTS tasks(id INTEGER PRIMARY KEY AUTOINCREMENT,title TEXT NOT NULL,description TEXT NOT NULL DEFAULT '',due_date TEXT,completed INTEGER NOT NULL DEFAULT 0 CHECK(completed IN(0,1)),created_at TEXT NOT NULL,updated_at TEXT NOT NULL)''')
        c.execute('CREATE INDEX IF NOT EXISTS idx_tasks_due ON tasks(due_date,completed)')
        c.execute('''CREATE TABLE IF NOT EXISTS calendar_events(id INTEGER PRIMARY KEY AUTOINCREMENT,title TEXT NOT NULL,event_date TEXT NOT NULL,event_time TEXT,description TEXT NOT NULL DEFAULT '',created_at TEXT NOT NULL,updated_at TEXT NOT NULL)''')
        c.execute('CREATE INDEX IF NOT EXISTS idx_events_date ON calendar_events(event_date)')
        if c.execute('PRAGMA foreign_key_check').fetchone(): raise RuntimeError('Foreign key violation')

if __name__=='__main__':
    migrate(Path(__file__).resolve().parents[1]/'data'/'notes.db')
    print('Chapter 11 migration complete')
