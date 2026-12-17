"""Corpo CRT: turn a 1-bit drawing into an 80s megacorp ident glowing on a CRT."""
import sys
import numpy as np
from PIL import Image, ImageDraw, ImageFont
from scipy import ndimage as ndi

SRC, OUT, WAY = sys.argv[1], sys.argv[2], sys.argv[3]
W, H = 1536, 2048
rng = np.random.default_rng(7)

WAYS = {
    # line colour, fill colour, fill style, wordmark fill, extrusion, stripes, tagline
    "green": dict(line=(0.25, 1.0, 0.35), fill=(0.03, 0.13, 0.04), style="solid",
                  word=(0.45, 1.0, 0.5), ext=(0.05, 0.35, 0.08),
                  stripes=[(0.25, 1.0, 0.35)] * 3, tag=(0.45, 1.0, 0.5), accent=(1.0, 0.15, 0.1)),
    "blue": dict(line=(0.10, 0.35, 1.0), fill=(0.03, 0.07, 0.22), style="solid",
                 word=(0.95, 0.97, 1.0), ext=(0.08, 0.25, 0.95),
                 stripes=[(0.15, 0.75, 1.0), (0.10, 0.40, 1.0), (0.25, 0.15, 0.95)], tag=(0.6, 0.85, 1.0), accent=None),
    "amber": dict(line=(1.0, 0.38, 0.05), fill=(0.22, 0.07, 0.01), style="solid",
                  word=(1.0, 0.93, 0.78), ext=(0.95, 0.22, 0.03),
                  stripes=[(1.0, 0.80, 0.10), (1.0, 0.50, 0.05), (1.0, 0.18, 0.05)], tag=(1.0, 0.75, 0.35), accent=None),
}
P = WAYS[WAY]

# ---------- 1. read the drawing ----------
g = np.asarray(Image.open(SRC).convert("L")) < 128          # True = ink
ys, xs = np.nonzero(g)
g = g[ys.min():ys.max() + 1, xs.min():xs.max() + 1]
filled = ndi.binary_fill_holes(g)
# also close small gaps so face / petals count as inside
filled = ndi.binary_fill_holes(ndi.binary_closing(g, iterations=6)) | filled
interior = filled & ~g

def place(mask, scale):
    im = Image.fromarray((mask * 255).astype(np.uint8))
    im = im.resize((int(mask.shape[1] * scale), int(mask.shape[0] * scale)), Image.NEAREST)
    return np.asarray(im) > 127

img = np.zeros((H, W, 3), np.float32)

def paint(mask, x0, y0, col, a=1.0):
    h, w = mask.shape
    reg = img[y0:y0 + h, x0:x0 + w]
    m = mask[:reg.shape[0], :reg.shape[1]]
    reg[m] = reg[m] * (1 - a) + np.array(col, np.float32) * a

scale = 640 / g.shape[0]
L, F = place(g, scale), place(interior, scale)
fh, fw = L.shape
fx, fy = (W - fw) // 2, 470

