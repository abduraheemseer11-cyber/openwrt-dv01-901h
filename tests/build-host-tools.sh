#!/bin/bash
# Builds uci and ucode for the build host so the backend can be tested for real.
# needs: git cmake gcc libjson-c-dev
set -euo pipefail
P="$(mkdir -p "${1:?usage: $0 <prefix>}" && cd "$1" && pwd)"
get() { # url commit dir
	git init -q "$P/src/$3" && git -C "$P/src/$3" fetch -q --depth 1 "$1" "$2" && git -C "$P/src/$3" checkout -q FETCH_HEAD
}
build() {
	local d=$1; shift
	cmake -S "$P/src/$d" -B "$P/src/$d/build" -DCMAKE_INSTALL_PREFIX="$P" -DCMAKE_INSTALL_LIBDIR=lib \
		-DCMAKE_PREFIX_PATH="$P" -DCMAKE_INSTALL_RPATH="$P/lib" -DCMAKE_C_FLAGS="-I$P/include -w" \
		-DCMAKE_EXE_LINKER_FLAGS="-L$P/lib" -DCMAKE_SHARED_LINKER_FLAGS="-L$P/lib" \
		-DCMAKE_POLICY_VERSION_MINIMUM=3.5 "$@" >/dev/null
	cmake --build "$P/src/$d/build" -j"$(nproc)" >/dev/null
	cmake --install "$P/src/$d/build" >/dev/null
}
get https://github.com/openwrt/libubox.git 859f7dc923ed3bc9c4f33f8acbd4487fcf1d0bf7 libubox
get https://github.com/openwrt/uci.git 74f6277aabffc943d026f406df57c22595134c42 uci
get https://github.com/jow-/ucode.git fda347dd78e9e5be0bc52ec64ee8b99103ee4cbe ucode
build libubox -DBUILD_LUA=OFF -DBUILD_EXAMPLES=OFF
build uci -DBUILD_LUA=OFF
build ucode -DUBUS_SUPPORT=OFF -DRTNL_SUPPORT=OFF -DNL80211_SUPPORT=OFF -DULOOP_SUPPORT=OFF \
	-DRESOLV_SUPPORT=OFF -DSOCKET_SUPPORT=OFF -DLOG_SUPPORT=OFF -DZLIB_SUPPORT=OFF -DDIGEST_SUPPORT=OFF
echo "host tools installed in $P"
