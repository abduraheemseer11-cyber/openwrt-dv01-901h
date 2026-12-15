#!/bin/bash
# usage: fetch-source.sh <openwrt|witwrt> <destination>
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
. "$ROOT/config/source.env"
BASE="${1:?base: openwrt or witwrt}"; DEST="${2:?destination}"

case "$BASE" in
openwrt) REPO="$OPENWRT_REPO"; REF="$OPENWRT_REF" ;;
witwrt)
	REPO="$WITWRT_REPO"; REF="$WITWRT_REF"
	if [ -z "$REPO" ] || [ -z "$REF" ]; then
		echo "ERROR: BASE=witwrt needs WITWRT_REPO and WITWRT_REF." >&2
		echo "No public WitWRT source repository was found by this project; ask the WitWRT vendor." >&2
		exit 1
	fi ;;
*) echo "ERROR: unknown base '$BASE'" >&2; exit 1 ;;
esac

[ ! -e "$DEST" ] || { echo "ERROR: $DEST already exists" >&2; exit 1; }
git init -q "$DEST"
git -C "$DEST" remote add origin "$REPO"
git -C "$DEST" fetch -q --depth 1 origin "$REF"
git -C "$DEST" checkout -q FETCH_HEAD
HEAD="$(git -C "$DEST" rev-parse HEAD)"

if [ "$BASE" = openwrt ] && [ "$HEAD" != "$OPENWRT_COMMIT" ]; then
	echo "ERROR: $REF is at $HEAD, expected $OPENWRT_COMMIT" >&2; exit 1
fi
KVER="6.6$(sed -n 's/^LINUX_VERSION-6\.6 = //p' "$DEST/include/kernel-6.6")"
[ "$KVER" = "$EXPECT_KERNEL" ] || { echo "ERROR: kernel is $KVER, expected $EXPECT_KERNEL" >&2; exit 1; }
[ -d "$DEST/target/linux/ipq40xx/generic" ] || { echo "ERROR: target $EXPECT_TARGET not found" >&2; exit 1; }
grep -q 'VERSION_NUMBER),24\.10\.8)' "$DEST/include/version.mk" || { echo "ERROR: tree is not release 24.10.8" >&2; exit 1; }

printf 'BASE=%s\nREPO=%s\nREF=%s\nCOMMIT=%s\nKERNEL=%s\n' "$BASE" "$REPO" "$REF" "$HEAD" "$KVER" > "$DEST/.wrtmax-source"
echo "OK: $BASE $REF ($HEAD), kernel $KVER, target $EXPECT_TARGET"
