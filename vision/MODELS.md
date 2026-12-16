# How AskCloset reads clothing photos

The photo worker runs ONNX models on the app server. It processes one request at a time per worker. Requests can contain sensitive photos. Model weights and vocabulary tables stay in memory across requests. The worker does not keep a library of user photos.

## From a photo to a garment

1. The automatic path checks for a person, including in transparent uploads. [SegFormer B2 Clothes](https://huggingface.co/Xenova/segformer_b2_clothes) assigns pixels to visible clothing, body and background classes. A second pass can improve results for distant people. Body classes are masked, but a segmentation error can still leave parts of a person visible. Review every crop.
2. [U²-NetP](https://github.com/danielgatis/rembg/releases/tag/v0.0.0) estimates foreground for product photos. A local edge adjustment aligns the mask to the original image. Multi-item import also uses the light and color of the surface around each piece.
3. [CLIP ViT-B/32](https://huggingface.co/Xenova/clip-vit-base-patch32) checks the scene and can reject unrelated images. The garment-specific encoder [Marqo-FashionSigLIP](https://huggingface.co/Marqo/marqo-fashionSigLIP) suggests garment type, print, color, style and fabric. Foreground color and lighting help break ties. Fabric remains an estimate until the user confirms it. A photo alone cannot establish fiber content.
4. [DINOv2 Small](https://huggingface.co/Xenova/dinov2-small) describes overall shape and local features. Foreground-weighted pooling gives less influence to padding and gaps in the garment. A separate classifier can suggest a rotation for a high-confidence sideways or inverted item. Rotation requires a tap.
5. Two recent scans with compatible signatures can be compared from the front and back. A close visual match cannot establish product identity, dimensions, fit or condition.

## Matching data and attribution

The files below contain model parameters. No training photos are included.

- `fashion_labels.npz` contains compressed text prototypes from Marqo-FashionSigLIP. These use averages across prompt variants with a small correction from broader garment types. The app uses the quantized image encoder at runtime. The encoder revision and download digest are in [setup.py](setup.py).
- `appearance.npz` contains a projection and an orientation classifier trained for AskCloset. Source data is the [Second-Hand Fashion Dataset v3](https://doi.org/10.5281/zenodo.13788681), 2024, Farrukh Nauman, RISE Research Institutes of Sweden AB, Wargön Innovation AB and Myrorna AB. The images and attributes came through the [ETNF repack by K. S. Ernest (iFire) Lee](https://huggingface.co/datasets/chibifire/zenodo-second-hand-fashion-v3/tree/1975649e0a779890a74018a995a8fb0732249caf). The source is licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). AskCloset rotated and isolated images, computed features, generated lighting and framing variations, and learned new weights. The original authors have no role in the recommendations.
- The projection was fitted on 1,902 garments with front, rear and simulated camera views. Each input concatenates normalized DINOv2 global and foreground patch features with a normalized FashionSigLIP image embedding. Within-garment differences estimate a regularized covariance, with weights of 0.36 for rear views and 0.64 for simulated views. The leading 128 directions of the whitened garment means are quantized to signed bytes with per-column scales. The classifier uses global and pooled DINOv2 features and CLIP features from four rotations. Development and final evaluation garments were excluded from fitting.
- A version 1 signature is 128 signed values and nine RGB percentiles, encoded as Base64 with a version prefix. The client combines shape similarity with palette similarity. These descriptors are private wardrobe metadata. Existing items can still use their CLIP vectors or owner-supplied labels. A scan adds view-specific descriptors to the model record on the piece. Removing the 3D view clears these additional descriptors.
- Marqo-FashionSigLIP and the underlying Meta DINOv2 models are published under [Apache 2.0](Apache-2.0.txt). The [upstream clothing parser](https://huggingface.co/mattmdjaga/segformer_b2_clothes) lists its license as `other`. Confirm rights to that model and its training data before commercial use.

## Video and 3D

Wardrobe videos are decoded on the device. The live scanner also works locally, comparing small thumbnails for motion, contrast, focus, texture and shape. A stable view can trigger a photo. You can undo a shot, take one manually or exclude it in review. Neither live scanner requests audio. Only selected stills go to the server when you ask for a photo check.

The guided 3D camera checks 64 × 64 previews before recording. Lighting or framing hints appear only after three consistent readings. During the turn, the camera takes one sample per second. A single reusable canvas holds an early view about 150 milliseconds before each cue after the first. If the browser runs late, the sampler takes the closer view when it falls within 200 milliseconds of the cue. Only the chosen frame is encoded. The camera stops on interruption or a missed step.

For video files the browser waits for a decoded image when seeking, with a bounded fallback if the browser cannot signal frame presentation. One crop applies to the whole turn. A local check of the selected frames can flag repeated views, pauses or a missing return to the front before reconstruction.

The direction hint compares interior fabric details in 72 × 72 grayscale thumbnails. It checks that the garment narrows in profile, the ending matches the beginning and the motion agrees across both halves. It can ask for confirmation if the front appears to move right. It never overrides a manual choice. Plain fabric or busy backdrops may give too little evidence for a hint. The server also compensates for shifts in exposure and white balance when checking for repeated views.

A 3D scan uses 17 downsized views of one full turn, including a closing view for validation. The app reconstructs a textured visual hull from the silhouettes and estimates camera poses. It discards the closing view before meshing. A steady orbit can be tilted slightly. Matching silhouette extents across pairs of views estimates the camera's elevation when the evidence is clear. For a moving camera, registration also refines shift, scale, roll and rotation. For wide, outstretched sleeves, a nearby camera can make one cuff look much larger. On level turns the scanner can correct this perspective in the outline and fabric together. It only keeps the correction if views from opposite sides agree more closely. The estimated elevation is used for both carving and texture projection. Thin details that appear in silhouette are preserved while removing stray strands hidden inside the reconstruction. Simplification merges edges in flat areas while checking texture seams, local curvature and connectivity. The downloadable GLB embeds its texture and uses relative units. No original video, audio or source frame sequence is stored with the model.

The server compares background estimates with neural masks at the front, back and both sides. A flat backdrop can use simple color distance. For a plain wall with uneven lighting, the server estimates a smooth color gradient and checks the result against all four reference silhouettes. The lighting and garment colors must remain consistent across each quarter-turn. Uncertain sections use the neural model for individual frames. These estimates are discarded after each scan.

Use a stationary camera with a slowly turning hanger, or a stationary garment with the camera moving around it. Keep the garment away from walls. Flapping sleeves, reflective or transparent fabric, loose straps, incomplete turns, deep folds and occlusion can cause gaps or distortions. The result is suitable for visual inspection. It cannot predict how the garment will drape on a particular body.

If both sides indicate the same garment category, the scanner uses the front and rear type scores with weights of 70% and 30%. A new type must fall within 0.015 of the first choice in the original front scores and belong to the same category. The rear cannot overrule front-specific labels such as cardigans or replace a specific jacket type with a generic jacket. A close second choice supported by one view can appear as an alternative during review. The photo, color, material estimate and style still come from the front.

During review the browser can compare each capture with the model at its estimated angle. This comparison is temporary. Shopping comparisons can also show an existing wardrobe photo beside a single scan. Neither view establishes a common physical scale. Camera view uses a screen overlay. **Hold view** releases the camera and displays one still in memory until you resume or leave the view.

The optional spin export renders 144 views at 720 × 720 with Three.js, then encodes them on the device using WebCodecs and [Mediabunny](https://github.com/Vanilagy/mediabunny) (MPL-2.0). The clip uses 24 frames per second. It contains no audio or camera footage. The MP4 or WebM stays local unless you choose to share it. The system share sheet receives one file named `AskCloset-360.mp4` or `AskCloset-360.webm`. The app attaches no name, wardrobe details or link.

The included [sample clip](../public/models/cardigan.mp4) shows a digital garment. Its [3D model](../public/models/cardigan.glb) is a reconstruction from that clip.

## Turn timing

The optional **Balance uneven timing** control runs in the browser. AskCloset reads 49 small thumbnails inside the trim, then estimates image motion with a local least-squares displacement model and measures the remaining changes in texture and contrast. A small regressor estimates a relative turn rate for each interval. The app integrates those rates to select 15 intermediate frames between the chosen start and end. Small deviations leave the timestamps alone. This is an estimate of pacing. It cannot detect or recover every missing view.

`src/turnWeights.ts` contains the parameters for this regressor. Training used simulated turns of the AskCloset cardigan and six garment models from [Objaverse](https://huggingface.co/datasets/allenai/objaverse) licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).

- **Shirt** by [MoralesRandy](https://sketchfab.com/MoralesRandy) · [original model](https://sketchfab.com/3d-models/shirt-7358c2a670844a9ba6b00368cbd54811)
- **Stretchy Jeans (Free)** by [wolfgar74](https://sketchfab.com/wolfgar74) · [original model](https://sketchfab.com/3d-models/stretchy-jeans-free-a46804faa54a4513a470592ec9d8e24e)
- **Free model--bow knot dress** by [Chloe-Li-3D](https://sketchfab.com/Chloe-Li-3D) · [original model](https://sketchfab.com/3d-models/free-model-bow-knot-dress-433a681e7c2940309ca743c663037e44)
- **Dress-plain2** by [James.Lim](https://sketchfab.com/James.Lim) · [original model](https://sketchfab.com/3d-models/dress-plain2-874d6caf332f4afd9d9d30b43dde2de0)
- **hoodie** by [pokoponmaru](https://sketchfab.com/pokoponmaru) · [original model](https://sketchfab.com/3d-models/hoodie-5ffe31a324a6452c8c4ada71daa12da9)
- **Dress (Modern T- Shirt ;) ) Green Woman** by [samsikua](https://sketchfab.com/samsikua) · [original model](https://sketchfab.com/3d-models/dress-modern-t-shirt-green-woman-a6beafb75da24c7aa36c4cd95da7fd4a)

For training, we centered and scaled the scenes, removed a detached neck band, and applied procedural materials to untextured garments. We rendered camera orbits under varied lighting, simulated irregular pacing, pauses, camera movement and background changes, and extracted numerical motion features. The weights contain no source images or meshes. The artists retain their rights and do not endorse AskCloset.
