# Test report (2026-12-15)

| Check | Result |
|---|---|
| Source: OpenWrt v24.10.8, commit, kernel 6.6.144, ipq40xx/generic | **Passed** (`fetch-source.sh`) |
| Source: WitWRT | **Not done** - no public source |
| Static project checks | **85 / 85** |
| Backend logic with real ucode + uci | **50 / 50** |
| Factory defaults and 90 s rollback with real shell + uci | **18 / 18** |
| Web interface in Chromium (phone, tablet, desktop), sample data | **54 / 54** |
| Device tree compile, RAM-only and verified modes (synthetic layout) | **Passed** - Linux 6.6.144 dtsi + OpenWrt patches, dtc built from Linux 4.16 sources |
| Integration into the real v24.10.8 tree | **Passed** |
| `make defconfig` package selection | **Passed**, with sandbox workarounds: host prerequisite check skipped, awk shim, feeds from the GitHub openwrt-24.10 branches instead of the pinned commits |
| Full firmware compilation | **Not run** - build host lacks required tools, package installs and most download hosts were blocked |
| GitHub Actions workflow | **Not run** (YAML parsed only) |
| Hardware boot, Wi-Fi, Ethernet, flashing | **Not run** - no router available |

A successful compile would still not prove that the image is safe to flash.

## Known limitations
- Traffic counters cover br-lan CPU traffic, not hardware-switched or per-internet traffic.
- Wired hosts are listed only if they recently talked to the router (ARP).
- 802.11r needs WPA2/WPA3; it cannot be enabled on the default open networks.
- Mesh and WDS controls depend on what the driver reports on the device; neither is hardware-tested.
