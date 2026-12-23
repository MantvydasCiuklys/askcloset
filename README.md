# AskCloset

**Before you buy it, ask your closet.**

AskCloset helps you decide whether to buy a garment. Take a photo in the shop to spot similar pieces at home and see how you could wear it with what you already own.

## Build your wardrobe

Open **Wardrobe** on a new installation or use **Add item** from any tab. Start with one garment to check for similar pieces. A top, a pair of bottoms and shoes are enough for a first outfit. You can also start inside a shopping check and keep the store photo on screen while you build your wardrobe.

- **Add a list** lets you type “white tee, blue jeans and white sneakers” or paste up to 30 items with colors. Separate pieces with commas or new lines. Review the suggested illustrations, use the pencil to correct a match, and select what to add. Possible duplicates, unclear descriptions and product links start unchecked. A link can suggest a garment from its path. AskCloset does not contact the retailer. Parsing runs on your device. Only confirmed item details enter the wardrobe.
- **Pick basics** lets you tap pieces you own and change their colors. Tap a color label to select multiple shades of the same piece. Confirm the whole selection at once. There are 21 styles and 113 style and color combinations. Each basic has its own ID and a reference image. It can appear in shopping checks, daily outfits, saved looks, laundry and plans. The comparison uses the details you selected. Visual similarity needs a photo of the actual garment.
- **Outfit photo** lets you add pieces from a picture of yourself. Use a well-lit photo of one person with the garments in view. Tap numbers on the original to include or skip pieces. Tap a cutout to correct details or adjust the crop. **Hide original** hides the full image while you review. Check the edges before saving. Overlapping layers may merge, and a single view cannot show the hidden parts of a garment.
- **Lay out items** takes one overhead photo of 2–6 items. Lay them apart on a plain surface that contrasts with the clothes. Keep pairs of shoes together. Review the suggested cutouts, skip what you don't want and tap a piece to edit. Use **Crop another piece** to recover a missed garment from the same frame. Overlapping items, textured backgrounds and strong shadows can lead to missing or merged pieces. For those items try individual photos.
- **Take a photo** and then **Take another** to review several camera shots together. **Choose photos** (or **Library** on small screens) lets you select one photo or several at once. Single-piece, full-outfit and clearly separated flat-lay photos can be mixed in one import. Use the dedicated scan options to retry missed pieces. You can add more pictures while reviewing. Identical images and uncertain cutouts start unchecked. Review each uncertain piece with **Keep** or **Skip**. Similar photos stay selected so you can decide whether to keep both. If some photos failed, tap **Retry** to run just those photos again. The other edits and selections stay in place.
- Tap an existing basic and choose **Add my photo** to replace the reference image. When an imported photo matches one basic by type and color, review also offers **Use photo for**. Select that option to update the existing piece and keep its labels, saved looks, plans and laundry status. Leave the option off to add another garment.

To test without taking a photo, choose **Add item → Lay out items → Choose group photo** and select [the five-piece demo image](assets/scan-example.jpg). Close the review without saving to leave your own wardrobe unchanged. The demo image uses the app's sample garments.

Photo analysis runs on the app server. The full photo is sent for analysis, so keep private details out of the frame. Only the images you confirm are saved in the wardrobe. For outfit photos, the app only offers extracted cutouts for saving. These can still contain parts of the person if the model misses an edge. You can build a wardrobe from basics without uploading any images.

## Add clothes from video

Choose **Add item → Live or video** on a supported phone. For hands-free capture, tap **Start live scan** and hold the camera steady on one piece. Wait for the check mark before moving to the next item. If two similar pieces look like a repeat, tap **Take photo**. Undo a shot or review up to eight photos. Only the shots you select are sent when you tap **Check photos**.

For a recorded clip, open **Live or video** or **Video import** in a browser and choose a video up to one minute long. Pause on each garment for two seconds while recording. AskCloset picks up to eight stills on your device. You can replace a moment manually. After recognition, correct the crop, rotate a sideways piece or retouch edges before saving.

## Turn a video into a 3D model

Use **Shopping → 3D scan** for a potential purchase or **Add item → 3D scan** for something you own. This feature runs in the web app. Film only where allowed.

