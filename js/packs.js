import {
  arrayLikeToArray,
  duplicateQuestionGroups,
  normalizedQuestionText,
  optionText,
  questionEntries,
  questionTextLocations,
  questionType,
  specialistQuestionCount,
  specialistSubjectEntries,
  validateQuestionPack,
} from './question-pack.js';

const authCard = document.querySelector('#packs-auth-card');
const manager = document.querySelector('#packs-manager');
const signinForm = document.querySelector('#packs-signin-form');
const emailInput = document.querySelector('#packs-email');
const passwordInput = document.querySelector('#packs-password');
const emailSigninButton = document.querySelector('#packs-email-signin-button');
const googleSigninButton = document.querySelector('#packs-google-signin-button');
const signoutButton = document.querySelector('#packs-signout-button');
const authError = document.querySelector('#packs-auth-error');
const authDiagnostic = document.querySelector('#packs-auth-diagnostic');
const newPackButton = document.querySelector('#new-pack-button');
const importPacksButton = document.querySelector('#import-packs-button');
const importInput = document.querySelector('#packs-import-input');
const refreshPacksButton = document.querySelector('#refresh-packs-button');
const importReview = document.querySelector('#import-review');
const importCandidateList = document.querySelector('#import-candidate-list');
const cancelImportButton = document.querySelector('#cancel-import-button');
const overwriteImportLabel = document.querySelector('#overwrite-import-label');
const overwriteImportCheckbox = document.querySelector('#overwrite-import-checkbox');
const confirmImportButton = document.querySelector('#confirm-import-button');
const packList = document.querySelector('#pack-list');
const packListStatus = document.querySelector('#packs-list-status');
const editorPanel = document.querySelector('#pack-editor-panel');
const editorModeLabel = document.querySelector('#editor-mode-label');
const savePackButton = document.querySelector('#save-pack-button');
const duplicatePackButton = document.querySelector('#duplicate-pack-button');
const exportPackButton = document.querySelector('#export-pack-button');
const deletePackButton = document.querySelector('#delete-pack-button');
const packIdInput = document.querySelector('#pack-id-input');
const packTitleInput = document.querySelector('#pack-title-input');
const packVersionInput = document.querySelector('#pack-version-input');
const packQuestionIdPrefixInput = document.querySelector('#pack-question-id-prefix-input');
const packDescriptionInput = document.querySelector('#pack-description-input');
const validationPanel = document.querySelector('#pack-validation-panel');
const editorError = document.querySelector('#packs-editor-error');
const editorStatus = document.querySelector('#packs-editor-status');
const questionList = document.querySelector('#question-list');
const addQuestionButton = document.querySelector('#add-question-button');
const questionEditor = document.querySelector('#question-editor');
const questionEditorTitle = document.querySelector('#question-editor-title');
const moveQuestionUpButton = document.querySelector('#move-question-up-button');
const moveQuestionDownButton = document.querySelector('#move-question-down-button');
const duplicateQuestionButton = document.querySelector('#duplicate-question-button');
const deleteQuestionButton = document.querySelector('#delete-question-button');
const questionTypeInput = document.querySelector('#question-type-input');
const questionIdInput = document.querySelector('#question-id-input');
const questionTimeInput = document.querySelector('#question-time-input');
const questionTextInput = document.querySelector('#question-text-input');
const questionCorrectIndexInput = document.querySelector('#question-correct-index-input');
const questionCorrectBooleanInput = document.querySelector('#question-correct-boolean-input');
const questionCorrectNumberInput = document.querySelector('#question-correct-number-input');
const questionMinInput = document.querySelector('#question-min-input');
const questionMaxInput = document.querySelector('#question-max-input');
const questionDecimalsInput = document.querySelector('#question-decimals-input');
const questionUnitInput = document.querySelector('#question-unit-input');
const questionExplanationInput = document.querySelector('#question-explanation-input');
const optionInputs = [0, 1, 2, 3].map((index) => document.querySelector(`#question-option-${index}`));
const specialistSummary = document.querySelector('#specialist-summary');
const copyDraftJsonButton = document.querySelector('#copy-draft-json-button');
const applyJsonButton = document.querySelector('#apply-json-button');
const packJsonInput = document.querySelector('#pack-json-input');

let firebaseApi = null;
let activeUser = null;
let packsData = {};
let selectedPackId = '';
let draftPack = null;
let selectedQuestionIndex = 0;
let draftDirty = false;
let loadToken = 0;
let importCandidates = [];

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

function showAuthError(message) {
  authError.textContent = message;
  authError.hidden = !message;
}

function showEditorError(message) {
  editorError.textContent = message;
  editorError.hidden = !message;
}

function setEditorStatus(message) {
  editorStatus.textContent = message || '';
}

function friendlyAuthError(error) {
  const code = error?.code || 'unknown-error';
  const messages = {
    'auth/configuration-not-found': 'This sign-in method is not enabled in Firebase Authentication.',
    'auth/invalid-credential': 'The email or password was not accepted. Check the host user in Firebase Authentication.',
    'auth/invalid-email': 'Enter a valid email address.',
    'auth/missing-password': 'Enter the host password.',
    'auth/network-request-failed': 'Firebase authentication could not be reached. Check the network connection.',
    'auth/popup-blocked': 'The browser blocked the Google sign-in popup.',
    'auth/popup-closed-by-user': 'The Google sign-in popup was closed before sign-in finished.',
    'auth/too-many-requests': 'Too many sign-in attempts. Wait a moment and try again.',
    'auth/unauthorized-domain': 'This domain is not authorised in Firebase Authentication settings.',
    'auth/user-disabled': 'This host user is disabled in Firebase Authentication.',
    'auth/user-not-found': 'No Firebase host user exists for that email address.',
    'auth/wrong-password': 'The host password is incorrect.',
  };
  return `${messages[code] || 'Firebase sign-in failed.'} (${code})`;
}

