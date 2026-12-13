include $(TOPDIR)/rules.mk

LUCI_TITLE:=WrtMax Quick Setup, Security and Advanced settings
LUCI_DEPENDS:=+luci-base +rpcd +rpcd-mod-iwinfo +iwinfo +wpad-mesh-openssl
LUCI_PKGARCH:=all

PKG_VERSION:=1.0.0
PKG_RELEASE:=1
PKG_LICENSE:=Apache-2.0
PKG_MAINTAINER:=WrtMax Firmware Solutions

define Package/luci-app-wrtmax/conffiles
/etc/config/wrtmax
endef

include $(TOPDIR)/feeds/luci/luci.mk

# call BuildPackage - OpenWrt buildroot signature
