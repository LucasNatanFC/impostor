# Gera o ícone do Migué (PNG) em todos os tamanhos do site e a arte de compartilhar.
#   python3 tools/migue-icons.py   (precisa de: pip install pillow numpy fonttools brotli)
# Depois rode tools/android-icons.py para o ícone e a abertura do Android.
#
# O desenho: na mesa escura do jogo, um post-it amarelo "disfarçado" (óculos com nariz e
# bigode) olhando de lado, que é o que o impostor faz quando está dando migué.
# Cores do DESIGN.md: mesa #1b1823, luz #2e2840, amarelo #ffe07a, rosa #ffb7cf.
from pathlib import Path
import math
from io import BytesIO
from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / 'icons'

MESA = (0x1b, 0x18, 0x23)
LUZ = (0x2e, 0x28, 0x40)
AMARELO = (0xff, 0xe0, 0x7a)
AMARELO_COLA = (0xf2, 0xd0, 0x62)
TINTA = (0x23, 0x1d, 0x2e)
LENTE = (0xff, 0xfb, 0xee)
ROSA = (0xff, 0x8c, 0xb4)
ROSA_SOMBRA = (0xd9, 0x5f, 0x8c)

SS = 4  # desenha em tamanho maior e reduz, para bordas lisas


def font(px):
    """Shantell Sans 800 (a fonte do "papel" do jogo, licença OFL em fonts/)."""
    from fontTools.ttLib import TTFont
    from fontTools.varLib import instancer
    f = TTFont(ROOT / 'fonts/shantell-sans.woff2')
    f.flavor = None
    f = instancer.instantiateVariableFont(f, {'wght': 800, 'INFM': 100, 'BNCE': 70, 'SPAC': 0})
    buf = BytesIO()
    f.save(buf)
    buf.seek(0)
    return ImageFont.truetype(buf, px)


def mesa(w, h, radius=0.0):
    """Fundo: mesa escura com luz vindo de cima."""
    import numpy as np
    W, H = w * SS, h * SS
    y, x = np.mgrid[0:H, 0:W].astype(np.float32)
    d = np.hypot((x - W / 2) / (W * 1.2), y / (H * 0.85))
    t = np.clip(d / 0.72, 0, 1)[..., None]
    rgb = np.array(LUZ, np.float32) + (np.array(MESA, np.float32) - np.array(LUZ, np.float32)) * t
    bg = Image.fromarray(rgb.round().astype(np.uint8), 'RGB')
    out = bg.convert('RGBA')
    if radius:
        mask = Image.new('L', (W, H), 0)
        ImageDraw.Draw(mask).rounded_rectangle((0, 0, W - 1, H - 1), radius=round(radius * W), fill=255)
        out.putalpha(mask)
    return out