if P["style"] == "stripes":   # Lacoste-style sliced fill
    rows = (np.arange(fh) // 7) % 2 == 0
    F = F & rows[:, None]
paint(F, fx, fy, P["fill"])
paint(L, fx, fy, P["line"])

# ---------- 2. wordmark, stripes, tagline ----------
def text_mask(txt, font, size, track=0, shear=0.22):
    f = ImageFont.truetype(font[0], size, index=font[1])
    widths = [f.getbbox(c)[2] - f.getbbox(c)[0] for c in txt]
    tw = sum(f.getlength(c) for c in txt) + track * (len(txt) - 1)
    im = Image.new("L", (int(tw + size), int(size * 1.4)), 0)
    d = ImageDraw.Draw(im)
    x = size * 0.3
    for c in txt:
        d.text((x, 0), c, font=f, fill=255)
        x += f.getlength(c) + track
    im = im.crop(im.getbbox())
    w, h = im.size
    sw = int(w + h * shear)
    im = im.transform((sw, h), Image.AFFINE, (1, shear, -h * shear, 0, 1, 0), Image.BICUBIC)
    return np.asarray(im) > 110

FUT = ("/System/Library/Fonts/Supplemental/Futura.ttc", 4)  # Condensed ExtraBold
AVN = ("/System/Library/Fonts/Avenir Next.ttc", 2)

word = text_mask("HELIOFLORA", FUT, 150, track=5)
ww, wh = word.shape[1], word.shape[0]
wx, wy = (W - ww) // 2 + 14, fy + fh + 60

# racing stripes running under the wordmark and out to the left behind the stem
sx0, sx1 = wx - 110, wx + ww - 30
for i, col in enumerate(P["stripes"]):
    y = wy + wh + 22 + i * 22
    st = np.zeros((13, sx1 - sx0), bool); st[:] = True
    # rounded left end
    r = 6
    for yy in range(13):
        dx = int(r - np.sqrt(max(0, r * r - (yy - 6) ** 2)))
        st[yy, :dx] = False
    paint(st, sx0 + i * 30, y, col)

for k in range(10, 0, -1):                 # 3D extrusion down-right
    paint(word, wx + k, wy + k, np.array(P["ext"]) * (0.55 + 0.45 * (1 - k / 10)))
paint(word, wx, wy, P["word"])

tag = text_mask("ENGINEERED PHOTOSYNTHESIS SYSTEMS", AVN, 27, track=8, shear=0.0)
tx, ty = wx + ww - tag.shape[1] - 20, wy + wh + 22 + 3 * 22 + 22
paint(tag, tx, ty, P["tag"])

if P["accent"]:  # one small red detail: a slash in the tagline line
    sl = np.zeros((40, 16), bool)
    for yy in range(40):
        sl[yy, int(12 - yy * 0.3):int(16 - yy * 0.3)] = True
    paint(sl, tx - 40, ty - 4, P["accent"])

# ---------- 3. CRT treatment ----------
lit = img.copy()
bloom = (0.35 * ndi.gaussian_filter(lit, (5, 5, 0)) +
         0.22 * ndi.gaussian_filter(lit, (20, 20, 0)) +
         0.30 * ndi.gaussian_filter(lit, (90, 90, 0)))
img = lit + bloom

# horizontal tracking smear through the flower
for (y0, hgt, off) in [(fy + int(fh * 0.60), 22, 38), (fy + int(fh * 0.71), 10, -22)]:
    band = img[y0:y0 + hgt].copy()
    band = np.roll(band, off, axis=1)
    band = ndi.uniform_filter1d(band, 70, axis=1)
    img[y0:y0 + hgt] = img[y0:y0 + hgt] * 0.45 + band * 0.9

# barrel distortion + radial chromatic aberration
yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
cx, cy = W / 2, H / 2
nx, ny = (xx - cx) / cx, (yy - cy) / cy
r2 = nx * nx + ny * ny
out = np.empty_like(img)
for c, (k, shift) in enumerate([(1.006, -3.0), (1.0, 0.0), (0.994, 3.0)]):
    f = (1 + 0.035 * r2) * k
    sx = cx + nx * f * cx + shift
    sy = cy + ny * f * cy
    out[..., c] = ndi.map_coordinates(img[..., c], [sy, sx], order=1, mode="constant")
img = out

# aperture grille + scanlines
grille = np.array([[1.0, 0.45, 0.45], [0.45, 1.0, 0.45], [0.45, 0.45, 1.0]], np.float32)
img *= grille[(np.arange(W) % 3)][None, :, :]
scan = np.where(np.arange(H) % 4 == 3, 0.55, 1.0).astype(np.float32)
img *= scan[:, None, None]
img *= 1.3  # win back grille loss

# hot cores bleed toward white
lum = img.max(axis=2, keepdims=True)
img = img + np.clip(lum - 1.0, 0, None) * 0.35

# vignette, raised black, grain, specks, faint vertical drips
vig = np.clip(1.15 - 0.55 * r2, 0, 1)[..., None]
img = img * vig + np.array([0.012, 0.012, 0.016]) * vig
img += rng.normal(0, 0.018, img.shape).astype(np.float32)
spk = rng.random((H, W)) > 0.99965
img[spk] += rng.uniform(0.2, 0.6, (spk.sum(), 1)) * np.array(P["line"])
drip = np.zeros((H, W), np.float32)
for x in rng.integers(fx, fx + fw, 14):
    y = rng.integers(fy + fh // 2, fy + fh + 300)
    drip[y:y + rng.integers(60, 220), x] = rng.uniform(0.05, 0.15)
img += ndi.gaussian_filter(drip, (2, 0.6))[..., None] * np.array(P["line"])

img = np.clip(img, 0, 1) ** (1 / 1.08)
Image.fromarray((img * 255).astype(np.uint8)).save(OUT, quality=95)
print("saved", OUT)
