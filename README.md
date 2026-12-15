# WrtMax for DAVOLINK DV01-901H

Firmware build project: access-point firmware with the WrtMax theme and administration pages.

## Read this first

| Item | State |
|---|---|
| WitWRT 24.10.8 source | **Not found.** No public source repository was located (witwrt.com publishes no source link). |
| Default build base | Official **OpenWrt v24.10.8** (`0b795ce7`), kernel **6.6.144**. **This is not WitWRT.** |
| WitWRT build | Supported: run the workflow with `base=witwrt` and give your repository URL and ref. Never tested. |
| Flashable image | **Not produced by default.** The flash layout of this router is not verified. |
| Default output | An initramfs image that runs from RAM. It declares every flash partition read-only. |
| Full compile / hardware boot | **Not performed.** See [TEST-REPORT.md](TEST-REPORT.md). |

## Quick start
1. Put this folder in a GitHub repository (keep `.github/`).
2. Actions → *Build WrtMax DV01-901H* → *Run workflow* → `base=openwrt`.
3. Download the artifact and follow [INSTALLATION.md](INSTALLATION.md) (RAM boot, backup, then optional flashing).

## Defaults
- IP `192.168.1.20/24`, bridge `br-lan` = LAN1..LAN5 (the former WAN jack is LAN5)
- No WAN/WAN6, no NAT, no DHCP/DHCPv6/RA (dnsmasq and odhcpd are not in the image)
- 2.4 GHz `AbduRaheem_2G`, channel 6, 20 MHz; 5 GHz `AbduRaheem_5G`, channel 36, 40 MHz
- Country PA, open network, TX power target 30 dBm (the driver and regulations limit real output)
- User `root`, no password. **Set one after first login.**

## Web interface
LuCI with the WrtMax theme: Network Overview, Quick Setup (AP, 802.11s Mesh, WDS, VLAN), Security,
Advanced Settings. Every change made there is undone after 90 seconds unless confirmed.
It uses current LuCI APIs (menu.d, JavaScript views, rpcd ucode backend) in place of Lua controllers.

## Layout
`package/` the two packages · `target/` device tree and image definition · `scripts/` build tools ·
`tests/` automated tests · `hardware/` flash layout data · `assets/` your original logo

More: [HARDWARE.md](HARDWARE.md) · [BUILD.md](BUILD.md) · [RECOVERY.md](RECOVERY.md) · [العربية](README-AR.md)
