export const WAGER_MINIMUM_CAP = 500;
export const WAGER_STEP = 50;

export function wagerCapForScore(score) {
  const normalizedScore = Math.max(0, Math.floor(Number(score) || 0));
  return Math.max(WAGER_MINIMUM_CAP, normalizedScore);
}

export function normalizeWagerAmount(value, cap) {
  const amount = Number(value);
  const normalizedCap = Math.max(0, Math.floor(Number(cap) || 0));
  if (!Number.isFinite(amount) || normalizedCap <= 0) {
    return 0;
  }
  return Math.max(0, Math.min(normalizedCap, Math.floor(amount)));
}

export function defaultWagerAmount(cap) {
  const normalizedCap = Math.max(0, Math.floor(Number(cap) || 0));
  if (normalizedCap <= 0) {
    return 0;
  }
  const half = Math.floor(normalizedCap / 2 / WAGER_STEP) * WAGER_STEP;
  return Math.max(Math.min(WAGER_STEP, normalizedCap), half || normalizedCap);
}
