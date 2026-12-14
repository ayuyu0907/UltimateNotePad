"""Common API v1 integration checks. All account/note DBs are temporary."""
import sqlite3
import tempfile
import unittest
from pathlib import Path
from unp.core import app as core_app
# Avoid creating a real workspace signing key if this isolated suite runs first.
if not core_app.secret_key:
    import secrets
    core_app.secret_key = secrets.token_hex(32)
from app import app
from unp.accounts import create_user, initialize_private
from unp.mobile_api import COMMON_ROUTES


class CommonAPITests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        root = Path(self.temp.name)
        keys = ('UNP_DATA_DIR', 'TESTING', 'UNP_LEGACY_TESTS', 'SESSION_COOKIE_SECURE')
        self.addCleanup(app.config.update, {k: app.config.get(k) for k in keys})
        app.config.update(UNP_DATA_DIR=root, TESTING=True, UNP_LEGACY_TESTS=False,
                          SESSION_COOKIE_SECURE=False)
        initialize_private(root / 'notes.db')
        create_user(root, 'owner', 'temporary-owner-123', owner=True)
        create_user(root, 'other', 'temporary-other-123')
        self.owner = app.test_client()
        self.other = app.test_client()

    def login(self, client, user):
        csrf = client.get('/api/v1/session').json['csrf_token']
        response = client.post('/api/v1/session', data={
            'username': user, 'password': f'temporary-{user}-123'},
            headers={'X-CSRF-Token': csrf})
        self.assertEqual(response.status_code, 200, response.get_data(as_text=True))
        return response.json['csrf_token']

    def post(self, client, csrf, path, data=None):
        return client.post('/api/v1' + path, data=data or {},
                           headers={'X-CSRF-Token': csrf})

    def test_alias_registration(self):
        for method, path, endpoint in COMMON_ROUTES:
            rule = next(r for r in app.url_map.iter_rules()
                        if r.rule == '/api/v1' + path and method in r.methods)
            self.assertIs(app.view_functions[rule.endpoint], app.view_functions[endpoint])

    def test_auth_csrf_and_revision(self):
        self.assertEqual(self.owner.get('/api/v1/notes').status_code, 401)
        self.assertEqual(self.owner.get('/api/v1/tasks').status_code, 401)
        csrf = self.login(self.owner, 'owner')
        self.assertEqual(self.owner.post('/api/v1/notes', data={'title':'blocked'}).status_code, 403)
        r = self.post(self.owner, csrf, '/notes', {'title':'Draft', 'content':'Initial'})
        self.assertEqual(r.status_code, 201, r.get_data(as_text=True))
        nid = r.json['id']; rev = r.json['revision']
        path = f'/notes/{nid}'
        self.assertEqual(self.owner.get('/api/v1' + path).json['note']['content'], 'Initial')
        self.assertEqual(self.post(self.owner, csrf, path, {'title':'Changed','content':'A'}).status_code, 428)
        r = self.post(self.owner, csrf, path, {'title':'Changed','content':'A','if_revision':rev})
        self.assertEqual(r.status_code, 200, r.get_data(as_text=True))
        self.assertEqual(self.post(self.owner, csrf, path, {'title':'Conflict','content':'B','if_revision':rev}).status_code, 409)
        self.assertEqual(self.owner.get('/api/v1' + path).json['note']['content'], 'A')
        self.login(self.other, 'other')
        self.assertEqual(self.other.get('/api/v1' + path).status_code, 404)
        self.assertEqual(self.other.get('/api/v1/notes').json['total'], 0)
        self.assertEqual(self.post(self.owner, csrf, '/logout').status_code, 200)
        self.assertEqual(self.owner.get('/api/v1/notes').status_code, 401)

    def test_task_calendar_and_legacy(self):
        csrf = self.login(self.owner, 'owner')
        self.login(self.other, 'other')
        r = self.post(self.owner, csrf, '/tasks/create', {'title':'Owner task'})
        self.assertEqual(r.status_code, 201, r.get_data(as_text=True))
        self.assertEqual(self.owner.get('/api/v1/tasks').json['items'][0]['title'], 'Owner task')
        self.assertEqual(self.owner.get('/api/tasks').json, self.owner.get('/api/v1/tasks').json)
        self.assertEqual(self.other.get('/api/v1/tasks').json['items'], [])
        r = self.post(self.owner, csrf, '/calendar/create', {'title':'Owner event', 'event_date':'2026-12-14'})
        self.assertEqual(r.status_code, 201, r.get_data(as_text=True))
        self.assertEqual(self.owner.get('/api/v1/calendar?month=2026-12').json['events'][0]['title'], 'Owner event')
        self.assertEqual(self.other.get('/api/v1/calendar?month=2026-12').json['events'], [])


if __name__ == '__main__':
    unittest.main()
