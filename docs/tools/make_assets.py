"""Generates the FinTrack logo (SVG + PNG) from ONE geometry definition so app, store and website always match.
Run:  python docs/tools/make_assets.py <app_dir> <website_dir>"""
import math, os, sys
from PIL import Image, ImageDraw, ImageFont

APP = sys.argv[1] if len(sys.argv) > 1 else '.'
WEB = sys.argv[2] if len(sys.argv) > 2 else None
MID_TOP, MID_BOT = (7, 11, 20), (16, 28, 58)      # midnight black -> deep navy
BLUES = ['#1E4FD8', '#2F6BFF', '#5B8DFF']          # electric blue
ORANGE = '#FF7A2F'                                  # sunset orange
DY = 28
BARS = [(250, 160), (442, 250), (634, 340)]         # (x, height)  width 140, baseline 790
BW, BASE, BR = 140, 790 + DY, 34
PTS = [(225, 520 + DY), (410, 415 + DY), (530, 470 + DY), (790, 205 + DY)]
SW = 46
u = (PTS[-1][0] - PTS[-2][0], PTS[-1][1] - PTS[-2][1]); L = math.hypot(*u); u = (u[0] / L, u[1] / L); n = (-u[1], u[0])
end = PTS[-1]; tip = (end[0] + u[0] * 64, end[1] + u[1] * 64); bc = (end[0] - u[0] * 6, end[1] - u[1] * 6)
HEAD = [tip, (bc[0] + n[0] * 74, bc[1] + n[1] * 74), (bc[0] - n[0] * 74, bc[1] - n[1] * 74)]

def hexrgb(h): h = h.lstrip('#'); return tuple(int(h[i:i + 2], 16) for i in (0, 2, 4))

def draw_mark(img, scale=1.0, mono=None, ss=4):
    """Draw bars + arrow onto an RGBA image (size S*ss). scale is about the canvas centre."""
    S = img.size[0] // ss; d = ImageDraw.Draw(img)
    def T(p): return ((512 + (p[0] - 512) * scale) * S / 1024 * ss, (512 + (p[1] - 512) * scale) * S / 1024 * ss)
    k = scale * S / 1024 * ss
    for (x, h), col in zip(BARS, BLUES):
        x0, y0 = T((x, BASE - h)); x1, y1 = T((x + BW, BASE))
        d.rounded_rectangle([x0, y0, x1, y1], radius=BR * k, fill=hexrgb(mono or col))
    o = hexrgb(mono or ORANGE); pts = [T(p) for p in PTS]
    for a, b in zip(pts, pts[1:]): d.line([a, b], fill=o, width=int(SW * k))
    for p in pts: r = SW * k / 2; d.ellipse([p[0] - r, p[1] - r, p[0] + r, p[1] + r], fill=o)
    d.polygon([T(p) for p in HEAD], fill=o)

def gradient_tile(S, radius=0, ss=4):
    W = S * ss; img = Image.new('RGBA', (W, W))
    px = ImageDraw.Draw(img)
    for y in range(W):
        t = y / (W - 1); c = tuple(int(MID_TOP[i] + (MID_BOT[i] - MID_TOP[i]) * t) for i in range(3)); px.line([(0, y), (W, y)], fill=c + (255,))
    if radius:
        mask = Image.new('L', (W, W), 0); ImageDraw.Draw(mask).rounded_rectangle([0, 0, W, W], radius=radius * ss * S / 1024, fill=255)
        out = Image.new('RGBA', (W, W), (0, 0, 0, 0)); out.paste(img, (0, 0), mask); img = out
    return img

def finish(img, S, ss=4): return img.resize((S, S), Image.LANCZOS)
def save(img, path): os.makedirs(os.path.dirname(path), exist_ok=True); img.save(path, optimize=True); print('wrote', path)

def font(sz, bold=True):
    for p in ['/usr/share/fonts/opentype/inter/Inter-Bold.otf', '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', '/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf']:
        if os.path.exists(p): return ImageFont.truetype(p, sz)
    return ImageFont.load_default()

# ---- app icons
t = gradient_tile(1024); draw_mark(t, 1.0); icon = finish(t, 1024).convert('RGB')
save(icon, f'{APP}/assets/icon.png')
fg = Image.new('RGBA', (4096, 4096), (0, 0, 0, 0)); draw_mark(fg, 0.74); save(finish(fg, 1024), f'{APP}/assets/adaptive-icon.png')
mono = Image.new('RGBA', (4096, 4096), (0, 0, 0, 0)); draw_mark(mono, 0.74, mono='#FFFFFF'); save(finish(mono, 1024), f'{APP}/assets/adaptive-icon-monochrome.png')
sp = Image.new('RGBA', (4096, 4096), (0, 0, 0, 0)); draw_mark(sp, 0.9); save(finish(sp, 1024), f'{APP}/assets/splash-icon.png')
ni = Image.new('RGBA', (4096, 4096), (0, 0, 0, 0)); draw_mark(ni, 1.18, mono='#FFFFFF'); save(finish(ni, 1024).resize((96, 96), Image.LANCZOS), f'{APP}/assets/notification-icon.png')
save(finish(gradient_tile(1024, radius=224).copy(), 1024).convert('RGBA') if False else icon.resize((48, 48), Image.LANCZOS), f'{APP}/assets/favicon.png')
rt = gradient_tile(512, radius=112, ss=4); draw_mark(rt, 1.0); play = finish(rt, 512); save(play, f'{APP}/store/play-icon-512.png')

