// WrtMax configuration logic. Pure UCI: no shell is ever built from user input.
'use strict';

const PORTS = [ 'lan1', 'lan2', 'lan3', 'lan4', 'lan5' ];
const CHANNELS = {
	'2g': [ 'auto', '1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11' ],
	'5g': [ 'auto', '36', '40', '44', '48', '52', '56', '60', '64', '100', '104', '108', '112',
	        '116', '132', '136', '140', '149', '153', '157', '161', '165' ]
};
const WIDTHS = { '2g': [ 'HT20', 'HT40' ], '5g': [ 'HT20', 'HT40', 'VHT20', 'VHT40', 'VHT80' ] };
const ENCRYPTIONS = [ 'none', 'psk2', 'sae', 'sae-mixed', 'owe' ];
const DEFAULT_WIFI = {
	'2g': { ssid: 'AbduRaheem_2G', channel: '6', htmode: 'HT20' },
	'5g': { ssid: 'AbduRaheem_5G', channel: '36', htmode: 'VHT40' }
};

// ---------- validators ----------
function str(v) { return type(v) == 'string' ? v : ((type(v) == 'int') ? '' + v : ''); }
function flag(v) { return (v === true || v === 1 || v === '1') ? '1' : '0'; }

function num(v, min, max) {
	let s = str(v);
	if (!match(s, /^[0-9]{1,5}$/))
		return false;
	let n = int(s, 10);
	return n >= min && n <= max;
}

function ipv4_int(s) {
	let m = match(str(s), /^([0-9]{1,3})\.([0-9]{1,3})\.([0-9]{1,3})\.([0-9]{1,3})$/);
	if (!m)
		return null;
	let r = 0;
	for (let i = 1; i <= 4; i++) {
		let o = int(m[i], 10);
		if (o > 255)
			return null;
		r = r * 256 + o;
	}
	return r;
}

function netmask_bits(s) {
	let m = ipv4_int(s);
	if (m === null)
		return null;
	for (let bits = 0; bits <= 32; bits++) {
		let full = 0;
		for (let i = 0; i < 32; i++)
			full = full * 2 + (i < bits ? 1 : 0);
		if (full == m)
			return bits;
	}
	return null;
}

function host_in_subnet(ip, mask) {
	let a = ipv4_int(ip), bits = netmask_bits(mask);
	if (a === null || bits === null || bits < 8 || bits > 30)
		return false;
	let size = 1;
	for (let i = bits; i < 32; i++)
		size *= 2;
	let host = a % size, first = int(a / 16777216);
	return host != 0 && host != size - 1 && first >= 1 && first < 224 && first != 127;
}

function same_subnet(a, b, mask) {
	let size = 1;
	for (let i = netmask_bits(mask); i < 32; i++)
		size *= 2;
	return int(ipv4_int(a) / size) == int(ipv4_int(b) / size);
}

function cidr(s) {
	let p = split(str(s), '/');
	if (length(p) > 2 || ipv4_int(p[0]) === null)
		return false;
	return length(p) == 1 || num(p[1], 8, 32);
}

function mac(s) { return !!match(str(s), /^[0-9A-Fa-f]{2}(:[0-9A-Fa-f]{2}){5}$/); }
function hostname(s) { return !!match(str(s), /^[A-Za-z0-9]([A-Za-z0-9-]{0,61}[A-Za-z0-9])?$/); }
function printable(s, min, max) {
	s = str(s);
	if (length(s) < min || length(s) > max)
		return false;
	for (let i = 0; i < length(s); i++)
		if (ord(s, i) < 32 || ord(s, i) == 127)
			return false;
	return true;
}
function wifi_key(enc, key) {
	if (enc == 'none' || enc == 'owe')
		return true;
	key = str(key);
	if (enc == 'psk2' && match(key, /^[0-9A-Fa-f]{64}$/))
		return true;
	return printable(key, 8, 63);
}
function list(v) { return type(v) == 'array' ? v : []; }
function fail(msg) { die(msg); }
function need(cond, msg) { if (!cond) fail(msg); }

// ---------- uci helpers ----------
function sections(c, pkg, stype) {
	let r = [];
	c.foreach(pkg, stype, (s) => { push(r, s); });
	return r;
}

