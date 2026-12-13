'use strict';
'require view';
'require uci';
'require ui';
'require wrtmax.core as core';

var BANDS = {
	'2g': { name: '2.4 GHz', ch: [ 'auto', 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13 ], widths: [ [ 'HT20', '20 MHz' ], [ 'HT40', '40 MHz' ] ], defCh: '6', defW: 'HT20' },
	'5g': { name: '5 GHz', ch: [ 'auto', 36, 40, 44, 48, 52, 56, 60, 64, 100, 104, 108, 112, 116, 120, 124, 128, 132, 136, 140, 149, 153, 157, 161, 165 ], widths: [ [ 'VHT20', '20 MHz' ], [ 'VHT40', '40 MHz' ], [ 'VHT80', '80 MHz' ] ], defCh: '36', defW: 'VHT40' }
};
var ENCS = [ [ 'none', 'Open (no password)' ], [ 'psk2', 'WPA2-PSK' ], [ 'sae-mixed', 'WPA2/WPA3 mixed' ], [ 'sae', 'WPA3-SAE' ] ];
var PORTS = [ 'lan1', 'lan2', 'lan3', 'lan4', 'lan5' ];

function sel(opts, val) {
	return E('select', { 'class': 'cbi-input-select' }, opts.map(function(o) {
		var v = Array.isArray(o) ? o[0] : o, l = Array.isArray(o) ? o[1] : o;
		return E('option', { value: v, selected: String(v) === String(val) ? '' : null }, String(l));
	}));
}
function inp(val, type, ph) { return E('input', { 'class': 'cbi-input-text', type: type || 'text', value: val || '', placeholder: ph || '' }); }
function field(label, el, hint) {
	return E('div', { 'class': 'cbi-value' }, [ E('label', { 'class': 'cbi-value-title' }, label),
		E('div', { 'class': 'cbi-value-field' }, [ el, hint ? E('div', { 'class': 'cbi-value-description' }, hint) : '' ]) ]);
}