1. Hang one unworn piece away from the wall with a plain, contrasting background. Keep the camera level with the middle of the garment. Leave a little space around the sleeves and hem. Keep people out of view.
2. Choose **Guided scan** or **Choose video**. Start in front and make one slow, complete turn in 10–20 seconds. You can walk around a still garment or turn a hanger in front of a stationary phone. The guided scan gives you three seconds to get ready, then 16 seconds for one turn. Aim for the first side at 4 seconds, the back at 8, the other side at 12 and the front at 16. Optional chimes mark the quarter turns. A faint outline helps you line up the last view.
3. Check the front, sides and back. For a recorded video, use **Adjust** to trim or rotate it. **Crop** lets you zoom in and move the frame for the entire turn. **Balance uneven timing** can help after a pause. It keeps both ends of your trim and adjusts the frames in between. Clear the option for even intervals.
4. Choose **Create 3D model**. The app checks the turn on this device. If the front seems to turn right instead of the default left, follow a button or seam and confirm the direction. Use the left and right arrows under the previews to set the direction yourself. The server receives 17 reduced stills for reconstruction. The video stays on your device. If the scan fails, you can adjust the clip or continue with the front photo when available.
5. Expand the model and tap **Compare**. Move the slider to see each captured frame alongside the corresponding angle of the model. You can enlarge the original. The frames are available during review only. Use **Adjust video** or **Review captured views** to check the direction. Cancelling a rebuild returns to your turn. Leaving the settings unchanged lets you go back to the model without sending anything again. Save the piece, check it against your wardrobe or download the GLB. The file remains available to download if the browser cannot render 3D.

**Only have part of a turn?** Before creating a model, tap **Review all 17 frames**. Select a clear view and tap **Send only frame … as a photo**. This sends just the selected still for recognition. Use it to check a find or add a piece to your wardrobe. You can change frames or return to the full turn before saving. When adding a 3D view to an existing garment, the scanner requires a full turn.

For a video you can play outside AskCloset, choose **Save video** in the model view. Your browser renders one full turn from the 3D model. The six-second clip contains only the model against a neutral background. You can preview it before choosing **Download MP4** or **Download WebM**. Video export requires a browser with WebGL 2 and a compatible WebCodecs encoder. On devices that support sharing video files, **Share** opens the system share sheet with just the rendered clip.

A scan estimates the visible shape and surface. It cannot predict size, fit or fabric movement.

### Compare before buying

- Open **View in 3D** on a shopping check. If a personal match is available, **Compare with yours** or **View together** keeps the other piece in view. You can also start from **Similar** or **Pairings**. Turn the scan beside a photo or rotate two scans together. Each piece is scaled separately. **Compare in an outfit** opens the look when the two pieces can be swapped.
- To see the scan beside something in front of you, open one model and tap **Camera view**. Allow the rear camera when prompted. Drag to position the model, then adjust its size and rotation. **Hold view** turns off the camera and keeps a temporary still on screen. Tap **Resume camera** or close the view to discard the still. AskCloset does not upload this feed, track objects or measure the scene.

Try the [digital cardigan video](public/models/cardigan.mp4) or view its [reconstructed model](public/models/cardigan.glb). See [how the models work](vision/MODELS.md) for sources, privacy and limitations.

## Save an outfit image

Use the share icon on **Today**, in a saved or planned outfit, or in an outfit idea from **Shopping**. The preview uses the pieces on screen, including any swaps. When a store find has a visually distinct alternative, switch between **This look** and **Both looks** to ask a friend which they prefer.

Pick a background and check the photos. The card includes only what you see in the preview. It omits personal labels, prices, store links and profile details. Visible text or people in the garment images will still be visible on the card. Reference images and sample wardrobes are labeled.

On the web, **Download PNG** saves a 1080 × 1350 image. **Share** opens the system chooser where supported. The Expo app uses native image sharing or **Save to Files** when a folder picker is available. Opening a preview never posts an image or changes the closet.

## Try it

