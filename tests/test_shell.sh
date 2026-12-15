#!/bin/bash
# Real uci + real scripts against copies of stock config files.
# usage: test_shell.sh <host-tools-prefix>
set -u
P="$1"; ROOT="$(cd "$(dirname "$0")/.." && pwd)"
APP="$ROOT/package/luci-app-wrtmax/root"
T="$(mktemp -d)"; trap 'rm -rf "$T"' EXIT
pass=0; fail=0
check() { if eval "$2"; then pass=$((pass+1)); else fail=$((fail+1)); echo "FAIL $1"; fi; }
export LD_LIBRARY_PATH="$P/lib"

mkdir -p "$T/cfg" "$T/save" "$T/bin" "$T/state"
cp "$ROOT"/tests/fixtures/* "$T/cfg/"
printf '#!/bin/sh\nexec "%s/bin/uci" -c "%s/cfg" -p "%s/save" "$@"\n' "$P" "$T" "$T" > "$T/bin/uci"
chmod +x "$T/bin/uci"
U="$T/bin/uci"

# factory defaults
sed 's#^/etc/init.d/wrtmax enable#true#' "$APP/etc/uci-defaults/90-wrtmax-defaults" > "$T/defaults.sh"
PATH="$T/bin:$PATH" sh "$T/defaults.sh"; rc=$?
check "defaults run"        "[ $rc = 0 ]"
check "IP 192.168.1.20"     "[ \"$($U get network.lan.ipaddr)\" = 192.168.1.20 ]"
check "netmask"             "[ \"$($U get network.lan.netmask)\" = 255.255.255.0 ]"
check "WAN removed"         "! $U -q get network.wan >/dev/null"
check "WAN6 removed"        "! $U -q get network.wan6 >/dev/null"
check "five LAN ports"      "[ \"$($U get network.@device[0].ports)\" = 'lan1 lan2 lan3 lan4 lan5' ]"
check "DHCP off"            "[ \"$($U get dhcp.lan.ignore)\" = 1 ]"
check "DHCPv4 disabled"     "[ \"$($U get dhcp.lan.dhcpv4)\" = disabled ]"
check "DHCPv6 disabled"     "[ \"$($U get dhcp.lan.dhcpv6)\" = disabled ]"
check "RA disabled"         "[ \"$($U get dhcp.lan.ra)\" = disabled ]"
check "no wan firewall"     "! $U show firewall | grep -q \"'wan'\""
check "no forwarding"       "! $U -q get firewall.@forwarding[0] >/dev/null"
check "hostname"            "[ \"$($U get system.@system[0].hostname)\" = WrtMax ]"
$U set network.lan.ipaddr=10.1.1.1; $U commit
PATH="$T/bin:$PATH" sh "$T/defaults.sh"
check "user setting kept on rerun" "[ \"$($U get network.lan.ipaddr)\" = 10.1.1.1 ]"

# rollback
export WRTMAX_CONFIG_DIR="$T/cfg" WRTMAX_STATE_DIR="$T/state" WRTMAX_RELOAD=true WRTMAX_UPTIME="$T/uptime"
echo "100.0 1" > "$T/uptime"
R="$APP/usr/libexec/wrtmax/rollback"
sh "$R" backup; $U set network.lan.ipaddr=10.2.2.2; $U commit network
sh "$R" start aaaa 1; sleep 3.5
check "unconfirmed change is rolled back" "[ \"$($U get network.lan.ipaddr)\" = 10.1.1.1 ] && [ ! -f $T/state/pending ]"
sh "$R" backup; $U set network.lan.ipaddr=10.3.3.3; $U commit network
sh "$R" start bbbb 1
check "wrong token refused" "! sh $R confirm cccc"
sh "$R" confirm bbbb; sleep 3.5
check "confirmed change is kept" "[ \"$($U get network.lan.ipaddr)\" = 10.3.3.3 ]"
sh "$R" backup; $U set network.lan.ipaddr=10.4.4.4; $U commit network
echo "dddd 190" > "$T/state/pending"; sh "$R" boot
check "reboot during window restores" "[ \"$($U get network.lan.ipaddr)\" = 10.3.3.3 ]"

echo "shell: $pass passed, $fail failed"
[ $fail = 0 ]
