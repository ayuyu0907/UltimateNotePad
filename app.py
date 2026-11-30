"""Development entry point; legacy imports retained for course tests."""
import os
import threading
import time
from pathlib import Path
from unp.core import app
from unp.db import connect_db, purge_expired
from unp.query import load_notes
from unp.tags import load_note_tags, load_tags
from unp import organize, notes, workspace, tools

@app.cli.command('cleanup-trash')
def cleanup_trash():
    print(f'Purged {purge_expired()} expired notes')

def retention_worker():
    path=Path('data/notes.db').resolve()
    def run():
        while True:
            try: purge_expired(path)
            except Exception: app.logger.exception('Trash retention failed')
            time.sleep(3600)
    threading.Thread(target=run,daemon=True,name='unp-trash-retention').start()

if __name__=='__main__':
    if os.environ.get('WERKZEUG_RUN_MAIN')=='true': retention_worker()
    app.run(host='127.0.0.1',port=3000,debug=True)