- Open **Shopping**. On the example cardigan, try **The red**, **The buttons** and **Both**. Compare the item in store with a piece from the sample closet in the same outfit. Swipe across the outfits or use the arrows to change occasions. Tap either outfit for a closer look. When other pieces fit the look, **Swap pieces** keeps the store item or its alternative in place while you try different clothes. Tap **Done** to keep your changes in the preview. The original recommendation stays the same.
- Tap the verdict or the grid by the occasion controls. **How it compares** shows the outfits that include shoes, which ones you could wear with an alternative and where AskCloset couldn't find a swap. Open any row and try another matching piece. Save the owned version to **Saved → Outfits** or tap the calendar to plan it.
- Use **Take a photo** or **Upload photo** to check a find. On the web, you can also drop a photo or paste a screenshot directly into **Shopping**. When the photo contains a worn outfit or several pieces on a plain surface, select the garment to check. Tap **Other pieces** to switch without taking a second photo. Tap the thumbnail for the original, the cutout and the estimated details. The pencil lets you correct labels and confirm a button front. Your own photos are checked against your personal wardrobe by default. You can choose the sample wardrobe to explore the feature. Tap the wardrobe label to switch back.
- Tap **Similar** to compare pieces you own, **Pairings** to see what goes with the find or **Looks** to see complete outfits and possible swaps. A dash means you have no comparable pieces in that category. Only the selected cutout goes into the wishlist when you save a find from a group.
- Check a second photo to see **Compare photos**. You can compare two finds side by side before saving either. Enter optional prices in euros, open the outfit ideas or tap a count to see similar pieces. If the wardrobe is too small, **Pick basics to compare** lets you add clothes and returns to the same comparison. Tap a thumbnail to switch back to another photo, with its edited details and price.
- The row holds up to four checks during this session. A fifth photo replaces the oldest check other than the one you're viewing. Save favorites to your wishlist before refreshing or closing the app. **Clear recent photos** leaves your wishlist, shopping history and wardrobe intact.
- If the automatic selection misses an item, tap **Crop another piece** or the crop icon. Drag the corners around one garment and tap **Reanalyze crop**. Arrow and size controls are also available. Check the suggested details before confirming. You can retry from the original until you save the photo. The initial full photo goes to the app server for analysis before cropping, so remove private information from a screenshot first.
- On Android, add AskCloset to the home screen to share a photo, screenshot or product link to it from a store's app. The photo stays on the phone (`public/sw.js`) until AskCloset opens and checks it. The worker does nothing else.
- For online shopping, use the link icon, paste a retailer URL and select a screenshot of the exact item and color. The screenshot supplies the image. AskCloset does not fetch the retailer page.
- You can also paste a whole message with one link, such as the text a store's app shares. Its words help when the link says little.
- A price in a typed list, such as “blue jeans €40”, is kept with the piece.
- A link, description, typed list or wardrobe search can use the common words for clothes, colors and fabrics in English, Lithuanian, German, French, Spanish, Italian or Polish. Add words in `src/foreignWords.ts`.
- Open the store version of an outfit and choose **Save find and outfit**. Your choice of details and exact combination stay with the wishlist entry. Use **Check again** to revisit it. Opening a wishlist item checks your current wardrobe, including laundry. If the recommendation has changed, you can also see the original verdict.
- On a new check, tap **Compare with wishlist** to see how this item compares with a saved find. The current photo can stay unsaved. **Back to my check** returns you to the same photo and choices.
- With at least two items in **Saved → Shopping → Wishlist**, tap **Compare finds**. Pick two if you have more. Look at their prices, similar pieces and outfits together. Open a photo of a look to see the pieces. If the wardrobe has too few comparisons, the app explains what would help.
- Use **Wishlist** or **Skip** to save a find with an optional price in euros and a product link. Open **Saved → Shopping** to change your decision, check again against your latest wardrobe, rate the advice or remove an entry. The total counts the prices you entered for skipped items. Moving one back to the wishlist or adding it to the wardrobe removes that amount from the total.
- When you buy an item, choose **Add to wardrobe** on its check. This records the purchase and adds the garment to your closet. If you saved a specific outfit with the find and its pieces are still available, that outfit appears in **Saved → Outfits**. All transactions take place outside the app.
- Open **Today** for daily suggestions. Until you set the weather, outfits suit a typical day for the month. Tap **Set weather** to enter a city for current conditions or specify your own. The city setting refreshes on launch after an hour.
- Change **Occasion** or **Style**, browse with the arrows and tap **New look** for more suggestions. Under **Choose pieces to keep**, tap one or several pieces to keep them in the next suggestions, even when changing occasion, style or weather. Tap a selected piece again to unlock it. These choices last for the current session. Tap the piece count to swap garments. Hearts save looks, thumbs change future rankings and the calendar button schedules a look.
- Open **Wardrobe** to search by name, fabric, category, color or style. Combine keywords with a category and narrow the results by color, style or laundry status. Sort alphabetically or bring the newest pieces to the top. Tap an item for **Style this item**, editing, laundry or removal. After you add personal pieces, both **Wardrobe** and **Today** default to personal items. Choose **Samples** and style a sample item to explore the demo separately.
- Tap the item count in **Wardrobe** for an overview by type and color, with what you paid, your best value per wear and the pieces you haven't worn for 30 days. **Much alike** puts pieces of the same type and color side by side, with how often you wear each. **Add prices** there lists the clothes without one, so you can enter several at once. **Put away** leaves seasonal clothes out of new outfits without deleting them. In winter and summer it points out what looks out of season. The **Laundry** sheet lists pieces you have planned soon first when you mark clothes clean, and pieces you wore this week first when you send some to wash.
- Tap the profile icon to enter an optional name, your preferred style and the sizes you wear. Your size appears beside an item when you check it. A size or note you keep with a piece appears when a find looks similar to it. **Download as a spreadsheet** saves your clothes with prices and wear as a CSV file. **Clear sample wardrobe** removes only samples and looks that depend on them.

