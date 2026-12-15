'use strict';
import { cursor } from 'uci';
import { apply, default_wifi } from 'lib';

const DIR = getenv('CFG');
const SAVE = getenv('SAVE');
let passed = 0, failed = 0;

function check(name, cond) {
	if (cond) passed++;
	else { failed++; warn('FAIL ' + name + '\n'); }
}
function run(section, values) {
	try { apply(cursor(DIR, SAVE), [ { section, values } ]); return null; }
	catch (e) { system([ 'sh', '-c', 'rm -rf "$SAVE"/*' ]); return e.message; }
}
function get(p, s, o) { let c = cursor(DIR, SAVE); c.load(p); return c.get(p, s, o); }

// Wi-Fi defaults
check('defaults apply', run('wifi_defaults', {}) === null);
check('2g ssid', get('wireless', 'default_radio0', 'ssid') == 'AbduRaheem_2G');
check('5g ssid', get('wireless', 'default_radio1', 'ssid') == 'AbduRaheem_5G');
check('2g ch6 ht20', get('wireless', 'radio0', 'channel') == '6' && get('wireless', 'radio0', 'htmode') == 'HT20');
check('5g ch36 vht40', get('wireless', 'radio1', 'channel') == '36' && get('wireless', 'radio1', 'htmode') == 'VHT40');
check('country PA', get('wireless', 'radio0', 'country') == 'PA' && get('wireless', 'radio1', 'country') == 'PA');
check('open', get('wireless', 'default_radio0', 'encryption') == 'none');
check('txpower 30', get('wireless', 'radio1', 'txpower') == '30');

// network validation
check('bad ip', run('network', { ipaddr: '192.168.1.300', netmask: '255.255.255.0' }) !== null);
check('bad mask', run('network', { ipaddr: '192.168.1.5', netmask: '255.0.255.0' }) !== null);
check('network addr rejected', run('network', { ipaddr: '192.168.1.0', netmask: '255.255.255.0' }) !== null);
check('foreign gateway', run('network', { ipaddr: '192.168.1.20', netmask: '255.255.255.0', gateway: '10.0.0.1' }) !== null);
check('good network', run('network', { ipaddr: '10.0.0.2', netmask: '255.255.255.0', gateway: '10.0.0.1', dns: [ '1.1.1.1' ] }) === null);
check('ip stored', get('network', 'lan', 'ipaddr') == '10.0.0.2');

let radio = { enabled: true, ssid: 'x', encryption: 'psk2', key: 'password1', channel: '1', htmode: 'HT20', txpower: '20' };
check('short key', run('wifi', { country: 'PA', '2g': { ...radio, key: '123' } }) !== null);
check('newline ssid', run('wifi', { country: 'PA', '2g': { ...radio, ssid: 'a\nb' } }) !== null);
check('5g channel on 2g', run('wifi', { country: 'PA', '2g': { ...radio, channel: '36' } }) !== null);
check('txpower 31', run('wifi', { country: 'PA', '2g': { ...radio, txpower: '31' } }) !== null);
check('good wifi', run('wifi', { country: 'pa', '2g': radio }) === null);
check('key stored', get('wireless', 'default_radio0', 'key') == 'password1');

// all-or-nothing
check('multi step fails', (() => {
	try { apply(cursor(DIR, SAVE), [ { section: 'network', values: { ipaddr: '10.9.9.9', netmask: '255.255.255.0' } }, { section: 'nope' } ]); return false; }
	catch (e) { system([ 'sh', '-c', 'rm -rf "$SAVE"/*' ]); return true; }
})());
check('nothing committed', get('network', 'lan', 'ipaddr') == '10.0.0.2');

