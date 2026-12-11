const MAX_QUESTIONS = 50;
const MAX_TEXT_LENGTH = 500;
const MAX_OPTION_LENGTH = 160;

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

function arrayLikeToArray(value) {
  if (Array.isArray(value)) {
    return value;
  }
  return numericKeyedObjectToArray(value);
}

export function normalizeQuestionPack(rawPack) {
  if (!isPlainObject(rawPack)) {
    return rawPack;
  }

  const questions = arrayLikeToArray(rawPack.questions);
  return {
    ...rawPack,
    questions: questions?.map((question) => {
      if (!isPlainObject(question)) {
        return question;
      }
      return {
        ...question,
        options: arrayLikeToArray(question.options) ?? question.options,
      };
    }) ?? rawPack.questions,
  };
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

export function validateQuestionPack(rawPack) {
  const errors = [];
  const pack = normalizeQuestionPack(rawPack);

  if (!isPlainObject(pack)) {
    return { valid: false, errors: ['The question pack must be an object.'], pack: rawPack };
  }

  validateString(pack.title, 'title', errors, { maxLength: 120 });
  validateString(pack.description, 'description', errors, { maxLength: 240, optional: true });

  if (pack.id !== undefined && (typeof pack.id !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9-]{0,63}$/.test(pack.id))) {
    errors.push('id must use only letters, numbers, and hyphens.');
  }

  if (pack.version !== undefined && (!Number.isInteger(pack.version) || pack.version < 1)) {
    errors.push('version must be a positive integer when present.');
  }

  if (!Array.isArray(pack.questions)) {
    errors.push('questions must be an array or contiguous numeric-keyed object.');
  } else if (pack.questions.length === 0) {
    errors.push('questions must contain at least one question.');
  } else if (pack.questions.length > MAX_QUESTIONS) {
    errors.push(`questions must contain at most ${MAX_QUESTIONS} questions.`);
  } else {
    pack.questions.forEach((question, questionIndex) => {
      const prefix = `questions[${questionIndex}]`;
      if (!isPlainObject(question)) {
        errors.push(`${prefix} must be an object.`);
        return;
      }

      validateString(question.text, `${prefix}.text`, errors, { maxLength: MAX_TEXT_LENGTH });
      validateString(question.explanation, `${prefix}.explanation`, errors, { maxLength: MAX_TEXT_LENGTH, optional: true });

      if (!Array.isArray(question.options) || question.options.length !== 4) {
        errors.push(`${prefix}.options must contain exactly four answers.`);
      } else {
        question.options.forEach((option, optionIndex) => {
          validateString(option, `${prefix}.options[${optionIndex}]`, errors, { maxLength: MAX_OPTION_LENGTH });
        });
      }

      if (!Number.isInteger(question.correctIndex) || question.correctIndex < 0 || question.correctIndex > 3) {
        errors.push(`${prefix}.correctIndex must be an integer from 0 to 3.`);
      }

      if (!Number.isInteger(question.timeLimitSeconds) || question.timeLimitSeconds < 5 || question.timeLimitSeconds > 120) {
        errors.push(`${prefix}.timeLimitSeconds must be an integer from 5 to 120.`);
      }

      if (question.round !== undefined && (!Number.isInteger(question.round) || question.round < 1 || question.round > 20)) {
        errors.push(`${prefix}.round must be an integer from 1 to 20 when present.`);
      }
    });

    const rounds = pack.questions.map((question) => (Number.isInteger(question?.round) ? question.round : 1));
    rounds.forEach((round, index) => {
      const previous = index === 0 ? 1 : rounds[index - 1];
      if ((index === 0 && round !== 1) || round < previous || round > previous + 1) {
        errors.push('question rounds must be contiguous, non-decreasing, and start at round 1.');
      }
    });
  }

  return { valid: errors.length === 0, errors, pack };
}

export function publicQuestionFor(pack, questionIndex) {
  const question = normalizeQuestionPack(pack).questions?.[questionIndex];
  if (!question) {
    return null;
  }

  return {
    index: questionIndex,
    text: question.text,
    options: [...question.options],
    timeLimitSeconds: question.timeLimitSeconds,
    round: Number.isInteger(question.round) ? question.round : 1,
  };
}