### Outfits, planner and wear history

- Choose **Create an outfit** in **Saved**, or **Create an outfit with this** on a piece, to put a look together yourself. Open any outfit to add or remove pieces, swap one or give it a name. The name follows the outfit into the planner and the wear history. When you pick from one category or swap a piece, the best matches come first. The filter **Good for today** in **Saved** shows outfits that are ready to wear and suit the weather. **Today** brings back a few of them that you haven't worn in the last days.
- **Planner** suggests an outfit for each day and keeps the ones you add. **Pick an outfit** also lets you choose one you saved. Move a planned outfit to another day, add a note such as “Dinner at 7”, or see the next days under **Coming up**. A day that has passed shows what you wore, or lets you log it. From 5 PM, **Today** also shows the outfit planned for tomorrow.
- **Clear planned days** under **Coming up** cancels a whole trip at once.
- **Plan my week** fills up to 14 days at once for your occasions and forecast. For a trip, change the weather to what you expect there, from cold to hot. Days in another season are styled for its usual weather. Its packing list takes extras such as a charger and can be shared as text.
- Tap **Wear today** or log an earlier day to build a history in **Saved → Worn**. **Log a day** there adds any day that has passed. It shows what you wear most, what has rested for 30 days and the cost per wear of priced pieces. The next day, **Today** asks whether you wore what was planned, or what you wore if you usually log it.
- If you log what you wear, **Today** brings up a purchase that is still unworn after five days to four weeks, while the store may still take it back.
- Choose **I returned it** on a purchase to take it out of the wardrobe and the month's spending. It stays in the shopping history. With three or more purchases in the wardrobe, the history also says how many of them you have worn.
- With four or more finds on the wishlist, sort them by **Best match** to see which would add the most to your wardrobe today, or by price.
- Set a monthly clothes budget in the profile to see what is left of it on **Shopping**, and what a price would leave while you check an item.
- **Saved → Shopping** adds up the prices on your wishlist and shares it as text. Choose **I bought it** on a find to move it into your wardrobe. A long history can show only what you bought or skipped, and a purchase opens in the wardrobe.

## Run locally

Tested with Node 24, Python 3.12 and .NET 10 on Linux, and with Python 3.14 on Windows 11. Use a standard non-root user for embedded PostgreSQL. On Windows replace `.venv/bin/python` with `.venv\Scripts\python.exe` in every command below.