return view.extend({
	load: function() { return Promise.all([ uci.load('network'), uci.load('wireless'), uci.load('wrtmax') ]); },

	finish: function(err) {
		if (err) { ui.addNotification(null, E('p', err), 'danger'); return Promise.resolve(); }
		return uci.save().then(function() { return ui.changes.apply(true); });
	},

	render: function() {
		var self = this, radios = core.radios(uci), lan = uci.get('network', 'lan') || {};
		var mode = uci.get('wrtmax', 'main', 'mode') || 'ap';
		var modeSel = sel([ [ 'ap', 'Access Point (Bridge)' ], [ 'mesh', 'Mesh (802.11s)' ], [ 'wds', 'WDS' ], [ 'vlan', 'VLAN' ] ], mode.indexOf('wds') === 0 ? 'wds' : mode);
		var panels = {}, root = E('div', { 'class': 'cbi-map' });

		/* ---------- AP ---------- */
		var ap = { r: {} }, apBox = E('div');
		var ipI = inp(lan.ipaddr || '192.168.1.20'), mkI = inp(lan.netmask || '255.255.255.0'), gwI = inp(lan.gateway), dnsI = inp(L.toArray(lan.dns).join(' '));
		var cc = inp(uci.get('wireless', (radios[0] || {}).id, 'country') || 'PA');
		apBox.appendChild(E('h3', 'LAN'));
		apBox.appendChild(field('IP address', ipI)); apBox.appendChild(field('Netmask', mkI));
		apBox.appendChild(field('Gateway', gwI, 'Optional. Needed only if this AP must reach other networks.'));
		apBox.appendChild(field('DNS servers', dnsI, 'Optional, space separated.'));
		apBox.appendChild(field('Country code', cc, 'Default PA (Panama).'));
		radios.forEach(function(r) {
			var b = BANDS[r.band] || BANDS['2g'], n = core.primaryAP(uci, r.id), g = function(o) { return n ? uci.get('wireless', n, o) : null; };
			var encNow = (g('encryption') || 'none'); encNow = encNow.indexOf('sae-mixed') === 0 ? 'sae-mixed' : encNow.indexOf('sae') === 0 ? 'sae' : encNow.indexOf('psk') === 0 ? 'psk2' : 'none';
			var o = ap.r[r.id] = { ssid: inp(g('ssid') || (r.band === '5g' ? 'AbduRaheem_5G' : 'AbduRaheem_2G')), enc: sel(ENCS, encNow), key: inp(g('key'), 'password'),
				channel: sel(b.ch, uci.get('wireless', r.id, 'channel') || b.defCh), htmode: sel(b.widths, uci.get('wireless', r.id, 'htmode') || b.defW),
				txpower: inp(uci.get('wireless', r.id, 'txpower') || '30', 'number'), hidden: E('input', { type: 'checkbox', checked: g('hidden') === '1' ? '' : null }),
				isolate: E('input', { type: 'checkbox', checked: g('isolate') === '1' ? '' : null }) };
			apBox.appendChild(E('h3', b.name + ' (' + r.id + ')'));
			apBox.appendChild(field('SSID', o.ssid)); apBox.appendChild(field('Security', o.enc)); apBox.appendChild(field('Password', o.key, '8-63 characters. Ignored for open networks.'));
			apBox.appendChild(field('Channel', o.channel)); apBox.appendChild(field('Channel width', o.htmode));
			apBox.appendChild(field('TX power target (dBm)', o.txpower, 'Limited by regulatory domain and calibration.'));
			apBox.appendChild(field('Hide SSID', o.hidden)); apBox.appendChild(field('Client isolation', o.isolate));
		});
		function collectAP() {
			var o = { ip: ipI.value.trim(), mask: mkI.value.trim(), gw: gwI.value.trim(), dns: dnsI.value.trim(), country: cc.value.trim().toUpperCase(), r: {} };
			Object.keys(ap.r).forEach(function(id) { var x = ap.r[id];
				o.r[id] = { ssid: x.ssid.value, enc: x.enc.value, key: x.key.value, channel: x.channel.value, htmode: x.htmode.value, txpower: x.txpower.value, hidden: x.hidden.checked, isolate: x.isolate.checked }; });
			return o;
		}
		panels.ap = { el: apBox, apply: function() { var o = collectAP(), e = core.validateAP(o); if (!e) { core.disableVLAN(uci); core.applyAP(uci, o); } return e; } };

		/* ---------- Mesh ---------- */
		var meshBox = E('div'), mid = inp('wrtmax-mesh'), mkey = inp('', 'password'), keepAP = E('input', { type: 'checkbox', checked: '' }), mr = {};
		meshBox.appendChild(E('p', { 'class': 'cbi-section-descr' }, 'Creates an 802.11s mesh point on the selected radios. Every mesh node needs the same Mesh ID, key and channel.'));
		meshBox.appendChild(field('Mesh ID', mid)); meshBox.appendChild(field('Mesh key (SAE)', mkey, 'Empty = open mesh.')); meshBox.appendChild(field('Keep access point on mesh radios', keepAP));
		radios.forEach(function(r) { mr[r.id] = E('input', { type: 'checkbox', checked: r.band === '5g' ? '' : null }); meshBox.appendChild(field('Use ' + r.id + ' (' + r.band + ')', mr[r.id])); });
		panels.mesh = { el: meshBox, apply: function() {
			var o = { meshid: mid.value, key: mkey.value, keepAP: keepAP.checked, radios: radios.filter(function(r) { return mr[r.id].checked; }).map(function(r) { return r.id; }) };
			var e = core.validateMesh(o); if (!e) core.applyMesh(uci, o); return e; } };

		/* ---------- WDS ---------- */
		var wdsBox = E('div'), wrole = sel([ [ 'ap', 'WDS access point (accepts 4-address clients)' ], [ 'sta', 'WDS client (bridge to an upstream AP)' ] ], 'sta');
		var wrad = sel(radios.map(function(r) { return [ r.id, r.id + ' (' + r.band + ')' ]; }), (radios[1] || radios[0] || {}).id);
		var wssid = inp(''), wbssid = inp('', 'text', 'AA:BB:CC:DD:EE:FF (optional)'), wenc = sel(ENCS, 'psk2'), wkey = inp('', 'password');
		wdsBox.appendChild(E('p', { 'class': 'cbi-section-descr' }, 'In client mode the selected radio connects to the upstream AP and its access point is turned off. The upstream AP must also use WDS.'));
		[ [ 'Role', wrole ], [ 'Radio', wrad ], [ 'Upstream SSID', wssid ], [ 'Upstream BSSID', wbssid ], [ 'Security', wenc ], [ 'Password', wkey ] ].forEach(function(f) { wdsBox.appendChild(field(f[0], f[1])); });
		panels.wds = { el: wdsBox, apply: function() {
			var o = { role: wrole.value, radio: wrad.value, ssid: wssid.value, bssid: wbssid.value.trim(), enc: wenc.value, key: wkey.value };
			var e = core.validateWDS(o); if (!e) core.applyWDS(uci, o); return e; } };

		/* ---------- VLAN ---------- */
		var vlanBox = E('div'), vlanRows = E('div'), ifaces = [];
		uci.sections('wireless', 'wifi-iface', function(s) { if (s['.name'].indexOf('wrtmax_') !== 0 && (s.mode || 'ap') === 'ap') ifaces.push(s['.name']); });
		var mgmt = inp('1', 'number');
		vlanBox.appendChild(E('p', { 'class': 'cbi-section-descr' }, 'Bridge VLAN filtering on the built-in switch. Per port choose: - (not a member), T (tagged) or U (untagged, PVID). The management VLAN (where this AP gets its IP) needs at least one untagged port. Changes are applied with an automatic 90 s rollback.'));
		vlanBox.appendChild(field('Management VLAN ID', mgmt));
		var vrows = [];
		function addVLAN(id) {
			var r = { id: inp(id, 'number'), ports: {}, ssids: {} }, box = E('div', { 'class': 'cbi-section' }, E('h4', 'VLAN'));
			box.appendChild(field('VLAN ID', r.id));
			PORTS.forEach(function(p) { r.ports[p] = sel([ [ '', '-' ], [ 't', 'T' ], [ 'u', 'U' ] ], ''); box.appendChild(field(p.toUpperCase(), r.ports[p])); });
			ifaces.forEach(function(w) { r.ssids[w] = E('input', { type: 'checkbox' }); box.appendChild(field('SSID ' + (uci.get('wireless', w, 'ssid') || w), r.ssids[w])); });
			vrows.push(r); vlanRows.appendChild(box);
		}
		addVLAN('1');
		vlanBox.appendChild(vlanRows);
		vlanBox.appendChild(E('button', { 'class': 'cbi-button cbi-button-add', click: function(ev) { ev.preventDefault(); addVLAN(''); } }, 'Add VLAN'));
		panels.vlan = { el: vlanBox, apply: function() {
			var o = { mgmt: +mgmt.value, vlans: vrows.map(function(r) { var p = {}; PORTS.forEach(function(k) { if (r.ports[k].value) p[k] = r.ports[k].value; });
				return { id: +r.id.value, ports: p, ssids: Object.keys(r.ssids).filter(function(w) { return r.ssids[w].checked; }) }; }) };
			var e = core.validateVLAN(o); if (!e) core.applyVLAN(uci, o); return e; } };

		function show() { Object.keys(panels).forEach(function(k) { panels[k].el.style.display = k === modeSel.value ? '' : 'none'; }); }
		modeSel.addEventListener('change', show); show();

		root.appendChild(E('h2', 'WrtMax – Quick Setup'));
		root.appendChild(field('Mode', modeSel));
		Object.keys(panels).forEach(function(k) { root.appendChild(panels[k].el); });
		root.appendChild(E('div', { 'class': 'cbi-page-actions' }, [
			E('button', { 'class': 'cbi-button cbi-button-apply', click: ui.createHandlerFn(this, function() {
				var m = modeSel.value, e;
				try { e = panels[m].apply(); } catch (x) { e = x.message; }
				return self.finish(e); }) }, 'Save & Apply'),
			' ',
			E('button', { 'class': 'cbi-button cbi-button-reset', click: ui.createHandlerFn(this, function() {
				try { core.disableVLAN(uci); } catch (x) {}
				return self.finish(null); }) }, 'Disable VLAN filtering')
		]));
		return root;
	},
	handleSave: null, handleSaveApply: null, handleReset: null
});