def postit(side):
    """O post-it disfarçado, de frente, em RGBA (side = lado em pixels já ampliados)."""
    pad = round(side * 0.12)
    S = side + 2 * pad
    im = Image.new('RGBA', (S, S), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    x0, y0, x1, y1 = pad, pad, pad + side, pad + side
    u = side / 100  # unidade: 1% do post-it

    # Papel com a ponta de baixo à direita levantada.
    curl = 13 * u
    d.polygon([(x0, y0), (x1, y0), (x1, y1 - curl), (x1 - curl, y1), (x0, y1)], fill=AMARELO)
    d.rectangle((x0, y0, x1, y0 + 15 * u), fill=AMARELO_COLA)  # faixa da cola
    d.polygon([(x1, y1 - curl), (x1 - curl, y1), (x1 - curl * 0.95, y1 - curl * 0.95)], fill=(0xd9, 0xb8, 0x52))

    # Sobrancelhas grossas, uma mais alta (cara de quem está enrolando).
    d.line([(20 * u + x0, 33 * u + y0), (44 * u + x0, 29 * u + y0)], fill=TINTA, width=round(6.5 * u))
    d.line([(56 * u + x0, 27 * u + y0), (80 * u + x0, 22 * u + y0)], fill=TINTA, width=round(6.5 * u))

    # Óculos redondos com as lentes claras e os olhos olhando para o lado.
    r = 14 * u
    for cx in (31, 69):
        c = (cx * u + x0, 48 * u + y0)
        d.ellipse((c[0] - r, c[1] - r, c[0] + r, c[1] + r), fill=LENTE, outline=TINTA, width=round(4.5 * u))
        p = 5.2 * u
        pc = (c[0] - 6 * u, c[1] + 2 * u)
        d.ellipse((pc[0] - p, pc[1] - p, pc[0] + p, pc[1] + p), fill=TINTA)
    ponte = [(44.5, 46.5), (47, 44.6), (50, 44), (53, 44.6), (55.5, 46.5)]
    d.line([(a * u + x0, b * u + y0) for a, b in ponte], fill=TINTA, width=round(4 * u), joint='curve')

    # Narigão rosa (o rosa é a cor do impostor no jogo).
    d.ellipse((38 * u + x0, 52 * u + y0, 63 * u + x0, 75 * u + y0), fill=ROSA_SOMBRA)
    d.ellipse((37 * u + x0, 50 * u + y0, 61 * u + x0, 72 * u + y0), fill=ROSA)
    d.ellipse((43 * u + x0, 54 * u + y0, 49 * u + x0, 60 * u + y0), fill=(0xff, 0xcf, 0xe0))

    # Bigode de dois lados.
    # Bigode: grosso no meio e com as pontas viradas pra cima (não vira boca triste).
    import math as _m
    pts_top, pts_bot = [], []
    for i in range(41):
        t = -1 + i / 20  #                    -1 (esquerda) a 1 (direita)
        x = 50 + 30 * t
        lift = 9 * abs(t) ** 2.4  #           pontas sobem
        thick = 10 * (1 - abs(t) ** 1.8) + 2
        mid = 78 - lift + 2.2 * _m.cos(t * _m.pi * 2)  # leve onda em cada lado
        pts_top.append((x, mid - thick * 0.45))
        pts_bot.append((x, mid + thick * 0.55))
    m = pts_top + pts_bot[::-1]
    d.polygon([(a * u + x0, b * u + y0) for a, b in m], fill=TINTA)
    return im


def place(bg, side, center, angle=-7):
    """Cola o post-it inclinado, com sombra, no fundo `bg` (já ampliado)."""
    W = bg.size[0]
    p = postit(side).rotate(angle, resample=Image.BICUBIC, expand=True)
    shadow = Image.new('RGBA', p.size, (0, 0, 0, 0))
    shadow.putalpha(p.getchannel('A').point(lambda a: round(a * 0.55)))
    shadow = shadow.filter(ImageFilter.GaussianBlur(side * 0.04))
    ox = round(center[0] - p.size[0] / 2)
    oy = round(center[1] - p.size[1] / 2)
    layer = Image.new('RGBA', bg.size, (0, 0, 0, 0))
    layer.alpha_composite(shadow, (ox, oy + round(side * 0.05)))
    layer.alpha_composite(p, (ox, oy))
    if bg.getchannel('A').getextrema()[0] < 255:  # nada passa da borda arredondada
        layer.putalpha(Image.composite(layer.getchannel('A'), Image.new('L', bg.size, 0), bg.getchannel('A')))
    out = bg.copy()
    out.alpha_composite(layer)
    return out


def scene(size, note=0.62, radius=0.22, angle=-7, dy=0.03):
    """Ícone completo: mesa + sombra + post-it inclinado."""
    bg = mesa(size, size, radius)
    W = size * SS
    out = place(bg, round(W * note), (W / 2, W / 2 + W * dy), angle)
    return out.resize((size, size), Image.LANCZOS)


def share():
    """Arte de compartilhar (1200 x 630): post-it + nome Migué + frase."""
    w, h = 1200, 630
    # Tudo no meio: alguns apps cortam a prévia num quadrado.
    bg = place(mesa(w, h), 250 * SS, (600 * SS, 200 * SS))
    out = bg.resize((w, h), Image.LANCZOS)
    d = ImageDraw.Draw(out)
    d.text((600, 495), 'Migué', font=font(124), fill=(0xf6, 0xf1, 0xff), anchor='ms')
    d.text((600, 584), 'o jogo do impostor', font=font(44), fill=AMARELO, anchor='ms')
    return out.convert('RGB')


if __name__ == '__main__':
    OUT.mkdir(exist_ok=True)
    big = scene(1024)
    big.save(OUT / 'icon-1024.png')
    big.resize((512, 512), Image.LANCZOS).save(OUT / 'icon-512.png')
    big.resize((192, 192), Image.LANCZOS).save(OUT / 'icon-192.png')
    # Ícone que o sistema recorta (Android, PWA): sem borda e com o post-it dentro da área segura.
    scene(512, note=0.54, radius=0, dy=0.01).save(OUT / 'icon-maskable-512.png')
    # iPhone: sem transparência e sem borda (o próprio iOS arredonda).
    scene(180, radius=0).convert('RGB').save(OUT / 'apple-touch-icon.png')
    scene(32, note=0.8, radius=0.2, dy=0).save(OUT / 'favicon-32.png')
    share().save(OUT / 'share.png')
    print('ícones do Migué gerados em icons/')
