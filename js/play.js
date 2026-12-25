import { createQuizAudio } from './quiz-audio.js';
import { arrayLikeToArray, isClosestNumberQuestion, optionImage, optionText, questionType } from './question-pack.js';
import { buildRoundTimeline, questionLocationFor } from './round-timeline.js';
import { AVATARS, AVATAR_COLORS, DEFAULT_AVATAR_ID, avatarById, createAvatarImage, normalizeAvatarColor, normalizeAvatarId } from './avatars.js';
import { defaultWagerAmount, normalizeWagerAmount, wagerCapForScore } from './wager.js';
import { applyDisplayTheme, displayThemeFromMeta, themedBuzzAsset } from './theme-system.js';

const joinCard = document.querySelector('#join-card');
const gameCard = document.querySelector('#game-card');
const joinForm = document.querySelector('#player-join-form');
const roomInput = document.querySelector('#room-code');
const nicknameInput = document.querySelector('#nickname');
const avatarPickerGrid = document.querySelector('#avatar-picker-grid');
const avatarColourGrid = document.querySelector('#avatar-colour-grid');
const activePlayerAvatar = document.querySelector('#active-player-avatar');
const waitingPlayerAvatar = document.querySelector('#waiting-player-avatar');
const waitingBuzzMini = document.querySelector('.phone-buzz-mini');
const waitingPlayerName = document.querySelector('#waiting-player-name');
const joinError = document.querySelector('#join-error');
const activeRoomCode = document.querySelector('#active-room-code');
const activePlayerName = document.querySelector('#active-player-name');
const statePanels = document.querySelectorAll('[data-player-state-panel]');
const stateButtons = document.querySelectorAll('[data-player-state-button]');
const answerButtons = document.querySelectorAll('.phone-answer');
const submittedChoiceTitle = document.querySelector('#submitted-choice-title');
const joinGameButton = document.querySelector('#join-game-button');
const playerPreviewNote = document.querySelector('#player-preview-note');
const playerPreviewControls = document.querySelector('#player-preview-controls');
const waitingCopy = document.querySelector('#waiting-copy');
const specialistSelectCopy = document.querySelector('#specialist-select-copy');
const specialistSubjectList = document.querySelector('#specialist-subject-list');
const playerQuestionLabel = document.querySelector('#player-question-label');
const playerQuestionText = document.querySelector('#player-question-text');
const playerQuestionImageFrame = document.querySelector('#player-question-image-frame');
const playerQuestionImage = document.querySelector('#player-question-image');
const playerQuestionImageCredit = document.querySelector('#player-question-image-credit');
const playerTimer = document.querySelector('#player-timer');
const playerOptionLabels = document.querySelectorAll('[data-player-option]');
const playerOptionImages = document.querySelectorAll('[data-player-option-image]');
const phoneAnswerButtons = document.querySelector('#phone-answer-buttons');
const numberAnswerPanel = document.querySelector('#number-answer-panel');
const numberAnswerInput = document.querySelector('#number-answer-input');
const numberDecrementButton = document.querySelector('#number-decrement-button');
const numberIncrementButton = document.querySelector('#number-increment-button');
const numberRangeCopy = document.querySelector('#number-range-copy');
const numberSubmitButton = document.querySelector('#number-submit-button');
const answerError = document.querySelector('#answer-error');
const playerWagerTimer = document.querySelector('#player-wager-timer');
const wagerSelectCopy = document.querySelector('#wager-select-copy');
const wagerCurrentScore = document.querySelector('#wager-current-score');
const wagerMaximum = document.querySelector('#wager-maximum');
const wagerInput = document.querySelector('#wager-input');
const wagerSubmitButton = document.querySelector('#wager-submit-button');
const wagerPresetButtons = document.querySelectorAll('[data-wager-preset]');
const wagerStatus = document.querySelector('#wager-status');
const wagerError = document.querySelector('#wager-error');
const answerChangeNote = document.querySelector('#answer-change-note');
const submittedScore = document.querySelector('#submitted-score');
const submittedPosition = document.querySelector('#submitted-position');
const playerRevealTitle = document.querySelector('#player-reveal-title');
const playerRevealQuestion = document.querySelector('#player-reveal-question');
const playerRevealCopy = document.querySelector('#player-reveal-copy');
const playerRevealImageFrame = document.querySelector('#player-reveal-image-frame');
const playerRevealImage = document.querySelector('#player-reveal-image');
const playerRevealImageCredit = document.querySelector('#player-reveal-image-credit');
const playerReactionStrip = document.querySelector('#player-reaction-strip');
const playerReactionBuzz = document.querySelector('#player-reaction-buzz');
const playerReactionLabel = document.querySelector('#player-reaction-label');
const playerReactionPoints = document.querySelector('#player-reaction-points');
const playerAnswerDistribution = document.querySelector('#player-answer-distribution');
const playerNumericRevealList = document.querySelector('#player-numeric-reveal-list');
const playerRevealScore = document.querySelector('#player-reveal-score');
const playerRevealPosition = document.querySelector('#player-reveal-position');
const playerFinishedCopy = document.querySelector('#player-finished-copy');
const playerFinishedTitle = document.querySelector('#player-finished-title');
const playerFinalSpotlight = document.querySelector('#player-final-spotlight');
const playerFinalAvatar = document.querySelector('#player-final-avatar');
const playerFinalRank = document.querySelector('#player-final-rank');
const playerFinalScore = document.querySelector('#player-final-score');
const playerFinalBuzz = document.querySelector('#player-final-buzz');
const playerScoreBreakdown = document.querySelector('#player-score-breakdown');
const playerRoundIntroPanel = document.querySelector('.round-intro-phone');
const playerRoundIntroKicker = document.querySelector('#player-round-intro-kicker');
const playerRoundIntroTitle = document.querySelector('#player-round-intro-title');
const playerRoundIntroType = document.querySelector('#player-round-intro-type');
const playerRoundIntroCopy = document.querySelector('#player-round-intro-copy');
const leaveRoomButton = document.querySelector('#leave-room-button');
const soundToggle = document.querySelector('#sound-toggle');
const hapticsToggle = document.querySelector('#haptics-toggle');

const playerAudio = createQuizAudio({ musicVolume: 0.09, effectVolume: 0.58, voiceVolume: 0.9 });
const reducedMotionQuery = window.matchMedia?.('(prefers-reduced-motion: reduce)');
let selectedAvatarId = normalizeAvatarId(localStorage.getItem('quiz-time-player-avatar') || DEFAULT_AVATAR_ID);
let selectedAvatarColor = normalizeAvatarColor(localStorage.getItem('quiz-time-player-avatar-color') || activeAvatar()?.color);

function renderAvatarPicker() {
  if (!avatarPickerGrid) {
    return;
  }
  avatarPickerGrid.innerHTML = '';
  AVATARS.forEach((avatar) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'avatar-choice';
    button.classList.toggle('is-selected', avatar.id === selectedAvatarId);
    button.setAttribute('aria-pressed', String(avatar.id === selectedAvatarId));
    button.setAttribute('aria-label', `${avatar.label} avatar`);
    button.title = avatar.label;
    const image = document.createElement('img');
    image.src = avatar.src;
    image.alt = '';
    image.style.borderColor = selectedAvatarColor;
    button.append(image);
    button.addEventListener('click', () => {
      selectedAvatarId = avatar.id;
      localStorage.setItem('quiz-time-player-avatar', avatar.id);
      renderAvatarPicker();
    });
    avatarPickerGrid.append(button);
  });
}

function activeAvatar(avatarId = selectedAvatarId) {
  return avatarById(avatarId) || avatarById(DEFAULT_AVATAR_ID);
}

function syncPlayerAvatarElements(avatarId, avatarColor, nickname = activePlayerName.textContent) {
  const avatar = activeAvatar(avatarId);
  const color = normalizeAvatarColor(avatarColor);
  [activePlayerAvatar, waitingPlayerAvatar, playerFinalAvatar].forEach((element) => {
    if (!element) {
      return;
    }
    element.src = avatar.src;
    element.alt = `${avatar.label} avatar`;
    element.style.borderColor = color;
  });
  if (waitingPlayerName) {
    waitingPlayerName.textContent = nickname || 'Player';
  }
}

function renderAvatarColourPicker() {
  if (!avatarColourGrid) {
    return;
  }
  avatarColourGrid.innerHTML = '';
  AVATAR_COLORS.forEach((color) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'avatar-colour-choice';
    button.classList.toggle('is-selected', color === selectedAvatarColor);
    button.style.setProperty('--avatar-colour', color);
    button.setAttribute('aria-pressed', String(color === selectedAvatarColor));
    button.setAttribute('aria-label', `${color} player colour`);
    button.title = color;
    button.addEventListener('click', () => {
      selectedAvatarColor = color;
      localStorage.setItem('quiz-time-player-avatar-color', color);
      renderAvatarColourPicker();
      renderAvatarPicker();
    });
    avatarColourGrid.append(button);
  });
}

renderAvatarColourPicker();
renderAvatarPicker();

function renderSoundToggle() {
  if (!soundToggle) {
    return;
  }
  if (playerAudio.isMuted()) {
    soundToggle.textContent = 'Enable sound';
  } else if (!playerAudio.isUnlocked()) {
    soundToggle.textContent = 'Tap for sound';
  } else {
    soundToggle.textContent = 'Mute sound';
  }
  soundToggle.setAttribute('aria-pressed', String(!playerAudio.isMuted()));
}

async function unlockPlayerSound() {
  if (playerAudio.isMuted()) {
    renderSoundToggle();
    return false;
  }
  const unlocked = await playerAudio.unlock();
  if (unlocked && activeLiveRoomCode) {
    playerAudio.startMusic();
  }
  renderSoundToggle();
  return unlocked;
}

if (soundToggle) {
  soundToggle.addEventListener('click', () => {
    if (playerAudio.isMuted()) {
      playerAudio.setMuted(false);
      void unlockPlayerSound();
      return;
    }
    if (!playerAudio.isUnlocked()) {
      void unlockPlayerSound();
      return;
    }
    playerAudio.setMuted(true);
    renderSoundToggle();
  });
}

['pointerdown', 'touchend', 'click'].forEach((eventName) => {
  document.addEventListener(eventName, (event) => {
    if (event.target.closest('#sound-toggle')) {
      return;
    }
    void unlockPlayerSound();
  }, { passive: true });
});

document.querySelectorAll('[data-sound-category]').forEach((input) => {
  input.checked = playerAudio.isCategoryEnabled(input.dataset.soundCategory);
  input.addEventListener('change', () => {
    playerAudio.setCategoryEnabled(input.dataset.soundCategory, input.checked);
    if (input.dataset.soundCategory === 'music' && input.checked && activeLiveRoomCode) {
      void unlockPlayerSound().then((unlocked) => {
        if (unlocked) {
          playerAudio.startMusic();
        }
      });
    }
  });
});

