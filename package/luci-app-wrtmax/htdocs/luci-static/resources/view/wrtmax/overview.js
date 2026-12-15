'use strict';
'require view';
'require rpc';
'require poll';
'require wrtmax.common as wm';

const callStatus = rpc.declare({ object: 'wrtmax', method: 'status', expect: { '': {} } });
const callWireless = rpc.declare({ object: 'luci-rpc', method: 'getWirelessDevices', expect: { '': {} } });
const callInfo = rpc.declare({ object: 'iwinfo', method: 'info', params: [ 'device' ], expect: { '': {} } });
const callAssoc = rpc.declare({ object: 'iwinfo', method: 'assoclist', params: [ 'device' ], expect: { results: [] } });

function bytes(n) {
	const units = [ 'B', 'KiB', 'MiB', 'GiB', 'TiB' ];
	let i = 0;
	while (n >= 1024 && i < units.length - 1) { n /= 1024; i++; }
	return n.toFixed(i ? 1 : 0) + ' ' + units[i];
}

function duration(s) {
	const d = Math.floor(s / 86400), h = Math.floor(s % 86400 / 3600), m = Math.floor(s % 3600 / 60);
	return (d ? d + 'd ' : '') + h + 'h ' + m + 'm';
}

function security(enc) {
	if (!enc || enc === 'none')
		return _('Open');
	return ({ 'psk2': 'WPA2', 'sae': 'WPA3', 'sae-mixed': 'WPA2/WPA3', 'owe': 'OWE' })[enc] || enc;
}

