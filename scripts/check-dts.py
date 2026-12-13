#!/usr/bin/env python3
"""Light DTS sanity check: balanced braces, and every &label used is defined here or in the
known SoC dtsi labels (qcom-ipq4019.dtsi + OpenWrt switch/phy patches)."""
import re, sys, pathlib
p = pathlib.Path(__file__).resolve().parent.parent / "target/linux/ipq40xx/files-6.6/arch/arm/boot/dts/qcom/qcom-ipq4019-dv01-901h.dts"
s = re.sub(r"/\*.*?\*/", "", p.read_text(), flags=re.S)
s = re.sub(r"//[^\n]*", "", s)
if s.count("{") != s.count("}"): sys.exit("DTS: unbalanced braces")
if s.count("<") != s.count(">"): sys.exit("DTS: unbalanced <>")
SOC = set("""tlmm blsp_dma blsp1_spi1 blsp1_uart1 cryptobam crypto prng watchdog mdio ethphy0 ethphy1 ethphy2 ethphy3 ethphy4
gmac switch swport1 swport2 swport3 swport4 swport5 wifi0 wifi1 usb3_ss_phy usb3_hs_phy usb3 usb2_hs_phy usb2""".split())
defined = set(re.findall(r"^\s*([A-Za-z_][\w]*):", s, flags=re.M))
used = set(re.findall(r"&([A-Za-z_]\w*)", s))
missing = used - SOC - defined
if missing: sys.exit("DTS: undefined labels: %s" % sorted(missing))
for part in ("0:ART", "0:APPSBL", "rootfs"):
    if '"%s"' % part not in s: sys.exit("DTS: partition %s missing" % part)
print("dts check ok (%d labels used)" % len(used))
