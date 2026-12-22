"""Extract a garment and recognize it locally using CLIP and FashionSigLIP."""
import base64, json, sys, io
from pathlib import Path
from functools import lru_cache
import numpy as np
import onnxruntime as rt
from PIL import Image, ImageChops, ImageFilter, ImageOps

from appearance import appearance

ROOT = Path(__file__).parent / 'models'
Image.MAX_IMAGE_PIXELS = 18_000_000
TYPES = {
    'Tops': 'T-shirt|tank top|button-down shirt|polo shirt|sweater|cardigan|hoodie|blouse|crop top|sweatshirt',
    'Outerwear': 'denim jacket|bomber jacket|jacket|trench coat|puffer jacket|winter coat|blazer',
    'Bottoms': 'jeans|trousers|shorts|leggings|skirt|sweatpants',
    'Dresses': 'dress|jumpsuit',
    'Shoes': 'sneakers|heels|boots|loafers|sandals|ballet flats',
    'Bags': 'handbag|tote bag|backpack',
    'Accessories': 'sunglasses|watch|hat|earrings|necklace|scarf|baseball cap|belt'
}
kind = {label: cat for cat, labels in TYPES.items() for label in labels.split('|')}
CLOTHING = ('Tops', 'Outerwear', 'Bottoms', 'Dresses')
SUGGESTION_MARGIN = .022
# A second set of text cues disambiguates similar shapes without adding
# new categories to the wardrobe or loading another model.
outerwear = {
    'bomber jacket': 'leather bomber jacket',
    'puffer jacket': 'quilted padded jacket',
    'blazer': 'suit jacket',
    'trench coat': 'full length belted raincoat',
    'jacket': 'military field jacket',
    'denim jacket': 'blue jean jacket',
    'winter coat': 'long overcoat',
}
styles = ['Casual','Classic','Minimal','Sporty','Elegant','Streetwear']
fabrics = ['Cotton','Denim','Wool','Linen','Leather','Suede','Silk','Synthetic','Metal']
# Give the model a way to decline a prediction instead of always choosing
# the nearest wearable label for a receipt, a profile photo or a wall.
backgrounds = [
    'a blank image', 'a receipt or clothing label', 'a close up of a face',
    'a landscape', 'a car', 'an office', 'an animal', 'a meal', 'a furniture store',
    'a single color', 'a computer or a phone', 'a screenshot full of text',
    'a wall or a floor', 'a logo or icon',
]
palette = {
    'Black': (27,25,26), 'Charcoal': (68,65,66), 'Gray': (146,144,141),
    'White': (240,240,240), 'Cream': (237,227,207),'Beige':(199,172,140),
    'Brown': (104,63,38),'Tan':(153,101,53),'Burgundy':(104,24,39),
    'Red':(194,28,40),'Pink':(232,149,170),'Orange':(222,107,43),
    'Yellow': (230,191,63),'Gold':(187,143,54),'Olive':(118,116,76),
    'Green':(43,99,66),'Mint':(152,192,168),'Navy':(34,44,69),
    'Blue':(73,116,164),'Light blue':(159,185,216),'Purple':(102,58,139),'Lavender':(184,161,205)
}

# Only model weights and vocabularies persist between requests, never photos or results.
@lru_cache(maxsize=6)
def session(file):
    opt = rt.SessionOptions()
    # Each worker processes one image at a time. Avoid thread contention on
    # single-core instances and release segmentation scratch space after use.
    opt.intra_op_num_threads = 1
    if file in ('u2netp.onnx', 'clothes.onnx', 'person.onnx'):
        opt.enable_cpu_mem_arena = False
    return rt.InferenceSession(str(ROOT/file), opt, providers=['CPUExecutionProvider'])


def unit(vec):
    return vec / np.maximum(1e-8, np.linalg.norm(vec,axis=-1,keepdims=True))

