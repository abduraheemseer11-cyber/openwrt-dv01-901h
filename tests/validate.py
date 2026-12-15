#!/usr/bin/env python3
"""Static checks of the project. No network, no build."""
import importlib, json, pathlib, re, struct, subprocess, sys, tempfile

ROOT = pathlib.Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / 'scripts'))
flash = importlib.import_module('gen-flash-dtsi')
mibib = importlib.import_module('parse-mibib')
fails, total = [], 0

def check(name, cond):
    global total
    total += 1
    if not cond:
        fails.append(name)

def read(p):
    return (ROOT / p).read_text()

def rejected(fn):
    try:
        fn()
    except SystemExit:
        return True
    return False

dts = read('target/dts/qcom-ipq4019-dv01-901h.dts')
dtsi = read('target/dts/qcom-ipq4019-dv01-901h-flash.dtsi')
check('SoC IPQ4019', '"qcom,ipq4019"' in dts and 'qcom-ipq4019.dtsi' in dts)
check('model', 'model = "DAVOLINK DV01-901H"' in dts)
check('RAM 256 MB', 'reg = <0x80000000 0x10000000>' in dts)
check('NOR 4 MB', flash.NOR_SIZE == 4 * 1024 * 1024 and 'label = "nor-full";\n\t\t\treg = <0x0 0x400000>' in dtsi)
check('NAND 128 MB', flash.NAND_SIZE == 128 * 1024 * 1024 and 'reg = <0x0 0x8000000>' in dtsi)
check('no 16 MB NOR', '0x1000000>' not in dtsi)
check('committed flash dtsi is current', dtsi == flash.render())
check('every candidate partition read-only', dtsi.count('partition') > 0 and dtsi.count('label = ') == dtsi.count('read-only;'))
check('calibration cells', all(x in dtsi for x in ('reg = <0x1000 0x2f20>', 'reg = <0x5000 0x2f20>')))
check('both radios use calibration', dts.count('nvmem-cell-names = "pre-calibration"') == 2)
check('five ports', sorted(re.findall(r'label = "(lan\d)"', dts)) == [f'lan{i}' for i in range(1, 6)])
check('partition overlap rejected', rejected(lambda: flash.check([('a', 0, 0x2000), ('b', 0x1000, 0x1000)], 0x400000, 0x1000)))
check('partition past 4 MB rejected', rejected(lambda: flash.check([('a', 0x3f0000, 0x20000)], 0x400000, 0x1000)))
check('example layout is rejected', rejected(lambda: flash.render(ROOT / 'hardware/verified-layout.env.example')))

with tempfile.TemporaryDirectory() as t:
    env = pathlib.Path(t) / 'v.env'
    # synthetic values, only to exercise the generator
    env.write_text('VERIFIED=yes\nVERIFIED_BY="unit test"\nNOR_BACKUP_SHA256="' + 'a' * 64 + '"\n'
                   'ART_OFFSET=0x170000\nART_SIZE=0x10000\nNAND_UBI_OFFSET=0x0\nNAND_UBI_SIZE=0x8000000\n'
                   'BOOTLOADER_BOOTS_UBI=yes\nFIT_CONFIG=config@1\n')
    out = flash.render(env)
    check('verified mode: ART stays read-only', re.search(r'label = "0:ART";[^}]*read-only;', out) is not None)
    check('verified mode: one writable area', out.count('label = ') - out.count('read-only;') == 1)

entry = lambda n, o, l: struct.pack('<16sIIBBBB', n, o, l, 0, 0, 0, 0)
blob = bytearray(0x400000)
table = mibib.MAGIC + struct.pack('<II', 3, 2) + entry(b'0:SBL1', 0, 4) + entry(b'0:MIBIB', 4, 2)
blob[0x40100:0x40100 + len(table)] = table
found = mibib.parse(bytes(blob))
check('MIBIB parser', len(found) == 1 and [p[0] for p in found[0][2]] == ['0:SBL1', '0:MIBIB'])

lib = read('package/luci-app-wrtmax/root/usr/share/wrtmax/lib.uc')
check('SSIDs', "'AbduRaheem_2G'" in lib and "'AbduRaheem_5G'" in lib)

for f in ROOT.glob('package/**/*.json'):
    try:
        json.loads(f.read_text()); check(f.name, True)
    except ValueError:
        check(f'JSON {f}', False)
for f in ROOT.glob('package/**/*.js'):
    r = subprocess.run(['node', '-e', 'new Function(require("fs").readFileSync(process.argv[1],"utf8"))', str(f)], capture_output=True)
    check(f'JS syntax {f.name}', r.returncode == 0)
shells = [p for p in ROOT.glob('**/*') if p.is_file() and 'work' not in p.parts
          and p.read_bytes()[:64].split(b'\n')[0] in (b'#!/bin/sh', b'#!/bin/bash', b'#!/bin/sh /etc/rc.common')]
for f in shells:
    sh = 'bash' if b'bash' in f.read_bytes()[:20] else 'sh'
    check(f'shell syntax {f.name}', subprocess.run([sh, '-n', str(f)]).returncode == 0)

wf = read('.github/workflows/build.yml')
check('workflow hides no errors', '|| true' not in wf and 'continue-on-error' not in wf)
try:
    import yaml
    doc = yaml.safe_load(wf)
    check('workflow YAML', 'jobs' in doc and doc['jobs']['build']['steps'])
except ImportError:
    print('note: python3-yaml missing, workflow YAML not parsed')

theme = ROOT / 'package/luci-theme-wrtmax/htdocs/luci-static/wrtmax'
check('original logo used unchanged', (theme / 'logo.png').read_bytes() == (ROOT / 'assets/logo.png').read_bytes())
check('favicon present', (theme / 'favicon.ico').stat().st_size > 0)
marker = re.compile(r'\b(TO' r'DO|FIX' r'ME|X' r'XX|lorem ' r'ipsum)\b')
for f in ROOT.glob('**/*'):
    if f.is_file() and f.suffix in ('.js', '.uc', '.ut', '.sh', '.py', '.dts', '.dtsi', '.css', '.mk', '.yml', '.md') and 'work' not in f.parts:
        check(f'no placeholders in {f.name}', not marker.search(f.read_text()))

for f in fails:
    print('FAIL', f)
print(f'static: {total - len(fails)} passed, {len(fails)} failed')
sys.exit(1 if fails else 0)
