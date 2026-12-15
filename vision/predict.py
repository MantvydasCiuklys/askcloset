"""Single garment extraction with U²-Net and local, zero-shot CLIP tagging."""
import base64, json, sys, io
from pathlib import Path
from functools import lru_cache
import numpy as np
import onnxruntime as rt
from PIL import Image, ImageChops, ImageOps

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

# Only model sessions are retained between requests, never user inputs or results.
@lru_cache(maxsize=2)
def session(file):
    opt = rt.SessionOptions()
    opt.intra_op_num_threads = 2
    # Release the segmenter's large scratch buffers between photos.
    if file == 'u2netp.onnx':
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
    return sum(image.getchannel('A').histogram()[:30]) > image.width * image.height * .02


def cutout(image, model=None):
    if has_cutout(image):
        return image
    original = image.getchannel('A')
    small = Image.new('RGB', image.size, 'white')
    small.paste(image, mask=original)
    small = small.resize((320,320),Image.Resampling.LANCZOS)
    x = pixels(small,[.485,.456,.406],[.229,.224,.225])
    mask = (model or session('u2netp.onnx')).run(None,{'input.1':x})[0].squeeze()
    mask = np.clip((mask-.12)/.76,0,1)
    if .015 < (mask > .4).mean() < .97:
        matte = Image.fromarray((mask*255).astype('uint8')).resize(image.size,Image.Resampling.LANCZOS)
        image.putalpha(ImageChops.darker(matte, original))
    return image


def encode_cutout(image):
    # Transparent PNG pixels still carry RGB data. Remove hidden background
    # content and faint halos left by resampling the alpha channel.
    clean = image.copy()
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

def describe(img, model):
    image = visual_features(img, model)
    with np.load(ROOT/'labels.npz') as labels:
        def match(group, values):
            return list(values)[np.argmax(labels[group] @ image)]
        scores = labels['kind'] @ image
        top, second = scores.argsort()[-2:][::-1]
        # Cosine similarities are ranking signals, not measured probabilities.
        if scores[top] < .245 or ('background' in labels and
               (labels['background'] @ image).max() > scores[top]):
            raise ValueError('No clear garment. Crop the photo or check the item manually.')
        label = list(kind)[top]
        runner_up = list(kind)[second]
        details = {}
        # A plain tee can rank just behind a blouse or dress shirt. Reconsider
        # only close calls when sleeve and collar cues support a T-shirt.
        if (label in ('button-down shirt', 'blouse') and 'shirt' in labels and
                scores[top] - scores[list(kind).index('T-shirt')] < .015):
            tee, buttoned, blouse = labels['shirt'] @ image
            if tee - max(buttoned, blouse) > .005:
                label = 'T-shirt'
        # Sweaters and cardigans often share the top label. Ask the narrower
        # question only for knitwear and leave uncertain closures untagged.
        if label in ('sweater', 'cardigan') and 'knit' in labels:
            buttoned, pullover = labels['knit'] @ image
            if buttoned - pullover > .02:
                label = 'cardigan'
                details['buttonFront'] = True
        # Revisit close outerwear calls only when the more specific prompts
        # favor a clear winner that also ranked near the top in the first pass.
        if label in outerwear and 'outerwear' in labels:
            cues = labels['outerwear'] @ image
            best, other = cues.argsort()[-2:][::-1]
            choice = list(outerwear)[best]
            lead = max(.006, scores[top] - scores[second])
            if cues[best] - cues[other] > lead and scores[top] - scores[list(kind).index(choice)] < .025:
                label = choice
        style = match('style',styles)
        material = match('fabric',fabrics)
    rgba = np.array(img.resize((96,96)))
    fg = rgba[rgba[:,:,3]>150,:3]
    if len(fg) < 10:
        raise ValueError('No garment detected')
    color = np.median(fg,axis=0)
    def distance(c):
        delta = np.asarray(palette[c])-color
        return np.linalg.norm(delta)+.75*np.linalg.norm(delta-delta.mean())
    shade = min(palette,key=distance)
    r,g,b=color
    if max(color)-min(color)<12 and min(color)>195: shade='White'
    # Dark olive can sit closer to charcoal than to the lighter olive swatch.
    # Require both red and green to exceed blue, keeping neutral grays intact.
    elif shade == 'Charcoal' and abs(r-g) < 12 and min(r,g) - b > 14: shade='Olive'
    elif r>90 and max(g,b)<.22*r and np.percentile(fg[:,0],90)>130: shade='Red'
    elif r>g+26 and r>b+24 and r<125 and g-b<9: shade='Burgundy'
    # Warm mid-browns can land nearest the olive swatch in brightness.
    # A clear red lead distinguishes them from muted greens and khaki.
    elif (r>g+15 and g>b+7 and r<120) or (shade=='Olive' and r<155 and r-g>18): shade='Brown'
    elif label in ['necklace','earrings'] and r>b+28: shade='Gold'
    elif r>190 and r-b>64 and g-b>42: shade='Yellow'
    elif label in ['jeans','denim jacket'] and b-r>12 and b>g: shade='Blue'
    if kind[runner_up] != kind[label] and scores[top] - scores[second] < .005:
        details['tagSuggestion'] = dict(name=shade+' '+runner_up, category=kind[runner_up])
    if label in ['jeans','denim jacket']: material='Denim'
    if label in ['earrings','necklace']: material='Metal'
    if label=='sunglasses': material='Acetate'
    if label in ['button-down shirt','blouse'] and material=='Denim' and r>150: material='Cotton'
    return dict(name=shade+' '+label,category=kind[label],color=shade,style=style,material=material,
                visual=np.rint(image*512).astype(int).tolist(), **details)

def read_photo(file, max_side):
    with Image.open(file, formats=['JPEG','PNG','WEBP']) as source:
        if source.width*source.height > Image.MAX_IMAGE_PIXELS:
            raise ValueError('Image too large')
        img = ImageOps.exif_transpose(source).convert('RGBA')
    img.thumbnail((max_side, max_side))
    # Reject blank or near-empty frames before loading an ONNX session.
    # Alpha counts as an edge so uniformly colored garment cutouts still work.
    sample = np.asarray(img.resize((96, 96))).astype('float32')
    sample[:, :, :3] *= sample[:, :, 3:4] / 255.
    if (min(img.size) < 24 or (sample[:, :, 3] > 60).sum() < 24 or
            sample.std(axis=(0, 1)).max() < 3):
        return None
    return img

def analyze(file, model=None):
    img = read_photo(file, 1200)
    if img is None:
        raise ValueError('No clear subject in the photo')
    clean = cutout(img)
    if not has_cutout(clean):
        raise ValueError('No clear garment. Crop the photo or check the item manually.')
    box = clean.getchannel('A').point(lambda p: 255 if p>60 else 0).getbbox()
    if not box: raise ValueError('No subject')
    clean = clean.crop(box)
    clean.thumbnail((850,850),Image.Resampling.LANCZOS)
    return {**describe(clean,model or session('vision.onnx')), 'photo':encode_cutout(clean)}

if __name__ == '__main__':
    print(json.dumps(analyze(sys.stdin.buffer)))
