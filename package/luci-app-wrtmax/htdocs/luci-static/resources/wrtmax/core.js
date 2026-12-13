'use strict';
'require baseclass';

/* WrtMax core: pure UCI logic for Quick Setup. Works on any object exposing
 * sections(conf,type,cb) / get / set / unset / add / remove (LuCI's `uci`). */

var MESH_PREFIX = 'wrtmax_mesh_', STA_PREFIX = 'wrtmax_sta_';

function isIPv4(s) {
	var m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(s || '');
	return !!m && m.slice(1).every(function(x) { return +x <= 255; });
}
function isMask(s) {
	if (!isIPv4(s)) return false;
	var n = s.split('.').reduce(function(a, b) { return a * 256 + (+b); }, 0);
	var inv = (~n) >>> 0;
	return ((inv + 1) & inv) === 0;
}

return baseclass.extend({
	isIPv4: isIPv4,
	isMask: isMask,

	radios: function(uci) {
		var out = [];
		uci.sections('wireless', 'wifi-device', function(s) {
			out.push({ id: s['.name'], band: s.band || (+s.channel > 14 ? '5g' : '2g') });
		});
		return out;
	},

	/* the AP interface WrtMax manages for a radio (first plain 'ap' iface) */
	primaryAP: function(uci, radio) {
		var found = null;
		uci.sections('wireless', 'wifi-iface', function(s) {
			if (!found && s.device === radio && (s.mode || 'ap') === 'ap') found = s['.name'];
		});
		return found;
	},

	ensureAP: function(uci, radio) {
		var n = this.primaryAP(uci, radio);
		if (!n) {
			n = uci.add('wireless', 'wifi-iface', 'default_' + radio);
			uci.set('wireless', n, 'device', radio);
			uci.set('wireless', n, 'mode', 'ap');
			uci.set('wireless', n, 'network', 'lan');
		}
		return n;
	},

	removeManaged: function(uci, prefix) {
		var del = [];
		uci.sections('wireless', 'wifi-iface', function(s) {
			if (s['.name'].indexOf(prefix) === 0) del.push(s['.name']);
		});
		del.forEach(function(n) { uci.remove('wireless', n); });
	},

	validateEnc: function(enc, key) {
		if (enc !== 'none' && (!key || key.length < 8 || key.length > 63))
			return 'Wi-Fi password must be 8-63 characters.';
		return null;
	},

	encToUci: function(enc) {
		return ({ none: 'none', psk2: 'psk2+ccmp', sae: 'sae', 'sae-mixed': 'sae-mixed' })[enc] || 'none';
	},

	/* o: {ip,mask,gw,dns,country, r:{radioId:{ssid,enc,key,channel,htmode,txpower,hidden}}} */
	validateAP: function(o) {
		if (!isIPv4(o.ip)) return 'Invalid IP address.';
		if (!isMask(o.mask)) return 'Invalid netmask.';
		if (o.gw && !isIPv4(o.gw)) return 'Invalid gateway.';
		if (o.dns && !o.dns.split(/[ ,]+/).every(isIPv4)) return 'Invalid DNS server.';
		var self = this, err = null;
		Object.keys(o.r || {}).forEach(function(k) {
			var r = o.r[k];
			if (!r.ssid || r.ssid.length > 32) err = err || 'SSID must be 1-32 characters.';
			err = err || self.validateEnc(r.enc, r.key);
		});
		return err;
	},

	applyAP: function(uci, o) {
		var self = this;
		uci.set('network', 'lan', 'proto', 'static');
		uci.set('network', 'lan', 'ipaddr', o.ip);
		uci.set('network', 'lan', 'netmask', o.mask);
		if (o.gw) uci.set('network', 'lan', 'gateway', o.gw); else uci.unset('network', 'lan', 'gateway');
		if (o.dns) uci.set('network', 'lan', 'dns', o.dns.split(/[ ,]+/).filter(Boolean)); else uci.unset('network', 'lan', 'dns');
		self.removeManaged(uci, MESH_PREFIX); self.removeManaged(uci, STA_PREFIX);
		Object.keys(o.r || {}).forEach(function(id) {
			var r = o.r[id], n = self.ensureAP(uci, id);
			uci.set('wireless', id, 'disabled', '0');
			if (o.country) uci.set('wireless', id, 'country', o.country);
			['channel', 'htmode', 'txpower'].forEach(function(k) {
				if (r[k]) uci.set('wireless', id, k, String(r[k]));
			});
			uci.set('wireless', n, 'mode', 'ap');
			uci.set('wireless', n, 'network', 'lan');
			uci.set('wireless', n, 'ssid', r.ssid);
			uci.set('wireless', n, 'encryption', self.encToUci(r.enc));
			if (r.enc === 'none') uci.unset('wireless', n, 'key'); else uci.set('wireless', n, 'key', r.key);
			if (r.enc === 'sae' || r.enc === 'sae-mixed') uci.set('wireless', n, 'ieee80211w', r.enc === 'sae' ? '2' : '1');
			else uci.unset('wireless', n, 'ieee80211w');
			uci.unset('wireless', n, 'wds');
			if (r.hidden) uci.set('wireless', n, 'hidden', '1'); else uci.unset('wireless', n, 'hidden');
			if (r.isolate) uci.set('wireless', n, 'isolate', '1'); else uci.unset('wireless', n, 'isolate');
		});
		uci.set('wrtmax', 'main', 'mode', 'ap');
	},

	/* o: {meshid,key,radios:[ids],keepAP:bool} */
	validateMesh: function(o) {
		if (!o.meshid || o.meshid.length > 32) return 'Mesh ID must be 1-32 characters.';
		if (!o.radios || !o.radios.length) return 'Select at least one radio.';
		if (o.key && (o.key.length < 8 || o.key.length > 63)) return 'Mesh key must be 8-63 characters (or empty for an open mesh).';
		return null;
	},

	applyMesh: function(uci, o) {
		var self = this;
		self.removeManaged(uci, MESH_PREFIX);
		o.radios.forEach(function(id) {
			var n = MESH_PREFIX + id;
			uci.add('wireless', 'wifi-iface', n);
			uci.set('wireless', n, 'device', id);
			uci.set('wireless', n, 'mode', 'mesh');
			uci.set('wireless', n, 'network', 'lan');
			uci.set('wireless', n, 'mesh_id', o.meshid);
			uci.set('wireless', n, 'mesh_fwding', '1');
			uci.set('wireless', n, 'encryption', o.key ? 'sae' : 'none');
			if (o.key) uci.set('wireless', n, 'key', o.key);
			uci.set('wireless', id, 'disabled', '0');
			var ap = self.primaryAP(uci, id);
			if (ap) uci.set('wireless', ap, 'disabled', o.keepAP ? '0' : '1');
		});
		uci.set('wrtmax', 'main', 'mode', 'mesh');
	},

	/* o: {role:'ap'|'sta', radio, ssid, bssid, enc, key} */
	validateWDS: function(o) {
		if (!o.radio) return 'Select a radio.';
		if (o.role === 'sta') {
			if (!o.ssid) return 'Upstream SSID is required.';
			if (o.bssid && !/^([0-9A-Fa-f]{2}:){5}[0-9A-Fa-f]{2}$/.test(o.bssid)) return 'Invalid BSSID.';
			return this.validateEnc(o.enc, o.key);
		}
		return null;
	},

	applyWDS: function(uci, o) {
		var self = this;
		self.removeManaged(uci, STA_PREFIX);
		uci.set('wireless', o.radio, 'disabled', '0');
		if (o.role === 'ap') {
			uci.set('wireless', self.ensureAP(uci, o.radio), 'wds', '1');
		} else {
			var n = STA_PREFIX + o.radio;
			uci.add('wireless', 'wifi-iface', n);
			uci.set('wireless', n, 'device', o.radio);
			uci.set('wireless', n, 'mode', 'sta');
			uci.set('wireless', n, 'wds', '1');
			uci.set('wireless', n, 'network', 'lan');
			uci.set('wireless', n, 'ssid', o.ssid);
			if (o.bssid) uci.set('wireless', n, 'bssid', o.bssid);
			uci.set('wireless', n, 'encryption', self.encToUci(o.enc));
			if (o.enc !== 'none') uci.set('wireless', n, 'key', o.key);
			var ap = self.primaryAP(uci, o.radio);
			if (ap) uci.set('wireless', ap, 'disabled', '1');   /* one radio cannot be AP+STA on a different channel */
		}
		uci.set('wrtmax', 'main', 'mode', 'wds-' + o.role);
	},

	/* o: {mgmt:id, vlans:[{id,ports:{lan1:'t'|'u'|'' ...}, ssids:[wifi-iface names]}]} */
	validateVLAN: function(o) {
		var ids = {}, err = null, ok = false;
		if (!o.vlans || !o.vlans.length) return 'Add at least one VLAN.';
		o.vlans.forEach(function(v) {
			if (!(v.id >= 1 && v.id <= 4094)) err = err || 'VLAN ID must be 1-4094.';
			if (ids[v.id]) err = err || 'Duplicate VLAN ID ' + v.id + '.';
			ids[v.id] = 1;
			if (v.id === o.mgmt && Object.keys(v.ports).some(function(p) { return v.ports[p] === 'u'; })) ok = true;
		});
		if (!ids[o.mgmt]) return 'The management VLAN must be one of the VLANs.';
		return err || (ok ? null : 'The management VLAN needs at least one untagged port, otherwise you lose access.');
	},

	applyVLAN: function(uci, o) {
		var devSec = null, del = [];
		uci.sections('network', 'device', function(s) { if (s.name === 'br-lan') devSec = s['.name']; });
		if (!devSec) throw new Error('br-lan device not found');
		uci.sections('network', 'bridge-vlan', function(s) { if (s['.name'].indexOf('wrtmax_vlan') === 0) del.push(s['.name']); });
		uci.sections('network', 'interface', function(s) { if (s['.name'].indexOf('wrtmax_vlan') === 0) del.push(s['.name']); });
		del.forEach(function(n) { uci.remove('network', n); });
		uci.set('network', devSec, 'vlan_filtering', '1');
		o.vlans.forEach(function(v) {
			var n = 'wrtmax_vlan' + v.id, ports = [];
			uci.add('network', 'bridge-vlan', n);
			uci.set('network', n, 'device', 'br-lan');
			uci.set('network', n, 'vlan', String(v.id));
			Object.keys(v.ports).forEach(function(p) {
				if (v.ports[p] === 't') ports.push(p + ':t');
				else if (v.ports[p] === 'u') ports.push(p + ':u*');
			});
			uci.set('network', n, 'ports', ports);
			if (v.id === o.mgmt) {
				uci.set('network', 'lan', 'device', 'br-lan.' + v.id);
			} else {
				var i = 'wrtmax_vlan' + v.id + '_if';
				uci.add('network', 'interface', i);
				uci.set('network', i, 'device', 'br-lan.' + v.id);
				uci.set('network', i, 'proto', 'none');
			}
			(v.ssids || []).forEach(function(w) {
				uci.set('wireless', w, 'network', v.id === o.mgmt ? 'lan' : 'wrtmax_vlan' + v.id + '_if');
			});
		});
		uci.set('wrtmax', 'main', 'vlan', '1');
	},

	disableVLAN: function(uci) {
		var del = [], devSec = null;
		uci.sections('network', 'bridge-vlan', function(s) { if (s['.name'].indexOf('wrtmax_vlan') === 0) del.push(s['.name']); });
		uci.sections('network', 'interface', function(s) { if (s['.name'].indexOf('wrtmax_vlan') === 0) del.push(s['.name']); });
		uci.sections('network', 'device', function(s) { if (s.name === 'br-lan') devSec = s['.name']; });
		del.forEach(function(n) { uci.remove('network', n); });
		if (devSec) uci.unset('network', devSec, 'vlan_filtering');
		uci.set('network', 'lan', 'device', 'br-lan');
		uci.sections('wireless', 'wifi-iface', function(s) {
			if (/^wrtmax_vlan/.test(s.network || '')) uci.set('wireless', s['.name'], 'network', 'lan');
		});
		uci.unset('wrtmax', 'main', 'vlan');
	}
});
