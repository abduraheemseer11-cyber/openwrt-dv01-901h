# WrtMax - DAVOLINK DV01-901H device definition
# appended to target/linux/ipq40xx/image/generic.mk by scripts/apply-overlay.sh
#
# DEVICE_DTS_CONFIG is the FIT configuration node name that the stock U-Boot
# asks for. It is written by scripts/apply-overlay.sh from hardware/fit-config.txt
# (or auto-detected from vendor/*.bin). Placeholder replaced at build time:
define Device/davolink_dv01-901h
	$(call Device/FitImage)
	$(call Device/UbiFit)
	DEVICE_VENDOR := DAVOLINK
	DEVICE_MODEL := DV01-901H
	SOC := qcom-ipq4019
	BLOCKSIZE := 128k
	PAGESIZE := 2048
	DEVICE_DTS_CONFIG := @@FIT_CONFIG@@
	DEVICE_PACKAGES := -wpad-openssl -luci-app-cpufreq
endef
TARGET_DEVICES += davolink_dv01-901h
