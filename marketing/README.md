# The red cardigan

This campaign follows the same store find and sample closet as the interactive guide in `public/about`. All imagery comes from these local files. There are no account details, tracking IDs or remote requests.

Open `campaign.html` to review the four carousel panels and link preview. The `story` class on the body switches to tall panels with space for platform controls. The text is editable HTML and the layouts use the same type and colors as the app.

To export with Playwright for Python and Chromium installed, run `python3 marketing/render.py /path/to/output`. Pass `--browser /path/to/chromium` for a custom browser binary or `--review` for phone-size proofs. The renderer uses intercepted requests to read local assets. It does not need a server. To publish an updated preview in the product, copy the full-size `share.jpg` to `public/about/share.jpg`.

See [Captions.md](Captions.md) for copy, alt text, illustration credits and destination paths.

## Shopping film

The portrait film runs for 24 seconds at 1080 × 1920 and 30 fps. It has no soundtrack. Its six screens show a real local shopping check with sample pieces. The demo uses the generated store photo as input. Never substitute account or customer data.

1. To refresh the screenshots, start the app locally with the local vision models, no remote analysis credentials and no Clerk sign-in. Run `python3 marketing/capture_demo.py /tmp/demo-screens`. The script uses a new browser context, intercepts wardrobe reads and writes and only sends the store photo to the loopback server. An alternate loopback port can be supplied with `--origin`.
2. Run `python3 marketing/film.py /tmp/demo-screens /tmp/proofs --proof`. Inspect titles, clothing labels, tap positions and the cropped edges. The offsets in `film.html` use a 390 × 860 viewport. Adjust if the UI has changed. The bundled campaign includes the approved source images under `Source/marketing/screens` for editing without a running app.
3. Install FFmpeg with libx264. Run `python3 marketing/film.py /tmp/demo-screens /tmp/AskCloset-shopping.mp4`. Keep the sample wardrobe and shortened analysis disclosures when editing.

## Offline viewer

Start with the directory containing the exported `Carousel`, `Stories`, `share.jpg` and `AskCloset-shopping.mp4`. Run `python3 marketing/bundle.py /path/to/output /tmp/demo-screens --archive /tmp/AskCloset-Campaign.zip`. Optionally include the master brand kit with `--brand /path/to/AskCloset-brand-kit.zip`. Only specified campaign files are added. The output uses the headings in Captions.md, including the five image descriptions, to build the viewer.

For the optional “Ask a friend” section, pass `--cards /path/to/cards` with the app’s three sample exports. Use `Should-I-get-it.png` for the cardigan, `Which-look.png` for the side-by-side comparison and `From-my-closet.png` for the white tee. Each card is 1080 × 1350. The viewer omits the section if the option is absent. Use the bundled `Cards` directory to reproduce this edition.

To review, extract the ZIP and open `index.html` in a browser. All media, scripts and fonts load from local files. The copy tool selects the caption for manual copying if your browser blocks clipboard access. The editor files are under `Source`. Use a new output folder when rendering a new campaign so you keep the original files.
