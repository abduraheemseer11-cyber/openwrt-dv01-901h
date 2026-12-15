# Recovery

| Situation | Action |
|---|---|
| RAM image does not start | Power cycle: the stock firmware is untouched. |
| Wrong IP or locked out after a change | Wait 90 seconds; an unconfirmed change is undone (also after a reboot). |
| Forgot settings, router runs from flash | Failsafe: press reset when the console asks, then `firstboot -y && reboot` at 192.168.1.1. |
| Flashed system does not boot | RAM-boot the initramfs again (INSTALLATION.md stage 2) and restore the NAND area. |
| NOR or bootloader damaged | Needs an external SPI programmer and your `nor-full.bin`. This firmware never writes NOR. |

## Restoring the NAND area
Use the offset and size you put in `verified-layout.env` (decimal blocks of 128 KiB), from a RAM-booted
**verified** build, where that area is the `ubi` partition:

    dd if=nand-full.bin of=area.bin bs=131072 skip=<offset/131072> count=<size/131072>
    scp -O area.bin root@192.168.1.20:/tmp/
    ssh root@192.168.1.20 "mtd write /tmp/area.bin ubi"

The area can be large for 256 MB of RAM; check free space in /tmp first. This restores data only, not the
spare (OOB) bytes, and has not been tested on this router. If the stock U-Boot offers its own NAND write
commands, follow its documentation instead.