function friendlyDatabaseError(error) {
  const code = error?.code || error?.message || 'unknown-error';
  if (/permission/i.test(code)) {
    return 'Permission denied. Use an approved host account; question packs are host-only.';
  }
  if (/network|unavailable/i.test(code)) {
    return 'The Realtime Database could not be reached. Check the network connection.';
  }
  return `The question-pack database operation failed. (${code})`;
}

function sanitizePackId(value) {
  return String(value || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^[^a-z0-9]+/, '')
    .replace(/-+$/, '')
    .slice(0, 64) || 'question-pack';
}

function uniquePackId(base) {
  const cleanBase = sanitizePackId(base).slice(0, 52) || 'question-pack';
  if (!packsData[cleanBase]) {
    return cleanBase;
  }
  for (let index = 2; index < 1000; index += 1) {
    const candidate = `${cleanBase}-${index}`.slice(0, 64);
    if (!packsData[candidate]) {
      return candidate;
    }
  }
  return `${cleanBase}-${Date.now().toString(36)}`.slice(0, 64);
}

function standardQuestions() {
  if (!draftPack || typeof draftPack !== 'object' || !Array.isArray(draftPack.questions)) {
    return [];
  }
  return draftPack.questions;
}

function selectedQuestion() {
  return standardQuestions()[selectedQuestionIndex] || null;
}

function markDirty() {
  draftDirty = true;
  renderValidation();
}

function confirmDiscardDraft() {
  if (!draftDirty) {
    return true;
  }
  return window.confirm('Discard unsaved question-pack changes?');
}

function packQuestionCount(pack) {
  return (arrayLikeToArray(pack?.questions) || []).length;
}

function packSpecialistSummary(pack) {
  const subjects = specialistSubjectEntries(pack);
  if (subjects.length === 0) {
    return '';
  }
  return `${subjects.length} specialist subjects · ${specialistQuestionCount(pack)} questions per subject`;
}

function questionTypeLabel(type) {
  return {
    'multiple-choice': 'Multiple choice',
    'true-false': 'True/false',
    'closest-number': 'Closest number',
  }[type] || 'Multiple choice';
}

function shortText(value, length = 90) {
  const text = String(value || '').replace(/\s+/g, ' ').trim();
  return text.length > length ? `${text.slice(0, length - 1)}…` : text;
}

function crossPackFingerprintMap(excludeKey = '') {
  const fingerprints = new Map();
  Object.entries(packsData).forEach(([key, entry]) => {
    if (key === excludeKey || !entry?.pack || typeof entry.pack !== 'object') {
      return;
    }
    questionTextLocations(entry.pack).forEach((location) => {
      if (!fingerprints.has(location.fingerprint)) {
        fingerprints.set(location.fingerprint, []);
      }
      fingerprints.get(location.fingerprint).push({ ...location, packKey: key, packTitle: entry.pack.title || key });
    });
  });
  return fingerprints;
}

function duplicateWarningsForPack(pack, key) {
  const warnings = [];
  duplicateQuestionGroups(pack).slice(0, 5).forEach((group) => {
    warnings.push(`Duplicate question text inside this pack: “${shortText(group[0].text, 70)}” (${group.map((location) => location.label).join(', ')}).`);
  });

  const crossPack = crossPackFingerprintMap(key);
  const reported = new Set();
  questionTextLocations(pack).forEach((location) => {
    if (reported.has(location.fingerprint)) {
      return;
    }
    const matches = crossPack.get(location.fingerprint) || [];
    if (matches.length > 0) {
      reported.add(location.fingerprint);
      const packs = [...new Set(matches.map((match) => match.packTitle || match.packKey))].slice(0, 3).join(', ');
      warnings.push(`Question text also appears in ${packs}: “${shortText(location.text, 70)}”.`);
    }
  });

  const duplicateTitles = Object.entries(packsData)
    .filter(([otherKey, entry]) => otherKey !== key && normalizedQuestionText(entry.pack?.title) && normalizedQuestionText(entry.pack?.title) === normalizedQuestionText(pack?.title))
    .map(([, entry]) => entry.pack?.title);
  if (duplicateTitles.length > 0) {
    warnings.push(`Another stored pack uses the title “${duplicateTitles[0]}”.`);
  }

  const missingIds = questionEntries(pack).filter(({ question }) => !question?.id).length;
  if (missingIds > 0) {
    warnings.push(`${missingIds} standard question${missingIds === 1 ? '' : 's'} use generated legacy IDs; editing their text can disconnect usage memory.`);
  }
  return warnings;
}

function validationState() {
  if (!draftPack || typeof draftPack !== 'object') {
    return { errors: ['No editable pack draft is loaded.'], warnings: [], validation: null };
  }
  const validation = validateQuestionPack(draftPack);
  const errors = [...validation.errors];
  if (!validation.pack?.id) {
    errors.unshift('id is required because it becomes the database key.');
  }
  if (!selectedPackId && validation.pack?.id && packsData[validation.pack.id]) {
    errors.push(`A stored pack already uses id “${validation.pack.id}”. Choose a new id or open that pack instead.`);
  }
  return {
    errors,
    warnings: duplicateWarningsForPack(validation.pack, selectedPackId),
    validation,
  };
}

function validationMessage(text, tone) {
  const element = document.createElement('p');
  element.className = `validation-message is-${tone}`;
  element.textContent = text;
  return element;
}

function renderValidation() {
  validationPanel.innerHTML = '';
  if (!draftPack) {
    return;
  }
  const { errors, warnings } = validationState();
  if (errors.length === 0 && warnings.length === 0) {
    validationPanel.append(validationMessage('Pack validation passed. No duplicate warnings found.', 'good'));
  }
  errors.slice(0, 5).forEach((error) => validationPanel.append(validationMessage(error, 'error')));
  if (errors.length > 5) {
    validationPanel.append(validationMessage(`${errors.length - 5} more validation errors.`, 'error'));
  }
  warnings.slice(0, 6).forEach((warning) => validationPanel.append(validationMessage(warning, 'warning')));
  if (warnings.length > 6) {
    validationPanel.append(validationMessage(`${warnings.length - 6} more duplicate warnings.`, 'warning'));
  }
  savePackButton.disabled = errors.length > 0;
}

