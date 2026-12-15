#!/usr/bin/env python3
"""Drives the pages in Chromium. usage: test_ui.py [base-url] [screenshot-dir]"""
import sys, pathlib
from playwright.sync_api import sync_playwright

BASE = sys.argv[1] if len(sys.argv) > 1 else 'http://127.0.0.1:8099'
SHOTS = pathlib.Path(sys.argv[2]) if len(sys.argv) > 2 else None
PAGES = {'overview': 'Network Overview', 'setup': 'Quick Setup', 'security': 'Security', 'advanced': 'Advanced Settings'}
VIEWS = {'phone': (360, 780), 'tablet': (768, 1024), 'desktop': (1366, 850)}
fails, total = [], 0

def check(name, cond):
    global total
    total += 1
    if not cond:
        fails.append(name)

with sync_playwright() as p:
    browser = p.chromium.launch()
    for view, (w, h) in VIEWS.items():
        ctx = browser.new_context(viewport={'width': w, 'height': h}, has_touch=view != 'desktop')
        page = ctx.new_page()
        errors = []
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.on('console', lambda m: m.type == 'error' and errors.append(m.text))
        def wide():
            return page.evaluate('document.documentElement.scrollWidth - document.documentElement.clientWidth')
        def shot(name):
            if SHOTS:
                page.screenshot(path=str(SHOTS / f'{view}-{name}.png'))
        for slug, title in PAGES.items():
            errors.clear()
            page.goto(f'{BASE}/cgi-bin/luci/admin/wrtmax/{slug}')
            page.wait_for_selector(f'#view h2:has-text("{title}")', timeout=15000)
            page.wait_for_selector('#wm-nav a', state='attached', timeout=15000)
            page.wait_for_timeout(300)
            check(f'{view}/{slug}: no JS errors {errors[:2]}', not errors)
            check(f'{view}/{slug}: no horizontal scroll ({wide()}px)', wide() <= 0)
            shot(slug)
            if slug == 'setup':
                for tab in ('802.11s Mesh', 'WDS', 'VLAN'):
                    page.click(f'.wm-tabs button:has-text("{tab}")')
                    check(f'{view}/setup {tab}: no horizontal scroll', wide() <= 0)
                    shot('setup-' + tab.split()[-1])
        if view != 'desktop' and w <= 900:
            check(f'{view}: sidebar hidden', not page.is_visible('#wm-sidebar'))
            page.click('#wm-menu-btn'); page.wait_for_timeout(300)
            check(f'{view}: drawer opens', page.is_visible('#wm-sidebar'))
            shot('drawer')
            page.mouse.click(w - 10, h // 2); page.wait_for_timeout(300)
            check(f'{view}: scrim closes drawer', not page.is_visible('#wm-sidebar'))
        else:
            page.click('#wm-menu-btn'); page.wait_for_timeout(300)
            check('desktop: sidebar collapses', page.eval_on_selector('#wm-sidebar', 'e => e.getBoundingClientRect().width') < 90)
            page.click('#wm-menu-btn'); page.wait_for_timeout(300)
        page.goto(f'{BASE}/cgi-bin/luci/admin/wrtmax/overview')
        page.wait_for_selector('.wm-ports')
        text = page.inner_text('#view')
        check(f'{view}: shows both SSIDs', 'AbduRaheem_2G' in text and 'AbduRaheem_5G' in text)
        before = page.evaluate('document.documentElement.getAttribute("data-darkmode")')
        page.click('#wm-theme-btn'); page.wait_for_timeout(200)
        check(f'{view}: theme toggles', page.evaluate('document.documentElement.getAttribute("data-darkmode")') != before)
        shot('dark')
        page.goto(f'{BASE}/login')
        check(f'{view}: login no horizontal scroll', wide() <= 0)
        check(f'{view}: logo loads', page.eval_on_selector('.wm-login img', 'i => i.complete && i.naturalWidth > 0'))
        shot('login')
        ctx.close()

    # end to end: the wizard writes through the real backend logic
    page = browser.new_page()
    page.goto(f'{BASE}/cgi-bin/luci/admin/wrtmax/advanced')
    page.wait_for_selector('#view h2')
    host = page.locator('label.wm-field:has-text("Hostname") input')
    host.fill('WrtMax-Lab')
    page.click('button:has-text("Save and apply")')
    page.wait_for_selector('text=Settings saved.', timeout=25000)
    page.reload(); page.wait_for_selector('#view h2')
    check('apply persists through backend', page.locator('label.wm-field:has-text("Hostname") input').input_value() == 'WrtMax-Lab')
    page.locator('label.wm-field:has-text("Hostname") input').fill('bad name')
    page.click('button:has-text("Save and apply")')
    page.wait_for_selector('text=Invalid hostname', timeout=10000)
    check('backend error shown to user', True)
    browser.close()

for f in fails:
    print('FAIL', f)
print(f'ui: {total - len(fails)} passed, {len(fails)} failed')
sys.exit(1 if fails else 0)