let hapticsEnabled = localStorage.getItem('quiz-time-player-haptics') !== 'off';
if (hapticsToggle) {
  hapticsToggle.checked = hapticsEnabled;
  hapticsToggle.addEventListener('change', () => {
    hapticsEnabled = hapticsToggle.checked;
    localStorage.setItem('quiz-time-player-haptics', hapticsEnabled ? 'on' : 'off');
    if (hapticsEnabled) {
      playHaptic(18);
    }
  });
}

function playHaptic(pattern) {
  if (!hapticsEnabled || typeof navigator.vibrate !== 'function') {
    return;
  }
  navigator.vibrate(pattern);
}

renderSoundToggle();

function normaliseRoomCode(value) {
  return value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
}

function restartCssAnimation(element) {
  if (!element || reducedMotionQuery?.matches) {
    return;
  }
  element.classList.add('animation-reset');
  void element.offsetWidth;
  element.classList.remove('animation-reset');
}

function animatePlayerNumberText(element, from, to, duration = 820, delay = 120, suffix = '') {
  if (!element || !Number.isFinite(from) || !Number.isFinite(to) || from === to || reducedMotionQuery?.matches) {
    if (element) {
      element.__quizNumberAnimationToken = (element.__quizNumberAnimationToken || 0) + 1;
      element.textContent = `${(Number.isFinite(to) ? to : 0).toLocaleString()}${suffix}`;
    }
    return;
  }

  const animationToken = (element.__quizNumberAnimationToken || 0) + 1;
  element.__quizNumberAnimationToken = animationToken;
  const startedAt = performance.now() + delay;
  element.textContent = `${from.toLocaleString()}${suffix}`;
  const update = (now) => {
    if (!element.isConnected || element.__quizNumberAnimationToken !== animationToken) {
      return;
    }
    const progress = Math.max(0, Math.min(1, (now - startedAt) / duration));
    const eased = 1 - Math.pow(1 - progress, 3);
    element.textContent = `${Math.round(from + ((to - from) * eased)).toLocaleString()}${suffix}`;
    if (progress < 1) {
      window.requestAnimationFrame(update);
    } else {
      element.textContent = `${to.toLocaleString()}${suffix}`;
    }
  };
  window.requestAnimationFrame(update);
}

function flashPhoneLockIn() {
  if (!gameCard || reducedMotionQuery?.matches) {
    return;
  }
  gameCard.classList.remove('answer-locked-flash');
  void gameCard.offsetWidth;
  gameCard.classList.add('answer-locked-flash');
  window.setTimeout(() => gameCard.classList.remove('answer-locked-flash'), 760);
}

function renderPhoneTimerCritical() {
  if (!gameCard) {
    return;
  }
  const state = liveMeta?.state || '';
  const critical = (state === 'question' && playerTimer.classList.contains('is-low'))
    || (state === 'wager-select' && playerWagerTimer.classList.contains('is-low'));
  gameCard.classList.toggle('timer-critical', critical);
}

function showPlayerState(state) {
  if (state === 'question') {
    answerButtons.forEach((answer) => {
      answer.disabled = false;
    });
  }

  if (gameCard) {
    gameCard.dataset.playerState = state;
    if (state !== 'reveal') {
      delete gameCard.dataset.revealOutcome;
    }
  }

  statePanels.forEach((panel) => {
    panel.hidden = panel.dataset.playerStatePanel !== state;
  });

  stateButtons.forEach((button) => {
    button.setAttribute('aria-pressed', String(button.dataset.playerStateButton === state));
  });
}

function enterLiveRoom(roomCode, nickname, avatarId = selectedAvatarId, avatarColor = selectedAvatarColor) {
  const avatar = activeAvatar(avatarId);
  const color = normalizeAvatarColor(avatarColor);
  selectedAvatarId = avatar.id;
  selectedAvatarColor = color;
  localStorage.setItem('quiz-time-player-avatar', avatar.id);
  localStorage.setItem('quiz-time-player-avatar-color', color);
  syncPlayerAvatarElements(avatar.id, color, nickname);
  activeLiveRoomCode = roomCode;
  activeRoomCode.textContent = roomCode;
  activePlayerName.textContent = nickname;
  localStorage.setItem('quiz-time-player-room', roomCode);
  localStorage.setItem('quiz-time-player-name', nickname);
  joinCard.hidden = true;
  gameCard.hidden = false;
  playerPreviewNote.hidden = true;
  playerPreviewControls.hidden = true;
  leaveRoomButton.hidden = false;
  void unlockPlayerSound().then((unlocked) => {
    if (unlocked) {
      playerAudio.startMusic();
      playerAudio.play('join');
    }
  });
  showPlayerState('waiting');
}

function enterDemoPreview() {
  const avatar = activeAvatar();
  syncPlayerAvatarElements(avatar.id, selectedAvatarColor, 'Preview');
  activeRoomCode.textContent = 'DEMO';
  activePlayerName.textContent = 'Preview';
  joinCard.hidden = true;
  gameCard.hidden = false;
  leaveRoomButton.hidden = true;
  showPlayerState('waiting');
}

if (roomInput) {
  const storedNickname = localStorage.getItem('quiz-time-player-name');
  if (storedNickname) {
    nicknameInput.value = storedNickname;
  }

  const params = new URLSearchParams(window.location.search);
  const roomFromUrl = normaliseRoomCode(params.get('room') || '');
  if (roomFromUrl && localStorage.getItem('quiz-time-player-room') !== roomFromUrl) {
    const previousPlayerName = localStorage.getItem('quiz-time-player-name');
    clearStoredRoomIf(localStorage.getItem('quiz-time-player-room'));
    if (previousPlayerName) {
      nicknameInput.value = previousPlayerName;
    }
  }
  roomInput.value = roomFromUrl;

  roomInput.addEventListener('input', () => {
    roomInput.value = normaliseRoomCode(roomInput.value);
    roomInput.removeAttribute('aria-invalid');
    joinError.hidden = true;
  });
}

leaveRoomButton.addEventListener('click', () => {
  clearStoredRoomIf(localStorage.getItem('quiz-time-player-room'));
  window.location.href = 'play.html';
});

if (joinForm) {
  joinForm.addEventListener('submit', (event) => {
    event.preventDefault();
    const roomCode = normaliseRoomCode(roomInput.value);
    const nickname = nicknameInput.value.trim();

    if (!/^[A-Z0-9]{6}$/.test(roomCode)) {
      joinError.textContent = 'Enter the six-character room code from the TV.';
      joinError.hidden = false;
      roomInput.setAttribute('aria-invalid', 'true');
      roomInput.focus();
      return;
    }

    if (!nickname) {
      joinError.textContent = 'Choose a nickname before joining.';
      joinError.hidden = false;
      nicknameInput.focus();
      return;
    }

    joinError.hidden = true;
    void unlockPlayerSound();
    void joinLiveRoom(roomCode, nickname);
  });
}

stateButtons.forEach((button) => {
  button.addEventListener('click', () => showPlayerState(button.dataset.playerStateButton));
});

answerButtons.forEach((button) => {
  button.addEventListener('click', () => {
    const choiceText = button.querySelector('span:last-child')?.textContent || 'that answer';
    if (activeLiveRoomCode && liveMeta?.state === 'question') {
      playHaptic(12);
      void unlockPlayerSound();
      void submitLiveAnswer(Number(button.dataset.choice), choiceText);
      return;
    }

    answerButtons.forEach((answer) => {
      answer.disabled = true;
    });
    submittedChoiceTitle.textContent = `You chose ${choiceText}.`;
    showPlayerState('submitted');
  });
});

numberSubmitButton.addEventListener('click', () => {
  void unlockPlayerSound();
  void submitLiveNumberAnswer();
});

numberAnswerInput.addEventListener('keydown', (event) => {
  if (event.key === 'Enter') {
    event.preventDefault();
    void unlockPlayerSound();
    void submitLiveNumberAnswer();
  }
});

numberDecrementButton.addEventListener('click', () => stepNumberAnswer(-1));
numberIncrementButton.addEventListener('click', () => stepNumberAnswer(1));

wagerInput.addEventListener('input', () => {
  wagerInput.dataset.dirty = 'true';
});
wagerInput.addEventListener('keydown', (event) => {
  if (event.key === 'Enter') {
    event.preventDefault();
    void unlockPlayerSound();
    void submitLiveWager();
  }
});
wagerSubmitButton.addEventListener('click', () => {
  void unlockPlayerSound();
  void submitLiveWager();
});
wagerPresetButtons.forEach((button) => {
  button.addEventListener('click', () => {
    const cap = currentWagerCap();
    const preset = button.dataset.wagerPreset;
    const amount = preset === 'zero'
      ? 0
      : preset === 'half'
        ? Math.floor(cap / 2)
        : cap;
    wagerInput.value = String(normalizeWagerAmount(amount, cap));
    wagerInput.dataset.dirty = 'true';
    wagerInput.focus();
  });
});

const playerAuthDiagnostic = document.querySelector('#player-auth-diagnostic');
const playerNetworkDiagnostic = document.querySelector('#player-network-diagnostic');
const playerDatabaseDiagnostic = document.querySelector('#player-database-diagnostic');
const playerUidDiagnostic = document.querySelector('#player-uid-diagnostic');

function setPlayerDiagnostic(element, text, tone = '') {
  if (!element) return;
  element.textContent = text;
  element.classList.remove('is-good', 'is-warning', 'is-error');
  if (tone) {
    element.classList.add(`is-${tone}`);
  }
}

function shortPlayerUid(uid) {
  return uid ? `${uid.slice(0, 8)}…${uid.slice(-4)}` : 'None';
}

function friendlyPlayerAuthError(error) {
  const code = error?.code || 'unknown-error';
  const messages = {
    'auth/configuration-not-found': 'Anonymous sign-in is not enabled in Firebase Authentication.',
    'auth/network-request-failed': 'Firebase authentication could not be reached. Check the network connection.',
    'auth/operation-not-allowed': 'Anonymous sign-in is not enabled in Firebase Authentication.',
    'auth/too-many-requests': 'Too many sign-in attempts. Wait a moment and try again.',
  };
  return `${messages[code] || 'Anonymous sign-in failed.'} (${code})`;
}

function updatePlayerNetworkDiagnostic() {
  const online = navigator.onLine;
  setPlayerDiagnostic(playerNetworkDiagnostic, online ? 'Online' : 'Offline', online ? 'good' : 'error');
}