function renderPackList() {
  packList.innerHTML = '';
  const entries = Object.values(packsData)
    .sort((a, b) => String(a.pack?.title || a.key).localeCompare(String(b.pack?.title || b.key)));

  if (entries.length === 0) {
    packListStatus.textContent = 'No question packs stored yet. Create or import one.';
    return;
  }
  packListStatus.textContent = `${entries.length} stored pack${entries.length === 1 ? '' : 's'}.`;

  const crossPack = crossPackFingerprintMap('');
  entries.forEach((entry) => {
    const pack = entry.pack;
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'pack-list-item';
    if (entry.key === selectedPackId) {
      button.classList.add('is-selected');
    }
    if (!entry.valid) {
      button.classList.add('is-invalid');
    }

    const title = document.createElement('strong');
    title.textContent = pack?.title || entry.key;
    const meta = document.createElement('span');
    meta.className = 'pack-list-meta';
    const standardCount = packQuestionCount(pack);
    const specialist = packSpecialistSummary(pack);
    meta.textContent = `${entry.key} · ${standardCount} standard${specialist ? ` · ${specialist}` : ''}`;

    const badges = document.createElement('span');
    badges.className = 'pack-badge-row';
    const addBadge = (text, tone) => {
      const badge = document.createElement('span');
      badge.className = `pack-badge is-${tone}`;
      badge.textContent = text;
      badges.append(badge);
    };
    if (entry.valid) {
      addBadge('valid', 'good');
    } else {
      addBadge('invalid', 'error');
    }
    if (entry.usageCount > 0) {
      addBadge(`${entry.usageCount} used`, 'warning');
    }
    const hasCrossDuplicate = questionTextLocations(pack).some((location) => {
      const matches = crossPack.get(location.fingerprint) || [];
      return matches.some((match) => match.packKey !== entry.key);
    });
    if (hasCrossDuplicate || duplicateQuestionGroups(pack).length > 0) {
      addBadge('duplicates', 'warning');
    }

    button.append(title, meta, badges);
    button.addEventListener('click', () => selectPack(entry.key));
    packList.append(button);
  });
}

function renderMetadata() {
  packIdInput.value = draftPack?.id || '';
  packIdInput.readOnly = Boolean(selectedPackId);
  packTitleInput.value = draftPack?.title || '';
  packVersionInput.value = Number.isInteger(draftPack?.version) ? draftPack.version : '';
  packQuestionIdPrefixInput.value = draftPack?.questionIdPrefix || defaultQuestionIdPrefix(draftPack?.id);
  packDescriptionInput.value = draftPack?.description || '';
  editorModeLabel.textContent = selectedPackId ? `Editing ${selectedPackId}` : 'Creating a new pack';
}

function duplicateFingerprintSet(pack) {
  return new Set(duplicateQuestionGroups(pack).flat().map((location) => location.fingerprint));
}

function renderQuestionList() {
  questionList.innerHTML = '';
  const questions = standardQuestions();
  if (questions.length === 0) {
    const empty = document.createElement('p');
    empty.className = 'pack-status';
    empty.textContent = 'No standard questions. Add one or use the JSON editor for specialist-only packs.';
    questionList.append(empty);
    return;
  }

  const duplicates = duplicateFingerprintSet(draftPack);
  questions.forEach((question, index) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'question-list-item';
    if (index === selectedQuestionIndex) {
      button.classList.add('is-selected');
    }
    const text = document.createElement('strong');
    text.textContent = `${index + 1}. ${shortText(question?.text || 'Untitled question', 80)}`;
    const meta = document.createElement('span');
    meta.className = 'question-item-meta';
    const id = questionEntries({ questions: [question] })[0]?.id || 'missing-id';
    meta.textContent = `${questionTypeLabel(questionType(question))} · ${question?.timeLimitSeconds || '?'}s · ${id}`;
    button.append(text, meta);
    if (duplicates.has(questionTextLocations({ questions: [question] })[0]?.fingerprint)) {
      const badge = document.createElement('span');
      badge.className = 'pack-badge is-warning';
      badge.textContent = 'duplicate text';
      button.append(badge);
    }
    button.addEventListener('click', () => {
      selectedQuestionIndex = index;
      renderQuestionList();
      renderQuestionEditor();
    });
    questionList.append(button);
  });
}

function setTypeSections(type) {
  document.querySelectorAll('.question-type-fields').forEach((section) => {
    section.hidden = section.dataset.questionType !== type;
  });
}

function renderQuestionEditor() {
  const questions = standardQuestions();
  if (selectedQuestionIndex >= questions.length) {
    selectedQuestionIndex = Math.max(0, questions.length - 1);
  }
  const question = selectedQuestion();
  const hasQuestion = Boolean(question);
  questionEditor.hidden = !hasQuestion;
  if (!hasQuestion) {
    return;
  }

  const type = questionType(question);
  questionEditorTitle.textContent = `Question ${selectedQuestionIndex + 1}`;
  questionTypeInput.value = type;
  questionIdInput.value = question.id || '';
  questionTimeInput.value = Number.isInteger(question.timeLimitSeconds) ? question.timeLimitSeconds : 20;
  questionTextInput.value = question.text || '';
  questionExplanationInput.value = question.explanation || '';
  questionCorrectIndexInput.value = String(Number.isInteger(question.correctIndex) ? question.correctIndex : 0);
  questionCorrectBooleanInput.value = question.correctBoolean === false ? 'false' : 'true';
  questionCorrectNumberInput.value = Number.isFinite(question.correctNumber) ? question.correctNumber : '';
  questionMinInput.value = Number.isFinite(question.minValue) ? question.minValue : '';
  questionMaxInput.value = Number.isFinite(question.maxValue) ? question.maxValue : '';
  questionDecimalsInput.value = Number.isInteger(question.decimalPlaces) ? question.decimalPlaces : '';
  questionUnitInput.value = question.unit || '';
  const options = arrayLikeToArray(question.options) || [];
  optionInputs.forEach((input, index) => {
    input.value = optionText(options[index] || '');
  });
  setTypeSections(type);
  moveQuestionUpButton.disabled = selectedQuestionIndex === 0;
  moveQuestionDownButton.disabled = selectedQuestionIndex >= questions.length - 1;
}