function set_or_del(c, pkg, sec, opt, val) {
	if (val === null || val === '' || (type(val) == 'array' && !length(val)))
		c.delete(pkg, sec, opt);
	else
		c.set(pkg, sec, opt, val);
}

function radios(c) {
	let r = {};
	for (let s in sections(c, 'wireless', 'wifi-device'))
		if (s.band && !r[s.band])
			r[s.band] = s['.name'];
	return r;
}

function ap_iface(c, radio) {
	for (let s in sections(c, 'wireless', 'wifi-iface'))
		if (s.device == radio && (s.mode ?? 'ap') == 'ap')
			return s['.name'];
	let name = 'wrtmax_ap_' + radio;
	c.set('wireless', name, 'wifi-iface');
	c.set('wireless', name, 'device', radio);
	c.set('wireless', name, 'mode', 'ap');
	c.set('wireless', name, 'network', 'lan');
	return name;
}

function need_radio(c, band) {
	let r = radios(c)[band];
	need(r, `No ${band} radio is present on this system`);
	return r;
}

// ---------- network ----------
function apply_network(c, p) {
	need(host_in_subnet(p.ipaddr, p.netmask), 'Invalid management IP address or subnet mask');
	let gw = str(p.gateway);
	if (gw != '') {
		need(ipv4_int(gw) !== null && same_subnet(gw, p.ipaddr, p.netmask) && gw != p.ipaddr,
		     'Gateway must be another address inside the management subnet');
	}
	let dns = filter(list(p.dns), (d) => str(d) != '');
	for (let d in dns)
		need(ipv4_int(d) !== null, 'Invalid DNS server: ' + d);
	c.set('network', 'lan', 'proto', 'static');
	c.set('network', 'lan', 'ipaddr', p.ipaddr);
	c.set('network', 'lan', 'netmask', p.netmask);
	set_or_del(c, 'network', 'lan', 'gateway', gw);
	set_or_del(c, 'network', 'lan', 'dns', dns);
}

// ---------- wireless ----------
function apply_radio(c, band, p, country) {
	let radio = need_radio(c, band), ifc = ap_iface(c, radio);
	let ch = str(p.channel), ht = str(p.htmode), enc = str(p.encryption), key = str(p.key);
	need(ch in CHANNELS[band], `${band}: unsupported channel ${ch}`);
	need(ht in WIDTHS[band], `${band}: unsupported channel width ${ht}`);
	need(printable(p.ssid, 1, 32), `${band}: SSID must be 1-32 characters`);
	need(enc in ENCRYPTIONS, `${band}: unsupported encryption`);
	need(wifi_key(enc, key), `${band}: password must be 8-63 characters`);
	need(num(p.txpower, 0, 30), `${band}: TX power must be 0-30 dBm`);
	c.set('wireless', radio, 'country', country);
	c.set('wireless', radio, 'channel', ch);
	c.set('wireless', radio, 'htmode', ht);
	c.set('wireless', radio, 'txpower', str(p.txpower));
	c.set('wireless', radio, 'disabled', flag(p.enabled) == '1' ? '0' : '1');
	c.set('wireless', ifc, 'ssid', p.ssid);
	c.set('wireless', ifc, 'encryption', enc);
	set_or_del(c, 'wireless', ifc, 'key', (enc == 'none' || enc == 'owe') ? '' : key);
	set_or_del(c, 'wireless', ifc, 'ieee80211w', enc == 'sae' || enc == 'owe' ? '2' : (enc == 'sae-mixed' ? '1' : ''));
	c.set('wireless', ifc, 'hidden', flag(p.hidden));
	c.set('wireless', ifc, 'isolate', flag(p.isolate));
	c.delete('wireless', ifc, 'disabled');
}

function apply_wifi(c, p) {
	let cc = uc(str(p.country));
	need(match(cc, /^[A-Z]{2}$/), 'Country code must be two letters');
	let done = 0;
	for (let band in [ '2g', '5g' ])
		if (type(p[band]) == 'object') {
			apply_radio(c, band, p[band], cc);
			done++;
		}
	need(done, 'No radio settings supplied');
}

