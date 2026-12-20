"""Exercise the self-contained website without a server or API credentials.

Requires Python Playwright and Chromium. Run `bun run build:web` first.
"""
import json
import os
from pathlib import Path
import shutil
from playwright.sync_api import sync_playwright

project = Path(__file__).resolve().parents[1]
document = project / 'dist/index.html'
if not document.exists():
    raise SystemExit('Build the website first with bun run build:web')
artifacts = project / 'dist/website-checks'
artifacts.mkdir(parents=True, exist_ok=True)

with sync_playwright() as playwright:
    executable = os.environ.get('CHROMIUM_EXECUTABLE') or shutil.which('chromium')
    options = {'headless': True, 'args': ['--no-sandbox', '--disable-dev-shm-usage']}
    if executable:
        options['executable_path'] = executable
    browser = playwright.chromium.launch(**options)
    context = browser.new_context(
        viewport={'width': 1440, 'height': 1000},
        timezone_id='America/New_York', reduced_motion='reduce', accept_downloads=True,
    )
    page = context.new_page()
    errors, requests = [], []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.on('request', lambda request: requests.append(request.url))
    # The managed cloud browser disallows file navigation. Exercise the exact
    # exported HTML contents without changing browser policy.
    page.set_content(document.read_text())
    page.get_by_role('heading', name='What the brief tells your team').wait_for()
    assert page.locator('#metric-members').inner_text() == '3'
    assert page.locator('#metric-briefs').inner_text() == '1'
    assert page.locator('.toolnav small').count() == 4
    assert page.locator('#profiles button').count() == 3
    assert 'Checkout service' in page.locator('#result').text_content()
    assert 'three companies' in page.locator('#architecture').inner_text()
    assert 'create a brief' in page.locator('#architecture').inner_text()
    assert 'Three companies reported' in page.locator('#explanation').inner_text()
    def check_events(cloud=False):
        rows = page.locator('#observations li')
        assert page.locator('#observations').is_visible()
        assert rows.locator('strong').all_inner_texts() == ['Software update', 'New connection', 'Program launch']
        assert all(rows.locator('span').all_inner_texts())
        assert page.locator('#observations .unreported').count() == (2 if cloud else 0)
        assert 'all three steps' not in page.locator('#case-report').inner_text().lower()
        if cloud:
            assert 'No company reported installing an update' in rows.nth(0).inner_text()
            assert 'same new address' in rows.nth(1).inner_text()
            assert 'No company reported the tool starting an unexpected program' in rows.nth(2).inner_text()
            assert '10 minutes' in page.locator('#explanation').inner_text()
    check_events()
    assert page.locator('#brief-version').inner_text() == 'MaintenanceTool 4.2.1'
    assert '30 minutes' in page.locator('#explanation').inner_text()
    assert '10 minutes' in page.locator('#explanation').inner_text()
    for label, reason in [('50 alerts at one store', 'one company'), ('A new cloud address', 'only event'), ('Reports arrive late', '30 minutes'), ('A partner leaves', 'two current members')]:
        page.get_by_role('button', name=label, exact=True).click()
        page.get_by_text('What to do next', exact=True).wait_for()
        assert reason in page.locator('#explanation').inner_text()
        check_events(label == 'A new cloud address')
        assert page.locator('#destination').text_content() == ''
        assert page.locator('#brief-version').text_content() == ''
        assert label in page.locator('#proof-reason').text_content()
        assert page.locator('#version-pair').get_attribute('hidden') is not None
        assert page.locator('#case-action').inner_text()
        page.locator('#real-world summary').click()
        assert page.locator('#reference-link').get_attribute('href').startswith('https://')
        assert page.locator('#reference-note').is_visible()
        assert page.get_by_role('heading', name='Why there is no brief', exact=True).is_visible()
        assert page.locator('#export-brief').is_disabled()
        assert page.locator('#metric-briefs').inner_text() == '0'
    page.evaluate("window.location.hash = 'cloud-address'")
    page.locator('[data-case=cloud-address][aria-pressed=true]').wait_for()
    check_events(True)
    # Native fragment targets would scroll the case button to the top on load,
    # pushing the report heading offscreen. The router owns these five links.
    for case in page.locator('#scenarios button').evaluate_all('(items) => items.map(item => item.dataset.case)'):
        assert case and not page.locator('[id="' + case + '"]').count()
    assert page.locator('#headline').bounding_box()['y'] >= 0
    assert '4 minutes' in page.locator('.time-example').inner_text()
    assert '13 minutes' in page.locator('.time-example').inner_text()
    # Disclosure controls withhold both the visible brief and downloadable data.
    page.get_by_role('button', name='Reset demo').click()
    for control in ['consent', 'recipient']:
        page.locator('#' + control).uncheck()
        assert page.locator('#export-brief').is_disabled()
        assert page.locator('#metric-briefs').inner_text() == '0'
        assert page.locator('#headline').inner_text() == 'Sharing is off'
        assert page.locator('#real-world').is_hidden()
        assert page.locator('#observations').is_hidden()
        assert not any(page.locator('#observations li span').all_text_contents())
        assert page.locator('#version-pair').get_attribute('hidden') is not None
        label = page.locator('#' + control).locator('..').inner_text()
        assert label in page.locator('#case-action').inner_text()
        assert page.locator('#edited').is_disabled()
        assert page.locator('#destination').text_content() == ''
        page.locator('#' + control).check()
        page.get_by_role('heading', name='What the brief tells your team').wait_for()
    page.get_by_role('button', name='Reset demo').click()
    page.get_by_role('heading', name='What the brief tells your team').wait_for()
    with page.expect_download() as download:
        page.locator('#export-brief').click()
    exported = json.loads(Path(download.value.path()).read_text())
    assert exported['evidenceBriefs'][0]['synthetic'] is True
    assert exported['evidenceBriefs'][0]['indicator']['value'] == 'relay.supplier-incident.example'
    for withheld in ['demo-alpha', 'collector-alpha', 'demo-event-', 'privateFindings']:
        assert withheld not in json.dumps(exported)
        assert withheld not in document.read_text()

    # A named component in a local file can be traced without ever releasing it.
    page.locator('#forward').click()
    assert page.locator('#figure-num').inner_text() == '02'
    page.locator('#back').click()
    page.locator('#trace-sample').click()
    page.locator('#result li').last.wait_for()
    assert 'Payment connector' in page.locator('#result').inner_text()
    assert '10 minutes' in page.locator('#result').inner_text()
    for name, expected in [('Hospital', 'Staff scheduling portal'), ('Digital wallet', 'Wallet service'), ('Online store', 'Checkout service')]:
        page.get_by_role('button', name=name, exact=True).click()
        assert expected in page.locator('#result').inner_text()
    page.locator('#try-id').click()
    assert page.locator('#package').is_visible()
    assert '4.2.2' in page.locator('#package-help').inner_text()
    page.locator('#package').fill('pkg:generic/maintenancetool@4.2.2')
    page.locator('#trace').click()
    assert 'No exact match' in page.locator('#result').inner_text()
    inventory = json.loads((project / 'demo/checkout.cdx.json').read_text())
    sentinel = 'private-name<img src="https://invalid.example/sentinel">'
    inventory['components'][1]['name'] = sentinel
    published = json.loads(page.locator('#public-data').text_content())
    known_id = published['rows'][0][0]
    inventory['vulnerabilities'] = [{'id': known_id, 'analysis': {'state': 'resolved'}}]
    page.locator('#inventory-file').set_input_files({
        'name': 'inventory.json', 'mimeType': 'application/json',
        'buffer': json.dumps(inventory).encode()})
    page.locator('#component').select_option(inventory['components'][1]['purl'])
    assert sentinel in page.locator('#result').inner_text()
    assert not page.locator('#result img').count()
    assert known_id in page.locator('#overlap').inner_text()
    assert 'private-name' not in page.url
    page.locator('#package').fill('pkg:generic/maintenancetool@9.0.0')
    page.locator('#trace').click()
    assert 'No exact match' in page.locator('#result').inner_text()
    page.locator('.toolnav [href="#dashboard"]').click()
    with page.expect_download() as proof:
        page.locator('#export-brief').click()
    assert json.loads(Path(proof.value.path()).read_text()) == exported
    page.locator('.toolnav [href="#inventory"]').click()
    page.locator('#clear').click()
    assert 'private-name' not in page.content()
    assert page.locator('#package').input_value() == ''
    page.locator('#inventory-file').set_input_files({
        'name': 'bad.json', 'mimeType': 'application/json', 'buffer': b'{"broken":"private-name"'})
    page.get_by_text('Cannot read this inventory.', exact=False).wait_for()
    assert page.locator('#trace').is_disabled()
    page.locator('.toolnav [href="#suppliers"]').click()
    page.locator('#next').click()
    assert page.locator('#page').inner_text().startswith('8')
    page.locator('#filter').fill(known_id)
    assert known_id in page.locator('#list').inner_text()
    page.locator('#list button').first.click()
    assert 'Added all entries' in page.locator('#watch-feedback').inner_text()
    page.locator('#only').click()
    assert page.locator('#only').inner_text() == 'Show all suppliers'
    assert page.locator('#only').get_attribute('aria-pressed') == 'true'
    assert page.locator('#list button[aria-pressed="false"]').count() == 0
    page.locator('#filter').fill('not-a-real-record')
    assert page.locator('#page').inner_text() == '0 results'
    page.locator('#filter').fill('')
    page.locator('#only').click()
    page.locator('[data-supplier="Cisco"]').click()
    assert page.locator('#filter').input_value() == 'Cisco'
    page.locator('#all-rows').click()
    assert page.locator('#filter').input_value() == ''
    page.locator('.toolnav [href="#verify"]').click()
    assert page.locator('#version-pair b').all_inner_texts() == ['4.2.1', '4.2.2']
    assert page.locator('#version-pair mark').inner_text() == '2'
    for width in [320, 360, 768, 1440]:
        page.set_viewport_size({'width': width, 'height': 1000})
        for tab in ['inventory', 'suppliers', 'verify', 'dashboard']:
            page.locator('.toolnav [href="#' + tab + '"]').click()
            page.locator('#' + tab).wait_for()
            assert page.locator('#' + tab + ' .guide').is_visible()
            assert page.evaluate('document.documentElement.scrollWidth <= window.innerWidth'), (width, tab)

    page.get_by_role('tab', name='What stays out').click()
    assert page.locator('#withheld-panel').is_visible()
    page.get_by_role('tab', name='What stays out').press('ArrowLeft')
    assert page.locator('#shared-panel').is_visible()
    assert page.locator('#shared-tab').get_attribute('aria-selected') == 'true'
    page.get_by_text('Can I explore without an account?', exact=True).click()
    assert page.locator('.faq-list details[open]').count() == 1
    page.get_by_text('Can I explore without an account?', exact=True).click()
    for anchor in page.locator('a[href^="#"]').evaluate_all('(links) => links.map(a => a.getAttribute("href").slice(1))'):
        assert page.locator('[id="' + anchor + '"], #scenarios [data-case="' + anchor + '"]').count() == 1, anchor

    page.locator('#toast').wait_for(state='hidden')
    for width in [360, 390, 768, 1024, 1440]:
        page.set_viewport_size({'width': width, 'height': 1000})
        assert not page.evaluate('document.documentElement.scrollWidth > window.innerWidth'), width
    page.evaluate('document.activeElement.blur(); window.scrollTo(0, 0)')
    page.screenshot(path=str(artifacts / 'desktop.png'), full_page=True)
    page.screenshot(path=str(artifacts / 'hero.png'))
    page.set_viewport_size({'width': 390, 'height': 844})
    page.get_by_role('button', name='Menu +', exact=True).click()
    assert page.locator('#primary-nav').is_visible()
    page.keyboard.press('Escape')
    assert page.locator('#menu-toggle').get_attribute('aria-expanded') == 'false'
    page.get_by_role('button', name='Menu +', exact=True).click()
    page.locator('#primary-nav').get_by_role('link', name='Dashboard', exact=True).click()
    assert page.locator('#menu-toggle').get_attribute('aria-expanded') == 'false'
    page.evaluate('document.activeElement.blur(); window.scrollTo(0, 0)')
    page.screenshot(path=str(artifacts / 'mobile.png'), full_page=True)
    assert not errors, errors
    assert not [url for url in requests if url.startswith(('http:', 'https:'))], requests
    browser.close()
print('Website checks passed: five scenarios, private trace, supplier watch, evidence export, keyboard tabs, FAQ, anchors, mobile menu, five viewport widths, and zero external network requests.')
