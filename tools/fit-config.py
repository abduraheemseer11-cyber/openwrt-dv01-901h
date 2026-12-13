#!/usr/bin/env python3
"""Print the FIT configuration names of a vendor sysupgrade .bin (tar with 'kernel').
usage: fit-config.py vendor-sysupgrade.bin   -> prints e.g. config@ap.dk01.1-c2"""
import sys, tarfile, struct, io
def parse(d):
    _, _, so, sto, *_ = struct.unpack('>10I', d[:40])
    p = so; path = []; out = []
    while True:
        t = struct.unpack('>I', d[p:p+4])[0]; p += 4
        if t == 1:
            e = d.index(b'\0', p); path.append(d[p:e].decode()); p = (e + 4) & ~3
            if len(path) == 3 and path[1] == 'configurations': out.append(path[2])
        elif t == 2: path.pop()
        elif t == 3:
            ln, _ = struct.unpack('>II', d[p:p+8]); p = (p + 8 + ln + 3) & ~3
        elif t == 9: return out
f = tarfile.open(sys.argv[1])
m = [x for x in f.getmembers() if x.name.endswith('/kernel')]
if not m: sys.exit("no kernel member in " + sys.argv[1])
names = parse(f.extractfile(m[0]).read())
if not names: sys.exit("no FIT configurations found")
print("\n".join(names))