def encode_labels():
    from tokenizers import Tokenizer
    tok = Tokenizer.from_file(str(ROOT/'tokenizer.json'))
    tok.enable_padding(pad_id=0)
    model = session('text.onnx')
    def embed(texts):
        ids = np.asarray([t.ids for t in tok.encode_batch(texts)],dtype='int64')
        return unit(model.run(None,{'input_ids':ids})[0])
    def group(labels, prompts):
        return unit(np.mean([embed([p.format(x) for x in labels]) for p in prompts],axis=0))
    # Keep the existing vocabulary available to live workers during setup.
    temp = ROOT/'labels.next.npz'
    np.savez(temp,
        kind=group(kind,['a product photo of a {}','a {} on a white background','a photo of {}']),
        background=embed(backgrounds),
        context=embed([
            'a photo of a person wearing clothes', 'someone modeling an outfit',
            'a portrait of a person', 'a person wearing sunglasses',
            'a close-up of a foot wearing a shoe', 'a hand holding a product',
            'a flat lay of clothing', 'a product photo on a plain background',
            'a pair of shoes for sale in a store', 'sunglasses on a white background',
            'an item of clothing on a hanger',
        ]),
        knit=group(['cardigan with buttons', 'pullover'],
                   ['a product photo of a {}', 'a {} on a white background', 'a photo of a {}']),
        shirt=group(['short sleeve tee shirt', 'dress shirt with a collar and buttons', 'blouse'],
                    ['a product photo of a {}', 'a {} on a white background', 'a photo of a {}']),
        outerwear=group(outerwear.values(),
                        ['a product photo of a {}', 'a {} on a white background', 'a photo of a {}']),
        style=group(styles,['a {} style fashion item','a piece of {} clothing']),
        fabric=group(fabrics,['a fashion item made of {}','{} material']))
    temp.replace(ROOT/'labels.npz')

def pixels(img,mean,std):
    data = (np.array(img)/255.-mean)/std
    return data.transpose(2,0,1)[None].astype('float32')


def has_cutout(image):
    # A rounded screenshot corner or a single transparent pixel is not
    # evidence that the garment itself has already been isolated.
    alpha = image if image.mode == 'L' else image.getchannel('A')
    return sum(alpha.histogram()[:30]) > image.width * image.height * .02


def visible_box(image):
    """Keep cutout coordinates and the editor's original aligned."""
    return image.getchannel('A').point(lambda alpha: 255 if alpha > 60 else 0).getbbox()


def border_pixels(rgb, width):
    return np.concatenate([edge.reshape(-1, 3) for edge in
                           (rgb[:width], rgb[-width:], rgb[:, :width], rgb[:, -width:])])


def solid_color(rgb):
    # Ignore a few stray pixels, for example along a cutout boundary.
    return np.ptp(np.percentile(rgb, (5, 95), axis=0), axis=0).max() < 6


def refine_edges(image, matte):
    """Align the low-resolution mask to the photo's edges using local luminance."""
    smooth = ImageFilter.BoxBlur(max(2, max(image.size) / 180))
    nearby = np.asarray(matte.filter(smooth))
    edge = (nearby > 8) & (nearby < 247)
    if not edge.any() or edge.mean() > .5:
        return matte
    luma = image.convert('L')

    def endpoint(mask):
        weight = np.asarray(mask.filter(smooth))[edge].astype('float32')
        total = np.asarray(ImageChops.multiply(luma, mask).filter(smooth))[edge].astype('float32')
        return total * 255. / np.maximum(weight, 1), weight

    # Estimate foreground and background from confident local samples.
    # Regularize toward the original matte when the colors are similar.
    fg, wf = endpoint(matte.point(lambda p: 255 if p > 163 else 0))
    bg, wb = endpoint(matte.point(lambda p: 255 if p < 92 else 0))
    contrast = fg - bg
    result = np.array(matte)
    prior = result[edge].astype('float32') / 255
    estimate = ((np.asarray(luma)[edge] - bg) * contrast + 30**2 * prior) / (contrast**2 + 30**2)
    alpha = np.where(np.minimum(wf, wb) > 9, np.clip(estimate, 0, 1), prior)
    result[edge] = np.rint(alpha * 255).astype('uint8')
    return Image.fromarray(result)


