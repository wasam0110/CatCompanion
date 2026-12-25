#!/usr/bin/env python3
"""
CatCompanion - HD Multi-Angle Sprite Sheet Generator (v2.0)
Generates a 7-row x 6-frame transparent PNG sprite sheet (256x256 HD frames).
Supports up to 4 angle cutouts (--front, --side, --sleeping, --playful), with
smart automatic fallback when fewer angles are provided.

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
from typing import Dict, List, Optional, Tuple

from PIL import Image, ImageDraw

FRAME_SIZE = 256
FRAMES_PER_ROW = 6
STATES: List[Tuple[str, int, float]] = [
    ("idle", 4, 3.2),
    ("walking", 6, 9.0),
    ("sitting", 4, 2.6),
    ("stretching", 5, 4.0),
    ("playing", 6, 8.0),
    ("sleeping", 4, 1.8),
    ("waking", 5, 4.2),
]

FALLBACK_ORDER: Dict[str, List[str]] = {
    "sitting": ["front", "playful", "side", "sleeping"],
    "walking": ["side", "playful", "front", "sleeping"],
    "stretching": ["side", "sleeping", "playful", "front"],
    "playing": ["playful", "side", "front", "sleeping"],
    "idle": ["playful", "front", "side", "sleeping"],
    "sleeping": ["sleeping", "side", "front", "playful"],
    "waking": ["sleeping", "front", "playful", "side"],
}


def _hex_to_rgba(hex_color: str, alpha: int = 255) -> Tuple[int, int, int, int]:
    h = hex_color.lstrip("#")
    return (int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16), alpha)


def _pick_angle(angles: Dict[str, Image.Image], state: str) -> Optional[Image.Image]:
    for key in FALLBACK_ORDER.get(state, ["front", "side", "playful", "sleeping"]):
        if key in angles:
            return angles[key]
    return None


def _draw_anchored_photo(
    frame: Image.Image,
    photo: Image.Image,
    anchor_x: float,
    anchor_y: float,
    max_box: float,
    scale_x: float = 1.0,
    scale_y: float = 1.0,
    tilt_deg: float = 0.0,
) -> None:
    aspect = photo.width / max(1, photo.height)
    if aspect >= 1.0:
        w = max_box * scale_x
        h = (max_box / aspect) * scale_y
    else:
        h = max_box * scale_y
        w = (max_box * aspect) * scale_x

    resized = photo.resize((max(16, int(w)), max(16, int(h))), Image.Resampling.LANCZOS)
    if abs(tilt_deg) > 0.2:
        resized = resized.rotate(tilt_deg, resample=Image.Resampling.BICUBIC, expand=True)

    x = int(anchor_x - resized.width / 2)
    y = int(anchor_y - resized.height)
    frame.alpha_composite(resized, (x, y))


def _render_frame(
    angles: Dict[str, Image.Image],
    palette: Dict[str, str],
    state: str,
    frame_idx: int,
    total_frames: int,
    style: str = "natural",
    mode: str = "full",
) -> Image.Image:
    canvas = Image.new("RGBA", (FRAME_SIZE, FRAME_SIZE), (0, 0, 0, 0))
    draw = ImageDraw.Draw(canvas)
    t = frame_idx / max(1, total_frames)
    phase = t * math.pi * 2
    ground_y = int(115 * (FRAME_SIZE / 128))
    scale = FRAME_SIZE / 128

    active_photo = _pick_angle(angles, state)
    lift = 0.0
    if state == "playing":
        lift = abs(math.sin(phase)) * 13 * scale
    elif state == "walking":
        lift = abs(math.sin(phase)) * 4.5 * scale

    shadow_w = (40 if state == "sleeping" else 34 if state == "walking" else 30) * scale
    draw.ellipse(
        (
            FRAME_SIZE / 2 - max(24, shadow_w - lift * 0.5),
            ground_y - 10,
            FRAME_SIZE / 2 + max(24, shadow_w - lift * 0.5),
            ground_y + 10,
        ),
        fill=(24, 16, 12, max(28, int(62 - lift * 0.8))),
    )

    if active_photo and mode == "full":
        sx, sy, tilt, bob_y, max_box = 1.0, 1.0, 0.0, 0.0, 98.0 * scale
        draw_photo = active_photo
        if state == "idle":
            sy = 1.0 + math.sin(phase) * 0.025
            sx = 1.0 - math.sin(phase) * 0.015
            tilt = math.sin(phase) * 1.4
        elif state == "walking":
            bob_y = -abs(math.sin(phase)) * 5.2 * scale
            tilt = math.sin(phase) * 4.2
            sy = 1.0 + math.cos(phase * 2) * 0.028
            sx = 1.0 - math.cos(phase * 2) * 0.022
            max_box = 102.0 * scale
        elif state == "sitting":
            sy = 1.0 + math.sin(phase) * 0.02
            tilt = math.sin(phase) * 2.8
            max_box = 96.0 * scale
        elif state == "stretching":
            s = math.sin(t * math.pi)
            sx = 1.0 + s * 0.18
            sy = 1.0 - s * 0.14
            tilt = -s * 6.0
            max_box = 102.0 * scale
        elif state == "playing":
            jump = abs(math.sin(phase))
            bob_y = -jump * 14.0 * scale
            tilt = math.sin(phase) * 8.5
            sy = 1.07 if jump > 0.35 else 0.93
            sx = 0.95 if jump > 0.35 else 1.06
        elif state == "sleeping":
            breath = math.sin(phase)
            sy = 0.88 + breath * 0.032
            sx = 1.04 - breath * 0.02
        elif state == "waking":
            awake = angles.get("front") or angles.get("playful") or active_photo
            if t < 0.45:
                sy = 0.88 + t * 0.2
                tilt = math.sin(phase) * 5.0
            else:
                sy = 0.95 + (t - 0.45) * 0.09
                tilt = math.sin(t * math.pi) * 5.0
                draw_photo = awake

        _draw_anchored_photo(canvas, draw_photo, FRAME_SIZE / 2, ground_y + bob_y - 2, max_box, sx, sy, tilt)
    else:
        primary = _hex_to_rgba(palette.get("primary", "#c78d59"))
        outline = _hex_to_rgba(palette.get("outline", "#3a2c24"))
        draw.ellipse((64, 130, 192, ground_y), fill=primary, outline=outline, width=6)
        if active_photo:
            _draw_anchored_photo(canvas, active_photo, FRAME_SIZE / 2, 160, 128, 1.0, 1.0, 0.0)

    if style == "pixel":
        tiny = canvas.resize((48, 48), Image.Resampling.NEAREST)
        canvas = tiny.resize((FRAME_SIZE, FRAME_SIZE), Image.Resampling.NEAREST)

    return canvas


def generate_sprite_sheet(
    angles: Dict[str, Image.Image],
    output_dir: Path,
    palette: Dict[str, str],
    style: str = "natural",
    mode: str = "full",
) -> Dict[str, object]:
    output_dir.mkdir(parents=True, exist_ok=True)
    sheet = Image.new("RGBA", (FRAME_SIZE * FRAMES_PER_ROW, FRAME_SIZE * len(STATES)), (0, 0, 0, 0))

    animations = {}
    for row_idx, (state, count, fps) in enumerate(STATES):
        for frame_idx in range(count):
            frame = _render_frame(angles, palette, state, frame_idx, count, style=style, mode=mode)
            sheet.paste(frame, (frame_idx * FRAME_SIZE, row_idx * FRAME_SIZE), frame)
        animations[state] = {"row": row_idx, "frames": count, "fps": fps}

    sheet_path = output_dir / "sprite_sheet.png"
    sheet.save(sheet_path, "PNG")

    meta = {
        "frameSize": FRAME_SIZE,
        "framesPerRow": FRAMES_PER_ROW,
        "rows": len(STATES),
        "anglesUsed": list(angles.keys()),
        "sheetPath": str(sheet_path.resolve()),
        "animations": animations,
    }
    (output_dir / "meta.json").write_text(json.dumps(meta, indent=2), encoding="utf-8")
    return meta


def main() -> None:
    parser = argparse.ArgumentParser(description="Generate an HD 256x256 multi-angle CatCompanion sprite sheet.")
    parser.add_argument("--cutout", help="Legacy single cutout PNG path (mapped to front)")
    parser.add_argument("--front", help="Front / face cutout PNG path")
    parser.add_argument("--side", help="Side profile cutout PNG path")
    parser.add_argument("--sleeping", help="Sleeping / curled cutout PNG path")
    parser.add_argument("--playful", help="Playful / standing cutout PNG path")
    parser.add_argument("--output-dir", required=True, help="Directory to write sprite_sheet.png and meta.json")
    parser.add_argument("--palette", default="{}", help="JSON palette string")
    parser.add_argument("--style", choices=["cartoon", "pixel", "natural"], default="natural")
    parser.add_argument("--mode", choices=["hybrid", "full"], default="full")
    args = parser.parse_args()

    angles: Dict[str, Image.Image] = {}
    if args.cutout:
        angles["front"] = Image.open(args.cutout).convert("RGBA")
    for key in ("front", "side", "sleeping", "playful"):
        val = getattr(args, key)
        if val:
            angles[key] = Image.open(val).convert("RGBA")

    if not angles:
        raise SystemExit("Provide at least one angle image (--front, --side, --sleeping, --playful, or --cutout).")

    palette = json.loads(args.palette) if args.palette else {}
    meta = generate_sprite_sheet(
        angles=angles,
        output_dir=Path(args.output_dir),
        palette=palette,
        style=args.style,
        mode=args.mode,
    )
    print(json.dumps(meta))


if __name__ == "__main__":
    main()
