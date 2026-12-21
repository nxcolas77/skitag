"""Zeichnet die Better-Ski-Icons als SVG. Schrift: Anton (SIL Open Font License), als Pfade eingebettet.
Aufruf mit fontTools: python icon.py <Anton-Regular.ttf> <Zielordner>"""
import sys
from fontTools.ttLib import TTFont
from fontTools.pens.svgPathPen import SVGPathPen
F = TTFont(sys.argv[1]); G = F.getGlyphSet(); CM = F.getBestCmap(); CAP = 1760
def glyph(ch):
    g = G[CM[ord(ch)]]; p = SVGPathPen(G); g.draw(p); return p.getCommands(), g.width
def word(text, x, y, cap, sx=1.0, fill='#fff', special=None):
    """Setzt Text mit Grundlinie y. special: {Buchstabe: Funktion(x, y, cap, sx) -> (svg, breite)}"""
    s, out = cap / CAP, []
    for ch in text:
        if special and ch in special:
            svg, w = special[ch](x, y, cap, sx); out.append(svg); x += w; continue
        d, w = glyph(ch)
        out.append(f'<path transform="translate({x:.1f} {y:.1f}) scale({s*sx:.4f} {-s:.4f})" d="{d}" fill="{fill}"/>'); x += w * s * sx
    return ''.join(out), x
def board_b(col, bind):
    """B als Snowboard: linker Strich ist ein Board mit runden Enden und zwei Bindungen, die Bögen bleiben aus Anton"""
    def f(x, y, cap, sx):
        d, w = glyph('B'); s = cap / CAP; W = w * s * sx; top = y - cap
        sw = 330 * s * sx  # Breite des Strichs in Anton
        cid = f'b{int(x)}{int(y)}'
        svg = (f'<clipPath id="{cid}"><rect x="{x + sw*.62:.1f}" y="{top - 5:.1f}" width="{W:.1f}" height="{cap + 10:.1f}"/></clipPath>'
               f'<g clip-path="url(#{cid})"><path transform="translate({x:.1f} {y:.1f}) scale({s*sx:.4f} {-s:.4f})" d="{d}" fill="{col}"/></g>'
               f'<rect x="{x + 78*s*sx:.1f}" y="{top:.1f}" width="{sw:.1f}" height="{cap:.1f}" rx="{sw/2:.1f}" fill="{col}"/>')
        bx, bw = x + 78*s*sx + sw*.16, sw*.68
        for k in (.3, .7):
            bh = cap * .13; by = top + cap * k - bh / 2
            svg += (f'<rect x="{bx:.1f}" y="{by:.1f}" width="{bw:.1f}" height="{bh:.1f}" rx="{bw*.28:.1f}" fill="{bind}"/>'
                    f'<rect x="{bx + bw*.22:.1f}" y="{by + bh*.28:.1f}" width="{bw*.56:.1f}" height="{bh*.44:.1f}" rx="{bh*.2:.1f}" fill="{col}"/>')
        return svg, W + cap * .02
    return f
def skis(c1, c2, bind):
    def f(x, y, cap, sx):
        w = cap * .13; g = cap * .05; top = y - cap; out = ''
        for i, c in enumerate((c1, c2)):
            X = x + cap * .03 + i * (w + g)
            out += (f'<path d="M{X:.1f} {top + w*1.4:.1f} Q{X:.1f} {top:.1f} {X + w/2:.1f} {top:.1f} Q{X + w:.1f} {top:.1f} {X + w:.1f} {top + w*1.4:.1f}'
                    f' V{y - w*.5:.1f} Q{X + w:.1f} {y:.1f} {X + w/2:.1f} {y:.1f} Q{X:.1f} {y:.1f} {X:.1f} {y - w*.5:.1f} Z" fill="{c}"/>'
                    f'<rect x="{X + w*.18:.1f}" y="{top + cap*.5:.1f}" width="{w*.64:.1f}" height="{cap*.17:.1f}" rx="{w*.2:.1f}" fill="{bind}"/>')
        return out, cap * .03 * 2 + 2 * w + g
    return f
def wordmark(bg, ink, board, ski1, ski2, bind):
    sp = {'B': board_b(board, bind)}; si = {'I': skis(ski1, ski2, bind)}
    # Zeile 1 auf 860 px Breite, Zeile 2 ebenso breit und dadurch höher, wie in der Skizze
    _, w1 = word('BETTER', 0, 0, 100, special=sp); _, w2 = word('SKI', 0, 0, 100, special=si)
    c1 = 100 * 860 / w1; sx2 = 1.0; c2 = 100 * 860 / w2
    if c2 > 470: sx2 = c2 / 470; c2 = 470
    top = (1024 - c1 - c2 - 40) / 2
    a, _ = word('BETTER', 82, top + c1, c1, fill=ink, special=sp)
    b, _ = word('SKI', 82, top + c1 + 40 + c2, c2, sx2, fill=ink, special=si)
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024"><rect width="1024" height="1024" fill="{bg}"/>{a}{b}</svg>'
def mono(bg, ink, board, ski1, ski2, bind):
    sp = {'B': board_b(board, bind)}; si = {'I': skis(ski1, ski2, bind)}
    a, wa = word('B', 0, 0, 640, special=sp); b, wb = word('I', 0, 0, 640, special=si)
    x = (1024 - wa - wb - 30) / 2
    a, _ = word('B', x, 832, 640, special=sp); b, _ = word('I', x + wa + 30, 832, 640, special=si)
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024"><rect width="1024" height="1024" fill="{bg}"/>{a}{b}</svg>'
NAVY, ICE, RED = '#092F46', '#D6F2FF', '#FF3838'
V = {'a': wordmark('#000', '#fff', RED, '#fff', RED, '#000'),  # gewählt: schwarz, weißer und roter Ski
     'b': wordmark(NAVY, ICE, RED, '#fff', RED, NAVY),
     'c': mono(NAVY, ICE, RED, ICE, RED, NAVY)}
for k, v in V.items(): open(f'{sys.argv[2]}/icon-{k}.svg', 'w').write(v)
def logo():
    sp = {'B': board_b('var(--c3)', 'var(--hero)')}; si = {'I': skis('var(--c3)', 'currentColor', 'var(--bg)')}
    a, x = word('BETTER', 0, 100, 100, fill='currentColor', special=sp); b, x2 = word('SKI', x + 30, 100, 100, fill='currentColor', special=si)
    return f'<svg class="logo" viewBox="0 0 {x2:.0f} 100" role="img" aria-label="Better Ski">{a}{b}</svg>'
if len(sys.argv) > 3:
    open(sys.argv[3], 'w').write('// Erzeugt von tools/icon.py, Schrift Anton (SIL Open Font License)\nexport const LOGO = `' + logo() + '`;\n')