function default_wifi(c) {
	let found = radios(c), n = 0;
	for (let band, d in DEFAULT_WIFI) {
		let radio = found[band];
		if (!radio)
			continue;
		let ifc = ap_iface(c, radio);
		for (let k, v in { country: 'PA', channel: d.channel, htmode: d.htmode, txpower: '30', disabled: '0' })
			c.set('wireless', radio, k, v);
		for (let k, v in { ssid: d.ssid, mode: 'ap', network: 'lan', encryption: 'none', hidden: '0', isolate: '0' })
			c.set('wireless', ifc, k, v);
		for (let k in [ 'key', 'ieee80211w', 'wds', 'disabled', 'macfilter', 'maclist' ])
			c.delete('wireless', ifc, k);
		n++;
	}
	return n;
}

// ---------- mesh and WDS ----------
function apply_mesh(c, p) {
	c.delete('wireless', 'wrtmax_mesh');
	if (flag(p.enabled) != '1')
		return;
	need(p.band == '2g' || p.band == '5g', 'Select a radio for the mesh');
	let radio = need_radio(c, p.band);
	need(printable(p.mesh_id, 1, 32), 'Mesh ID must be 1-32 characters');
	need(printable(p.key, 8, 63), 'Mesh password must be 8-63 characters');
	need(c.get('wireless', radio, 'channel') != 'auto', 'Set a fixed channel on this radio before enabling mesh');
	c.set('wireless', 'wrtmax_mesh', 'wifi-iface');
	for (let k, v in { device: radio, network: 'lan', mode: 'mesh', mesh_id: p.mesh_id,
	                   encryption: 'sae', key: p.key, mesh_fwding: '1' })
		c.set('wireless', 'wrtmax_mesh', k, v);
}

function apply_wds(c, p) {
	c.delete('wireless', 'wrtmax_sta');
	for (let s in sections(c, 'wireless', 'wifi-iface'))
		if ((s.mode ?? 'ap') == 'ap')
			c.delete('wireless', s['.name'], 'wds');
	let mode = str(p.mode);
	need(mode in [ 'off', 'ap', 'client' ], 'Unknown WDS mode');
	if (mode == 'off')
		return;
	need(p.band == '2g' || p.band == '5g', 'Select a radio for WDS');
	let radio = need_radio(c, p.band);
	if (mode == 'ap') {
		c.set('wireless', ap_iface(c, radio), 'wds', '1');
		return;
	}
	let enc = str(p.encryption), bssid = str(p.bssid);
	need(printable(p.ssid, 1, 32), 'Upstream SSID must be 1-32 characters');
	need(bssid == '' || mac(bssid), 'Invalid upstream BSSID');
	need(enc in ENCRYPTIONS, 'Unsupported encryption');
	need(wifi_key(enc, p.key), 'Upstream password must be 8-63 characters');
	c.set('wireless', 'wrtmax_sta', 'wifi-iface');
	for (let k, v in { device: radio, network: 'lan', mode: 'sta', wds: '1', ssid: p.ssid, encryption: enc })
		c.set('wireless', 'wrtmax_sta', k, v);
	set_or_del(c, 'wireless', 'wrtmax_sta', 'bssid', bssid);
	set_or_del(c, 'wireless', 'wrtmax_sta', 'key', (enc == 'none' || enc == 'owe') ? '' : str(p.key));
}

// ---------- VLAN ----------
function br_section(c) {
	for (let s in sections(c, 'network', 'device'))
		if (s.name == 'br-lan')
			return s['.name'];
	fail('Bridge br-lan is missing from the network configuration');
}

