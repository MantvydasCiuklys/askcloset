"""Preview and export a local PNG. The system share sheet and account are test doubles."""
import base64
import os
import struct
import tempfile
from pathlib import Path

from playwright.sync_api import expect, sync_playwright
from planner_smoke import Visit, wardrobe


def preview(visit):
    canvas = visit.page.get_by_role('img', name='Outfit image preview', exact=True)
    action = visit.button('Download PNG')
    expect(action).to_be_enabled()
    expect(canvas).to_be_visible()
    expect(action).to_be_in_viewport(ratio=1)
    for control in ['Sky background','Sand background','Lilac background']:
        expect(visit.button(control)).to_be_in_viewport(ratio=1)
    return canvas


def download(visit):
    visible = preview(visit)
    with visit.page.expect_download() as exported:
        visit.tap('Download PNG')
    link = exported.value
    assert link.suggested_filename == 'AskCloset-outfit.png'
    with tempfile.TemporaryDirectory() as target:
        path = Path(target) / 'preview.png'
        link.save_as(path)
        data = path.read_bytes()
    # Chrome's asynchronous PNG encoder and toDataURL can compress the same
    # pixels differently. Compare every decoded channel with the preview.
    pixels = visible.evaluate("""async (canvas,url) => {
        const png=await createImageBitmap(await (await fetch(url)).blob())
        const copy=document.createElement('canvas')
        copy.width=png.width
        copy.height=png.height
        const ctx=copy.getContext('2d')
        ctx.drawImage(png,0,0)
        const src=canvas.getContext('2d').getImageData(0,0,copy.width,copy.height).data
        const dest=ctx.getImageData(0,0,copy.width,copy.height).data
        png.close()
        if(!src.every((v,i)=>v===dest[i]))return null
        const digest=await crypto.subtle.digest('SHA-256',dest)
        return [...new Uint8Array(digest)].map(v=>v.toString(16).padStart(2,'0')).join('')
    }""", "data:image/png;base64,"+base64.b64encode(data).decode())
    assert pixels, 'The download differs from the preview'
    assert data.startswith(b'\x89PNG\r\n\x1a\n')
    assert struct.unpack('>II',data[16:24]) == (1080,1350)
    assert not any(label in data for label in [b'eXIf',b'iTXt',b'tEXt',b'wardrobe-',b'https://shop.example'])
    return pixels


def today(browser):
    with Visit(browser, 'wardrobe-card', (390,844), wardrobe()) as v:
        v.page.evaluate("""() => {
          window.shares = []
          Object.defineProperty(navigator,'canShare',{value:({files})=>files.length===1&&files[0].type==='image/png'})
          Object.defineProperty(navigator,'share',{value:async payload=>{
            if(Object.keys(payload).join(',')!=='files')throw Error('Unexpected personal data')
            const file=payload.files[0]
            const png=await createImageBitmap(file)
            const copy=document.createElement('canvas')
            copy.width=png.width
            copy.height=png.height
            const ctx=copy.getContext('2d')
            ctx.drawImage(png,0,0)
            png.close()
            const hash=await crypto.subtle.digest('SHA-256',ctx.getImageData(0,0,copy.width,copy.height).data)
            shares.push([file.name,file.type,Array.from(new Uint8Array(hash),n=>n.toString(16).padStart(2,'0')).join('')])
            if(shares.length===1)throw new DOMException('Cancelled','AbortError')
          }})
        }""")
        v.tap('Today')
        before=v.read()
        v.tap('Share outfit image')
        v.snapshot('single')
        first=download(v)
        assert v.page.evaluate('shares.length')==0
        v.tap('Sky background')
        expect(v.button('Sky background')).to_have_attribute('aria-pressed','true')
        changed=download(v)
        assert changed!=first
        v.tap('Share')
        expect(v.button('Share')).to_be_enabled()
        expect(v.page.get_by_text('Couldn’t open sharing.',exact=False)).to_have_count(0)
        v.tap('Share')
        expect(v.button('Share')).to_be_enabled()
        assert v.page.evaluate('shares')==[['AskCloset-outfit.png','image/png',changed]]*2
        v.tap('Close','View outfit pieces','Share outfit image')
        assert download(v)==first
        v.tap('Close')
        expect(v.button('Plan outfit')).to_be_visible()
        assert v.read()==before


def shop(browser, same):
    closet=wardrobe()
    closet['items'].append({'id':'my-knit','template':'knit','color':'Red'})
    closet['items'].append({'id':'my-boots','template':'boots','color':'Black'})
    slug='black-leather-ankle-boots' if same else 'red-wool-cardigan'
    with Visit(browser, 'shop-card-'+slug, (320,568), closet) as v:
        v.tap('Check a product link')
        v.page.get_by_label('Product link',exact=True).fill('https://shop.example/en/'+slug)
        v.tap('Check linked item','See Everyday outfit','Share outfit image')
        v.snapshot('compare')
        original=download(v)
        if same:
            expect(v.button('Both looks')).to_have_count(0)
        else:
            expect(v.button('Both looks')).to_have_attribute('aria-pressed','true')
            v.tap('This look')
            assert download(v)!=original
            v.tap('Both looks')
            for w,h in [(568,320),(1280,820),(390,844)]:
                v.page.set_viewport_size({'width':w,'height':h})
                v.page.wait_for_timeout(300)
                assert download(v)==original
            v.tap('Close','Owned alternative','Share outfit image','This look')
            assert download(v)!=original
        v.tap('Close','Close')
        expect(v.button('Save find')).to_be_visible()
        assert not v.read().get('shopping')


if __name__=='__main__':
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=os.getenv('CHROMIUM','/usr/bin/chromium'))
        try:
            today(browser)
            shop(browser,False)
            shop(browser,True)
        finally:
            browser.close()
