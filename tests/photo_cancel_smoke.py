"""Stop single, group, retry and crop requests, before the next image leaves the page."""
import os
from pathlib import Path
from urllib.parse import urlsplit
from playwright.sync_api import expect, sync_playwright

PHOTO = Path(__file__).resolve().parents[1] / "assets/items/shirt.webp"


def run(browser, url):
    assert urlsplit(url).hostname in ("localhost", "127.0.0.1")
    page = browser.new_page(viewport={"width": 390, "height": 760}, has_touch=True, is_mobile=True)
    page.set_default_timeout(12000)
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.add_init_script("""
        const send = window.fetch
        window.requests = []
        window.fetch = function(url, options) {
          const key = String(url).split('/api/').pop()
          if (!['analyze','scan'].includes(key)) return send.apply(this, arguments)
          const entry = {key, aborted: false}
          requests.push(entry)
          if (window.failOnce) {
            window.failOnce = false
            return Promise.resolve(new Response('{}', {status: 503}))
          }
          return new Promise((resolve,reject) => {
            const abort = () => {
              entry.aborted = true
              reject(new DOMException('Stopped', 'AbortError'))
            }
            if (options.signal.aborted) abort()
            else options.signal.addEventListener('abort', abort, {once:true})
          })
        }
    """)

    def button(label):
        return page.get_by_role("button", name=label, exact=True).last

    def choose(label):
        with page.expect_file_chooser() as picker:
            button(label).click()
        picker.value.set_files(PHOTO)

    def cancel(expected, action="Cancel analysis"):
        page.wait_for_function("key=>requests.at(-1)?.key===key && !requests.at(-1).aborted", arg=expected)
        button(action).click()
        page.wait_for_function("() => requests.at(-1).aborted", timeout=2500)

    try:
        page.goto(url)
        button("Wardrobe").click()
        button("Add one item from a photo").click()
        choose("Choose photo")
        cancel("analyze")
        expect(button("Choose photo")).to_be_enabled()
        button("Close").click()
        button("Lay out items").click()
        choose("Choose group photo")
        cancel("scan")
        expect(button("Choose group photo")).to_be_enabled()
        page.evaluate("window.failOnce = true")
        choose("Choose group photo")
        button("Retry analysis").click()
        page.wait_for_function("() => requests.length === 4")
        cancel("scan")
        button("Crop one piece").click()
        button("Reanalyze crop").click()
        cancel("analyze", "Cancel crop")
        rows = page.evaluate("requests")
        assert [r["key"] for r in rows] == ["analyze", "scan", "scan", "scan", "analyze"], rows
        assert [r["aborted"] for r in rows] == [True, True, False, True, True], rows
        assert not errors, errors
        print("Single, multi-item, retry and crop cancellations stopped all four pending requests.")
    except Exception:
        print(page.evaluate("requests"), errors, page.locator("body").inner_text()[-600:])
        raise
    finally:
        page.close()


if __name__ == "__main__":
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv("CHROMIUM", "/usr/bin/chromium"))
        run(browser, os.getenv("FORMA_URL", "http://127.0.0.1:3000"))
        browser.close()
