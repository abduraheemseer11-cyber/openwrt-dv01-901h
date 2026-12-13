'use strict';
'require view';
'require uci';
'require ui';
'require rpc';
'require fs';

var callSetPassword = rpc.declare({ object: 'luci', method: 'setPassword', params: [ 'username', 'password' ], expect: { result: false } });

function inp(val, type) { return E('input', { 'class': 'cbi-input-text', type: type || 'text', value: val || '' }); }
function chk(on) { return E('input', { type: 'checkbox', checked: on ? '' : null }); }
function field(label, el, hint) {
	return E('div', { 'class': 'cbi-value' }, [ E('label', { 'class': 'cbi-value-title' }, label),
		E('div', { 'class': 'cbi-value-field' }, [ el, hint ? E('div', { 'class': 'cbi-value-description' }, hint) : '' ]) ]);
}
function isCIDR(s) { var m = /^(\d{1,3}(?:\.\d{1,3}){3})(?:\/(\d{1,2}))?$/.exec(s); return !!m && m[1].split('.').every(function(x) { return +x <= 255; }) && (!m[2] || +m[2] <= 32); }

return view.extend({
	load: function() { return Promise.all([ uci.load('dropbear'), uci.load('firewall'), uci.load('wireless') ]); },

	render: function() {
		var self = this, root = E('div', { 'class': 'cbi-map' });
		var db = null; uci.sections('dropbear', 'dropbear', function(s) { db = db || s['.name']; });
		var g = function(o, d) { var v = db ? uci.get('dropbear', db, o) : null; return v == null ? d : v; };

		/* password */
		var p1 = inp('', 'password'), p2 = inp('', 'password');
		root.appendChild(E('h2', 'WrtMax – Security'));
		root.appendChild(E('div', { 'class': 'cbi-section' }, [ E('h3', 'Administrator password'),
			E('p', { 'class': 'cbi-section-descr' }, 'The default Wi-Fi is open. Set an administrator password so that nobody who joins the network can log in to the router.'),
			field('New password', p1), field('Confirm', p2),
			E('button', { 'class': 'cbi-button cbi-button-save', click: ui.createHandlerFn(this, function() {
				if (!p1.value || p1.value !== p2.value) return ui.addNotification(null, E('p', 'Passwords are empty or do not match.'), 'danger');
				return callSetPassword('root', p1.value).then(function(ok) {
					ui.addNotification(null, E('p', ok ? 'Password changed.' : 'Password change failed.'), ok ? 'info' : 'danger'); p1.value = p2.value = ''; });
			}) }, 'Change password') ]));

		/* ssh + management ACL */
		var sshOn = chk(g('enable', '1') !== '0'), sshPort = inp(g('Port', '22'), 'number'), pwAuth = chk(g('PasswordAuth', 'on') === 'on');
		var allow = uci.get('firewall', 'wrtmax_mgmt_allow', 'src_ip') || '';
		var acl = inp(allow);
		root.appendChild(E('div', { 'class': 'cbi-section' }, [ E('h3', 'Remote administration'),
			field('SSH server enabled', sshOn), field('SSH port', sshPort), field('SSH password login', pwAuth),
			field('Restrict management to', acl, 'IP or CIDR (e.g. 192.168.1.0/24). Only this source can reach SSH/HTTP/HTTPS. Empty = no restriction.') ]));

		/* wifi */
		var ifs = [], wrap = E('div', { 'class': 'cbi-section' }, E('h3', 'Wireless access control'));
		uci.sections('wireless', 'wifi-iface', function(s) {
			if ((s.mode || 'ap') !== 'ap') return;
			var mf = sel(s.macfilter || 'disable'), ml = E('textarea', { 'class': 'cbi-input-textarea', rows: 3, style: 'width:100%' }, L.toArray(s.maclist).join('\n'));
			var iso = chk(s.isolate === '1');
			ifs.push({ n: s['.name'], mf: mf, ml: ml, iso: iso });
			wrap.appendChild(E('h4', s.ssid || s['.name']));
			wrap.appendChild(field('MAC filter', mf)); wrap.appendChild(field('MAC list', ml, 'One MAC per line.')); wrap.appendChild(field('Client isolation', iso));
		});
		function sel(v) { return E('select', { 'class': 'cbi-input-select' }, [ [ 'disable', 'Disabled' ], [ 'allow', 'Allow listed only' ], [ 'deny', 'Block listed' ] ].map(function(o) { return E('option', { value: o[0], selected: o[0] === v ? '' : null }, o[1]); })); }
		root.appendChild(wrap);

		root.appendChild(E('div', { 'class': 'cbi-page-actions' }, E('button', { 'class': 'cbi-button cbi-button-apply', click: ui.createHandlerFn(this, function() {
			var port = +sshPort.value;
			if (!(port >= 1 && port <= 65535)) return ui.addNotification(null, E('p', 'Invalid SSH port.'), 'danger');
			if (acl.value && !isCIDR(acl.value.trim())) return ui.addNotification(null, E('p', 'Invalid management source (use IP or CIDR).'), 'danger');
			var bad = null;
			ifs.forEach(function(i) { i.ml.value.split(/\s+/).filter(Boolean).forEach(function(m) { if (!/^([0-9A-Fa-f]{2}:){5}[0-9A-Fa-f]{2}$/.test(m)) bad = m; }); });
			if (bad) return ui.addNotification(null, E('p', 'Invalid MAC address: ' + bad), 'danger');
			if (!db) db = uci.add('dropbear', 'dropbear');
			uci.set('dropbear', db, 'Port', String(port)); uci.set('dropbear', db, 'PasswordAuth', pwAuth.checked ? 'on' : 'off');
			uci.set('dropbear', db, 'RootPasswordAuth', pwAuth.checked ? 'on' : 'off'); uci.set('dropbear', db, 'enable', sshOn.checked ? '1' : '0');
			['wrtmax_mgmt_allow', 'wrtmax_mgmt_deny'].forEach(function(n) { if (uci.get('firewall', n)) uci.remove('firewall', n); });
			if (acl.value.trim()) {
				var common = { src: 'lan', proto: 'tcp', dest_port: String(port) + ' 80 443' };
				uci.add('firewall', 'rule', 'wrtmax_mgmt_allow'); uci.add('firewall', 'rule', 'wrtmax_mgmt_deny');
				Object.keys(common).forEach(function(k) { uci.set('firewall', 'wrtmax_mgmt_allow', k, common[k]); uci.set('firewall', 'wrtmax_mgmt_deny', k, common[k]); });
				uci.set('firewall', 'wrtmax_mgmt_allow', 'name', 'WrtMax-Mgmt-Allow'); uci.set('firewall', 'wrtmax_mgmt_allow', 'src_ip', acl.value.trim()); uci.set('firewall', 'wrtmax_mgmt_allow', 'target', 'ACCEPT');
				uci.set('firewall', 'wrtmax_mgmt_deny', 'name', 'WrtMax-Mgmt-Deny'); uci.set('firewall', 'wrtmax_mgmt_deny', 'target', 'DROP');
			}
			ifs.forEach(function(i) {
				uci.set('wireless', i.n, 'macfilter', i.mf.value);
				var l = i.ml.value.split(/\s+/).filter(Boolean);
				if (l.length) uci.set('wireless', i.n, 'maclist', l); else uci.unset('wireless', i.n, 'maclist');
				if (i.iso.checked) uci.set('wireless', i.n, 'isolate', '1'); else uci.unset('wireless', i.n, 'isolate');
			});
			return uci.save().then(function() { return ui.changes.apply(true); });
		}) }, 'Save & Apply')));
		return root;
	},
	handleSave: null, handleSaveApply: null, handleReset: null
});
