'use strict';
'require view';
'require rpc';
'require uci';
'require wrtmax.common as wm';

const callCaps = rpc.declare({ object: 'wrtmax', method: 'capabilities', expect: { '': {} } });
const PORTS = [ 'lan1', 'lan2', 'lan3', 'lan4', 'lan5' ];
const ENC = () => [ [ 'none', _('Open (no password)') ], [ 'psk2', 'WPA2' ], [ 'sae', 'WPA3' ], [ 'sae-mixed', 'WPA2/WPA3' ], [ 'owe', _('OWE (encrypted open)') ] ];
const BANDS = [ [ '2g', '2.4 GHz' ], [ '5g', '5 GHz' ] ];
const CHANNELS = {
	'2g': [ 'auto', '1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11' ],
	'5g': [ 'auto', '36', '40', '44', '48', '52', '56', '60', '64', '100', '104', '108', '112', '116', '132', '136', '140', '149', '153', '157', '161', '165' ]
};
const WIDTHS = {
	'2g': [ [ 'HT20', '20 MHz' ], [ 'HT40', '40 MHz' ] ],
	'5g': [ [ 'HT20', '20 MHz (n)' ], [ 'HT40', '40 MHz (n)' ], [ 'VHT20', '20 MHz' ], [ 'VHT40', '40 MHz' ], [ 'VHT80', '80 MHz' ] ]
};

function radio(band) {
	return uci.sections('wireless', 'wifi-device').filter(s => s.band === band)[0];
}

function apIface(r) {
	return r && uci.sections('wireless', 'wifi-iface').filter(s => s.device === r['.name'] && (s.mode || 'ap') === 'ap')[0];
}

function bandOf(deviceName) {
	const d = uci.get('wireless', deviceName);
	return d ? d.band : null;
}

function form(fields) {
	return E('div', { 'class': 'wm-form' }, Object.values(fields).map(f => f.node));
}

function values(fields) {
	const out = {};
	for (const k in fields)
		out[k] = fields[k].value();
	return out;
}

function button(label, handler, disabled) {
	const b = E('button', { 'class': 'btn cbi-button-apply', 'click': ev => {
		ev.preventDefault();
		b.disabled = true;
		return Promise.resolve(handler()).finally(() => b.disabled = false);
	} }, label);
	b.disabled = !!disabled;
	return E('div', { 'class': 'wm-actions' }, [ b ]);
}

