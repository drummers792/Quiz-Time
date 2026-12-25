export const DISPLAY_THEME_STORAGE_KEY = 'quiz-time-display-theme';
export const LEGACY_CHRISTMAS_STORAGE_KEY = 'quiz-time-christmas-mode';

export const DISPLAY_THEMES = Object.freeze({
  standard: Object.freeze({
    id: 'standard',
    label: 'Standard studio',
    bodyClass: '',
    buzzAsset: '',
    buzzAlt: '',
  }),
  christmas: Object.freeze({
    id: 'christmas',
    label: 'Christmas',
    bodyClass: 'christmas-mode',
    buzzAsset: 'assets/host/buzz-christmas.webp',
    buzzAlt: 'Buzz, the robot quiz host, dressed for Christmas',
  }),
});

export function normalizeDisplayTheme(themeId, legacyChristmasMode = false) {
  if (Object.prototype.hasOwnProperty.call(DISPLAY_THEMES, themeId)) {
    return themeId;
  }
  return legacyChristmasMode === true ? 'christmas' : 'standard';
}

export function displayThemeFromMeta(meta) {
  const explicitTheme = normalizeDisplayTheme(meta?.displayTheme);
  if (meta?.christmasMode === true && explicitTheme === 'standard') {
    return 'christmas';
  }
  if (meta?.christmasMode === false && meta?.displayTheme === 'christmas') {
    return 'standard';
  }
  return explicitTheme;
}

export function displayThemePayload(themeId) {
  const normalized = normalizeDisplayTheme(themeId);
  return {
    displayTheme: normalized,
    christmasMode: normalized === 'christmas',
  };
}

export function readStoredDisplayTheme(storage) {
  return normalizeDisplayTheme(
    storage.getItem(DISPLAY_THEME_STORAGE_KEY),
    storage.getItem(LEGACY_CHRISTMAS_STORAGE_KEY) === 'true',
  );
}

export function storeDisplayTheme(storage, themeId) {
  const normalized = normalizeDisplayTheme(themeId);
  storage.setItem(DISPLAY_THEME_STORAGE_KEY, normalized);
  storage.setItem(LEGACY_CHRISTMAS_STORAGE_KEY, String(normalized === 'christmas'));
  return normalized;
}

export function applyDisplayTheme(document, themeId) {
  const normalized = normalizeDisplayTheme(themeId);
  document.body.dataset.displayTheme = normalized;
  Object.values(DISPLAY_THEMES).forEach((theme) => {
    if (theme.bodyClass) {
      document.body.classList.toggle(theme.bodyClass, theme.id === normalized);
    }
  });
  return DISPLAY_THEMES[normalized];
}

export function themedBuzzAsset(themeId, normalPath, themedAssetAvailable = true) {
  const theme = DISPLAY_THEMES[normalizeDisplayTheme(themeId)];
  return themedAssetAvailable && theme.buzzAsset ? theme.buzzAsset : normalPath;
}
