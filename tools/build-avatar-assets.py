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
    'characters': {
        'set': 'characters',
        'prefix': 'character',
        'entries': [
            ('robot', 'Robot', '#ef2d32'),
            ('alien', 'Alien', '#f47a20'),
            ('vampire', 'Vampire', '#f5d342'),
            ('werewolf', 'Werewolf', '#54c94f'),
            ('detective', 'Detective', '#22c5d6'),
            ('cowboy', 'Cowboy', '#2f82e8'),
            ('skeleton', 'Disco skeleton', '#8c3ddb'),
            ('scientist', 'Mad scientist', '#ed2f9e'),
        ],
    },
    'characters-more': {
        'set': 'characters',
        'prefix': 'character',
        'entries': [
            ('witch', 'Witch', '#ef2d32'),
            ('astronaut', 'Astronaut', '#f47a20'),
            ('pirate', 'Pirate captain', '#f5d342'),
            ('superhero', 'Superhero', '#54c94f'),
            ('sleuth', 'Noir detective', '#22c5d6'),
            ('rockstar', 'Rock star', '#2f82e8'),
            ('inventor', 'Inventor', '#8c3ddb'),
            ('android', 'Android', '#ed2f9e'),
        ],
    },
    'symbols': {
        'set': 'symbols',
        'prefix': 'symbol',
        'entries': [
            ('lightning', 'Lightning bolt', '#ef2d32'),
            ('skull', 'Skull', '#f47a20'),
            ('rocket', 'Rocket', '#f5d342'),
            ('crown', 'Crown', '#54c94f'),
            ('dice', 'Dice', '#22c5d6'),
            ('vinyl', 'Vinyl record', '#2f82e8'),
            ('starburst', 'Exploding star', '#8c3ddb'),
            ('joystick', 'Arcade joystick', '#ed2f9e'),
        ],
    },
}

CHARACTER_DISPLAY_ORDER = [
    'character-robot',
    'character-witch',
    'character-alien',
    'character-astronaut',
    'character-vampire',
    'character-pirate',
    'character-werewolf',
    'character-superhero',
    'character-detective',
    'character-sleuth',
    'character-cowboy',
    'character-rockstar',
    'character-skeleton',
    'character-inventor',
    'character-scientist',
    'character-android',
]


def crop_avatars(sheet_name, config):
    sheet = Image.open(SOURCE_DIR / f'avatar-roll-{sheet_name}.png').convert('RGB')
    outputs = []
    entries = config['entries']
    prefix = config['prefix']
    set_name = config.get('set', sheet_name)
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
            filename = f'{prefix}-{slug}.webp'
            crop.save(OUT_DIR / filename, quality=88, method=6)
            outputs.append({
                'id': f'{prefix}-{slug}',
                'set': set_name,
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
    for sheet_name, config in SETS.items():
        avatars.extend(crop_avatars(sheet_name, config))
    avatars_by_id = {avatar['id']: avatar for avatar in avatars}
    avatars = [avatars_by_id.pop(avatar_id) for avatar_id in CHARACTER_DISPLAY_ORDER]
    avatars.extend(avatars_by_id.values())
    manifest = OUT_DIR / 'avatars-manifest.json'
    manifest.write_text(json.dumps(avatars, indent=2) + '\n')
    write_avatar_module(avatars)
    print(f'wrote {len(avatars)} avatars to {OUT_DIR}')


if __name__ == '__main__':
    main()
