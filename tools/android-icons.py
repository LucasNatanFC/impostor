# Gera o ícone e a tela de abertura do Android a partir dos ícones do site (icons/).
#   python3 tools/android-icons.py   (precisa de: pip install pillow numpy fonttools brotli)
# Rode depois de tools/migue-icons.py sempre que o ícone mudar.
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw
import importlib.util

ROOT = Path(__file__).resolve().parent.parent
RES = ROOT / 'android/app/src/main/res'
MESA = (0x0e, 0x10, 0x20)

icon = Image.open(ROOT / 'icons/icon-512.png').convert('RGBA')           # quadrado arredondado
full = Image.open(ROOT / 'icons/icon-maskable-512.png').convert('RGBA')  # sem borda, personagem na área segura
# Ícone adaptável: personagem maior (o Android mostra 72 dp de 108; a área segura é o círculo de 66 dp).
spec = importlib.util.spec_from_file_location('migue', ROOT / 'tools/migue-icons.py')
migue = importlib.util.module_from_spec(spec)
spec.loader.exec_module(migue)
adaptive = migue.scene(512, note=0.85, radius=0)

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
    small = np.asarray(adaptive.resize((inner, inner), Image.LANCZOS))
    padded = np.pad(small, ((off, layer - inner - off), (off, layer - inner - off), (0, 0)), mode='edge')
    Image.fromarray(padded, 'RGBA').save(RES / f'mipmap-{d}/ic_launcher_foreground.png')

# Abertura (Android 11 ou anterior): mesa escura com o ícone e o nome Migué embaixo,
# nos tamanhos que já existiam. (No Android 12 ou mais novo o sistema mostra só o ícone.)
for png in sorted(RES.glob('drawable*/splash.png')):
    w, h = Image.open(png).size
    side = round(min(w, h) * 0.30)
    top = (h - side) // 2 - round(side * 0.2)
    # Só o personagem sobre a mesa lisa (sem a placa arredondada do ícone).
    flat = Image.new('RGBA', (w * migue.SS, h * migue.SS), MESA + (255,))
    flat = migue.place(flat, side * migue.SS, (w * migue.SS / 2, (top + side / 2) * migue.SS))
    out = flat.resize((w, h), Image.LANCZOS)
    d = ImageDraw.Draw(out)
    d.text((w / 2, top + side + side * 0.42), 'Migué', font=migue.font(round(side * 0.36)),
           fill=(0xf2, 0xf3, 0xfa), anchor='ms')
    out.convert('RGB').save(png)

(RES / 'values/ic_launcher_background.xml').write_text(
    '<?xml version="1.0" encoding="utf-8"?>\n<resources>\n'
    '    <color name="ic_launcher_background">#0E1020</color>\n</resources>\n')
print('ícones e abertura do Android gerados')
