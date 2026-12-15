include $(TOPDIR)/rules.mk

LUCI_TITLE:=WrtMax administration (overview, quick setup, security, advanced)
LUCI_DEPENDS:=+luci-base +luci-mod-system +rpcd-mod-ucode +rpcd-mod-iwinfo +rpcd-mod-luci \
	+ucode-mod-uci +ucode-mod-fs +iw +firewall4
LUCI_PKGARCH:=all

PKG_LICENSE:=Apache-2.0
PKG_VERSION:=1.0.0
PKG_RELEASE:=1

define Package/luci-app-wrtmax/conffiles
/etc/config/wrtmax
endef

include $(TOPDIR)/feeds/luci/luci.mk

# call BuildPackage - OpenWrt buildroot signature
