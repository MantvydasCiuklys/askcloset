"""Review a local list and retain only the confirmed clothes, never order text or URLs."""
import json
import os
from urllib.parse import urlparse
from uuid import UUID

from playwright.sync_api import expect, sync_playwright
from planner_smoke import Visit, url


def run(browser, size):
    name = str(size[0])
    with Visit(browser,'list-'+name,size,{'items':[]}) as v:
        p = v.page
        external = []
        p.on('request',lambda req: external.append(req.url) if urlparse(req.url).netloc
             and urlparse(req.url).netloc != urlparse(url).netloc else None)
        v.tap('Wardrobe')
        expect(v.button('Add a list')).to_be_visible()
        if size[0] != 390:
            v.tap('Add item')
        v.snapshot('start')
        v.tap('Add a list')
        field = p.get_by_role('textbox',name='Clothes you own')
        expect(field).to_be_visible()
        expect(v.button('Review list')).to_be_disabled()
        v.snapshot('blank')
        field.fill('white tee, blue jeans €39,95 and white sneakers')
        v.snapshot('text')
        v.tap('Review list')
        expect(v.page.get_by_text('· €39.95')).to_be_visible()
        expect(v.button('Add 3 items')).to_be_enabled()
        v.text('You have the pieces for an outfit. Check the shapes and colors.')
        v.snapshot('first')
        v.tap('Include Blue jeans')
        v.text('2 selected · 1 left out')
        v.tap('Edit list', 'Review list')
        expect(v.button('Include Blue jeans')).to_have_attribute('aria-pressed','false')
        v.tap('Include Blue jeans','Add 3 items')
        expect(v.button('White T-shirt')).to_be_visible()
        v.tap('Reload','Wardrobe')
        expect(v.button('Blue jeans')).to_be_visible()
        items = v.read()['items']
        assert {i['template'] for i in items} == {'tee','jeans','sneakers'}
        assert len({UUID(i['id']) for i in items}) == 3
        assert [i.get('paidCents') for i in items if i['template'] == 'jeans'] == [3995]
        v.snapshot('wardrobe')
        v.tap('Add item', 'Add a list')
        if size[0]==320:
            field.fill('white tee, '*31)
            expect(v.button('Review list')).to_be_disabled()
            v.text('Paste up to 30 items at a time.')
        field.fill('white tee, red sweater, red sweater, wool blazer,\nhttps://example.com/black-ankle-boots?ref=private42\norder #1234')
        v.tap('Review list')
        expect(v.button('Add 1 item')).to_be_enabled()
        v.text('You already have one like this. Select it if you own two.')
        v.text('Already listed above. Select it if you own two.')
        v.text('You typed: wool blazer')
        v.snapshot('mixed')
        v.tap('Edit entry 4')
        v.snapshot('missing')
        if size == (568,320):
            for control in ('Item type','Color'):
                expect(p.get_by_role('combobox',name=control)).to_be_in_viewport(ratio=0.99)
        p.get_by_role('combobox',name='Color').select_option(label='Navy')
        v.snapshot('fixed')
        v.tap('Include in list')
        expect(v.button('Add 2 items')).to_be_enabled()
        if size[0] == 390:
            v.tap('Edit list')
            field.fill(field.input_value()+'\ncream shirt')
            v.tap('Review list')
            expect(v.button('Add 3 items')).to_be_enabled()
            v.tap('Include Cream shirt')
            expect(v.button('Include Navy blazer')).to_have_attribute('aria-pressed','true')
        v.tap('Edit entry 1')
        p.get_by_role('combobox',name='Item type').select_option(label='Sweater')
        p.get_by_role('combobox',name='Color').select_option(label='Red')
        v.text('You already selected this piece in another entry.')
        v.tap('Back to review','Add 2 items')
        expect(v.button('Navy blazer')).to_be_visible()
        state = v.read()
        assert len(state['items'])==5 and {i['name'] for i in state['items'][:2]}=={'Red sweater','Navy blazer'}
        assert next(i['material'] for i in state['items'] if i['name']=='Navy blazer')=='Wool'
        assert not any(t in json.dumps(state) for t in ['example.com','private42','order #'])
        assert not external,external
        v.tap('Add item','Add a list')
        field.fill('pink shirt')
        v.tap('Back to add item','Keep editing')
        expect(field).to_have_value('pink shirt')
        v.tap('Back to add item','Discard changes')
        expect(v.button('Add a list')).to_be_visible()
        assert state==v.read()


if __name__=='__main__':
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=os.getenv('CHROMIUM','/usr/bin/chromium'))
        try:
            for size in [(320,568),(568,320),(390,844),(1280,820)]:
                run(browser,size)
        finally:
            browser.close()