```sh
npm ci
python3 -m venv .venv
.venv/bin/python -m pip install -r vision/requirements.txt
.venv/bin/python vision/setup.py
npm run build
npm start
```

Open [the local app](http://localhost:3000). Setup downloads about 294 MiB of checksummed model files and prepares text embeddings. Run setup again if you change the vocabulary in `vision/predict.py`. The start script rebuilds the web app or API when a source file is newer than its build. `npm run dev` always rebuilds both. Only this computer can connect. Set `FORMA_HOST=0.0.0.0` to open the app from a phone on a network you trust.

For local sign-in run `npm run dev:clerk` after configuring [Clerk environments](CLERK.md). Leave all three Clerk variables unset for the original private device demo.

For native development keep the API running. Set `EXPO_PUBLIC_API_URL` to its base URL reachable from the device, with no trailing slash, and run `npm run native`. Use HTTPS for physical devices. Camera capture depends on browser and OS support. Desktop browsers normally show a file chooser. A production mobile release also needs signing, store configuration and device testing.

## Brand and compatibility

The app name is **AskCloset**. The hanger doubles as a speech bubble. The outlined wordmark in `assets/brand/logo.json` uses Lora SemiBold Italic for “Ask” and Lora SemiBold for “Closet”. The interface uses Lora for headings and DM Sans for text and controls. The app icons live in `assets/brand/` and browser icons in `public/`.

The original installation IDs, device storage keys, deep link alias, database settings and photo container remain in place. With the web pilot enabled, sign in on the original browser and choose whether to move the wardrobe and photos. The native pilot is local demo only. The primary deep link scheme is `askcloset://`. The browser key is scoped to the current site. Moving to a new domain would require a separate transfer mechanism for existing users.

The web app accepts a URL-encoded product link in `?url=` or in shared text via `?text=`. The manifest registers a share target in supporting browsers when installed. Native builds accept `askcloset://check?url=` followed by an encoded web URL. Pasting works independently of share support. A store URL can include private query parameters, so check the link before saving it.

## Implementation and data

- Shopping photos go to the app server for analysis. Up to four recent checks, including crops and unsaved prices, stay in memory across tab changes. Refreshing or restarting clears the session. A paste uses only image files included in that gesture. Saving a wishlist item, logging a skip or recording a purchase stores the photo and its visual features. Rechecking an entry reuses the saved photo. Removing a purchase record keeps the garment in your wardrobe. Removing that garment from the wardrobe also removes its associated purchase record.
- `src/purchase.ts` compares garment shape, color distribution and labels. Earlier wardrobe entries retain support for CLIP image features. Older items without features use their labels. A match suggests an alternative. It cannot confirm the exact product, fit or quality. A separate ranking considers garment roles, colors, style, saves and feedback. Pieces in the laundry count for similarity and are excluded from outfits.
- Every shopping outfit uses the item being considered and pieces from the selected wardrobe. The main verdict describes how many complete outfits one alternative can cover. The breakdown checks each outfit against every comparable piece and counts it once if any substitution works. Partial ideas are listed separately. Changing only a bag or accessory or uploading the same photo again does not increase the count. **No swap** means no compatible substitute was found among the available pieces in the selected wardrobe.
- The four verdicts use provisional rules. For example, **Great addition** requires a comparison in the same category, no close alternative and at least two complete looks with different core garments. A different pair of shoes on the same outfit is insufficient for this verdict. A very close visual match can flag a potential duplicate even in a small wardrobe. The wishlist comparison prioritizes complete looks with no available substitute. Price can break a tie when both prices are entered and verdicts are comparable. These rules still need validation with shoppers.
- `src/references.ts` contains visual features for the samples. Regenerate it with `.venv/bin/python vision/index_catalog.py` after changing the reference images or vision model.
- The React Native client uses Expo SDK 54. `src/dailyRanking.ts` uses bounded beam search to find compatible combinations within the active wardrobe. It respects selected pieces and laundry, scores weather, occasion, color, style, saves and votes, then limits repetition across suggestions. `src/styleNotes.ts` generates styling tips from the actual pieces. The local ranking works without a paid AI key. Very small wardrobes may only yield a partial look. Treat the weather input as styling guidance.
- The ASP.NET Core API in `server/` starts up to two local processes running `vision/worker.py`. Each handles one photo at a time and reuses the loaded recognition models for later photos. The first call loads the models. An interrupted or failed process is replaced before the next request. U²-NetP isolates the foreground, CLIP checks scene context, FashionSigLIP suggests tags and DINOv2 contributes local and global features for matching. No clothing photo is sent to an external AI service. Confirm the material before using it for shopping advice. See [model credits and limits](vision/MODELS.md). The sample clothing cutouts were generated for this demo. The [example avatar](https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=160&h=160&fit=crop&crop=faces) is from Unsplash.
- With `mode: "outfit"`, `POST /api/scan` uses `vision/worn.py` and a [quantized SCHP clothing parser](https://huggingface.co/pirocheto/schp-atr-18) via ONNX Runtime. `vision/person.py` checks that the photo shows a person before body pixels count. It labels visible clothing, removes predicted face, hair and skin pixels, and groups shoes. The worker retries narrow subjects at higher effective resolution. It returns up to six PNG cutouts and their coordinates. Both models allow commercial use. See [MODELS.md](vision/MODELS.md) for the licenses and one open question about training data.
- With `mode: "auto"`, `POST /api/analyze` detects worn clothing and well-separated flat lays or uses the single-product path. The default single-item route remains available for manual cropping. A detected person with no identifiable clothes returns an empty selection so the user can retry or crop a garment.
- By default `POST /api/scan` runs `vision/scan.py` on a single group photo. It estimates lighting from frame edges, isolates neighboring garments and groups matching shoes. Up to six distinct regions go through the garment classifier with shared model sessions. Each result includes crop coordinates for manual correction. The client keeps unsaved crops in memory. An unclear garment can be labeled manually.
- Metadata is kept in device storage and PostgreSQL. The server stores selected photos and saved 3D models in PostgreSQL by default. The private device demo uses a random per-installation token. **Clearing site data before transfer loses the device key**. The optional Clerk web pilot uses a separate account per verified issuer and subject. A signed-out pilot visitor has a local demo with no private photos or cloud sync. Keep development instances private. Before public launch plan production authentication and retention.
- Pending metadata edits are saved locally. The browser retries them after a few seconds, then less often, and on reconnect. They are also retried on the next launch and on return to the native app. Each account save carries a revision chosen by the client (`src/revisions.ts`), so a save whose reply got lost is not mistaken for a change on another device. The warning banner also offers a manual retry. If local storage is unavailable or full, keep the app open and resolve that error first. The server still needs to be reachable for photo analysis, uploads and retrieving photos. If a local or guest wardrobe changes in two browser tabs, choose **Review changes**. You can combine compatible edits or choose which value to keep for a conflicting setting. Keep the tab open while you review. Choosing the other version discards your unsaved edits after confirmation. Signed-in wardrobes work differently. The app picks up changes from your other devices when you return to it, and combines edits made on two devices at once (`src/mergeWardrobes.ts`). It asks you to choose only if both changed the same piece, outfit or day in different ways.
- Each account can keep 1,000 photos and models or 1 GB, whichever comes first. A full account can still use everything it has saved. The API also limits how often one account can analyze photos, upload, scan in 3D or ask for AI suggestions, and runs one photo analysis or 3D scan at a time per account. Excess requests get HTTP 429. The app waits and retries by itself when `Retry-After` names a few seconds. The counters are in memory, so each server instance keeps its own. The values are in `server/RequestLimits.cs`.
- With sign-in enabled, **Profile → Delete account** permanently removes the wardrobe, photos, models and transfer record of that account from the server, clears this browser and closes the sign-in. If photo storage is unavailable, the app reports it and a retry finishes the job. Database backups are not changed.
- Pages and API responses carry a content security policy that allows scripts only from the site itself and, with sign-in enabled, from Clerk. See `server/SecurityHeaders.cs` before adding a third-party script, frame or API.
- City lookups send the city to [Open-Meteo](https://open-meteo.com/) for geocoding and current conditions. Manual weather works without a weather service.

## Configuration

| Variable                        | Purpose                                                                                                                                                                                                                                                                                    |
| ------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| PORT                            | HTTP port, default 3000                                                                                                                                                                                                                                                                    |
| FORMA_HOST                      | Address for `npm start`, default 127.0.0.1. Not used with `npm run dev:clerk` or in the container.                                                                                                                                                                                         |
| FORMA_MEDIA_FILES               | Photos and models one account can keep, default 1000.                                                                                                                                                                                                                                      |
| FORMA_MEDIA_MB                  | Megabytes of photos and models one account can keep, default 1024.                                                                                                                                                                                                                         |
| CLERK_ENVIRONMENT               | `development`, `test` or `production`. See [Clerk environments](CLERK.md).                                                                                                                                                                                                                 |
| CLERK_PUBLISHABLE_KEY           | AskCloset publishable key for the selected environment.                                                                                                                                                                                                                                    |
| CLERK_ALLOWED_ORIGINS           | One exact origin for the current environment. Use a separate local database and origin for tests.                                                                                                                                                                                          |
| FORMA_DB                        | Optional Npgsql connection string. Otherwise a private PostgreSQL cluster starts in data/pg on loopback, using PGPORT or 55321.                                                                                                                                                            |
| FORMA_PYTHON                    | Override the interpreter from `.venv`.                                                                                                                                                                                                                                                     |
| AZURE_STORAGE_CONNECTION_STRING | Optional Azure Blob storage for new images in the private forma-photos container. Retain the connection to read them.                                                                                                                                                                      |
| OPENAI_API_KEY                  | Optional server-only key. On generation, send garment category, color, material, style, occasion and weather to OpenAI to choose a candidate and write a tip. Photos, item names, profile and city are omitted. Without a key, or if the provider fails, local recommendations still work. |
| FORMA_STYLIST_MODEL             | Optional model override. Defaults to gpt-4.1-mini.                                                                                                                                                                                                                                         |

## Checks

```sh
npm run verify
```

This checks types, formatting, unit tests, the API with a temporary PostgreSQL cluster and the photo worker. It takes about a minute, mostly for the photo worker, and does not touch a running app or its data. Name a check to run only that one, for example `npm run verify server`. The choices are `types`, `format`, `unit`, `server` and `vision`.

`npm install` also sets up a Git hook that runs these checks before every push. The Railway build repeats the type and unit tests and stops the deployment if one fails.

Export the native bundles after changing dependencies or native code:

```sh
npx expo export --platform ios --platform android --output-dir /tmp/askcloset-native
```

For browser tests run the app first and install Playwright with `.venv/bin/python -m pip install -r tests/requirements.txt`. Set `CHROMIUM` to the browser executable if it differs from /usr/bin/chromium. Tests exercise isolated desktop and mobile-width browser profiles. The camera test supplies a file to the capture input. Physical camera tests are separate.

```sh
python3 scripts/check_browser.py
```

## Offline product tour

[Download the tour](marketing/deliverables/AskCloset-Tour.html?raw=true) · [Watch the 24-second demo](marketing/deliverables/AskCloset-shopping.mp4?raw=true) · [Browse the campaign kit and product review](marketing/deliverables/)

To build the seven-screen walkthrough from a running local app, install Playwright for Python and Chromium. Start the app with its local vision models, then run the following command from the repository root.

```sh
python3 marketing/tour.py /tmp/askcloset-tour --origin http://127.0.0.1:3000 --output /tmp/AskCloset-Tour.html
```

The capture opens an isolated browser, enters a five-piece wardrobe, checks the sample cardigan with the local photo analyzer and opens the outfit comparison. Wardrobe writes use a temporary in-memory test store. The resulting HTML includes the actual screens, wordmark and fonts. Open it offline, switch chapters or use the arrow keys, and select any screen to enlarge it. To change only the tour copy, edit `marketing/tour.html` and rerun the command without `--origin` to reuse the captured screens.

See [campaign materials](marketing/README.md) for the portrait film, social posts, captions and downloadable outfit cards.
