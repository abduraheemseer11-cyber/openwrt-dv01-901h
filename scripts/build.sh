#!/bin/bash
# Full firmware build.  usage: build.sh <openwrt|witwrt> [work-dir]
# FIT_CONFIG=<name> overrides the FIT configuration name (default config@1).
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
BASE="${1:?usage: build.sh <openwrt|witwrt> [work-dir]}"
WORK="$(mkdir -p "${2:-$ROOT/work}" && cd "${2:-$ROOT/work}" && pwd)"
TREE="$WORK/source"; OUT="$WORK/output"
step() { echo; echo "===== $* ====="; }

step "Fetch and verify source"; "$ROOT/scripts/fetch-source.sh" "$BASE" "$TREE"
step "Integrate device and packages"
python3 "$ROOT/scripts/integrate.py" "$TREE" --fit-config "${FIT_CONFIG:-config@1}"
step "Feeds"; (cd "$TREE" && ./scripts/feeds update -a && ./scripts/feeds install -a)
step "Configure"; cp "$ROOT/config/wrtmax.config" "$TREE/.config"; make -C "$TREE" defconfig
python3 "$ROOT/scripts/check-config.py" "$TREE/.config"
step "Download"; make -C "$TREE" -j8 download
step "Compile"
if ! make -C "$TREE" -j"$(nproc)"; then
	echo "parallel build failed; repeating single-threaded with full log"
	make -C "$TREE" -j1 V=s
fi
step "Collect"; "$ROOT/scripts/collect.sh" "$TREE" "$OUT"
