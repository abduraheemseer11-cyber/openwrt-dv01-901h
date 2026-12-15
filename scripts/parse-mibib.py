#!/usr/bin/env python3
"""Read the Qualcomm partition table stored in a SPI-NOR backup (MIBIB/SMEM).

usage: parse-mibib.py nor-full.bin
Entry format follows Linux drivers/mtd/parsers/qcomsmempart.c (magic
0x55EE73AA 0xE35EBDDB, then version, count, and 28-byte entries).
Read-only: it never writes anything.
"""
import hashlib, struct, sys

MAGIC = struct.pack('<II', 0x55EE73AA, 0xE35EBDDB)
NOR_SIZE = 0x400000
NOR_UNIT, NAND_UNIT = 0x10000, 0x20000

def parse(data):
    tables, pos = [], data.find(MAGIC)
    while pos != -1:
        if pos + 16 <= len(data):
            version, count = struct.unpack_from('<II', data, pos + 8)
            if 0 < count <= 32 and pos + 16 + 28 * count <= len(data):
                parts = []
                for i in range(count):
                    name, off, length, a1, a2, a3, which = struct.unpack_from('<16sIIBBBB', data, pos + 16 + 28 * i)
                    parts.append((name.split(b'\0')[0].decode('ascii', 'replace'), off, length, which))
                tables.append((pos, version, parts))
        pos = data.find(MAGIC, pos + 1)
    return tables

def main(path):
    data = open(path, 'rb').read()
    print(f'file size : {len(data):#x}  sha256: {hashlib.sha256(data).hexdigest()}')
    if len(data) != NOR_SIZE:
        print(f'WARNING: a W25Q32 dump must be exactly {NOR_SIZE:#x} bytes')
    tables = parse(data)
    if not tables:
        sys.exit('No Qualcomm partition table found. Do not build a flashable image.')
    for pos, version, parts in tables:
        print(f'\ntable at {pos:#x}, version {version}')
        print(f'{"name":16} {"chip":5} {"offset":>10} {"size":>10}')
        for name, off, length, which in parts:
            unit, chip = (NOR_UNIT, 'NOR') if which == 0 else (NAND_UNIT, 'NAND')
            size = 'to end' if length == 0xffffffff else f'{length * unit:#x}'
            print(f'{name:16} {chip:5} {off * unit:>#10x} {size:>10}')
        mib = [p for p in parts if p[0] == '0:MIBIB' and p[3] == 0]
        if mib and mib[0][1] * NOR_UNIT <= pos < (mib[0][1] + mib[0][2]) * NOR_UNIT:
            print('self-check: table lies inside its own 0:MIBIB entry (units look right)')
        else:
            print('self-check FAILED: block units may differ; do not trust these offsets')

if __name__ == '__main__':
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    main(sys.argv[1])
