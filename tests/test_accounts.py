"""Real Flask authentication and data isolation; temporary DBs only."""
import sqlite3,unittest,tempfile,os
from pathlib import Path
from contextlib import closing
from app import app
from unp.accounts import create_user,initialize_private,connect_accounts,verify,rate_allowed
class AccountTests(unittest.TestCase):
    def setUp(self):
        temp=tempfile.TemporaryDirectory();self.addCleanup(temp.cleanup);self.root=Path(temp.name)
        config={key:app.config.get(key) for key in ('UNP_DATA_DIR','TESTING','UNP_LEGACY_TESTS','SESSION_COOKIE_SECURE')}
        self.addCleanup(app.config.update,config);app.config.update(UNP_DATA_DIR=self.root,TESTING=True,UNP_LEGACY_TESTS=False,SESSION_COOKIE_SECURE=False)
        initialize_private(self.root/'notes.db')
        with closing(sqlite3.connect(self.root/'notes.db')) as c,c:c.execute("INSERT INTO notes(id,title,content,created_at,updated_at) VALUES(5,'Legacy','Owner data','2026-01-01','2026-01-01')")
        create_user(self.root,'owner','secret-owner-123',owner=True);create_user(self.root,'other','secret-other-123')
        self.owner=app.test_client();self.other=app.test_client()
    def token(self,client):
        with client.session_transaction() as sess:return sess['csrf']
    def login(self,client,name,pw):
        self.assertEqual(client.get('/login').status_code,200)
        r=client.post('/login',data={'username':name,'password':pw,'_csrf':self.token(client)})
        self.assertEqual(r.status_code,302,r.get_data(as_text=True));return r
    def post(self,c,path,data=None):return c.post(path,data=data or {},headers={'X-CSRF-Token':self.token(c),'X-Requested-With':'XMLHttpRequest'})
    def test_login_and_owner_data(self):
        self.assertEqual(self.owner.get('/').status_code,302);self.assertEqual(self.owner.get('/api/workspace').status_code,401)
        r=self.login(self.owner,'owner','secret-owner-123');self.assertIn('HttpOnly',r.headers['Set-Cookie']);self.assertIn('SameSite=Lax',r.headers['Set-Cookie'])
        state=self.owner.get('/api/workspace').json;self.assertEqual(state['notes'][0]['title'],'Legacy');self.assertIn('no-store',self.owner.get('/').headers['Cache-Control'])
    def test_other_user_isolated(self):
        self.login(self.owner,'owner','secret-owner-123');self.login(self.other,'other','secret-other-123')
        self.assertEqual(self.other.get('/api/workspace').json['total'],0)
        self.assertEqual(self.post(self.other,'/notes/5/update',{'title':'stolen'}).status_code,404)
        self.assertEqual(self.post(self.other,'/notes/create',{'title':'Private','content':'x'}).status_code,201)
        self.assertEqual(self.owner.get('/api/workspace').json['total'],1)
        self.post(self.other,'/api/tasks/create',{'title':'Private task'});self.assertEqual(self.owner.get('/api/tasks').json['items'],[])
        self.assertEqual(self.other.get('/api/account/export').json['data']['notes'][0]['title'],'Private')
    def test_csrf(self):
        self.assertEqual(self.owner.post('/login',data={'_csrf':'!'}).status_code,403)
        self.login(self.owner,'owner','secret-owner-123');self.assertEqual(self.owner.post('/notes/5/delete').status_code,403)
        self.assertEqual(self.owner.post('/notes/5/delete',headers={'X-CSRF-Token':'bad'}).status_code,403)
        self.assertEqual(self.owner.get('/api/workspace').json['total'],1)
    def test_logout_and_password(self):
        self.login(self.owner,'owner','secret-owner-123');self.login(self.other,'owner','secret-owner-123')
        self.assertEqual(self.post(self.owner,'/api/account/password',{'current':'bad','password':'new-password-123'}).status_code,400)
        self.assertEqual(self.post(self.owner,'/api/account/password',{'current':'secret-owner-123','password':'new-password-123'}).status_code,200)
        self.assertEqual(self.other.get('/api/account').status_code,401)
        self.login(self.owner,'owner','new-password-123')
        with self.owner.session_transaction() as old:stolen=dict(old)
        self.assertEqual(self.post(self.owner,'/account/logout').status_code,200);self.assertEqual(self.owner.get('/api/account').status_code,401)
        with self.other.session_transaction() as replay:replay.update(stolen)
        self.assertEqual(self.other.get('/api/account').status_code,401)
    def test_hash_and_rate_limit(self):
        with closing(connect_accounts(self.root)) as c:
            value=c.execute("SELECT password FROM users WHERE username='owner'").fetchone()[0];self.assertNotIn('secret-owner',value);self.assertTrue(verify('secret-owner-123',value));self.assertFalse(verify('other',value))
            self.assertTrue(rate_allowed(c,[('test',1)],now=100));self.assertFalse(rate_allowed(c,[('test',1)],now=101));self.assertTrue(rate_allowed(c,[('test',1)],now=1001))
        with self.assertRaises(ValueError):create_user(self.root,'another','secret-new-123',owner=True)
if __name__=='__main__':unittest.main()
