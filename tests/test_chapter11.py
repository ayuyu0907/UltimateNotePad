"""Isolated regression tests. Never open the user's data/notes.db."""
import os
import runpy
import sqlite3
import unittest
from contextlib import closing
from datetime import datetime, timedelta
from pathlib import Path
from tempfile import TemporaryDirectory
from app import app, connect_db
from unp.db import purge_expired
from unp.tools import calculate, convert
ROOT=Path(__file__).resolve().parents[1]


class Chapter11Tests(unittest.TestCase):
    def setUp(self):
        tmp=TemporaryDirectory(); self.addCleanup(tmp.cleanup); self.addCleanup(os.chdir,Path.cwd()); os.chdir(tmp.name)
        Path('data').mkdir(); Path('migrations').mkdir()
        with closing(sqlite3.connect('data/notes.db')) as c,c:
            c.execute('CREATE TABLE notes(id INTEGER PRIMARY KEY,title TEXT NOT NULL,content TEXT NOT NULL,created_at TEXT NOT NULL,updated_at TEXT NOT NULL,is_pinned INTEGER NOT NULL DEFAULT 0,is_favorite INTEGER NOT NULL DEFAULT 0)')
        import shutil
        for name in ('003_add_tags.py','004_complete_chapter10.py','005_chapter11.py'):
            shutil.copyfile(ROOT/'migrations'/name,Path('migrations')/name)
            runpy.run_path(str(Path('migrations',name).resolve()),run_name='__main__')
        self.client=app.test_client()
    def post(self,path,data=None,status=200):
        r=self.client.post(path,data=data or {},headers={'X-Requested-With':'XMLHttpRequest'})
        self.assertEqual(r.status_code,status,r.get_data(as_text=True));return r.json
    def get(self,path):
        r=self.client.get(path);self.assertEqual(r.status_code,200,r.get_data(as_text=True));return r.json
    def create(self,title='Test'):
        return self.post('/notes/create',{'title':title,'content':'Body '+title},201)['id']
    def test_paging_and_contiguous_display(self):
        with closing(connect_db()) as c,c:
            c.executemany('INSERT INTO notes(id,title,content,created_at,updated_at) VALUES (?,?,?,?,?)',[(i*2+1,f'Test {i}',f'Body {i}','2026-01-01','2026-01-01') for i in range(32)])
        one=self.get('/api/workspace');self.assertEqual((one['total'],one['pages'],len(one['notes'])),(32,3,15));self.assertEqual([n['number'] for n in one['notes']],list(range(1,16)))
        two=self.get('/api/workspace?page=2');self.assertEqual([n['number'] for n in two['notes']],list(range(16,31)));self.assertFalse({n['id'] for n in one['notes']} & {n['id'] for n in two['notes']})
        last=self.get('/api/workspace?id=1');self.assertEqual(last['page'],3);self.assertEqual(last['selected_id'],1);self.assertEqual(len(last['notes']),2)
    def test_filter_pagination(self):
        for x in ['Python','Flask','SQLite']: self.create(x)
        r=self.get('/api/workspace?q=Python');self.assertEqual(r['total'],1);self.assertEqual(r['notes'][0]['title'],'Python')
    def test_stable_id_after_purge(self):
        first=self.create();second=self.create();self.assertEqual(second,first+1);self.post(f'/notes/{second}/delete');self.post(f'/notes/{second}/purge',{'confirm':1});self.assertEqual(self.create(),second+1)
    def test_revision_and_retry(self):
        n=self.create();rev=self.get(f'/api/workspace?id={n}')['notes'][0]['revision'];data={'title':'New','content':'x','if_revision':rev}
        r=self.post(f'/notes/{n}/update',data);self.assertNotEqual(r['revision'],rev);self.assertEqual(self.post(f'/notes/{n}/update',data)['revision'],r['revision']);self.post(f'/notes/{n}/update',{'title':'Stale','content':'y','if_revision':rev},409)
    def test_retention_boundary_and_cascade(self):
        ids=[self.create(str(i)) for i in range(4)];tag=self.post('/tags/create',{'name':'Test'},201)['id'];self.post(f'/notes/{ids[0]}/tags/{tag}',{'assigned':1})
        now=datetime(2026,11,30,10,0);stamp=lambda d:d.strftime('%Y-%m-%d %H:%M:%S')
        with closing(connect_db()) as c,c:
            for i,delta in zip(ids[:3],[timedelta(days=30),timedelta(days=29,seconds=86399),timedelta(days=31)]): c.execute('UPDATE notes SET deleted_at=? WHERE id=?',(stamp(now-delta),i))
        self.assertEqual(purge_expired(now=now),2)
        with closing(connect_db()) as c:
            self.assertEqual([r[0] for r in c.execute('SELECT id FROM notes ORDER BY id')],[ids[1],ids[3]]);self.assertEqual(c.execute('SELECT COUNT(*) FROM note_tags').fetchone()[0],0);self.assertEqual(c.execute('PRAGMA foreign_key_check').fetchall(),[])
    def test_restore_before_expiry(self):
        n=self.create();self.post(f'/notes/{n}/archive',{'is_archived':1});self.post(f'/notes/{n}/delete');self.assertEqual(self.get('/api/workspace?view=trash')['total'],1);self.post(f'/notes/{n}/restore');self.assertEqual(self.get('/api/workspace?view=archive')['total'],1)
    def test_auto_cleanup_on_request(self):
        n=self.create()
        with closing(connect_db()) as c,c: c.execute('UPDATE notes SET deleted_at=? WHERE id=?',((datetime.now()-timedelta(days=31)).strftime('%Y-%m-%d %H:%M:%S'),n))
        self.assertEqual(self.get('/api/workspace?view=trash')['total'],0)
        self.post(f'/notes/{n}/restore',status=404)
    def test_calculator_precision_history(self):
        self.assertEqual(calculate('0.1','+','0.2'),'0.3');self.assertEqual(self.post('/api/calculator',{'left':'8','operator':'/','right':'2'})['result'],'4');self.assertEqual(len(self.get('/api/calculator/history')['items']),1);self.post('/api/calculator/history/clear');self.assertEqual(self.get('/api/calculator/history')['items'],[])
    def test_calculator_validation(self):
        for left,op,right in [('1','/','0'),('nan','+','1'),('1','**','2'),('1e999','+','1'),('__import__("os")','+','1')]:
            with self.subTest(left=left,op=op,right=right):self.post('/api/calculator',{'left':left,'operator':op,'right':right},400)
    def test_units(self):
        self.assertEqual(convert('1','length','km','m'),'1000');self.assertEqual(convert('32','temperature','°F','°C'),'0');self.assertEqual(convert('1','data','KiB','B'),'1024');self.post('/api/convert',{'value':'-1','category':'temperature','source':'K','target':'°C'},400)
    def test_task_crud(self):
        n=self.post('/api/tasks/create',{'title':'Homework','due_date':'2026-12-19'},201)['id'];self.post(f'/api/tasks/{n}/complete',{'completed':1});self.assertEqual(self.get('/api/tasks')['items'][0]['completed'],1);self.post(f'/api/tasks/{n}/update',{'title':'Exam','completed':0});self.assertEqual(self.get('/api/tasks')['items'][0]['title'],'Exam');self.post(f'/api/tasks/{n}/delete');self.assertEqual(self.get('/api/tasks')['items'],[])
    def test_task_validation(self):
        self.post('/api/tasks/create',{'title':'x','due_date':'2026-02-30'},400);self.post('/api/tasks/create',{'title':''},400);self.post('/api/tasks/999/complete',{'completed':1},404)
    def test_calendar_and_tasks(self):
        event=self.post('/api/calendar/create',{'title':'Exam','event_date':'2026-12-19','event_time':'12:45'},201)['id'];self.post('/api/tasks/create',{'title':'Study','due_date':'2026-12-19'},201)
        r=self.get('/api/calendar?month=2026-12');self.assertEqual(len(r['events']),1);self.assertEqual(len(r['tasks']),1);self.post(f'/api/calendar/{event}/update',{'title':'Changed','event_date':'2027-01-01'});self.assertEqual(self.get('/api/calendar?month=2026-12')['events'],[]);self.post(f'/api/calendar/{event}/delete');self.assertEqual(self.get('/api/calendar?month=2027-01')['events'],[])
    def test_bad_calendar(self):
        self.post('/api/calendar/create',{'title':'Bad','event_date':'2026-02-29'},400);self.post('/api/calendar/create',{'title':'Bad','event_date':'2026-12-01','event_time':'25:00'},400);self.assertEqual(self.client.get('/api/calendar?month=2026-13').status_code,400)
    def test_template_id_and_migration_repeat(self):
        n=self.create('Before');template=self.post('/templates/create',{'name':'Plan','title':'Plan','content':'Body'},201)['id'];new=self.post(f'/templates/{template}/use')['id'];self.assertEqual(new,n+1);runpy.run_path(str(Path('migrations/005_chapter11.py').resolve()),run_name='__main__');self.assertEqual(self.get('/api/workspace')['total'],2)
    def test_html_escape_and_initial_batch(self):
        self.create('<script>alert(1)</script>');r=self.client.get('/');s=r.get_data(as_text=True);self.assertEqual(r.status_code,200);self.assertIn('&lt;script&gt;',s);self.assertNotIn('<script>alert(1)</script>',s);self.assertIn('workspace-state',s);self.assertIn('images/banner.webp',s)

if __name__=='__main__': unittest.main()
