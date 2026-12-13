Evidence used for the board port: `davolink-dv01-901h-from-firmware.dtb` (DTB extracted from the vendor
firmware, 24.10.8 / kernel 6.6) and `vendor-dtb-decompiled.dts` (flat decompile of it).
Vendor values mirrored in the DTS: SPI-NOR map (ART @0x170000, calibration cells 0x1000/0x5000 size 0x2f20),
SPI-NAND map (rootfs UBI 0x5200000, RESV2, qcacfg, qcalog), GPIOs (reset 63, WPS 4, WLAN LED 58, USB power 3),
switch port order (port1=LAN4 … port4=LAN1, port5=WAN→LAN5), pinmux (SPI gpio55-57 drive 12, CS 54/59, UART 60/61, MDIO 52/53).
Not in the DTB, therefore not guessed: MAC address source (bootloader fixup is assumed; a random MAC is frozen at first boot).
