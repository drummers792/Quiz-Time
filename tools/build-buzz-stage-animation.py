#!/usr/bin/env python3
"""Build Buzz's stage-lit cartoon motion sequence from the transparent keyframes."""

import argparse
import json
import math
import subprocess
import tempfile
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

CANVAS_WIDTH = 480
CANVAS_HEIGHT = 640
FPS = 15
BASE_SCALE = 0.92
BOTTOM_Y = 596
CENTER_X = CANVAS_WIDTH / 2

# The holds are deliberately uneven: strong poses read as pose-to-pose cartoon
# animation instead of a constant-speed slideshow.
POSE_PLAN = [
    (1, 5),
    (2, 3),
    (3, 6),
    (4, 3),
    (5, 8),
    (6, 8),
    (7, 4),
    (8, 12),
]

FACE_BOXES = {
    1: {'eyes': (145, 65, 210, 105), 'mouth': (145, 120, 220, 170)},
    2: {'eyes': (155, 70, 215, 110), 'mouth': (152, 126, 224, 176)},
    3: {'eyes': (172, 66, 233, 112), 'mouth': (166, 124, 232, 178)},
    4: {'eyes': (183, 62, 241, 108), 'mouth': (176, 119, 235, 169)},
    5: {'eyes': (174, 66, 233, 113), 'mouth': (166, 121, 233, 171)},
    6: {'eyes': (164, 85, 227, 135), 'mouth': (150, 136, 218, 195)},
    7: {'eyes': (163, 52, 221, 94), 'mouth': (160, 106, 226, 154)},
    8: {'eyes': (156, 45, 216, 81), 'mouth': (162, 91, 232, 138)},
}


def make_background():
    y = np.linspace(0, 1, CANVAS_HEIGHT)[:, None]
    x = np.linspace(0, 1, CANVAS_WIDTH)[None, :]
    arr = (
        np.array([7, 11, 34], dtype=np.float32) * (1 - y[..., None])
        + np.array([12, 18, 46], dtype=np.float32) * y[..., None]
    )
    arr = np.repeat(arr, CANVAS_WIDTH, axis=1)

    for cx, cy, color, strength, radius in [
        (0.25, 0.05, np.array([20, 100, 180]), 0.55, 0.70),
        (0.78, 0.08, np.array([180, 20, 140]), 0.45, 0.65),
        (0.50, 1.00, np.array([25, 35, 75]), 0.35, 0.55),
    ]:
        distance = ((x - cx) ** 2 * 1.4 + (y - cy) ** 2) / radius**2
        arr += np.exp(-distance * 3.0)[..., None] * color * strength

    arr[CANVAS_HEIGHT - 80:, :, :] *= 0.65
    background = Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8), 'RGB')

    vignette_mask = Image.new('L', (CANVAS_WIDTH, CANVAS_HEIGHT), 0)
    draw = ImageDraw.Draw(vignette_mask)
    draw.ellipse((-70, -40, CANVAS_WIDTH + 70, CANVAS_HEIGHT + 90), fill=255)
    vignette_mask = vignette_mask.filter(ImageFilter.GaussianBlur(35))
    dark = Image.new('RGB', (CANVAS_WIDTH, CANVAS_HEIGHT), (2, 4, 16))
    return Image.composite(background, dark, vignette_mask)


def blink_brightness(time_seconds):
    for centre in (0.92, 2.68):
        distance = abs(time_seconds - centre)
        if distance < 0.085:
            return 0.15 + 0.85 * (distance / 0.085)
    return 1.0


def mouth_scale(time_seconds, pose):
    if pose >= 7:
        return 1.08
    scale = 1.0 + 0.12 * math.sin(time_seconds * math.tau * 4.6)
    scale += 0.05 * math.sin(time_seconds * math.tau * 7.1 + 0.7)
    return max(0.74, min(1.16, scale))


def dim_eyes(image, box, brightness):
    if brightness >= 0.999:
        return image
    arr = np.asarray(image).astype(np.float32).copy()
    x0, y0, x1, y1 = box
    sub = arr[y0:y1, x0:x1]
    red, green, blue, alpha = sub[..., 0], sub[..., 1], sub[..., 2], sub[..., 3]
    eye_mask = (
        (alpha > 100)
        & (red < 130)
        & (green > 100)
        & (blue > 120)
        & ((blue - red) > 50)
    )
    sub[..., :3] = np.where(eye_mask[..., None], sub[..., :3] * brightness, sub[..., :3])
    arr[y0:y1, x0:x1] = sub
    return Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8), 'RGBA')


def warp_vertical_roi(image, roi, scale, feather=4):
    if abs(scale - 1.0) < 0.005:
        return image
    out = image.copy()
    x0, y0, x1, y1 = roi
    crop = np.asarray(image.crop(roi)).astype(np.float32)
    height, width = crop.shape[:2]
    centre_y = (height - 1) / 2
    source_y = np.clip(
        (np.arange(height, dtype=np.float32) - centre_y) / scale + centre_y,
        0,
        height - 1,
    )
    y_low = np.floor(source_y).astype(int)
    y_high = np.minimum(y_low + 1, height - 1)
    fraction_y = (source_y - y_low)[:, None, None]
    warped = crop[y_low] * (1 - fraction_y) + crop[y_high] * fraction_y
    patch = Image.fromarray(np.clip(warped, 0, 255).astype(np.uint8), 'RGBA')

    mask = Image.new('L', (width, height), 0)
    draw = ImageDraw.Draw(mask)
    draw.rounded_rectangle((1, 1, width - 2, height - 2), radius=10, fill=255)
    mask = mask.filter(ImageFilter.GaussianBlur(feather))
    patch_arr = np.asarray(patch).copy()
    patch_arr[..., 3] = (
        patch_arr[..., 3].astype(np.float32) * (np.asarray(mask).astype(np.float32) / 255.0)
    ).astype(np.uint8)
    out.alpha_composite(Image.fromarray(patch_arr, 'RGBA'), (x0, y0))
    return out