function renderSpecialistSummary() {
  const summary = packSpecialistSummary(draftPack);
  specialistSummary.hidden = !summary;
  if (summary) {
    specialistSummary.textContent = `${summary}. Structured editing leaves specialist content unchanged; use the advanced JSON editor for specialist questions or picture metadata.`;
  }
}

function renderEditor() {
  showEditorError('');
  if (!draftPack) {
    editorPanel.hidden = true;
    return;
  }
  editorPanel.hidden = false;
  renderMetadata();
  renderValidation();
  renderQuestionList();
  renderQuestionEditor();
  renderSpecialistSummary();
  setEditorStatus(draftDirty ? 'Unsaved changes.' : '');
}

function selectPack(key, { force = false } = {}) {
  const entry = packsData[key];
  if (!entry) {
    return;
  }
  if (!force && key !== selectedPackId && !confirmDiscardDraft()) {
    renderPackList();
    return;
  }
  if (!entry.pack || typeof entry.pack !== 'object' || Array.isArray(entry.pack)) {
    showEditorError(`Stored pack “${key}” is not a JSON object and must be repaired directly in Firebase or replaced by import.`);
    return;
  }
  selectedPackId = key;
  draftPack = clone(entry.pack);
  ensureQuestionIdCounter(draftPack);
  selectedQuestionIndex = 0;
  draftDirty = false;
  renderPackList();
  renderEditor();
}

function setOptionalString(object, field, value) {
  const text = String(value || '').trim();
  if (text) {
    object[field] = text;
  } else {
    delete object[field];
  }
}

function setOptionalNumber(object, field, value, { integer = false } = {}) {
  if (value === '') {
    delete object[field];
    return;
  }
  const number = Number(value);
  object[field] = integer ? Math.trunc(number) : number;
}

function updateQuestion(mutator) {
  const question = selectedQuestion();
  if (!question) {
    return;
  }
  mutator(question);
  draftPack.questions[selectedQuestionIndex] = question;
  markDirty();
  renderQuestionList();
}

function convertQuestionType(type) {
  updateQuestion((question) => {
    const preserved = {
      ...(question.id ? { id: question.id } : {}),
      type,
      text: question.text || '',
      timeLimitSeconds: Number.isInteger(question.timeLimitSeconds) ? question.timeLimitSeconds : 20,
      ...(question.explanation ? { explanation: question.explanation } : {}),
      ...(question.image ? { image: question.image } : {}),
      ...(question.round ? { round: question.round } : {}),
    };
    if (type === 'multiple-choice') {
      preserved.options = ['A', 'B', 'C', 'D'];
      preserved.correctIndex = 0;
    } else if (type === 'true-false') {
      preserved.correctBoolean = true;
    } else {
      preserved.correctNumber = 0;
    }
    Object.keys(question).forEach((key) => delete question[key]);
    Object.assign(question, preserved);
  });
  renderQuestionEditor();
}

