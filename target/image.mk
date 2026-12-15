
define Device/davolink_dv01-901h
	$(call Device/FitImage)
	DEVICE_VENDOR := DAVOLINK
	DEVICE_MODEL := DV01-901H
	SOC := qcom-ipq4019
	DEVICE_DTS := qcom-ipq4019-dv01-901h
	DEVICE_DTS_CONFIG := @DTS_CONFIG@
	BLOCKSIZE := 128k
	PAGESIZE := 2048
	DEVICE_PACKAGES := kmod-ath10k ath10k-firmware-qca4019 -kmod-ath10k-ct \
		-ath10k-firmware-qca4019-ct wpad-mbedtls -wpad-basic-mbedtls \
		-dnsmasq -odhcpd-ipv6only -ppp -ppp-mod-pppoe \
		luci luci-theme-wrtmax luci-app-wrtmax nand-utils
	IMAGES :=
	# No IMAGES here: without a verified flash layout only the RAM-boot
	# initramfs image is produced (nothing can be flashed by mistake).
@FLASH_IMAGES@
endef
TARGET_DEVICES += davolink_dv01-901h