# ---- Play feature graphic 1024x500
def banner(W, H, title, sub, path):
    ss = 2; img = Image.new('RGBA', (W * ss, H * ss)); px = ImageDraw.Draw(img)
    for y in range(H * ss):
        tt = y / (H * ss - 1); px.line([(0, y), (W * ss, y)], fill=tuple(int(MID_TOP[i] + (MID_BOT[i] - MID_TOP[i]) * tt) for i in range(3)) + (255,))
    m = Image.new('RGBA', (1024 * 2, 1024 * 2), (0, 0, 0, 0)); draw_mark(m, 1.0, ss=2)
    size = int(H * 0.82 * ss); m = m.resize((size, size), Image.LANCZOS); img.alpha_composite(m, (int(W * 0.06 * ss), int((H * ss - size) / 2)))
    d = ImageDraw.Draw(img); x = int(W * 0.06 * ss) + size + int(W * 0.03 * ss)
    room = W * ss - x - int(W * 0.05 * ss)
    def fit(txt, size):
        while size > 8 and d.textlength(txt, font=font(size)) > room: size -= 2
        return font(size)
    d.text((x, int(H * 0.28 * ss)), title, font=fit(title, int(H * 0.19 * ss)), fill=(234, 240, 255))
    d.text((x, int(H * 0.56 * ss)), sub, font=fit(sub, int(H * 0.07 * ss)), fill=(143, 160, 196))
    d.rounded_rectangle([x, int(H * 0.72 * ss), x + int(W * 0.10 * ss), int(H * 0.735 * ss)], radius=6, fill=hexrgb(ORANGE))
    save(img.resize((W, H), Image.LANCZOS).convert('RGB'), path)
banner(1024, 500, 'FinTrack', 'Your money. Your Google Sheet.', f'{APP}/store/play-feature-graphic-1024x500.png')

# ---- SVGs
def svg_mark(extra=''):
    bars = ''.join(f'<rect x="{x}" y="{BASE - h}" width="{BW}" height="{h}" rx="{BR}" fill="{c}"/>' for (x, h), c in zip(BARS, BLUES))
    pl = ' '.join(f'{x},{y}' for x, y in PTS); hd = ' '.join(f'{x:.1f},{y:.1f}' for x, y in HEAD)
    return f'{bars}<polyline points="{pl}" fill="none" stroke="{ORANGE}" stroke-width="{SW}" stroke-linecap="round" stroke-linejoin="round"/><polygon points="{hd}" fill="{ORANGE}" stroke="{ORANGE}" stroke-width="6" stroke-linejoin="round"/>'
grad = f'<defs><linearGradient id="bg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="rgb{MID_TOP}"/><stop offset="1" stop-color="rgb{MID_BOT}"/></linearGradient></defs>'
tile_svg = f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024" role="img" aria-label="FinTrack logo">{grad}<rect width="1024" height="1024" rx="224" fill="url(#bg)"/>{svg_mark()}</svg>'
mark_svg = f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="150 130 760 760" role="img" aria-label="FinTrack logo">{svg_mark()}</svg>'
horiz = (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1500 400" role="img" aria-label="FinTrack"><g transform="translate(0,0) scale(0.39)">{grad}<rect width="1024" height="1024" rx="224" fill="url(#bg)"/>{svg_mark()}</g>'
         '<text x="440" y="262" font-family="Inter,Segoe UI,Helvetica,Arial,sans-serif" font-size="190" font-weight="700" fill="#EAF0FF" letter-spacing="-4">Fin<tspan fill="#5B8DFF">Track</tspan></text></svg>')
os.makedirs(f'{APP}/assets/brand', exist_ok=True)
for name, content in [('logo-icon.svg', tile_svg), ('logo-mark.svg', mark_svg), ('logo-horizontal.svg', horiz)]:
    open(f'{APP}/assets/brand/{name}', 'w').write(content)
if WEB:
    os.makedirs(f'{WEB}/assets', exist_ok=True)
    for name, content in [('logo-icon.svg', tile_svg), ('logo-mark.svg', mark_svg), ('logo-horizontal.svg', horiz), ('favicon.svg', tile_svg)]:
        open(f'{WEB}/assets/{name}', 'w').write(content)
    save(play.resize((180, 180), Image.LANCZOS), f'{WEB}/assets/apple-touch-icon.png'); save(play, f'{WEB}/assets/logo-512.png')
    banner(1200, 630, 'FinTrack', 'Your money. Your Google Sheet.', f'{WEB}/assets/og-image.png')