function sanitizeQuestionIdPrefix(value) {
  return String(value || '')
    .trim()
    .replace(/[^A-Za-z0-9-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^[^A-Za-z0-9]+/, '')
    .replace(/-+$/, '')
    .slice(0, 48)
    .replace(/-+$/, '');
}

function defaultQuestionIdPrefix(packId) {
  return sanitizeQuestionIdPrefix(packId) || 'question';
}

function effectiveQuestionIdPrefix() {
  return sanitizeQuestionIdPrefix(draftPack?.questionIdPrefix || draftPack?.id) || 'question';
}

function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function questionIdsInPack(pack) {
  const ids = new Set(questionEntries(pack).map(({ id }) => id));
  specialistSubjectEntries(pack).forEach(([, subject]) => {
    questionEntries({ questions: arrayLikeToArray(subject?.questions) || [] }).forEach(({ id }) => ids.add(id));
  });
  return ids;
}

function highestQuestionNumberForPrefix(pack, prefix) {
  const pattern = new RegExp(`^${escapeRegExp(prefix)}-q(\\d+)$`);
  let highest = 0;
  questionIdsInPack(pack).forEach((id) => {
    const match = pattern.exec(id);
    if (match) {
      highest = Math.max(highest, Number(match[1]));
    }
  });
  return highest;
}

function ensureQuestionIdCounter(pack) {
  if (!pack || typeof pack !== 'object' || Array.isArray(pack)) {
    return;
  }
  if (pack.questionIdNextNumber !== undefined) {
    return;
  }
  const prefix = sanitizeQuestionIdPrefix(pack.questionIdPrefix || pack.id) || 'question';
  pack.questionIdNextNumber = highestQuestionNumberForPrefix(pack, prefix) + 1;
}

function nextPackQuestionId() {
  const prefix = effectiveQuestionIdPrefix();
  const used = questionIdsInPack(draftPack);
  const highestExistingNumber = highestQuestionNumberForPrefix(draftPack, prefix);

  const storedNextNumber = Number.isInteger(draftPack?.questionIdNextNumber) && draftPack.questionIdNextNumber >= 1
    ? draftPack.questionIdNextNumber
    : 1;
  let nextNumber = Math.max(storedNextNumber, highestExistingNumber + 1);
  let candidate = '';
  do {
    candidate = `${prefix}-q${String(nextNumber).padStart(3, '0')}`;
    nextNumber += 1;
  } while (used.has(candidate));
  draftPack.questionIdNextNumber = nextNumber;
  return candidate;
}

function defaultQuestion() {
  return {
    id: nextPackQuestionId(),
    type: 'multiple-choice',
    text: 'New question?',
    options: ['Answer A', 'Answer B', 'Answer C', 'Answer D'],
    correctIndex: 0,
    timeLimitSeconds: 20,
  };
}

function createNewPack() {
  if (!confirmDiscardDraft()) {
    return;
  }
  selectedPackId = '';
  draftPack = {
    id: uniquePackId('new-quiz-pack'),
    title: 'New quiz pack',
    version: 1,
    questions: [],
  };
  draftPack.questionIdPrefix = defaultQuestionIdPrefix(draftPack.id);
  draftPack.questionIdNextNumber = 1;
  draftPack.questions.push(defaultQuestion());
  selectedQuestionIndex = 0;
  draftDirty = true;
  renderPackList();
  renderEditor();
  packTitleInput.focus();
}

function exportDraftPack() {
  if (!draftPack) {
    return;
  }
  const validation = validateQuestionPack(draftPack);
  const pack = validation.valid ? validation.pack : draftPack;
  const blob = new Blob([`${JSON.stringify(pack, null, 2)}\n`], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `${pack.id || selectedPackId || 'question-pack'}.json`;
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  setEditorStatus('Exported the current draft JSON.');
}

async function savePack() {
  if (!firebaseApi || !draftPack) {
    return;
  }
  const { errors, validation } = validationState();
  renderValidation();
  if (errors.length > 0 || !validation?.valid) {
    showEditorError('Fix the validation errors before saving.');
    return;
  }
  const pack = validation.pack;
  const targetId = pack.id;
  if (!targetId) {
    showEditorError('Pack id is required.');
    return;
  }
  if (selectedPackId) {
    const questionCount = packQuestionCount(pack);
    if (!window.confirm(`Save changes to “${pack.title}”? This replaces stored pack “${targetId}” (${questionCount} standard questions). Do not replace a pack while a live room depends on it.`)) {
      return;
    }
  }

  savePackButton.disabled = true;
  savePackButton.textContent = 'Saving…';
  showEditorError('');
  try {
    await firebaseApi.set(firebaseApi.ref(firebaseApi.firebaseDatabase, `questionPacks/${targetId}`), pack);
    draftDirty = false;
    await loadPacks({ selectKey: targetId, forceSelect: true, statusMessage: `Saved “${pack.title}”.` });
  } catch (error) {
    showEditorError(friendlyDatabaseError(error));
  } finally {
    savePackButton.disabled = false;
    savePackButton.textContent = 'Save pack';
    renderValidation();
  }
}

async function duplicatePack() {
  if (!firebaseApi || !draftPack) {
    return;
  }
  const copy = clone(draftPack);
  copy.id = uniquePackId(`${copy.id || selectedPackId || 'question-pack'}-copy`);
  copy.title = `${copy.title || 'Question pack'} copy`.slice(0, 120);
  copy.version = 1;
  const validation = validateQuestionPack(copy);
  if (!validation.valid) {
    showEditorError(`The duplicate cannot be saved until the current draft validates: ${validation.errors[0]}`);
    return;
  }
  duplicatePackButton.disabled = true;
  try {
    await firebaseApi.set(firebaseApi.ref(firebaseApi.firebaseDatabase, `questionPacks/${copy.id}`), validation.pack);
    await loadPacks({ selectKey: copy.id, forceSelect: true, statusMessage: `Duplicated as “${copy.title}”.` });
  } catch (error) {
    showEditorError(friendlyDatabaseError(error));
  } finally {
    duplicatePackButton.disabled = false;
  }
}

async function deletePack() {
  if (!firebaseApi || !selectedPackId) {
    showEditorError('Select a stored pack before deleting.');
    return;
  }
  const entry = packsData[selectedPackId];
  const title = entry?.pack?.title || selectedPackId;
  const typed = window.prompt(`Delete “${title}” and its usage memory? Any live or retained room using this pack may no longer load its questions.\n\nType the pack id exactly to confirm: ${selectedPackId}`);
  if (typed === null) {
    return;
  }
  if (typed.trim() !== selectedPackId) {
    showEditorError('Deletion cancelled because the typed pack id did not match exactly.');
    return;
  }

  deletePackButton.disabled = true;
  try {
    await firebaseApi.update(firebaseApi.ref(firebaseApi.firebaseDatabase), {
      [`questionPacks/${selectedPackId}`]: null,
      [`hostPackUsage/${activeUser.uid}/${selectedPackId}`]: null,
    });
    selectedPackId = '';
    draftPack = null;
    draftDirty = false;
    setEditorStatus('');
    await loadPacks();
  } catch (error) {
    showEditorError(friendlyDatabaseError(error));
  } finally {
    deletePackButton.disabled = false;
  }
}

function candidateWarnings(pack) {
  return duplicateWarningsForPack(pack, '').slice(0, 3);
}

async function readImportFiles() {
  const files = Array.from(importInput.files || []);
  importInput.value = '';
  if (files.length === 0) {
    return;
  }
  importCandidates = [];
  for (const file of files) {
    const candidate = {
      fileName: file.name,
      valid: false,
      errors: [],
      warnings: [],
      pack: null,
      packId: '',
      replaces: false,
    };
    try {
      const rawPack = JSON.parse(await file.text());
      const validation = validateQuestionPack(rawPack);
      candidate.pack = validation.pack;
      candidate.packId = validation.pack?.id || '';
      candidate.errors = [...validation.errors];
      if (!candidate.packId) {
        candidate.errors.unshift('id is required because it becomes the database key.');
      }
      candidate.warnings = validation.pack && typeof validation.pack === 'object'
        ? candidateWarnings(validation.pack)
        : [];
      candidate.replaces = Boolean(candidate.packId && packsData[candidate.packId]);
      candidate.valid = candidate.errors.length === 0;
    } catch {
      candidate.errors = [`“${file.name}” is not valid JSON.`];
    }
    importCandidates.push(candidate);
  }

  const idCounts = new Map();
  importCandidates.forEach((candidate) => {
    if (candidate.packId) {
      idCounts.set(candidate.packId, (idCounts.get(candidate.packId) || 0) + 1);
    }
  });
  importCandidates.forEach((candidate) => {
    if (candidate.packId && idCounts.get(candidate.packId) > 1) {
      candidate.valid = false;
      candidate.errors.push(`Another selected file uses the same pack id “${candidate.packId}”.`);
    }
  });

  const batchFingerprints = new Map();
  importCandidates.forEach((candidate, candidateIndex) => {
    if (!candidate.pack || typeof candidate.pack !== 'object') {
      return;
    }
    questionTextLocations(candidate.pack).forEach((location) => {
      if (!batchFingerprints.has(location.fingerprint)) {
        batchFingerprints.set(location.fingerprint, []);
      }
      batchFingerprints.get(location.fingerprint).push({ ...location, candidateIndex });
    });
  });
  importCandidates.forEach((candidate, candidateIndex) => {
    if (!candidate.pack || typeof candidate.pack !== 'object') {
      return;
    }
    const reportedFingerprints = new Set();
    questionTextLocations(candidate.pack).forEach((location) => {
      const matches = (batchFingerprints.get(location.fingerprint) || [])
        .filter((match) => match.candidateIndex !== candidateIndex);
      if (matches.length > 0 && !reportedFingerprints.has(location.fingerprint)) {
        reportedFingerprints.add(location.fingerprint);
        const files = [...new Set(matches.map((match) => importCandidates[match.candidateIndex]?.fileName).filter(Boolean))].slice(0, 2).join(', ');
        candidate.warnings.push(`Question text also appears in import file ${files}: “${shortText(location.text, 70)}”.`);
      }
    });
  });
  overwriteImportCheckbox.checked = false;
  renderImportReview();
}

function renderImportReview() {
  importCandidateList.innerHTML = '';
  if (importCandidates.length === 0) {
    importReview.hidden = true;
    return;
  }
  importReview.hidden = false;
  let validCount = 0;
  let replacementCount = 0;

  importCandidates.forEach((candidate) => {
    const row = document.createElement('div');
    row.className = 'import-candidate';
    if (!candidate.valid) {
      row.classList.add('is-invalid');
    } else if (candidate.replaces) {
      row.classList.add('is-replacement');
    }
    const title = document.createElement('strong');
    title.textContent = candidate.pack?.title
      ? `${candidate.fileName}: ${candidate.pack.title} (${candidate.packId})`
      : candidate.fileName;
    const status = document.createElement('span');
    status.className = 'pack-list-meta';
    if (candidate.valid) {
      validCount += 1;
      status.textContent = candidate.replaces
        ? `Valid · will replace existing pack “${candidate.packId}”`
        : 'Valid · will create a new pack';
    } else {
      status.textContent = `Skipped · ${candidate.errors[0] || 'invalid pack'}`;
    }
    const detail = document.createElement('span');
    detail.className = 'validation-message is-warning';
    detail.textContent = candidate.warnings[0] || '';
    detail.hidden = !candidate.warnings[0];
    row.append(title, status, detail);
    importCandidateList.append(row);
    if (candidate.valid && candidate.replaces) {
      replacementCount += 1;
    }
  });

  overwriteImportLabel.hidden = replacementCount === 0;
  confirmImportButton.disabled = validCount === 0 || (replacementCount > 0 && !overwriteImportCheckbox.checked);
  confirmImportButton.textContent = validCount === 1 ? 'Import 1 valid pack' : `Import ${validCount} valid packs`;
}

async function confirmImport() {
  if (!firebaseApi) {
    return;
  }
  const validCandidates = importCandidates.filter((candidate) => candidate.valid);
  const replacementCount = validCandidates.filter((candidate) => candidate.replaces).length;
  if (validCandidates.length === 0 || (replacementCount > 0 && !overwriteImportCheckbox.checked)) {
    return;
  }
  if (replacementCount > 0 && !window.confirm(`Replace ${replacementCount} existing question pack${replacementCount === 1 ? '' : 's'}? This cannot be undone in Quiz-Time.`)) {
    return;
  }

  confirmImportButton.disabled = true;
  confirmImportButton.textContent = 'Importing…';
  try {
    const updates = {};
    validCandidates.forEach((candidate) => {
      updates[`questionPacks/${candidate.packId}`] = validateQuestionPack(candidate.pack).pack;
    });
    await firebaseApi.update(firebaseApi.ref(firebaseApi.firebaseDatabase), updates);
    importCandidates = [];
    renderImportReview();
    await loadPacks({ selectKey: validCandidates[0].packId, forceSelect: true });
  } catch (error) {
    showEditorError(friendlyDatabaseError(error));
  } finally {
    confirmImportButton.disabled = false;
    renderImportReview();
  }
}

async function loadPacks({ selectKey = '', forceSelect = false, statusMessage = '' } = {}) {
  if (!firebaseApi || !activeUser) {
    return;
  }
  const token = ++loadToken;
  packListStatus.textContent = 'Loading packs…';
  try {
    const [packSnapshot, usageSnapshot] = await Promise.all([
      firebaseApi.get(firebaseApi.ref(firebaseApi.firebaseDatabase, 'questionPacks')),
      firebaseApi.get(firebaseApi.ref(firebaseApi.firebaseDatabase, `hostPackUsage/${activeUser.uid}`)).catch(() => null),
    ]);
    if (token !== loadToken) {
      return;
    }
    const rawPacks = packSnapshot.val() || {};
    const usage = usageSnapshot?.val() || {};
    packsData = {};
    Object.entries(rawPacks).forEach(([key, rawPack]) => {
      const validation = validateQuestionPack(rawPack);
      packsData[key] = {
        key,
        raw: rawPack,
        pack: validation.pack,
        valid: validation.valid,
        errors: validation.errors,
        usageCount: Object.keys(usage?.[key] || {}).length,
      };
    });

    renderPackList();
    const targetKey = selectKey || (selectedPackId && packsData[selectedPackId] ? selectedPackId : '');
    if (targetKey) {
      selectPack(targetKey, { force: forceSelect });
    } else if (!draftPack) {
      editorPanel.hidden = true;
    } else if (selectedPackId && !packsData[selectedPackId]) {
      selectedPackId = '';
      draftPack = null;
      draftDirty = false;
      renderEditor();
    }
    if (statusMessage) {
      setEditorStatus(statusMessage);
    }
  } catch (error) {
    packListStatus.textContent = 'Question packs could not be loaded.';
    showEditorError(friendlyDatabaseError(error));
  }
}

function moveSelectedQuestion(direction) {
  const questions = standardQuestions();
  const targetIndex = selectedQuestionIndex + direction;
  if (targetIndex < 0 || targetIndex >= questions.length) {
    return;
  }
  [questions[selectedQuestionIndex], questions[targetIndex]] = [questions[targetIndex], questions[selectedQuestionIndex]];
  selectedQuestionIndex = targetIndex;
  markDirty();
  renderQuestionList();
  renderQuestionEditor();
}

function resetManagerState() {
  packsData = {};
  selectedPackId = '';
  draftPack = null;
  selectedQuestionIndex = 0;
  draftDirty = false;
  importCandidates = [];
  renderImportReview();
  editorPanel.hidden = true;
  packList.innerHTML = '';
  packListStatus.textContent = 'Sign in to load packs.';
}

async function initialisePacksFirebase() {
  authDiagnostic.textContent = 'Loading Firebase';
  let firebase;
  try {
    firebase = await import('./firebase-client.js');
  } catch (error) {
    void error;
    authDiagnostic.textContent = 'Firebase SDK unavailable';
    showAuthError('The Firebase SDK could not be loaded. Check the network connection and CDN access.');
    return;
  }

  const {
    firebaseAuth,
    firebaseDatabase,
    GoogleAuthProvider,
    get,
    onAuthStateChanged,
    ref,
    set,
    signInWithEmailAndPassword,
    signInWithPopup,
    signOut,
    update,
  } = firebase;

  firebaseApi = {
    firebaseDatabase,
    get,
    ref,
    set,
    update,
  };

  onAuthStateChanged(firebaseAuth, (user) => {
    const signedIn = Boolean(user && !user.isAnonymous);
    activeUser = signedIn ? user : null;
    authCard.hidden = signedIn;
    manager.hidden = !signedIn;
    if (signedIn) {
      authDiagnostic.textContent = `Signed in: ${user.email || 'host account'}`;
      showAuthError('');
      void loadPacks();
    } else {
      authDiagnostic.textContent = user?.isAnonymous ? 'Host sign-in required' : 'Signed out';
      resetManagerState();
    }
  });

  signinForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    showAuthError('');
    emailSigninButton.disabled = true;
    emailSigninButton.textContent = 'Signing in…';
    try {
      await signInWithEmailAndPassword(firebaseAuth, emailInput.value.trim(), passwordInput.value);
      passwordInput.value = '';
    } catch (error) {
      showAuthError(friendlyAuthError(error));
    } finally {
      emailSigninButton.disabled = false;
      emailSigninButton.textContent = 'Sign in';
    }
  });

  googleSigninButton.addEventListener('click', async () => {
    showAuthError('');
    googleSigninButton.disabled = true;
    try {
      await signInWithPopup(firebaseAuth, new GoogleAuthProvider());
    } catch (error) {
      showAuthError(friendlyAuthError(error));
    } finally {
      googleSigninButton.disabled = false;
    }
  });

  signoutButton.addEventListener('click', async () => {
    if (!confirmDiscardDraft()) {
      return;
    }
    try {
      await signOut(firebaseAuth);
    } catch (error) {
      showAuthError(friendlyAuthError(error));
    }
  });
}

