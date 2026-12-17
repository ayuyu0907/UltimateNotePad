"""Home endpoint with authenticated, isolated SQLite databases."""
import os
import sqlite3
import time
import unittest
from contextlib import closing
from unittest.mock import patch
from tests import test_accounts as fixtures

class HomeTests(unittest.TestCase):
    # Reuse temporary fixture methods without running the imported test suite twice.
    setUp = fixtures.AccountTests.setUp
    token = fixtures.AccountTests.token
    login = fixtures.AccountTests.login
    post = fixtures.AccountTests.post

    def test_auth_and_home_template(self):
        self.assertEqual(self.owner.get('/api/home').status_code,401)
        r=self.login(self.owner,'owner','secret-owner-123')
        self.assertTrue(r.headers['Location'].endswith('/'))
        r=self.owner.get('/')
        self.assertIn('id="home-screen"',r.get_data(as_text=True))
        self.assertIn('id="account-menu"',r.get_data(as_text=True))
        self.assertNotIn('id="account-dialog"',r.get_data(as_text=True))

    def test_overview_and_isolation(self):
        self.login(self.owner,'owner','secret-owner-123')
        self.login(self.other,'other','secret-other-123')
        self.post(self.owner,'/api/tasks/create',{'title':'Owner task','due_date':'2026-12-01'})
        self.post(self.owner,'/api/calendar/create',{'title':'Owner event','event_date':'2026-12-01','event_time':'12:00'})
        a=self.owner.get('/api/home?day=2026-12-01')
        self.assertEqual(a.status_code,200)
        self.assertIn('no-store',a.headers['Cache-Control'])
        self.assertEqual(a.json['note_count'],1)
        self.assertEqual(a.json['recent'][0]['title'],'Legacy')
        self.assertNotIn('content',a.json['recent'][0])
        self.assertEqual(a.json['tasks'][0]['title'],'Owner task')
        self.assertEqual(a.json['events'][0]['title'],'Owner event')
        b=self.other.get('/api/home?day=2026-12-01').json
        self.assertEqual((b['recent'],b['tasks'],b['events']),([],[],[]))

    def test_today_includes_completed_descriptions_and_stable_order(self):
        self.login(self.owner,'owner','secret-owner-123')
        self.login(self.other,'other','secret-other-123')
        day = '2026-12-17'
        url = '/api/home?day=' + day
        for due in ['', '2026-12-16', '2026-12-18']:
            self.post(self.owner, '/api/tasks/create', {'title':'not today','due_date':due})
        for i in range(7):
            result = self.post(self.owner, '/api/tasks/create', {
                'title':str(i), 'due_date':day, 'completed':i % 2, 'description':'準備するもの',
            })
        rows = self.owner.get(url).json['today_tasks']
        self.assertEqual([r['title'] for r in rows], list('6543210'))
        self.assertEqual(rows[0]['description'], '準備するもの')
        self.assertEqual(rows[1]['completed'], 1)
        self.assertEqual(self.other.get(url).json['today_tasks'], [])
        target = '/api/tasks/%d/complete' % result.json['id']
        for completed in (1, 0):
            self.assertEqual(self.post(self.owner,target,{'completed':completed}).status_code,200)
            rows[0]['completed'] = completed
            self.assertEqual(self.owner.get(url).json['today_tasks'],rows)

    @unittest.skipUnless(hasattr(time, "tzset"), "POSIX server timezone test")
    def test_japan_time_projection_and_raw_export(self):
        self.login(self.owner, 'owner', 'secret-owner-123')
        raw = "2026-12-31 16:30:00"
        with closing(sqlite3.connect(self.root / 'notes.db')) as db, db:
            db.execute("UPDATE notes SET updated_at=? WHERE id=5", (raw,))
        revisions = []
        try:
            for zone, expected in [('UTC', '2027-01-01 01:30:00'), ('Asia/Tokyo', raw)]:
                with self.subTest(zone=zone), patch.dict(os.environ, {'TZ': zone}):
                    time.tzset()
                    self.assertIn(expected, self.owner.get('/home').get_data(as_text=True))
                    self.assertEqual(self.owner.get('/api/home').json['recent'][0]['updated_at'], expected)
                    mobile = self.owner.get('/api/v1/notes/5').json
                    self.assertEqual(mobile['note']['updated_at'], expected)
                    revisions.append(mobile['revision'])
                    self.assertEqual(self.owner.get('/api/v1/account/export').json['data']['notes'][0]['updated_at'], raw)
        finally:
            time.tzset()
        self.assertEqual(len(set(revisions)), 1)

    def test_invalid_day(self):
        self.login(self.owner,'owner','secret-owner-123')
        self.assertEqual(self.owner.get('/api/home?day=invalid').status_code,400)

if __name__=='__main__':unittest.main()
