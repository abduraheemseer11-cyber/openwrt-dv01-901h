'use strict';
'require view';
'require rpc';
'require uci';
'require ui';
'require wrtmax.common as wm';

const callStatus = rpc.declare({ object: 'wrtmax', method: 'status', expect: { '': {} } });
const callCaps = rpc.declare({ object: 'wrtmax', method: 'capabilities', expect: { '': {} } });
const callZones = rpc.declare({ object: 'luci', method: 'getTimezones', expect: { '': {} } });

return view.extend({
	handleSave: null,
	handleSaveApply: null,
	handleReset: null,

	load() {
		return Promise.all([ callStatus(), callCaps(), L.resolveDefault(callZones(), {}), uci.load('system'),
			uci.load('network'), uci.load('wireless'), wm.pendingBanner() ]);
	},

	render([ status, caps, zones, , , , banner ]) {
		const sys = uci.sections('system', 'system')[0] || {};
		const br = uci.sections('network', 'device').filter(s => s.name === 'br-lan')[0] || {};
		const radios = uci.sections('wireless', 'wifi-device');
		const dev = radios[0] || {};
		const g2 = radios.filter(s => s.band === '2g')[0] || {};
		const ap = uci.sections('wireless', 'wifi-iface').filter(s => (s.mode || 'ap') === 'ap')[0] || {};
		const names = Object.keys(zones).sort();
		if (names.indexOf('UTC') < 0)
			names.unshift('UTC');

		const system = {
			hostname: wm.field(_('Hostname'), { value: sys.hostname }),
			zonename: wm.field(_('Zone name'), { type: 'select', choices: names, value: sys.zonename || 'UTC' }),
			timezone: wm.field(_('Time zone string'), { value: sys.timezone || 'UTC' }),
			ntp: wm.field(_('NTP servers'), { type: 'textarea', value: L.toArray(uci.get('system', 'ntp', 'server')).join('\n') })
		};
		system.zonename.input.addEventListener('change', () => {
			const z = zones[system.zonename.value()];
			system.timezone.input.value = z ? z.tzstring : 'UTC';
		});
		const bridge = {
			stp: wm.field('STP', { type: 'checkbox', value: br.stp === '1' }),
			igmp_snooping: wm.field('IGMP Snooping', { type: 'checkbox', value: br.igmp_snooping === '1' }),
			mtu: wm.field('MTU', { type: 'number', value: br.mtu || '1500' })
		};
		const wifi = {
			beacon_int: wm.field(_('Beacon interval'), { type: 'number', value: dev.beacon_int || '100' }),
			dtim_period: wm.field(_('DTIM period'), { type: 'number', value: ap.dtim_period || '2' }),
			noscan: wm.field(_('Noscan (keep 40 MHz)'), { type: 'checkbox', value: dev.noscan === '1' }),
			legacy_rates: wm.field(_('802.11b legacy rates (2.4 GHz)'), { type: 'checkbox', value: g2.legacy_rates === '1' }),
			ieee80211r: wm.field('802.11r', { type: 'checkbox', value: ap.ieee80211r === '1', disabled: !caps.r }),
			mobility_domain: wm.field(_('Mobility domain (4 hex)'), { value: ap.mobility_domain || 'a1b2' }),
			ieee80211k: wm.field('802.11k', { type: 'checkbox', value: ap.ieee80211k === '1' }),
			ieee80211v: wm.field('802.11v (BSS transition)', { type: 'checkbox', value: ap.bss_transition === '1' })
		};
		const grid = f => E('div', { 'class': 'wm-form' }, Object.values(f).map(x => x.node));
		const flash = E('a', { 'class': 'btn cbi-button', 'href': L.url('admin/system/flash') }, _('Open backup / restore / upgrade'));

		return E([], [
			E('h2', _('Advanced Settings')),
			banner,
			E('div', { 'class': 'wm-grid' }, [
				wm.card(_('System'), [ grid(system) ]),
				wm.card(_('LAN bridge'), [ grid(bridge) ])
			]),
			wm.card(_('Wireless and roaming'), [ grid(wifi) ]),
			E('div', { 'class': 'wm-actions' }, E('button', { 'class': 'btn cbi-button-apply', 'click': ev => {
				ev.preventDefault();
				const v = {};
				[ system, bridge, wifi ].forEach(g => { for (const k in g) v[k] = g[k].value(); });
				v.ntp = wm.lines(v.ntp);
				return wm.apply([ { section: 'advanced', values: v } ]);
			} }, _('Save and apply'))),
			E('div', { 'style': 'height:16px' }),
			wm.card(_('Maintenance'), [
				E('p', _('Configuration backup and restore, flash partition backup and firmware upgrade use the standard LuCI page.')),
				status.flashable ? E([]) : E('p', wm.badge(_('Firmware upgrade is blocked: this build has no verified flash layout'), 'warn')),
				E('div', { 'class': 'wm-actions' }, [
					flash,
					E('button', { 'class': 'btn cbi-button-remove', 'click': ev => {
						ev.preventDefault();
						ui.showModal(_('Restore default Wi-Fi'), [
							E('p', _('Both networks return to AbduRaheem_2G and AbduRaheem_5G with no password.')),
							E('div', { 'class': 'right' }, [
								E('button', { 'class': 'btn', 'click': ui.hideModal }, _('Cancel')), ' ',
								E('button', { 'class': 'btn cbi-button-negative', 'click': () => {
									ui.hideModal();
									return wm.apply([ { section: 'wifi_defaults' } ]);
								} }, _('Restore'))
							])
						]);
					} }, _('Restore default Wi-Fi settings'))
				])
			])
		]);
	}
});
