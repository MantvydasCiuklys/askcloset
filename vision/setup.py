"""Install verified model files, then precompute the vocabulary once."""
import hashlib
from pathlib import Path
import urllib.request
from predict import ROOT, encode_labels

clip = 'https://huggingface.co/Xenova/clip-vit-base-patch32/resolve/main/'
files = {
 'dino.onnx': ('https://huggingface.co/Xenova/dinov2-small/resolve/c2bb04a51fab207c420665f1946016107bffc701/onnx/model_quantized.onnx','3afdc8bc63b50558d6e5770f5b799bb82455c2311183a2de43803f343a29d917'),
 'fashion.onnx': ('https://huggingface.co/Marqo/marqo-fashionSigLIP/resolve/c56244cc94f92419e8369fa71efdaf403b124ce8/onnx/vision_model_quantized.onnx','f1009cfce0eedd409f601e8351eedab72e8529641105eee6517821a9a634a2f4'),
 'clothes.onnx': ('https://huggingface.co/pirocheto/schp-atr-18/resolve/61f4ff3c508b899904e495cefbbaff9cacadeb45/onnx/schp-atr-18-int8-static.onnx','4420d8db8c1f266967c89485786b01209f6d405f320fc0f87e8ced49392cefb5'),
 'person.onnx': ('https://huggingface.co/Xenova/yolos-tiny/resolve/4c9a10a995f309a4183e74e0f5e9963418e7462d/onnx/model_quantized.onnx','82b5c1de8aaaffd763c67d67b09b742a1c53628acfee3077af3fa59233e86b6b'),
 'text.onnx': (clip+'onnx/text_model_quantized.onnx','73baab855d406190da9faa498cfedf65f15cf309f4cc7385b7b032e6d08e5c3a'),
 'vision.onnx': (clip+'onnx/vision_model_quantized.onnx','583fd1110a514667812fee7d684952aaf82a99b959760c8d7dca7e0ab9839299'),
 'tokenizer.json': (clip+'tokenizer.json','f7f3b7af117d467b58374797691a6438d3e6b9e9cef800dfd5dced7f697a90cd'),
 'u2netp.onnx': ('https://github.com/danielgatis/rembg/releases/download/v0.0.0/u2netp.onnx','309c8469258dda742793dce0ebea8e6dd393174f89934733ecc8b14c76f4ddd8')
}
ROOT.mkdir(exist_ok=True)
for name,(url,sha) in files.items():
    path = ROOT/name
    if not path.exists():
        print('Downloading',name)
        urllib.request.urlretrieve(url,path)
    if hashlib.sha256(path.read_bytes()).hexdigest() != sha:
        raise ValueError(f'Check the download of {name} before using it')
encode_labels()
