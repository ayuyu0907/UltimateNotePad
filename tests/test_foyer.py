"""Login template and dashboard API contract. Disposable databases only."""
import tempfile
import unittest
from pathlib import Path
from app import app
from tests import test_accounts as accounts


class FoyerTests(unittest.TestCase):
    setUp = accounts.AccountTests.setUp
    token = accounts.AccountTests.token
    login = accounts.AccountTests.login

    def test_setup(self):
        with tempfile.TemporaryDirectory() as folder:
            app.config['UNP_DATA_DIR'] = Path(folder)
            html = app.test_client().get('/login').get_data(as_text=True)
            self.assertIn('create-owner USERNAME', html)
            self.assertNotIn('name="password"', html)
            self.assertIn('id="dial"', html)

    def test_login_panel(self):
        html = self.owner.get('/login').get_data(as_text=True)
        for value in ('name="_csrf"', 'method="post"', 'action="/login"', 'id="time"',
                      'workspace/auth/login.js', 'workspace/auth/login.css'):
            self.assertIn(value, html)
        self.assertNotIn('novalidate', html)
        self.assertNotIn('new-password', html)

    def test_empty_tasks_contract(self):
        self.login(self.owner, 'owner', 'secret-owner-123')
        for path in ('/api/home','/api/v1/home'):
            self.assertEqual(self.owner.get(path).json['today_tasks'], [])