def pose_motion(pose, pose_progress, time_seconds):
    scale_x = 1.0
    scale_y = 1.0
    dx = 0.0
    dy = 2.0 * math.sin(time_seconds * math.tau * 1.7)
    rotation = 0.0

    if pose in (2, 3, 4):
        rotation = 1.25 * math.sin(time_seconds * math.tau * 1.35)
        dy -= 1.5
    if pose == 5:
        scale_x *= 1.01
        scale_y *= 0.99
        dy += 1.5
    elif pose == 6:
        scale_x *= 1.02
        scale_y *= 0.98
        rotation = -0.8
        dy += 3.5
    elif pose == 7:
        squash = math.sin(pose_progress * math.pi / 2)
        scale_x *= 1.0 + 0.055 * squash
        scale_y *= 1.0 - 0.08 * squash
        dy += 8.0 * squash
    elif pose == 8:
        stretch = 1.0 - pose_progress
        scale_x *= 1.0 - 0.045 * stretch
        scale_y *= 1.0 + 0.07 * stretch
        dy -= 4.0 * stretch
        rotation = 0.8 * math.sin(time_seconds * math.tau * 1.1)

    return scale_x, scale_y, dx, dy, rotation


def render_frame(source, pose, pose_progress, time_seconds, background):
    faces = FACE_BOXES[pose]
    frame = dim_eyes(source, faces['eyes'], blink_brightness(time_seconds))
    frame = warp_vertical_roi(frame, faces['mouth'], mouth_scale(time_seconds, pose))

    scale_x, scale_y, dx, dy, rotation = pose_motion(pose, pose_progress, time_seconds)
    width = max(1, round(frame.width * BASE_SCALE * scale_x))
    height = max(1, round(frame.height * BASE_SCALE * scale_y))
    frame = frame.resize((width, height), Image.Resampling.LANCZOS)
    if abs(rotation) > 0.01:
        frame = frame.rotate(
            rotation,
            resample=Image.Resampling.BICUBIC,
            center=(width / 2, height),
        )

    canvas = background.copy().convert('RGBA')
    x = round(CENTER_X - width / 2 + dx)
    y = round(BOTTOM_Y - height + dy)
    canvas.alpha_composite(frame, (x, y))
    return canvas.convert('RGB')


def encode_webp(frames_dir, output_path):
    subprocess.run(
        [
            'ffmpeg', '-y', '-hide_banner', '-loglevel', 'error',
            '-framerate', str(FPS),
            '-i', str(frames_dir / '%04d.png'),
            '-c:v', 'libwebp_anim',
            '-lossless', '0',
            '-quality', '88',
            '-loop', '0',
            str(output_path),
        ],
        check=True,
    )


def build(motion_dir, output_dir):
    output_dir.mkdir(parents=True, exist_ok=True)
    sources = {
        index: Image.open(motion_dir / f'buzz-motion-frame-{index:02d}.webp').convert('RGBA')
        for index in range(1, 9)
    }
    background = make_background()

    with tempfile.TemporaryDirectory() as tmp:
        frames_dir = Path(tmp) / 'frames'
        frames_dir.mkdir()
        output_index = 1
        for pose, hold in POSE_PLAN:
            for local_index in range(hold):
                pose_progress = local_index / max(1, hold - 1)
                time_seconds = (output_index - 1) / FPS
                rendered = render_frame(
                    sources[pose],
                    pose,
                    pose_progress,
                    time_seconds,
                    background,
                )
                rendered.save(frames_dir / f'{output_index:04d}.png')
                if output_index == 1:
                    rendered.save(output_dir / 'buzz-motion-stage-poster.webp', quality=92, method=4)
                output_index += 1
        encode_webp(frames_dir, output_dir / 'buzz-motion-stage.webp')

    metadata_path = motion_dir / 'buzz-motion.json'
    metadata = json.loads(metadata_path.read_text())
    metadata['stageSequence'] = {
        'file': 'buzz-motion-stage.webp',
        'poster': 'buzz-motion-stage-poster.webp',
        'width': CANVAS_WIDTH,
        'height': CANVAS_HEIGHT,
        'fps': FPS,
        'frameCount': sum(hold for _, hold in POSE_PLAN),
        'background': 'dark navy game-show stage with subtle blue and magenta spotlights',
        'technique': 'pose-to-pose cartoon animation with continuous squash-and-stretch, bounce, mouth deformation, and glowing-eye blinks',
    }
    metadata_path.write_text(json.dumps(metadata, indent=2) + '\n')
    print(f'wrote stage animation to {output_dir / "buzz-motion-stage.webp"}')


def main():
    parser = argparse.ArgumentParser()
    default_motion_dir = Path(__file__).resolve().parent.parent / 'assets' / 'host' / 'motion'
    parser.add_argument('--motion-dir', type=Path, default=default_motion_dir)
    parser.add_argument('--output', type=Path, default=default_motion_dir)
    args = parser.parse_args()
    build(args.motion_dir, args.output)


if __name__ == '__main__':
    main()