function apply_vlan(c, p) {
	br_section(c);
	let vlans = list(p.vlans), enabled = flag(p.enabled) == '1';
	let seen = {}, untagged = {}, by_id = {};
	if (enabled) {
		need(length(vlans), 'Add at least one VLAN');
		need(length(vlans) <= 32, 'At most 32 VLANs are supported here');
		for (let v in vlans) {
			need(num(v.id, 1, 4094), 'VLAN ID must be between 1 and 4094');
			let id = str(int(str(v.id), 10));
			need(!seen[id], 'Duplicate VLAN ID ' + id);
			seen[id] = true;
			let ports = [];
			for (let port in PORTS) {
				let t = str(v.ports?.[port]);
				need(t in [ '', 'x', 'u', 't' ], 'Unknown port assignment');
				if (t == 'u') {
					need(!untagged[port], `${port} is untagged in more than one VLAN`);
					untagged[port] = id;
					push(ports, port + ':u*');
				}
				else if (t == 't')
					push(ports, port + ':t');
			}
			by_id[id] = { ports: ports, radios: [] };
		}
		let mgmt = str(p.management);
		need(by_id[mgmt], 'Management VLAN must be one of the VLANs');
		need(length(by_id[mgmt].ports), 'Management VLAN needs at least one Ethernet port');
	}
	let wifi = type(p.wireless) == 'object' ? p.wireless : {};
	let found = radios(c), assign = {};
	for (let band in [ '2g', '5g' ]) {
		if (!found[band])
			continue;
		let id = str(wifi[band]);
		need(!enabled || id == '' || by_id[id], 'Wireless VLAN must be one of the VLANs');
		assign[band] = (enabled && id != '' && id != str(p.management)) ? 'wrtmax_v' + id : 'lan';
	}

	// remove what a previous run created
	for (let s in sections(c, 'network', 'bridge-vlan'))
		if (s.device == 'br-lan')
			c.delete('network', s['.name']);
	for (let s in sections(c, 'network', 'interface'))
		if (match(s['.name'], /^wrtmax_v[0-9]+$/))
			c.delete('network', s['.name']);

	if (enabled) {
		for (let id, v in by_id) {
			let n = 'wrtmax_vlan' + id;
			c.set('network', n, 'bridge-vlan');
			c.set('network', n, 'device', 'br-lan');
			c.set('network', n, 'vlan', id);
			set_or_del(c, 'network', n, 'ports', v.ports);
			if (id != str(p.management)) {
				c.set('network', 'wrtmax_v' + id, 'interface');
				c.set('network', 'wrtmax_v' + id, 'device', 'br-lan.' + id);
				c.set('network', 'wrtmax_v' + id, 'proto', 'none');
			}
		}
		c.set('network', 'lan', 'device', 'br-lan.' + str(p.management));
	}
	else
		c.set('network', 'lan', 'device', 'br-lan');

	for (let band, net in assign)
		c.set('wireless', ap_iface(c, found[band]), 'network', net);
}

// ---------- security ----------
function apply_security(c, p) {
	need(num(p.ssh_port, 1, 65535) && !(str(p.ssh_port) in [ '80', '443' ]), 'Invalid SSH port');
	let cidrs = filter(list(p.allow_cidrs), (s) => str(s) != '');
	for (let s in cidrs)
		need(cidr(s), 'Invalid address or CIDR: ' + s);
	need(length(cidrs) <= 16, 'At most 16 management CIDRs');
	let mode = str(p.macfilter);
	need(mode in [ 'disable', 'allow', 'deny' ], 'Unknown MAC filter mode');
	let macs = uniq(map(filter(list(p.maclist), (m) => str(m) != ''), (m) => uc(str(m))));
	for (let m in macs)
		need(mac(m), 'Invalid MAC address: ' + m);
	need(mode != 'allow' || length(macs), 'An empty Allow List would block every wireless client');

	let db = sections(c, 'dropbear', 'dropbear')[0];
	need(db, 'SSH server configuration is missing');
	let pw = flag(p.ssh_password);
	c.set('dropbear', db['.name'], 'enable', flag(p.ssh_enabled));
	c.set('dropbear', db['.name'], 'Port', str(p.ssh_port));
	c.set('dropbear', db['.name'], 'PasswordAuth', pw == '1' ? 'on' : 'off');
	c.set('dropbear', db['.name'], 'RootPasswordAuth', pw == '1' ? 'on' : 'off');

	c.delete('firewall', 'wrtmax_mgmt_allow');
	c.delete('firewall', 'wrtmax_mgmt_reject');
	if (length(cidrs)) {
		let ports = [ '80', '443', str(p.ssh_port) ];
		for (let n in [ [ 'wrtmax_mgmt_allow', 'ACCEPT' ], [ 'wrtmax_mgmt_reject', 'REJECT' ] ]) {
			c.set('firewall', n[0], 'rule');
			c.set('firewall', n[0], 'name', n[0]);
			c.set('firewall', n[0], 'src', 'lan');
			c.set('firewall', n[0], 'proto', 'tcp');
			c.set('firewall', n[0], 'dest_port', ports);
			c.set('firewall', n[0], 'target', n[1]);
		}
		c.set('firewall', 'wrtmax_mgmt_allow', 'family', 'ipv4');
		c.set('firewall', 'wrtmax_mgmt_allow', 'src_ip', cidrs);
	}

	for (let s in sections(c, 'wireless', 'wifi-iface')) {
		if ((s.mode ?? 'ap') != 'ap')
			continue;
		set_or_del(c, 'wireless', s['.name'], 'macfilter', mode == 'disable' ? '' : mode);
		set_or_del(c, 'wireless', s['.name'], 'maclist', mode == 'disable' ? [] : macs);
		c.set('wireless', s['.name'], 'isolate', flag(p.isolate));
	}
}