let playerFirebase = null;
let currentPlayerUser = null;
let unsubscribeLobbyPlayers = null;
let unsubscribeRoomMeta = null;
let unsubscribeSpecialistSubjects = null;
let unsubscribeSpecialistPublicQuestions = null;
let unsubscribeSpecialistReveal = null;
let unsubscribePublicQuestion = null;
let unsubscribeReveal = null;
let unsubscribeScores = null;
let activeLiveRoomCode = '';
let roomCleared = false;
let liveMeta = null;
let livePlayers = {};
let liveSpecialistSubjects = {};
let liveSpecialistPublicQuestions = {};
let liveSpecialistReveal = {};
let livePublicQuestion = null;
let liveReveal = null;
let liveScores = {};
let livePlayerCount = 0;
let serverTimeOffset = 0;
let submittedQuestionIndex = null;
let renderedQuestionIndex = null;
let autoRejoinAttempted = false;
let answerRestoreKey = '';
let answerRestoreToken = 0;
let answerWriteInProgress = false;
let numberInputQuestionIndex = null;
let wagerInputQuestionIndex = null;
let wagerWriteInProgress = false;
let specialistSelectionInProgress = false;
let playerQuestionSoundKey = '';
let playerRoundIntroSoundKey = '';
let playerSelectionSoundKey = '';
let playerFinishedSoundKey = '';
let playerRevealSoundKey = '';
let playerRevealScoreAnimationKey = '';
let playerFinalScoreAnimationKey = '';
let playerWagerSoundKey = '';
let playerCountdownSoundKey = '';
let playerCountdownSecond = null;
let scoreAtQuestionStart = null;
let positionAtQuestionStart = null;
const demoPreviewMode = new URLSearchParams(window.location.search).get('demo') === '1';

function showJoinError(message) {
  joinError.textContent = message;
  joinError.hidden = !message;
}

function showAnswerError(message) {
  answerError.textContent = message;
  answerError.hidden = !message;
}

function showWagerError(message) {
  wagerError.textContent = message;
  wagerError.hidden = !message;
}

function friendlyPlayerDatabaseError(error) {
  const code = error?.code || error?.message || 'unknown-error';
  if (/permission/i.test(code)) {
    return 'The room could not be joined because the database rejected the player write.';
  }
  if (/network|unavailable/i.test(code)) {
    return 'The realtime database could not be reached. Check the network connection.';
  }
  return `The room could not be joined. (${code})`;
}

function countJoinedPlayers(players) {
  return Object.keys(players || {}).length;
}

function serverNow() {
  return Date.now() + serverTimeOffset;
}

function orderedOptionValues(options) {
  if (Array.isArray(options)) {
    return options;
  }
  if (!options || typeof options !== 'object') {
    return [];
  }
  return Object.keys(options).sort((a, b) => Number(a) - Number(b)).map((key) => options[key]);
}

function renderImageFrame(frame, imageElement, creditElement, image) {
  if (!image?.url) {
    frame.hidden = true;
    frame.dataset.orientation = '';
    imageElement.onload = null;
    imageElement.removeAttribute('src');
    imageElement.alt = '';
    creditElement.textContent = '';
    return;
  }
  frame.dataset.orientation = '';
  imageElement.onload = () => {
    const ratio = imageElement.naturalWidth / Math.max(1, imageElement.naturalHeight);
    frame.dataset.orientation = ratio >= 1.35 ? 'landscape' : ratio <= 0.78 ? 'portrait' : 'square';
  };
  imageElement.src = image.url;
  if (imageElement.complete && imageElement.naturalWidth > 0) {
    imageElement.onload();
  }
  imageElement.alt = image.alt || 'Question image';
  creditElement.textContent = image.credit || '';
  creditElement.hidden = !image.credit;
  frame.hidden = false;
}

function renderOptionWithImage(label, imageElement, option) {
  label.textContent = option ? optionText(option) : '—';
  const image = option ? optionImage(option) : null;
  if (image?.url) {
    imageElement.src = image.url;
    imageElement.alt = image.alt || optionText(option);
    imageElement.hidden = false;
  } else {
    imageElement.removeAttribute('src');
    imageElement.alt = '';
    imageElement.hidden = true;
  }
}

function renderAnswerDistribution(distribution, correctIndex, binaryLabels = false) {
  playerAnswerDistribution.innerHTML = '';
  if (!distribution) {
    playerAnswerDistribution.hidden = true;
    return;
  }

  const counts = arrayLikeToArray(distribution) || [];
  const total = counts.reduce((sum, count) => sum + (Number(count) || 0), 0);
  const heading = document.createElement('h3');
  heading.textContent = 'How players answered';
  playerAnswerDistribution.append(heading);
  counts.slice(0, counts.length || 4).forEach((countValue, index) => {
    const count = Number(countValue) || 0;
    const percent = total > 0 ? Math.round((count / total) * 100) : 0;
    const row = document.createElement('div');
    row.className = 'distribution-row';
    row.classList.toggle('is-correct', index === correctIndex);
    const choiceLabel = binaryLabels ? ['T', 'F'][index] || answerLetter(index) : answerLetter(index);
    row.setAttribute('aria-label', `${choiceLabel}: ${count} answers, ${percent} percent`);
    const letter = document.createElement('span');
    letter.textContent = choiceLabel;
    const track = document.createElement('div');
    track.className = 'distribution-track';
    const fill = document.createElement('div');
    fill.className = 'distribution-fill';
    fill.style.width = `${percent}%`;
    track.append(fill);
    const countElement = document.createElement('span');
    countElement.className = 'distribution-count';
    countElement.textContent = `${count} · ${percent}%`;
    row.append(letter, track, countElement);
    playerAnswerDistribution.append(row);
  });
  playerAnswerDistribution.hidden = false;
}

function formatNumberValue(value, source = {}) {
  const decimalPlaces = Number.isInteger(source.decimalPlaces)
    ? source.decimalPlaces
    : Number.isInteger(Number(value)) ? 0 : 2;
  return Number(value).toLocaleString(undefined, {
    minimumFractionDigits: 0,
    maximumFractionDigits: decimalPlaces,
  });
}

function formatNumberWithUnit(value, source = {}) {
  const formatted = formatNumberValue(value, source);
  return source.unit ? `${formatted} ${source.unit}` : formatted;
}

function numericRangeCopy(source = {}) {
  if (Number.isFinite(source.minValue) && Number.isFinite(source.maxValue)) {
    return `Choose a number from ${formatNumberWithUnit(source.minValue, source)} to ${formatNumberWithUnit(source.maxValue, source)}.`;
  }
  if (Number.isFinite(source.minValue)) {
    return `Choose a number of at least ${formatNumberWithUnit(source.minValue, source)}.`;
  }
  if (Number.isFinite(source.maxValue)) {
    return `Choose a number of at most ${formatNumberWithUnit(source.maxValue, source)}.`;
  }
  return 'Choose a number.';
}

function numericInputStep(source = {}) {
  const decimalPlaces = Number.isInteger(source.decimalPlaces) ? source.decimalPlaces : 0;
  return 1 / (10 ** decimalPlaces);
}

function clampNumberValue(value, source = {}) {
  let clamped = value;
  if (Number.isFinite(source.minValue)) {
    clamped = Math.max(source.minValue, clamped);
  }
  if (Number.isFinite(source.maxValue)) {
    clamped = Math.min(source.maxValue, clamped);
  }
  return clamped;
}

function renderNumericRevealList(numericAnswers, source) {
  playerNumericRevealList.innerHTML = '';
  const entries = arrayLikeToArray(numericAnswers) || [];
  if (entries.length === 0) {
    playerNumericRevealList.hidden = true;
    return;
  }
  const heading = document.createElement('h3');
  heading.textContent = 'Closest-number answers';
  playerNumericRevealList.append(heading);
  entries.forEach((entry) => {
    const row = document.createElement('div');
    row.className = 'numeric-reveal-row';
    row.classList.toggle('is-winner', entry?.winner === true);
    const name = document.createElement('span');
    name.className = 'avatar-name';
    name.append(createAvatarImage(entry, { className: 'avatar-image avatar-image--tiny' }));
    const nameText = document.createElement('span');
    nameText.textContent = entry?.name || 'Player';
    name.append(nameText);
    const value = document.createElement('strong');
    value.textContent = formatNumberWithUnit(entry?.value, source);
    const difference = document.createElement('span');
    difference.className = 'numeric-reveal-difference';
    difference.textContent = `${formatNumberWithUnit(entry?.difference, source)} off`;
    row.append(name, value, difference);
    playerNumericRevealList.append(row);
  });
  playerNumericRevealList.hidden = false;
}

function currentQuestionIndex() {
  return Number.isInteger(liveMeta?.questionIndex) ? liveMeta.questionIndex : 0;
}

function currentRoundTimeline() {
  const roundCount = Number.isInteger(liveMeta?.roundCount) ? liveMeta.roundCount : 0;
  return buildRoundTimeline({
    roundCount,
    roundTypes: liveMeta?.roundTypes,
    roundConfigs: liveMeta?.roundConfigs,
    standardQuestionCount: Number.isInteger(liveMeta?.questionCount) ? liveMeta.questionCount : 0,
    specialistQuestionCount: Number.isInteger(liveMeta?.specialistQuestionCount) ? liveMeta.specialistQuestionCount : 0,
  });
}

function questionLocation(questionIndex) {
  return questionLocationFor(currentRoundTimeline(), questionIndex);
}

function orderedSpecialistSubjectEntries() {
  return Object.entries(liveSpecialistSubjects || {})
    .sort(([, a], [, b]) => String(a?.title || '').localeCompare(String(b?.title || '')));
}

function ownPlayer() {
  return livePlayers?.[currentPlayerUser?.uid] || null;
}

function ownSpecialistSubject() {
  return ownPlayer()?.specialistSubject || '';
}

function specialistQuestionMode() {
  return liveMeta?.questionMode === 'specialist';
}

function roundTypeCopy(round) {
  const roundTypes = arrayLikeToArray(liveMeta?.roundTypes) || [];
  const type = roundTypes[round - 1];
  if (type === 'lightning') {
    return ' · Lightning';
  }
  if (type === 'double-points') {
    return ' · Double Points';
  }
  if (type === 'specialist') {
    return ' · Specialist';
  }
  if (type === 'true-false') {
    return ' · True/False';
  }
  if (type === 'wager') {
    return ' · Wager';
  }
  return '';
}

function setPlayerRoundType(type) {
  if (gameCard) {
    gameCard.dataset.roundType = type;
  }
}

function roundIntroContent(round, type) {
  if (type === 'wager') {
    return {
      title: 'Wager round!',
      typeLabel: 'Points at risk',
      copy: 'Stake points before the question. Correct answers win the stake; wrong or missing answers lose it.',
    };
  }
  if (type === 'true-false') {
    return {
      title: 'True or false round!',
      typeLabel: 'True or false',
      copy: 'Every question is a binary decision. Trust your judgement.',
    };
  }
  if (type === 'lightning') {
    return {
      title: 'Lightning round!',
      typeLabel: 'Half time',
      copy: 'Timers are halved. Trust your first instinct and answer fast.',
    };
  }
  if (type === 'double-points') {
    return {
      title: 'Double Points round!',
      typeLabel: 'Double points',
      copy: 'Correct answers are worth twice as much in this round.',
    };
  }
  if (type === 'specialist') {
    return {
      title: 'Specialist subject round!',
      typeLabel: 'Chosen subjects',
      copy: 'Answer questions from the specialist subject you chose.',
    };
  }
  return {
    title: `Round ${round}`,
    typeLabel: 'Standard scoring',
    copy: 'Standard scoring and the full question timer. Get ready.',
  };
}

