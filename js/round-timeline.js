import { arrayLikeToArray } from './question-pack.js';

export const ROUND_TYPE_VALUES = ['standard', 'lightning', 'double-points', 'specialist', 'true-false', 'wager'];

export function normalizeRoundType(value) {
  return ROUND_TYPE_VALUES.includes(value) ? value : 'standard';
}

export function roundTypesArray(value) {
  return (arrayLikeToArray(value) || []).map(normalizeRoundType);
}

export function roundConfigsArray(value) {
  return (arrayLikeToArray(value) || []).map((entry) => ({
    type: normalizeRoundType(entry?.type),
    questionCount: Number.isInteger(entry?.questionCount) ? entry.questionCount : 0,
  }));
}

function roundLengthsFor(totalQuestions, roundCount) {
  if (roundCount <= 0) {
    return [];
  }
  const baseLength = Math.floor(totalQuestions / roundCount);
  const remainder = totalQuestions % roundCount;
  return Array.from({ length: roundCount }, (_, index) => baseLength + (index < remainder ? 1 : 0));
}

export function buildRoundTimeline({
  roundCount = 0,
  roundTypes = [],
  roundConfigs = [],
  standardQuestionCount = 0,
  specialistQuestionCount = 0,
} = {}) {
  const configuredTypes = roundTypesArray(roundTypes);
  const configs = roundConfigsArray(roundConfigs);
  const types = Array.from({ length: Math.max(configuredTypes.length, configs.length) }, (_, index) => (
    normalizeRoundType(configs[index]?.type || configuredTypes[index])
  ));
  const effectiveRoundCount = roundCount > 0 ? roundCount : (standardQuestionCount > 0 ? 1 : 0);
  const inlineSpecialist = types.slice(0, effectiveRoundCount).includes('specialist') && specialistQuestionCount > 0;
  const entries = [];
  let cursor = 0;
  let standardCursor = 0;

  if (!inlineSpecialist && specialistQuestionCount > 0) {
    entries.push({
      round: 0,
      type: 'specialist',
      start: 0,
      length: specialistQuestionCount,
      standardStart: null,
      specialistStart: 0,
    });
    cursor = specialistQuestionCount;
  }

  const standardRoundCount = inlineSpecialist
    ? types.slice(0, effectiveRoundCount).filter((type) => type !== 'specialist').length
    : effectiveRoundCount;
  const standardLengths = roundLengthsFor(standardQuestionCount, standardRoundCount);
  let standardRoundOrdinal = 0;

  for (let round = 1; round <= effectiveRoundCount; round += 1) {
    const configuredType = normalizeRoundType(types[round - 1]);
    const isSpecialist = inlineSpecialist && configuredType === 'specialist';
    const type = configuredType === 'specialist' && !isSpecialist ? 'standard' : configuredType;
    const configuredLength = configs[round - 1]?.questionCount || 0;
    const length = isSpecialist
      ? specialistQuestionCount
      : configuredLength > 0
        ? configuredLength
        : standardLengths[standardRoundOrdinal] || 0;
    entries.push({
      round,
      type,
      start: cursor,
      length,
      standardStart: isSpecialist ? null : standardCursor,
      specialistStart: isSpecialist ? 0 : null,
    });
    cursor += length;
    if (!isSpecialist) {
      standardCursor += length;
      standardRoundOrdinal += 1;
    }
  }

  return entries;
}

export function questionLocationFor(timeline, questionIndex) {
  if (!Number.isInteger(questionIndex) || questionIndex < 0) {
    return null;
  }
  const entry = (timeline || []).find((roundEntry) => (
    questionIndex >= roundEntry.start && questionIndex < roundEntry.start + roundEntry.length
  ));
  if (!entry) {
    return null;
  }

  const offset = questionIndex - entry.start;
  const specialist = entry.type === 'specialist';
  return {
    index: questionIndex,
    round: entry.round,
    type: entry.type,
    mode: specialist ? 'specialist' : 'standard',
    offset,
    firstInRound: offset === 0,
    lastInRound: offset === entry.length - 1,
    standardIndex: specialist ? null : entry.standardStart + offset,
    specialistStepIndex: specialist ? entry.specialistStart + offset : null,
  };
}

export function roundEntryForStandardIndex(timeline, standardIndex) {
  return (timeline || []).find((entry) => (
    entry.type !== 'specialist'
    && standardIndex >= entry.standardStart
    && standardIndex < entry.standardStart + entry.length
  )) || null;
}

export function timelineQuestionCount(timeline) {
  return (timeline || []).reduce((total, entry) => total + entry.length, 0);
}
