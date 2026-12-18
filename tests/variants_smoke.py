"""Preview, apply, reset and keep edits without changing the original suggestion."""
import os

from playwright.sync_api import expect, sync_playwright


def run(browser, width):
    page = browser.new_page(viewport={"width": width, "height": 844 if width > 320 else 625})
    page.set_default_timeout(10000)
    writes, errors = [], []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.on("request", lambda r: writes.append(r.method)
            if "/api/" in r.url and r.method != "GET" else None)

    def button(name):
        return page.get_by_role("button", name=name, exact=True).last

    def tap(name):
        button(name).click()

    def visible(text):
        expect(page.get_by_text(text, exact=True).last).to_be_visible()

    def shot(name):
        if os.getenv("CAPTURE"):
            page.wait_for_timeout(320)
            page.screenshot(path=f"/tmp/shop-variants-{name}-{width}.png")

    def commit(name):
        with page.expect_response(
            lambda r: r.request.method == "PUT" and r.url.endswith("/api/state")
        ) as state:
            tap(name)
        assert state.value.ok
        return state.value.request.post_data_json

    try:
        page.goto(os.getenv("FORMA_URL", "http://127.0.0.1:3000/"))
        tap("Check example Cherry red cardigan")
        expect(button("See sample Everyday outfit")).to_be_visible()
        tap("See Everyday outfit")
        expect(button("Swap Cherry red cardigan")).to_have_count(0)
        shot("detail")
        tap("Swap Relaxed jeans")
        visible("Keeping Cherry red cardigan")
        tap("Try Tailored trousers")
        tap("Cancel")
        tap("Swap Relaxed jeans")
        tap("Try Tailored trousers")
        shot("bottoms")
        tap("Swap shoes")
        tap("Try Penny loafers")
        shot("shoes")
        tap("Done")
        expect(button("Swap Tailored trousers")).to_be_visible()
        expect(button("Swap Penny loafers")).to_be_visible()
        tap("Reset outfit")
        expect(button("Swap Court sneakers")).to_be_visible()
        tap("Swap Relaxed jeans")
        tap("Try Tailored trousers")
        tap("Swap bags")
        tap("Try Suede tote")
        tap("Done")
        tap("Sample alternative")
        tap("Use Crew neck sweater")
        tap("Swap Court sneakers")
        visible("Keeping Crew neck sweater")
        tap("Try Penny loafers")
        tap("Done")
        shot("owned")
        assert not writes, writes
        mine = commit("Save outfit")["saved"][0]["ids"]
        assert mine == ["knit", "pants", "loafers", "tote", "glasses"], mine
        tap("New piece")
        tap("Save find and outfit")
        wishlist = commit("Save to wishlist")["shopping"][0]
        assert not wishlist.get("verdict")
        expected = ["cherry", *mine[1:]]
        assert wishlist["look"] == {"ids": expected, "occasion": "Everyday"}, wishlist
        page.reload()
        tap("Saved")
        tap("Saved shopping")
        tap("View Cherry red cardigan")
        tap("Check again")
        tap("View saved shopping outfit")
        expect(button("Swap Tailored trousers")).to_be_visible()
        expect(button("Swap Penny loafers")).to_be_visible()
        expect(button("Swap Suede tote")).to_be_visible()
        tap("Swap Tailored trousers")
        tap("Try Relaxed jeans")
        tap("Done")
        tap("Update wishlist outfit")
        books = commit("Save changes")["shopping"]
        assert len(books) == 1
        assert books[0]["look"]["ids"] == ["cherry", "jeans", "loafers", "tote", "glasses"]
        assert writes == ["PUT", "PUT", "PUT"], writes
        assert not errors, errors
        print("Verified swaps and wishlist restoration at", width, flush=True)
    except Exception:
        shot("failure")
        print(width, errors, writes, page.locator("body").inner_text()[:1800], flush=True)
        raise
    finally:
        page.close()


if __name__ == "__main__":
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv("CHROMIUM", "/usr/bin/chromium"))
        for width in (390, 1380):
            run(browser, width)
        browser.close()
