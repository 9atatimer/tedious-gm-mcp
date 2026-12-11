import sys
from PIL import Image, ImageChops
import numpy as np
Image.MAX_IMAGE_PIXELS = None
a = Image.open(sys.argv[1]).convert("RGB"); b = Image.open(sys.argv[2]).convert("RGB")
print(a.size, b.size)
d = np.asarray(ImageChops.difference(a, b)).max(-1)
print("changed px frac", round(float((d > 8).mean()), 4))
w = 1100; h = int(a.size[1] * w / a.size[0])
side = Image.new("RGB", (w * 2 + 10, h), (255, 255, 255))
side.paste(a.resize((w, h)), (0, 0)); side.paste(b.resize((w, h)), (w + 10, 0)); side.save(sys.argv[3], quality=85)
