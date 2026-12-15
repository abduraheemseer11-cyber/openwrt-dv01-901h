{%
// Renders the real theme templates with stub globals. argv: theme-dir page-path kind
'use strict';
const themes = ARGV[0], path = split(ARGV[1], '/'), kind = ARGV[2];
global._ = (s) => s;
global.striptags = (s) => replace('' + s, /<[^>]*>/g, '');
global.entityencode = (s) => replace(replace('' + (s ?? ''), '<', '&lt;'), '"', '&quot;');
const scope = {
	ubus: { call: () => ({ hostname: 'WrtMax', rootfs_type: 'squashfs' }) },
	http: { prepare_content: () => null },
	dispatcher: { lang: 'en', lookup: () => null, build_url: (...parts) => '/cgi-bin/luci/' + join('/', parts) },
	ctx: { request_path: path }, node: { title: 'Test' }, css: null,
	media: '/luci-static/wrtmax', resource: '/luci-static/resources',
	version: { distversion: '24.10.8', distrevision: 'test' }, duser: 'root', fuser: null
};
// same as LuCI: include('header') resolves to the base wrapper around the theme file
const real_include = include;
if (kind == 'login') {
	const inner = (name, extra) => real_include(themes + '/' + name + '.ut', { ...scope, ...extra });
	real_include(themes + '/sysauth.ut', { ...scope, include: inner });
}
else {
	include(themes + '/header.ut', { ...scope, blank_page: false });
	printf('<script src="/luci-static/resources/luci.js"></script>\n<script>L = new LuCI(%J);</script>\n', {
		media: scope.media, resource: scope.resource, scriptname: '/cgi-bin/luci', pathinfo: '/' + ARGV[1],
		requestpath: path, dispatchpath: path, pollinterval: 3, ubuspath: '/ubus/', sessionid: '0123456789abcdef0123456789abcdef',
		token: 'x', nodespec: { satisfied: true, action: { type: 'view' } }, apply_rollback: 90, apply_holdoff: 4, apply_timeout: 5, apply_display: 1.5 });
	printf('<div id="view"></div>\n<script>L.require("ui").then(ui => ui.instantiateView("%s"));</script>\n', 'wrtmax/' + path[2]);
	include(themes + '/footer.ut', { ...scope, blank_page: false });
}
-%}
