import { arrayLikeToArray } from './question-pack.js';
import {
  buildRoundTimeline,
  questionLocationFor,
  timelineQuestionCount,
} from './round-timeline.js';

export const HOST_COMMAND_TYPES = Object.freeze([
  'start-game',
  'advance',
  'reveal',
  'toggle-automation',
  'end-session',
]);

export const HOST_COMMAND_LABELS = Object.freeze({
  'start-game': 'Start game',
  advance: 'Advance',
  reveal: 'Reveal',
  'toggle-automation': 'Pause or resume auto-flow',
  'end-session': 'End session',
});

export function isHostCommandType(type) {
  return HOST_COMMAND_TYPES.includes(type);
}

function positiveInteger(value, maximum = Number.MAX_SAFE_INTEGER) {
  const number = Number(value);
  return Number.isInteger(number) && number >= 1 && number <= maximum ? number : 0;
}

export function standardQuestionCountForMeta(meta) {
  if (Number.isInteger(meta?.questionCount) && meta.questionCount >= 0) {
    return meta.questionCount;
  }
  return (arrayLikeToArray(meta?.questionOrder) || []).length;
}

export function specialistQuestionCountForMeta(meta) {
  return Number.isInteger(meta?.specialistQuestionCount) && meta.specialistQuestionCount > 0
    ? meta.specialistQuestionCount
    : 0;
}

export function roundTimelineForMeta(meta) {
  return buildRoundTimeline({
    roundCount: positiveInteger(meta?.roundCount, 10),
    roundTypes: meta?.roundTypes,
    roundConfigs: meta?.roundConfigs,
    standardQuestionCount: standardQuestionCountForMeta(meta),
    specialistQuestionCount: specialistQuestionCountForMeta(meta),
  });
}

export function questionLocationForMeta(meta, questionIndex) {
  return questionLocationFor(roundTimelineForMeta(meta), questionIndex);
}

export function totalQuestionCountForMeta(meta) {
  const timelineCount = timelineQuestionCount(roundTimelineForMeta(meta));
  return timelineCount > 0
    ? timelineCount
    : standardQuestionCountForMeta(meta) + specialistQuestionCountForMeta(meta);
}

export function activeRevealModeForMeta(meta) {
  const mode = meta?.revealMode;
  return ['question', 'round', 'game'].includes(mode) ? mode : 'question';
}

export function activeAutomationModeForMeta(meta) {
  const mode = meta?.automationMode;
  return ['manual', 'questions', 'full'].includes(mode) ? mode : 'manual';
}

export function shouldRevealAfterQuestionForMeta(meta, questionIndex) {
  const location = questionLocationForMeta(meta, questionIndex);
  if (location?.type === 'wager') {
    return true;
  }
  const nextLocation = questionLocationForMeta(meta, questionIndex + 1);
  if (nextLocation?.type === 'wager' && nextLocation.round !== location?.round) {
    return true;
  }
  const mode = activeRevealModeForMeta(meta);
  if (mode === 'question') {
    return true;
  }
  if (mode === 'round') {
    return location?.lastInRound !== false;
  }
  const totalQuestions = totalQuestionCountForMeta(meta);
  return totalQuestions > 0 && questionIndex >= totalQuestions - 1;
}

export function hostControlAvailability(meta, {
  connectedPlayerCount = 0,
  allPlayersSelected = false,
} = {}) {
  const state = meta?.state || 'lobby';
  const totalQuestions = totalQuestionCountForMeta(meta);
  const questionIndex = Number.isInteger(meta?.questionIndex) ? meta.questionIndex : 0;
  const canStartLobby = Boolean(
    meta
    && state === 'lobby'
    && connectedPlayerCount > 0
    && totalQuestions > 0,
  );
  const canStartSpecialist = Boolean(
    meta
    && state === 'specialist-select'
    && allPlayersSelected,
  );
  const inQuestion = Boolean(meta && state === 'question');
  const inReveal = Boolean(meta && state === 'reveal');
  const inRoundIntro = Boolean(meta && state === 'round-intro');
  const inWagerSelect = Boolean(meta && state === 'wager-select');
  const mustRevealNow = inQuestion && shouldRevealAfterQuestionForMeta(meta, questionIndex);
  const revealIndex = Number.isInteger(meta?.revealIndex) ? meta.revealIndex : questionIndex;
  const revealThrough = Number.isInteger(meta?.revealThrough) ? meta.revealThrough : questionIndex;
  const automationMode = activeAutomationModeForMeta(meta);

  let nextLabel = 'Next question';
  if (inRoundIntro) {
    nextLabel = 'Start round';
  } else if (inWagerSelect) {
    nextLabel = 'Start question';
  } else if (inReveal && revealIndex < revealThrough) {
    nextLabel = 'Next answer';
  } else if (totalQuestions > 0 && questionIndex >= totalQuestions - 1) {
    nextLabel = 'Finish game';
  }

  return {
    state,
    questionIndex,
    totalQuestions,
    canStart: canStartLobby || canStartSpecialist,
    canAdvance: Boolean(meta && (inRoundIntro || inWagerSelect || (inQuestion && !mustRevealNow) || inReveal)),
    canReveal: Boolean(meta && mustRevealNow),
    canToggleAutomation: Boolean(meta && automationMode !== 'manual' && state !== 'finished'),
    canEnd: Boolean(meta),
    startLabel: state === 'specialist-select' ? 'Start specialist round' : 'Start game',
    nextLabel,
    revealLabel: activeRevealModeForMeta(meta) === 'question' ? 'Reveal answer' : 'Reveal answers',
    automationLabel: meta?.automationPaused === true ? 'Resume auto-flow' : 'Pause auto-flow',
  };
}
