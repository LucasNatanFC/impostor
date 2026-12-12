# Gera o ícone e a tela de abertura do Android a partir dos ícones do site (icons/).
#   python3 tools/android-icons.py   (precisa do Pillow e do NumPy: pip install pillow numpy)
# Rode depois de tools/migue-icons.py sempre que o ícone mudar.
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw
import importlib.util

ROOT = Path(__file__).resolve().parent.parent
RES = ROOT / 'android/app/src/main/res'
MESA = (0x1b, 0x18, 0x23)

icon = Image.open(ROOT / 'icons/icon-512.png').convert('RGBA')           # quadrado arredondado
full = Image.open(ROOT / 'icons/icon-maskable-512.png').convert('RGBA')  # sem borda, post-its na área segura

DENS = {'mdpi': 1, 'hdpi': 1.5, 'xhdpi': 2, 'xxhdpi': 3, 'xxxhdpi': 4}

def circle(im):
    mask = Image.new('L', im.size, 0)
    ImageDraw.Draw(mask).ellipse((0, 0, im.size[0] - 1, im.size[1] - 1), fill=255)
    out = Image.new('RGBA', im.size, (0, 0, 0, 0))
    out.paste(im, (0, 0), mask)
    return out

for d, k in DENS.items():
    legacy = round(48 * k)
    icon.resize((legacy, legacy), Image.LANCZOS).save(RES / f'mipmap-{d}/ic_launcher.png')
    circle(full.resize((legacy, legacy), Image.LANCZOS)).save(RES / f'mipmap-{d}/ic_launcher_round.png')
    # Ícone adaptável: camada de 108 dp; o Android mostra só os 72 dp do meio.
    layer = round(108 * k)
    inner = round(72 * k)
    # A borda da camada continua a cor da beirada do ícone, sem linha reta visível.
    off = (layer - inner) // 2
    small = np.asarray(full.resize((inner, inner), Image.LANCZOS))
    padded = np.pad(small, ((off, layer - inner - off), (off, layer - inner - off), (0, 0)), mode='edge')
    Image.fromarray(padded, 'RGBA').save(RES / f'mipmap-{d}/ic_launcher_foreground.png')

# Abertura (Android 11 ou anterior): mesa escura com o ícone e o nome Migué embaixo,
# nos tamanhos que já existiam. (No Android 12 ou mais novo o sistema mostra só o ícone.)
spec = importlib.util.spec_from_file_location('migue', ROOT / 'tools/migue-icons.py')
migue = importlib.util.module_from_spec(spec)
spec.loader.exec_module(migue)
for png in sorted(RES.glob('drawable*/splash.png')):
    w, h = Image.open(png).size
    side = round(min(w, h) * 0.34)
    out = Image.new('RGBA', (w, h), MESA + (255,))
    ic = icon.resize((side, side), Image.LANCZOS)
    top = (h - side) // 2 - round(side * 0.18)
    out.alpha_composite(ic, ((w - side) // 2, top))
    d = ImageDraw.Draw(out)
    d.text((w / 2, top + side + side * 0.42), 'Migué', font=migue.font(round(side * 0.36)),
           fill=(0xf6, 0xf1, 0xff), anchor='ms')
    out.convert('RGB').save(png)

(RES / 'values/ic_launcher_background.xml').write_text(
    '<?xml version="1.0" encoding="utf-8"?>\n<resources>\n'
    '    <color name="ic_launcher_background">#1B1823</color>\n</resources>\n')
print('ícones e abertura do Android gerados')
