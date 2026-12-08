"""Build the ONE Windows companion ZIP shipped as a Netlify static download.

Usage: python scripts/build-windows-bundle.py
The ZIP intentionally excludes credentials, auth data, installed modules and caches.
"""
from pathlib import Path
from zipfile import ZipFile, ZIP_DEFLATED

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / 'companion' / 'unified-windows'
OUT = ROOT / 'public' / 'downloads' / 'ReplyPilot-Windows-All-in-One.zip'
SKIP_NAMES = {'.env', '.venv', 'node_modules', 'auth', '__pycache__', '.git', '.DS_Store'}
OUT.parent.mkdir(parents=True, exist_ok=True)
files = sorted(p for p in SRC.rglob('*') if p.is_file() and not any(part in SKIP_NAMES for part in p.relative_to(SRC).parts))
with ZipFile(OUT, 'w', ZIP_DEFLATED, compresslevel=9) as zf:
    for p in files:
        zf.write(p, Path('ReplyPilot-Windows-Companion') / p.relative_to(SRC))
print(f'Bundled {len(files)} clean files into {OUT} ({OUT.stat().st_size:,} bytes)')
