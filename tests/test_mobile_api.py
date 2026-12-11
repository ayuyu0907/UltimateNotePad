import unittest
from tests import test_accounts as fixtures

class MobileApiTests(unittest.TestCase):
    setUp=fixtures.AccountTests.setUp
    token=fixtures.AccountTests.token
    def test_session_and_revision(self):
        c=self.owner
        self.assertEqual(c.get('/api/v1/notes').status_code,401)
        token=c.get('/api/v1/session').json['csrf_token']
        r=c.post('/api/v1/session',data={'username':'owner','password':'secret-owner-123','_csrf':token})
        self.assertEqual(r.status_code,200)
        token=r.json['csrf_token']
        h={'X-CSRF-Token':token}
        self.assertEqual(c.get('/api/v1/notes').json['total'],1)
        n=c.get('/api/v1/notes/5').json
        self.assertEqual(c.post('/api/v1/notes/5',data={'title':'x'},headers=h).status_code,428)
        body={'title':'Markdown','content':'# 見出し\n**太文字**','if_revision':n['revision']}
        self.assertEqual(c.post('/api/v1/notes/5',data=body).status_code,403)
        self.assertEqual(c.post('/api/v1/notes/5',data=body,headers=h).status_code,200)
        self.assertEqual(c.get('/api/v1/notes/5').json['note']['content'],body['content'])
        body['content']='stale edit'
        self.assertEqual(c.post('/api/v1/notes/5',data=body,headers=h).status_code,409)
        self.assertEqual(c.post('/api/v1/notes',data={'title':'new','content':'text'},headers=h).status_code,201)
        self.assertEqual(c.post('/api/v1/logout',headers=h).status_code,200)
        self.assertEqual(c.get('/api/v1/notes').status_code,401)
    def test_isolation(self):
        c=self.other
        t=c.get('/api/v1/session').json['csrf_token']
        c.post('/api/v1/session',data={'username':'other','password':'secret-other-123','_csrf':t})
        self.assertEqual(c.get('/api/v1/notes').json['total'],0)
        self.assertEqual(c.get('/api/v1/notes/5').status_code,404)

if __name__=='__main__':unittest.main()
