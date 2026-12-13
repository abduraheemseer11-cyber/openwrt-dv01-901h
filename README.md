# WrtMax – DAVOLINK DV01-901H (ImmortalWrt 24.10)

Complete GitHub Actions project that builds a WrtMax-branded ImmortalWrt firmware for the
DAVOLINK DV01-901H (IPQ4019, 256 MB RAM, 16 MB NOR + 128 MB SPI-NAND, QCA8337N switch).

## Build (3 steps)
1. Create a GitHub repository and upload the *contents* of this folder.
2. (Strongly recommended) copy your vendor firmware `witwrt-...davolink_dv01-901h...sysupgrade.bin`
   into `vendor/`. The workflow reads the correct **FIT configuration name** from it automatically.
3. Actions → **Build WrtMax DV01-901H** → *Run workflow*. Download `WrtMax-DV01-901H-firmware`
   (`*-sysupgrade.bin`, `*-factory.ubi`, SHA256SUMS.txt) when it finishes (~1.5–3 h).

ImmortalWrt `v24.10.8` is used when that tag exists; otherwise the newest `v24.10.x` tag
(`v24.10.7` at the time of writing – `v24.10.8` is not published upstream yet).

## What is in it
| Area | Implementation |
|---|---|
| Board support | `target/.../qcom-ipq4019-dv01-901h.dts` written from the DTB inside the vendor firmware (partitions, GPIOs, switch port order, ART calibration cells) on the in-tree ECW5211 pattern; device recipe `image/dv01-901h.mk` (UbiFit, sysupgrade + factory.ubi); sysupgrade/board.d/LED hooks added by `scripts/apply-overlay.sh` |
| Ports | switch ports are `lan1..lan4` and the former WAN jack is **`lan5`**; all five are in `br-lan` |
| Network defaults | LAN `192.168.1.20/24`, no WAN/WAN6, DHCPv4 + DHCPv6 + RA disabled, AP/bridge mode (`files/etc/uci-defaults/90-wrtmax-defaults`) |
| Wi-Fi defaults | `AbduRaheem_2G` ch 6 HT20, `AbduRaheem_5G` ch 36 VHT40, both open, country `PA`, TX power target 30 dBm (`files/usr/libexec/wrtmax-wifi-defaults`, applied per radio when it appears) |
| Theme | `luci-theme-wrtmax`: the Argon-based responsive theme fully re-branded (no Argon name/logo/assets), purple palette, WrtMax logo, custom login, English only, desktop + mobile, light/dark |
| Web app | `luci-app-wrtmax`: **Network Overview**, **Quick Setup** (AP, Mesh 802.11s, WDS, VLAN), **Security**, **Advanced Settings**; all via UCI/ubus with LuCI's confirm-or-rollback apply |
| Identity | `/etc/banner`, hostname `WrtMax`, `DISTRIB_ID=WrtMax`, footer "WrtMax Firmware Solutions – 776 538 297" |

## Honest status (please read)
* Static checks pass (`scripts/check.sh`: shell/JSON/JS syntax, DTS label check, UCI logic unit tests).
* The **full firmware build and the first flash have not been run** by the author of this project –
  that needs the GitHub runner and your device. Nothing touches the NOR bootloader/ART.
* `DEVICE_DTS_CONFIG` (FIT config) defaults to `config@ap.dk01.1-c2` (the QSDK board family this PCB
  matches). Provide `vendor/*.bin` to make it exact. A wrong value only causes a non-booting image;
  recover over serial/TFTP with your vendor U-Boot.
* The default Wi-Fi is **open** and the root password is empty (as requested). Set a password under
  *WrtMax → Security* before connecting this AP to a real network.
* TX power 30 dBm is a *target*; the driver caps it to the regulatory domain and the calibration data.
* Flash: from the vendor OpenWrt-based firmware use `sysupgrade -n WrtMax-...-sysupgrade.bin`
  (board id `davolink_dv01-901h` matches). Keep a backup of the NAND/ART first.

## Layout
`.github/workflows/build.yml` · `config/wrtmax.config` · `target/` (DTS, recipe) · `files/` (first boot) ·
`package/luci-theme-wrtmax` · `package/luci-app-wrtmax` · `scripts/` · `tools/fit-config.py` ·
`hardware/` (vendor DTB + decompiled DTS) · `tests/`

---
## بالعربي (ملخص)
مشروع GitHub Actions كامل لبناء فيرمور WrtMax على ImmortalWrt 24.10 لراوتر DV01-901H.
ارفع محتويات المجلد إلى مستودع، وضع ملف الفيرمور الأصلي (sysupgrade.bin) داخل مجلد `vendor/` ثم شغّل
Actions ← Build WrtMax DV01-901H. الإعدادات الافتراضية: LAN=192.168.1.20 بدون WAN وبدون DHCP/DHCPv6،
منفذ WAN صار LAN5، الشبكتان AbduRaheem_2G (قناة 6/‏20MHz) وAbduRaheem_5G (قناة 36/‏40MHz) مفتوحتان،
الدولة PA، وواجهة WrtMax بنفسجية (إنجليزية، ديسكتوب+موبايل) مع Quick Setup بأوضاع AP/MESH/WDS/VLAN.
تنبيه: لم يُجرَّب البناء الكامل ولا الفلاش على الجهاز؛ اقرأ قسم "Honest status" أعلاه.
