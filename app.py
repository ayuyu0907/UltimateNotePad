"""Development entry point; legacy imports retained for course tests."""
import os
import threading
import time
from pathlib import Path
from unp.core import app
from unp.db import connect_db, purge_expired
from unp.query import load_notes
from unp.tags import load_note_tags, load_tags
from unp import auth, organize, notes, workspace, tools, mobile_api
from unp.accounts import connect_accounts,user_db
from contextlib import closing

@app.cli.command('cleanup-trash')
def cleanup_trash():
    print(f'Purged {cleanup_all()} expired notes')

def cleanup_all():
    total=0
    with closing(connect_accounts(app.config['UNP_DATA_DIR'])) as c:
        users=c.execute('SELECT id,legacy FROM users').fetchall()
    for user in users:total+=purge_expired(user_db(app.config['UNP_DATA_DIR'],user))
    return total

def retention_worker():
    def run():
        while True:
            try: cleanup_all()
            except Exception: app.logger.exception('Trash retention failed')
            time.sleep(3600)
    threading.Thread(target=run,daemon=True,name='unp-trash-retention').start()

if __name__=='__main__':
    retention_worker()
    app.run(host='127.0.0.1',port=3000,debug=False)
