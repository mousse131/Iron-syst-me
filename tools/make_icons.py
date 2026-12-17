# Génère les icônes PWA (PNG) avec cairo. Usage : python3 tools/make_icons.py
import cairocffi as cairo, math, os
OUT = os.path.join(os.path.dirname(__file__), '..', 'public', 'icons')

def hexagon(ctx, cx, cy, r):
    for i in range(6):
        a = math.radians(60 * i - 90)
        (ctx.move_to if i == 0 else ctx.line_to)(cx + r * math.cos(a), cy + r * math.sin(a))
    ctx.close_path()

def draw(size, maskable):
    s = cairo.ImageSurface(cairo.FORMAT_ARGB32, size, size)
    c = cairo.Context(s)
    # fond
    g = cairo.RadialGradient(size/2, size*0.3, 0, size/2, size/2, size*0.75)
    g.add_color_stop_rgb(0, 0.07, 0.10, 0.17); g.add_color_stop_rgb(1, 0.02, 0.03, 0.05)
    if maskable:
        c.rectangle(0, 0, size, size)
    else:
        r = size * 0.22
        c.new_sub_path(); c.arc(size-r, r, r, -math.pi/2, 0); c.arc(size-r, size-r, r, 0, math.pi/2)
        c.arc(r, size-r, r, math.pi/2, math.pi); c.arc(r, r, r, math.pi, 1.5*math.pi); c.close_path()
    c.set_source(g); c.fill()
    k = 0.62 if maskable else 0.78       # zone de sécurité maskable
    R = size * 0.5 * k
    cx = cy = size / 2
    # halo
    halo = cairo.RadialGradient(cx, cy, R*0.2, cx, cy, R*1.25)
    halo.add_color_stop_rgba(0, 0.18, 0.49, 0.96, 0.35); halo.add_color_stop_rgba(1, 0.18, 0.49, 0.96, 0)
    c.set_source(halo); c.paint()
    # hexagone
    hexagon(c, cx, cy, R)
    c.set_source_rgba(0.18, 0.49, 0.96, 0.14); c.fill_preserve()
    c.set_line_width(size * 0.022); c.set_source_rgb(0.42, 0.74, 1.0); c.stroke()
    hexagon(c, cx, cy, R * 0.74)
    c.set_line_width(size * 0.008); c.set_source_rgba(0.42, 0.74, 1.0, 0.45); c.stroke()
    # haltère stylisée
    c.set_source_rgb(0.95, 0.97, 0.99)
    bw = R * 1.05; bh = R * 0.11
    c.rectangle(cx - bw/2, cy - bh/2, bw, bh); c.fill()
    for sgn in (-1, 1):
        for off, h, w in ((0.30, 0.78, 0.13), (0.48, 0.52, 0.11)):
            x = cx + sgn * R * off
            c.rectangle(x - R*w/2, cy - R*h/2, R*w, R*h)
    c.set_source_rgb(0.18, 0.49, 0.96); c.fill()
    s.write_to_png(os.path.join(OUT, f"icon-{'maskable-' if maskable else ''}{size}.png"))

for sz in (192, 512):
    draw(sz, False)
draw(512, True)
draw(180, False)
print('ok')
