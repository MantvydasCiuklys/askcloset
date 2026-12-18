"""Capture a real, single photo analysis request and its complete response in browser checks."""


def analyze(page, action):
    # Chromium can discard the DevTools copy of a large analysis response
    # even when both cutouts rendered. Forward the real POST once and inspect
    # the same response we give the page, without asking Chromium for it again.
    response = None

    def forward(route):
        nonlocal response
        response = route.fetch(max_redirects=0, timeout=60000)
        route.fulfill(response=response)

    page.route("**/api/analyze", forward, times=1)
    with page.expect_response(lambda r: r.url.endswith("/api/analyze"), timeout=60000) as found:
        action()
    assert found.value.ok and response is not None
    try:
        return found.value.request, response.json()
    finally:
        response.dispose()
