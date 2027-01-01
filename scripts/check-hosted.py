"""Exercise real release files under both public URL layouts with all HTTP intercepted."""
import gzip
import hashlib
import mimetypes
import os
from pathlib import Path
import re
import shutil
from playwright.sync_api import sync_playwright,expect

root = Path(__file__).resolve().parents[1] / 'dist'
origin = 'https://quietsignal.netlify.app/'
mirror = 'https://angelnycc.github.io/QuietSignal/'
feed = origin + '.netlify/functions/kev-catalog'
manifest = (root / 'sitemap.xml').read_text()
paths = re.findall('<loc>'+re.escape(origin)+'(.*?)</loc>',manifest)
assert len(set(paths)) == len(paths) == 26
policy = (root/'_headers').read_text().split('Content-Security-Policy: ')[1].strip()
assert 'unsafe-inline' not in policy and "frame-ancestors 'none'" in policy
assert '/assets/*\n  Cache-Control: public, max-age=31536000, immutable' in (root/'_headers').read_text()
assert (root/'QuietSignal-FieldKit.zip.sha256').read_text().split()[0] == hashlib.sha256((root/'QuietSignal-FieldKit.zip').read_bytes()).hexdigest()
for rel in paths:
    raw=(root / rel / 'index.html').read_text()
    assert f'rel="canonical" href="{origin+rel}"' in raw
    assert 'property="og:image"' in raw and 'name="twitter:card"' in raw
    assert 'data:font' not in raw and '<style>' not in raw
    assert raw.count('<h1')==1, rel
    for target in re.findall(r'(?:href|src)="([^"]+)"',raw):
        if target.startswith(('http','#','data:')): continue
        path=(root / rel / target.split('#')[0]).resolve()
        assert path.is_relative_to(root) and path.exists(),(rel,target)
        if path.parent==root/'assets':
            assert hashlib.sha256(path.read_bytes()).hexdigest()[:16] in path.name
assert len(gzip.compress((root/'index.html').read_bytes()))<10000
assert 'id="dashboard"' in (root/'index.html').read_text() and 'id="demo-proof"' in (root/'index.html').read_text()
out = root / 'website-checks'
out.mkdir(exist_ok=True)
with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=os.environ.get('CHROMIUM_EXECUTABLE') or shutil.which('chromium'),args=['--no-sandbox','--disable-dev-shm-usage'])
    page=browser.new_page(reduced_motion='reduce')
    page.set_default_timeout(5000)
    errors,requests=[],[]
    page.on('pageerror',lambda exc:errors.append(str(exc)[:170]))
    page.on('console',lambda msg:errors.append(msg.text[:210]) if 'Content Security Policy' in msg.text else None)
    def serve(route):
        r=route.request
        url=r.url.split('#')[0]
        requests.append(url)
        if url==feed:
            assert r.method=='GET' and not r.post_data and not r.headers.get('referer') and not r.headers.get('cookie')
            return route.fulfill(status=503,body='',headers={'Access-Control-Allow-Origin':'https://angelnycc.github.io'})
        prefix=next((x for x in (origin,mirror) if url.startswith(x)),None)
        if not prefix:
            errors.append(url)
            return route.abort()
        rel=url[len(prefix):]
        path=(root/rel).resolve()
        if path.is_dir(): path=path/'index.html'
        if not path.is_relative_to(root) or not path.is_file():
            errors.append(url)
            return route.abort()
        headers={'Content-Security-Policy':policy} if prefix==origin and path.suffix=='.html' else {}
        return route.fulfill(path=str(path),content_type=mimetypes.guess_type(path.name)[0],headers=headers)
    page.route('**/*',serve)
    for rel in [*paths,'QuietSignal-Console.html']:
        requests.clear()
        page.goto(origin+rel)
        page.evaluate('document.fonts.ready')
        if errors: raise AssertionError((rel,errors))
        if rel!='tools/supplier-watch/':
            assert not [r for r in requests if 'catalog' in r],(rel,requests)
        for w in (320,390,820,1320):
            page.set_viewport_size({'width':w,'height':960})
            assert page.evaluate('document.documentElement.scrollWidth <= innerWidth'),(rel,w)
            if w in (390,1320) and not rel.startswith('cases/') and os.getenv('QS_SCREEN'):
                page.screenshot(path=str(out / (rel.strip('/').replace('/','-')+'-'+str(w)+'.png')))
        if rel.startswith('cases/') and rel!='cases/':
            assert page.locator('.cta-row a').first.get_attribute('href').startswith('../../tools/alert-review/#')
        if rel=='tools/supplier-watch/':
            expect(page.locator('#list')).to_contain_text('CVE-')
            assert any('assets/catalog.' in r for r in requests) and feed in requests
        if rel=='tools/agent-review/': expect(page.locator('#qs-count')).to_contain_text('3 to review')
        if rel=='tools/browser-updates/': expect(page.locator('#qr-quick')).to_be_visible()
        if rel=='tools/device-check/': expect(page.locator('.proof-info')).to_be_visible()
        if rel=='tools/alert-review/': expect(page.locator('#local-status')).to_contain_text('Investigate')
        if rel=='': page.locator('#forward').click();expect(page.locator('#figure-num')).to_have_text('02')
    page.goto(origin+'cases/repeated-sign-in-prompts/')
    page.locator('.cta-row a').first.click()
    expect(page.locator('#explanation')).to_contain_text('Gatehouse')
    page.goto(origin+'#setup')
    expect(page.locator('#setup')).to_have_attribute('open','')
    page.goto(origin+'#agents')
    expect(page.locator('#qs-count')).to_contain_text('3 to review')
    for prefix in (origin,mirror):
        requests.clear()
        page.goto(prefix+'#solo')
        expect(page.locator('[data-count="1"]')).to_have_attribute('aria-pressed','true')
        expect(page.locator('#metric-briefs')).to_have_text('0')
        page.locator('[data-count="3"]').click()
        expect(page.locator('#metric-briefs')).to_have_text('1')
        page.locator('.toolnav [data-view="verify"]').click()
        expect(page.locator('#verify')).to_be_visible()
        expect(page.locator('#proof-file')).to_be_hidden()
        page.locator('.toolnav [data-view="inventory"]').click()
        expect(page.locator('#inventory-file')).to_be_hidden()
        expect(page.locator('#inventory')).to_be_visible()
        assert not [u for u in requests if 'catalog' in u]
        page.locator('.toolnav [data-view="suppliers"]').click()
        expect(page.locator('#list')).to_contain_text('CVE-')
        page.go_back()
        expect(page.locator('#inventory')).to_be_visible()
        page.goto(prefix+'#quick')
        expect(page.locator('#qr-dialog')).to_be_visible()
    assert not errors,errors
    browser.close()
print('Hosted release passed. 26 public pages, console, four widths, integrity policy, legacy bookmarks, interactive review and supplier fallback.')
