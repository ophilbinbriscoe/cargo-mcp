"""Optional fixture regeneration: Python fonttools==4.60.1 (not runtime tooling).
All glyph geometry is original test data, with no imported font or client asset.
"""
from pathlib import Path
from fontTools.fontBuilder import FontBuilder
from fontTools.pens.ttGlyphPen import TTGlyphPen
root = Path(__file__).resolve().parents[1]
builder = FontBuilder(1000, isTTF=True)
builder.setupGlyphOrder(['.notdef', 'space', 'A'])
builder.setupCharacterMap({32:'space', 65:'A'})
glyphs = {}
for name in ['.notdef', 'space', 'A']:
    pen = TTGlyphPen(None)
    if name != 'space':
        pen.moveTo((80,0)); pen.lineTo((420,0)); pen.lineTo((420,700)); pen.lineTo((80,700)); pen.closePath()
    glyphs[name] = pen.glyph()
builder.setupGlyf(glyphs)
builder.setupHorizontalMetrics({name:(500,0) for name in glyphs})
builder.setupHorizontalHeader(ascent=800, descent=-200)
builder.setupNameTable({'familyName':'MCP Fixture','styleName':'Regular','uniqueFontIdentifier':'MCPFixture-Regular-1','fullName':'MCP Fixture Regular','psName':'MCPFixture-Regular','version':'Version 1.0'})
builder.setupOS2(sTypoAscender=800, sTypoDescender=-200, usWinAscent=800, usWinDescent=200)
builder.setupPost(); builder.setupMaxp()
builder.font['head'].created = builder.font['head'].modified = 3760128000
builder.save(root/'test/fixtures/mcp-fixture.ttf')
builder.font.flavor = 'woff'
builder.save(root/'test/fixtures/mcp-fixture.woff')