return view.extend({
	handleSave: null,
	handleSaveApply: null,
	handleReset: null,

	load() {
		return Promise.all([ uci.load('network'), uci.load('wireless'), callCaps(), wm.pendingBanner() ]);
	},

	accessPoint() {
		const lan = {
			ipaddr: wm.field(_('Management IP'), { value: uci.get('network', 'lan', 'ipaddr') }),
			netmask: wm.field(_('Subnet mask'), { value: uci.get('network', 'lan', 'netmask') }),
			gateway: wm.field(_('Gateway (optional)'), { value: uci.get('network', 'lan', 'gateway') }),
			dns: wm.field(_('DNS servers (optional)'), { value: L.toArray(uci.get('network', 'lan', 'dns')).join(' ') })
		};
		const first = radio('2g') || radio('5g');
		const country = wm.field(_('Country code'), { value: (first && first.country) || 'PA' });
		const radios = {};

		const cards = BANDS.map(([ band, title ]) => {
			const r = radio(band), i = apIface(r) || {};
			if (!r)
				return wm.card(title, [ E('p', _('Radio not detected.')) ]);
			const f = radios[band] = {
				enabled: wm.field(_('Radio enabled'), { type: 'checkbox', value: r.disabled !== '1' }),
				ssid: wm.field('SSID', { value: i.ssid }),
				encryption: wm.field(_('Encryption'), { type: 'select', choices: ENC(), value: i.encryption || 'none' }),
				key: wm.field(_('Password'), { type: 'password', value: i.key }),
				channel: wm.field(_('Channel'), { type: 'select', choices: CHANNELS[band], value: r.channel }),
				htmode: wm.field(_('Bandwidth'), { type: 'select', choices: WIDTHS[band], value: r.htmode }),
				txpower: wm.field(_('TX power target (dBm)'), { type: 'number', value: r.txpower || '30' }),
				hidden: wm.field(_('Hide SSID'), { type: 'checkbox', value: i.hidden === '1' }),
				isolate: wm.field(_('Client isolation'), { type: 'checkbox', value: i.isolate === '1' })
			};
			return wm.card(title, [ form(f) ]);
		});

		return E('div', [
			wm.card(_('Access Point / Bridge'), [ form(lan), form({ country: country }) ]),
			E('div', { 'class': 'wm-grid', 'style': 'margin-top:16px' }, cards),
			E('p', { 'class': 'wm-note' }, _('TX power is a target. The driver and the country rules limit the real output; see Network Overview for the reported value.')),
			button(_('Save and apply'), () => {
				const net = values(lan);
				net.dns = wm.lines(net.dns);
				const wifi = { country: country.value() };
				for (const band in radios)
					wifi[band] = values(radios[band]);
				const steps = [ { section: 'network', values: net } ];
				if (Object.keys(radios).length)
					steps.push({ section: 'wifi', values: wifi });
				return wm.apply(steps, net.ipaddr !== uci.get('network', 'lan', 'ipaddr') ? net.ipaddr : null);
			})
		]);
	},

	mesh(caps) {
		const m = uci.get('wireless', 'wrtmax_mesh') || {};
		const f = {
			enabled: wm.field(_('Enable 802.11s mesh'), { type: 'checkbox', value: !!m.device }),
			band: wm.field(_('Radio'), { type: 'select', choices: BANDS, value: bandOf(m.device) || '5g' }),
			mesh_id: wm.field(_('Mesh ID'), { value: m.mesh_id || 'WrtMax-Mesh' }),
			key: wm.field(_('Mesh password (WPA3-SAE)'), { type: 'password', value: m.key })
		};
		const ok = caps.mesh && caps.sae;
		return wm.card(_('802.11s Mesh'), [
			ok ? E([]) : E('p', wm.badge(_('The driver or wpad does not report encrypted mesh support'), 'bad')),
			form(f),
			E('p', { 'class': 'wm-note' }, _('The access point stays active on the same radio and shares its channel. All mesh nodes must use the same channel.')),
			button(_('Save and apply'), () => wm.apply([ { section: 'mesh', values: values(f) } ]), !ok)
		]);
	},

	wds(caps) {
		const sta = uci.get('wireless', 'wrtmax_sta') || {};
		const ap = uci.sections('wireless', 'wifi-iface').filter(s => s.wds === '1' && (s.mode || 'ap') === 'ap')[0];
		const f = {
			mode: wm.field(_('WDS mode'), { type: 'select', choices: [ [ 'off', _('Off') ], [ 'ap', 'WDS AP' ], [ 'client', _('WDS Client') ] ],
				value: sta.device ? 'client' : ap ? 'ap' : 'off' }),
			band: wm.field(_('Radio'), { type: 'select', choices: BANDS, value: bandOf(sta.device || (ap && ap.device)) || '5g' }),
			ssid: wm.field(_('Upstream SSID (client)'), { value: sta.ssid }),
			bssid: wm.field(_('Upstream BSSID (optional)'), { value: sta.bssid }),
			encryption: wm.field(_('Upstream encryption'), { type: 'select', choices: ENC(), value: sta.encryption || 'psk2' }),
			key: wm.field(_('Upstream password'), { type: 'password', value: sta.key })
		};
		return wm.card('WDS', [
			caps.wds ? E([]) : E('p', wm.badge(_('The driver does not report 4-address (WDS) support'), 'bad')),
			form(f),
			E('p', { 'class': 'wm-note' }, _('In client mode the radio follows the upstream channel. Both ends must support WDS.')),
			button(_('Save and apply'), () => wm.apply([ { section: 'wds', values: values(f) } ]), !caps.wds)
		]);
	},

	vlan() {
		const current = uci.sections('network', 'bridge-vlan').filter(s => s.device === 'br-lan');
		const lanDev = uci.get('network', 'lan', 'device') || 'br-lan';
		const enabled = wm.field(_('Enable VLAN filtering'), { type: 'checkbox', value: current.length > 0 });
		const mgmt = wm.field(_('Management VLAN ID'), { type: 'number', value: lanDev.split('.')[1] || '1' });
		const rows = [];
		const list = E('div');

		const addRow = (id, ports) => {
			const row = { id: wm.field(_('VLAN ID (1-4094)'), { type: 'number', value: id }), ports: {} };
			PORTS.forEach((p, n) => row.ports[p] = wm.field('LAN ' + (n + 1), { type: 'select',
				choices: [ [ 'x', _('Excluded') ], [ 'u', _('Untagged') ], [ 't', _('Tagged') ] ], value: ports[p] || 'x' }));
			const node = E('div', { 'class': 'wm-card', 'style': 'margin-bottom:12px' }, [
				form({ id: row.id }), form(row.ports),
				E('div', { 'class': 'wm-actions' }, E('button', { 'class': 'btn cbi-button-remove', 'click': ev => {
					ev.preventDefault();
					rows.splice(rows.indexOf(row), 1);
					node.remove();
				} }, _('Remove VLAN')))
			]);
			rows.push(row);
			list.appendChild(node);
		};

		current.forEach(s => {
			const ports = {};
			L.toArray(s.ports).forEach(spec => {
				const [ name, flags ] = spec.split(':');
				ports[name] = flags && flags.indexOf('t') >= 0 ? 't' : 'u';
			});
			addRow(s.vlan, ports);
		});
		if (!current.length)
			addRow('1', { lan1: 'u', lan2: 'u', lan3: 'u', lan4: 'u', lan5: 'u' });

		const wireless = {};
		BANDS.forEach(([ band, title ]) => {
			const i = apIface(radio(band));
			if (!i)
				return;
			const match = /^wrtmax_v(\d+)$/.exec(i.network || '');
			wireless[band] = wm.field(_('%s Wi-Fi VLAN (empty = management)').format(title), { type: 'number', value: match ? match[1] : '' });
		});

		return wm.card('VLAN', [
			form({ enabled: enabled, management: mgmt }),
			list,
			E('div', { 'class': 'wm-actions' }, E('button', { 'class': 'btn', 'click': ev => { ev.preventDefault(); addRow('', {}); } }, _('Add VLAN'))),
			form(wireless),
			E('p', { 'class': 'wm-note' }, _('Keep at least one port that your computer can reach in the management VLAN. Unconfirmed changes are undone after 90 seconds.')),
			button(_('Save and apply'), () => wm.apply([ { section: 'vlan', values: {
				enabled: enabled.value(), management: mgmt.value(), wireless: values(wireless),
				vlans: rows.map(r => ({ id: r.id.value(), ports: values(r.ports) }))
			} } ]))
		]);
	},

	render([ , , caps, banner ]) {
		const tabs = [
			[ _('Access Point / Bridge'), this.accessPoint() ],
			[ _('802.11s Mesh'), this.mesh(caps) ],
			[ 'WDS', this.wds(caps) ],
			[ 'VLAN', this.vlan() ]
		];
		const buttons = tabs.map(([ title ], n) => E('button', { 'type': 'button', 'click': () => select(n) }, title));
		const select = n => tabs.forEach(([ , node ], i) => {
			node.style.display = i === n ? '' : 'none';
			buttons[i].classList.toggle('active', i === n);
		});
		select(0);
		return E([], [ E('h2', _('Quick Setup')), banner, E('div', { 'class': 'wm-tabs' }, buttons) ].concat(tabs.map(t => t[1])));
	}
});