function currentQuestionSource() {
  if (!specialistQuestionMode()) {
    return livePublicQuestion;
  }
  return liveSpecialistPublicQuestions?.[ownSpecialistSubject()] || null;
}

function currentRevealSource() {
  if (!specialistQuestionMode()) {
    return liveReveal;
  }
  return liveSpecialistReveal?.[ownSpecialistSubject()] || null;
}

async function chooseSpecialistSubject(subjectId, subjectTitle) {
  if (!playerFirebase || !currentPlayerUser || !activeLiveRoomCode || specialistSelectionInProgress) {
    return;
  }

  specialistSelectionInProgress = true;
  renderSpecialistSelection();
  try {
    const { firebaseDatabase, ref, update } = playerFirebase;
    await update(ref(firebaseDatabase, `sessions/${activeLiveRoomCode}/players/${currentPlayerUser.uid}`), {
      specialistSubject: subjectId,
    });
    playerAudio.play('select');
    playHaptic(18);
    specialistSelectCopy.textContent = `You chose ${subjectTitle}. Waiting for the host to start the round.`;
  } catch (error) {
    specialistSelectCopy.textContent = friendlyPlayerDatabaseError(error);
  } finally {
    specialistSelectionInProgress = false;
    renderSpecialistSelection();
  }
}

function renderSpecialistSelection() {
  const entries = orderedSpecialistSubjectEntries();
  const selectedSubject = ownSpecialistSubject();
  specialistSubjectList.innerHTML = '';

  if (entries.length === 0) {
    specialistSelectCopy.textContent = 'Waiting for the host to publish the specialist subjects…';
    return;
  }

  if (selectedSubject) {
    const selectedTitle = entries.find(([subjectId]) => subjectId === selectedSubject)?.[1]?.title || 'your subject';
    specialistSelectCopy.textContent = `You chose ${selectedTitle}. You can change it until the host starts the round.`;
  } else {
    specialistSelectCopy.textContent = 'Pick one specialist subject. Other players may choose the same one.';
  }

  entries.forEach(([subjectId, subject]) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'specialist-subject-button';
    button.classList.toggle('is-selected', subjectId === selectedSubject);
    button.disabled = specialistSelectionInProgress;
    button.textContent = subject?.title || subjectId;
    button.addEventListener('click', () => {
      void unlockPlayerSound();
      void chooseSpecialistSubject(subjectId, subject?.title || subjectId);
    });
    specialistSubjectList.append(button);
  });
}

function currentWagerCap() {
  return wagerCapForScore(ownScore());
}

function renderPlayerWagerSelection() {
  const questionIndex = currentQuestionIndex();
  restoreSubmittedAnswer(questionIndex);
  const cap = currentWagerCap();
  const storedWager = currentSubmittedWager(questionIndex);
  wagerCurrentScore.textContent = ownScore().toLocaleString();
  wagerMaximum.textContent = cap.toLocaleString();
  wagerInput.max = String(cap);

  if (wagerInputQuestionIndex !== questionIndex) {
    wagerInputQuestionIndex = questionIndex;
    wagerInput.dataset.dirty = 'false';
    wagerInput.value = String(storedWager ?? defaultWagerAmount(cap));
    showWagerError('');
  } else if (storedWager !== null && wagerInput.dataset.dirty !== 'true') {
    wagerInput.value = String(storedWager);
  }

  wagerSelectCopy.textContent = `Choose how many points to risk, up to ${cap.toLocaleString()}. The question stays hidden until stakes are locked.`;
  wagerStatus.textContent = storedWager !== null
    ? `Stake locked: ${storedWager.toLocaleString()} points. You can change it until the question starts.`
    : 'Correct answers win the stake. Wrong or missing answers lose it.';
  wagerSubmitButton.textContent = storedWager !== null ? 'Update stake' : 'Submit stake';
  renderPlayerCountdown();
}

async function submitLiveWager() {
  if (!playerFirebase || !currentPlayerUser || !activeLiveRoomCode || wagerWriteInProgress) {
    return;
  }
  if ((liveMeta?.state || '') !== 'wager-select') {
    showWagerError('Wagering is closed. Wait for the question.');
    return;
  }

  const rawValue = wagerInput.value.trim();
  const amount = Number(rawValue);
  const cap = currentWagerCap();
  if (rawValue === '' || !Number.isInteger(amount) || amount < 0) {
    showWagerError('Enter a whole-number stake of zero or more points.');
    return;
  }
  if (amount > cap) {
    showWagerError(`Your maximum stake is ${cap.toLocaleString()} points.`);
    return;
  }

  const questionIndex = currentQuestionIndex();
  if (currentSubmittedWager(questionIndex) === amount) {
    wagerInput.dataset.dirty = 'false';
    showWagerError('');
    return;
  }
  const endsAt = liveMeta?.wagerEndsAt;
  if (Number.isFinite(endsAt) && endsAt <= serverNow()) {
    showWagerError('Wagering time has expired. Wait for the question.');
    return;
  }

  const { firebaseDatabase, ref, serverTimestamp, update } = playerFirebase;
  wagerWriteInProgress = true;
  wagerInput.disabled = true;
  wagerSubmitButton.disabled = true;
  wagerPresetButtons.forEach((button) => {
    button.disabled = true;
  });
  showWagerError('');

  try {
    await update(ref(firebaseDatabase, `sessions/${activeLiveRoomCode}/answers/${questionIndex}/${currentPlayerUser.uid}`), {
      wager: amount,
      wageredAt: serverTimestamp(),
    });
    const existingAnswer = currentSubmittedAnswer(questionIndex) || {};
    rememberAnswer(activeLiveRoomCode, questionIndex, { ...existingAnswer, wager: amount });
    submittedQuestionIndex = questionIndex;
    wagerInput.dataset.dirty = 'false';
    playerAudio.play('submit');
    playHaptic(20);
  } catch (error) {
    showWagerError('Your stake was not accepted. Wagering may have closed.');
  } finally {
    wagerWriteInProgress = false;
    renderPlayerWagerSelection();
  }
}

function updateLobbyWaitingCopy() {
  if (roomCleared) {
    return;
  }
  waitingCopy.textContent = livePlayerCount > 1
    ? `${livePlayerCount} players are in the lobby. The game will begin when the quizmaster starts the first question.`
    : 'You are the first player in the lobby. The game will begin when the quizmaster starts the first question.';
}

function answerStorageKey(roomCode, questionIndex) {
  return `quiz-time-answer-${roomCode}-${questionIndex}`;
}

function storedAnswer(roomCode, questionIndex) {
  const raw = localStorage.getItem(answerStorageKey(roomCode, questionIndex));
  if (raw === null) {
    return null;
  }
  try {
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object') {
      const wagerFields = Number.isFinite(Number(parsed.wager))
        ? { wager: Math.max(0, Math.floor(Number(parsed.wager))) }
        : {};
      if (Number.isInteger(parsed.choice)) {
        return { choice: parsed.choice, ...wagerFields };
      }
      if (Number.isFinite(Number(parsed.value))) {
        return { value: Number(parsed.value), ...wagerFields };
      }
      if (Object.keys(wagerFields).length > 0) {
        return wagerFields;
      }
    }
  } catch {
    // Legacy multiple-choice answers were stored as plain numbers.
  }
  const choice = Number(raw);
  return Number.isInteger(choice) ? { choice } : null;
}

function rememberAnswer(roomCode, questionIndex, answer) {
  localStorage.setItem(answerStorageKey(roomCode, questionIndex), JSON.stringify(answer));
}

function storedAnswerChoice(roomCode, questionIndex) {
  return storedAnswer(roomCode, questionIndex)?.choice ?? null;
}

function rememberAnswerChoice(roomCode, questionIndex, choice) {
  rememberAnswer(roomCode, questionIndex, { ...(storedAnswer(roomCode, questionIndex) || {}), choice });
}

function currentSubmittedAnswer(questionIndex = currentQuestionIndex()) {
  return storedAnswer(activeLiveRoomCode, questionIndex);
}

function currentSubmittedChoice(questionIndex = currentQuestionIndex()) {
  return currentSubmittedAnswer(questionIndex)?.choice ?? null;
}

function currentSubmittedWager(questionIndex = currentQuestionIndex()) {
  const wager = Number(currentSubmittedAnswer(questionIndex)?.wager);
  return Number.isFinite(wager) ? Math.max(0, Math.floor(wager)) : null;
}

function answerLetter(index) {
  return String.fromCharCode(65 + index);
}

function ordinal(position) {
  if (position === 1) return '1st';
  if (position === 2) return '2nd';
  if (position === 3) return '3rd';
  return `${position}th`;
}

function ownScore() {
  return Number(liveScores?.[currentPlayerUser?.uid]?.total) || 0;
}

function ownScorePosition() {
  const total = ownScore();
  const higherScores = Object.values(liveScores || {})
    .filter((score) => (Number(score?.total) || 0) > total)
    .length;
  return higherScores + 1;
}

function choiceText(choice, source = currentQuestionSource()) {
  const options = orderedOptionValues(source?.options);
  return options[choice] ? optionText(options[choice]) : 'your answer';
}

function restoreSubmittedAnswer(questionIndex) {
  if (!playerFirebase || !currentPlayerUser || !activeLiveRoomCode) {
    return;
  }
  if (submittedQuestionIndex === questionIndex || storedAnswer(activeLiveRoomCode, questionIndex) !== null) {
    return;
  }

  const restoreKey = `${activeLiveRoomCode}:${questionIndex}:${currentPlayerUser.uid}`;
  if (answerRestoreKey === restoreKey) {
    return;
  }
  answerRestoreKey = restoreKey;
  const token = ++answerRestoreToken;
  const { firebaseDatabase, get, ref } = playerFirebase;

  get(ref(firebaseDatabase, `sessions/${activeLiveRoomCode}/answers/${questionIndex}/${currentPlayerUser.uid}`))
    .then((snapshot) => {
      if (token !== answerRestoreToken || answerRestoreKey !== restoreKey || !snapshot.exists()) {
        return;
      }
      const answer = snapshot.val();
      const wagerFields = Number.isFinite(Number(answer?.wager))
        ? { wager: Math.max(0, Math.floor(Number(answer.wager))) }
        : {};
      if (Number.isInteger(answer?.choice)) {
        rememberAnswer(activeLiveRoomCode, questionIndex, { choice: answer.choice, ...wagerFields });
      } else if (Number.isFinite(Number(answer?.value))) {
        rememberAnswer(activeLiveRoomCode, questionIndex, { value: Number(answer.value), ...wagerFields });
      } else if (Object.keys(wagerFields).length > 0) {
        rememberAnswer(activeLiveRoomCode, questionIndex, wagerFields);
      } else {
        return;
      }
      submittedQuestionIndex = questionIndex;
      numberInputQuestionIndex = null;
      renderLivePlayerState();
    })
    .catch(() => {
      if (answerRestoreKey === restoreKey) {
        answerRestoreKey = '';
      }
    });
}