def cutout(image, model=None):
    if has_cutout(image):
        return image
    original = image.getchannel('A')
    small = image.convert('RGB')
    if original.getextrema()[0] < 255:
        small.paste('white', mask=ImageOps.invert(original))
    small = small.resize((320,320),Image.Resampling.LANCZOS)
    x = pixels(small,[.485,.456,.406],[.229,.224,.225])
    mask = (model or session('u2netp.onnx')).run(None,{'input.1':x})[0].squeeze()
    mask = np.clip((mask-.12)/.76,0,1)
    if .015 < (mask > .4).mean() < .97:
        matte = Image.fromarray((mask*255).astype('uint8')).resize(image.size,Image.Resampling.LANCZOS)
        image.putalpha(ImageChops.darker(refine_edges(image, matte), original))
    return image


def encode_cutout(image):
    # Transparent PNG pixels still carry RGB data. Remove hidden background
    # content and faint halos left by resampling the alpha channel.
    clean = image.copy()
    # Copies also inherit metadata. A PNG encoder can copy the source's
    # private profile into an otherwise anonymous crop.
    clean.info.clear()
    clean.paste((0, 0, 0, 0), mask=image.getchannel('A').point(lambda alpha: 255 if alpha < 12 else 0))
    out = io.BytesIO()
    clean.save(out, format='PNG', optimize=False)
    return base64.b64encode(out.getvalue()).decode()


def visual_features(img, model):
    stage = Image.new('RGB',img.size,'white')
    stage.paste(img, mask=img.getchannel('A'))
    stage = ImageOps.pad(stage,(224,224),color='white')
    tensor = pixels(stage,[.48145466,.4578275,.40821073],[.26862954,.26130258,.27577711])
    return unit(model.run(None,{'pixel_values':tensor})[0])[0]

def surface_light(image):
    """Estimate a strong lighting cast only on bright, consistent surfaces."""
    if has_cutout(image):
        return None
    rgb = np.asarray(image.resize((80, 80)), dtype='float32')[:, :, :3]
    rim = border_pixels(rgb, 4)
    surface = np.median(rim, axis=0)
    r, g, b = surface
    cast = np.ptp(surface)
    spread = np.ptp(np.percentile(rim.mean(axis=1), (10, 90)))
    # Ignore saturated surfaces, busy backgrounds and ordinary neutral tones.
    if (surface.mean() < 155 or surface.min() < 122 or spread > 110 or cast > 75 or
            abs(r + b - 2*g) > .45 * cast or
            (cast < 32 and not (cast >= 14 and spread > 50 and surface.mean() < 205))):
        return None
    return np.clip(234 / surface, .88, 1.33)


@lru_cache(maxsize=2)
def vocabulary(file):
    with np.load(file, allow_pickle=False) as archive:
        return {key: value.astype('float32') if value.dtype.kind == 'f' else value
                for key, value in archive.items()}


def fashion_features(img):
    # Padding keeps full sleeves, straps and hems in frame. The smaller
    # staging image suppresses camera noise before model-sized resampling.
    stage = Image.new('RGB', img.size, 'white')
    stage.paste(img, mask=img.getchannel('A'))
    stage.thumbnail((520, 520), Image.Resampling.LANCZOS)
    tensor = pixels(ImageOps.pad(stage, (224, 224), color='white'), .5, .5)
    return unit(session('fashion.onnx').run(None, {'pixel_values': tensor})[0])[0]


