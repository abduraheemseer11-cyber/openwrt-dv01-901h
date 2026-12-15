#!/usr/bin/env python3
"""Fail if 'make defconfig' dropped or re-enabled anything WrtMax relies on.
usage: check-config.py <tree>/.config"""
import pathlib, sys

root = pathlib.Path(__file__).resolve().parent.parent
have = set(pathlib.Path(sys.argv[1]).read_text().splitlines())
enabled = {l.split('=')[0] for l in have if l.startswith('CONFIG_') and not l.endswith('=n')}
bad = []
for line in (root / 'config/wrtmax.config').read_text().splitlines():
    if line.startswith('CONFIG_') and line not in have:
        bad.append('missing: ' + line)
    elif line.startswith('# CONFIG_') and line.endswith(' is not set') and line.split()[1] in enabled:
        bad.append('must be off: ' + line.split()[1])
if bad:
    sys.exit('configuration check failed:\n  ' + '\n  '.join(bad))
print('configuration OK')
