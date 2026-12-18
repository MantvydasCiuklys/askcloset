# The red cardigan

This campaign follows the same store find and sample closet as the interactive guide in `public/about`. All imagery comes from these local files. There are no account details, tracking IDs or remote requests.

Open `campaign.html` to review the four carousel panels and link preview. The `story` class on the body switches to tall panels with space for platform controls. The text is editable HTML and the layouts use the same type and colors as the app.

To export with Playwright for Python and Chromium installed, run `python3 marketing/render.py /path/to/output`. Pass `--browser /path/to/chromium` for a custom browser binary or `--review` for phone-size proofs. The renderer uses intercepted requests to read local assets. It does not need a server. To publish an updated preview in the product, copy the full-size `share.jpg` to `public/about/share.jpg`.

See [Captions.md](Captions.md) for copy, alt text, illustration credits and destination paths.