function renderPlayerCountdown() {
  if (activeLiveRoomCode && liveMeta?.state === 'wager-select') {
    const endsAt = liveMeta?.wagerEndsAt;
    const remaining = Number.isFinite(endsAt)
      ? Math.max(0, Math.ceil((endsAt - serverNow()) / 1000))
      : 0;
    playerWagerTimer.textContent = String(remaining);
    playerWagerTimer.classList.toggle('is-low', remaining <= 5);
    renderPhoneTimerCritical();
    playerWagerTimer.setAttribute('aria-label', `${remaining} seconds remaining`);
    wagerInput.disabled = remaining <= 0 || wagerWriteInProgress;
    wagerSubmitButton.disabled = remaining <= 0 || wagerWriteInProgress;
    wagerPresetButtons.forEach((button) => {
      button.disabled = remaining <= 0 || wagerWriteInProgress;
    });
    if (playerCountdownSecond !== remaining) {
      if (remaining > 0 && remaining <= 5) {
        playerAudio.play('tick');
      } else if (remaining === 0 && playerCountdownSecond !== null) {
        playerAudio.play('timeup');
      }
      playerCountdownSecond = remaining;
    }
    return;
  }

  if (!activeLiveRoomCode || liveMeta?.state !== 'question') {
    playerTimer.classList.remove('is-low');
    playerWagerTimer.classList.remove('is-low');
    renderPhoneTimerCritical();
    playerCountdownSoundKey = '';
    playerCountdownSecond = null;
    return;
  }

  const countdownKey = `${activeLiveRoomCode}:${currentQuestionIndex()}`;
  if (playerCountdownSoundKey !== countdownKey) {
    playerCountdownSoundKey = countdownKey;
    playerCountdownSecond = null;
  }
  const endsAt = liveMeta?.questionEndsAt;
  const remaining = Number.isFinite(endsAt)
    ? Math.max(0, Math.ceil((endsAt - serverNow()) / 1000))
    : 0;
  playerTimer.textContent = String(remaining);
  playerTimer.classList.toggle('is-low', remaining <= 5);
  renderPhoneTimerCritical();
  playerTimer.setAttribute('aria-label', `${remaining} seconds remaining`);

  answerButtons.forEach((answer) => {
    answer.disabled = remaining <= 0 || answerWriteInProgress;
  });
  numberAnswerInput.disabled = remaining <= 0 || answerWriteInProgress;
  numberSubmitButton.disabled = remaining <= 0 || answerWriteInProgress;
  numberDecrementButton.disabled = remaining <= 0 || answerWriteInProgress;
  numberIncrementButton.disabled = remaining <= 0 || answerWriteInProgress;

  if (playerCountdownSecond !== remaining) {
    if (remaining > 0 && remaining <= 5) {
      playerAudio.play('tick');
    } else if (remaining === 0 && playerCountdownSecond !== null) {
      playerAudio.play('timeup');
    }
    playerCountdownSecond = remaining;
  }
}

function renderPlayerRoundIntro() {
  const round = Number.isInteger(liveMeta?.roundIntroRound) ? liveMeta.roundIntroRound : 1;
  const roundTypes = arrayLikeToArray(liveMeta?.roundTypes) || [];
  const supportedTypes = ['lightning', 'double-points', 'specialist', 'true-false', 'wager'];
  const type = supportedTypes.includes(liveMeta?.roundIntroType)
    ? liveMeta.roundIntroType
    : supportedTypes.includes(roundTypes[round - 1])
      ? roundTypes[round - 1]
      : 'standard';
  const content = roundIntroContent(round, type);
  const roundCount = Number.isInteger(liveMeta?.roundCount) ? liveMeta.roundCount : 0;
  playerRoundIntroKicker.textContent = roundCount > 0 ? `Round ${round} of ${roundCount}` : `Round ${round}`;
  playerRoundIntroTitle.textContent = content.title;
  playerRoundIntroType.textContent = content.typeLabel;
  playerRoundIntroCopy.textContent = content.copy;
  playerRoundIntroPanel.dataset.roundType = type;
  setPlayerRoundType(type);

  const soundKey = `${activeLiveRoomCode}:round-intro:${currentQuestionIndex()}:${liveMeta?.roundIntroEndsAt || ''}`;
  if (playerRoundIntroSoundKey !== soundKey) {
    playerRoundIntroSoundKey = soundKey;
    playerAudio.startMusic();
    playerAudio.play(`round-${type}`);
  }
}

function renderPlayerQuestion() {
  const questionIndex = currentQuestionIndex();
  const question = currentQuestionSource();
  const numericQuestion = isClosestNumberQuestion(question);
  const options = orderedOptionValues(question?.options);
  const submittedAnswer = currentSubmittedAnswer(questionIndex);
  const choice = submittedAnswer?.choice ?? null;
  const round = Number.isInteger(question?.round) ? question.round : 1;
  const location = questionLocation(questionIndex);
  const roundTypesForAccent = arrayLikeToArray(liveMeta?.roundTypes) || [];
  const roundType = location?.type || roundTypesForAccent[round - 1] || 'standard';
  setPlayerRoundType(roundType);
  const specialistStep = (location?.specialistStepIndex ?? 0) + 1;
  const specialistRoundPrefix = location?.round > 0 ? `Round ${location.round} · ` : '';
  playerQuestionLabel.textContent = specialistQuestionMode()
    ? `${specialistRoundPrefix}Specialist · Question ${specialistStep}`
    : `Round ${round}${roundTypeCopy(round)} · Question ${questionIndex + 1}`;
  playerQuestionText.textContent = question?.text || 'Waiting for the question to load…';
  renderImageFrame(playerQuestionImageFrame, playerQuestionImage, playerQuestionImageCredit, question?.image);

  const wagerRound = location?.type === 'wager';
  const submittedWager = currentSubmittedWager(questionIndex);
  const wagerNote = wagerRound
    ? `${submittedWager !== null ? `Stake: ${submittedWager.toLocaleString()} points` : 'No stake placed'}. `
    : '';
  const binaryQuestion = !numericQuestion && (questionType(question) === 'true-false' || options.length === 2);
  phoneAnswerButtons.hidden = numericQuestion;
  phoneAnswerButtons.classList.toggle('phone-answers--binary', binaryQuestion);
  numberAnswerPanel.hidden = !numericQuestion;
  playerOptionLabels.forEach((label) => {
    const optionIndex = Number(label.dataset.playerOption);
    const option = numericQuestion ? null : options[optionIndex];
    const button = label.closest('.phone-answer');
    if (button) {
      button.hidden = !numericQuestion && !option;
      const letter = button.querySelector('.answer-letter');
      if (letter) {
        letter.textContent = binaryQuestion ? ['T', 'F'][optionIndex] || '' : answerLetter(optionIndex);
      }
    }
    renderOptionWithImage(label, playerOptionImages[optionIndex], option);
  });
  answerButtons.forEach((button) => {
    button.classList.toggle('is-selected', !numericQuestion && Number(button.dataset.choice) === choice);
  });

  if (numericQuestion) {
    if (numberInputQuestionIndex !== questionIndex) {
      numberAnswerInput.step = String(numericInputStep(question));
      if (Number.isFinite(question?.minValue)) {
        numberAnswerInput.min = String(question.minValue);
      } else {
        numberAnswerInput.removeAttribute('min');
      }
      if (Number.isFinite(question?.maxValue)) {
        numberAnswerInput.max = String(question.maxValue);
      } else {
        numberAnswerInput.removeAttribute('max');
      }
      numberAnswerInput.value = Number.isFinite(Number(submittedAnswer?.value)) ? String(submittedAnswer.value) : '';
      numberInputQuestionIndex = questionIndex;
    }

    numberRangeCopy.textContent = numericRangeCopy(question);
    numberSubmitButton.textContent = Number.isFinite(Number(submittedAnswer?.value)) ? 'Update answer' : 'Submit answer';
    answerChangeNote.textContent = wagerNote + (Number.isFinite(Number(submittedAnswer?.value))
      ? `Answer recorded: ${formatNumberWithUnit(submittedAnswer.value, question)}. You can change it until the timer runs out.`
      : 'Enter a number. You can change it until the timer runs out.');
  } else {
    numberInputQuestionIndex = null;
    answerChangeNote.textContent = wagerNote + (Number.isInteger(choice)
      ? `Answer recorded: ${choiceText(choice)}. Tap another answer to change it before time runs out.`
      : 'Tap an answer. You can change it until the timer runs out.');
  }
  answerChangeNote.classList.toggle('answer-change-note--locked', numericQuestion
    ? Number.isFinite(Number(submittedAnswer?.value))
    : Number.isInteger(choice));
  renderPlayerCountdown();
}

function showSubmittedForCurrentQuestion() {
  const choice = currentSubmittedChoice();
  submittedChoiceTitle.textContent = Number.isInteger(choice)
    ? `You chose ${choiceText(choice)}.`
    : 'Your answer is locked.';
  submittedScore.textContent = ownScore().toLocaleString();
  submittedPosition.textContent = Object.keys(liveScores || {}).length > 0
    ? ordinal(ownScorePosition())
    : '—';
  showPlayerState('submitted');
}

function formatSignedPoints(points) {
  if (!Number.isFinite(points)) {
    return '—';
  }
  if (points > 0) {
    return `+${points.toLocaleString()} pts`;
  }
  if (points < 0) {
    return `${points.toLocaleString()} pts`;
  }
  return 'No change';
}

function formatPositionMovement(position, previousPosition) {
  if (!Number.isFinite(position)) {
    return '—';
  }
  if (!Number.isFinite(previousPosition) || previousPosition === position) {
    return ordinal(position);
  }
  if (position < previousPosition) {
    return `${ordinal(position)} ↑${previousPosition - position}`;
  }
  return `${ordinal(position)} ↓${position - previousPosition}`;
}

function buzzImageFor(normalPath) {
  return themedBuzzAsset(displayThemeFromMeta(liveMeta), normalPath);
}

function renderPlayerRevealReaction(outcome, scoreDelta) {
  const copy = {
    correct: ['assets/host/buzz-correct.webp', 'Correct answer'],
    wrong: ['assets/host/buzz-wrong.webp', 'Wrong answer'],
    missed: ['assets/host/buzz-listen.webp', 'No answer locked'],
    reveal: ['assets/host/buzz-idle.webp', 'Answer revealed'],
    loading: ['assets/host/buzz-listen.webp', 'Waiting for the reveal'],
  }[outcome] || ['assets/host/buzz-idle.webp', 'Answer revealed'];
  playerReactionStrip.dataset.outcome = outcome;
  if (gameCard) {
    gameCard.dataset.revealOutcome = outcome;
  }
  playerReactionBuzz.src = buzzImageFor(copy[0]);
  playerReactionLabel.textContent = copy[1];
  playerReactionPoints.textContent = formatSignedPoints(scoreDelta);
  playerRevealCopy.classList.remove('result-card--correct', 'result-card--wrong', 'result-card--missed', 'result-card--loading');
  if (outcome === 'correct') {
    playerRevealCopy.classList.add('result-card--correct');
  } else if (outcome === 'wrong') {
    playerRevealCopy.classList.add('result-card--wrong');
  } else if (outcome === 'missed') {
    playerRevealCopy.classList.add('result-card--missed');
  } else if (outcome === 'loading') {
    playerRevealCopy.classList.add('result-card--loading');
  }
}

