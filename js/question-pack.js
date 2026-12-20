const MAX_STANDARD_QUESTIONS = 200;
const MAX_SPECIALIST_QUESTIONS = 50;
const MAX_TEXT_LENGTH = 500;
const MAX_OPTION_LENGTH = 160;
const MAX_SPECIALIST_SUBJECTS = 20;
const MAX_IMAGE_URL_LENGTH = 1000;
const MAX_IMAGE_TEXT_LENGTH = 240;
const MAX_CLOSEST_NUMBER = 1e12;
const MAX_UNIT_LENGTH = 40;

function isPlainObject(value) {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function numericKeyedObjectToArray(value) {
  if (!isPlainObject(value)) {
    return null;
  }

  const keys = Object.keys(value);
  if (keys.length === 0 || keys.some((key) => !/^\d+$/.test(key))) {
    return null;
  }

  const indexes = keys.map(Number).sort((a, b) => a - b);
  const contiguous = indexes.every((index, position) => index === position);
  return contiguous ? indexes.map((index) => value[String(index)]) : null;
}

export function arrayLikeToArray(value) {
  if (Array.isArray(value)) {
    return value;
  }
  return numericKeyedObjectToArray(value);
}

function normalizeQuestion(question) {
  if (!isPlainObject(question)) {
    return question;
  }
  const normalized = { ...question };
  if ('options' in question) {
    normalized.options = arrayLikeToArray(question.options) ?? question.options;
  }
  if (question.type === 'true-false') {
    normalized.options = ['True', 'False'];
    if (typeof question.correctBoolean === 'boolean') {
      normalized.correctIndex = question.correctBoolean ? 0 : 1;
    }
  }
  return normalized;
}

export function normalizeQuestionPack(rawPack) {
  if (!isPlainObject(rawPack)) {
    return rawPack;
  }

  const questions = arrayLikeToArray(rawPack.questions);
  const specialistSubjects = isPlainObject(rawPack.specialistRound?.subjects)
    ? Object.fromEntries(Object.entries(rawPack.specialistRound.subjects).map(([subjectId, subject]) => [
      subjectId,
      isPlainObject(subject)
        ? {
          ...subject,
          questions: arrayLikeToArray(subject.questions)?.map(normalizeQuestion) ?? subject.questions,
        }
        : subject,
    ]))
    : rawPack.specialistRound?.subjects;

  return {
    ...rawPack,
    questions: questions?.map(normalizeQuestion) ?? rawPack.questions,
    ...(rawPack.specialistRound === undefined ? {} : {
      specialistRound: isPlainObject(rawPack.specialistRound)
        ? { ...rawPack.specialistRound, subjects: specialistSubjects }
        : rawPack.specialistRound,
    }),
  };
}

export function questionType(question) {
  if (question?.type === 'closest-number') {
    return 'closest-number';
  }
  return question?.type === 'true-false' ? 'true-false' : 'multiple-choice';
}

export function isClosestNumberQuestion(question) {
  return questionType(question) === 'closest-number';
}

export function isTrueFalseQuestion(question) {
  return questionType(question) === 'true-false';
}

function stableQuestionHash(question) {
  const identity = isClosestNumberQuestion(question)
    ? [question?.type, question?.text || '', question?.correctNumber, question?.minValue, question?.maxValue, question?.unit || '']
    : isTrueFalseQuestion(question)
      ? [question?.type, question?.text || '', question?.correctBoolean]
      : [question?.text || '', question?.options || []];
  const text = JSON.stringify(identity);
  let hash = 0x811c9dc5;
  for (let index = 0; index < text.length; index += 1) {
    hash ^= text.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(16).padStart(8, '0');
}

export function questionIdFor(question) {
  return typeof question?.id === 'string' && question.id.trim()
    ? question.id
    : `q-${stableQuestionHash(question)}`;
}

export function questionEntries(pack) {
  return (arrayLikeToArray(normalizeQuestionPack(pack)?.questions) || []).map((question, sourceIndex) => ({
    id: questionIdFor(question),
    question,
    sourceIndex,
  }));
}

export function normalizedQuestionText(value) {
  return String(value || '').trim().toLowerCase().replace(/\s+/g, ' ');
}

export function questionTextFingerprint(question) {
  const text = normalizedQuestionText(question?.text);
  return text ? `${questionType(question)}:${text}` : '';
}

export function questionTextLocations(pack) {
  const normalizedPack = normalizeQuestionPack(pack);
  const locations = [];
  (arrayLikeToArray(normalizedPack?.questions) || []).forEach((question, questionIndex) => {
    const fingerprint = questionTextFingerprint(question);
    if (fingerprint) {
      locations.push({
        fingerprint,
        text: String(question.text || '').trim(),
        label: `standard ${questionIndex + 1}`,
        type: questionType(question),
      });
    }
  });

  Object.entries(normalizedPack?.specialistRound?.subjects || {}).forEach(([subjectId, subject]) => {
    (arrayLikeToArray(subject?.questions) || []).forEach((question, questionIndex) => {
      const fingerprint = questionTextFingerprint(question);
      if (fingerprint) {
        locations.push({
          fingerprint,
          text: String(question.text || '').trim(),
          label: `${subject?.title || subjectId} ${questionIndex + 1}`,
          type: questionType(question),
        });
      }
    });
  });
  return locations;
}

export function duplicateQuestionGroups(pack) {
  const groups = new Map();
  questionTextLocations(pack).forEach((location) => {
    if (!groups.has(location.fingerprint)) {
      groups.set(location.fingerprint, []);
    }
    groups.get(location.fingerprint).push(location);
  });
  return [...groups.values()].filter((group) => group.length > 1);
}

function validateString(value, field, errors, { maxLength, optional = false }) {
  if (value === undefined && optional) {
    return;
  }
  if (typeof value !== 'string' || value.trim().length === 0) {
    errors.push(`${field} must be a non-empty string.`);
    return;
  }
  if (value.length > maxLength) {
    errors.push(`${field} must be at most ${maxLength} characters.`);
  }
}

function validateImage(image, prefix, errors) {
  if (!isPlainObject(image)) {
    errors.push(`${prefix} must be an object.`);
    return;
  }

  validateString(image.url, `${prefix}.url`, errors, { maxLength: MAX_IMAGE_URL_LENGTH });
  if (typeof image.url === 'string' && !/^(https:\/\/|assets\/|images\/)/.test(image.url)) {
    errors.push(`${prefix}.url must be an https URL or an assets/images relative path.`);
  }
  validateString(image.alt, `${prefix}.alt`, errors, { maxLength: MAX_IMAGE_TEXT_LENGTH });
  validateString(image.credit, `${prefix}.credit`, errors, { maxLength: MAX_IMAGE_TEXT_LENGTH, optional: true });
}

function validateOption(option, prefix, errors) {
  if (typeof option === 'string') {
    validateString(option, prefix, errors, { maxLength: MAX_OPTION_LENGTH });
    return;
  }
  if (!isPlainObject(option)) {
    errors.push(`${prefix} must be a string or an object.`);
    return;
  }

  validateString(option.text, `${prefix}.text`, errors, { maxLength: MAX_OPTION_LENGTH, optional: true });
  if (option.image !== undefined) {
    validateImage(option.image, `${prefix}.image`, errors);
  }
  if (!option.text && !option.image) {
    errors.push(`${prefix} must contain text, an image, or both.`);
  }
}

function validateQuestion(question, prefix, errors) {
  if (!isPlainObject(question)) {
    errors.push(`${prefix} must be an object.`);
    return;
  }

  validateString(question.text, `${prefix}.text`, errors, { maxLength: MAX_TEXT_LENGTH });
  validateString(question.explanation, `${prefix}.explanation`, errors, { maxLength: MAX_TEXT_LENGTH, optional: true });

  if (question.id !== undefined && (typeof question.id !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9-]{0,63}$/.test(question.id))) {
    errors.push(`${prefix}.id must use only letters, numbers, and hyphens.`);
  }

  if (question.type !== undefined && !['multiple-choice', 'closest-number', 'true-false'].includes(question.type)) {
    errors.push(`${prefix}.type must be "multiple-choice", "closest-number", or "true-false".`);
  }

  if (isClosestNumberQuestion(question)) {
    if (question.options !== undefined) {
      errors.push(`${prefix}.options must be omitted for closest-number questions.`);
    }
    if (question.correctIndex !== undefined) {
      errors.push(`${prefix}.correctIndex must be omitted for closest-number questions.`);
    }
    if (!Number.isFinite(question.correctNumber) || Math.abs(question.correctNumber) > MAX_CLOSEST_NUMBER) {
      errors.push(`${prefix}.correctNumber must be a finite number with absolute value at most ${MAX_CLOSEST_NUMBER}.`);
    }
    ['minValue', 'maxValue'].forEach((field) => {
      if (question[field] !== undefined && (!Number.isFinite(question[field]) || Math.abs(question[field]) > MAX_CLOSEST_NUMBER)) {
        errors.push(`${prefix}.${field} must be a finite number with absolute value at most ${MAX_CLOSEST_NUMBER}.`);
      }
    });
    if (Number.isFinite(question.minValue) && Number.isFinite(question.maxValue) && question.minValue >= question.maxValue) {
      errors.push(`${prefix}.minValue must be less than maxValue.`);
    }
    if (Number.isFinite(question.correctNumber)) {
      if (Number.isFinite(question.minValue) && question.correctNumber < question.minValue) {
        errors.push(`${prefix}.correctNumber must be at least minValue.`);
      }
      if (Number.isFinite(question.maxValue) && question.correctNumber > question.maxValue) {
        errors.push(`${prefix}.correctNumber must be at most maxValue.`);
      }
    }
    if (question.decimalPlaces !== undefined && (!Number.isInteger(question.decimalPlaces) || question.decimalPlaces < 0 || question.decimalPlaces > 3)) {
      errors.push(`${prefix}.decimalPlaces must be an integer from 0 to 3.`);
    }
    validateString(question.unit, `${prefix}.unit`, errors, { maxLength: MAX_UNIT_LENGTH, optional: true });
  } else if (isTrueFalseQuestion(question)) {
    if (typeof question.correctBoolean !== 'boolean') {
      errors.push(`${prefix}.correctBoolean must be true or false.`);
    }
    ['correctNumber', 'minValue', 'maxValue', 'decimalPlaces', 'unit'].forEach((field) => {
      if (question[field] !== undefined) {
        errors.push(`${prefix}.${field} is only valid for closest-number questions.`);
      }
    });
  } else {
    if (!Array.isArray(question.options) || question.options.length !== 4) {
      errors.push(`${prefix}.options must contain exactly four answers.`);
    } else {
      question.options.forEach((option, optionIndex) => {
        validateOption(option, `${prefix}.options[${optionIndex}]`, errors);
      });
    }

    ['correctNumber', 'minValue', 'maxValue', 'decimalPlaces', 'unit'].forEach((field) => {
      if (question[field] !== undefined) {
        errors.push(`${prefix}.${field} is only valid for closest-number questions.`);
      }
    });

    if (!Number.isInteger(question.correctIndex) || question.correctIndex < 0 || question.correctIndex > 3) {
      errors.push(`${prefix}.correctIndex must be an integer from 0 to 3.`);
    }
  }

  if (question.image !== undefined) {
    validateImage(question.image, `${prefix}.image`, errors);
  }

  if (!Number.isInteger(question.timeLimitSeconds) || question.timeLimitSeconds < 5 || question.timeLimitSeconds > 120) {
    errors.push(`${prefix}.timeLimitSeconds must be an integer from 5 to 120.`);
  }

  if (question.round !== undefined && (!Number.isInteger(question.round) || question.round < 1 || question.round > 20)) {
    errors.push(`${prefix}.round must be an integer from 1 to 20 when present.`);
  }
}

function validateStandardQuestions(pack, errors) {
  const specialistRoundPresent = isPlainObject(pack.specialistRound);
  if (pack.questions === undefined && specialistRoundPresent) {
    pack.questions = [];
    return;
  }
  if (!Array.isArray(pack.questions)) {
    errors.push('questions must be an array or contiguous numeric-keyed object.');
    return;
  }
  if (pack.questions.length === 0) {
    if (specialistRoundPresent) {
      return;
    }
    errors.push('questions must contain at least one question unless the pack provides a specialist round.');
    return;
  }
  if (pack.questions.length > MAX_STANDARD_QUESTIONS) {
    errors.push(`questions must contain at most ${MAX_STANDARD_QUESTIONS} questions.`);
    return;
  }

  pack.questions.forEach((question, questionIndex) => {
    validateQuestion(question, `questions[${questionIndex}]`, errors);
  });

  const questionIds = pack.questions.map((question) => questionIdFor(question));
  if (new Set(questionIds).size !== questionIds.length) {
    errors.push('question ids must be unique; duplicate legacy questions need explicit unique id values.');
  }
}

function validateSpecialistRound(pack, errors) {
  if (pack.specialistRound === undefined) {
    return;
  }
  if (!isPlainObject(pack.specialistRound)) {
    errors.push('specialistRound must be an object when present.');
    return;
  }

  validateString(pack.specialistRound.title, 'specialistRound.title', errors, { maxLength: 120 });
  const subjects = pack.specialistRound.subjects;
  if (!isPlainObject(subjects)) {
    errors.push('specialistRound.subjects must be an object.');
    return;
  }

  const entries = Object.entries(subjects);
  if (entries.length < 2 || entries.length > MAX_SPECIALIST_SUBJECTS) {
    errors.push('specialistRound.subjects must contain between 2 and 20 subjects.');
  }

  let expectedQuestionCount = null;
  entries.forEach(([subjectId, subject]) => {
    const prefix = `specialistRound.subjects.${subjectId}`;
    if (!/^[A-Za-z0-9][A-Za-z0-9-]{0,39}$/.test(subjectId)) {
      errors.push(`${prefix} key must use only letters, numbers, and hyphens.`);
    }
    if (!isPlainObject(subject)) {
      errors.push(`${prefix} must be an object.`);
      return;
    }

    validateString(subject.title, `${prefix}.title`, errors, { maxLength: 80 });
    if (!Array.isArray(subject.questions) || subject.questions.length === 0) {
      errors.push(`${prefix}.questions must be a non-empty array or contiguous numeric-keyed object.`);
      return;
    }
    if (subject.questions.length > MAX_SPECIALIST_QUESTIONS) {
      errors.push(`${prefix}.questions must contain at most ${MAX_SPECIALIST_QUESTIONS} questions.`);
    }

    if (expectedQuestionCount === null) {
      expectedQuestionCount = subject.questions.length;
    } else if (subject.questions.length !== expectedQuestionCount) {
      errors.push('every specialist subject must contain the same number of questions.');
    }

    subject.questions.forEach((question, questionIndex) => {
      validateQuestion(question, `${prefix}.questions[${questionIndex}]`, errors);
      if (isClosestNumberQuestion(question)) {
        errors.push(`${prefix}.questions[${questionIndex}] cannot use closest-number in a specialist round yet.`);
      }
    });
  });
}


function validateRawTrueFalseQuestionShape(question, prefix, errors) {
  if (!isPlainObject(question) || question.type !== 'true-false') {
    return;
  }
  const generatedOptions = Array.isArray(arrayLikeToArray(question.options))
    && arrayLikeToArray(question.options).length === 2
    && arrayLikeToArray(question.options)[0] === 'True'
    && arrayLikeToArray(question.options)[1] === 'False';
  if (question.options !== undefined && !generatedOptions) {
    errors.push(`${prefix}.options must be omitted for true-false questions.`);
  }
  const generatedCorrectIndex = typeof question.correctBoolean === 'boolean'
    && question.correctIndex === (question.correctBoolean ? 0 : 1);
  if (question.correctIndex !== undefined && !generatedCorrectIndex) {
    errors.push(`${prefix}.correctIndex must be omitted for true-false questions.`);
  }
}

function validateRawTrueFalseShapes(rawPack, errors) {
  if (!isPlainObject(rawPack)) {
    return;
  }
  (arrayLikeToArray(rawPack.questions) || []).forEach((question, questionIndex) => {
    validateRawTrueFalseQuestionShape(question, `questions[${questionIndex}]`, errors);
  });
  const subjects = rawPack.specialistRound?.subjects;
  if (!isPlainObject(subjects)) {
    return;
  }
  Object.entries(subjects).forEach(([subjectId, subject]) => {
    (arrayLikeToArray(subject?.questions) || []).forEach((question, questionIndex) => {
      validateRawTrueFalseQuestionShape(question, `specialistRound.subjects.${subjectId}.questions[${questionIndex}]`, errors);
    });
  });
}

export function validateQuestionPack(rawPack) {
  const errors = [];
  const pack = normalizeQuestionPack(rawPack);

  if (!isPlainObject(pack)) {
    return { valid: false, errors: ['The question pack must be an object.'], pack: rawPack };
  }

  validateString(pack.title, 'title', errors, { maxLength: 120 });
  validateString(pack.description, 'description', errors, { maxLength: 240, optional: true });
  validateString(pack.questionIdPrefix, 'questionIdPrefix', errors, { maxLength: 48, optional: true });

  if (typeof pack.questionIdPrefix === 'string' && !/^[A-Za-z0-9](?:[A-Za-z0-9-]{0,46}[A-Za-z0-9])?$/.test(pack.questionIdPrefix)) {
    errors.push('questionIdPrefix must use only letters, numbers, and hyphens, and must not end with a hyphen.');
  }

  if (pack.id !== undefined && (typeof pack.id !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9-]{0,63}$/.test(pack.id))) {
    errors.push('id must use only letters, numbers, and hyphens.');
  }

  if (pack.version !== undefined && (!Number.isInteger(pack.version) || pack.version < 1)) {
    errors.push('version must be a positive integer when present.');
  }

  if (pack.questionIdNextNumber !== undefined && (!Number.isInteger(pack.questionIdNextNumber) || pack.questionIdNextNumber < 1 || pack.questionIdNextNumber > 999999)) {
    errors.push('questionIdNextNumber must be an integer from 1 to 999999 when present.');
  }

  validateRawTrueFalseShapes(rawPack, errors);
  validateStandardQuestions(pack, errors);
  validateSpecialistRound(pack, errors);

  return { valid: errors.length === 0, errors, pack };
}

