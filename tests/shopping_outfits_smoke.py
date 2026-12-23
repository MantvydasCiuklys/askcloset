"""Follow a shopper from an in-store photo to a planned swap and a saved purchase."""
import os
from pathlib import Path
from playwright.sync_api import sync_playwright, expect


def run(browser, width):
    page = browser.new_page(viewport={"width":width, "height":880})
    page.set_default_timeout(12000)
    folder=Path(__file__).resolve().parents[1]/"assets"
    errors, posts=[], []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on("request", lambda r: posts.append(r.url) if r.url.endswith("/api/photos") and r.method=="POST" else None)

    def button(name):
        return page.get_by_role("button", name=name, exact=True).last

    def tap(name):
        button(name).click()

    def visible(text, timeout=60000):
        expect(page.get_by_text(text, exact=True).first).to_be_visible(timeout=timeout)

    def photo(name, paths):
        with page.expect_file_chooser() as picker:
            tap(name)
        picker.value.set_files([folder / (p+".webp") for p in paths])

    def persist(action):
        with page.expect_response(lambda r:r.request.method=="PUT" and r.url.endswith("/api/state"),timeout=40000) as state:
            action()
        assert state.value.ok
        return state.value.request.post_data_json

    def shot(name):
        if os.getenv("CAPTURE"):
            page.wait_for_timeout(450)
            page.screenshot(path=f"/tmp/shop-{name}-{width}.png")

    try:
        page.goto(os.getenv("FORMA_URL","http://127.0.0.1:3000/"))
        tap("Check example Cherry red cardigan")
        tap("Why?")
        visible("How it compares")
        visible("Example comparison")
        visible("A similar piece from the sample wardrobe works in all 5 outfits, too.")
        shot("sample-breakdown")
        tap("Close")
        photo("Upload photo",["shopping/cherry"])
        visible("Tap a piece you own to see if they go together.")
        tap("Add clothes to compare")
        photo("Choose photo",["items/"+p for p in ("knit","butter","jeans","pants","sneakers")])
        visible("5 of 5 selected", timeout=220000)
        data=persist(lambda:tap("Add 5 items"))
        ids={item["name"]:item["id"] for item in data["items"] if item.get("photo")}
        assert len(ids)==5
        visible("You can already wear both looks.")
        tap("Both")
        tap("All looks")
        visible("How it compares")
        shot("breakdown")
        tap("Review Everyday look")
        visible("Owned alternative")
        tap("Use Red sweater")
        shot("owned")
        state=persist(lambda:tap("Save outfit"))
        chosen=state["saved"][0]["ids"]
        assert ids["Red sweater"] in chosen and set(chosen)<=set(ids.values())
        tap("Plan this outfit")
        state=persist(lambda:page.get_by_role("button",name="Plan for").click())
        assert next(iter(state["plan"].values()))["ids"]==chosen
        tap("Next outfit ideas")
        tap("See Work outfit")
        tap("Save find and outfit")
        state=persist(lambda:tap("Save to wishlist"))
        entry=state["shopping"][0]
        assert entry["focus"]=="both" and entry["look"]["occasion"]=="Work"
        assert entry["verdict"]=="Think twice"
        assert entry["piece"]["id"]==entry["look"]["ids"][0]
        assert set(entry["look"]["ids"][1:]) <= set(ids.values())
        assert entry["piece"]["id"] not in [p["id"] for p in state["items"]]
        page.reload()
        tap("Saved")
        tap("Saved shopping")
        tap("View Red cardigan")
        tap("Check again")
        visible("Red with buttons would be new.")
        tap("View saved shopping outfit")
        visible("Work outfit")
        tap("Close")
        tap("Wardrobe")
        expect(button("Butter cardigan")).to_have_count(0)
        tap("Black trousers")
        persist(lambda:tap("To laundry"))
        tap("Shopping")
        visible("Your saved outfit is waiting on laundry. You can still keep it if you buy this.")
        expect(button("View saved shopping outfit")).to_have_count(0)
        if width >= 600:
            tap("Wardrobe")
            tap("Black trousers")
            persist(lambda:tap("Mark clean"))
            tap("Shopping")
            expect(button("View saved shopping outfit")).to_be_visible()
        tap("I bought it")
        state=persist(lambda:tap("Add to wardrobe"))
        assert state["saved"][0]["ids"]==entry["look"]["ids"]
        assert state["shopping"][0]["look"]==entry["look"]
        assert len(posts)==6
        visible("Style this item")
        tap("Close")
        if width < 600:
            tap("Wardrobe")
            tap("Black trousers")
            state=persist(lambda:tap("Mark clean"))
            assert state["saved"][0]["ids"]==entry["look"]["ids"]
        tap("Today")
        expect(button("Butter cardigan")).to_have_count(0)
        tap("Saved")
        shot("saved")
        assert not errors, errors
        print("Verified outfit alternatives, planning, saving, re-check and purchase at",width,flush=True)
    except Exception:
        print(errors, page.locator("body").inner_text()[:1450])
        shot("failure")
        raise
    finally:
        page.close()


if __name__=="__main__":
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=os.getenv("CHROMIUM","/usr/bin/chromium"))
        for width in (390,1380):
            run(browser,width)
        browser.close()
