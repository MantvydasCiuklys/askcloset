"""Check an in-store photo against the sample and a real, isolated wardrobe."""
import os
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
        picker.value.set_files(str(Path('assets/'+path+'.webp').resolve()))
    def visible(text):
        expect(page.get_by_text(text,exact=True).first).to_be_visible(timeout=40000)
    try:
        visible('Probably skip')
        visible('What caught your eye?')
        expect(page.get_by_role('heading',name='You can already wear all 5 looks.')).to_be_visible()
        for label in ('The red','The buttons','Both'):
            box = button(label).bounding_box()
            assert box and 0 <= box['x'] <= width - box['width'] + 1, (width,label,box)
        tap('The buttons')
        visible('Your yellow cardigan buttons up, too.')
        expect(button('See owned Everyday outfit').get_by_text('Butter cardigan')).to_be_visible()
        tap('Both')
        visible('Think twice')
        visible('Red with buttons would be new.')
        tap('The red')
        shot('verdict')
        tap('Choose comparison wardrobe')
        expect(page).to_have_title('AskCloset — Shopping Assistant & Personal Stylist')
        visible('Before you buy it, ask your closet.')
        tap('Close')
        tap('Today')
        tap('AskCloset home')
        visible('Probably skip')
        tap('Check example Black ankle boots')
        visible('Great addition')
        tap('Check example Leather bomber jacket')
        visible('Leather bomber jacket')
        tap('Check example Cherry red cardigan')
        tap('Compare with Crew neck sweater')
        shot('compare')
        tap('Compare in an outfit')
        tap('Owned alternative')
        shot('alternative')
        tap('Close')
        tap('View all pairings')
        tap('Relaxed jeans')
        tap('See outfit')
        tap('Close')
        tap('Next outfit ideas')
        tap('The buttons')
        expect(button('See owned Work outfit')).to_be_visible()
        tap('The red')
        expect(button('See owned Work outfit')).to_be_visible()
        tap('Previous outfit ideas')
        tap('See Everyday outfit')
        tap('Close')
        send('Upload photo','items/shirt')
        visible('Your photo')
        visible('Start with one piece')
        expect(page.get_by_text('Very close visual match',exact=True)).to_have_count(0)
        shot('first')
        tap('Try a sample closet')
        visible('Very close visual match')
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
        tap('Add to wardrobe')
        visible('Style this item')
        tap('Close')
        visible('My wardrobe · 1 item' if width>=640 else 'My wardrobe (1)')
        send('Upload photo','items/jeans')
        visible('Very close visual match')
        shot('duplicate')
        tap('Discard check')
        send('Upload photo','items/shirt')
        visible('Your photo')
        visible('Need more information')
        visible('No tops to compare yet.')
        visible('My wardrobe · 1 item' if width>=640 else 'My wardrobe (1)')
        shot('personal')
        tap('See Everyday outfit')
        visible('Owned')
        shot('look')
        tap('Close')
        tap('Choose comparison wardrobe')
        tap('Sample wardrobe')
        visible('Sample wardrobe · 23 items' if width>=640 else 'Sample wardrobe (23)')
        tap('Discard check')
        page.reload()
        visible('My wardrobe · 1 item' if width>=640 else 'My wardrobe (1)')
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
