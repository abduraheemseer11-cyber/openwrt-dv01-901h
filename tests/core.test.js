// node tests/core.test.js  - runs core.js against an in-memory UCI mock
const fs = require('fs'), path = require('path'), assert = require('assert');
const src = fs.readFileSync(path.join(__dirname, '../package/luci-app-wrtmax/htdocs/luci-static/resources/wrtmax/core.js'), 'utf8');
const baseclass = { extend: o => o };
const core = new Function('baseclass', src.replace(/^'use strict';\n'require baseclass';/, "'use strict';"))(baseclass);

function mkUci() {
	const db = {
		network: { lan: { '.name': 'lan', '.type': 'interface', device: 'br-lan' }, dev0: { '.name': 'dev0', '.type': 'device', name: 'br-lan', ports: ['lan1','lan2','lan3','lan4','lan5'] } },
		wireless: {
			radio0: { '.name': 'radio0', '.type': 'wifi-device', band: '2g' },
			radio1: { '.name': 'radio1', '.type': 'wifi-device', band: '5g' },
			default_radio0: { '.name': 'default_radio0', '.type': 'wifi-iface', device: 'radio0', mode: 'ap', network: 'lan' },
			default_radio1: { '.name': 'default_radio1', '.type': 'wifi-iface', device: 'radio1', mode: 'ap', network: 'lan' },
		},
		wrtmax: { main: { '.name': 'main', '.type': 'wrtmax' } },
	};
	return { db,
		sections(c, t, cb) { Object.values(db[c] || {}).filter(s => !t || s['.type'] === t).forEach(cb); },
		get(c, s, o) { return (db[c][s] || {})[o]; },
		set(c, s, o, v) { assert(db[c][s], `set on missing section ${c}.${s}`); db[c][s][o] = v; },
		unset(c, s, o) { if (db[c][s]) delete db[c][s][o]; },
		add(c, t, n) { assert(n && !db[c][n], 'dup/anon ' + n); db[c][n] = { '.name': n, '.type': t }; return n; },
		remove(c, s) { delete db[c][s]; } };
}
const AP = { ip: '192.168.1.20', mask: '255.255.255.0', country: 'PA', r: {
	radio0: { ssid: 'AbduRaheem_2G', enc: 'none', channel: 6, htmode: 'HT20', txpower: 30 },
	radio1: { ssid: 'AbduRaheem_5G', enc: 'psk2', key: 'password1', channel: 36, htmode: 'VHT40' } } };

let u = mkUci();
assert.strictEqual(core.validateAP(AP), null);
core.applyAP(u, AP);
assert.strictEqual(u.db.network.lan.ipaddr, '192.168.1.20');
assert.strictEqual(u.db.wireless.default_radio1.encryption, 'psk2+ccmp');
assert.strictEqual(u.db.wireless.default_radio0.key, undefined);
assert.strictEqual(u.db.wireless.radio1.htmode, 'VHT40');
assert.strictEqual(u.db.wrtmax.main.mode, 'ap');
assert(core.validateAP(Object.assign({}, AP, { ip: '300.1.1.1' })));
assert(core.validateAP(Object.assign({}, AP, { mask: '255.0.255.0' })));
assert(core.validateAP({ ip: '1.1.1.1', mask: '255.255.255.0', r: { radio0: { ssid: 'x', enc: 'psk2', key: 'short' } } }));

core.applyMesh(u, { meshid: 'wrtmax-mesh', key: 'meshpass1', radios: ['radio1'], keepAP: true });
assert.strictEqual(u.db.wireless.wrtmax_mesh_radio1.mode, 'mesh');
assert.strictEqual(u.db.wireless.wrtmax_mesh_radio1.encryption, 'sae');
assert.strictEqual(u.db.wireless.default_radio1.disabled, '0');
core.applyAP(u, AP);
assert(!u.db.wireless.wrtmax_mesh_radio1, 'AP mode removes mesh iface');

core.applyWDS(u, { role: 'sta', radio: 'radio1', ssid: 'Up', enc: 'psk2', key: '12345678' });
assert.strictEqual(u.db.wireless.wrtmax_sta_radio1.wds, '1');
assert.strictEqual(u.db.wireless.default_radio1.disabled, '1');
core.applyWDS(u, { role: 'ap', radio: 'radio0' });
assert(!u.db.wireless.wrtmax_sta_radio1);
assert.strictEqual(u.db.wireless.default_radio0.wds, '1');
assert(core.validateWDS({ role: 'sta', radio: 'radio1', ssid: 'x', bssid: 'zz', enc: 'none' }));

const V = { mgmt: 1, vlans: [
	{ id: 1, ports: { lan1: 'u', lan2: 'u', lan3: 't' }, ssids: ['default_radio0'] },
	{ id: 20, ports: { lan3: 't', lan4: 'u' }, ssids: ['default_radio1'] } ] };
assert.strictEqual(core.validateVLAN(V), null);
assert(core.validateVLAN({ mgmt: 5, vlans: V.vlans }));
assert(core.validateVLAN({ mgmt: 1, vlans: [{ id: 1, ports: { lan1: 't' } }] }));
core.applyVLAN(u, V);
assert.strictEqual(u.db.network.dev0.vlan_filtering, '1');
assert.deepStrictEqual(u.db.network.wrtmax_vlan1.ports, ['lan1:u*', 'lan2:u*', 'lan3:t']);
assert.strictEqual(u.db.network.lan.device, 'br-lan.1');
assert.strictEqual(u.db.network.wrtmax_vlan20_if.device, 'br-lan.20');
assert.strictEqual(u.db.wireless.default_radio1.network, 'wrtmax_vlan20_if');
core.disableVLAN(u);
assert.strictEqual(u.db.network.lan.device, 'br-lan');
assert(!u.db.network.wrtmax_vlan20 && !u.db.network.dev0.vlan_filtering);
assert.strictEqual(u.db.wireless.default_radio1.network, 'lan');
console.log('core tests: all passed');
