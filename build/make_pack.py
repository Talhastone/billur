"""Draws the Billur Client resource pack (title, panorama, glass buttons)."""
import os, json, random, shutil
import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter

OUT = 'src/client/pack'
A = OUT + '/assets/minecraft'
G = A + '/textures/gui'
for d in [G + '/title/background', G + '/sprites/widget', A + '/texts']:
    os.makedirs(d, exist_ok=True)

json.dump({"pack": {"description": "Billur Client", "min_format": 75, "max_format": 75}}, open(OUT + '/pack.mcmeta', 'w'))
shutil.copy('build/icon.png', OUT + '/pack.png')
open(A + '/texts/splashes.txt', 'w').write('\n'.join(['Billur Client!', 'Cam gibi!', 'Liquid glass!', 'FPS uçuyor!', 'Kanka hoş geldin!', 'Bir tur daha?']) + '\n')

# Panorama: colour depends only on view direction, so the cube faces have no seams.
N = 384
t = (np.arange(N) + .5) / N * 2 - 1
u, v = np.meshgrid(t, t)
one = np.ones_like(u)
faces = [(u, -v, one), (one, -v, -u), (-u, -v, -one), (-one, -v, u), (u, one, v), (u, -one, -v)]
blobs = [((.6, .2, 1), (79, 107, 255), 4), ((-1, .5, .1), (180, 92, 255), 4), ((.3, -1, -.4), (31, 200, 169), 3),
         ((1, .1, -.8), (110, 80, 230), 5), ((-.4, -.2, -1), (40, 150, 220), 5)]
rng = np.random.default_rng(7)
stars = rng.normal(size=(500, 3)); stars /= np.linalg.norm(stars, axis=1)[:, None]
for i, (x, y, z) in enumerate(faces):
    d = np.stack([x, y, z], -1); d /= np.linalg.norm(d, axis=-1)[..., None]
    img = np.zeros((N, N, 3)) + (13, 15, 30)
    for c, col, k in blobs:
        c = np.array(c) / np.linalg.norm(c)
        w = np.exp(k * ((d @ c) - 1))[..., None]
        img = img * (1 - w * .8) + np.array(col) * w * .8
    for s in stars:
        dot = d @ s
        img += (np.clip((dot - .999990) / .000010, 0, 1) * 200)[..., None]
    img += rng.uniform(-1, 1, img.shape)
    Image.fromarray(np.clip(img, 0, 255).astype('uint8')).save(f'{G}/title/background/panorama_{i}.png', optimize=True)

def font(size):
    return ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', size)

def gradient(size):
    w, h = size
    x = np.linspace(0, 1, w)[None, :, None]
    a, b, c = np.array((143, 240, 210)), np.array((157, 180, 255)), np.array((215, 166, 255))
    row = np.where(x < .5, a + (b - a) * x * 2, b + (c - b) * (x - .5) * 2)
    return Image.fromarray(np.repeat(row, h, 0).astype('uint8')).convert('RGBA')

def title(text, size, box, pt, spacing):
    f = font(pt)
    mask = Image.new('L', size, 0)
    d = ImageDraw.Draw(mask)
    width = sum(d.textlength(ch, font=f) for ch in text) + spacing * (len(text) - 1)
    x = (size[0] - width) / 2
    top, bottom = d.textbbox((0, 0), text, font=f)[1::2]
    for ch in text:
        d.text((x, (box - (bottom - top)) / 2 - top), ch, font=f, fill=255)
        x += d.textlength(ch, font=f) + spacing
    out = Image.new('RGBA', size, (0, 0, 0, 0))
    glow = gradient(size); glow.putalpha(mask.filter(ImageFilter.GaussianBlur(pt / 12)))
    out.alpha_composite(glow)
    body = gradient(size); body.putalpha(mask)
    out.alpha_composite(body)
    return out

title('BILLUR', (1024, 256), 176, 150, 24).save(G + '/title/minecraft.png')
title('CLIENT', (512, 64), 56, 36, 22).save(G + '/title/edition.png')

def glass(path, w, h, fill, edge, border=4):
    s = 8
    im = Image.new('RGBA', (w * s, h * s), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    d.rounded_rectangle([0, 0, w * s - 1, h * s - 1], radius=4 * s, fill=fill, outline=edge, width=s)
    d.line([4 * s, s + s // 2, (w - 4) * s, s + s // 2], fill=(255, 255, 255, 110), width=s)
    im.resize((w, h), Image.LANCZOS).save(path)
    json.dump({"gui": {"scaling": {"type": "nine_slice", "width": w, "height": h, "border": border}}}, open(path + '.mcmeta', 'w'))

W = G + '/sprites/widget/'
normal, hover, off = (20, 24, 52, 165), (120, 140, 255, 190), (10, 12, 24, 130)
edge, lit, dim = (255, 255, 255, 80), (143, 240, 210, 255), (255, 255, 255, 30)
glass(W + 'button.png', 200, 20, normal, edge)
glass(W + 'button_highlighted.png', 200, 20, hover, lit)
glass(W + 'button_disabled.png', 200, 20, off, dim)
glass(W + 'slider.png', 200, 20, off, edge)
glass(W + 'slider_highlighted.png', 200, 20, off, lit)
glass(W + 'slider_handle.png', 8, 20, (157, 180, 255, 230), edge, 3)
glass(W + 'slider_handle_highlighted.png', 8, 20, (143, 240, 210, 255), lit, 3)

# Layout preview of the title screen, built from the same textures.
S = 4
pv = Image.open(G + '/title/background/panorama_0.png').convert('RGBA').resize((1280, 1280)).crop((0, 280, 1280, 1000))
pv.alpha_composite(Image.open(G + '/title/minecraft.png').resize((1024, 256)), (128, 60))
pv.alpha_composite(Image.open(G + '/title/edition.png').resize((512, 64)), (384, 232))
d = ImageDraw.Draw(pv)
for i, (label, state) in enumerate([('Tek Oyunculu', 'button_highlighted'), ('Çok Oyunculu', 'button'), ('Ayarlar', 'button')]):
    b = Image.open(W + state + '.png').resize((200 * S, 20 * S), Image.NEAREST)
    y = 340 + i * 100
    pv.alpha_composite(b, (240, y))
    d.text((640, y + 40), label, font=font(30), fill='white', anchor='mm')
pv.convert('RGB').save('/tmp/shot/oyun-ici-taslak.png')
