"""Exercise the daily weather sheet with a simulated account and delayed local responses."""
import os
import re
from datetime import datetime, timedelta, timezone
from time import monotonic
from urllib.parse import parse_qs, urlparse

from playwright.sync_api import expect, sync_playwright


def manual(weather):
    assert weather["updated"] > 0
    return {key: value for key, value in weather.items() if key != "updated"}


def run(browser, guest=False, stale=False, zone="UTC"):
    base = os.getenv("FORMA_URL", "http://127.0.0.1:3000/").rstrip("/")
    assert urlparse(base).hostname in ("127.0.0.1", "localhost")
    page = browser.new_page(viewport={"width": 320, "height": 568}, is_mobile=True,
                            has_touch=True, service_workers="block", timezone_id=zone)
    page.set_default_timeout(15000)
    state = {"items": [], "weather": {"condition": "Partly cloudy", "temp": 18}}
    now = datetime(2026, 12, 18, 7, 30, tzinfo=timezone.utc)
    if stale:
        page.clock.set_fixed_time(now)
        state["weather"] = {
            "city": "Vilnius", "condition": "Snowy", "temp": -5, "lat": 54.6, "lon": 25.3,
            "updated": int((now - timedelta(hours=26, minutes=30)).timestamp() * 1000),
        }
    errors, requests, pending, saved = [], [], {}, []
    scope = "clerk:" + "A" * 64
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.add_init_script("""
        window.__internal_ClerkUICtor = function () {}
        window.Clerk = {
          async load() {}, addListener() {},
          %s
        }
    """ % ("" if guest else "user:{id:'A'}, session:{id:'session-A', getToken:async () => 'A'},"))

    def api(route):
        req = route.request
        url = urlparse(req.url)
        if url.netloc != urlparse(base).netloc:
            return route.abort()
        if not url.path.startswith("/api/"):
            return route.continue_()
        if url.path == "/api/auth/config":
            return route.fulfill(json={
                "enabled": True, "issuer": "https://mock.clerk.accounts.dev",
                "origins": [base], "publishableKey": "pk_test_mock",
            })
        assert not guest, url.path
        if url.path == "/api/auth/session":
            return route.fulfill(json={"scope": scope})
        if url.path == "/api/state":
            if req.method == "PUT":
                assert req.headers.get("if-match") == f'"v{len(saved)}"'
                state.update(req.post_data_json)
                saved.append(state["weather"])
            revision = {"ETag": f'"v{len(saved)}"'}
            if req.method == "PUT":
                return route.fulfill(status=204, headers=revision)
            return route.fulfill(json=state, headers=revision)
        if url.path == "/api/weather":
            name = parse_qs(url.query)["city"][0]
            requests.append(name)
            pending[name] = route
            return
        raise AssertionError(url.path)

    def button(name):
        return page.get_by_role("button", name=name, exact=True).last

    def tap(name):
        button(name).tap()

    city = page.get_by_label("City", exact=True)
    temp = page.get_by_label("Temperature (°C)", exact=True)
    apply = button("Apply conditions")
    error = page.get_by_text("Couldn’t load weather", exact=False)

    def lookup(name):
        city.fill(name)
        with page.expect_request("**/api/weather?*"):
            city.press("Enter")
        expect(button("Checking weather…")).to_be_disabled()

    def finish(name, status=200):
        # A request event can arrive before Playwright has paused its route.
        deadline = monotonic() + 5
        while name not in pending and monotonic() < deadline:
            page.wait_for_timeout(10)
        assert name in pending, (name, requests)
        with page.expect_response("**/api/weather?*") as response:
            pending.pop(name).fulfill(status=status, json={
                "city": name, "condition": "Sunny", "temp": 20,
                "lat": 54.6, "lon": 25.3, "providerNotes": "omit",
            })
        response.value.body()
        page.evaluate("() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))")

    def acknowledged():
        # A returning city and a successful PUT on their own do not guarantee
        # the editor accepted the revision and cleared its local retry marker.
        page.wait_for_function(
            "key => !localStorage.getItem(key)", arg=scope + ":forma-sync-pending", timeout=6000,
        )
        expect(button("Retry sync")).to_have_count(0)

    def stale_city():
        trigger = button("Change weather")
        retry = button("Retry weather update")
        with page.expect_request("**/api/weather?*"):
            tap("Today")
        finish("Vilnius", status=503)
        expect(retry).to_be_visible()
        expect(trigger).to_have_accessible_description(re.compile("Vilnius.*Snowy.*26 hours ago.*refresh"))
        expect(trigger.get_by_text("Vilnius", exact=True)).to_be_visible()
        expect(page.get_by_text("Last updated 26 hours ago", exact=True)).to_be_visible()
        assert trigger.bounding_box()["height"] >= 44
        assert retry.bounding_box()["height"] >= 44
        assert not saved

        with page.expect_request("**/api/weather?*"):
            retry.tap()
        # A foreground event and opening the sheet both reuse this retry.
        page.evaluate("document.dispatchEvent(new Event('visibilitychange'))")
        tap("Change weather")
        expect(button("Checking weather…")).to_be_disabled()
        link = page.get_by_role("link", name="Weather by Open-Meteo")
        assert link.bounding_box()["height"] >= 44
        expect(link).to_have_attribute("href", "https://open-meteo.com/")
        expect(apply).to_be_in_viewport(ratio=1)
        finish("Vilnius")
        expect(button("Use updated weather")).to_be_enabled()
        expect(temp).to_have_value("-5")
        assert requests == ["Vilnius", "Vilnius"] and not saved
        with page.expect_response("**/api/state"):
            tap("Use updated weather")
        acknowledged()
        expect(trigger).to_have_accessible_description(re.compile("Vilnius.*Sunny.*20 degrees"))
        expect(retry).to_have_count(0)
        assert saved == [{
            "city": "Vilnius", "temp": 20, "condition": "Sunny", "updated": int(now.timestamp() * 1000),
        }]

        def resume(hours):
            with page.expect_request("**/api/weather?*"):
                page.clock.set_fixed_time(now + timedelta(hours=hours))
                page.evaluate("document.dispatchEvent(new Event('visibilitychange'))")

        # A retry from Today works without going into the weather sheet.
        resume(2)
        finish("Vilnius", status=503)
        expect(page.get_by_text("Last updated 2 hours ago", exact=True)).to_be_visible()
        with page.expect_request("**/api/weather?*"):
            retry.press("Enter")
        expect(trigger).to_be_focused()
        with page.expect_response("**/api/state"):
            finish("Vilnius")
        acknowledged()
        expect(retry).to_have_count(0)
        expect(trigger).to_be_focused()
        assert len(saved) == 2 and saved[-1]["updated"] == int((now + timedelta(hours=2)).timestamp() * 1000)

        # A reading buffered during an overnight edit can expire in the sheet.
        resume(4)
        tap("Change weather")
        finish("Vilnius")
        expect(button("Use updated weather")).to_be_enabled()
        resume(20)
        expect(button("Checking weather…")).to_be_disabled()
        tap("Close")
        expect(temp).to_have_count(0)
        finish("Vilnius", status=503)
        expect(retry).to_be_visible()
        assert len(saved) == 2

        # A later automatic retry must not replace a new manual selection.
        resume(21)
        tap("Change weather")
        temp.fill("−7")
        tap("Snowy")
        with page.expect_response("**/api/state"):
            tap("Apply conditions")
        acknowledged()
        finish("Vilnius")
        expect(trigger).to_have_accessible_description("Snowy. -7 degrees Celsius")
        assert len(saved) == 3 and saved[-1] == {
            "temp": -7, "condition": "Snowy", "updated": int((now + timedelta(hours=21)).timestamp() * 1000),
        }
        assert len(requests) == 7
        assert not errors

    page.route("**/*", api)
    try:
        page.goto(base)
        if stale:
            return stale_city()
        tap("Today")
        # Mild weather is only a starting point until the person sets it.
        expect(button("Change weather").get_by_text("Set weather", exact=True)).to_be_visible()
        tap("Change weather")
        expect(temp).to_have_attribute("inputmode", "decimal")
        if guest:
            expect(city).to_have_count(0)
            expect(button("Use current weather")).to_have_count(0)
            temp.fill("−5")
            tap("Snowy")
            tap("Apply conditions")
            expect(temp).to_have_count(0)
            expect(page.get_by_text("Set weather", exact=True)).to_have_count(0)
            tap("Change weather")
            expect(temp).to_have_value("-5")
            expect(button("Snowy")).to_have_attribute("aria-pressed", "true")
            assert not requests and not errors
            return

        if zone != "UTC":
            # The device's time zone fills in the city. Nothing is sent before a tap.
            expect(city).to_have_value("Vilnius")
            assert not requests
            with page.expect_request("**/api/weather?*"):
                tap("Use current weather")
            with page.expect_response("**/api/state"):
                finish("Vilnius")
            acknowledged()
            assert [w["city"] for w in saved] == ["Vilnius"] and not errors
            return
        expect(button("Use current weather")).to_be_disabled()
        lookup(" Vilnius ")
        city.press("Enter")
        city.fill("Lisbon")
        expect(button("Use current weather")).to_be_enabled()
        finish("Vilnius")
        expect(city).to_have_value("Lisbon")
        assert requests == ["Vilnius"] and not saved

        # Dismissing a sheet invalidates the response even after reopening.
        lookup("Oslo")
        tap("Close")
        tap("Change weather")
        finish("Oslo")
        expect(city).to_have_value("")
        assert not saved

        lookup("Riga")
        lookup("Lisbon")
        finish("Riga", status=503)
        expect(error).to_have_count(0)
        expect(button("Checking weather…")).to_be_disabled()
        with page.expect_response("**/api/state"):
            finish("Lisbon")
        acknowledged()
        expect(temp).to_have_count(0)
        assert [w["city"] for w in saved] == ["Lisbon"]

        tap("Change weather")
        expect(city).to_have_value("Lisbon")
        expect(apply).to_be_in_viewport(ratio=1)
        # A deliberate repeat after an edit can reuse an in-flight lookup.
        lookup("Vienna")
        city.fill("Vienn")
        city.fill(" vienna ")
        tap("Use current weather")
        expect(button("Checking weather…")).to_be_disabled()
        finish("Vienna", status=503)
        expect(error).to_be_visible()
        assert requests.count("Vienna") == 1 and "vienna" not in requests
        tap("Clear city")
        expect(city).to_be_focused()
        expect(error).to_have_count(0)
        lookup("Tallinn")
        temp.fill("61")
        expect(apply).to_be_disabled()
        expect(temp).to_have_attribute("aria-invalid", "true")
        finish("Tallinn")
        expect(temp).to_have_value("61")
        temp.fill("")
        tap("Below zero")
        expect(temp).to_be_focused()
        page.keyboard.type("4,5")
        expect(temp).to_have_value("-4,5")
        expect(apply).to_be_enabled()

        lookup("London")
        tap("Snowy")
        expect(apply).to_be_enabled()
        finish("London", status=503)
        expect(error).to_have_count(0)
        lookup("Warsaw")
        with page.expect_response("**/api/state"):
            tap("Apply conditions")
        finish("Warsaw")
        acknowledged()
        assert len(saved) == 2 and manual(saved[-1]) == {"temp": -4.5, "condition": "Snowy"}

        page.set_viewport_size({"width": 667, "height": 375})
        page.reload()
        tap("Today")
        tap("Change weather")
        expect(city).to_have_value("")
        expect(button("Below zero")).to_have_attribute("aria-pressed", "true")
        expect(apply).to_be_in_viewport(ratio=1)
        temp.fill("−8,25")
        with page.expect_response("**/api/state"):
            temp.press("Enter")
        acknowledged()
        assert manual(saved[-1]) == {"temp": -8.25, "condition": "Snowy"}
        assert not errors, errors
    finally:
        page.close()


if __name__ == "__main__":
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv("CHROMIUM", "/usr/bin/chromium"))
        run(browser)
        run(browser, guest=True)
        run(browser, zone="Europe/Vilnius")
        run(browser, stale=True)
        browser.close()
        print("Weather lookup races, stale retries, overnight edits, touch, keyboard and guest mode passed.")