return view.extend({
	handleSave: null,
	handleSaveApply: null,
	handleReset: null,
	previous: null,

	collect() {
		return Promise.all([ callStatus(), L.resolveDefault(callWireless(), {}) ]).then(([ status, radios ]) => {
			const ifaces = [];
			Object.keys(radios).sort().forEach(name => {
				const radio = radios[name];
				if (!radio.interfaces || !radio.interfaces.length)
					ifaces.push({ radio: radio, iface: null });
				else
					radio.interfaces.forEach(i => ifaces.push({ radio: radio, iface: i }));
			});
			return Promise.all(ifaces.map(x => !x.iface || !x.iface.ifname ? Promise.resolve(x) :
				Promise.all([ L.resolveDefault(callInfo(x.iface.ifname), {}), L.resolveDefault(callAssoc(x.iface.ifname), []) ])
					.then(([ info, assoc ]) => Object.assign(x, { info: info, assoc: assoc }))
			)).then(wifi => ({ status: status, wifi: wifi }));
		});
	},

	wifiCard(x) {
		const conf = x.radio.config || {}, iface = x.iface || {}, set = iface.config || {}, info = x.info || {};
		const up = !!(x.radio.up && iface.ifname);
		const band = ({ '2g': '2.4 GHz', '5g': '5 GHz' })[conf.band] || conf.band;
		return wm.card('%s · %s'.format(band || _('Radio'), set.mode || 'ap'), [
			E('p', wm.badge(up ? _('Active') : _('Down'), up ? 'ok' : 'bad')),
			wm.kv([
				[ 'SSID', set.ssid || set.mesh_id ],
				[ _('Security'), security(set.encryption) ],
				[ _('Channel'), info.channel ? String(info.channel) : (conf.channel ? conf.channel + ' ' + _('(configured)') : null) ],
				[ _('Bandwidth'), info.htmode || (conf.htmode ? conf.htmode + ' ' + _('(configured)') : null) ],
				[ _('Country'), info.country || conf.country ],
				[ _('TX power'), info.txpower != null ? info.txpower + ' dBm ' + _('(reported)') : null ],
				[ _('Clients'), up ? String((x.assoc || []).length) : null ]
			])
		]);
	},

	body(data) {
		const s = data.status;
		const prev = this.previous;
		let cpu = null, down = null, upload = null;
		const t = s.bridge && s.bridge.traffic;
		if (prev) {
			const total = s.cpu.total - prev.cpu.total;
			if (total > 0)
				cpu = Math.round(100 * (1 - (s.cpu.idle - prev.cpu.idle) / total));
			const secs = (Date.now() - prev.time) / 1000;
			if (t && prev.traffic && secs > 0) {
				down = Math.max(0, (t.tx - prev.traffic.tx) / secs);
				upload = Math.max(0, (t.rx - prev.traffic.rx) / secs);
			}
		}
		this.previous = { cpu: s.cpu, traffic: t, time: Date.now() };

		const used = s.memory.total ? Math.round(100 * (1 - s.memory.available / s.memory.total)) : 0;
		const stat = (label, value, meter) => E('section', { 'class': 'wm-card wm-stat' }, [
			E('small', label), E('b', value),
			meter === undefined ? E([]) : E('div', { 'class': 'wm-meter' }, E('i', { 'style': 'width:%d%%'.format(meter) }))
		]);
		const clients = data.wifi.reduce((n, x) => n + (x.assoc || []).length, 0);
		const net = s.network || {};

		return E('div', [
			E('div', { 'class': 'wm-stats' }, [
				stat(_('Uptime'), duration(s.uptime)),
				stat(_('CPU usage'), cpu === null ? '…' : cpu + '%', cpu || 0),
				stat(_('RAM usage'), used + '%', used),
				stat(_('Wireless clients'), String(clients))
			]),
			E('div', { 'class': 'wm-grid' }, [
				wm.card(_('Router'), [ wm.kv([
					[ _('Model'), s.model ],
					[ _('Hostname'), s.hostname ],
					[ _('Management IP'), net.ipaddr ],
					[ _('Subnet mask'), net.netmask ],
					[ _('Operating mode'), s.wan_present ? _('WAN interface configured') : _('Access point / bridge') ],
					[ _('DHCP server'), s.dhcp.server_running ? wm.badge(_('Running'), 'warn') :
						wm.badge(s.dhcp.server_installed ? _('Stopped') : _('Not installed'), 'ok') ]
				]) ]),
				wm.card(_('Ethernet ports'), [
					E('div', { 'class': 'wm-ports' }, s.ports.map((p, i) => E('div', { 'class': 'wm-port' + (p.carrier ? ' on' : '') }, [
						'LAN ' + (i + 1),
						E('small', p.missing ? _('absent') : p.carrier ? (p.speed > 0 ? p.speed + ' Mb' : _('up')) : _('no link'))
					]))),
					wm.kv([
						[ _('Bridge br-lan'), s.bridge.present ? wm.badge(_('Present'), 'ok') : wm.badge(_('Missing'), 'bad') ],
						[ _('Members'), (s.bridge.members || []).slice().sort().join(', ') ]
					])
				]),
				wm.card(_('Traffic (br-lan)'), [ wm.kv([
					[ _('Received'), t ? bytes(t.rx) : null ],
					[ _('Sent'), t ? bytes(t.tx) : null ],
					[ _('Download rate'), down === null ? '…' : bytes(down) + '/s' ],
					[ _('Upload rate'), upload === null ? '…' : bytes(upload) + '/s' ]
				]), E('p', { 'class': 'wm-note' }, _('Counters of traffic to and from the router itself; hardware-switched traffic between ports is not included.')) ])
			]),
			E('div', { 'class': 'wm-grid' }, data.wifi.length ? data.wifi.map(x => this.wifiCard(x)) :
				[ wm.card(_('Wireless'), [ E('p', _('No radio detected.')) ]) ]),
			wm.card(_('Hosts seen on the LAN'), [
				s.neighbours.length ? E('ul', { 'class': 'wm-list' }, s.neighbours.map(n => E('li', [ E('span', n.ip), E('span', n.mac) ]))) :
					E('p', _('None yet. Only hosts that recently talked to the router are listed.'))
			])
		]);
	},

	load() {
		return Promise.all([ this.collect(), wm.pendingBanner() ]);
	},

	render([ data, banner ]) {
		const box = E('div', this.body(data));
		poll.add(() => this.collect().then(d => L.dom.content(box, this.body(d))), 3);
		return E([], [ E('h2', _('Network Overview')), banner, box ]);
	}
});