function renderPlayerReveal() {
  const reveal = currentRevealSource();
  const revealQuestionIndex = Number.isInteger(reveal?.questionIndex)
    ? reveal.questionIndex
    : currentQuestionIndex();
  const revealLocation = questionLocation(revealQuestionIndex);
  const revealRoundTypes = arrayLikeToArray(liveMeta?.roundTypes) || [];
  const revealRound = Number.isInteger(reveal?.round) ? reveal.round : revealLocation?.round || 1;
  setPlayerRoundType(revealLocation?.type || revealRoundTypes[revealRound - 1] || 'standard');
  const numericQuestion = isClosestNumberQuestion(reveal);
  const correctIndex = Number.isInteger(reveal?.correctIndex) ? reveal.correctIndex : null;
  const submittedAnswer = currentSubmittedAnswer(revealQuestionIndex);
  const choice = submittedAnswer?.choice ?? null;
  const lastAwarded = Number(liveScores?.[currentPlayerUser?.uid]?.lastAwarded) || 0;
  const wagerResult = (arrayLikeToArray(reveal?.wagerResults) || []).find((entry) => entry?.uid === currentPlayerUser?.uid);
  playerRevealQuestion.textContent = reveal?.text || 'Question text unavailable';
  renderImageFrame(playerRevealImageFrame, playerRevealImage, playerRevealImageCredit, reveal?.image);

  let soundOutcome = null;
  let reactionOutcome = 'loading';
  if (numericQuestion) {
    const correctNumber = Number(reveal?.correctNumber);
    const submittedValue = Number(submittedAnswer?.value);
    const hasAnswer = Number.isFinite(submittedValue);
    const correctAvailable = Number.isFinite(correctNumber);
    const correctLabel = correctAvailable ? formatNumberWithUnit(correctNumber, reveal) : 'the correct number';
    const ownDifference = correctAvailable && hasAnswer ? Math.abs(submittedValue - correctNumber) : null;
    const winningDifference = Number(reveal?.winningDifference);
    const isWinner = ownDifference !== null
      && Number.isFinite(winningDifference)
      && Math.abs(ownDifference - winningDifference) < 1e-9;

    renderAnswerDistribution(null, null);
    renderNumericRevealList(reveal?.numericAnswers, reveal);

    if (!correctAvailable) {
      playerRevealTitle.textContent = 'Revealing the answer…';
      playerRevealCopy.textContent = 'The correct number is loading.';
    } else if (!hasAnswer) {
      playerRevealTitle.textContent = 'No answer submitted.';
      playerRevealCopy.textContent = `${correctLabel} was the correct number.`;
      soundOutcome = 'reveal';
      reactionOutcome = 'missed';
    } else if (isWinner) {
      playerRevealTitle.textContent = ownDifference === 0 ? 'Exact answer. Well played.' : 'Closest answer. Well played.';
      playerRevealCopy.textContent = `You guessed ${formatNumberWithUnit(submittedValue, reveal)} — ${formatNumberWithUnit(ownDifference, reveal)} off.${wagerResult ? '' : ` You gained ${lastAwarded.toLocaleString()} points.`}`;
      soundOutcome = 'correct';
      reactionOutcome = 'correct';
    } else {
      playerRevealTitle.textContent = 'Not closest this time.';
      playerRevealCopy.textContent = `You guessed ${formatNumberWithUnit(submittedValue, reveal)} — ${formatNumberWithUnit(ownDifference, reveal)} off. ${correctLabel} was the correct number.`;
      soundOutcome = 'wrong';
      reactionOutcome = 'wrong';
    }
  } else {
    const correctText = Number.isInteger(correctIndex) ? choiceText(correctIndex, reveal) : 'the correct answer';
    const correctLabel = Number.isInteger(correctIndex)
      ? questionType(reveal) === 'true-false'
        ? correctText
        : `${answerLetter(correctIndex)} — ${correctText}`
      : correctText;
    renderAnswerDistribution(reveal?.distribution, correctIndex, questionType(reveal) === 'true-false');
    renderNumericRevealList(null, reveal);

    if (!Number.isInteger(correctIndex)) {
      playerRevealTitle.textContent = 'Revealing the answer…';
      playerRevealCopy.textContent = 'The correct answer is loading.';
    } else if (!Number.isInteger(choice)) {
      playerRevealTitle.textContent = 'No answer submitted.';
      playerRevealCopy.textContent = `${correctLabel} was the correct answer.`;
      soundOutcome = 'reveal';
      reactionOutcome = 'missed';
    } else if (choice === correctIndex) {
      playerRevealTitle.textContent = 'Correct. Well played.';
      playerRevealCopy.textContent = `${correctLabel} was the correct answer.${wagerResult ? '' : ` You gained ${lastAwarded.toLocaleString()} points.`}`;
      soundOutcome = 'correct';
      reactionOutcome = 'correct';
    } else {
      playerRevealTitle.textContent = 'Not this time.';
      playerRevealCopy.textContent = `You chose ${choiceText(choice, reveal)}. ${correctLabel} was the correct answer.`;
      soundOutcome = 'wrong';
      reactionOutcome = 'wrong';
    }
  }

  if (wagerResult) {
    const baseCopy = playerRevealCopy.textContent;
    const wager = Number(wagerResult.wager) || 0;
    const points = Number(wagerResult.points) || 0;
    if (points > 0) {
      playerRevealTitle.textContent = 'Your stake paid off.';
      playerRevealCopy.textContent = `${baseCopy} Your ${wager.toLocaleString()}-point stake won ${points.toLocaleString()} points.`;
      soundOutcome = 'correct';
      reactionOutcome = 'correct';
    } else if (points < 0) {
      playerRevealTitle.textContent = 'Your stake was lost.';
      playerRevealCopy.textContent = `${baseCopy} Your ${wager.toLocaleString()}-point stake was lost.`;
      soundOutcome = 'wrong';
      reactionOutcome = 'wrong';
    } else if (wager === 0) {
      playerRevealTitle.textContent = 'No stake placed.';
      playerRevealCopy.textContent = `${baseCopy} No points were at risk.`;
      soundOutcome = soundOutcome || 'reveal';
    }
  }

  const currentScore = ownScore();
  const currentPosition = ownScorePosition();
  const baselineScore = Number.isFinite(scoreAtQuestionStart) ? scoreAtQuestionStart : currentScore;
  const baselinePosition = Number.isFinite(positionAtQuestionStart) ? positionAtQuestionStart : currentPosition;
  const scoreDelta = currentScore - baselineScore;
  const revealScoreAnimationKey = `${activeLiveRoomCode}:reveal-score:${revealQuestionIndex}:${baselineScore}:${currentScore}`;
  if (playerRevealScoreAnimationKey !== revealScoreAnimationKey) {
    playerRevealScoreAnimationKey = revealScoreAnimationKey;
    animatePlayerNumberText(playerRevealScore, baselineScore, currentScore, 860, 260);
  }
  playerRevealPosition.textContent = formatPositionMovement(currentPosition, baselinePosition);
  const previousReactionOutcome = playerReactionStrip.dataset.outcome;
  renderPlayerRevealReaction(reactionOutcome, scoreDelta);
  if (previousReactionOutcome !== reactionOutcome) {
    restartCssAnimation(playerReactionStrip);
    restartCssAnimation(playerRevealCopy);
  }

  if (soundOutcome) {
    const answerKey = numericQuestion ? submittedAnswer?.value : choice;
    const soundKey = `${activeLiveRoomCode}:reveal:${revealQuestionIndex}:${soundOutcome}:${answerKey ?? 'none'}`;
    if (playerRevealSoundKey !== soundKey) {
      playerRevealSoundKey = soundKey;
      playerAudio.play(soundOutcome);
      if (reactionOutcome === 'correct') {
        playHaptic([28, 45, 28]);
      } else if (reactionOutcome === 'wrong') {
        playHaptic(90);
      } else if (reactionOutcome === 'missed') {
        playHaptic(45);
      }
    }
  }
}

function scoreBreakdownRoundEntries(breakdown) {
  const roundNumber = (key) => Number(key.startsWith('round-') ? key.slice(6) : key);
  return Object.keys(breakdown?.rounds || {})
    .sort((a, b) => {
      if (a === 'specialist') return -1;
      if (b === 'specialist') return 1;
      return roundNumber(a) - roundNumber(b);
    })
    .map((key) => {
      const roundNumber = key.startsWith('round-') ? key.slice(6) : key;
      const typeCopy = key === 'specialist' ? '' : roundTypeCopy(Number(roundNumber)).replace(' · ', ' ');
      return {
        label: key === 'specialist' ? 'Specialist' : `R${roundNumber}${typeCopy}`,
        points: Number(breakdown.rounds[key]) || 0,
      };
    });
}

function scoreBreakdownQuestionEntries(breakdown) {
  return Object.keys(breakdown?.questions || {})
    .sort((a, b) => Number(a) - Number(b))
    .map((key) => {
      const questionIndex = Number(key);
      const location = questionLocation(questionIndex);
      return {
        label: location?.mode === 'specialist'
          ? `S${location.specialistStepIndex + 1}`
          : `Q${(location?.standardIndex ?? questionIndex) + 1}`,
        points: Number(breakdown.questions[key]) || 0,
      };
    });
}

function appendScoreBreakdownChips(target, entries) {
  entries.forEach((entry) => {
    const chip = document.createElement('span');
    chip.className = 'score-breakdown-chip';
    chip.textContent = `${entry.label} ${entry.points.toLocaleString()}`;
    target.append(chip);
  });
}

function appendScoreBreakdownGroup(target, label, entries) {
  if (entries.length === 0) {
    return;
  }
  const group = document.createElement('div');
  group.className = 'score-breakdown-group';
  const caption = document.createElement('span');
  caption.className = 'score-breakdown-caption';
  caption.textContent = label;
  const chips = document.createElement('div');
  chips.className = 'score-breakdown-chips';
  appendScoreBreakdownChips(chips, entries);
  group.append(caption, chips);
  target.append(group);
}

function renderPlayerScoreBreakdown() {
  const breakdown = liveScores?.[currentPlayerUser?.uid]?.breakdown;
  const roundEntries = scoreBreakdownRoundEntries(breakdown);
  const questionEntries = scoreBreakdownQuestionEntries(breakdown);
  playerScoreBreakdown.innerHTML = '';
  appendScoreBreakdownGroup(playerScoreBreakdown, 'By round', roundEntries);
  appendScoreBreakdownGroup(playerScoreBreakdown, 'By question', questionEntries);
  playerScoreBreakdown.hidden = roundEntries.length === 0 && questionEntries.length === 0;
}

