#!/bin/bash
# Compile the device tree against the real Linux 6.6.144 SoC files + OpenWrt patches.
# usage: check-dts.sh <openwrt-tree> <linux-6.6.144-tree> [verified-layout.env]
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
OWRT="$(cd "$1" && pwd)"; LINUX="$(cd "$2" && pwd)"
DTC="${DTC:-dtc}"
TMP="$(mktemp -d)"; trap 'rm -rf "$TMP"' EXIT
mkdir -p "$TMP/arch/arm/boot/dts"
cp -r "$LINUX/arch/arm/boot/dts/qcom" "$TMP/arch/arm/boot/dts/"
for p in "$OWRT"/target/linux/ipq40xx/patches-6.6/*.patch; do
	grep -q 'qcom-ipq4019.dtsi' "$p" || continue
	(cd "$TMP" && patch -p1 --forward --no-backup-if-mismatch -s -f < <(awk '/^diff --git|^--- a\//{keep=($0 ~ /qcom-ipq4019\.dtsi/)} keep' "$p"))
done
# OpenWrt adds dt-bindings/soc/qcom,tcsr.h through its syscon patch
mkdir -p "$TMP/include"
awk '/^\+\+\+ /{f=($2 ~ /include\/dt-bindings\/soc\/qcom,tcsr.h$/); next} /^--- |^diff /{f=0} f && /^\+/{print substr($0,2)}' \
	"$OWRT"/target/linux/ipq40xx/patches-6.6/850-soc-add-qualcomm-syscon.patch > "$TMP/tcsr.h"
mkdir -p "$TMP/include/dt-bindings/soc" && mv "$TMP/tcsr.h" "$TMP/include/dt-bindings/soc/qcom,tcsr.h"
D="$TMP/arch/arm/boot/dts/qcom"
cp "$ROOT"/target/dts/* "$D/"
if [ -n "${3:-}" ]; then
	python3 "$ROOT/scripts/gen-flash-dtsi.py" --verified "$3" -o "$D/qcom-ipq4019-dv01-901h-flash.dtsi"
fi
cpp -nostdinc -undef -D__DTS__ -x assembler-with-cpp -I "$D" -I "$TMP/include" -I "$LINUX/include" \
	"$D/qcom-ipq4019-dv01-901h.dts" -o "$TMP/pre.dts"
"$DTC" -I dts -O dtb -o "${DTB_OUT:-$TMP/out.dtb}" "$TMP/pre.dts"
echo "DTS OK"
