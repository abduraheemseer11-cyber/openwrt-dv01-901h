#!/bin/bash
# usage: run-tests.sh [host-tools-prefix]   (tools are built there if missing)
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
P="$(mkdir -p "${1:-$ROOT/work/host}" && cd "${1:-$ROOT/work/host}" && pwd)"
export PYTHONDONTWRITEBYTECODE=1
python3 "$ROOT/tests/validate.py"
[ -x "$P/bin/ucode" ] && [ -x "$P/bin/uci" ] || "$ROOT/tests/build-host-tools.sh" "$P"
T="$(mktemp -d)"; trap 'rm -rf "$T"' EXIT
mkdir "$T/cfg" "$T/save"; cp "$ROOT"/tests/fixtures/* "$T/cfg/"
CFG="$T/cfg" SAVE="$T/save" LD_LIBRARY_PATH="$P/lib" "$P/bin/ucode" -L "$P/lib/ucode/*.so" \
	-L "$ROOT/package/luci-app-wrtmax/root/usr/share/wrtmax/*.uc" "$ROOT/tests/test_backend.uc"
"$ROOT/tests/test_shell.sh" "$P"
