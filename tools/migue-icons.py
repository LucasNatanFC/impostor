# Gera o ícone do Migué (PNG) em todos os tamanhos do site e a arte de compartilhar.
#   python3 tools/migue-icons.py   (precisa de: pip install pillow numpy fonttools brotli)
# Depois rode tools/android-icons.py para o ícone e a abertura do Android.
#
# O desenho: o "É" de Migué com sorriso nervoso e suando, que é a cara de quem está dando
# migué. A arte do personagem fica em icons/e-nervoso.png (fundo transparente), feita a partir
# da proposta que o Lucas gerou no Gemini e recolorida na paleta Tríade neon:
# mesa azul-noite #0e1020, letra creme #fff3e0, acento verde-néon #7cff4f, suor azul #5b8cff.
# Quando o personagem for redesenhado em vetor, basta trocar icons/e-nervoso.png.
from pathlib import Path
from io import BytesIO
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / 'icons'

MESA = (0x0e, 0x10, 0x20)
LUZ = (0x1a, 0x1e, 0x38)
VERDE = (0x7c, 0xff, 0x4f)
TEXTO = (0xf2, 0xf3, 0xfa)

SS = 4  # desenha em tamanho maior e reduz, para bordas lisas
_ART = None


def art():
    global _ART
    if _ART is None:
        _ART = Image.open(OUT / 'e-nervoso.png').convert('RGBA')
    return _ART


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
    """Fundo: mesa azul-noite com luz vindo de cima."""
    import numpy as np
    W, H = w * SS, h * SS
    y, x = np.mgrid[0:H, 0:W].astype(np.float32)
    d = np.hypot((x - W / 2) / (W * 1.2), y / (H * 0.85))
    t = np.clip(d / 0.72, 0, 1)[..., None]
    rgb = np.array(LUZ, np.float32) + (np.array(MESA, np.float32) - np.array(LUZ, np.float32)) * t
    out = Image.fromarray(rgb.round().astype(np.uint8), 'RGB').convert('RGBA')
    if radius:
        mask = Image.new('L', (W, H), 0)
        ImageDraw.Draw(mask).rounded_rectangle((0, 0, W - 1, H - 1), radius=round(radius * W), fill=255)
        out.putalpha(mask)
    return out


def place(bg, side, center, angle=0):
    """Cola o personagem no fundo `bg` (já ampliado). `side` é a altura do personagem."""
    a = art()
    h = round(side)
    w = round(a.size[0] * h / a.size[1])
    p = a.resize((w, h), Image.LANCZOS)
    if angle:
        p = p.rotate(angle, resample=Image.BICUBIC, expand=True)
    layer = Image.new('RGBA', bg.size, (0, 0, 0, 0))
    layer.alpha_composite(p, (round(center[0] - p.size[0] / 2), round(center[1] - p.size[1] / 2)))
    if bg.getchannel('A').getextrema()[0] < 255:  # nada passa da borda arredondada
        layer.putalpha(Image.composite(layer.getchannel('A'), Image.new('L', bg.size, 0), bg.getchannel('A')))
    out = bg.copy()
    out.alpha_composite(layer)
    return out


def scene(size, note=0.8, radius=0.22, angle=0, dy=0.0):
    """Ícone completo: mesa + personagem. `note` é a altura do personagem em relação ao ícone."""
    bg = mesa(size, size, radius)
    W = size * SS
    out = place(bg, W * note, (W / 2, W / 2 + W * dy), angle)
    return out.resize((size, size), Image.LANCZOS)


def share():
    """Arte de compartilhar (1200 x 630): personagem + nome Migué + frase."""
    w, h = 1200, 630
    # Tudo no meio: alguns apps cortam a prévia num quadrado.
    bg = place(mesa(w, h), 330 * SS, (600 * SS, 205 * SS))
    out = bg.resize((w, h), Image.LANCZOS)
    d = ImageDraw.Draw(out)
    d.text((600, 500), 'Migué', font=font(120), fill=TEXTO, anchor='ms')
    d.text((600, 586), 'o jogo do impostor', font=font(44), fill=VERDE, anchor='ms')
    return out.convert('RGB')


if __name__ == '__main__':
    OUT.mkdir(exist_ok=True)
    big = scene(1024)
    big.save(OUT / 'icon-1024.png')
    big.resize((512, 512), Image.LANCZOS).save(OUT / 'icon-512.png')
    big.resize((192, 192), Image.LANCZOS).save(OUT / 'icon-192.png')
    # Ícone que o sistema recorta (Android, PWA): sem borda e com o personagem dentro da área segura.
    scene(512, note=0.62, radius=0).save(OUT / 'icon-maskable-512.png')
    # iPhone: sem transparência e sem borda (o próprio iOS arredonda).
    scene(180, note=0.78, radius=0).convert('RGB').save(OUT / 'apple-touch-icon.png')
    scene(32, note=0.9, radius=0.2).save(OUT / 'favicon-32.png')
    share().save(OUT / 'share.png')
    print('ícones do Migué gerados em icons/')