function publicImageFor(image) {
  if (!isPlainObject(image)) {
    return null;
  }
  return {
    url: image.url,
    alt: image.alt,
    ...(image.credit ? { credit: image.credit } : {}),
  };
}

export function optionText(option) {
  if (typeof option === 'string') {
    return option;
  }
  return option?.text || option?.image?.alt || 'Image answer';
}

export function optionImage(option) {
  return isPlainObject(option?.image) ? publicImageFor(option.image) : null;
}

export function publicOptionFor(option) {
  if (typeof option === 'string') {
    return option;
  }
  const publicOption = {};
  if (typeof option?.text === 'string') {
    publicOption.text = option.text;
  }
  const image = optionImage(option);
  if (image) {
    publicOption.image = image;
  }
  return publicOption;
}

export function publicQuestionFor(pack, questionIndex) {
  const question = normalizeQuestionPack(pack).questions?.[questionIndex];
  if (!question) {
    return null;
  }

  const baseQuestion = {
    index: questionIndex,
    type: questionType(question),
    text: question.text,
    ...(question.image ? { image: publicImageFor(question.image) } : {}),
    timeLimitSeconds: question.timeLimitSeconds,
    round: Number.isInteger(question.round) ? question.round : 1,
  };

  if (isClosestNumberQuestion(question)) {
    return {
      ...baseQuestion,
      ...(Number.isFinite(question.minValue) ? { minValue: question.minValue } : {}),
      ...(Number.isFinite(question.maxValue) ? { maxValue: question.maxValue } : {}),
      ...(Number.isInteger(question.decimalPlaces) ? { decimalPlaces: question.decimalPlaces } : {}),
      ...(question.unit ? { unit: question.unit } : {}),
    };
  }

  return {
    ...baseQuestion,
    options: question.options.map(publicOptionFor),
  };
}

