#!/bin/bash
# usage: collect.sh <built-tree> <output-dir>
set -euo pipefail
TREE="$1"; OUT="$2"
BIN="$TREE/bin/targets/ipq40xx/generic"
MODE="$(cat "$TREE/.wrtmax-mode")"
mkdir -p "$OUT"

die() { echo "ERROR: $*" >&2; exit 1; }
shopt -s nullglob
initramfs=("$BIN"/*davolink_dv01-901h-initramfs*.itb)
sysupgrade=("$BIN"/*davolink_dv01-901h*sysupgrade.bin)
manifest=("$BIN"/*.manifest)
[ ${#initramfs[@]} -eq 1 ] || die "initramfs image was not produced"
[ ${#manifest[@]} -ge 1 ] || die "manifest was not produced"
if [ "$MODE" = ram-only ]; then
	[ ${#sysupgrade[@]} -eq 0 ] || die "a flashable image appeared without a verified layout"
else
	[ ${#sysupgrade[@]} -eq 1 ] || die "sysupgrade image was not produced"
fi
for p in luci-app-wrtmax luci-theme-wrtmax wpad-mbedtls kmod-ath10k ath10k-firmware-qca4019; do
	grep -q "^$p " "${manifest[0]}" || die "package missing from image: $p"
done
for p in dnsmasq odhcpd-ipv6only kmod-ath10k-ct wpad-basic-mbedtls; do
	if grep -q "^$p " "${manifest[0]}"; then die "package must not be in image: $p"; fi
done

cp "${initramfs[0]}" "${manifest[0]}" "$OUT/"
if [ "$MODE" != ram-only ]; then cp "${sysupgrade[0]}" "$OUT/"; fi
cp "$TREE/.config" "$OUT/full.config"
{
	echo "WrtMax firmware for DAVOLINK DV01-901H"
	cat "$TREE/.wrtmax-source"
	grep -q '^BASE=openwrt' "$TREE/.wrtmax-source" && echo "NOTE: built from official OpenWrt, NOT from WitWRT."
	echo "TARGET=ipq40xx/generic"
	echo "MODE=$MODE"
	echo "BUILT_UTC=$(date -u +%Y-%m-%dT%H:%M:%SZ)"
	echo "HARDWARE_BOOT_TEST=not performed"
} > "$OUT/BUILD-INFO.txt"
(cd "$OUT" && sha256sum -- $(ls | grep -v '^SHA256SUMS.txt$') > SHA256SUMS.txt)
ls -l "$OUT"
