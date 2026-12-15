# Hardware

| Component | Value | Source / confidence |
|---|---|---|
| SoC | Qualcomm IPQ4019 | owner specification |
| RAM | 256 MB | owner specification |
| SPI-NOR | Winbond W25Q32, **4 MB** (CS0) | owner specification; size is also read from the JEDEC ID at boot |
| SPI-NAND | Winbond **128 MB**, 2 KiB page, 128 KiB block (CS1) | owner specification; geometry is that of 1 Gbit Winbond SPI-NAND, detected by the kernel |
| Wi-Fi | 2 x IPQ4019 internal radios (ath10k) | SoC design |
| Ethernet | IPQ4019 internal switch + QCA8075 PHY | SoC design and third-party DTS |
| QCA8337N | listed by the owner, **not declared** | unconfirmed; inspect the PCB. If it is really fitted, the device tree must be changed |
| Ports | 5, all LAN | physical order of lan1..lan5 is unverified |
| GPIO | reset 63, WPS 4, SPI chip selects 54/59 | third-party DTS, **unverified** |
| Status LEDs | **not declared** | GPIO numbers unknown |
| USB | USB 2.0 and 3.0 controllers enabled | whether a connector exists is unverified |
| Calibration | ART + 0x1000 and 0x5000, 0x2f20 bytes | standard QCA4019 layout inside ART |
| Ethernet MAC | not read from flash | storage location unverified; may be random on each boot |
| ath10k board file | generic | without the vendor board data, range and TX power are not optimal |

Third-party reference: <https://github.com/mohmednade2/immortalwrt-dv01-901h> (commit 7178db7). Only hardware
numbers were taken from it; it states a 16 MB NOR, which contradicts your W25Q32 and was not used.

## Flash layout (CANDIDATE, unverified)
SPI-NOR, all read-only (`hardware/candidate-nor.tsv`):

| Name | Offset | Size |
|---|---|---|
| 0:SBL1 | 0x000000 | 0x040000 |
| 0:MIBIB | 0x040000 | 0x020000 |
| 0:QSEE | 0x060000 | 0x060000 |
| 0:CDT | 0x0c0000 | 0x010000 |
| 0:DDRPARAMS | 0x0d0000 | 0x010000 |
| 0:APPSBLENV | 0x0e0000 | 0x010000 |
| 0:APPSBL | 0x0f0000 | 0x080000 |
| 0:ART | 0x170000 | 0x010000 |
| vmacs | 0x180000 | 0x080000 |
| nor-full | 0x000000 | 0x400000 |

SPI-NAND: one read-only partition `nand-full`, 0x0 + 0x8000000. Its real layout is unknown.

In verified mode only your UBI area is writable; ART and everything else stay read-only.
