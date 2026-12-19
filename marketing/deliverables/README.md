# AskCloset product review

**Before you buy it, ask your closet.**

[Download the seven-screen tour](AskCloset-Tour.html?raw=true) · [Watch the shopping film](AskCloset-shopping.mp4?raw=true) · [Download the campaign kit](AskCloset-Campaign.zip?raw=true)

Open the downloaded tour in a browser. The screenshots follow a five-piece wardrobe from list entry to an in-store decision. The app processed the sample cardigan locally during capture, using an isolated test wardrobe.

The campaign kit includes the 24-second film, brand kit, social artwork, captions, outfit cards and editable materials. Extract the ZIP and open `AskCloset/index.html`. See [the campaign instructions](../README.md) to edit the materials or [the app setup guide](../../README.md) to run the same example locally.

## Try the shopping decision

1. Open **Wardrobe → Add a list**. Type “red sweater, blue jeans, white sneakers, black handbag and black sunglasses”. Review the illustrations and add all five. A basic can be replaced with a photo later.
2. Open **Shopping** and choose [the sample cardigan](../../public/about/in-the-shop.webp). The local demo finds one similar knit, four pairings and one complete outfit. An existing account with other garments can give different results.
3. Open the everyday outfit. Switch between **New piece** and **Owned alternative**. The sweater gives the same color. The cardigan can also be worn open.
4. Save the owned look, plan it for another day or preview the comparison card. A card leaves out profile information, prices and store links. Anything visible in the photos stays visible in the export.

## Product changes

| Area | What changed |
| --- | --- |
| Starting a wardrobe | Enter up to 30 pieces at a time. Review uncertain items and possible duplicates before saving. Parsing is local. Links are read for garment clues without visiting the retailer. |
| Photos and video | Separate pieces in a flat lay or outfit, retouch stray edges, correct rotation, retry individual photos, review video stills and adjust a 3D turn. The web app can export a six-second spin. |
| Shopping | See the decision, similar items, pairings and outfit ideas together. Compare a store find with a piece at home. Try prices and estimated cost per wear before saving a decision. |
| Daily wear | Outfit ranking accounts for occasion, style, weather, wear history and feedback. Keep chosen garments, replace unavailable pieces, plan outfits and track packing separately from the weekly calendar. |
| Everyday controls | Improved touch spacing, landscape forms, dropdown alignment, keyboard focus, large text, calendar navigation and Undo. The first Escape dismisses an open picker. A subsequent Escape protects unsaved form edits. |
| Recovery | Review competing edits from two browser tabs. Combine compatible additions, choose a conflicting setting and recheck when the other tab changes. Retry interrupted saves and clean up confirmed but unused uploads. |

## Checks and measurements

- Production builds passed for Expo web, Android and iOS, along with TypeScript and the .NET 10 API. The native bundles are unsigned.
- 356 Node tests and 43 Python tests passed. Local PostgreSQL and API checks covered signed sessions, account isolation, stale saves, transfer, private media access and cleanup.
- All 53 browser suites passed across runs. The full browser pass covered 50 scenarios. One outdated batch selector was corrected and passed on rerun. Three additional suites cover local list entry, dropdown behavior and multi-tab editing. The full pass and focused follow-up runs used separate local builds. Ten suites ran again on the final export, including the list, dropdowns, separate tabs, shopping decisions, price entry, profile, weather, basics, store photos and multi-item imports.
- On 23 catalog-based test images, previews transferred 440,062 bytes versus 4,423,226 bytes for originals. At a simulated 4 Mbit/s and 80 ms latency, all 23 decoded in 1.13 seconds versus 9.08 seconds. These timings cover image loading only.
- In a 1,200-item test wardrobe, median browser processing time for the final nine expansions fell from 305 ms to 46 ms.
- All 168 outfit scenarios returned complete looks. Incompatible pairings of gym bottoms and formal garments fell from 32 to zero in that set, with fewer total suggestions.

## Limits before a public launch

- Browser checks, native builds and 108 simulated keyboard layouts passed. Physical iPhone and Android camera, sharing, keyboard and accessibility behavior still need a device pass. Authentication and storage failure tests used local or simulated services.
- Strong color casts, tilted garments and overlapping clothing can still mislead recognition. Keep the edit and crop options available. A broader color correction caused new errors on light-blue and beige items, so it was left out. A 3D scan estimates visible shape. It cannot determine size or fit.
- If the thumbnail worker is busy or unavailable, the original private image may load instead. A heavily loaded integration run triggered this fallback. The isolated rerun passed the reduced-size and ownership assertions.
- Browsers without Web Locks have weaker cross-tab guarantees. An upload interrupted before the server acknowledges its ID can require server-side cleanup.
- Campaign scenes include AI-generated illustrations. App captures use sample data. The silent film shortens the analysis wait.
