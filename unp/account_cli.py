"""Local operator commands. Run from the project root; passwords never in arguments."""
import argparse,getpass,sqlite3
from contextlib import closing
from pathlib import Path
from .accounts import create_user,connect_accounts,password_hash,normalize_username,user_db,ROOT

def main():
    p=argparse.ArgumentParser();p.add_argument('action',choices=['create-owner','create-user','list','reset-password','backup']);p.add_argument('username',nargs='?');p.add_argument('--output');a=p.parse_args();data=ROOT/'data'
    if a.action=='list':
        with closing(connect_accounts(data)) as c:
            for r in c.execute('SELECT id,username,legacy FROM users ORDER BY id'):print(r['id'],r['username'],'(legacy owner)' if r['legacy'] else '')
        return
    if not a.username:p.error('username required')
    name=normalize_username(a.username)
    if a.action=='backup':
        if not a.output:p.error('--output required')
        with closing(connect_accounts(data)) as c:
            r=c.execute('SELECT * FROM users WHERE username=?',(name,)).fetchone()
        if not r:p.error('unknown user')
        target=Path(a.output).resolve()
        if target.exists():p.error('output already exists')
        source=user_db(data,r)
        if not source.is_file():p.error('source database missing')
        import os
        fd=os.open(target,os.O_CREAT|os.O_EXCL|os.O_WRONLY,0o600);os.close(fd)
        with closing(sqlite3.connect(source.as_uri()+'?mode=ro',uri=True)) as s,closing(sqlite3.connect(target)) as d:s.backup(d)
        print('Backup:',target);return
    pw=getpass.getpass('New password (12+ characters): ')
    if pw!=getpass.getpass('Confirm password: '):p.error('Passwords do not match')
    if a.action=='reset-password':
        with closing(connect_accounts(data)) as c,c:
            if not c.execute('UPDATE users SET password=?,epoch=epoch+1 WHERE username=?',(password_hash(pw),name)).rowcount:p.error('unknown user')
            c.execute('DELETE FROM sessions WHERE user_id=(SELECT id FROM users WHERE username=?)',(name,))
    else:create_user(data,name,pw,owner=a.action=='create-owner')
    print('Account ready:',name)
if __name__=='__main__':main()
