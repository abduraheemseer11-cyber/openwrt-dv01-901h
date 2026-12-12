define Device/davolink_dv01-901h
  DEVICE_TITLE := Davolink DV01-901H (KT-708)
  SOC := qcom-ipq4019
  DEVICE_DTS := qcom-ipq4019-dv01-901h
  DEVICE_PACKAGES := kmod-ath10k-ct ath10k-firmware-qca4019-ct kmod-usb-dwc3-qcom usbutils kmod-leds-gpio
  IMAGES := sysupgrade.tar nand-factory.ubi
  KERNEL_SIZE := 4096k
  IMAGE/sysupgrade.tar := sysupgrade-tar | append-metadata
  IMAGE/nand-factory.ubi := append-ubi
endef
TARGET_DEVICES += davolink_dv01-901h
