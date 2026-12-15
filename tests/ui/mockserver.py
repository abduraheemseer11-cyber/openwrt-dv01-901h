#!/usr/bin/env python3
"""UI test server: real LuCI client code + real WrtMax templates/views/backend
logic, with SAMPLE device data (there is no router here).
usage: mockserver.py <host-tools-prefix> <luci-source-tree> [port]"""
import json, os, pathlib, shutil, subprocess, sys, tempfile
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

HERE = pathlib.Path(__file__).resolve().parent
ROOT = HERE.parent.parent
HOST, LUCI = pathlib.Path(sys.argv[1]).resolve(), pathlib.Path(sys.argv[2]).resolve()
APP, THEME = ROOT / 'package/luci-app-wrtmax', ROOT / 'package/luci-theme-wrtmax'
STATIC = [APP / 'htdocs', THEME / 'htdocs', LUCI / 'modules/luci-base/htdocs',
          LUCI / 'themes/luci-theme-bootstrap/htdocs']
TMP = pathlib.Path(tempfile.mkdtemp())
CFG, SAVE = TMP / 'cfg', TMP / 'save'
shutil.copytree(ROOT / 'tests/fixtures', CFG)
SAVE.mkdir()
ENV = dict(os.environ, LD_LIBRARY_PATH=str(HOST / 'lib'), CFG=str(CFG), SAVE=str(SAVE))
UCODE = [str(HOST / 'bin/ucode'), '-L', f'{HOST}/lib/ucode/*.so', '-L', f'{APP}/root/usr/share/wrtmax/*.uc']

(TMP / 'apply.uc').write_text("""import { cursor } from 'uci';
import { apply } from 'lib';
try { apply(cursor(getenv('CFG'), getenv('SAVE')), json(ARGV[0])); print('{"ok":true,"token":"%s","seconds":90}'); }
catch (e) { system(['sh','-c','rm -rf "$SAVE"/*']); printf('%%J', { ok: false, error: e.message }); }
""" % ('a' * 32))
(TMP / 'dump.uc').write_text("""import { cursor } from 'uci';
let c = cursor(getenv('CFG'), getenv('SAVE')); c.load(ARGV[0]); printf('%J', c.get_all(ARGV[0]));
""")

def ucode(*args):
    return subprocess.run(UCODE + [str(a) for a in args], env=ENV, capture_output=True, text=True, check=True).stdout

def apply(steps):
    return json.loads(ucode(TMP / 'apply.uc', json.dumps(steps)))

apply([{'section': 'wifi_defaults'}])
apply([{'section': 'network', 'values': {'ipaddr': '192.168.1.20', 'netmask': '255.255.255.0'}}])

def uci(pkg):
    return json.loads(ucode(TMP / 'dump.uc', pkg) or '{}')

TICK = [0]
def status():
    TICK[0] += 1
    return {'model': 'DAVOLINK DV01-901H', 'hostname': 'WrtMax', 'uptime': 93784,
            'cpu': {'total': 10000 * TICK[0], 'idle': 9100 * TICK[0]},
            'memory': {'total': 256 << 20, 'available': 170 << 20},
            'ports': [{'name': f'lan{i}', 'carrier': i in (1, 5), 'speed': 1000, 'up': i in (1, 5)} for i in range(1, 6)],
            'bridge': {'present': True, 'members': ['lan1', 'lan2', 'lan3', 'lan4', 'lan5', 'wlan0', 'wlan1'],
                       'traffic': {'rx': 48213551 + 9000 * TICK[0], 'tx': 918273645 + 120000 * TICK[0]}},
            'dhcp': {'server_installed': False, 'server_running': False, 'lan_ignored': True},
            'network': uci('network').get('lan', {}), 'wan_present': False,
            'neighbours': [{'ip': '192.168.1.2', 'mac': '02:00:00:00:00:02'}],
            'flashable': False, 'root_password_empty': False}

def wireless():
    out = {}
    for name, ifn, ch in (('radio0', 'wlan0', 6), ('radio1', 'wlan1', 36)):
        w = uci('wireless')
        out[name] = {'up': True, 'config': w[name], 'interfaces': [{'ifname': ifn, 'config': w[f'default_{name}']}]}
    return out

