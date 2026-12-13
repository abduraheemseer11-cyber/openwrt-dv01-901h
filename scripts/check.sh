#!/bin/bash
# Static validation of the WrtMax overlay (runs in CI before the long build).
set -euo pipefail
cd "$(dirname "$0")/.."
fail() { echo "CHECK FAILED: $*" >&2; exit 1; }
for f in files/etc/uci-defaults/* files/etc/hotplug.d/ieee80211/* files/usr/libexec/* scripts/*.sh package/*/root/etc/uci-defaults/*; do sh -n "$f" || bash -n "$f" || fail "shell syntax $f"; done
for f in $(find package -name '*.json') ; do python3 -m json.tool "$f" >/dev/null || fail "json $f"; done
for f in $(find package -path '*view/wrtmax/*.js'); do node -e "new Function(require('fs').readFileSync('$f','utf8'))" || fail "js $f"; done
node tests/core.test.js
python3 scripts/check-dts.py
# no foreign branding may remain in shipped UI/package files (NOTICE is the legal attribution)
if grep -rIil 'argon\|jerrykuku' package files config target --exclude=NOTICE; then fail "foreign theme branding found"; fi
grep -q 'AbduRaheem_2G' files/usr/libexec/wrtmax-wifi-defaults && grep -q '192.168.1.20' files/etc/uci-defaults/90-wrtmax-defaults || fail "defaults missing"
echo "all checks passed"
