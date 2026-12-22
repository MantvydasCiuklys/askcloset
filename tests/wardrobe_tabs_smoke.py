"""Compare independent guest edits in real tabs, keeping unresolved changes in memory."""
import json
import os
from pathlib import Path
from urllib.parse import urlparse
from playwright.sync_api import expect, sync_playwright

from planner_smoke import wardrobe, url


def run(browser, size):
    width,height = size
    device = browser.new_context(viewport={'width':width,'height':height}, has_touch=width<900,
                                 is_mobile=width<900, reduced_motion='reduce', service_workers='block')
    errors = []
    device.add_init_script("""
        window.__internal_ClerkUICtor = function () {}
        window.Clerk = {
          async load(){
            if(!localStorage.getItem('demo:forma-state'))localStorage.setItem('demo:forma-state',JSON.stringify(%s))
          },
          addListener(){},
          openSignIn(){throw Error('Unexpected sign in')}
        }
    """ % json.dumps(wardrobe()))
    def serve(route):
        req=route.request
        path=urlparse(req.url)
        if req.url.startswith(url+'/'):
            if path.path == '/api/auth/config':
                return route.fulfill(json={'enabled':True,'issuer':'https://mock.clerk.accounts.dev',
                                           'origins':[url],'publishableKey':'pk_test_mock'})
            if not path.path.startswith('/api/'):
                return route.continue_()
        errors.append(req.method+' '+path.path)
        return route.abort()
    device.route('**/*',serve)

    def button(p,label):
        return p.get_by_role('button',name=label,exact=True).last

    def tap(p,*labels):
        for label in labels:
            target=button(p,label)
            target.tap() if width<900 else target.click()

    def begin():
        page=device.new_page()
        page.set_default_timeout(10000)
        page.on('pageerror',lambda e:errors.append(str(e)))
        page.goto(url,wait_until='domcontentloaded')
        tap(page,'Wardrobe')
        expect(button(page,'White T-shirt')).to_be_visible()
        return page

    def snapshot(p,label):
        if folder:=os.getenv('CAPTURE_DIR'):
            p.wait_for_timeout(220)
            p.screenshot(path=str(Path(folder)/f'{width}-{label}.png'))

    def read(p):
        return p.evaluate("JSON.parse(localStorage.getItem('demo:forma-state'))")

    def rename(p,name):
        tap(p,'Profile and preferences')
        p.get_by_label('First name',exact=True).fill(name)
        tap(p,'Save preferences')

    one=begin()
    two=begin()
    try:
        tap(one,'Add item','Pick basics','Red sweater','Add 1 item')
        one.wait_for_function("() => JSON.parse(localStorage.getItem('demo:forma-state')).items.length===4")
        tap(two,'Add item','Pick basics','Black trousers','Add 1 item','Review changes')
        expect(two.get_by_text('Added 1 item',exact=True)).to_have_count(2)
        snapshot(two,'added')
        assert len(read(two)['items'])==4
        tap(two,'Keep editing','Review changes','Save both changes')
        expect(button(two,'Red sweater')).to_be_visible()
        expect(button(two,'Black trousers')).to_be_visible()
        state=read(two)
        assert len(state['items'])==5
        assert len({p['id'] for p in state['items']})==5

        # Same-field edits need explicit consent. A new edit in the other
        # tab should invalidate the previous review even while it is open.
        one.reload(wait_until='domcontentloaded')
        rename(one,'Mia')
        one.wait_for_function("() => JSON.parse(localStorage.getItem('demo:forma-state')).name==='Mia'")
        rename(two,'Ava')
        tap(two,'Review changes')
        expect(button(two,'This tab, Ava')).to_be_visible()
        expect(button(two,'Other tab, Mia')).to_be_visible()
        expect(button(two,'Save choice')).to_be_disabled()
        expect(button(two,'Save both changes')).to_have_count(0)
        snapshot(two,'conflict')
        tap(two,'Other tab, Mia')
        rename(one,'Sara')
        one.wait_for_function("() => JSON.parse(localStorage.getItem('demo:forma-state')).name==='Sara'")
        tap(two,'Save choice')
        expect(two.get_by_text('The other tab changed again.',exact=False)).to_be_visible()
        assert read(two)['name']=='Sara'
        expect(button(two,'Save choice')).to_be_disabled()
        expect(button(two,'Other tab, Sara')).to_be_visible()
        use_mine=width in (320,390)
        tap(two,'This tab, Ava' if use_mine else 'Other tab, Sara','Save choice','Profile and preferences')
        expected='Ava' if use_mine else 'Sara'
        expect(two.get_by_label('First name',exact=True)).to_have_value(expected)
        assert read(two)['name']==expected and len(read(two)['items'])==5
        tap(two,'Close')
        # Never silently undo a deletion when the other tab marks a different piece dirty.
        one.reload(wait_until='domcontentloaded')
        tap(one,'Wardrobe','White T-shirt','Delete item','Remove item')
        one.wait_for_function("() => JSON.parse(localStorage.getItem('demo:forma-state')).items.length===4")
        tap(two,'Blue jeans','To laundry','Review changes')
        expect(button(two,'Use the other tab’s version')).to_be_visible()
        expect(button(two,'Save both changes')).to_have_count(0)
        tap(two,'Use the other tab’s version','Go back','Use the other tab’s version')
        snapshot(two,'discard')
        tap(two,'Discard this tab’s changes')
        expect(button(two,'White T-shirt')).to_have_count(0)
        expect(button(two,'Blue jeans')).to_be_visible()
        assert not any(p.get('laundry') for p in read(two)['items'])
        assert not errors,errors
        print('Two guest tabs passed',size,flush=True)
    except Exception:
        print(errors,two.locator('body').inner_text()[-870:])
        snapshot(two,'failure')
        raise
    finally:
        device.close()


if __name__=='__main__':
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=os.getenv('CHROMIUM','/usr/bin/chromium'))
        try:
            for viewport in [(320,568),(568,320),(390,844),(1280,820)]:
                run(browser,viewport)
        finally:
            browser.close()
