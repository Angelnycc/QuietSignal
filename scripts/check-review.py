"""Run against the exported HTML with real Go signatures and no browser network calls."""
import json
import os
import re
import shutil
import subprocess
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

base = Path(__file__).resolve().parents[1]
url = (base / 'dist/QuietSignal.html').as_uri()
with sync_playwright() as w:
    b = w.chromium.launch(executable_path=os.getenv('CHROMIUM_EXECUTABLE') or shutil.which('chromium'),
                          args=['--no-sandbox', '--disable-dev-shm-usage'])
    p = b.new_page(accept_downloads=True, viewport={'width':1360,'height':940})
    p.set_default_timeout(3900)
    issues = []
    p.on('pageerror',lambda e: issues.append(str(e)))
    p.on('request',lambda r: issues.append(r.url) if r.url.startswith(('https:', 'http:')) else None)
    p.goto(url)
    p.on('dialog',lambda d: d.accept())
    q = lambda name: p.locator('#qr-'+name)
    click = lambda name: q(name).click()
    def act(text):
        q('dialog').get_by_role('button',name=text,exact=True).click()
    def fits():
        assert p.evaluate("document.documentElement.scrollWidth<=innerWidth")
        if q('dialog').is_visible():
            assert q('dialog').evaluate("d=>d.scrollWidth<=d.clientWidth")
    expect(q('stat')).to_contain_text('7 of 12')
    q('list').get_by_text('Device 02').click()
    act('Simulate • Meets target')
    expect(q('stat')).to_contain_text('8 of 12')
    click('preview')
    expect(q('content')).to_contain_text('FICTIONAL EXAMPLE')
    click('close')
    for width in (320,360,390,768,850,1024,1360):
        p.set_viewport_size({'width':width,'height':920})
        fits()
        click('new')
        fits()
        p.keyboard.press('Escape')
    click('quick')
    q('content').locator('select').select_option('edge')
    q('content').get_by_text('Use 159.0.4402.72').click()
    q('content').locator('input').last.fill('159.0.4402.8')
    act('Compare versions')
    expect(q('content')).to_contain_text('Below your minimum')
    click('close')
    click('new')
    fields = q('content').locator('input')
    fields.nth(0).fill('SECRET-private-name')
    fields.nth(1).fill('159.0.0.35')
    fields.nth(2).fill('3')
    act('Start review')
    expect(q('stat')).to_contain_text('0 of 3')
    q('list').get_by_text('Device 01').click()
    q('content').locator('input').fill('159.0.0.99')
    act('Record manual check')
    click('import')
    ts = p.evaluate("new Date(Date.now()-30000).toISOString().split('.')[0]+'Z'")
    def csv(data):
        q('content').locator('input').set_input_files({'name':'data.csv','mimeType':'text/csv','buffer':('slot,version,checked_utc\n'+data).encode()})
    csv('2,unknown,'+ts+'\n2,159.0.0.55,'+ts)
    expect(q('error')).to_contain_text('unique')
    csv('2,159.0.0.78,'+ts)
    expect(q('stat')).to_contain_text('2 of 3')
    q('list').get_by_text('Device 03').click()
    act('Request signed check')
    request = q('content').locator('textarea').first.input_value()
    assert re.fullmatch(r'QS1:chrome:159\.0\.0\.35:\d{10}:[0-9a-f]{32}',request)
    assert sys.platform.startswith('linux'), 'Use the Linux test host to exercise the unsupported platform path.'
    reply = subprocess.run(['go','run','-buildvcs=false','.'],cwd=base/'device',text=True,capture_output=True,check=True,input=request+'\nyes\nyes\n')
    token = next(line for line in reply.stdout.splitlines() if line.startswith('QS1:'))
    assert ':unknown:' in token
    code = reply.stdout.splitlines()[-1]
    q('content').locator('textarea').last.fill(token.replace(':unknown:',':meets:'))
    q('content').locator('input').fill(code)
    act('Verify and record')
    expect(q('error')).to_contain_text('Invalid signature')
    q('content').locator('textarea').last.fill(token)
    q('content').locator('input').fill('0'*24)
    act('Verify and record')
    expect(q('error')).to_contain_text('does not match')
    q('content').locator('input').fill(code)
    act('Verify and record')
    expect(q('dialog')).to_be_hidden()
    expect(q('list')).to_contain_text('Inconclusive')
    click('preview')
    data = q('content').locator('pre').inner_text()
    for val in ['SECRET','159.0.0.78','159.0.0.99',token,code,'Device 03',request]:
        assert val not in data
    assert '1 current signed' in data and '2 of 3' in data
    with p.expect_download() as dl:
        act('Download text brief')
    assert dl.value.path().read_text().strip()==data
    click('save')
    with p.expect_download() as dl:
        act('Download private JSON')
    saved=dl.value.path().read_bytes()
    assert len(json.loads(saved)['slots'])==3 and token.encode() in saved
    click('reset')
    click('open')
    q('content').locator('input').set_input_files({'name':'resume.json','mimeType':'application/json','buffer':saved})
    expect(q('name')).to_have_text('SECRET-private-name')
    expect(q('stat')).to_contain_text('2 of 3')
    expect(q('report')).to_contain_text('No net change')
    assert not issues, issues
    print('Update desk passed. Seven widths, fixture, local check, CSV, Go to browser signatures, invalid replies, privacy, save and restore, zero network requests.')
    b.close()
