# Building

## GitHub Actions (recommended)
*Run workflow* inputs: `base` (`openwrt` = plain OpenWrt v24.10.8, `witwrt` = your tree),
`witwrt_repo`, `witwrt_ref`, `fit_config`. Expect a few hours for a first build.
The job stops if the release, kernel 6.6.144, target, device tree, package selection or output set is wrong.

## Local (Ubuntu 24.04, about 30 GB free, not as root)
    sudo apt-get install build-essential clang flex bison g++ gawk gcc-multilib g++-multilib gettext git \
      libncurses-dev libssl-dev python3-setuptools rsync swig unzip zlib1g-dev file wget \
      cmake libjson-c-dev device-tree-compiler nodejs python3-yaml
    scripts/build.sh openwrt
Output is in `work/output/`: initramfs `.itb`, manifest, `full.config`, `BUILD-INFO.txt`, `SHA256SUMS.txt`
and, only with a verified layout, `sysupgrade.bin`. No factory image is generated: no vendor
factory format is known for this router.

## Tests
    tests/run-tests.sh                                   # static, backend, shell
    scripts/check-dts.sh <openwrt-tree> <linux-6.6.144>  # device tree
    # browser tests (need Playwright and a LuCI openwrt-24.10 checkout)
    python3 tests/ui/mockserver.py work/host <luci-tree> &
    python3 tests/ui/test_ui.py
The browser tests use the real templates, views and backend logic with **sample device data**.
