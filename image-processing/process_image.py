#!/usr/bin/env python3
"""
CatCompanion - Photo-to-Character Image Processor
Removes image background (using optional rembg, with a Pillow-only border-flood-fill
fallback), extracts dominant fur colors, applies cartoon / pixel-art / natural styling,
and outputs a clean transparent PNG cutout ready for sprite generation.
"""

from __future__ import annotations

import argparse
import collections
import colorsys
import json
import math
import sys
from pathlib import Path
from typing import Dict, List, Tuple

from PIL import Image, ImageEnhance, ImageFilter, ImageOps


def _color_distance(a: Tuple[int, int, int], b: Tuple[int, int, int]) -> float:
    return math.sqrt((a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2)


def _sample_border_colors(img: Image.Image, step: int = 8) -> List[Tuple[int, int, int]]:
    rgb = img.convert("RGB")
    w, h = rgb.size
    px = rgb.load()
    samples: List[Tuple[int, int, int]] = []
    for x in range(0, w, max(1, step)):
        samples.append(px[x, 0])
        samples.append(px[x, h - 1])
    for y in range(0, h, max(1, step)):
        samples.append(px[0, y])
        samples.append(px[w - 1, y])
    return samples


def remove_background_rembg(img: Image.Image) -> Image.Image | None:
    """Use optional rembg if installed; return None if unavailable."""
    try:
        from rembg import remove  # type: ignore
    except Exception:
        return None
    result = remove(img.convert("RGBA"))
    if isinstance(result, Image.Image):
        return result.convert("RGBA")
    from io import BytesIO
    return Image.open(BytesIO(result)).convert("RGBA")


def remove_background_floodfill(img: Image.Image, tolerance: float = 42.0) -> Image.Image:
    """Pure Pillow border-seeded flood-fill background removal with soft edge feathering."""
    rgba = img.convert("RGBA")
    w, h = rgba.size
    px = rgba.load()

    border_samples = _sample_border_colors(rgba, step=max(1, min(w, h) // 32))
    # Average nearest border clusters by quantizing slightly
    buckets: collections.Counter[Tuple[int, int, int]] = collections.Counter()
    for r, g, b in border_samples:
        buckets[(r // 16 * 16, g // 16 * 16, b // 16 * 16)] += 1
    bg_refs = [col for col, _ in buckets.most_common(4)]

    visited = bytearray(w * h)
    mask = bytearray(w * h)  # 1 = background
    queue: collections.deque[Tuple[int, int]] = collections.deque()

    def is_bg_color(rgb: Tuple[int, int, int]) -> bool:
        return any(_color_distance(rgb, ref) <= tolerance for ref in bg_refs)

    for x in range(w):
        for y in (0, h - 1):
            idx = y * w + x
            if not visited[idx]:
                visited[idx] = 1
                queue.append((x, y))
    for y in range(h):
        for x in (0, w - 1):
            idx = y * w + x
            if not visited[idx]:
                visited[idx] = 1
                queue.append((x, y))

    while queue:
        x, y = queue.popleft()
        r, g, b, a = px[x, y]
        if a < 16 or is_bg_color((r, g, b)):
            mask[y * w + x] = 1
            for nx, ny in ((x - 1, y), (x + 1, y), (x, y - 1), (x, y + 1)):
                if 0 <= nx < w and 0 <= ny < h:
                    nidx = ny * w + nx
                    if not visited[nidx]:
                        visited[nidx] = 1
                        queue.append((nx, ny))

    # Build smooth alpha mask
    alpha_img = Image.new("L", (w, h), 255)
    apx = alpha_img.load()
    for y in range(h):
        row = y * w
        for x in range(w):
            if mask[row + x]:
                apx[x, y] = 0
            else:
                apx[x, y] = px[x, y][3]

    # Soften jagged edges slightly without eroding the subject
    feathered = alpha_img.filter(ImageFilter.GaussianBlur(radius=1.0))
    rgba.putalpha(feathered)
    return rgba


def crop_to_subject(img: Image.Image, pad_ratio: float = 0.06) -> Image.Image:
    alpha = img.split()[3]
    bbox = alpha.point(lambda p: 255 if p > 20 else 0).getbbox()
    if not bbox:
        return img
    x0, y0, x1, y1 = bbox
    w, h = img.size
    pad = int(max(x1 - x0, y1 - y0) * pad_ratio)
    x0 = max(0, x0 - pad)
    y0 = max(0, y0 - pad)
    x1 = min(w, x1 + pad)
    y1 = min(h, y1 + pad)
    return img.crop((x0, y0, x1, y1))


def _rgb_to_hex(rgb: Tuple[int, int, int]) -> str:
    return f"#{rgb[0]:02x}{rgb[1]:02x}{rgb[2]:02x}"


def extract_fur_palette(img: Image.Image) -> Dict[str, str]:
    small = img.copy()
    small.thumbnail((96, 96), Image.Resampling.LANCZOS)
    px = small.convert("RGBA").getdata()
    buckets: collections.Counter[Tuple[int, int, int]] = collections.Counter()
    for r, g, b, a in px:
        if a < 140:
            continue
        # Mild quantization for stable fur grouping
        buckets[(r // 24 * 24 + 12, g // 24 * 24 + 12, b // 24 * 24 + 12)] += 1

    if not buckets:
        return {
            "primary": "#c78d59",
            "secondary": "#8c5c34",
            "belly": "#f4eadc",
            "earInner": "#e6a4a4",
            "outline": "#3a2c24",
        }

    most = [c for c, _ in buckets.most_common(6)]
    primary = most[0]
    secondary = most[1] if len(most) > 1 else tuple(max(0, int(c * 0.72)) for c in primary)
    for cand in most[1:]:
        if _color_distance(cand, primary) > 48:
            secondary = cand
            break

    # Derive a warm belly tint and dark outline
    h, s, v = colorsys.rgb_to_hsv(primary[0] / 255.0, primary[1] / 255.0, primary[2] / 255.0)
    belly_rgb = tuple(int(c * 255) for c in colorsys.hsv_to_rgb(h, max(0.05, s * 0.35), min(0.97, max(0.86, v + 0.25))))
    outline_rgb = tuple(int(c * 255) for c in colorsys.hsv_to_rgb(h, min(0.55, s + 0.1), min(0.24, max(0.14, v * 0.32))))

    return {
        "primary": _rgb_to_hex(primary),
        "secondary": _rgb_to_hex(secondary),
        "belly": _rgb_to_hex(belly_rgb),
        "earInner": "#e8a5a8",
        "outline": _rgb_to_hex(outline_rgb),
    }


def apply_style(img: Image.Image, style: str) -> Image.Image:
    rgba = img.convert("RGBA")
    alpha = rgba.split()[3]

    if style == "pixel":
        # Downscale cleanly with NEAREST for unmistakable pixel-art charm
        target = 40
        ratio = target / max(rgba.size)
        nw = max(12, int(rgba.width * ratio))
        nh = max(12, int(rgba.height * ratio))
        tiny = rgba.resize((nw, nh), Image.Resampling.BILINEAR)
        rgb = tiny.convert("RGB").quantize(colors=14, method=Image.Quantize.MEDIANCUT).convert("RGBA")
        rgb.putalpha(tiny.split()[3].point(lambda p: 255 if p > 110 else 0))
        out = rgb.resize((rgba.width, rgba.height), Image.Resampling.NEAREST)
        return out

    if style == "cartoon":
        smooth = rgba.convert("RGB").filter(ImageFilter.SMOOTH_MORE)
        smooth = ImageEnhance.Color(smooth).enhance(1.18)
        smooth = ImageEnhance.Contrast(smooth).enhance(1.12)
        quant = smooth.quantize(colors=20, method=Image.Quantize.MEDIANCUT).convert("RGBA")
        quant.putalpha(alpha)
        # Add subtle warm edge outline around non-transparent silhouette
        edge = alpha.point(lambda p: 255 if p > 110 else 0).filter(ImageFilter.MaxFilter(5))
        outline_layer = Image.new("RGBA", rgba.size, (52, 40, 34, 255))
        outline_layer.putalpha(edge)
        return Image.alpha_composite(outline_layer, quant)

    # natural cutout
    boosted = ImageEnhance.Color(rgba.convert("RGB")).enhance(1.06).convert("RGBA")
    boosted.putalpha(alpha)
    return boosted


def process_image(
    input_path: Path,
    output_path: Path,
    style: str = "cartoon",
    tolerance: float = 42.0,
    max_size: int = 256,
    use_rembg: bool = True,
) -> Dict[str, object]:
    raw = ImageOps.exif_transpose(Image.open(input_path)).convert("RGBA")
    raw.thumbnail((720, 720), Image.Resampling.LANCZOS)

    method = "floodfill"
    cutout = None
    if use_rembg:
        cutout = remove_background_rembg(raw)
        if cutout is not None:
            method = "rembg"
    if cutout is None:
        cutout = remove_background_floodfill(raw, tolerance=tolerance)

    cutout = crop_to_subject(cutout)
    cutout.thumbnail((max_size, max_size), Image.Resampling.LANCZOS)

    palette = extract_fur_palette(cutout)
    styled = apply_style(cutout, style)

    output_path.parent.mkdir(parents=True, exist_ok=True)
    styled.save(output_path, "PNG")

    return {
        "cutoutPath": str(output_path.resolve()),
        "width": styled.width,
        "height": styled.height,
        "style": style,
        "method": method,
        "palette": palette,
    }


def main() -> None:
    parser = argparse.ArgumentParser(description="Process a cat photo into a transparent character cutout.")
    parser.add_argument("--input", required=True, help="Path to source cat photograph")
    parser.add_argument("--output", required=True, help="Destination path for transparent cutout PNG")
    parser.add_argument("--style", choices=["cartoon", "pixel", "natural"], default="cartoon")
    parser.add_argument("--tolerance", type=float, default=42.0, help="Background color tolerance for fallback removal")
    parser.add_argument("--max-size", type=int, default=256)
    parser.add_argument("--no-rembg", action="store_true", help="Skip rembg even if installed")
    args = parser.parse_args()

    result = process_image(
        input_path=Path(args.input),
        output_path=Path(args.output),
        style=args.style,
        tolerance=args.tolerance,
        max_size=args.max_size,
        use_rembg=not args.no_rembg,
    )
    print(json.dumps(result))


if __name__ == "__main__":
    main()
