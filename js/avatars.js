// Generated from assets/avatars/avatars-manifest.json by tools/build-avatar-assets.py.
export const AVATARS = [
  {
    id: "character-robot",
    set: "characters",
    slug: "robot",
    label: "Robot",
    color: "#ef2d32",
    src: "assets/avatars/character-robot.webp",
  },
  {
    id: "character-witch",
    set: "characters",
    slug: "witch",
    label: "Witch",
    color: "#ef2d32",
    src: "assets/avatars/character-witch.webp",
  },
  {
    id: "character-alien",
    set: "characters",
    slug: "alien",
    label: "Alien",
    color: "#f47a20",
    src: "assets/avatars/character-alien.webp",
  },
  {
    id: "character-astronaut",
    set: "characters",
    slug: "astronaut",
    label: "Astronaut",
    color: "#f47a20",
    src: "assets/avatars/character-astronaut.webp",
  },
  {
    id: "character-vampire",
    set: "characters",
    slug: "vampire",
    label: "Vampire",
    color: "#f5d342",
    src: "assets/avatars/character-vampire.webp",
  },
  {
    id: "character-pirate",
    set: "characters",
    slug: "pirate",
    label: "Pirate captain",
    color: "#f5d342",
    src: "assets/avatars/character-pirate.webp",
  },
  {
    id: "character-werewolf",
    set: "characters",
    slug: "werewolf",
    label: "Werewolf",
    color: "#54c94f",
    src: "assets/avatars/character-werewolf.webp",
  },
  {
    id: "character-superhero",
    set: "characters",
    slug: "superhero",
    label: "Superhero",
    color: "#54c94f",
    src: "assets/avatars/character-superhero.webp",
  },
  {
    id: "character-detective",
    set: "characters",
    slug: "detective",
    label: "Detective",
    color: "#22c5d6",
    src: "assets/avatars/character-detective.webp",
  },
  {
    id: "character-sleuth",
    set: "characters",
    slug: "sleuth",
    label: "Noir detective",
    color: "#22c5d6",
    src: "assets/avatars/character-sleuth.webp",
  },
  {
    id: "character-cowboy",
    set: "characters",
    slug: "cowboy",
    label: "Cowboy",
    color: "#2f82e8",
    src: "assets/avatars/character-cowboy.webp",
  },
  {
    id: "character-rockstar",
    set: "characters",
    slug: "rockstar",
    label: "Rock star",
    color: "#2f82e8",
    src: "assets/avatars/character-rockstar.webp",
  },
  {
    id: "character-skeleton",
    set: "characters",
    slug: "skeleton",
    label: "Disco skeleton",
    color: "#8c3ddb",
    src: "assets/avatars/character-skeleton.webp",
  },
  {
    id: "character-inventor",
    set: "characters",
    slug: "inventor",
    label: "Inventor",
    color: "#8c3ddb",
    src: "assets/avatars/character-inventor.webp",
  },
  {
    id: "character-scientist",
    set: "characters",
    slug: "scientist",
    label: "Mad scientist",
    color: "#ed2f9e",
    src: "assets/avatars/character-scientist.webp",
  },
  {
    id: "character-android",
    set: "characters",
    slug: "android",
    label: "Android",
    color: "#ed2f9e",
    src: "assets/avatars/character-android.webp",
  },
  {
    id: "symbol-lightning",
    set: "symbols",
    slug: "lightning",
    label: "Lightning bolt",
    color: "#ef2d32",
    src: "assets/avatars/symbol-lightning.webp",
  },
  {
    id: "symbol-skull",
    set: "symbols",
    slug: "skull",
    label: "Skull",
    color: "#f47a20",
    src: "assets/avatars/symbol-skull.webp",
  },
  {
    id: "symbol-rocket",
    set: "symbols",
    slug: "rocket",
    label: "Rocket",
    color: "#f5d342",
    src: "assets/avatars/symbol-rocket.webp",
  },
  {
    id: "symbol-crown",
    set: "symbols",
    slug: "crown",
    label: "Crown",
    color: "#54c94f",
    src: "assets/avatars/symbol-crown.webp",
  },
  {
    id: "symbol-dice",
    set: "symbols",
    slug: "dice",
    label: "Dice",
    color: "#22c5d6",
    src: "assets/avatars/symbol-dice.webp",
  },
  {
    id: "symbol-vinyl",
    set: "symbols",
    slug: "vinyl",
    label: "Vinyl record",
    color: "#2f82e8",
    src: "assets/avatars/symbol-vinyl.webp",
  },
  {
    id: "symbol-starburst",
    set: "symbols",
    slug: "starburst",
    label: "Exploding star",
    color: "#8c3ddb",
    src: "assets/avatars/symbol-starburst.webp",
  },
  {
    id: "symbol-joystick",
    set: "symbols",
    slug: "joystick",
    label: "Arcade joystick",
    color: "#ed2f9e",
    src: "assets/avatars/symbol-joystick.webp",
  },
];

export const AVATAR_COLORS = [
  "#ef2d32",
  "#f47a20",
  "#f5d342",
  "#54c94f",
  "#22c5d6",
  "#2f82e8",
  "#8c3ddb",
  "#ed2f9e",
];

export const DEFAULT_AVATAR_ID = 'character-robot';
export const DEFAULT_AVATAR_COLOR = "#ef2d32";

export function avatarById(id) {
  return AVATARS.find((avatar) => avatar.id === id) || null;
}

export function normalizeAvatarId(id) {
  return avatarById(id) ? id : DEFAULT_AVATAR_ID;
}

export function normalizeAvatarColor(color) {
  return AVATAR_COLORS.includes(color) ? color : DEFAULT_AVATAR_COLOR;
}

export function avatarForPlayer(player) {
  const explicit = avatarById(player?.avatarId);
  if (explicit) {
    return explicit;
  }
  const key = String(player?.name || DEFAULT_AVATAR_ID);
  const hash = [...key].reduce((total, character) => total + character.charCodeAt(0), 0);
  return AVATARS[hash % AVATARS.length] || avatarById(DEFAULT_AVATAR_ID);
}

export function createAvatarImage(player, { className = 'avatar-image' } = {}) {
  const avatar = avatarForPlayer(player);
  const image = document.createElement('img');
  image.className = className;
  image.src = avatar.src;
  image.alt = `${avatar.label} avatar`;
  image.style.borderColor = player?.avatarColor || avatar.color;
  return image;
}