def call(obj, method, args):
    if obj == 'wrtmax':
        return {'status': status(), 'capabilities': {'mesh': True, 'wds': True, 'sae': True, 'r': True},
                'pending': {'pending': False}, 'confirm': {'ok': True}}.get(method) if method != 'apply' else apply(args['steps'])
    if obj == 'uci' and method == 'get':
        return {'values': uci(args['config'])}
    if obj == 'luci-rpc':
        return wireless()
    if obj == 'iwinfo':
        if method == 'assoclist':
            return {'results': [{'mac': '02:00:00:00:00:10'}]}
        five = args['device'] == 'wlan1'
        return {'channel': 36 if five else 6, 'htmode': 'VHT40' if five else 'HT20', 'country': 'PA', 'txpower': 23 if five else 30}
    if obj == 'luci':
        if method == 'getTimezones':
            return {'Asia/Aden': {'tzstring': '<+03>-3'}, 'America/Panama': {'tzstring': 'EST5'}}
        return {'result': True}
    return {}

MENU = {'children': {'admin': {'title': 'Administration', 'satisfied': True, 'action': {'type': 'firstchild'}, 'children': {}}}}
def node(title, order, kids=None):
    return {'title': title, 'order': order, 'satisfied': True, 'action': {'type': 'view'}, 'children': kids or {}}
adm = MENU['children']['admin']['children']
pages = json.loads((APP / 'root/usr/share/luci/menu.d/luci-app-wrtmax.json').read_text())
adm['wrtmax'] = node('WrtMax', 1, {k.split('/')[-1]: node(v['title'], v['order']) for k, v in pages.items() if k.count('/') == 2})
adm['status'] = node('Status', 10, {'overview': node('Overview', 1)})
adm['system'] = node('System', 20, {'flash': node('Backup / Flash Firmware', 1)})
adm['logout'] = node('Log out', 1000)

class H(BaseHTTPRequestHandler):
    def log_message(self, *a):
        pass

    def send(self, data, ctype):
        self.send_response(200)
        self.send_header('Content-Type', ctype)
        self.send_header('Content-Length', str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def do_GET(self):
        path = self.path.split('?')[0]
        themes = THEME / 'ucode/template/themes/wrtmax'
        if path.startswith('/luci-static/'):
            for base in STATIC:
                f = base / path.lstrip('/')
                if f.is_file():
                    ext = f.suffix
                    types = {'.js': 'application/javascript', '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml', '.ico': 'image/x-icon'}
                    return self.send(f.read_bytes(), types.get(ext, 'application/octet-stream'))
            return self.send_error(404)
        if path.startswith('/cgi-bin/luci/admin/translations'):
            return self.send(b'', 'application/javascript')
        if path == '/cgi-bin/luci/admin/menu':
            return self.send(json.dumps(MENU).encode(), 'application/json')
        if path == '/login':
            page, kind = 'admin/wrtmax/overview', 'login'
        elif path.startswith('/cgi-bin/luci/admin/wrtmax/'):
            page, kind = path[len('/cgi-bin/luci/'):], 'page'
        else:
            return self.send_error(404)
        out = subprocess.run([str(HOST / 'bin/ucode'), '-L', f'{HOST}/lib/ucode/*.so', '-L', f'{HERE}/stubs/*.uc',
                              '-T', str(HERE / 'render.uc'), str(themes), page, kind], env=ENV, capture_output=True)
        if out.returncode:
            sys.stderr.write(out.stderr.decode())
            return self.send_error(500)
        self.send(out.stdout, 'text/html; charset=utf-8')

    def do_POST(self):
        body = json.loads(self.rfile.read(int(self.headers['Content-Length'])))
        batch = body if isinstance(body, list) else [body]
        res = []
        for m in batch:
            if m['method'] == 'list':
                res.append({'jsonrpc': '2.0', 'id': m['id'], 'result': {}})
                continue
            _, obj, method, args = m['params']
            res.append({'jsonrpc': '2.0', 'id': m['id'], 'result': [0, call(obj, method, args)]})
        self.send(json.dumps(res if isinstance(body, list) else res[0]).encode(), 'application/json')

ThreadingHTTPServer(('127.0.0.1', int(sys.argv[3]) if len(sys.argv) > 3 else 8099), H).serve_forever()
