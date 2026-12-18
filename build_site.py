"""Build the GitHub Pages site in _site/ from the dashboard's page files and data.

The dashboard files (dashboard/*.html, *.css, *.js) are the same ones the Claude viewer shows;
site/ adds an HTML shell, theme variables and a small stand-in for the viewer's data layer.
"""
import hashlib
import json
import re
import shutil
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent
OUT = ROOT / "_site"


def main():
    if OUT.exists():
        shutil.rmtree(OUT)
    (OUT / "data").mkdir(parents=True)
    body = (ROOT / "dashboard" / "index.html").read_text(encoding="utf-8")
    body = re.sub(r'<meta name="dash-[^"]*"[^>]*>\n?', "", body)
    body = re.sub(r'<link rel="stylesheet" href="gk-style.css">\n?', "", body)
    shell = (ROOT / "site" / "shell.html").read_text(encoding="utf-8")
    (OUT / "index.html").write_text(shell.replace("<!--BODY-->", body), encoding="utf-8")
    for name in ["gk-style.css", "gk-core.js", "gk-draw.js"]:
        shutil.copy(ROOT / "dashboard" / name, OUT / name)
    for name in ["site-base.css", "dash-shim.js", "d3.min.js", "d3-LICENSE.txt",
                 "compare.html", "compare.css", "gk-compare.js"]:   # compare.html: goalkeepers side by side
        shutil.copy(ROOT / "site" / name, OUT / name)
    for f in (ROOT / "dashboard" / "data").iterdir():
        shutil.copy(f, OUT / "data" / f.name)
    # past seasons: data/<season>/tables -> _site/data/<season>/; the list of seasons, current first
    sys.path.insert(0, str(ROOT / "src"))
    from handball_gk import config as C
    seasons = [{"id": C.SEASON, "path": "data/"}]
    for season in sorted(C.PAST_SEASONS, reverse=True):
        src = ROOT / "data" / season / "tables"
        if src.is_dir():
            (OUT / "data" / season).mkdir(parents=True)
            for f in src.iterdir():
                shutil.copy(f, OUT / "data" / season / f.name)
            seasons.append({"id": season, "path": f"data/{season}/"})
    (OUT / "data" / "seasons.json").write_text(json.dumps(seasons))
    # Versioned links to the page's own scripts and styles (gk-compare.js?v=<hash>): a browser that kept an
    # older copy (GitHub Pages lets it keep files for 10 minutes) then always loads the new one with the new page.
    for page in OUT.glob("*.html"):
        html = page.read_text(encoding="utf-8")
        def stamp(m):
            f = OUT / m.group(2)
            if not f.is_file():
                return m.group(0)
            v = hashlib.sha1(f.read_bytes()).hexdigest()[:8]
            return f'{m.group(1)}="{m.group(2)}?v={v}"'
        html = re.sub(r'(src|href)="([\w.-]+\.(?:js|css))"', stamp, html)
        page.write_text(html, encoding="utf-8")
    (OUT / ".nojekyll").write_text("")
    print("built", OUT)


if __name__ == "__main__":
    main()
