from pathlib import Path
from tempfile import gettempdir

from PIL import Image, ImageDraw, ImageFilter, ImageFont, ImageOps


ROOT = Path(__file__).resolve().parents[1]
OUTPUT = ROOT / "store-assets"
ICON = ROOT / "public" / "icons" / "icon-128.png"
POPUP = Path(gettempdir()) / "tab-offloader-store-popup-source.png"
SITE_ICON = ROOT / "store-site" / "assets" / "icon-128.png"
FONT_ROOT = Path("C:/Windows/Fonts")

INK = "#211d5a"
DEEP_BLUE = "#211d5a"
SOFT_BLUE = "#f9eddd"
PAPER = "#f8faf9"
TEAL = "#42a99e"
ORANGE = "#ea6c13"
YELLOW = "#fddea1"


def font(name: str, size: int) -> ImageFont.FreeTypeFont:
    return ImageFont.truetype(FONT_ROOT / name, size)


def paste_shadowed(
    canvas: Image.Image, source: Image.Image, position: tuple[int, int], radius: int = 18
) -> None:
    x, y = position
    shadow = Image.new("RGBA", canvas.size, (0, 0, 0, 0))
    shadow_draw = ImageDraw.Draw(shadow)
    shadow_draw.rounded_rectangle(
        (x + 8, y + 12, x + source.width + 8, y + source.height + 12),
        radius=radius,
        fill=(15, 39, 55, 70),
    )
    canvas.alpha_composite(shadow.filter(ImageFilter.GaussianBlur(18)))
    canvas.alpha_composite(source, position)


def build_small_promo(icon: Image.Image) -> None:
    image = Image.new("RGB", (440, 280), SOFT_BLUE)
    draw = ImageDraw.Draw(image)
    draw.rounded_rectangle((20, 22, 148, 258), radius=30, fill=DEEP_BLUE)
    image.paste(icon.resize((112, 112)), (28, 72), icon.resize((112, 112)))
    draw.text((174, 50), "Tab Offloader", font=font("segoeuib.ttf", 35), fill=INK)
    draw.multiline_text(
        (174, 111),
        "RAM Saving\nTab Manager",
        font=font("segoeuib.ttf", 22),
        fill=DEEP_BLUE,
        spacing=5,
    )
    draw.text(
        (174, 202),
        "Pick up where you left off.",
        font=font("segoeui.ttf", 15),
        fill="#4b6472",
    )
    image.save(OUTPUT / "small-promo-440x280.png", optimize=True)


def build_marquee(icon: Image.Image) -> None:
    image = Image.new("RGB", (1400, 560), DEEP_BLUE)
    with Image.open(ROOT / "store-site" / "assets" / "tab-offloader-warehouse.png") as warehouse:
        image.paste(ImageOps.contain(warehouse, (1020, 560)), (380, 41))
    draw = ImageDraw.Draw(image)
    draw.rectangle((372, 41, 379, 518), fill=ORANGE)
    image.paste(icon.resize((112, 112)), (24, 71), icon.resize((112, 112)))
    draw.text((34, 207), "Tab Offloader", font=font("segoeuib.ttf", 46), fill=PAPER)
    draw.text((36, 267), "RAM Saving Tab Manager", font=font("segoeuib.ttf", 24), fill=YELLOW)
    draw.multiline_text(
        (36, 353),
        "Offload tabs.\nPick up where you left off.",
        font=font("segoeui.ttf", 25),
        fill=PAPER,
        spacing=8,
    )
    image.save(OUTPUT / "marquee-1400x560.png", optimize=True)


def build_popup_screenshot(icon: Image.Image) -> None:
    if not POPUP.exists():
        raise SystemExit("Capture the popup preview before building store media.")
    image = Image.new("RGBA", (1280, 800), SOFT_BLUE)
    draw = ImageDraw.Draw(image)
    draw.rounded_rectangle((0, 0, 525, 800), radius=0, fill=DEEP_BLUE)
    draw.rounded_rectangle((52, 56, 166, 170), radius=28, fill="#244e68")
    image.alpha_composite(icon.resize((96, 96)), (61, 65))
    draw.text((54, 215), "Offload tabs.", font=font("segoeuib.ttf", 43), fill=PAPER)
    draw.text((54, 268), "Pick up where you left off.", font=font("segoeuib.ttf", 33), fill=YELLOW)
    draw.multiline_text(
        (57, 350),
        "Offload one tab, a complete window,\n"
        "or the whole session. Restore the same\n"
        "structure later from a local archive.",
        font=font("segoeui.ttf", 23),
        fill="#d7e6ea",
        spacing=10,
    )
    draw.rounded_rectangle((56, 520, 215, 568), radius=16, fill=TEAL)
    draw.text((79, 532), "Tabs", font=font("segoeuib.ttf", 17), fill=INK)
    draw.rounded_rectangle((228, 520, 387, 568), radius=16, fill=ORANGE)
    draw.text((249, 532), "Windows", font=font("segoeuib.ttf", 17), fill=INK)
    draw.rounded_rectangle((56, 582, 215, 630), radius=16, fill=YELLOW)
    draw.text((77, 594), "Sessions", font=font("segoeuib.ttf", 17), fill=INK)
    popup = Image.open(POPUP).convert("RGBA")
    paste_shadowed(image, popup, (716, 100), radius=18)
    image.convert("RGB").save(OUTPUT / "popup-1280x800.png", optimize=True)


def main() -> None:
    try:
        OUTPUT.mkdir(parents=True, exist_ok=True)
        SITE_ICON.parent.mkdir(parents=True, exist_ok=True)
        icon = Image.open(ICON).convert("RGBA")
        icon.save(SITE_ICON, optimize=True)
        build_small_promo(icon)
        build_marquee(icon)
        build_popup_screenshot(icon)
    finally:
        POPUP.unlink(missing_ok=True)


if __name__ == "__main__":
    main()
