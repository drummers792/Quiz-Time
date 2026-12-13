#!/usr/bin/env python3
"""Build transparent Buzz motion assets from a 4x2 green-screen sprite sheet."""

import argparse
import json
from pathlib import Path

import numpy as np
from PIL import Image

FRAME_LABELS = [
    'standing-neutral',
    'raising-right-arm',
    'right-arm-high-wave',
    'right-arm-sweeping-sideways',
    'pointing-at-viewer',
    'leaning-forward-presenting',
    'celebratory-jump-start',
    'mid-air-celebration',
]
FRAME_DURATION_MS = 140
CROP_PADDING = 4


def key_green_screen(cell, background):
    arr = np.asarray(cell).astype(np.float32)
    red, green, blue = arr[..., 0], arr[..., 1], arr[..., 2]
    excess = green - np.maximum(red, blue)
    background_excess = float(background[1] - max(background[0], background[2]))
    if background_excess <= 5.0:
        raise ValueError('source sheet does not have a bright green background')

    green_fraction = np.clip((excess - 5.0) / (background_excess - 5.0), 0.0, 1.0)
    alpha = (1.0 - green_fraction) * 255.0
    alpha[alpha < 8] = 0

    alpha_fraction = np.clip(alpha / 255.0, 0.04, 1.0)
    unmixed = arr.copy()
    for channel in range(3):
        unmixed[..., channel] = (
            arr[..., channel] - (1.0 - alpha_fraction) * background[channel]
        ) / alpha_fraction

    interior = (alpha > 248)[..., None]
    unmixed = np.where(interior, arr, unmixed)
    unmixed = np.clip(unmixed, 0, 255)
    return Image.fromarray(np.dstack([unmixed, alpha]).astype(np.uint8), 'RGBA')


def frame_bounds(frame, threshold=80):
    alpha = np.asarray(frame)[..., 3]
    rows, columns = np.where(alpha > threshold)
    return (
        int(columns.min()),
        int(rows.min()),
        int(columns.max()) + 1,
        int(rows.max()) + 1,
    )


def build(source_path, output_dir):
    source = Image.open(source_path).convert('RGB')
    width, height = source.size
    if width % 4 or height % 2:
        raise ValueError('source sheet dimensions must divide evenly into 4 columns and 2 rows')

    cell_width, cell_height = width // 4, height // 2
    corner = np.asarray(source.crop((0, 0, 40, 40))).reshape(-1, 3)
    background = np.median(corner, axis=0).astype(np.float32)

    frames = []
    for index in range(8):
        column = index % 4
        row = index // 4
        cell = source.crop((
            column * cell_width,
            row * cell_height,
            (column + 1) * cell_width,
            (row + 1) * cell_height,
        ))
        frames.append(key_green_screen(cell, background))

    bounds = [frame_bounds(frame) for frame in frames]
    left = max(0, min(box[0] for box in bounds) - CROP_PADDING)
    top = max(0, min(box[1] for box in bounds) - CROP_PADDING)
    right = min(cell_width, max(box[2] for box in bounds) + CROP_PADDING)
    bottom = min(cell_height, max(box[3] for box in bounds) + CROP_PADDING)
    frames = [frame.crop((left, top, right, bottom)) for frame in frames]
    frame_width, frame_height = frames[0].size

    output_dir.mkdir(parents=True, exist_ok=True)
    for index, frame in enumerate(frames):
        frame.save(
            output_dir / f'buzz-motion-frame-{index + 1:02d}.webp',
            quality=90,
            method=4,
        )

    sprite_sheet = Image.new('RGBA', (frame_width * 4, frame_height * 2), (0, 0, 0, 0))
    for index, frame in enumerate(frames):
        sprite_sheet.alpha_composite(frame, ((index % 4) * frame_width, (index // 4) * frame_height))
    sprite_sheet.save(output_dir / 'buzz-motion-sprite-sheet.webp', quality=90, method=4)

    frames[0].save(
        output_dir / 'buzz-motion-sequence.webp',
        save_all=True,
        append_images=frames[1:],
        duration=FRAME_DURATION_MS,
        loop=0,
        quality=88,
        method=4,
    )

    metadata = {
        'frameCount': len(frames),
        'frameWidth': frame_width,
        'frameHeight': frame_height,
        'sheetColumns': 4,
        'sheetRows': 2,
        'durationMs': FRAME_DURATION_MS,
        'loopingPreview': 'buzz-motion-sequence.webp',
        'spriteSheet': 'buzz-motion-sprite-sheet.webp',
        'anchor': {'x': 0.5, 'y': 1.0},
        'frames': [
            {
                'index': index + 1,
                'label': label,
                'file': f'buzz-motion-frame-{index + 1:02d}.webp',
                'sheetCell': {'column': index % 4, 'row': index // 4},
            }
            for index, label in enumerate(FRAME_LABELS)
        ],
    }
    (output_dir / 'buzz-motion.json').write_text(json.dumps(metadata, indent=2) + '\n')
    print(f'wrote {len(frames)} frames, sprite sheet, animated preview, and metadata to {output_dir}')


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('source', type=Path, help='4x2 green-screen Buzz sprite sheet')
    parser.add_argument(
        '--output',
        type=Path,
        default=Path(__file__).resolve().parent.parent / 'assets' / 'host' / 'motion',
    )
    args = parser.parse_args()
    build(args.source, args.output)


if __name__ == '__main__':
    main()