packIdInput.addEventListener('input', () => {
  if (!draftPack || selectedPackId) {
    return;
  }
  const previousDefaultPrefix = defaultQuestionIdPrefix(draftPack.id);
  const syncGeneratedPrefix = !draftPack.questionIdPrefix || draftPack.questionIdPrefix === previousDefaultPrefix;
  draftPack.id = packIdInput.value.trim();
  if (syncGeneratedPrefix) {
    draftPack.questionIdPrefix = defaultQuestionIdPrefix(draftPack.id);
    packQuestionIdPrefixInput.value = draftPack.questionIdPrefix;
  }
  markDirty();
});
packTitleInput.addEventListener('input', () => {
  if (!draftPack) return;
  draftPack.title = packTitleInput.value;
  markDirty();
});
packVersionInput.addEventListener('input', () => {
  if (!draftPack) return;
  setOptionalNumber(draftPack, 'version', packVersionInput.value, { integer: true });
  markDirty();
});
packQuestionIdPrefixInput.addEventListener('input', () => {
  if (!draftPack) return;
  setOptionalString(draftPack, 'questionIdPrefix', packQuestionIdPrefixInput.value);
  markDirty();
});
packDescriptionInput.addEventListener('input', () => {
  if (!draftPack) return;
  setOptionalString(draftPack, 'description', packDescriptionInput.value);
  markDirty();
});

