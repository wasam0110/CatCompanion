#!/usr/bin/env python3
"""
CatCompanion - Sprite Sheet Generator
Takes a processed transparent cat cutout PNG + fur palette and builds a
7-row x 6-frame transparent PNG sprite sheet compatible with the CatCompanion
frontend and desktop overlay animation engine.

Rows (in order):
  0: idle
  1: walking
  2: sitting
  3: stretching
  4: playing
  5: sleeping
  6: waking
"""

from __future__ import annotations

import argparse
import json
import math
from pathlib import Path
from typing import Dict, List, Tuple

from PIL import Image, ImageDraw

FRAME_SIZE = 128
FRAMES_PER_ROW = 6
STATES: List[Tuple[str, int, float]] = [
    ("idle", 4, 3.0),
    ("walking", 6, 8.5),
    ("sitting", 4, 2.5),
    ("stretching", 5, 4.0),
    ("playing", 6, 7.5),
    ("sleeping", 4, 1.8),
    ("waking", 5, 4.2),
]


def _hex_to_rgba(hex_color: str, alpha: int = 255) -> Tuple[int, int, int, int]:
    h = hex_color.lstrip("#")
    return (int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16), alpha)


def _draw_tail(
    draw: ImageDraw.ImageDraw,
    x: float,
    y: float,
    angle_deg: float,
    length: float,
    primary: Tuple[int, int, int, int],
    outline: Tuple[int, int, int, int],
) -> None:
    rad = math.radians(angle_deg)
    mid_x = x - math.cos(rad) * (length * 0.55)
    mid_y = y - math.sin(rad) * (length * 0.55) - 6
    end_x = x - math.cos(rad - 0.35) * length
    end_y = y - math.sin(rad - 0.35) * length - 12
    pts = [(x, y), (mid_x, mid_y), (end_x, end_y)]
    draw.line(pts, fill=outline, width=13, joint="curve")
    draw.line(pts, fill=primary, width=9, joint="curve")
    draw.ellipse((end_x - 4.5, end_y - 4.5, end_x + 4.5, end_y + 4.5), fill=primary)


def _paste_head(
    frame: Image.Image,
    head_src: Image.Image,
    center_x: float,
    center_y: float,
    size: int,
    tilt_deg: float = 0.0,
    squash_y: float = 1.0,
) -> None:
    aspect = head_src.width / max(1, head_src.height)
    if aspect >= 1.0:
        w = size
        h = max(16, int(size / aspect * squash_y))
    else:
        h = max(16, int(size * squash_y))
        w = max(16, int(size * aspect))
    resized = head_src.resize((w, h), Image.Resampling.LANCZOS)
    if abs(tilt_deg) > 0.2:
        resized = resized.rotate(tilt_deg, resample=Image.Resampling.BICUBIC, expand=True)
    x = int(center_x - resized.width / 2)
    y = int(center_y - resized.height / 2)
    frame.alpha_composite(resized, (x, y))


