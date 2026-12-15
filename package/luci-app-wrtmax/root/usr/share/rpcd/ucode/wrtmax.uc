// ubus object "wrtmax" (loaded by rpcd-mod-ucode)
'use strict';

import { cursor } from 'uci';
import { readfile, writefile, popen, lsdir, access } from 'fs';
import { apply, PORTS } from '/usr/share/wrtmax/lib.uc';

const HELPER = '/usr/libexec/wrtmax/rollback';
const PENDING = '/etc/wrtmax/pending';
const ROLLBACK_SECONDS = 90;

function text(path) { return trim(readfile(path) ?? ''); }
function number(path) { return +text(path) || 0; }

function run(cmd) {
	// cmd is always a constant string defined in this file
	let p = popen(cmd, 'r');
	if (!p)
		return '';
	let out = p.read('all') ?? '';
	p.close();
	return out;
}

function netdev(name) {
	let base = '/sys/class/net/' + name;
	if (!access(base))
		return null;
	return {
		name: name,
		up: text(base + '/operstate') == 'up',
		carrier: text(base + '/carrier') == '1',
		speed: number(base + '/speed'),
		rx: number(base + '/statistics/rx_bytes'),
		tx: number(base + '/statistics/tx_bytes')
	};
}

function status() {
	let c = cursor();
	let cpu = split(match(text('/proc/stat'), /^cpu +([0-9 ]+)/)?.[1] ?? '', /\s+/);
	let total = 0;
	for (let v in cpu)
		total += +v;
	let mem = {};
	for (let line in split(text('/proc/meminfo'), '\n')) {
		let m = match(line, /^([A-Za-z]+): +([0-9]+)/);
		if (m)
			mem[m[1]] = +m[2] * 1024;
	}
	let neigh = [];
	for (let line in split(text('/proc/net/arp'), '\n')) {
		let f = split(line, /\s+/);
		if (length(f) >= 6 && f[2] == '0x2' && match(f[5], /^br-lan/))
			push(neigh, { ip: f[0], mac: uc(f[3]) });
	}
	let dnsmasq = access('/etc/init.d/dnsmasq') != null;
	let odhcpd = access('/etc/init.d/odhcpd') != null;
	return {
		model: text('/tmp/sysinfo/model') || null,
		hostname: text('/proc/sys/kernel/hostname'),
		uptime: int(+split(text('/proc/uptime'), ' ')[0]),
		cpu: { total: total, idle: (+cpu[3] || 0) + (+cpu[4] || 0) },
		memory: { total: mem.MemTotal ?? 0, available: mem.MemAvailable ?? 0 },
		ports: map(PORTS, (p) => netdev(p) ?? { name: p, missing: true }),
		bridge: {
			present: access('/sys/class/net/br-lan') != null,
			members: lsdir('/sys/class/net/br-lan/brif') ?? [],
			traffic: netdev('br-lan')
		},
		dhcp: {
			server_installed: dnsmasq || odhcpd,
			server_running: trim(run('pidof dnsmasq odhcpd 2>/dev/null')) != '',
			lan_ignored: c.get('dhcp', 'lan', 'ignore') == '1' || !dnsmasq
		},
		network: c.get_all('network', 'lan') ?? {},
		wan_present: c.get('network', 'wan') !== null || c.get('network', 'wan6') !== null,
		neighbours: neigh,
		flashable: access('/etc/wrtmax/flashable') != null,
		root_password_empty: !!match(run('grep "^root:" /etc/shadow 2>/dev/null'), /^root::/)
	};
}

function capabilities() {
	let phys = run('iw phy 2>/dev/null');
	return {
		mesh: !!match(phys, /\* mesh point/),
		wds: !!match(phys, /\* AP\/VLAN/),
		sae: trim(run('hostapd -vsae >/dev/null 2>&1 && echo y')) == 'y',
		r: trim(run('hostapd -v11r >/dev/null 2>&1 && echo y')) == 'y'
	};
}

function pending() {
	let parts = split(text(PENDING), ' ');
	if (length(parts) < 2)
		return { pending: false };
	let left = +parts[1] - int(+split(text('/proc/uptime'), ' ')[0]);
	return { pending: true, token: parts[0], seconds: left > 0 ? left : 0 };
}

return {
	wrtmax: {
		status: { call: status },
		capabilities: { call: capabilities },
		pending: { call: pending },
		apply: {
			args: { steps: [] },
			call: function(req) {
				if (pending().pending)
					return { ok: false, error: 'A previous change is still waiting for confirmation' };
				let token = replace(text('/proc/sys/kernel/random/uuid'), /-/g, '');
				if (system([ HELPER, 'backup' ]) != 0)
					return { ok: false, error: 'Could not back up the configuration' };
				try {
					apply(cursor(), req.args.steps);
				}
				catch (e) {
					system([ HELPER, 'restore-files' ]);
					return { ok: false, error: e.message };
				}
				if (system([ HELPER, 'start', token, '' + ROLLBACK_SECONDS ]) != 0) {
					system([ HELPER, 'restore-files' ]);
					return { ok: false, error: 'Could not start the rollback timer' };
				}
				return { ok: true, token: token, seconds: ROLLBACK_SECONDS };
			}
		},
		confirm: {
			args: { token: 'token' },
			call: function(req) {
				let t = req.args.token ?? '';
				if (!match(t, /^[0-9a-f]{32}$/))
					return { ok: false };
				return { ok: system([ HELPER, 'confirm', t ]) == 0 };
			}
		}
	}
};
