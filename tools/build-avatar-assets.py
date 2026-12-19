#!/usr/bin/env python3
"""Crop the approved avatar medallion sheets into individual optimized avatar assets."""

from pathlib import Path

from PIL import Image
import json

ROOT = Path(__file__).resolve().parent.parent
SOURCE_DIR = ROOT / 'assets' / 'avatars' / 'source'
OUT_DIR = ROOT / 'assets' / 'avatars'
CENTERS_X = [128, 384, 640, 896]
CENTERS_Y = [285, 740]
CROP_RADIUS = 126
OUTPUT_SIZE = 256

SETS = {
    'characters': [
        ('robot', 'Robot', '#ef2d32'),
        ('alien', 'Alien', '#f47a20'),
        ('vampire', 'Vampire', '#f5d342'),
        ('werewolf', 'Werewolf', '#54c94f'),
        ('detective', 'Detective', '#22c5d6'),
        ('cowboy', 'Cowboy', '#2f82e8'),
        ('skeleton', 'Disco skeleton', '#8c3ddb'),
        ('scientist', 'Mad scientist', '#ed2f9e'),
    ],
    'symbols': [
        ('lightning', 'Lightning bolt', '#ef2d32'),
        ('skull', 'Skull', '#f47a20'),
        ('rocket', 'Rocket', '#f5d342'),
        ('crown', 'Crown', '#54c94f'),
        ('dice', 'Dice', '#22c5d6'),
        ('vinyl', 'Vinyl record', '#2f82e8'),
        ('starburst', 'Exploding star', '#8c3ddb'),
        ('joystick', 'Arcade joystick', '#ed2f9e'),
    ],
}


def crop_avatars(sheet_name, entries):
    sheet = Image.open(SOURCE_DIR / f'avatar-roll-{sheet_name}.png').convert('RGB')
    outputs = []
    for row_index, row_center_y in enumerate(CENTERS_Y):
        for column_index, center_x in enumerate(CENTERS_X):
            avatar_index = row_index * len(CENTERS_X) + column_index
            slug, label, color = entries[avatar_index]
            crop = sheet.crop((
                center_x - CROP_RADIUS,
                row_center_y - CROP_RADIUS,
                center_x + CROP_RADIUS,
                row_center_y + CROP_RADIUS,
            )).resize((OUTPUT_SIZE, OUTPUT_SIZE), Image.Resampling.LANCZOS)
            filename = f'{sheet_name[:-1]}-{slug}.webp'
            crop.save(OUT_DIR / filename, quality=88, method=6)
            outputs.append({
                'id': f'{sheet_name[:-1]}-{slug}',
                'set': sheet_name,
                'slug': slug,
                'label': label,
                'color': color,
                'src': f'assets/avatars/{filename}',
            })
    return outputs


def write_avatar_module(avatars):
    lines = [
        '// Generated from assets/avatars/avatars-manifest.json by tools/build-avatar-assets.py.',
        'export const AVATARS = [',
    ]
    for avatar in avatars:
        lines.append('  {')
        for key in ['id', 'set', 'slug', 'label', 'color', 'src']:
            lines.append(f'    {key}: {json.dumps(avatar[key])},')
        lines.append('  },')
    colors = []
    for avatar in avatars:
        if avatar['color'] not in colors:
            colors.append(avatar['color'])
    lines.extend([
        '];',
        '',
        'export const AVATAR_COLORS = [',
        *[f'  {json.dumps(color)},' for color in colors],
        '];',
        '',
        "export const DEFAULT_AVATAR_ID = 'character-robot';",
        f"export const DEFAULT_AVATAR_COLOR = {json.dumps(colors[0])};",
        '',
        'export function avatarById(id) {',
        '  return AVATARS.find((avatar) => avatar.id === id) || null;',
        '}',
        '',
        'export function normalizeAvatarId(id) {',
        '  return avatarById(id) ? id : DEFAULT_AVATAR_ID;',
        '}',
        '',
        'export function normalizeAvatarColor(color) {',
        '  return AVATAR_COLORS.includes(color) ? color : DEFAULT_AVATAR_COLOR;',
        '}',
        '',
        'export function avatarForPlayer(player) {',
        '  const explicit = avatarById(player?.avatarId);',
        '  if (explicit) {',
        '    return explicit;',
        '  }',
        '  const key = String(player?.name || DEFAULT_AVATAR_ID);',
        '  const hash = [...key].reduce((total, character) => total + character.charCodeAt(0), 0);',
        '  return AVATARS[hash % AVATARS.length] || avatarById(DEFAULT_AVATAR_ID);',
        '}',
        '',
        "export function createAvatarImage(player, { className = 'avatar-image' } = {}) {",
        '  const avatar = avatarForPlayer(player);',
        "  const image = document.createElement('img');",
        '  image.className = className;',
        '  image.src = avatar.src;',
        '  image.alt = `${avatar.label} avatar`;',
        '  image.style.borderColor = player?.avatarColor || avatar.color;',
        '  return image;',
        '}',
    ])
    (ROOT / 'js' / 'avatars.js').write_text('\n'.join(lines) + '\n')


def main():
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    avatars = []
    for sheet_name, entries in SETS.items():
        avatars.extend(crop_avatars(sheet_name, entries))
    manifest = OUT_DIR / 'avatars-manifest.json'
    manifest.write_text(json.dumps(avatars, indent=2) + '\n')
    write_avatar_module(avatars)
    print(f'wrote {len(avatars)} avatars to {OUT_DIR}')


if __name__ == '__main__':
    main()