def legacy_kind(label, scores, top, second, image, labels):
    """A previous model bundle can still run while the new weights install."""
    # A plain tee can rank just behind a blouse or dress shirt. Reconsider
    # only close calls when sleeve and collar cues support a T-shirt.
    if (label in ('button-down shirt', 'blouse') and 'shirt' in labels and
            scores[top] - scores[list(kind).index('T-shirt')] < .015):
        tee, buttoned, blouse = labels['shirt'] @ image
        if tee - max(buttoned, blouse) > .005 or (tee > blouse and tee - buttoned > .015):
            label = 'T-shirt'
    # Sweaters and cardigans often share the top label. Ask the narrower
    # question only for knitwear and leave uncertain closures untagged.
    if label in ('sweater', 'cardigan') and 'knit' in labels:
        buttoned, pullover = labels['knit'] @ image
        if buttoned - pullover > .02:
            label = 'cardigan'
    # Revisit close outerwear calls only when the more specific prompts
    # favor a clear winner that also ranked near the top in the first pass.
    if label in outerwear and 'outerwear' in labels:
        cues = labels['outerwear'] @ image
        best, other = cues.argsort()[-2:][::-1]
        choice = list(outerwear)[best]
        lead = max(.005, .8 * (scores[top] - scores[second]))
        if cues[best] - cues[other] > lead and scores[top] - scores[list(kind).index(choice)] < .025:
            label = choice
    return label


def print_name(vector, terms):
    # Leave subtle textures and ambiguous marks off the name. The threshold
    # is a margin over the next text prototype, not a probability.
    scores = terms['pattern'] @ vector
    top, second = scores.argsort()[-2:][::-1]
    if scores[top] - scores[second] < .023:
        return ''
    return {'stripe': 'striped ', 'floral': 'floral ', 'dots': 'polka-dot ',
            'animal': 'animal-print '}.get(terms['pattern_labels'][top], '')


def _scan_scores(front, rear):
    # The front shows buttons, openings and other important cues. A back
    # view may resolve a close call within its category, never change it.
    first, other = int(front.argmax()), int(rear.argmax())
    names = list(kind)
    category = kind[names[first]]
    # The back cannot confirm the collar, opening or lapels that identify
    # front-fastening pieces. Don't let it erase those distinctions.
    if names[first] in ('cardigan', 'button-down shirt', 'blazer'):
        return front, ()
    if kind[names[other]] != category:
        return front, ()
    scores = .7 * front + .3 * rear
    winner = int(scores.argmax())
    if (kind[names[winner]] != category or front[first] - front[winner] >= .015 or
            (names[winner] == 'jacket' and names[first] != 'jacket')):
        return front, ()
    return scores, (first, other)


def _clear_garment(scores, image, labels):
    best = scores.max()
    return best >= .245 and ('background' not in labels or
                             (labels['background'] @ image).max() <= best)


