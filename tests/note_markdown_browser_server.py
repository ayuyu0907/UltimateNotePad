"""Run only as a local browser test fixture, not in production."""
import secrets
import tempfile
from pathlib import Path
from unp.core import app
app.secret_key = secrets.token_hex(32)
from app import app as fixture_app
from unp.accounts import create_user, initialize_private

if __name__=='__main__':
    with tempfile.TemporaryDirectory() as directory:
        root=Path(directory)
        fixture_app.config.update(UNP_DATA_DIR=root,SESSION_COOKIE_SECURE=False)
        initialize_private(root/'notes.db')
        create_user(root,'tester','test-password-123',owner=True)
        fixture_app.run(host='127.0.0.1',port=3001)
