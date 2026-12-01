"""Run historical tests in a throwaway project, never the live account databases."""
import os,shutil,subprocess,sys,tempfile
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
MODULES=('tests.test_pin','tests.test_favorite','tests.test_tags','tests.test_chapter10','tests.test_chapter11','tests.test_routes')
def main():
    with tempfile.TemporaryDirectory(prefix='unp-regressions-') as temp:
        stage=Path(temp)
        for name in ('app.py','database.py','unp','migrations','tests','templates','static'):
            src=ROOT/name;dst=stage/name
            if src.is_dir():shutil.copytree(src,dst,ignore=shutil.ignore_patterns('__pycache__','*.pyc'))
            else:shutil.copy2(src,dst)
        (stage/'tests/__init__.py').touch();(stage/'data').mkdir()
        def run(*args):subprocess.run([sys.executable,*args],cwd=stage,check=True,env={**os.environ,'PYTHONDONTWRITEBYTECODE':'1'})
        run('database.py')
        for script in sorted((stage/'migrations').glob('00*.py')):run(str(script))
        for module in MODULES:
            code="import app,runpy,unittest,sys; app.app.config.update(TESTING=True,UNP_LEGACY_TESTS=True); module=sys.argv[1]; sys.argv=[module]; "
            if module in ('tests.test_pin','tests.test_routes'):code+="runpy.run_module(module,run_name='__main__')"
            else:code+="unittest.main(module=module,verbosity=2)"
            run('-c',code,module)
if __name__=='__main__':main()