function renderPlayerFinished() {
  const total = ownScore();
  const position = ownScorePosition();
  const totals = Object.values(liveScores || {}).map((score) => Number(score?.total) || 0);
  const topScore = totals.length > 0 ? Math.max(...totals) : 0;
  const winnerCount = totals.filter((score) => score === topScore).length;
  const isWinner = totals.length > 0 && total === topScore;
  const isJointWinner = isWinner && winnerCount > 1;
  playerFinishedTitle.textContent = isWinner
    ? isJointWinner ? 'You are a joint winner!' : 'You win Quiz-Time!'
    : 'Game finished.';
  playerFinalRank.textContent = isWinner
    ? isJointWinner ? 'Joint champion' : 'Champion'
    : `Finished ${ordinal(position)}`;
  const finalScoreAnimationKey = `${activeLiveRoomCode}:final-score:${total}`;
  if (playerFinalScoreAnimationKey !== finalScoreAnimationKey) {
    playerFinalScoreAnimationKey = finalScoreAnimationKey;
    animatePlayerNumberText(playerFinalScore, 0, total, 1100, 360, ' points');
  }
  playerFinalSpotlight.classList.toggle('is-winner', isWinner);
  playerFinalBuzz.src = buzzImageFor(isWinner ? 'assets/host/buzz-correct.webp' : 'assets/host/buzz-idle.webp');
  playerFinishedCopy.textContent = isWinner
    ? isJointWinner
      ? `You shared first place on ${total.toLocaleString()} points.`
      : `You finished first with ${total.toLocaleString()} points.`
    : `You finished ${ordinal(position)} with ${total.toLocaleString()} points.`;
  playerFinishedCopy.classList.toggle('result-card--correct', isWinner);
  renderPlayerScoreBreakdown();
  return { isWinner, isJointWinner };
}

function renderLivePlayerState() {
  if (!activeLiveRoomCode || !liveMeta) {
    return;
  }

  const state = liveMeta.state || 'lobby';
  if (state === 'specialist-select') {
    renderedQuestionIndex = null;
    setPlayerRoundType('specialist');
    const selectionKey = `${activeLiveRoomCode}:specialist-select`;
    if (playerSelectionSoundKey !== selectionKey) {
      playerSelectionSoundKey = selectionKey;
      playerAudio.startMusic();
      playerAudio.play('start');
    }
    renderSpecialistSelection();
    showPlayerState('specialist-select');
    return;
  }

  if (state === 'wager-select') {
    renderedQuestionIndex = null;
    setPlayerRoundType('wager');
    renderPlayerWagerSelection();
    showPlayerState('wager-select');
    const soundKey = `${activeLiveRoomCode}:wager-select:${currentQuestionIndex()}`;
    if (playerWagerSoundKey !== soundKey) {
      playerWagerSoundKey = soundKey;
      playerAudio.startMusic();
      playerAudio.play('question');
    }
    return;
  }

  if (state === 'round-intro') {
    renderedQuestionIndex = null;
    renderPlayerRoundIntro();
    showPlayerState('round-intro');
    return;
  }

  if (state === 'question') {
    const questionIndex = currentQuestionIndex();
    const question = currentQuestionSource();
    if (!question || question.index !== questionIndex) {
      waitingCopy.textContent = specialistQuestionMode() && !ownSpecialistSubject()
        ? 'No specialist subject is selected for this device. Ask the host to restart the room if you need to choose.'
        : 'The next question is loading…';
      showPlayerState('waiting');
      return;
    }

    if (renderedQuestionIndex !== questionIndex) {
      renderedQuestionIndex = questionIndex;
      numberInputQuestionIndex = null;
      scoreAtQuestionStart = ownScore();
      positionAtQuestionStart = ownScorePosition();
      showAnswerError('');
    }

    if (submittedQuestionIndex !== questionIndex && storedAnswer(activeLiveRoomCode, questionIndex) !== null) {
      submittedQuestionIndex = questionIndex;
    }
    restoreSubmittedAnswer(questionIndex);

    renderPlayerQuestion();
    showPlayerState('question');
    const soundKey = `${activeLiveRoomCode}:question:${questionIndex}`;
    if (playerQuestionSoundKey !== soundKey) {
      playerQuestionSoundKey = soundKey;
      playerAudio.startMusic();
      playerAudio.play('question');
    }
    renderPlayerCountdown();
  } else if (state === 'reveal') {
    const reveal = currentRevealSource();
    restoreSubmittedAnswer(Number.isInteger(reveal?.questionIndex) ? reveal.questionIndex : currentQuestionIndex());
    renderPlayerReveal();
    showPlayerState('reveal');
  } else if (state === 'finished') {
    setPlayerRoundType('standard');
    const finishedResult = renderPlayerFinished();
    showPlayerState('finished');
    const finishedKey = `${activeLiveRoomCode}:finished`;
    if (playerFinishedSoundKey !== finishedKey) {
      playerFinishedSoundKey = finishedKey;
      playerAudio.play('finish');
      playHaptic(finishedResult.isWinner ? [35, 55, 35, 55, 90] : 35);
    }
  } else {
    renderedQuestionIndex = null;
    setPlayerRoundType('standard');
    updateLobbyWaitingCopy();
    showPlayerState('waiting');
  }
}

async function submitLiveAnswer(choice, choiceLabel) {
  if (!playerFirebase || !currentPlayerUser || !activeLiveRoomCode || answerWriteInProgress) {
    return;
  }

  const questionIndex = currentQuestionIndex();
  if (currentSubmittedChoice(questionIndex) === choice) {
    return;
  }

  const endsAt = liveMeta?.questionEndsAt;
  if (Number.isFinite(endsAt) && endsAt <= serverNow()) {
    showAnswerError('Time has expired for this question. Wait for the next one.');
    return;
  }

  const { firebaseDatabase, ref, serverTimestamp, update } = playerFirebase;
  answerWriteInProgress = true;
  answerButtons.forEach((answer) => {
    answer.disabled = true;
  });
  showAnswerError('');

  try {
    await update(ref(firebaseDatabase, `sessions/${activeLiveRoomCode}/answers/${questionIndex}/${currentPlayerUser.uid}`), {
      choice,
      submittedAt: serverTimestamp(),
    });
    submittedQuestionIndex = questionIndex;
    rememberAnswerChoice(activeLiveRoomCode, questionIndex, choice);
    playerAudio.play('submit');
    playHaptic(20);
    flashPhoneLockIn();
    submittedChoiceTitle.textContent = `You chose ${choiceLabel}.`;
  } catch (error) {
    showAnswerError('Your answer was not accepted. Time may have expired.');
  } finally {
    answerWriteInProgress = false;
    renderPlayerQuestion();
  }
}

function normalizedNumberAnswer(rawValue, question) {
  if (rawValue === '' || rawValue === null || rawValue === undefined) {
    return null;
  }
  const value = Number(rawValue);
  if (!Number.isFinite(value)) {
    return null;
  }
  const decimalPlaces = Number.isInteger(question?.decimalPlaces) ? question.decimalPlaces : 0;
  return Number(value.toFixed(decimalPlaces));
}

async function submitLiveNumberAnswer() {
  if (!playerFirebase || !currentPlayerUser || !activeLiveRoomCode || answerWriteInProgress) {
    return;
  }

  const question = currentQuestionSource();
  if (!isClosestNumberQuestion(question)) {
    return;
  }

  const questionIndex = currentQuestionIndex();
  const value = normalizedNumberAnswer(numberAnswerInput.value, question);
  if (value === null) {
    showAnswerError('Enter a number before submitting.');
    return;
  }
  if ((Number.isFinite(question.minValue) && value < question.minValue) || (Number.isFinite(question.maxValue) && value > question.maxValue)) {
    showAnswerError(numericRangeCopy(question));
    return;
  }

  const existing = currentSubmittedAnswer(questionIndex);
  if (Number.isFinite(Number(existing?.value)) && Number(existing.value) === value) {
    numberAnswerInput.value = String(value);
    return;
  }

  const endsAt = liveMeta?.questionEndsAt;
  if (Number.isFinite(endsAt) && endsAt <= serverNow()) {
    showAnswerError('Time has expired for this question. Wait for the next one.');
    return;
  }

  const { firebaseDatabase, ref, serverTimestamp, update } = playerFirebase;
  answerWriteInProgress = true;
  numberAnswerInput.disabled = true;
  numberSubmitButton.disabled = true;
  numberDecrementButton.disabled = true;
  numberIncrementButton.disabled = true;
  showAnswerError('');

  try {
    await update(ref(firebaseDatabase, `sessions/${activeLiveRoomCode}/answers/${questionIndex}/${currentPlayerUser.uid}`), {
      value,
      submittedAt: serverTimestamp(),
    });
    submittedQuestionIndex = questionIndex;
    rememberAnswer(activeLiveRoomCode, questionIndex, { ...(currentSubmittedAnswer(questionIndex) || {}), value });
    numberAnswerInput.value = String(value);
    playerAudio.play('submit');
    playHaptic(20);
    flashPhoneLockIn();
  } catch (error) {
    showAnswerError('Your answer was not accepted. Time may have expired.');
  } finally {
    answerWriteInProgress = false;
    renderPlayerQuestion();
  }
}

function stepNumberAnswer(direction) {
  const question = currentQuestionSource();
  if (!isClosestNumberQuestion(question) || numberAnswerInput.disabled) {
    return;
  }
  const step = numericInputStep(question);
  const currentValue = Number.isFinite(Number(numberAnswerInput.value)) && numberAnswerInput.value !== ''
    ? Number(numberAnswerInput.value)
    : Number.isFinite(question.minValue) && question.minValue > 0
      ? question.minValue
      : 0;
  const stepped = clampNumberValue(currentValue + (direction * step), question);
  const decimalPlaces = Number.isInteger(question.decimalPlaces) ? question.decimalPlaces : 0;
  numberAnswerInput.value = String(Number(stepped.toFixed(decimalPlaces)));
}

function clearStoredRoomIf(roomCode) {
  if (localStorage.getItem('quiz-time-player-room') === roomCode) {
    localStorage.removeItem('quiz-time-player-room');
  }
}