def describe(img, model, light=None, *, match=True, rear_features=None, suggest_turn=False):
    image = visual_features(img, model)
    labels = vocabulary(ROOT/'labels.npz')
    general = labels['kind'] @ image
    # A specialized fashion model will assign even a landscape to a clothing
    # class. Keep the general model's rejection check before running it.
    if not _clear_garment(general, image, labels):
        raise ValueError('No clear garment. Crop the photo or check the item manually.')
    opposite = ()
    details = {}
    names = list(kind)
    view = img
    specialist = (ROOT/'fashion.onnx').is_file()
    if specialist:
        features = fashion_features(img)
        terms = vocabulary(Path(__file__).with_name('fashion_labels.npz'))
        scores = terms['kind'] @ features
        if rear_features is not None:
            scores, opposite = _scan_scores(scores, terms['kind'] @ rear_features)
        if match and (ROOT/'dino.onnx').is_file():
            # A dress upside down can look like boots. Consider a close
            # clothing alternative, but require the upright view to agree.
            best = scores.max()
            candidate = any(kind[names[i]] in CLOTHING and best - scores[i] < SUGGESTION_MARGIN
                            for i in scores.argsort()[-3:])
            orient = image if suggest_turn and candidate and rear_features is None else None
            clothing = kind[names[scores.argmax()]] in CLOTHING
            # On a tentative inversion only, ask the general model to
            # identify the opposite view before the fashion model sees it.
            confirmation = None

            def check_half(rotated):
                nonlocal confirmation
                scene = visual_features(rotated, model)
                votes = labels['kind'] @ scene
                winner = votes.argmax()
                if kind[names[winner]] in CLOTHING and _clear_garment(votes, scene, labels):
                    confirmation = winner
                    return scene

            details = appearance(img, features, session, orient=orient,
                                 check_view=lambda rotated: visual_features(rotated, model),
                                 check_half=check_half if orient is not None and not clothing else None)
            if turn := details.get('upright'):
                # Sideways trousers can resemble a skirt. Read labels on
                # a temporary upright view. The cutout, placement and both
                # visual signatures still describe the user's actual photo.
                upright = img.rotate(-90 * turn, expand=True)
                fresh = fashion_features(upright)
                corrected = terms['kind'] @ fresh
                winner, alternative = corrected.argsort()[-2:][::-1]
                convincing = corrected[winner] - corrected[alternative] >= SUGGESTION_MARGIN
                if (kind[names[winner]] in CLOTHING and (clothing or convincing) and
                        (confirmation is None or winner == confirmation)):
                    view, features, scores = upright, fresh, corrected
                else:
                    details.pop('upright')
    else:
        features, terms, scores = image, labels, general

    top, second, third = scores.argsort()[-3:][::-1]
    label, runner_up = names[top], names[second]
    if not specialist:
        label = legacy_kind(label, scores, top, second, image, labels)
    if label == 'cardigan' and 'knit' in labels:
        buttoned, pullover = labels['knit'] @ (image if view is img else visual_features(view, model))
        if buttoned - pullover > .02:
            details['buttonFront'] = True
    style = styles[np.argmax(terms['style'] @ features)]
    material = fabrics[np.argmax(terms['fabric'] @ features)]
    rgba = np.array(view.resize((96,96)))
    fg = rgba[rgba[:,:,3]>150,:3]
    if len(fg) < 10:
        raise ValueError('No garment detected')
    color = np.median(fg,axis=0)
    # Adjust only the color name. Preserve the photographed pixels and the
    # visual embedding. A bright neutral subject contradicts a colored rim.
    if light is not None and not (color.min() > 175 and np.ptp(color) < 12):
        color = np.clip(color * light, 0, 255)
    def distance(c):
        delta = np.asarray(palette[c])-color
        return np.linalg.norm(delta)+.75*np.linalg.norm(delta-delta.mean())
    shade = min(palette,key=distance)
    r,g,b=color
    if np.ptp(color) < (17 if light is not None else 12) and min(color) > 195:
        shade = 'White'
    elif light is not None and np.ptp(color) < 14 and min(color) > 180:
        shade = 'Cream'
    # Dark olive can sit closer to charcoal than to the lighter olive swatch.
    # Require both red and green to exceed blue, keeping neutral grays intact.
    elif shade in ('Charcoal', 'Brown') and abs(r-g) < 12 and min(r,g) - b > 14: shade='Olive'
    elif r>90 and max(g,b)<.22*r and np.percentile(fg[:,0],90)>130: shade='Red'
    elif r>g+26 and r>b+24 and r<125 and g-b<9: shade='Burgundy'
    # Warm mid-browns can land nearest the olive swatch in brightness.
    # A clear red lead distinguishes them from muted greens and khaki.
    elif (r>g+15 and g>b+7 and r<120) or (shade=='Olive' and r<155 and r-g>18): shade='Brown'
    elif label in ['necklace','earrings'] and r>b+28: shade='Gold'
    elif r>190 and r-b>64 and g-b>42: shade='Yellow'
    elif label in ['jeans','denim jacket'] and b-r>12 and b>g: shade='Blue'
    if (label == 'trousers' and b-r > 12 and b > g and
            scores[top] - scores[list(kind).index('jeans')] < .005):
        label, shade = 'jeans', 'Blue'
    pattern = ''
    if specialist:
        # Trust the visible foreground median on close color calls. Larger
        # discrepancies can come from directional shadows, prints or lighting.
        votes = terms['color'] @ features
        votes[list(palette).index(shade)] += .008
        chosen = list(palette)[np.argmax(votes)]
        # A flat reference cutout can have just one actual swatch. Keep
        # that measured shade when there are no folds or lighting cues.
        denim = label in ('jeans', 'denim jacket') and shade == 'Blue' and chosen == 'Light blue'
        if chosen != shade and not denim and not solid_color(fg):
            shade = chosen
        if kind[label] in CLOTHING:
            pattern = print_name(features, terms)
        alternatives = [names[i] for i in (second, third)
                        if kind[names[i]] == kind[label] and scores[top] - scores[i] < SUGGESTION_MARGIN
                        and names[i] != label]
        if alternatives:
            details['suggestions'] = [label, *alternatives]
    competing = kind[runner_up] != kind[label] or (second in opposite and runner_up != label)
    if competing and scores[top] - scores[second] < (.008 if specialist else .005):
        details['tagSuggestion'] = dict(name=shade+' '+runner_up, category=kind[runner_up])
    if label in ['jeans','denim jacket']: material='Denim'
    if label in ['earrings','necklace']: material='Metal'
    if label=='sunglasses': material='Acetate'
    if label in ['button-down shirt','blouse'] and material=='Denim' and r>150: material='Cotton'
    return dict(name=shade+' '+pattern+label,category=kind[label],color=shade,style=style,
                material=material,materialEstimated=True,
                visual=np.rint(image*512).astype(int).tolist(), **details)

