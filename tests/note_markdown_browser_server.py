"""Run only as a local browser test fixture, not in production."""
import tempfile
from pathlib import Path
from app import app
from unp.accounts import create_user, initialize_private

if __name__=='__main__':
    with tempfile.TemporaryDirectory() as directory:
        root=Path(directory)
        app.config.update(UNP_DATA_DIR=root,SESSION_COOKIE_SECURE=False)
        initialize_private(root/'notes.db')
        create_user(root,'tester','test-password-123',owner=True)
        app.run(host='127.0.0.1',port=3001)
