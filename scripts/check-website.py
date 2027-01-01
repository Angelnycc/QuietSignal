"""Exercise the self-contained website without a server or API credentials.

Requires Python Playwright and Chromium. Run `bun run build:web` first.
"""
import gzip
import json
import os
from pathlib import Path
import shutil
from playwright.sync_api import sync_playwright

project = Path(__file__).resolve().parents[1]
document = project / 'dist/QuietSignal.html'
if not document.exists():
    raise SystemExit('Build the website first with bun run build:web')
# Leave headroom for production hosting transformations and server compression.
assert len(gzip.compress(document.read_bytes(), compresslevel=4)) < 240000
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
    offline = document.read_text().replace('data-entry="response"', '')
    page.set_content(offline)
    page.get_by_role('heading', name='What the brief tells your team').wait_for()
    assert page.locator('#metric-members').inner_text() == '3'
    assert page.locator('#metric-briefs').inner_text() == '1'
    assert page.locator('.toolnav small').count() == 4
    assert page.locator('#profiles button').count() == 3
    assert 'Checkout service' in page.locator('#result').text_content()
    assert 'three companies' in page.locator('#architecture').inner_text()
    assert 'create a brief' in page.locator('#architecture').inner_text()
    assert page.locator('#scenarios button').count() == 11
    assert 'Gatehouse 3.8.1' in page.locator('#explanation').inner_text()
    assert page.locator('#refresh-catalog').is_hidden()  # Offline export
    service_cases = [
        ('admin-grant', 'Northpass Directory', 'approved-admin'),
        ('mail-forwarding', 'LetterBay Mail', 'approved-mail'),
        ('file-encryption', 'CedarDrive', 'planned-encryption'),
        ('domain-change', 'Waymark DNS', 'verified-move'),
        ('cloud-key', 'Nimbus Vault', 'approved-rotation'),
        ('wallet-transfer', 'Quarry Wallet', 'approved-payment'),
        ('ai-access', 'Folio Assistant', 'approved-index'),
    ]
    assert page.locator('#warning-guide a').count() == 11
    for case, supplier, comparison in service_cases:
        button = page.locator('[data-case="' + case + '"]')
        button.click()
        assert button.get_attribute('data-alternate') == comparison
        page.locator('#case-privacy summary').click()
        assert 'leaves out' in page.locator('#private-fields').inner_text()
        assert page.locator('#brief-version').inner_text() == supplier
        assert page.locator('#brief-check').inner_text()
        assert page.locator('#original-version').text_content() == '3'
        assert page.locator('#observations li').count() == 3
        assert page.locator('#metric-briefs').inner_text() == '1'
        assert supplier in page.locator('#result').text_content()
        assert page.locator('#export-brief').is_enabled()
        assert page.locator('#reference-link').get_attribute('href').startswith('https://')
        assert 'MaintenanceTool' not in page.locator('#case-report').inner_text()
        warning = page.locator('#explanation').inner_text()
        page.locator('#show-comparison').click()
        assert page.locator('#explanation').inner_text() != warning
        assert page.locator('#metric-briefs').inner_text() == '0'
        assert page.locator('#export-brief').is_disabled()
        assert page.locator('#brief-version').text_content() == ''
        assert page.locator('#case-action').inner_text()
        assert page.locator('#show-comparison').get_attribute('aria-pressed') == 'true'
        page.locator('#show-alert').click()
        assert page.locator('#explanation').inner_text() == warning
    for case, supplier, version, evidence in [
        ('sign-in-prompts', 'Gatehouse', '3.8.1', 'denied'),
        ('network-check-ins', 'RelayDesk', '2.6.3', '55'),
        ('large-upload', 'HarborSync', '5.1.0', '500'),
        ('suspicious-update', 'MaintenanceTool', '4.2.1', 'update'),
    ]:
        page.locator('[data-case="' + case + '"]').click()
        assert page.locator('#brief-version').inner_text() == supplier + ' ' + version
        assert evidence in page.locator('#brief-check').inner_text()
        assert page.locator('#original-version').text_content() == version
        assert page.locator('#observations li').count() == 3
        assert page.locator('#metric-briefs').inner_text() == '1'
        assert supplier in page.locator('#result').text_content()
        assert page.locator('#export-brief').is_enabled()
        if case != 'suspicious-update':
            assert 'MaintenanceTool' not in page.locator('#case-report').inner_text()
    assert 'Three companies reported' in page.locator('#explanation').inner_text()
    def check_events(cloud=False):
        rows = page.locator('#observations li')
        assert page.locator('#observations').is_visible()
        assert len(set(rows.locator('strong').all_inner_texts())) == 3
        if cloud or page.locator('#metric-briefs').inner_text() == '1':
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
        positive = {'50 alerts at one store':'large-upload', 'A new cloud address':'suspicious-update',
                    'Reports arrive late':'network-check-ins', 'A partner leaves':'sign-in-prompts'}[label]
        page.locator('[data-case="' + positive + '"]').click()
        page.locator('#show-comparison').click()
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
        assert page.get_by_role('heading', name='Why there is no shared brief', exact=True).is_visible()
        assert page.locator('#export-brief').is_disabled()
        assert page.locator('#metric-briefs').inner_text() == '0'
    page.evaluate("window.location.hash = 'cloud-address'")
    page.locator('[data-alternate=cloud-address][aria-pressed=true]').wait_for()
    check_events(True)
    # Native fragment targets would scroll the case button to the top on load,
    # pushing the report heading offscreen. The router owns these case links.
    for case in page.locator('#scenarios button').evaluate_all('(items) => items.map(item => item.dataset.case)'):
        assert case and not page.locator('[id="' + case + '"]').count()
    assert page.locator('#headline').bounding_box()['y'] >= 0
    assert '4 minutes' in page.locator('.rule-note').text_content()
    assert '13 minutes' in page.locator('.rule-note').text_content()
    page.locator('#compare-case').click()
    page.locator('#show-alert[aria-pressed="true"]').wait_for()
    assert page.locator('#metric-briefs').inner_text() == '1'
    # Changing the number of reporters never erases the company's own lead.
    page.locator('a[href="#solo"]').first.click()
    page.locator('[data-count="1"][aria-pressed=true]').wait_for()
    assert 'update' in page.locator('#local-check').inner_text().lower()
    for button in page.locator('#scenarios button').all():
        button.click()
        for companies in [1, 2, 3]:
            page.locator('[data-count="' + str(companies) + '"]').click()
            assert page.locator('#local-decision').get_attribute('data-status') == 'investigate'
            assert page.locator('#local-check').inner_text()
            assert page.locator('#metric-briefs').inner_text() == ('1' if companies == 3 else '0')
            assert page.locator('#export-brief').is_enabled() == (companies == 3)
        if page.locator('#show-pending').is_visible():
            page.locator('#show-pending').click()
            assert page.locator('#local-decision').get_attribute('data-status') == 'verify-approval'
            assert page.locator('#metric-briefs').inner_text() == '0'
            assert page.locator('#export-brief').is_disabled()
            page.locator('#show-comparison').click()
            assert page.locator('#local-decision').get_attribute('data-status') == 'approved'
            page.locator('#show-alert').click()
            assert page.locator('#metric-briefs').inner_text() == '1'
    page.locator('[data-case="network-check-ins"]').click()
    page.locator('#show-comparison').click()
    assert 'Earlier activity' in page.locator('#local-status').inner_text()
    page.locator('[data-case="suspicious-update"]').click()
    page.locator('#show-comparison').click()
    assert page.locator('#local-decision').get_attribute('data-status') == 'review-connection'
    # Disclosure controls withhold both the visible brief and downloadable data.
    page.get_by_role('button', name='Reset example').click()
    for control in ['consent', 'recipient']:
        local = page.locator('#local-decision').inner_text()
        page.locator('#' + control).uncheck()
        assert page.locator('#local-decision').inner_text() == local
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
    page.get_by_role('button', name='Reset example').click()
    page.get_by_role('heading', name='What the brief tells your team').wait_for()
    page.locator('[data-case="suspicious-update"]').click()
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
        assert page.locator('[id="' + anchor + '"], #scenarios [data-case="' + anchor + '"], #scenarios [data-alternate="' + anchor + '"]').count() == 1, anchor

    with page.expect_download() as sample:
     page.locator('#qs-example').click()
    page.locator('#qs-file').set_input_files(str(sample.value.path()))
    page.locator('#qs-export').wait_for()
    assert 'Your file' in page.locator('#qs-count').inner_text()
    with page.expect_download() as results:
     page.locator('#qs-export').click()
    received=json.loads(results.value.path().read_text())
    assert [r['decision'] for r in received['results']] == ['investigate','hold','update-required']
    assert not received['shared'] and not received['authorization']
    page.locator('#qs-clear').click()
    assert not page.locator('#qs-export').is_visible()
    assert 'Fictional' in page.locator('#qs-count').inner_text()
    page.locator('#toast').wait_for(state='hidden')
    for width in [360, 390, 768, 1024, 1440]:
        page.set_viewport_size({'width': width, 'height': 1000})
        assert not page.evaluate('document.documentElement.scrollWidth > window.innerWidth'), width
    page.evaluate('document.activeElement.blur(); window.scrollTo(0, 0)')
    page.screenshot(path=str(artifacts / 'desktop.png'), full_page=True)
    page.screenshot(path=str(artifacts / 'hero.png'))
    page.set_viewport_size({'width': 390, 'height': 844})
    for case, supplier, _ in service_cases:
        page.locator('#case-select').select_option(case)
        assert page.locator('#brief-version').inner_text() == supplier
        page.locator('#show-comparison').click()
        assert page.locator('#metric-briefs').inner_text() == '0'
        assert page.evaluate('document.documentElement.scrollWidth <= window.innerWidth')
    page.locator('#reset').click()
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
    # Simulate the public host with intercepted responses. No network access or
    # live CISA publication is needed to test the two-minute update and fallback.
    from datetime import datetime, timedelta
    from playwright.sync_api import expect
    web = browser.new_page(reduced_motion='reduce')
    web.set_default_timeout(6000)
    edition = datetime.fromisoformat(published['released'].replace('Z', '+00:00')) + timedelta(days=1)
    web.clock.install(time=edition)
    base = 'https://quietsignal.netlify.app/'
    feed_url = base + '.netlify/functions/kev-catalog'
    vendor = published['rows'][0][1]
    incoming = {**published, 'version': edition.strftime('%Y.%m.%d'), 'released': edition.isoformat(),
                'rows': [['CVE-2026-888888888888', vendor, 'Example', edition.date().isoformat()]] + published['rows']}
    sample_id = incoming['rows'][0][0]
    stamp = int(edition.timestamp()*1000)
    published_at = (edition - timedelta(hours=1)).isoformat().replace('+00:00','Z')
    incoming['info'] = {
        'checkedAt': stamp, 'firstSeen': {sample_id: stamp}, 'published': {sample_id: published_at},
        'disclosuresCheckedAt': stamp,
        'disclosures': [{'id':'CVE-2026-999333', 'vendor':vendor, 'product':'Sample client', 'published':published_at}],
        'epss':{sample_id:{'score':0.321, 'date':edition.date().isoformat()}}
    }
    checks, unexpected = [], []
    def serve(route):
        req = route.request
        if req.url == base:
            return route.fulfill(status=200, content_type='text/html', body=offline)
        if req.url != feed_url:
            unexpected.append(req.url)
            return route.abort()
        checks.append((req.method, req.post_data, req.headers.get('referer'), req.headers.get('cookie')))
        if len(checks) == 3:
            return route.fulfill(status=503, body='')
        return route.fulfill(status=200, json=incoming if len(checks) == 2 else published)
    web.route('**/*', serve)
    web.goto(base + '#suppliers')
    expect(web.locator('#feed-status')).to_contain_text('Checked at')
    web.locator('#list button').first.click()
    web.locator('#only').click()
    web.locator('#filter').fill('CVE-2026-888888888888')
    expect(web.locator('#page')).to_have_text('0 results')
    web.clock.fast_forward(135_000)
    expect(web.locator('#list')).to_contain_text('CVE-2026-888888888888')
    expect(web.locator('#feed-status')).to_contain_text('1 on your watchlist')
    expect(web.locator('#list')).to_contain_text('First seen here')
    expect(web.locator('#list')).to_contain_text('CVE published')
    expect(web.locator('#list')).to_contain_text('EPSS · 32.10%')
    web.locator('#qs-cve').click()
    web.locator('#filter').fill('CVE-2026-999333')
    expect(web.locator('#list')).to_contain_text('Sample client')
    web.locator('#qs-kev').click()
    web.locator('#filter').fill(sample_id)
    for expected in [3, 4]:
        web.locator('#refresh-catalog').click()
        expect(web.locator('#refresh-catalog')).to_be_enabled()
        expect(web.locator('#feed-status')).to_contain_text('Couldn’t confirm')
        expect(web.locator('#list')).to_contain_text('CVE-2026-888888888888')
        assert len(checks) == expected
    assert not unexpected and checks == [('GET', None, None, None)] * 4
    web.close()
    browser.close()
print('Website checks passed: 22 scenarios, private trace, supplier watch, evidence export, keyboard tabs, FAQ, anchors, mobile menu, five viewport widths, offline privacy, simulated two-minute public updates and outage recovery.')