def _render_frame(
    head_src: Image.Image,
    palette: Dict[str, str],
    state: str,
    frame_idx: int,
    total_frames: int,
    style: str = "cartoon",
    mode: str = "hybrid",
) -> Image.Image:
    canvas = Image.new("RGBA", (FRAME_SIZE, FRAME_SIZE), (0, 0, 0, 0))
    draw = ImageDraw.Draw(canvas)
    t = frame_idx / max(1, total_frames)
    phase = t * math.pi * 2

    primary = _hex_to_rgba(palette.get("primary", "#c78d59"))
    secondary = _hex_to_rgba(palette.get("secondary", "#8c5c34"))
    belly = _hex_to_rgba(palette.get("belly", "#f4eadc"))
    outline = _hex_to_rgba(palette.get("outline", "#3a2c24"))
    ground_y = 112

    # Soft ground contact shadow
    shadow_w = 46 if state != "sleeping" else 56
    draw.ellipse(
        (64 - shadow_w // 2, ground_y - 5, 64 + shadow_w // 2, ground_y + 5),
        fill=(32, 24, 20, 48),
    )

    if mode == "full":
        bob = 0.0
        tilt = 0.0
        squash = 1.0
        size = 76
        if state == "idle":
            bob = math.sin(phase) * 2
            squash = 1.0 + math.sin(phase) * 0.025
        elif state == "walking":
            bob = -abs(math.sin(phase)) * 6
            tilt = math.sin(phase) * 5
        elif state == "sitting":
            bob = 6
            squash = 0.94
        elif state == "stretching":
            bob = 8
            squash = 0.80
            tilt = -9
        elif state == "playing":
            bob = -abs(math.sin(phase)) * 18
            tilt = math.sin(phase) * 14
        elif state == "sleeping":
            bob = 16
            squash = 0.72
            tilt = -6
        elif state == "waking":
            bob = 12 * (1 - t)
            squash = 0.78 + 0.22 * t
            tilt = math.sin(phase) * 6 * (1 - t)
        _paste_head(canvas, head_src, 64, 72 + bob, size, tilt_deg=tilt, squash_y=squash)
        return canvas

    # Hybrid mode: stylized fur-matched animated body + real cat photo head!
    if state == "sleeping":
        breath = math.sin(phase) * 2.2
        _draw_tail(draw, 40, 96, 15, 22, primary, outline)
        draw.ellipse((28, 76 - breath, 100, 112), fill=primary, outline=outline, width=3)
        draw.ellipse((44, 86, 86, 108), fill=belly)
        _paste_head(canvas, head_src, 80, 78 + breath * 0.4, 46, tilt_deg=-12, squash_y=0.92)
        return canvas

    if state == "sitting":
        tail_sway = math.sin(phase) * 18
        _draw_tail(draw, 46, 98, 25 + tail_sway, 30, primary, outline)
        draw.ellipse((40, 62, 86, 112), fill=primary, outline=outline, width=3)
        draw.ellipse((50, 74, 78, 106), fill=belly)
        draw.rounded_rectangle((49, 100, 61, 113), radius=6, fill=belly, outline=outline, width=2)
        draw.rounded_rectangle((67, 100, 79, 113), radius=6, fill=belly, outline=outline, width=2)
        tilt = math.sin(phase) * 5
        _paste_head(canvas, head_src, 66, 48, 52, tilt_deg=tilt)
        return canvas

    if state == "stretching":
        stretch = math.sin(t * math.pi)
        body_drop = stretch * 12
        _draw_tail(draw, 32, 74 - stretch * 10, 75, 30, primary, outline)
        # Back legs upright, front paws slid forward
        draw.rounded_rectangle((29, 76, 41, 112), radius=5, fill=secondary, outline=outline, width=2)
        draw.rounded_rectangle((36, 78, 48, 112), radius=5, fill=primary, outline=outline, width=2)
        draw.rounded_rectangle((78 + stretch * 10, 96, 94 + stretch * 12, 112), radius=5, fill=belly, outline=outline, width=2)
        draw.polygon(
            [(30, 72 - stretch * 4), (72, 74 + body_drop), (92 + stretch * 6, 96), (34, 92)],
            fill=primary,
            outline=outline,
        )
        _paste_head(canvas, head_src, 86 + stretch * 6, 70 + body_drop * 0.7, 48, tilt_deg=-10 * stretch)
        return canvas

    if state == "waking":
        rise = t
        _draw_tail(draw, 38, 94 - rise * 12, 20 + rise * 35, 28, primary, outline)
        draw.ellipse((32, 82 - rise * 12, 92, 110), fill=primary, outline=outline, width=3)
        _paste_head(canvas, head_src, 78, 72 - rise * 16, 50, tilt_deg=math.sin(t * math.pi) * 10)
        return canvas

    # idle / walking / playing share side-facing body with distinct motion
    bob = 0.0
    leg_swing = 0.0
    tail_angle = 48 + math.sin(phase) * 16
    tilt = 0.0
    if state == "walking":
        bob = -abs(math.sin(phase)) * 4.5
        leg_swing = math.sin(phase) * 10
        tail_angle = 55 + math.sin(phase * 1.5) * 18
        tilt = math.sin(phase) * 4
    elif state == "playing":
        bob = -abs(math.sin(phase)) * 14
        leg_swing = math.sin(phase) * 12
        tail_angle = 70 + math.sin(phase * 2) * 26
        tilt = math.sin(phase) * 12
    else:
        bob = math.sin(phase) * 1.6

    # Tail behind
    _draw_tail(draw, 36, 78 + bob, tail_angle, 30, primary, outline)

    # Legs (back pair then front pair)
    leg_positions = [(38 - leg_swing * 0.6, secondary), (48 + leg_swing * 0.6, primary),
                     (68 - leg_swing, secondary), (78 + leg_swing, primary)]
    for lx, lcol in leg_positions:
        lift = max(0.0, -leg_swing * 0.3) if lcol == secondary else max(0.0, leg_swing * 0.3)
        draw.rounded_rectangle(
            (lx - 5.5, 86 + bob, lx + 5.5, 112 - (lift if state in ("walking", "playing") else 0)),
            radius=5,
            fill=lcol,
            outline=outline,
            width=2,
        )

    # Torso
    draw.ellipse((32, 62 + bob, 90, 98 + bob), fill=primary, outline=outline, width=3)
    draw.ellipse((46, 76 + bob, 82, 95 + bob), fill=belly)

    # Head
    _paste_head(canvas, head_src, 82, 50 + bob, 52, tilt_deg=tilt)

    if style == "pixel":
        tiny = canvas.resize((42, 42), Image.Resampling.NEAREST)
        canvas = tiny.resize((FRAME_SIZE, FRAME_SIZE), Image.Resampling.NEAREST)

    return canvas


def generate_sprite_sheet(
    cutout_path: Path,
    output_dir: Path,
    palette: Dict[str, str],
    style: str = "cartoon",
    mode: str = "hybrid",
) -> Dict[str, object]:
    head_src = Image.open(cutout_path).convert("RGBA")
    output_dir.mkdir(parents=True, exist_ok=True)

    sheet = Image.new(
        "RGBA",
        (FRAME_SIZE * FRAMES_PER_ROW, FRAME_SIZE * len(STATES)),
        (0, 0, 0, 0),
    )

    animations = {}
    for row_idx, (state, count, fps) in enumerate(STATES):
        for frame_idx in range(count):
            frame = _render_frame(head_src, palette, state, frame_idx, count, style=style, mode=mode)
            sheet.paste(frame, (frame_idx * FRAME_SIZE, row_idx * FRAME_SIZE), frame)
        animations[state] = {
            "row": row_idx,
            "frames": count,
            "fps": fps,
        }

    sheet_path = output_dir / "sprite_sheet.png"
    sheet.save(sheet_path, "PNG")

    meta = {
        "frameSize": FRAME_SIZE,
        "framesPerRow": FRAMES_PER_ROW,
        "rows": len(STATES),
        "sheetPath": str(sheet_path.resolve()),
        "animations": animations,
    }
    meta_path = output_dir / "meta.json"
    meta_path.write_text(json.dumps(meta, indent=2), encoding="utf-8")
    return meta


def main() -> None:
    parser = argparse.ArgumentParser(description="Generate a 7-animation CatCompanion sprite sheet.")
    parser.add_argument("--cutout", required=True, help="Path to transparent cat cutout PNG")
    parser.add_argument("--output-dir", required=True, help="Directory to write sprite_sheet.png and meta.json")
    parser.add_argument("--palette", default="{}", help="JSON palette string")
    parser.add_argument("--style", choices=["cartoon", "pixel", "natural"], default="cartoon")
    parser.add_argument("--mode", choices=["hybrid", "full"], default="hybrid")
    args = parser.parse_args()

    palette = json.loads(args.palette) if args.palette else {}
    meta = generate_sprite_sheet(
        cutout_path=Path(args.cutout),
        output_dir=Path(args.output_dir),
        palette=palette,
        style=args.style,
        mode=args.mode,
    )
    print(json.dumps(meta))


if __name__ == "__main__":
    main()
