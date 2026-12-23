"""Calendar navigation, viewport and selection checks against an isolated web build."""
import os
from datetime import datetime
from pathlib import Path
from zoneinfo import ZoneInfo

from playwright.sync_api import expect, sync_playwright


def run(browser, width, height, zone, date):
    touch = width < 800
    page = browser.new_page(
        viewport={"width": width, "height": height}, has_touch=touch,
        is_mobile=touch, timezone_id=zone, reduced_motion="reduce",
    )
    page.set_default_timeout(15000)
    page.clock.set_fixed_time(datetime.fromisoformat(date + "T00:15:00").replace(tzinfo=ZoneInfo(zone)))
    writes, errors = [], []
    page.on("pageerror", lambda e: errors.append(str(e)))

    def fixture(route):
        path = route.request.url.split("/api/")[-1]
        if path == "auth/config":
            return route.fulfill(json={"enabled": False})
        if path == "state" and route.request.method == "PUT":
            writes.append(route.request.post_data_json)
            return route.fulfill(status=204)
        if path == "stylist":
            return route.fulfill(status=204)
        return route.fulfill(status=404)

    page.route("**/api/**", fixture)
    grid = page.get_by_role("grid").last
    days = grid.locator("[data-date]")

    def day(value):
        return grid.locator(f'[data-date="{value}"]')

    def button(label):
        return page.get_by_role("button", name=label, exact=True).last

    def activate(control):
        control.tap() if touch else control.click()

    def focused(value):
        expect(grid.locator('[data-date][tabindex="0"]')).to_have_count(1)
        expect(day(value)).to_be_focused()
        expect(day(value)).to_have_attribute("tabindex", "0")

    def selected(value):
        expect(grid.locator('[data-date][aria-pressed="true"]')).to_have_count(1)
        expect(day(value)).to_have_attribute("aria-pressed", "true")
        expect(day(value).locator("..")).to_have_attribute("aria-selected", "true")

    def capture(name):
        if os.getenv("CAPTURE_DIR"):
            page.screenshot(path=Path(os.environ["CAPTURE_DIR"]) / f"{width}-{name}.png")

    def check_grid(name, count=31):
        expect(days).to_have_count(count)
        expect(grid.get_by_role("columnheader")).to_have_count(7)
        page.evaluate("document.fonts.ready")
        capture(name)
        boxes = days.evaluate_all("""days => days.map(day => {
          const {x,y,width,height} = day.getBoundingClientRect()
          return [day.dataset.date,x,y,width,height,
            day.contains(document.elementFromPoint(x+width/2,y+height/2))]
        })""")
        centers = grid.get_by_role("columnheader").evaluate_all("""headers => headers.map(h => {
          const {x,width} = h.getBoundingClientRect()
          return x+width/2
        })""")
        print(width, name, boxes[0], boxes[-1])
        for value, x, _, w, h, _ in boxes:
            assert w >= 32 and h >= 29 and x >= 0 and x + w <= width + 1, (value, x, w, h)
            assert abs(centers[datetime.fromisoformat(value).weekday()] - x - w / 2) < 1, value
        assert all(box[-1] for box in boxes), [box for box in boxes if not box[-1]]

    try:
        page.goto(os.getenv("FORMA_URL", "http://127.0.0.1:3000/"))
        activate(button("Today"))
        activate(button("Plan outfit"))
        selected(date)
        expect(day(date)).to_have_attribute("aria-current", "date")
        check_grid("dialog")
        if touch:
            expect(day(date)).to_have_accessible_name("Sunday, May 16, 2027, today, selected")
            activate(button("Next month"))
            expect(button("Choose a day")).to_be_disabled()
            expect(grid.locator('[data-date][aria-pressed="true"]')).to_have_count(0)
            activate(button("Previous month"))
            selected(date)
            activate(day("2027-05-31"))
            selected("2027-05-31")
            assert not writes
            with page.expect_response(lambda r: r.request.method == "PUT" and r.url.endswith("/api/state")):
                activate(button("Plan for Mon, May 31"))
            assert list(writes[-1]["plan"]) == ["2027-05-31"]
            activate(button("Planner"))
            activate(button("May 2027, choose date"))
            check_grid("choose")
            expect(day("2027-05-31")).to_have_accessible_name(
                "Monday, May 31, 2027, selected, outfit planned"
            )
            activate(day(date))
            activate(button("Plan week or trip"))
            activate(page.get_by_role("button", name="change dates"))
            check_grid("range")
            expect(day("2027-05-17")).to_have_accessible_name("Monday, May 17, 2027, in selected range")
            activate(day("2027-05-31"))
            activate(button("Next month"))
            expect(day("2027-06-01")).to_have_accessible_name("Tuesday, June 1, 2027, in selected range")
            activate(button("Previous month"))
            selected("2027-05-31")
            activate(button("Apply dates"))
            assert len(writes) == 1
        else:
            button("Next month").focus()
            page.keyboard.press("Tab")
            focused(date)
            for key, target in [
                ("ArrowRight", "2027-01-01"), ("ArrowLeft", "2026-12-31"),
                ("Home", "2026-12-28"), ("End", "2027-01-03"),
                ("ArrowDown", "2027-01-10"), ("ArrowUp", "2027-01-03"),
                ("PageUp", "2026-12-03"), ("PageDown", "2027-01-03"),
                ("Shift+PageDown", "2028-01-03"), ("Shift+PageUp", "2027-01-03"),
            ]:
                page.keyboard.press(key)
                focused(target)
                if target.startswith("2027") or target.startswith("2028"):
                    expect(button("Choose a day")).to_be_disabled()
                else:
                    selected(date)
            capture("focus")
            page.keyboard.press("Enter")
            selected("2027-01-03")
            page.keyboard.press("ArrowRight")
            focused("2027-01-04")
            selected("2027-01-03")
            page.keyboard.press("Space")
            selected("2027-01-04")
            page.keyboard.press("Tab")
            expect(button("Plan for Mon, Jan 4")).to_be_focused()
            page.keyboard.press("Shift+Tab")
            focused("2027-01-04")
            page.keyboard.press("Escape")
            expect(button("Plan outfit")).to_be_focused()
            assert not writes
            activate(button("Planner"))
            day(date).focus()
            page.keyboard.press("ArrowRight")
            focused("2027-01-01")
            page.keyboard.press("Enter")
            selected("2027-01-01")
            focused("2027-01-01")
            assert not writes
        assert not errors, errors
    finally:
        page.close()


if __name__ == "__main__":
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv("CHROMIUM", "/usr/bin/chromium"))
        for size in [(1366, 850, "Pacific/Kiritimati", "2026-12-31"),
                     (320, 568, "Europe/Vilnius", "2027-05-16"),
                     (667, 375, "America/Los_Angeles", "2027-05-16")]:
            run(browser, *size)
            print("Passed calendar at", size)
        browser.close()
