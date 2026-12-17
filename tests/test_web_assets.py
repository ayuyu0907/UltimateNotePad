"""Keep Web assets under one root. Android has its own packaged assets."""
from pathlib import Path
import re
import unittest

ROOT = Path(__file__).resolve().parents[1]
STATIC = ROOT / "static"
WORKSPACE = STATIC / "workspace"


class WebAssetTests(unittest.TestCase):
    def test_one_root(self):
        for file in STATIC.rglob("*"):
            if file.suffix in (".css", ".js", ".mjs"):
                self.assertTrue(file.is_relative_to(WORKSPACE), str(file))
        for file in (ROOT / "templates").glob("*.html"):
            html = file.read_text(encoding="utf-8")
            self.assertNotRegex(html, r"""filename\s*=\s*['"](?:js|css)/""")
            self.assertNotIn("<script>", html)
            for asset in re.findall(r"""filename\s*=\s*['"](workspace/[^'"]+\.(?:css|js|mjs))['"]""", html):
                self.assertTrue((STATIC / asset).is_file(), asset)

    def test_local_references(self):
        for path in WORKSPACE.rglob("*"):
            if path.suffix not in (".css", ".js", ".mjs"):
                continue
            body = path.read_text(encoding="utf-8")
            refs = re.findall(r"""(?:from\s*|import\s*(?:\(\s*)?|url\(\s*)['"]?(\.{1,2}/[^\s'")]+)""", body)
            for ref in refs:
                target = (path.parent / ref.split("?")[0]).resolve()
                self.assertTrue(target.is_file(), f"{path.name} -> {ref}")
