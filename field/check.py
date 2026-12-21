"""Check the offline edition and live local API using disposable workspaces only."""
import os, tempfile, subprocess, shutil, json
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

base=Path(__file__).resolve().parents[1]
with tempfile.TemporaryDirectory() as tmp, sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.getenv('CHROMIUM_EXECUTABLE') or shutil.which('chromium'), args=['--no-sandbox','--disable-dev-shm-usage'])
    page=browser.new_page(viewport={'width':1360,'height':930},accept_downloads=True)
    page.set_default_timeout(4500)
    problems=[]
    page.on('pageerror',lambda e: problems.append(str(e)))
    page.on('request',lambda r:problems.append(r.url) if r.url.startswith(('https:', 'http:')) and not r.url.startswith('http://127.0.0.1:') else None)
    page.on('console',lambda e:problems.append(e.text[:160]) if 'Content Security Policy' in e.text else None)
    def screen(name):
        if os.getenv('QS_SCREEN_DIR'):
            page.screenshot(path=os.path.join(os.environ['QS_SCREEN_DIR'],name+'.png'), full_page=True)
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth'),name
    def click(a):page.locator('[data-action="'+a+'"]').first.click()
    page.goto((base/'dist/QuietSignal-Console.html').as_uri())
    assert not problems,problems
    for width in (1360,375):
        page.set_viewport_size({'width':width,'height':924})
        for n in range(4):
            click('tab'+str(n))
            screen('desktop'+str(width)+'-'+str(n))
        page.locator('.vote').first.uncheck()
        expect(page.locator('#gate')).to_contain_text('withheld')
    click('tab1')
    page.fill('#search','nonexistent')
    expect(page.locator('#findings')).to_contain_text('No matching')
    page.fill('#search','chrome')
    expect(page.locator('#findings')).to_contain_text('Chromium')
    click('tab2')
    subprocess.run(['go','test','-count=1','-run','^TestInteroperabilityFixture$','.'],cwd=base/'device',check=True,env=dict(os.environ,QS_SYNTHETIC_TEST_DIR=tmp))
    pin,nonce=(Path(tmp)/'values.txt').read_text().splitlines()
    page.fill('[name=Pin]',pin)
    page.fill('[name=Challenge]',nonce)
    proof=Path(tmp)/'proof.json'
    page.set_input_files('[name=File]',proof)
    page.locator('#verify button.primary').click()
    expect(page.locator('#verdict')).to_contain_text('Signature matches')
    page.locator('#verify button.primary').click()
    expect(page.locator('#verdict')).to_contain_text('Could not verify')
    click('setup')
    expect(page.locator('main')).to_contain_text('go run . console')
    page.set_viewport_size({'width':1240,'height':900})
    binary=Path(tmp)/'qs'
    subprocess.run(['go','build','-buildvcs=false','-o',binary,'.'],check=True,cwd=base/'device')
    env=dict(os.environ,XDG_CONFIG_HOME=tmp,HOME=tmp,APPDATA=tmp)
    proc=subprocess.Popen([binary,'console'],stdout=subprocess.PIPE,text=True,env=env)
    try:
        proc.stdout.readline()
        url=proc.stdout.readline().strip()
        page.goto(url)
        assert '#' not in page.url
        screen('login')
        def login(alias,create):
            page.fill('[name=ID]',alias)
            page.fill('[name=Password]','example phrase for tests only')
            if create:page.fill('[name=Repeat]','example phrase for tests only')
            page.locator('#login button').click()
            page.wait_for_selector('[data-action="lock"]')
        login('test-1',True)
        screen('blank')
        if os.name=='posix' and os.uname().sysname=='Linux':
            click('check')
            expect(page.locator('main')).to_contain_text('5 incomplete')
            click('watch')
            page.wait_for_selector('[data-action="stop"]')
            click('stop')
            page.wait_for_selector('[data-action="watch"]')
        page.locator('summary').first.click()
        page.fill('[data-floor=chrome] input','123.4.5.6')
        page.locator('[data-floor=chrome] button').click()
        page.wait_for_selector('[data-floor=chrome] input[value="123.4.5.6"]',state='attached')
        click('tab2')
        pin=page.locator('code').first.inner_text()
        click('generate')
        assert len(page.input_value('#nonce'))==32
        click('lock')
        page.wait_for_selector('#login')
        assert pin not in page.content()
        click('switch')
        login('test-2',True)
        assert '123.4.5.6' not in page.locator('main').inner_html()
        click('tab2')
        assert page.locator('code').first.inner_text()!=pin
        click('lock')
        page.wait_for_selector('#login')
        login('test-1',False)
        assert '123.4.5.6' in page.locator('main').inner_html()
        click('tab2')
        assert page.locator('code').first.inner_text()==pin
        click('lock')
        page.wait_for_selector('#login')
        assert not problems,problems
        print('Offline, viewport, lock, session isolation, private storage and browser controls passed')
    finally:
        proc.terminate()
        proc.wait()
        browser.close()
