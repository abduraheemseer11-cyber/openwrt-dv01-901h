'use strict';
'require view';
'require uci';
'require rpc';
'require poll';
'require dom';

var callBoard = rpc.declare({ object: 'system', method: 'board' });
var callWifi = rpc.declare({ object: 'network.wireless', method: 'status' });
var callInfo = rpc.declare({ object: 'iwinfo', method: 'info', params: [ 'device' ], expect: { '': {} } });
var callAssoc = rpc.declare({ object: 'iwinfo', method: 'assoclist', params: [ 'device' ], expect: { results: [] } });

var MODES = { ap: 'Access Point / Bridge', mesh: 'Mesh (802.11s)', 'wds-ap': 'WDS Access Point', 'wds-sta': 'WDS Client' };

function row(k, v) { return E('tr', { 'class': 'tr' }, [ E('td', { 'class': 'td left', 'style': 'width:35%' }, E('strong', k)), E('td', { 'class': 'td left' }, v) ]); }

return view.extend({
	load: function() {
		return Promise.all([ uci.load('network'), uci.load('dhcp'), uci.load('wireless'), uci.load('wrtmax'), callBoard(), callWifi().catch(function() { return {}; }) ]);
	},

	collect: function(st) {
		var ifaces = [];
		Object.keys(st || {}).forEach(function(radio) {
			((st[radio] || {}).interfaces || []).forEach(function(i) { ifaces.push({ radio: radio, ifname: i.ifname, cfg: i.config || {} }); });
		});
		return Promise.all(ifaces.map(function(i) {
			return Promise.all([ i.ifname ? callInfo(i.ifname).catch(function() { return {}; }) : {}, i.ifname ? callAssoc(i.ifname).catch(function() { return []; }) : [] ]).then(function(r) { i.info = r[0]; i.clients = r[1].length; return i; });
		}));
	},

	render: function(data) {
		var board = data[4], self = this, wrap = E('div', { 'class': 'cbi-map' });
		var lan = uci.get('network', 'lan') || {};
		var hasWan = !!(uci.get('network', 'wan') || uci.get('network', 'wan6'));
		var ports = [];
		uci.sections('network', 'device', function(s) { if (s.name === 'br-lan') ports = L.toArray(s.ports); });
		var dhcpOff = uci.get('dhcp', 'lan', 'ignore') === '1';
		var v6off = (uci.get('dhcp', 'lan', 'dhcpv6') || 'disabled') === 'disabled' && (uci.get('dhcp', 'lan', 'ra') || 'disabled') === 'disabled';
		var anyOn = false;
		uci.sections('wireless', 'wifi-device', function(s) { if (s.disabled !== '1') anyOn = true; });
		var mode = MODES[uci.get('wrtmax', 'main', 'mode') || 'ap'] || 'Access Point / Bridge';
		if (uci.get('wrtmax', 'main', 'vlan') === '1') mode += ' + VLAN';

		var net = E('table', { 'class': 'table' }, [
			row('Model', board.model || 'DAVOLINK DV01-901H'),
			row('LAN IP Address', (lan.ipaddr || '-') + ' / ' + (lan.netmask || '-')),
			row('Network Mode', mode),
			row('DHCP Server', dhcpOff ? 'Disabled' : 'Enabled'),
			row('DHCPv6', v6off ? 'Disabled' : 'Enabled'),
			row('WAN Interface', hasWan ? 'Present' : (ports.indexOf('lan5') >= 0 ? 'Converted to lan (LAN5)' : 'Removed')),
			row('Bridge ports', ports.join(', ') || '-'),
			row('Wireless', anyOn ? 'Enable' : 'Disabled')
		]);
		var wtbody = E('tbody', {}, E('tr', {}, E('td', { 'colspan': 7 }, E('em', 'Loading wireless status...'))));
		var wt = E('table', { 'class': 'table' }, [
			E('thead', {}, E('tr', { 'class': 'tr table-titles' }, [ 'SSID', 'Security', 'Channel', 'Width', 'Country', 'TX Power', 'Clients' ].map(function(h) { return E('th', { 'class': 'th' }, h); }))), wtbody ]);

		function refresh() {
			return callWifi().catch(function() { return {}; }).then(function(st) { return self.collect(st); }).then(function(list) {
				dom.content(wtbody, list.length ? list.map(function(i) {
					var enc = i.cfg.encryption || 'none', inf = i.info || {};
					return E('tr', { 'class': 'tr' }, [
						E('td', { 'class': 'td' }, (i.cfg.ssid || inf.ssid || '-') + (i.cfg.mode && i.cfg.mode !== 'ap' ? ' (' + i.cfg.mode + ')' : '')),
						E('td', { 'class': 'td' }, enc === 'none' ? 'Open' : enc),
						E('td', { 'class': 'td' }, inf.channel != null ? inf.channel : '-'),
						E('td', { 'class': 'td' }, (inf.htmode || '-').replace(/^(VHT|HT)/, '') + (inf.htmode ? ' MHz' : '')),
						E('td', { 'class': 'td' }, inf.country ? (inf.country + (inf.country === 'PA' ? ' - Panama' : '')) : '-'),
						E('td', { 'class': 'td' }, (inf.txpower != null ? inf.txpower + ' dBm' : '-') + (uci.get('wireless', i.radio, 'txpower') ? ' (target ' + uci.get('wireless', i.radio, 'txpower') + ' dBm)' : '')),
						E('td', { 'class': 'td' }, String(i.clients))
					]);
				}) : E('tr', {}, E('td', { 'colspan': 7 }, E('em', 'No active wireless interfaces (radios may still be starting).'))));
			});
		}
		poll.add(refresh, 10);
		refresh();

		wrap.appendChild(E('h2', 'WrtMax – Network Overview'));
		wrap.appendChild(E('div', { 'class': 'cbi-section' }, [ E('h3', 'Network'), net ]));
		wrap.appendChild(E('div', { 'class': 'cbi-section' }, [ E('h3', 'Wi-Fi'), wt,
			E('p', { 'class': 'cbi-section-descr' }, 'TX power is a target; the driver limits it to the regulatory domain and the radio calibration.') ]));
		return wrap;
	},
	handleSave: null, handleSaveApply: null, handleReset: null
});
