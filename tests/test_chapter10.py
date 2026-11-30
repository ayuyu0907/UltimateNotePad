"""Full-stack server tests on an isolated SQLite database. Run via unittest."""
import unittest
from tempfile import TemporaryDirectory
from pathlib import Path
from contextlib import closing
import os, sqlite3, runpy, shutil
from html.parser import HTMLParser
from app import app, load_notes, connect_db

ROOT=Path(__file__).resolve().parents[1]

class Rows(HTMLParser):
    def __init__(self):super().__init__();self.ids=[]
    def handle_starttag(self,tag,attrs):
        attrs=dict(attrs)
        if 'unp-note-row' in attrs.get('class','').split():self.ids.append(int(attrs['data-unp-note-id']))

class Chapter10Tests(unittest.TestCase):
    def setUp(self):
        temp=TemporaryDirectory();self.addCleanup(temp.cleanup);self.addCleanup(os.chdir,Path.cwd());os.chdir(temp.name)
        Path('data').mkdir();Path('migrations').mkdir()
        with closing(sqlite3.connect('data/notes.db')) as c,c:
            c.execute('''CREATE TABLE notes(id INTEGER PRIMARY KEY,title TEXT NOT NULL,content TEXT NOT NULL,created_at TEXT NOT NULL,updated_at TEXT NOT NULL,is_pinned INTEGER NOT NULL DEFAULT 0,is_favorite INTEGER NOT NULL DEFAULT 0)''')
            c.executemany('INSERT INTO notes VALUES(?,?,?,?,?,?,?)',[(1,'Python','body A','2026-11-20','2026-11-20',0,0),(2,'Flask','body B','2026-11-21','2026-11-21',1,1),(3,'SQLite','body C','2026-11-22','2026-11-22',0,1)])
        for name in ('003_add_tags.py','004_complete_chapter10.py'):
            shutil.copyfile(ROOT/'migrations'/name,Path('migrations')/name)
            runpy.run_path(str(Path('migrations',name).resolve()),run_name='__main__')
        self.client=app.test_client()
        self.folder=self.post('/folders/create',{'name':'Work'},201)['id']
        self.tag=self.post('/tags/create',{'name':'Study'},201)['id']
        self.post(f'/notes/2/tags/{self.tag}',{'assigned':1})
    def post(self,url,data=None,status=200):
        r=self.client.post(url,data=data or {});self.assertEqual(r.status_code,status,r.get_data(as_text=True));return r.json
    def ids(self,**kwargs):return [n['id'] for n in load_notes(**kwargs)]
    def row(self,id):
        with closing(connect_db()) as c:
            c.row_factory=sqlite3.Row;row=c.execute('SELECT * FROM notes WHERE id=?',(id,)).fetchone();return dict(row) if row else None
    def rows(self,**params):
        response=self.client.get('/',query_string=params);self.assertEqual(response.status_code,200);p=Rows();p.feed(response.get_data(as_text=True));return p.ids
    def test_migration_repeat_preserves_rows(self):
        before=self.row(1);runpy.run_path(str(Path('migrations/004_complete_chapter10.py').resolve()),run_name='__main__');self.assertEqual(before,self.row(1));self.assertEqual(len(self.ids()),3)
    def test_folder_crud_and_validation(self):
        self.post('/folders/create',{'name':'Work'},409);self.post('/folders/create',{'name':' '},400)
        self.post(f'/folders/{self.folder}/update',{'name':'New'});self.post('/folders/999/update',{'name':'X'},404)
        self.assertEqual(self.client.get('/api/chapter10').json['folders'][0]['name'],'New')
    def test_folder_move_and_combined_filter(self):
        before=self.row(2);self.post('/notes/2/folder',{'folder_id':self.folder});self.post('/notes/2/folder',{'folder_id':self.folder})
        self.assertEqual(self.ids(folder_id=self.folder,tag_id=self.tag,favorite_only=True,keyword='Flask'),[2]);self.assertEqual(self.ids(folder_id=-1),[3,1]);self.assertEqual(self.rows(folder=self.folder,tag=self.tag,favorite=1,q='Flask'),[2]);self.assertEqual(self.row(2)['updated_at'],before['updated_at'])
        self.post('/notes/2/folder',{'folder_id':0});self.assertIsNone(self.row(2)['folder_id'])
    def test_folder_delete_preserves_notes(self):
        self.post('/notes/1/folder',{'folder_id':self.folder});self.post('/notes/2/folder',{'folder_id':self.folder});self.post('/notes/2/delete',status=302)
        self.post(f'/folders/{self.folder}/delete');self.assertIsNone(self.row(1)['folder_id']);self.assertIsNone(self.row(2)['folder_id']);self.assertIsNotNone(self.row(2)['deleted_at']);self.assertEqual(self.rows(folder=self.folder),[3,1])
    def test_archive_round_trip_and_metadata(self):
        old=self.row(2);self.post('/notes/2/archive',{'is_archived':1});self.assertEqual(self.ids(),[3,1]);self.assertEqual(self.rows(view='archive'),[2]);self.post('/notes/2/archive',{'is_archived':0});self.assertEqual(self.row(2),old)
    def test_archived_pin_and_favorite_redirect(self):
        self.post('/notes/2/archive',{'is_archived':1});r=self.client.post('/notes/2/pin');self.assertEqual(r.status_code,302);self.assertIn('view=archive',r.headers['Location']);r=self.client.post('/notes/2/favorite',data={'is_favorite':0});self.assertEqual(r.status_code,302);self.assertIn('view=archive',r.headers['Location'])
    def test_trash_restore_original_state(self):
        self.post('/notes/2/archive',{'is_archived':1});self.post('/notes/2/folder',{'folder_id':self.folder});old=self.row(2);self.post('/notes/2/delete',status=302)
        self.assertEqual(self.ids(view='trash'),[2]);self.assertEqual(self.ids(view='archive'),[]);self.assertEqual(self.client.get('/api/tags?note_id=2').json['assigned'],[self.tag]);self.post('/notes/2/restore');self.assertEqual(self.row(2),old)
    def test_trash_readonly_and_purge_guard(self):
        self.post('/notes/1/purge',{'confirm':'1'},404);self.post('/notes/1/delete',status=302)
        for url,data in [('/notes/1/update',{'title':'Changed'}),('/notes/1/pin',{}),('/notes/1/favorite',{'is_favorite':1}),('/notes/1/archive',{'is_archived':1}),('/notes/1/folder',{'folder_id':self.folder}),(f'/notes/1/tags/{self.tag}',{'assigned':1})]:
            with self.subTest(url=url):self.post(url,data,404)
        html=self.client.get('/?view=trash&id=1').get_data(as_text=True);self.assertNotIn('class="note-edit-form"',html);self.assertIn('data-chapter-action="restore"',html);self.post('/notes/1/purge',{},400);self.post('/notes/1/purge',{'confirm':'1'});self.assertIsNone(self.row(1))
    def test_empty_trash_only_and_cascade(self):
        self.post('/notes/2/delete',status=302);self.post('/trash/empty',{},400);self.assertEqual(self.post('/trash/empty',{'confirm':'1'})['deleted'],1);self.assertEqual(self.ids(),[3,1]);self.assertEqual(self.client.get('/api/tags?note_id=2').json['assigned'],[])
        with closing(connect_db()) as c:self.assertEqual(c.execute('PRAGMA foreign_key_check').fetchall(),[])
    def test_template_create_update_use_delete(self):
        id=self.post('/templates/create',{'name':'Meeting','title':'Agenda','content':'- item'},201)['id'];self.post(f'/templates/{id}/update',{'name':'Meeting','title':'Agenda 2','content':'hello'})
        new=self.post(f'/templates/{id}/use',{'folder_id':self.folder})['id'];other=self.post(f'/templates/{id}/use')['id'];self.assertNotEqual(new,other);self.assertEqual(self.row(new)['title'],'Agenda 2');self.assertEqual(self.row(new)['content'],'hello');self.assertEqual(self.row(new)['folder_id'],self.folder);self.assertEqual(self.row(new)['is_pinned'],0);self.post(f'/templates/{id}/delete');self.assertIsNotNone(self.row(new));self.post(f'/templates/{id}/use',status=404)
    def test_validation_and_method(self):
        for path,data,status in [('/notes/1/folder',{'folder_id':-1},400),('/notes/1/folder',{'folder_id':999},404),('/notes/999/folder',{'folder_id':0},404),('/notes/1/archive',{'is_archived':'abc'},400),('/notes/1/restore',{},404),('/templates/create',{'name':'x','title':''},400),('/templates/create',{'name':'x','title':'y'*301},400),('/folders/create',{'name':'x'*61},400)]:
            with self.subTest(path=path):self.post(path,data,status)
        self.assertEqual(self.client.get('/trash/empty').status_code,405)
    def test_render_all_views_and_filters(self):
        self.assertEqual(self.rows(),[2,3,1]);self.assertEqual(self.rows(view='invalid',folder='invalid'),[2,3,1]);self.assertEqual(self.rows(view='archive'),[]);self.assertEqual(self.rows(view='trash'),[])
        html=self.client.get('/').get_data(as_text=True);self.assertIn('id="unp-organize-dialog"',html);self.assertIn('id="unp-folder-filter"',html);self.assertIn('id="unp-tag-dialog"',html)
    def test_create_note_folder_and_autosave(self):
        self.post('/notes/create',{'title':'New','content':'Body','folder_id':self.folder},302);id=self.ids(folder_id=self.folder)[0];self.assertEqual(self.row(id)['content'],'Body');r=self.client.post(f'/notes/{id}/update',data={'title':'New 2','content':'Body 2'},headers={'X-Requested-With':'XMLHttpRequest'});self.assertEqual(r.status_code,200);self.assertTrue(r.json['success']);self.assertEqual(self.row(id)['folder_id'],self.folder)

if __name__=='__main__':unittest.main()
