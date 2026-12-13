#
# WrtMax Firmware Solutions - WrtMax LuCI theme
# Based on an Apache-2.0 licensed LuCI theme, see NOTICE.
# Licensed under the Apache License 2.0
#

include $(TOPDIR)/rules.mk

LUCI_TITLE:=WrtMax Theme
LUCI_DEPENDS:=
LUCI_PKGARCH:=all

PKG_VERSION:=1.0.0
PKG_RELEASE:=1
PKG_LICENSE:=Apache-2.0
PKG_MAINTAINER:=WrtMax Firmware Solutions

LUCI_MINIFY_CSS:=0

define Package/luci-theme-wrtmax/conffiles
/etc/config/wrtmax_ui
endef

include $(TOPDIR)/feeds/luci/luci.mk

# call BuildPackage - OpenWrt buildroot signature
