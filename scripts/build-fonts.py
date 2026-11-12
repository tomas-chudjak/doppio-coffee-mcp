#!/usr/bin/env python3
"""Vloží písmo Gilroy do widgetu ako woff2 (base64) orezané na latinku so slovenskými znakmi.

Gilroy je licencované písmo, preto sa vygenerovaný CSS súbor necommituje (je v .gitignore).
Ak zdrojové písma chýbajú alebo nie je nainštalovaný fontTools, zapíše sa prázdny súbor
a widget použije Arial, oficiálnu náhradu z manuálu.

Použitie: python3 scripts/build-fonts.py <cieľový.css>
"""

import base64
import io
import pathlib
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
FONTS = ROOT.parent.parent / "DOPPIO-Design-System" / "fonts"
WEIGHTS = {500: "Medium", 600: "SemiBold", 700: "Bold", 800: "ExtraBold"}
# Základná latinka, Latin-1, Latin Extended-A (č, ď, ľ, ň, ŕ, ť, ž ...), typografické znaky, €, −.
UNICODES = (
    list(range(0x20, 0x7F))
    + list(range(0xA0, 0x180))
    + list(range(0x2010, 0x2027))
    + [0x2030, 0x2039, 0x203A, 0x20AC, 0x2212]
)


def main() -> None:
    target = pathlib.Path(sys.argv[1])
    target.parent.mkdir(parents=True, exist_ok=True)
    try:
        from fontTools import subset
        from fontTools.ttLib import TTFont
    except ImportError:
        target.write_text("/* fontTools chýba: widget použije Arial */\n", encoding="utf-8")
        print("build-fonts: fontTools nie je nainštalovaný, použije sa Arial")
        return

    rules = []
    for weight, name in WEIGHTS.items():
        source = FONTS / f"Gilroy-{name}.ttf"
        if not source.exists():
            target.write_text(f"/* {source.name} chýba: widget použije Arial */\n", encoding="utf-8")
            print(f"build-fonts: chýba {source}, použije sa Arial")
            return
        font = TTFont(source)
        options = subset.Options()
        options.flavor = "woff2"
        options.layout_features = ["kern", "liga"]
        options.drop_tables += ["FFTM"]
        subsetter = subset.Subsetter(options)
        subsetter.populate(unicodes=UNICODES)
        subsetter.subset(font)
        buffer = io.BytesIO()
        font.flavor = "woff2"
        font.save(buffer)
        data = base64.b64encode(buffer.getvalue()).decode("ascii")
        rules.append(
            "@font-face{font-family:'Gilroy';font-style:normal;font-display:swap;"
            f"font-weight:{weight};src:url(data:font/woff2;base64,{data}) format('woff2');}}"
        )
    target.write_text("\n".join(rules) + "\n", encoding="utf-8")
    print(f"build-fonts: {len(rules)} rezy Gilroy, {target.stat().st_size // 1024} kB")


if __name__ == "__main__":
    main()