// mesh / WDS
check('mesh needs password', run('mesh', { enabled: true, band: '5g', mesh_id: 'm', key: '1' }) !== null);
check('mesh ok', run('mesh', { enabled: true, band: '5g', mesh_id: 'wm', key: 'meshpassword' }) === null);
check('mesh iface', get('wireless', 'wrtmax_mesh', 'mode') == 'mesh' && get('wireless', 'wrtmax_mesh', 'encryption') == 'sae');
check('wds client', run('wds', { mode: 'client', band: '2g', ssid: 'up', bssid: '00:11:22:33:44:55', encryption: 'psk2', key: 'upstreampw' }) === null);
check('wds sta', get('wireless', 'wrtmax_sta', 'wds') == '1' && get('wireless', 'wrtmax_sta', 'mode') == 'sta');
check('wds ap', run('wds', { mode: 'ap', band: '5g' }) === null);
check('sta removed', get('wireless', 'wrtmax_sta', 'mode') === null);
check('wds flag', get('wireless', 'default_radio1', 'wds') == '1');

// VLAN
let v = { enabled: true, management: '10', wireless: { '2g': '20', '5g': '10' },
          vlans: [ { id: '10', ports: { lan1: 'u', lan5: 't' } }, { id: '20', ports: { lan2: 'u', lan5: 't' } } ] };
check('vlan ok', run('vlan', v) === null);
check('mgmt device', get('network', 'lan', 'device') == 'br-lan.10');
check('ports', join(' ', get('network', 'wrtmax_vlan10', 'ports')) == 'lan1:u* lan5:t');
check('ssid vlan', get('wireless', 'default_radio0', 'network') == 'wrtmax_v20');
check('vid 4095', run('vlan', { ...v, vlans: [ { id: '4095', ports: {} } ] }) !== null);
check('double untagged', run('vlan', { ...v, vlans: [ { id: '10', ports: { lan1: 'u' } }, { id: '20', ports: { lan1: 'u' } } ] }) !== null);
check('mgmt missing', run('vlan', { ...v, management: '30' }) !== null);
check('vlan off', run('vlan', { enabled: false }) === null);
check('restored bridge', get('network', 'lan', 'device') == 'br-lan' && get('network', 'wrtmax_vlan10', 'vlan') === null
      && get('wireless', 'default_radio0', 'network') == 'lan');

// security
let s = { ssh_enabled: true, ssh_port: '2222', ssh_password: false, allow_cidrs: [ '192.168.1.0/24' ],
          macfilter: 'deny', maclist: [ 'aa:bb:cc:dd:ee:ff' ], isolate: true };
check('bad cidr', run('security', { ...s, allow_cidrs: [ '1.2.3.4/40' ] }) !== null);
check('empty allow list', run('security', { ...s, macfilter: 'allow', maclist: [] }) !== null);
check('security ok', run('security', s) === null);
check('ssh port', get('dropbear', 'main', 'Port') == '2222' && get('dropbear', 'main', 'PasswordAuth') == 'off');
check('fw rule', get('firewall', 'wrtmax_mgmt_reject', 'target') == 'REJECT');
check('mac upper', get('wireless', 'default_radio0', 'maclist')[0] == 'AA:BB:CC:DD:EE:FF');

// advanced
let a = { hostname: 'WrtMax', zonename: 'Asia/Aden', timezone: '<+03>-3', ntp: [ 'pool.ntp.org' ], mtu: '1500',
          stp: true, igmp_snooping: true, beacon_int: '100', dtim_period: '2', noscan: false, legacy_rates: false,
          ieee80211r: false, ieee80211k: true, ieee80211v: true, mobility_domain: 'a1b2' };
check('bad hostname', run('advanced', { ...a, hostname: 'a b' }) !== null);
run('wifi_defaults', {});
check('11r on open rejected', run('advanced', { ...a, ieee80211r: true }) !== null);
check('advanced ok', run('advanced', a) === null);
check('zonename', get('system', '@system[0]', 'zonename') == 'Asia/Aden');
check('11v', get('wireless', 'default_radio0', 'bss_transition') == '1');

printf('backend: %d passed, %d failed\n', passed, failed);
exit(failed ? 1 : 0);
