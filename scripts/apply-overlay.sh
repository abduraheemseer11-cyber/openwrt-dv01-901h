#!/bin/bash
# Applies the WrtMax DV01-901H overlay onto an ImmortalWrt source tree.
# usage: scripts/apply-overlay.sh <immortalwrt-dir> [fit-config]
set -euo pipefail
SRC="$(cd "$(dirname "$0")/.." && pwd)"
IW="$(cd "${1:?usage: $0 <immortalwrt-dir> [fit-config]}" && pwd)"
T="$IW/target/linux/ipq40xx"
FIT="${2:-$(tr -d ' \r\n' < "$SRC/hardware/fit-config.txt")}"
die() { echo "ERROR: $*" >&2; exit 1; }
[ -f "$T/image/generic.mk" ] || die "not an ImmortalWrt tree: $IW"
case "$FIT" in config@*) ;; *) die "bad FIT config name '$FIT'";; esac

# 1. DTS
cp -v "$SRC/target/linux/ipq40xx/files-6.6/arch/arm/boot/dts/qcom/qcom-ipq4019-dv01-901h.dts" \
      "$T/files-6.6/arch/arm/boot/dts/qcom/"

# 2. device recipe
grep -q 'davolink_dv01-901h' "$T/image/generic.mk" && die "recipe already applied"
{ echo; sed "s|@@FIT_CONFIG@@|$FIT|" "$SRC/target/linux/ipq40xx/image/dv01-901h.mk"; } >> "$T/image/generic.mk"

# 3. board scripts (anchored inserts, fail loudly when an anchor is missing)
ins_after_first() { # file regex text
  grep -q "$2" "$1" || die "anchor '$2' not found in $1"
  sed -i "0,/$2/s//&\n$3/" "$1"
}
ins_after_first "$T/base-files/etc/board.d/02_network" '^[[:space:]]*case "\$board" in$' \
'\tdavolink,dv01-901h)\n\t\tucidef_set_interface_lan "lan1 lan2 lan3 lan4 lan5"\n\t\t;;'
ins_after_first "$T/base-files/etc/board.d/01_leds" '^[[:space:]]*case "\$board" in$' \
'davolink,dv01-901h)\n\tucidef_set_led_netdev "lan1" "LAN1" "green:lan1" "lan1"\n\tucidef_set_led_netdev "lan2" "LAN2" "green:lan2" "lan2"\n\tucidef_set_led_netdev "lan3" "LAN3" "green:lan3" "lan3"\n\tucidef_set_led_netdev "lan4" "LAN4" "green:lan4" "lan4"\n\tucidef_set_led_netdev "lan5" "LAN5" "green:lan5" "lan5"\n\t;;'
PL="$T/base-files/lib/upgrade/platform.sh"
[ "$(grep -c '^[[:space:]]teltonika,rutx10 |\\$' "$PL")" = 1 ] || die "platform.sh anchor"
sed -i 's/^[[:space:]]teltonika,rutx10 |\\$/\tdavolink,dv01-901h |\\\n&/' "$PL"

# 4. packages, files, branding
cp -a "$SRC/package/luci-theme-wrtmax" "$SRC/package/luci-app-wrtmax" "$IW/package/"
mkdir -p "$IW/files"; cp -a "$SRC/files/." "$IW/files/"
cp "$SRC/config/wrtmax.config" "$IW/.config"
echo "overlay applied (FIT config: $FIT)"