questionEditor.addEventListener('submit', (event) => event.preventDefault());
questionTypeInput.addEventListener('change', () => convertQuestionType(questionTypeInput.value));
questionIdInput.addEventListener('input', () => updateQuestion((question) => {
  if (questionIdInput.value.trim()) {
    question.id = questionIdInput.value.trim();
  } else {
    delete question.id;
  }
}));
questionTimeInput.addEventListener('input', () => updateQuestion((question) => {
  question.timeLimitSeconds = Number(questionTimeInput.value);
}));
questionTextInput.addEventListener('input', () => updateQuestion((question) => {
  question.text = questionTextInput.value;
}));
questionExplanationInput.addEventListener('input', () => updateQuestion((question) => {
  setOptionalString(question, 'explanation', questionExplanationInput.value);
}));
questionCorrectIndexInput.addEventListener('change', () => updateQuestion((question) => {
  question.correctIndex = Number(questionCorrectIndexInput.value);
}));
questionCorrectBooleanInput.addEventListener('change', () => updateQuestion((question) => {
  question.correctBoolean = questionCorrectBooleanInput.value === 'true';
  if (question.correctIndex !== undefined) {
    question.correctIndex = question.correctBoolean ? 0 : 1;
  }
}));
questionCorrectNumberInput.addEventListener('input', () => updateQuestion((question) => {
  setOptionalNumber(question, 'correctNumber', questionCorrectNumberInput.value);
}));
questionMinInput.addEventListener('input', () => updateQuestion((question) => {
  setOptionalNumber(question, 'minValue', questionMinInput.value);
}));
questionMaxInput.addEventListener('input', () => updateQuestion((question) => {
  setOptionalNumber(question, 'maxValue', questionMaxInput.value);
}));
questionDecimalsInput.addEventListener('input', () => updateQuestion((question) => {
  setOptionalNumber(question, 'decimalPlaces', questionDecimalsInput.value, { integer: true });
}));
questionUnitInput.addEventListener('input', () => updateQuestion((question) => {
  setOptionalString(question, 'unit', questionUnitInput.value);
}));
optionInputs.forEach((input, index) => {
  input.addEventListener('input', () => updateQuestion((question) => {
    const options = arrayLikeToArray(question.options) || ['', '', '', ''];
    const current = options[index];
    options[index] = current && typeof current === 'object' && !Array.isArray(current)
      ? { ...current, text: input.value }
      : input.value;
    question.options = options;
  }));
});

