#!/usr/bin/env python3
"""Derive every web asset from assets/logo.png (never redrawn, only resized)."""
import pathlib, shutil
from PIL import Image

ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT = ROOT / 'package/luci-theme-wrtmax/htdocs/luci-static/wrtmax'
logo = Image.open(ROOT / 'assets/logo.png').convert('RGBA')
OUT.mkdir(parents=True, exist_ok=True)
shutil.copyfile(ROOT / 'assets/logo.png', OUT / 'logo.png')
for size, name in ((96, 'logo-96.png'), (32, 'favicon-32.png'), (180, 'apple-touch-icon.png')):
    logo.resize((size, size), Image.LANCZOS).save(OUT / name, optimize=True)
logo.save(OUT / 'favicon.ico', sizes=[(16, 16), (32, 32), (48, 48)])
print('assets written to', OUT)