function watchPlayerRoom(roomCode) {
  if (!playerFirebase) {
    return;
  }
  const { firebaseDatabase, onValue, ref } = playerFirebase;

  activeLiveRoomCode = roomCode;
  roomCleared = false;
  liveMeta = null;
  livePlayers = {};
  liveSpecialistSubjects = {};
  liveSpecialistPublicQuestions = {};
  liveSpecialistReveal = {};
  livePublicQuestion = null;
  liveReveal = null;
  liveScores = {};
  renderedQuestionIndex = null;
  playerQuestionSoundKey = '';
  playerRoundIntroSoundKey = '';
  playerSelectionSoundKey = '';
  playerFinishedSoundKey = '';
  playerRevealSoundKey = '';
  playerRevealScoreAnimationKey = '';
  playerFinalScoreAnimationKey = '';
  playerCountdownSoundKey = '';
  playerCountdownSecond = null;
  numberInputQuestionIndex = null;
  wagerInputQuestionIndex = null;
  playerWagerSoundKey = '';
  answerRestoreKey = '';
  answerRestoreToken += 1;

  if (unsubscribeLobbyPlayers) {
    unsubscribeLobbyPlayers();
  }
  if (unsubscribeRoomMeta) {
    unsubscribeRoomMeta();
  }
  if (unsubscribePublicQuestion) {
    unsubscribePublicQuestion();
  }
  if (unsubscribeSpecialistSubjects) {
    unsubscribeSpecialistSubjects();
  }
  if (unsubscribeSpecialistPublicQuestions) {
    unsubscribeSpecialistPublicQuestions();
  }
  if (unsubscribeSpecialistReveal) {
    unsubscribeSpecialistReveal();
  }
  if (unsubscribeReveal) {
    unsubscribeReveal();
  }
  if (unsubscribeScores) {
    unsubscribeScores();
  }

  unsubscribeLobbyPlayers = onValue(
    ref(firebaseDatabase, `sessions/${roomCode}/players`),
    (snapshot) => {
      const players = snapshot.val() || {};
      livePlayers = players;
      livePlayerCount = Object.values(players).filter((player) => player && player.connected !== false).length;
      if (!liveMeta || (liveMeta.state || 'lobby') === 'lobby') {
        updateLobbyWaitingCopy();
      } else if (['specialist-select', 'wager-select', 'question', 'reveal'].includes(liveMeta.state)) {
        renderLivePlayerState();
      }
    },
    () => {
      waitingCopy.textContent = 'The lobby connection was interrupted. Your answer controller will reconnect when the network returns.';
      showPlayerState('waiting');
    },
  );

  unsubscribeRoomMeta = onValue(
    ref(firebaseDatabase, `sessions/${roomCode}/meta`),
    (snapshot) => {
      if (!snapshot.exists()) {
        liveMeta = null;
        applyDisplayTheme(document, 'standard');
        waitingBuzzMini.src = 'assets/host/buzz-listen.webp';
        roomCleared = true;
        clearStoredRoomIf(roomCode);
        waitingCopy.textContent = 'The host has cleared this room. Use Join different room when a new code is ready.';
        showPlayerState('waiting');
        return;
      }
      liveMeta = snapshot.val() || {};
      applyDisplayTheme(document, displayThemeFromMeta(liveMeta));
      waitingBuzzMini.src = buzzImageFor('assets/host/buzz-listen.webp');
      renderLivePlayerState();
    },
    () => {
      waitingCopy.textContent = 'The game-state connection was interrupted. Waiting to reconnect…';
      showPlayerState('waiting');
    },
  );

  unsubscribePublicQuestion = onValue(
    ref(firebaseDatabase, `sessions/${roomCode}/publicQuestion`),
    (snapshot) => {
      livePublicQuestion = snapshot.val() || null;
      renderLivePlayerState();
    },
    () => {
      livePublicQuestion = null;
    },
  );

  unsubscribeSpecialistSubjects = onValue(
    ref(firebaseDatabase, `sessions/${roomCode}/specialistSubjects`),
    (snapshot) => {
      liveSpecialistSubjects = snapshot.val() || {};
      renderLivePlayerState();
    },
    () => {
      liveSpecialistSubjects = {};
    },
  );

  unsubscribeSpecialistPublicQuestions = onValue(
    ref(firebaseDatabase, `sessions/${roomCode}/specialistPublicQuestions`),
    (snapshot) => {
      liveSpecialistPublicQuestions = snapshot.val() || {};
      renderLivePlayerState();
    },
    () => {
      liveSpecialistPublicQuestions = {};
    },
  );

  unsubscribeSpecialistReveal = onValue(
    ref(firebaseDatabase, `sessions/${roomCode}/specialistReveal`),
    (snapshot) => {
      liveSpecialistReveal = snapshot.val() || {};
      renderLivePlayerState();
    },
    () => {
      liveSpecialistReveal = {};
    },
  );

  unsubscribeReveal = onValue(
    ref(firebaseDatabase, `sessions/${roomCode}/reveal`),
    (snapshot) => {
      liveReveal = snapshot.val() || null;
      renderLivePlayerState();
    },
    () => {
      liveReveal = null;
    },
  );

  unsubscribeScores = onValue(
    ref(firebaseDatabase, `sessions/${roomCode}/scores`),
    (snapshot) => {
      liveScores = snapshot.val() || {};
      renderLivePlayerState();
    },
    () => {
      liveScores = {};
    },
  );
}

async function joinLiveRoom(roomCode, nickname, { autoRejoin = false, avatarId = selectedAvatarId, avatarColor = selectedAvatarColor } = {}) {
  if (!playerFirebase) {
    showJoinError('Firebase is still loading. Wait a moment and try again.');
    return;
  }
  if (!currentPlayerUser) {
    showJoinError('Anonymous sign-in is still starting. Wait a moment and try again.');
    return;
  }

  const {
    firebaseDatabase,
    get,
    onDisconnect,
    ref,
    serverTimestamp,
    set,
  } = playerFirebase;

  joinGameButton.disabled = true;
  joinGameButton.textContent = 'Joining…';
  showJoinError('');

  try {
    const metaSnapshot = await get(ref(firebaseDatabase, `sessions/${roomCode}/meta`));
    if (!metaSnapshot.exists()) {
      showJoinError('No live room exists for that code. Check the TV and try again.');
      clearStoredRoomIf(roomCode);
      return;
    }

    const playersSnapshot = await get(ref(firebaseDatabase, `sessions/${roomCode}/players`));
    const players = playersSnapshot.val() || {};
    const existingPlayer = players[currentPlayerUser.uid];
    const meta = metaSnapshot.val() || {};
    const maxPlayers = Number.isInteger(meta.maxPlayers) ? meta.maxPlayers : 7;

    if (autoRejoin && meta.state === 'finished') {
      clearStoredRoomIf(roomCode);
      return;
    }

    if (meta.state !== 'lobby' && !existingPlayer) {
      showJoinError('That room has already started. Ask the host to create a new lobby.');
      clearStoredRoomIf(roomCode);
      return;
    }

    if (!existingPlayer && countJoinedPlayers(players) >= maxPlayers) {
      showJoinError('That room is full. Only seven players can join.');
      clearStoredRoomIf(roomCode);
      return;
    }

    const avatar = activeAvatar(autoRejoin && existingPlayer?.avatarId ? existingPlayer.avatarId : avatarId);
    const color = normalizeAvatarColor(autoRejoin && existingPlayer?.avatarColor ? existingPlayer.avatarColor : avatarColor);
    const playerRef = ref(firebaseDatabase, `sessions/${roomCode}/players/${currentPlayerUser.uid}`);
    await set(playerRef, {
      name: nickname.slice(0, 24),
      joinedAt: existingPlayer?.joinedAt || serverTimestamp(),
      connected: true,
      avatarId: avatar.id,
      avatarColor: color,
      ...(existingPlayer?.specialistSubject ? { specialistSubject: existingPlayer.specialistSubject } : {}),
    });
    await onDisconnect(playerRef).update({ connected: false });

    enterLiveRoom(roomCode, nickname, avatar.id, color);
    watchPlayerRoom(roomCode);
  } catch (error) {
    showJoinError(friendlyPlayerDatabaseError(error));
  } finally {
    joinGameButton.disabled = false;
    joinGameButton.textContent = 'Join game';
  }
}

async function initialisePlayerFirebase() {
  updatePlayerNetworkDiagnostic();
  window.addEventListener('online', updatePlayerNetworkDiagnostic);
  window.addEventListener('offline', updatePlayerNetworkDiagnostic);
  setPlayerDiagnostic(playerAuthDiagnostic, 'Loading Firebase', 'warning');

  let firebase;
  try {
    firebase = await import('./firebase-client.js');
  } catch (error) {
    setPlayerDiagnostic(playerAuthDiagnostic, 'Firebase SDK unavailable', 'error');
    setPlayerDiagnostic(playerDatabaseDiagnostic, 'Unavailable', 'error');
    return;
  }

  const {
    firebaseAuth,
    firebaseDatabase,
    get,
    onAuthStateChanged,
    onDisconnect,
    onValue,
    ref,
    serverTimestamp,
    set,
    signInAnonymously,
    update,
  } = firebase;

  playerFirebase = {
    firebaseDatabase,
    get,
    onDisconnect,
    onValue,
    ref,
    serverTimestamp,
    set,
    update,
  };

  onAuthStateChanged(firebaseAuth, (user) => {
    currentPlayerUser = user;
    if (user) {
      setPlayerDiagnostic(playerAuthDiagnostic, user.isAnonymous ? 'Signed in anonymously' : 'Signed in', 'good');
      setPlayerDiagnostic(playerUidDiagnostic, shortPlayerUid(user.uid), 'good');
      if (!autoRejoinAttempted && !demoPreviewMode) {
        autoRejoinAttempted = true;
        const storedRoom = localStorage.getItem('quiz-time-player-room');
        const storedName = localStorage.getItem('quiz-time-player-name');
        if (storedRoom && storedName) {
          void joinLiveRoom(storedRoom, storedName, {
            autoRejoin: true,
            avatarId: localStorage.getItem('quiz-time-player-avatar') || DEFAULT_AVATAR_ID,
            avatarColor: localStorage.getItem('quiz-time-player-avatar-color') || undefined,
          });
        }
      }
    } else {
      setPlayerDiagnostic(playerAuthDiagnostic, 'Signing in anonymously', 'warning');
      setPlayerDiagnostic(playerUidDiagnostic, 'None');
    }
  });

  onValue(
    ref(firebaseDatabase, '.info/connected'),
    (snapshot) => {
      const connected = snapshot.val() === true;
      setPlayerDiagnostic(playerDatabaseDiagnostic, connected ? 'Connected' : 'Disconnected', connected ? 'good' : 'warning');
    },
    (error) => {
      setPlayerDiagnostic(playerDatabaseDiagnostic, error.message, 'error');
    },
  );

  onValue(ref(firebaseDatabase, '.info/serverTimeOffset'), (snapshot) => {
    serverTimeOffset = Number(snapshot.val()) || 0;
  });

  window.setInterval(renderPlayerCountdown, 250);

  try {
    await signInAnonymously(firebaseAuth);
  } catch (error) {
    setPlayerDiagnostic(playerAuthDiagnostic, 'Sign-in failed', 'error');
    joinError.textContent = friendlyPlayerAuthError(error);
    joinError.hidden = false;
  }
}

if (demoPreviewMode) {
  enterDemoPreview();
}

initialisePlayerFirebase();
