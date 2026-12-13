'use strict';
'require view';
'require uci';
'require ui';
'require fs';

function inp(val, type) { return E('input', { 'class': 'cbi-input-text', type: type || 'text', value: val == null ? '' : val }); }
function chk(on) { return E('input', { type: 'checkbox', checked: on ? '' : null }); }
function field(label, el, hint) {
	return E('div', { 'class': 'cbi-value' }, [ E('label', { 'class': 'cbi-value-title' }, label),
		E('div', { 'class': 'cbi-value-field' }, [ el, hint ? E('div', { 'class': 'cbi-value-description' }, hint) : '' ]) ]);
}

return view.extend({
	load: function() { return Promise.all([ uci.load('system'), uci.load('network'), uci.load('wireless') ]); },

	render: function() {
		var root = E('div', { 'class': 'cbi-map' }), sys = uci.sections('system', 'system')[0]['.name'];
		root.appendChild(E('h2', 'WrtMax – Advanced Settings'));

		/* system */
		var host = inp(uci.get('system', sys, 'hostname')), tz = inp(uci.get('system', sys, 'timezone') || 'UTC'), zn = inp(uci.get('system', sys, 'zonename'));
		var ntpSec = uci.sections('system', 'timeserver')[0] ? uci.sections('system', 'timeserver')[0]['.name'] : null;
		var ntp = inp(ntpSec ? L.toArray(uci.get('system', ntpSec, 'server')).join(' ') : '');
		root.appendChild(E('div', { 'class': 'cbi-section' }, [ E('h3', 'System'), field('Hostname', host), field('Time zone (POSIX)', tz, 'e.g. UTC, EST5, <+03>-3'), field('Zone name', zn, 'Optional, e.g. America/Panama'), field('NTP servers', ntp, 'Space separated.') ]));

		/* LAN */
		var br = null; uci.sections('network', 'device', function(s) { if (s.name === 'br-lan') br = s['.name']; });
		var stp = chk(br && uci.get('network', br, 'stp') === '1'), igmp = chk(br && uci.get('network', br, 'igmp_snooping') === '1'), mtu = inp(uci.get('network', 'lan', 'mtu'), 'number');
		root.appendChild(E('div', { 'class': 'cbi-section' }, [ E('h3', 'LAN bridge'), field('Spanning tree (STP)', stp, 'Enable only if other bridges can create loops.'), field('IGMP snooping', igmp), field('MTU', mtu, 'Empty = default (1500).') ]));

		/* radios */
		var rad = [];
		var box = E('div', { 'class': 'cbi-section' }, E('h3', 'Radios and roaming'));
		uci.sections('wireless', 'wifi-device', function(r) {
			var id = r['.name'], ap = null; uci.sections('wireless', 'wifi-iface', function(s) { if (!ap && s.device === id && (s.mode || 'ap') === 'ap') ap = s['.name']; });
			var o = { id: id, ap: ap, beacon: inp(r.beacon_int, 'number'), noscan: chk(r.noscan === '1'), legacy: chk(r.legacy_rates === '1'),
				r: chk(ap && uci.get('wireless', ap, 'ieee80211r') === '1'), md: inp(ap && uci.get('wireless', ap, 'mobility_domain') || 'a1b2'),
				k: chk(ap && uci.get('wireless', ap, 'ieee80211k') === '1'), v: chk(ap && uci.get('wireless', ap, 'bss_transition') === '1'), dtim: inp(ap && uci.get('wireless', ap, 'dtim_period'), 'number') };
			rad.push(o);
			box.appendChild(E('h4', id + ' (' + (r.band || '?') + ')'));
			[ [ 'Beacon interval (ms)', o.beacon ], [ 'DTIM period', o.dtim ], [ 'Do not coexist-scan (noscan)', o.noscan ], [ 'Legacy 802.11b rates', o.legacy ],
			  [ '802.11r fast roaming', o.r ], [ 'Mobility domain (4 hex)', o.md ], [ '802.11k neighbor reports', o.k ], [ '802.11v BSS transition', o.v ] ].forEach(function(f) { box.appendChild(field(f[0], f[1])); });
		});
		root.appendChild(box);

		/* tools */
		root.appendChild(E('div', { 'class': 'cbi-section' }, [ E('h3', 'Maintenance'),
			E('p', [ E('a', { 'class': 'cbi-button', href: L.url('admin/system/flash') }, 'Backup / Flash firmware'), ' ',
				E('button', { 'class': 'cbi-button cbi-button-negative', click: ui.createHandlerFn(this, function() {
					if (!confirm('Re-apply the WrtMax factory Wi-Fi defaults (open AbduRaheem_2G / AbduRaheem_5G)?')) return;
					return fs.exec('/usr/libexec/wrtmax-wifi-defaults', [ '--force' ]).then(function() { ui.addNotification(null, E('p', 'Wi-Fi defaults restored.'), 'info'); });
				}) }, 'Restore WrtMax Wi-Fi defaults') ]) ]));

		root.appendChild(E('div', { 'class': 'cbi-page-actions' }, E('button', { 'class': 'cbi-button cbi-button-apply', click: ui.createHandlerFn(this, function() {
			if (!/^[A-Za-z0-9][A-Za-z0-9_-]{0,62}$/.test(host.value)) return ui.addNotification(null, E('p', 'Invalid hostname.'), 'danger');
			for (var i = 0; i < rad.length; i++) if (rad[i].r.checked && !/^[0-9a-fA-F]{4}$/.test(rad[i].md.value)) return ui.addNotification(null, E('p', 'Mobility domain must be 4 hex digits.'), 'danger');
			uci.set('system', sys, 'hostname', host.value); uci.set('system', sys, 'timezone', tz.value || 'UTC');
			if (zn.value) uci.set('system', sys, 'zonename', zn.value); else uci.unset('system', sys, 'zonename');
			if (ntp.value.trim()) { if (!ntpSec) ntpSec = uci.add('system', 'timeserver', 'ntp'); uci.set('system', ntpSec, 'server', ntp.value.trim().split(/\s+/)); }
			if (br) { uci.set('network', br, 'stp', stp.checked ? '1' : '0'); uci.set('network', br, 'igmp_snooping', igmp.checked ? '1' : '0'); }
			if (mtu.value) uci.set('network', 'lan', 'mtu', mtu.value); else uci.unset('network', 'lan', 'mtu');
			var put = function(c, s, o, v, on) { if (on) uci.set(c, s, o, v); else uci.unset(c, s, o); };
			rad.forEach(function(o) {
				put('wireless', o.id, 'beacon_int', o.beacon.value, o.beacon.value); put('wireless', o.id, 'noscan', '1', o.noscan.checked); put('wireless', o.id, 'legacy_rates', '1', o.legacy.checked);
				if (!o.ap) return;
				put('wireless', o.ap, 'dtim_period', o.dtim.value, o.dtim.value);
				put('wireless', o.ap, 'ieee80211r', '1', o.r.checked); put('wireless', o.ap, 'mobility_domain', o.md.value, o.r.checked);
				put('wireless', o.ap, 'ft_over_ds', '0', o.r.checked); put('wireless', o.ap, 'ft_psk_generate_local', '1', o.r.checked);
				put('wireless', o.ap, 'ieee80211k', '1', o.k.checked); put('wireless', o.ap, 'bss_transition', '1', o.v.checked);
			});
			return uci.save().then(function() { return ui.changes.apply(true); });
		}) }, 'Save & Apply')));
		return root;
	},
	handleSave: null, handleSaveApply: null, handleReset: null
});
