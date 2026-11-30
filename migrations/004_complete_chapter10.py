"""Chapter 10 schema: additive, transactional and repeatable."""
from pathlib import Path
import sqlite3
from contextlib import closing


def migrate(db_path):
    db_path = Path(db_path)
    if not db_path.is_file():
        raise FileNotFoundError(db_path)
    with closing(sqlite3.connect(db_path)) as c:
        c.execute('PRAGMA foreign_keys = ON')
        with c:
            c.execute('BEGIN IMMEDIATE')
            columns = {row[1] for row in c.execute('PRAGMA table_info(notes)')}
            if not {'id','title','content','created_at','updated_at','is_pinned','is_favorite'} <= columns:
                raise RuntimeError('Run database.py and migrations 001–003 first')
            if not {'tags','note_tags'} <= {r[0] for r in c.execute("SELECT name FROM sqlite_master WHERE type='table'")}:
                raise RuntimeError('Run migration 003 first')
            c.execute('''CREATE TABLE IF NOT EXISTS folders (
                id INTEGER PRIMARY KEY, name TEXT NOT NULL UNIQUE,
                created_at TEXT NOT NULL)''')
            for name, spec in [
                ('folder_id', 'INTEGER REFERENCES folders(id) ON DELETE SET NULL'),
                ('is_archived','INTEGER NOT NULL DEFAULT 0 CHECK(is_archived IN (0,1))'),
                ('deleted_at','TEXT'),
            ]:
                if name not in columns:
                    c.execute(f'ALTER TABLE notes ADD COLUMN {name} {spec}')
            c.execute('''CREATE TABLE IF NOT EXISTS note_templates (
                id INTEGER PRIMARY KEY, name TEXT NOT NULL UNIQUE,
                title TEXT NOT NULL, content TEXT NOT NULL,
                created_at TEXT NOT NULL, updated_at TEXT NOT NULL)''')
            c.execute('CREATE INDEX IF NOT EXISTS idx_notes_folder ON notes(folder_id)')
            c.execute('CREATE INDEX IF NOT EXISTS idx_notes_visibility ON notes(is_archived, deleted_at)')
            if c.execute('PRAGMA foreign_key_check').fetchone():
                raise RuntimeError('Foreign key violation: migration rolled back')


if __name__ == '__main__':
    migrate(Path(__file__).resolve().parents[1] / 'data' / 'notes.db')
    print('Chapter 10 migration complete')