function stableKeyHash(value) {
  const text = String(value || '');
  let hash = 0x811c9dc5;
  for (let index = 0; index < text.length; index += 1) {
    hash ^= text.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(16).padStart(8, '0');
}

function sanitizeSubjectKeyPart(value) {
  return String(value || 'subject')
    .replace(/[^A-Za-z0-9-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '') || 'subject';
}

function combinedSubjectIdFor(packKey, subjectId) {
  const packPart = sanitizeSubjectKeyPart(packKey);
  const subjectPart = sanitizeSubjectKeyPart(subjectId);
  const base = packPart === subjectPart ? packPart : `${packPart}-${subjectPart}`;
  if (base.length <= 39) {
    return base;
  }
  const prefix = base.slice(0, 30).replace(/-+$/g, '');
  return `${prefix}-${stableKeyHash(base).slice(0, 8)}`;
}

export function isSpecialistNamedPack(pack, packKey = '') {
  return [packKey, pack?.id, pack?.title]
    .some((value) => typeof value === 'string' && /^specialist\b/i.test(value.trim()));
}

export function specialistSubjectTitleForPack(pack, packKey = '') {
  const fallback = pack?.title || pack?.id || packKey || 'Specialist subject';
  const stripped = String(fallback).trim().replace(/^specialist\b\s*[:\-–—]?\s*/i, '').trim();
  return stripped || fallback;
}

export function isSingleSubjectSpecialistPack(pack, packKey = '') {
  return specialistQuestionCount(pack) === 0
    && isSpecialistNamedPack(pack, packKey)
    && Array.isArray(normalizeQuestionPack(pack)?.questions)
    && normalizeQuestionPack(pack).questions.length > 0;
}

export function combinedSpecialistPack(packEntries) {
  const subjects = {};
  const subjectSources = {};
  const sourcePackIds = [];

  packEntries.forEach(([packKey, rawPack]) => {
    const pack = normalizeQuestionPack(rawPack);
    let entries = specialistSubjectEntries(pack);
    if (entries.length === 0 && isSingleSubjectSpecialistPack(pack, packKey)) {
      entries = [[
        sanitizeSubjectKeyPart(packKey),
        {
          title: specialistSubjectTitleForPack(pack, packKey),
          questions: pack.questions,
        },
      ]];
    }
    if (entries.length === 0) {
      return;
    }

    sourcePackIds.push(packKey);
    entries.forEach(([subjectId, subject]) => {
      const combinedSubjectId = combinedSubjectIdFor(packKey, subjectId);
      subjects[combinedSubjectId] = {
        title: subject.title,
        questions: subject.questions,
      };
      subjectSources[combinedSubjectId] = packKey;
    });
  });

  if (Object.keys(subjects).length === 0) {
    return {
      valid: false,
      errors: ['No specialist subject sources were found.'],
      pack: null,
      sourcePackIds,
      subjectSources,
    };
  }

  const validation = validateQuestionPack({
    id: 'combined-specialist-sources',
    title: 'Combined specialist subjects',
    questions: [],
    specialistRound: {
      title: 'Specialist subjects',
      subjects,
    },
  });

  return {
    ...validation,
    sourcePackIds,
    subjectSources,
  };
}

export function specialistSubjectEntries(pack) {
  const subjects = normalizeQuestionPack(pack)?.specialistRound?.subjects;
  if (!isPlainObject(subjects)) {
    return [];
  }

  return Object.entries(subjects)
    .filter(([, subject]) => isPlainObject(subject) && Array.isArray(subject.questions))
    .sort(([aId, a], [bId, b]) => (a.title || aId).localeCompare(b.title || bId) || aId.localeCompare(bId));
}

export function specialistQuestionCount(pack) {
  return specialistSubjectEntries(pack)[0]?.[1]?.questions?.length || 0;
}
