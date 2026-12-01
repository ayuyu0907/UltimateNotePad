"""Home endpoint with authenticated, isolated SQLite databases."""
import unittest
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

    def test_invalid_day(self):
        self.login(self.owner,'owner','secret-owner-123')
        self.assertEqual(self.owner.get('/api/home?day=invalid').status_code,400)

if __name__=='__main__':unittest.main()