addQuestionButton.addEventListener('click', () => {
  if (!draftPack) return;
  if (!Array.isArray(draftPack.questions)) {
    if (draftPack.questions !== undefined && !window.confirm('The current questions field is malformed. Replace it with an editable standard-question array?')) {
      return;
    }
    draftPack.questions = [];
  }
  standardQuestions().push(defaultQuestion());
  selectedQuestionIndex = standardQuestions().length - 1;
  markDirty();
  renderQuestionList();
  renderQuestionEditor();
});
moveQuestionUpButton.addEventListener('click', () => moveSelectedQuestion(-1));
moveQuestionDownButton.addEventListener('click', () => moveSelectedQuestion(1));
duplicateQuestionButton.addEventListener('click', () => {
  const question = selectedQuestion();
  if (!question) return;
  const copy = clone(question);
  copy.id = nextPackQuestionId();
  standardQuestions().splice(selectedQuestionIndex + 1, 0, copy);
  selectedQuestionIndex += 1;
  markDirty();
  renderQuestionList();
  renderQuestionEditor();
});
deleteQuestionButton.addEventListener('click', () => {
  const questions = standardQuestions();
  const question = selectedQuestion();
  if (!question) return;
  if (!window.confirm(`Delete question ${selectedQuestionIndex + 1}: “${shortText(question.text, 80)}”?`)) {
    return;
  }
  questions.splice(selectedQuestionIndex, 1);
  selectedQuestionIndex = Math.max(0, selectedQuestionIndex - 1);
  markDirty();
  renderQuestionList();
  renderQuestionEditor();
});

newPackButton.addEventListener('click', createNewPack);
importPacksButton.addEventListener('click', () => {
  if (draftDirty) {
    window.alert('Save or discard the current pack draft before importing files.');
    return;
  }
  importInput.click();
});
importInput.addEventListener('change', () => {
  void readImportFiles();
});
refreshPacksButton.addEventListener('click', () => {
  if (confirmDiscardDraft()) {
    draftDirty = false;
    void loadPacks({ forceSelect: true });
  }
});
cancelImportButton.addEventListener('click', () => {
  importCandidates = [];
  renderImportReview();
});
overwriteImportCheckbox.addEventListener('change', renderImportReview);
confirmImportButton.addEventListener('click', () => {
  void confirmImport();
});
savePackButton.addEventListener('click', () => {
  void savePack();
});
duplicatePackButton.addEventListener('click', () => {
  void duplicatePack();
});
exportPackButton.addEventListener('click', exportDraftPack);
deletePackButton.addEventListener('click', () => {
  void deletePack();
});
copyDraftJsonButton.addEventListener('click', () => {
  if (!draftPack) return;
  packJsonInput.value = JSON.stringify(draftPack, null, 2);
});
applyJsonButton.addEventListener('click', () => {
  try {
    const parsed = JSON.parse(packJsonInput.value);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      throw new Error('The pack JSON must be an object.');
    }
    draftPack = parsed;
    ensureQuestionIdCounter(draftPack);
    selectedQuestionIndex = 0;
    markDirty();
    renderEditor();
    setEditorStatus('Applied JSON to the current draft. Review validation before saving.');
  } catch (error) {
    showEditorError(`The JSON could not be applied: ${error.message}`);
  }
});

window.addEventListener('beforeunload', (event) => {
  if (!draftDirty) {
    return;
  }
  event.preventDefault();
  event.returnValue = '';
});

initialisePacksFirebase();