def read_photo(file, max_side):
    with Image.open(file, formats=['JPEG','PNG','WEBP']) as source:
        if source.width*source.height > Image.MAX_IMAGE_PIXELS:
            raise ValueError('Image too large')
        # Permit the JPEG decoder to downsample large camera frames before
        # allocating rotated and RGBA copies.
        if source.format == 'JPEG':
            source.thumbnail((max_side, max_side))
        img = ImageOps.exif_transpose(source).convert('RGBA')
    # Apply orientation before discarding the camera's metadata. A raw
    # review crop should never inherit it either.
    img.info.clear()
    img.thumbnail((max_side, max_side))
    # Reject blank or near-empty frames before loading an ONNX session.
    # Alpha counts as an edge so uniformly colored garment cutouts still work.
    sample = np.asarray(img.resize((96, 96))).astype('float32')
    sample[:, :, :3] *= sample[:, :, 3:4] / 255.
    if (min(img.size) < 24 or (sample[:, :, 3] > 60).sum() < 24 or
            sample.std(axis=(0, 1)).max() < 3):
        return None
    return img

def placement(box, image):
    # Normalized crop relative to the client-held original. This is a
    # transform for the temporary mask editor, never an extra copy of RGB.
    x0, y0, x1, y1 = box
    return dict(left=x0/image.width, top=y0/image.height,
                right=x1/image.width, bottom=y1/image.height)


def analyze(file, model=None, *, prepared=None):
    img = file if isinstance(file, Image.Image) else read_photo(file, 1200)
    if img is None:
        raise ValueError('No clear subject in the photo')
    light = surface_light(img)
    clean = cutout(img) if prepared is None else prepared
    if not has_cutout(clean):
        raise ValueError('No clear garment. Crop the photo or check the item manually.')
    box = visible_box(clean)
    if not box: raise ValueError('No subject')
    clean = clean.crop(box)
    clean.thumbnail((850,850),Image.Resampling.LANCZOS)
    return {**describe(clean, model or session('vision.onnx'), light, suggest_turn=True),
            'photo': encode_cutout(clean),
            'isolation': placement(box, img)}

if __name__ == '__main__':
    print(json.dumps(analyze(sys.stdin.buffer)))
