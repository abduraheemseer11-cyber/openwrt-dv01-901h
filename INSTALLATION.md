# Installation

There is no verified web-upgrade path from the stock firmware. Installation needs the **serial console**
(3.3 V TTL, usually 115200 8N1; locate the pads on your board) and a TFTP server.

## Stage 1 - record the stock state
Capture the complete stock boot log. Interrupt U-Boot and save the output of `printenv`.
Do **not** run `saveenv`, `erase` or `write` commands.

## Stage 2 - boot from RAM (writes nothing)
PC address 192.168.1.2, initramfs file in the TFTP folder, then in U-Boot:

    setenv ipaddr 192.168.1.1
    setenv serverip 192.168.1.2
    tftpboot 0x84000000 <initramfs file>.itb
    bootm 0x84000000#config@1

If U-Boot reports that the configuration is missing, use the name shown in the stock boot log and rebuild
with `fit_config=<that name>`. A power cycle returns to the stock firmware.

## Stage 3 - back up everything
Log in: `ssh root@192.168.1.20`, run `cat /proc/mtd`, and note the numbers of `nor-full` (N) and `nand-full` (M).
On the PC:

    ssh root@192.168.1.20 "cat /dev/mtdNro" > nor-full.bin                  # 4194304 bytes
    ssh root@192.168.1.20 "nanddump --bb=padbad /dev/mtdM" > nand-full.bin  # 134217728 bytes
    sha256sum nor-full.bin nand-full.bin

Read each one twice; the checksums must match. Keep two copies. They are unique to your router.
Also confirm here: all five ports link, both radios start, the buttons react (`logread`).

## Stage 4 - verify the layout
    python3 scripts/parse-mibib.py nor-full.bin
Continue only if the self-check passes. Copy `hardware/verified-layout.env.example` to
`hardware/verified-layout.env` and fill it from **your** output. Set `BOOTLOADER_BOOTS_UBI=yes` only if the
stock log or `printenv` shows that U-Boot loads a UBI volume named `kernel`. If it boots another way, stop:
this project does not support that yet. For GitHub Actions: `git add -f hardware/verified-layout.env`.

## Stage 5 - flash (at your own risk)
Rebuild, boot the **new** initramfs as in stage 2, then:

    scp -O <sysupgrade file>.bin root@192.168.1.20:/tmp/fw.bin
    ssh root@192.168.1.20 "sysupgrade -T /tmp/fw.bin && sysupgrade -n /tmp/fw.bin"

This path has never been tested on hardware. Do not use `sysupgrade -F`.
