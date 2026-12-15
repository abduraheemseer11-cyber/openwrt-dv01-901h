'use strict';
'require baseclass';
'require rpc';
'require ui';

const callApply = rpc.declare({ object: 'wrtmax', method: 'apply', params: [ 'steps' ] });
const callConfirm = rpc.declare({ object: 'wrtmax', method: 'confirm', params: [ 'token' ] });
const callPending = rpc.declare({ object: 'wrtmax', method: 'pending', expect: { '': {} } });

function note(text, type) {
	ui.addNotification(null, E('p', text), type || 'info');
}

return baseclass.extend({
	note: note,

	card(title, children) {
		return E('section', { 'class': 'wm-card' }, [ E('h3', title) ].concat(children));
	},

	kv(rows) {
		const dl = E('dl', { 'class': 'wm-kv' });
		rows.forEach(r => {
			dl.appendChild(E('dt', r[0]));
			dl.appendChild(E('dd', [ r[1] === null || r[1] === undefined || r[1] === '' ? '—' : r[1] ]));
		});
		return dl;
	},

	badge(text, kind) {
		return E('span', { 'class': 'wm-badge ' + (kind || '') }, text);
	},

	/* returns { node, value() } */
	field(label, opts) {
		let input;
		if (opts.type === 'select') {
			input = E('select', {}, opts.choices.map(c => {
				const pair = Array.isArray(c) ? c : [ c, c ];
				return E('option', { 'value': pair[0] }, pair[1]);
			}));
			const current = String(opts.value ?? '');
			if (current && !opts.choices.some(c => String(Array.isArray(c) ? c[0] : c) === current))
				input.appendChild(E('option', { 'value': current }, current));
			input.value = current || input.options[0]?.value || '';
		}
		else if (opts.type === 'checkbox') {
			input = E('input', { 'type': 'checkbox' });
			input.checked = !!opts.value;
		}
		else if (opts.type === 'textarea') {
			input = E('textarea', { 'placeholder': opts.placeholder || '' });
			input.value = opts.value || '';
		}
		else {
			input = E('input', { 'type': opts.type || 'text', 'placeholder': opts.placeholder || '',
				'autocomplete': opts.type === 'password' ? 'new-password' : 'off' });
			input.value = opts.value ?? '';
		}
		if (opts.disabled)
			input.disabled = true;

		const check = opts.type === 'checkbox';
		const node = E('label', { 'class': 'wm-field' + (check ? ' wm-check' : '') + (opts.type === 'textarea' ? ' wide' : '') },
			check ? [ input, E('span', label) ] : [ E('span', label), input ]);
		return { node: node, input: input, value: () => check ? input.checked : input.value.trim() };
	},

	lines(text) {
		return text.split(/[\s,]+/).filter(s => s.length);
	},

	/* Apply with a 90 s safety net on the router. */
	apply(steps, newAddress) {
		return callApply(steps).then(res => {
			if (!res || !res.ok) {
				note((res && res.error) || _('The router rejected the change.'), 'danger');
				return false;
			}

			if (newAddress && newAddress !== window.location.hostname) {
				ui.showModal(_('Management address is changing'), [
					E('p', _('Open the new address within %d seconds, log in and press "Keep changes". Otherwise the old settings are restored.').format(res.seconds)),
					E('p', E('a', { 'href': window.location.protocol + '//' + newAddress + L.url('admin/wrtmax/overview') }, newAddress))
				]);
				return true;
			}

			ui.showModal(_('Applying'), [ E('p', { 'class': 'spinning' },
				_('Waiting for services to restart. If the router stays unreachable the old settings return after %d seconds.').format(res.seconds)) ]);
			return new Promise(resolve => window.setTimeout(() => {
				callConfirm(res.token).then(c => {
					ui.hideModal();
					note(c && c.ok ? _('Settings saved.') : _('Not confirmed; the router will restore the old settings.'), c && c.ok ? 'info' : 'danger');
					resolve(!!(c && c.ok));
				}).catch(() => {
					ui.hideModal();
					note(_('Router unreachable. Reconnect and press "Keep changes" before the timer ends, or wait for the automatic restore.'), 'danger');
					resolve(false);
				});
			}, 12000));
		}).catch(err => {
			note(_('Request failed: %s').format(err.message), 'danger');
			return false;
		});
	},

	/* banner for a change still waiting for confirmation */
	pendingBanner() {
		return callPending().then(p => {
			if (!p.pending)
				return E([]);
			const box = E('div', { 'class': 'wm-banner' }, [
				E('p', _('A configuration change is waiting. It is undone in about %d seconds unless you keep it.').format(p.seconds)),
				E('button', { 'class': 'btn cbi-button-apply', 'click': () => callConfirm(p.token).then(c => {
					box.remove();
					note(c && c.ok ? _('Changes kept.') : _('Too late, the old settings were restored.'));
				}) }, _('Keep changes'))
			]);
			return box;
		});
	}
});