// ---------- advanced ----------
function apply_advanced(c, p) {
	need(hostname(p.hostname), 'Invalid hostname');
	need(match(str(p.zonename), /^[A-Za-z0-9_+\/ -]{1,48}$/), 'Invalid zone name');
	need(match(str(p.timezone), /^[A-Za-z0-9<>+:,.\/-]{1,64}$/), 'Invalid time zone string');
	let ntp = filter(list(p.ntp), (s) => str(s) != '');
	for (let s in ntp)
		need(match(str(s), /^[A-Za-z0-9.-]{1,253}$/), 'Invalid NTP server: ' + s);
	need(num(p.mtu, 1280, 1500), 'MTU must be 1280-1500');
	need(num(p.beacon_int, 40, 1000), 'Beacon interval must be 40-1000');
	need(num(p.dtim_period, 1, 10), 'DTIM period must be 1-10');
	need(match(str(p.mobility_domain), /^[0-9A-Fa-f]{4}$/), 'Mobility domain is 4 hex digits');

	let sys = sections(c, 'system', 'system')[0];
	need(sys, 'System configuration is missing');
	c.set('system', sys['.name'], 'hostname', p.hostname);
	c.set('system', sys['.name'], 'zonename', p.zonename);
	c.set('system', sys['.name'], 'timezone', p.timezone);
	if (c.get('system', 'ntp') === null)
		c.set('system', 'ntp', 'timeserver');
	set_or_del(c, 'system', 'ntp', 'server', ntp);

	let br = br_section(c);
	c.set('network', br, 'stp', flag(p.stp));
	c.set('network', br, 'igmp_snooping', flag(p.igmp_snooping));
	c.set('network', br, 'mtu', str(p.mtu));

	for (let s in sections(c, 'wireless', 'wifi-device')) {
		c.set('wireless', s['.name'], 'beacon_int', str(p.beacon_int));
		c.set('wireless', s['.name'], 'noscan', flag(p.noscan));
		if (s.band == '2g')
			c.set('wireless', s['.name'], 'legacy_rates', flag(p.legacy_rates));
	}
	for (let s in sections(c, 'wireless', 'wifi-iface')) {
		if ((s.mode ?? 'ap') != 'ap')
			continue;
		let n = s['.name'];
		let r = flag(p.ieee80211r);
		need(r == '0' || (s.encryption ?? 'none') != 'none', '802.11r requires WPA2 or WPA3 on every access point');
		c.set('wireless', n, 'dtim_period', str(p.dtim_period));
		c.set('wireless', n, 'ieee80211r', r);
		if (r == '1') {
			c.set('wireless', n, 'mobility_domain', lc(p.mobility_domain));
			c.set('wireless', n, 'ft_over_ds', '0');
		}
		c.set('wireless', n, 'ieee80211k', flag(p.ieee80211k));
		c.set('wireless', n, 'bss_transition', flag(p.ieee80211v));
	}
}

const APPLY = {
	network: apply_network, wifi: apply_wifi, mesh: apply_mesh, wds: apply_wds,
	vlan: apply_vlan, security: apply_security, advanced: apply_advanced,
	wifi_defaults: (c, p) => { need(default_wifi(c), 'No radios are present'); }
};
const PACKAGES = [ 'network', 'wireless', 'system', 'dropbear', 'firewall' ];

// Validate and write every step; nothing is committed unless all steps pass.
function apply(c, steps) {
	need(type(steps) == 'array' && length(steps), 'Nothing to apply');
	for (let p in PACKAGES)
		c.load(p);
	for (let s in steps) {
		need(exists(APPLY, str(s.section)), 'Unknown section');
		APPLY[s.section](c, type(s.values) == 'object' ? s.values : {});
	}
	for (let p in PACKAGES)
		c.commit(p);
}

export { apply, default_wifi, radios, PORTS, CHANNELS, WIDTHS, ENCRYPTIONS };
