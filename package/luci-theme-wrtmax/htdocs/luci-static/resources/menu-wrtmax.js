'use strict';
'require baseclass';
'require ui';

const ICONS = {
	wrtmax: 'M3 12l9-8 9 8M5 10v10h14V10M10 20v-6h4v6',
	overview: 'M4 4h7v7H4zM13 4h7v4h-7zM13 10h7v10h-7zM4 13h7v7H4z',
	setup: 'M12 3l2 5 5 .5-4 3.5 1.5 5L12 14l-4.5 3 1.5-5-4-3.5 5-.5zM5 21h14',
	security: 'M12 3l8 3v5c0 5-3.5 8.5-8 10-4.500-1.500-8-5-8-10V6zM9 12l2 2 4-4',
	advanced: 'M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0M14 4v4M8 10v4M16 16v4',
	status: 'M3 12h4l2 6 4-14 2 8h6',
	system: 'M5 4h14v6H5zM5 14h14v6H5zM8 7h0M8 17h0',
	network: 'M12 3v6M5 21v-6h14v6M12 9v6',
	logout: 'M14 4h5v16h-5M10 8l-4 4 4 4M6 12h10'
};

function icon(name) {
	const ns = 'http://www.w3.org/2000/svg';
	const svg = document.createElementNS(ns, 'svg');
	const path = document.createElementNS(ns, 'path');
	svg.setAttribute('viewBox', '0 0 24 24');
	svg.setAttribute('aria-hidden', 'true');
	path.setAttribute('d', ICONS[name] || 'M5 12h14');
	svg.appendChild(path);
	return svg;
}

return baseclass.extend({
	__init__() {
		this.bindControls();
		ui.menu.load().then(L.bind(this.render, this));
	},

	render(tree) {
		const nav = document.querySelector('#wm-nav');
		const admin = ui.menu.getChildren(tree).filter(c => c.name === 'admin')[0];
		if (!nav || !admin)
			return;

		const list = E('ul');
		const path = L.env.dispatchpath;

		ui.menu.getChildren(admin).forEach(section => {
			const url = 'admin/' + section.name;
			const children = ui.menu.getChildren(section);

			/* the WrtMax pages are listed flat at the top */
			if (section.name === 'wrtmax') {
				children.forEach(page => list.appendChild(this.entry(page.name, page.title,
					L.url(url, page.name), path[1] === 'wrtmax' && path[2] === page.name)));
				return;
			}

			if (!children.length) {
				list.appendChild(this.entry(section.name, section.title, L.url(url), path[1] === section.name));
				return;
			}

			const sub = E('ul', {}, children.map(page => E('li', {}, E('a', {
				'href': L.url(url, page.name),
				'class': path[1] === section.name && path[2] === page.name ? 'active' : ''
			}, _(page.title)))));

			const li = E('li', { 'class': path[1] === section.name ? 'open' : '' });
			const button = E('button', { 'type': 'button', 'title': _(section.title), 'click': () => {
				if (document.body.classList.contains('wm-collapsed'))
					this.setCollapsed(false);
				li.classList.toggle('open');
			} }, [ icon(section.name), E('span', { 'class': 'wm-label' }, _(section.title) + ' ▾') ]);

			li.appendChild(button);
			li.appendChild(sub);
			list.appendChild(li);
		});

		nav.appendChild(list);
		this.renderTabs(tree);
	},

	entry(name, title, href, active) {
		return E('li', {}, E('a', { 'href': href, 'title': _(title), 'class': active ? 'active' : '' },
			[ icon(name), E('span', { 'class': 'wm-label' }, _(title)) ]));
	},

	/* third level tabs used by stock LuCI pages */
	renderTabs(tree) {
		let node = tree, url = [];
		for (let i = 0; i < 3 && node; i++) {
			node = node.children ? node.children[L.env.dispatchpath[i]] : null;
			url.push(L.env.dispatchpath[i]);
		}
		if (!node)
			return;
		const children = ui.menu.getChildren(node);
		if (!children.length)
			return;
		const box = document.querySelector('#tabmenu');
		box.appendChild(E('ul', { 'class': 'tabs' }, children.map(c => E('li', {
			'class': L.env.dispatchpath[3] === c.name ? 'active' : ''
		}, E('a', { 'href': L.url(url.join('/'), c.name) }, _(c.title))))));
		box.style.display = '';
	},

	store(key, value) {
		try { localStorage.setItem(key, value); } catch (e) {}
	},

	setCollapsed(state) {
		document.body.classList.toggle('wm-collapsed', state);
		this.store('wrtmax-collapsed', state ? '1' : '0');
	},

	bindControls() {
		const body = document.body;
		const narrow = window.matchMedia('(max-width: 900px)');
		try { body.classList.toggle('wm-collapsed', localStorage.getItem('wrtmax-collapsed') === '1'); } catch (e) {}

		document.querySelector('#wm-menu-btn').addEventListener('click', () => {
			if (narrow.matches)
				body.classList.toggle('wm-drawer');
			else
				this.setCollapsed(!body.classList.contains('wm-collapsed'));
		});
		document.querySelector('#wm-scrim').addEventListener('click', () => body.classList.remove('wm-drawer'));
		document.addEventListener('keydown', ev => { if (ev.key === 'Escape') body.classList.remove('wm-drawer'); });
		narrow.addEventListener('change', () => body.classList.remove('wm-drawer'));
		document.querySelector('#wm-theme-btn').addEventListener('click', () => {
			const root = document.documentElement;
			const dark = root.getAttribute('data-darkmode') !== 'true';
			root.setAttribute('data-darkmode', dark);
			this.store('wrtmax-theme', dark ? 'dark' : 'light');
		});
	}
});
