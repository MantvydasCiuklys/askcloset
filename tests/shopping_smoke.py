"""Check an in-store photo against the sample and a real, isolated wardrobe."""
import os
import re
from pathlib import Path
from playwright.sync_api import sync_playwright,expect

def run(browser, width):
    page=browser.new_page(viewport={'width':width,'height':860})
    errors=[]
    writes=[]
    page.on('pageerror',lambda e: errors.append(str(e)))
    page.on('request',lambda r: writes.append((r.method,r.url.split('/api/')[-1])) if '/api/' in r.url and r.method!='GET' else None)
    page.set_default_timeout(10000)
    page.goto(os.getenv('FORMA_URL','http://127.0.0.1:3000/'))
    def button(name):return page.get_by_role('button',name=name,exact=True)
    def tap(name):
        print(width,name,flush=True)
        button(name).first.click()
        page.wait_for_timeout(160)
    def shot(name):
        if os.getenv('CAPTURE'):
            page.wait_for_timeout(250)
            page.screenshot(path='/tmp/shop'+name+str(width)+'.png')
    def send(action,path):
        with page.expect_file_chooser() as picker:
            tap(action)
        if action=='Take a photo':
            assert picker.value.element.get_attribute('capture') in ['environment','camera']
        with page.expect_response(lambda r:r.url.endswith('/api/analyze'),timeout=60000) as result:
            picker.value.set_files(Path(__file__).resolve().parents[1]/'assets'/(path+'.webp'))
        assert result.value.ok, result.value.status
    def visible(text):
        expect(page.get_by_text(text,exact=True).first).to_be_visible(timeout=40000)
    def no_personal_verdict():
        for label in ('Probably skip', 'Great addition', 'Think twice'):
            expect(page.get_by_text(label,exact=True)).to_have_count(0)
    sample = 'Sample wardrobe · 23 items' if width>=640 else 'Sample wardrobe (23)'
    personal = 'My wardrobe · 1 item' if width>=640 else 'My wardrobe (1)'
    try:
        tap('Check example Cherry red cardigan')
        visible(sample)
        visible('What caught your eye?')
        no_personal_verdict()
        tap('Why?')
        visible('Example comparison')
        expect(page.get_by_role('button',name=re.compile(r'^Review .+ look$'))).to_have_count(5)
        tap('Close')
        for label in ('The red','The buttons','Both'):
            box = button(label).bounding_box()
            assert box and 0 <= box['x'] <= width - box['width'] + 1, (width,label,box)
        tap('The buttons')
        expect(button('The buttons')).to_have_attribute('aria-pressed','true')
        expect(button('See sample Everyday outfit').get_by_text('Butter cardigan')).to_be_visible()
        tap('Both')
        expect(button('Both')).to_have_attribute('aria-pressed','true')
        no_personal_verdict()
        tap('The red')
        expect(button('See sample Everyday outfit').get_by_text('Crew neck sweater')).to_be_visible()
        shot('verdict')
        tap(re.compile(r'^(?:Sample wardrobe|My wardrobe) (?:· [0-9]+ items?|\([0-9]+\))$'))
        expect(page).to_have_title('AskCloset — Shopping Assistant & Personal Stylist')
        visible('Before you buy it, ask your wardrobe.')
        tap('Close')
        tap('Today')
        tap('AskCloset home')
        expect(button('See a cardigan example')).to_be_visible()
        tap('Check example Black ankle boots')
        visible('Black ankle boots')
        no_personal_verdict()
        tap('Check example Leather bomber jacket')
        visible('Leather bomber jacket')
        tap('Check example Cherry red cardigan')
        tap('Compare with Crew neck sweater')
        shot('compare')
        tap('Compare in an outfit')
        tap('Sample alternative')
        shot('alternative')
        tap('Close')
        tap('View all pairings')
        tap('Relaxed jeans')
        tap('See outfit')
        tap('Close')
        tap('Next outfit ideas')
        tap('The buttons')
        expect(button('See sample Work outfit').get_by_text('Butter cardigan')).to_be_visible()
        tap('The red')
        expect(button('See sample Work outfit').get_by_text('Crew neck sweater')).to_be_visible()
        tap('Previous outfit ideas')
        tap('See Everyday outfit')
        tap('Close')
        send('Upload photo','items/shirt')
        visible('Your photo')
        visible('Tap a piece you own to see if they go together.')
        expect(page.get_by_text('Very close visual match',exact=True)).to_have_count(0)
        shot('first')
        tap('Try a sample wardrobe')
        visible(sample)
        visible('Very close visual match')
        no_personal_verdict()
        shot('uploaded')
        tap('Edit detected details')
        page.get_by_label('Name',exact=True).fill('Oxford shirt')
        tap('Button front')
        visible('Button front')
        tap('Check against wardrobe')
        visible('Oxford shirt')
        tap('Discard check')
        assert writes==[('POST','analyze')],writes
        # The only photo in this browser is now a store candidate.
        send('Upload photo' if width >= 600 else 'Take a photo', 'items/jeans')
        visible('Your photo')
        tap('I bought it')
        tap('Add to wardrobe')
        visible('Style this item')
        tap('Close')
        expect(button('View wardrobe').get_by_role('img',name='Blue jeans')).to_be_visible()
        send('Upload photo','items/jeans')
        visible(personal)
        visible('Very close visual match')
        shot('duplicate')
        tap('Discard check')
        send('Upload photo','items/shirt')
        visible('Your photo')
        visible('Try these together.')
        visible('No tops to compare yet.')
        visible(personal)
        no_personal_verdict()
        shot('personal')
        tap('See pairing with Blue jeans')
        tap('See outfit')
        visible('Owned')
        shot('look')
        tap('Close')
        tap(re.compile(r'^(?:Sample wardrobe|My wardrobe) (?:· [0-9]+ items?|\([0-9]+\))$'))
        tap('Sample wardrobe')
        visible(sample)
        no_personal_verdict()
        tap('Discard check')
        page.reload()
        tap('Check example Black ankle boots')
        visible(personal)
        assert writes.count(('POST','photos'))==1,writes
        # A full personal closet supports a buying recommendation for the boots.
        tap('Add item')
        tap('Pick basics')
        for piece in ('Red sweater','Black trousers','White sneakers'):
            tap(piece)
        with page.expect_response(lambda r:r.url.endswith('/api/state') and r.request.method=='PUT') as state:
            tap('Add 3 items')
        assert state.value.ok
        owned=[p for p in state.value.request.post_data_json['items'] if p.get('photo') or p.get('template')]
        assert {p['name'] for p in owned}=={'Blue jeans','Red sweater','Black trousers','White sneakers'}
        visible('Great addition')
        tap('Check example Cherry red cardigan')
        visible('You can already wear both looks.')
        visible('Think twice')
        expect(button('See owned Everyday outfit').get_by_text('Red sweater')).to_be_visible()
        send('Upload photo','items/jeans')
        visible('Probably skip')
        visible('Very close visual match')
        assert writes.count(('POST','photos'))==1,writes
        assert not errors,errors
    except Exception:
        print(errors, writes,page.locator('body').inner_text()[:1000])
        shot('fail')
        raise
    finally:
        page.close()

if __name__=='__main__':
    with sync_playwright() as p:
        browser=p.chromium.launch(executable_path=os.getenv('CHROMIUM','/usr/bin/chromium'))
        for width in [1380,390]:run(browser,width)
        browser.close()
        print('Passed desktop and mobile purchase checks.')
