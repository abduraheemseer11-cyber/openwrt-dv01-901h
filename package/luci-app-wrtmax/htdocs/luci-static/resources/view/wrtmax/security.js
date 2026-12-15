'use strict';
'require view';
'require rpc';
'require uci';
'require wrtmax.common as wm';

const callStatus = rpc.declare({ object: 'wrtmax', method: 'status', expect: { '': {} } });
const callSetPassword = rpc.declare({ object: 'luci', method: 'setPassword', params: [ 'username', 'password' ], expect: { result: false } });

return view.extend({
	handleSave: null,
	handleSaveApply: null,
	handleReset: null,

	load() {
		return Promise.all([ callStatus(), uci.load('dropbear'), uci.load('firewall'), uci.load('wireless'), wm.pendingBanner() ]);
	},

	render([ status, , , , banner ]) {
		const pw1 = wm.field(_('New password'), { type: 'password' });
		const pw2 = wm.field(_('Confirm password'), { type: 'password' });
		const ssh = uci.sections('dropbear', 'dropbear')[0] || {};
		const ap = uci.sections('wireless', 'wifi-iface').filter(s => (s.mode || 'ap') === 'ap')[0] || {};
		const f = {
			ssh_enabled: wm.field(_('SSH server enabled'), { type: 'checkbox', value: ssh.enable !== '0' }),
			ssh_port: wm.field(_('SSH port'), { type: 'number', value: ssh.Port || '22' }),
			ssh_password: wm.field(_('Allow SSH password login'), { type: 'checkbox', value: ssh.PasswordAuth !== 'off' }),
			allow_cidrs: wm.field(_('Allowed management addresses / CIDR (empty = any)'), { type: 'textarea',
				placeholder: '192.168.1.0/24', value: L.toArray(uci.get('firewall', 'wrtmax_mgmt_allow', 'src_ip')).join('\n') }),
			macfilter: wm.field(_('Wi-Fi MAC filtering'), { type: 'select',
				choices: [ [ 'disable', _('Off') ], [ 'allow', _('Allow List') ], [ 'deny', _('Deny List') ] ], value: ap.macfilter || 'disable' }),
			maclist: wm.field(_('MAC addresses, one per line'), { type: 'textarea', value: L.toArray(ap.maclist).join('\n') }),
			isolate: wm.field(_('Client isolation on all access points'), { type: 'checkbox', value: ap.isolate === '1' })
		};

		const setPassword = ev => {
			ev.preventDefault();
			const a = pw1.input.value, b = pw2.input.value;
			if (a.length < 8)
				return wm.note(_('Use at least 8 characters.'), 'danger');
			if (a !== b)
				return wm.note(_('The passwords do not match.'), 'danger');
			return callSetPassword('root', a).then(ok => {
				pw1.input.value = pw2.input.value = '';
				wm.note(ok ? _('Root password changed.') : _('The password could not be changed.'), ok ? 'info' : 'danger');
			});
		};

		return E([], [
			E('h2', _('Security')),
			banner,
			status.root_password_empty ? E('div', { 'class': 'alert-message warning' }, _('The root password is empty. Set one below.')) : E([]),
			wm.card(_('Root password'), [
				E('div', { 'class': 'wm-form' }, [ pw1.node, pw2.node ]),
				E('div', { 'class': 'wm-actions' }, E('button', { 'class': 'btn cbi-button-apply', 'click': setPassword }, _('Change password')))
			]),
			E('div', { 'style': 'height:16px' }),
			wm.card(_('Access control'), [
				E('div', { 'class': 'wm-form' }, Object.values(f).map(x => x.node)),
				E('p', { 'class': 'wm-note' }, _('Address restrictions cover the web interface and SSH. If you lock yourself out, the change is undone after 90 seconds.')),
				E('div', { 'class': 'wm-actions' }, E('button', { 'class': 'btn cbi-button-apply', 'click': ev => {
					ev.preventDefault();
					const v = {};
					for (const k in f)
						v[k] = f[k].value();
					v.allow_cidrs = wm.lines(v.allow_cidrs);
					v.maclist = wm.lines(v.maclist);
					return wm.apply([ { section: 'security', values: v } ]);
				} }, _('Save and apply')))
			])
		]);
	}
});
