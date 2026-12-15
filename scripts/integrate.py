#!/usr/bin/env python3
"""Add the DAVOLINK DV01-901H device and the WrtMax packages to a source tree.

usage: integrate.py <tree> [--fit-config NAME]
The mode depends on hardware/verified-layout.env:
  absent  -> RAM-boot (initramfs) image only; sysupgrade is refused on the device
  present -> validated, then a sysupgrade image is enabled
"""
import argparse, pathlib, re, shutil, sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / 'scripts'))
import importlib
flash = importlib.import_module('gen-flash-dtsi')

BOARD = 'davolink,dv01-901h'
MARK = '# wrtmax-dv01-901h'

def insert_after(path, anchor, text):
    s = path.read_text()
    if MARK in s and text in s:
        sys.exit(f'{path}: already integrated; start from a clean tree')
    i = s.find(anchor)
    if i < 0:
        sys.exit(f'{path}: expected text not found: {anchor!r}. The source tree differs; stop.')
    j = i + len(anchor)
    path.write_text(s[:j] + text + s[j:])

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('tree')
    ap.add_argument('--fit-config', default='config@1')
    ap.add_argument('--layout', default=str(ROOT / 'hardware/verified-layout.env'))
    a = ap.parse_args()
    tree = pathlib.Path(a.tree).resolve()
    target = tree / 'target/linux/ipq40xx'
    if not target.is_dir():
        sys.exit('not an OpenWrt-style tree with target ipq40xx: ' + str(tree))

    layout = pathlib.Path(a.layout)
    verified = layout.is_file()
    fit = a.fit_config
    if verified:
        env = flash.load_env(layout)
        flash.validate_verified(env)
        fit = env['FIT_CONFIG']
    if not re.fullmatch(r'[A-Za-z0-9@._-]+', fit):
        sys.exit('invalid FIT config name')

    dts = target / 'files-6.6/arch/arm/boot/dts/qcom'
    dts.mkdir(parents=True, exist_ok=True)
    for f in (ROOT / 'target/dts').iterdir():
        shutil.copy(f, dts / f.name)
    (dts / 'qcom-ipq4019-dv01-901h-flash.dtsi').write_text(flash.render(layout if verified else None))

    images = ('\tKERNEL_IN_UBI := 1\n\tIMAGES := sysupgrade.bin\n'
              '\tIMAGE/sysupgrade.bin := sysupgrade-tar | append-metadata') if verified else ''
    device = (ROOT / 'target/image.mk').read_text()
    device = device.replace('@DTS_CONFIG@', fit).replace('@FLASH_IMAGES@', images)
    mk = target / 'image/generic.mk'
    if 'Device/davolink_dv01-901h' in mk.read_text():
        sys.exit('device already defined; start from a clean tree')
    mk.write_text(mk.read_text() + device)

    insert_after(target / 'base-files/etc/board.d/02_network', 'case "$board" in\n',
                 f'\t{MARK}\n\t{BOARD})\n\t\tucidef_set_interface_lan "lan1 lan2 lan3 lan4 lan5"\n\t\t;;\n')

    platform = target / 'base-files/lib/upgrade/platform.sh'
    if verified:
        check = f'\t{BOARD})\n\t\tnand_do_platform_check {BOARD} "$1"\n\t\treturn $?\n\t\t;;\n'
        upgrade = f'\t{BOARD})\n\t\tnand_do_upgrade "$1"\n\t\t;;\n'
    else:
        msg = 'This WrtMax build has no verified flash layout. Upgrade refused.'
        check = f'\t{BOARD})\n\t\techo "{msg}"\n\t\treturn 1\n\t\t;;\n'
        upgrade = f'\t{BOARD})\n\t\techo "{msg}"\n\t\texit 1\n\t\t;;\n'
    insert_after(platform, 'platform_check_image() {\n\tcase "$(board_name)" in\n', f'\t{MARK}\n' + check)
    insert_after(platform, 'platform_do_upgrade() {\n\tcase "$(board_name)" in\n', f'\t{MARK}\n' + upgrade)

    for pkg in ('luci-app-wrtmax', 'luci-theme-wrtmax'):
        shutil.copytree(ROOT / 'package' / pkg, tree / 'package' / pkg)

    # restore executable bits (lost by web uploads or Windows)
    app = tree / 'package/luci-app-wrtmax/root'
    theme = tree / 'package/luci-theme-wrtmax/root'
    for pattern in ('etc/init.d/*', 'etc/uci-defaults/*', 'etc/hotplug.d/*/*', 'usr/libexec/wrtmax/*', 'usr/sbin/*'):
        for f in [*app.glob(pattern), *theme.glob(pattern)]:
            f.chmod(0o755)

    if verified:
        marker = tree / 'files/etc/wrtmax/flashable'
        marker.parent.mkdir(parents=True, exist_ok=True)
        marker.write_text('verified layout\n')

    (tree / '.wrtmax-mode').write_text('verified\n' if verified else 'ram-only\n')
    print('integrated, mode:', 'VERIFIED (sysupgrade enabled)' if verified else 'RAM-ONLY (no flashable image)')

if __name__ == '__main__':
    main()
