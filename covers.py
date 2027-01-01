# Draws the 1200x630 link cards: content/cover.png and one per post.
import math, pathlib, re, datetime
from PIL import Image, ImageDraw, ImageFont, ImageOps

font = lambda f, s: ImageFont.truetype(f'assets/{f}.woff2', s)

def runs(text, f):
    # The main fonts have no Devanagari, so those stretches use the Hindi font.
    weight = 'b' if f.path.endswith('b.woff2') else 'r'
    for i, part in enumerate(re.split(r'([\u0900-\u097F\u200c\u200d]+)', text)):
        if part:
            yield part, font(f'hi-{weight}', f.size) if i % 2 else f

def width(d, text, f):
    return sum(d.textlength(part, font=face) for part, face in runs(text, f))

def write(d, xy, text, fill, f, anchor='la'):
    x, y = xy
    if anchor == 'mm':
        x, y = x - width(d, text, f) / 2, y + f.size * .35
    else:
        y += f.getmetrics()[0]
    for part, face in runs(text, f):
        d.text((x, y), part, fill, face, anchor='ls')
        x += d.textlength(part, font=face)

def glow(img, x, y, radius, color, strength):
    mask = Image.radial_gradient('L').point(lambda v: int(max(0, 255 - v * 1.42) * strength))
    mask = mask.resize((radius * 2, radius * 2))
    img.paste(Image.new('RGB', mask.size, color), (x - radius, y - radius), mask)

def wrap(d, text, f, lines):
    out = ['']
    for word in text.split():
        trial = (out[-1] + ' ' + word).strip()
        if width(d, trial, f) <= 1040 or not out[-1]:
            out[-1] = trial
        else:
            out.append(word)
    if len(out) > lines:
        out = out[:lines]
        out[-1] = out[-1].rsplit(' ', 1)[0] + '…'
    return out

def card(path, label, title, subtitle='', meta='@nish.ch', centre=False):
    img = Image.new('RGB', (1200, 630), '#100d2b')
    glow(img, 80, 40, 650, '#5b45ff', .8)
    glow(img, 1150, 620, 600, '#e0568f', .7)
    d = ImageDraw.Draw(img)
    write(d, (80, 70), label, '#bdb8e0', font('r', 30))
    y = 170
    if centre:
        write(d, (600, 300), title, '#f6f3ff', font('b', 68), anchor='mm')
    for line in [] if centre else wrap(d, title, font('b', 68), 2):
        write(d, (80, y), line, '#f6f3ff', font('b', 68))
        y += 82
    for line in wrap(d, subtitle, font('r', 34), 2):
        write(d, (80, y + 14), line, '#d5d1ee', font('r', 34))
        y += 46
    ring = Image.new('RGB', (384, 384), '#5b45ff')
    rd = ImageDraw.Draw(ring)
    for a in range(360):
        t = (1 - math.cos(math.radians(a))) / 2
        rd.pieslice((-40, -40, 424, 424), a, a + 2, tuple(int(p + (q - p) * t) for p, q in zip((91, 69, 255), (224, 86, 143))))
    photo = ImageOps.fit(Image.open('content/myself.jpg').convert('RGB'), (352, 352))
    mask = Image.new('L', (352, 352))
    ImageDraw.Draw(mask).ellipse((0, 0, 351, 351), fill=255)
    ring.paste(photo, (16, 16), mask)
    outer = Image.new('L', (384, 384))
    ImageDraw.Draw(outer).ellipse((0, 0, 383, 383), fill=255)
    size = (96, 96)
    img.paste(ring.resize(size, Image.LANCZOS), (80, 472), outer.resize(size, Image.LANCZOS))
    write(d, (198, 480), 'Nishant Mandal', '#f6f3ff', font('b', 34))
    write(d, (198, 528), meta, '#d5d1ee', font('r', 28))
    img.save(path, optimize=True)

card('content/cover.png', 'nish.ch', 'अन्वेषक', centre=True)
pathlib.Path('content/covers').mkdir(exist_ok=True)
for post in pathlib.Path('_posts').glob('*.m*'):
    _, front, body = post.read_text().split('---', 2)
    meta = dict(re.findall(r'^(\w+):\s*(.+?)\s*$', front, re.M))
    date, slug = post.stem[:10], post.stem[11:]
    day = datetime.date.fromisoformat(date)
    plain = re.sub(r'[#*_`>]|\[|\]\([^)]*\)', '', body).strip()
    card(f'content/covers/{slug}.png', 'nish.ch · blog', meta.get('title', slug).strip('"\''),
         meta.get('description', plain.split('\n')[0]).strip('"\''),
         f'{day.day} {day:%b %Y} · {max(1, math.ceil(len(plain.split()) / 200))} min read')
