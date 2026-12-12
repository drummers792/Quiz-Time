import { createQuizAudio } from './quiz-audio.js';
import { arrayLikeToArray, optionImage, optionText } from './question-pack.js';

const joinCard = document.querySelector('#join-card');
const gameCard = document.querySelector('#game-card');
const joinForm = document.querySelector('#player-join-form');
const roomInput = document.querySelector('#room-code');
const nicknameInput = document.querySelector('#nickname');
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
const answerError = document.querySelector('#answer-error');
const answerChangeNote = document.querySelector('#answer-change-note');
const submittedScore = document.querySelector('#submitted-score');
const submittedPosition = document.querySelector('#submitted-position');
const playerRevealTitle = document.querySelector('#player-reveal-title');
const playerRevealQuestion = document.querySelector('#player-reveal-question');
const playerRevealCopy = document.querySelector('#player-reveal-copy');
const playerRevealImageFrame = document.querySelector('#player-reveal-image-frame');
const playerRevealImage = document.querySelector('#player-reveal-image');
const playerRevealImageCredit = document.querySelector('#player-reveal-image-credit');
const playerAnswerDistribution = document.querySelector('#player-answer-distribution');
const playerRevealScore = document.querySelector('#player-reveal-score');
const playerRevealPosition = document.querySelector('#player-reveal-position');
const playerFinishedCopy = document.querySelector('#player-finished-copy');
const leaveRoomButton = document.querySelector('#leave-room-button');
const soundToggle = document.querySelector('#sound-toggle');

const playerAudio = createQuizAudio({ musicVolume: 0.09, effectVolume: 0.58, voiceVolume: 0.9 });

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

renderSoundToggle();

function normaliseRoomCode(value) {
  return value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
}

function showPlayerState(state) {
  if (state === 'question') {
    answerButtons.forEach((answer) => {
      answer.disabled = false;
    });
  }

  statePanels.forEach((panel) => {
    panel.hidden = panel.dataset.playerStatePanel !== state;
  });

  stateButtons.forEach((button) => {
    button.setAttribute('aria-pressed', String(button.dataset.playerStateButton === state));
  });
}

function enterLiveRoom(roomCode, nickname) {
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
let specialistSelectionInProgress = false;
let playerQuestionSoundKey = '';
let playerSelectionSoundKey = '';
let playerFinishedSoundKey = '';
let playerRevealSoundKey = '';
let playerCountdownSoundKey = '';
let playerCountdownSecond = null;
const demoPreviewMode = new URLSearchParams(window.location.search).get('demo') === '1';

function showJoinError(message) {
  joinError.textContent = message;
  joinError.hidden = !message;
}

function showAnswerError(message) {
  answerError.textContent = message;
  answerError.hidden = !message;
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
    imageElement.removeAttribute('src');
    imageElement.alt = '';
    creditElement.textContent = '';
    return;
  }
  imageElement.src = image.url;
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

function renderAnswerDistribution(distribution, correctIndex) {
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
  counts.slice(0, 4).forEach((countValue, index) => {
    const count = Number(countValue) || 0;
    const percent = total > 0 ? Math.round((count / total) * 100) : 0;
    const row = document.createElement('div');
    row.className = 'distribution-row';
    row.classList.toggle('is-correct', index === correctIndex);
    row.setAttribute('aria-label', `${answerLetter(index)}: ${count} answers, ${percent} percent`);
    const letter = document.createElement('span');
    letter.textContent = answerLetter(index);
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

function currentQuestionIndex() {
  return Number.isInteger(liveMeta?.questionIndex) ? liveMeta.questionIndex : 0;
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

function storedAnswerChoice(roomCode, questionIndex) {
  const raw = localStorage.getItem(answerStorageKey(roomCode, questionIndex));
  const choice = Number(raw);
  return raw !== null && Number.isInteger(choice) ? choice : null;
}

function rememberAnswerChoice(roomCode, questionIndex, choice) {
  localStorage.setItem(answerStorageKey(roomCode, questionIndex), String(choice));
}

function currentSubmittedChoice(questionIndex = currentQuestionIndex()) {
  return storedAnswerChoice(activeLiveRoomCode, questionIndex);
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
  if (submittedQuestionIndex === questionIndex || storedAnswerChoice(activeLiveRoomCode, questionIndex) !== null) {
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
      const choice = snapshot.val()?.choice;
      if (!Number.isInteger(choice)) {
        return;
      }
      rememberAnswerChoice(activeLiveRoomCode, questionIndex, choice);
      submittedQuestionIndex = questionIndex;
      renderLivePlayerState();
    })
    .catch(() => {
      if (answerRestoreKey === restoreKey) {
        answerRestoreKey = '';
      }
    });
}

function renderPlayerCountdown() {
  if (!activeLiveRoomCode || liveMeta?.state !== 'question') {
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
  playerTimer.setAttribute('aria-label', `${remaining} seconds remaining`);

  answerButtons.forEach((answer) => {
    answer.disabled = remaining <= 0 || answerWriteInProgress;
  });

  if (playerCountdownSecond !== remaining) {
    if (remaining > 0 && remaining <= 5) {
      playerAudio.play('tick');
    } else if (remaining === 0 && playerCountdownSecond !== null) {
      playerAudio.play('timeup');
    }
    playerCountdownSecond = remaining;
  }
}

function renderPlayerQuestion() {
  const questionIndex = currentQuestionIndex();
  const question = currentQuestionSource();
  const options = orderedOptionValues(question?.options);
  const choice = currentSubmittedChoice(questionIndex);
  const round = Number.isInteger(question?.round) ? question.round : 1;
  playerQuestionLabel.textContent = specialistQuestionMode()
    ? `Specialist round · Question ${questionIndex + 1}`
    : `Round ${round} · Question ${questionIndex + 1}`;
  playerQuestionText.textContent = question?.text || 'Waiting for the question to load…';
  renderImageFrame(playerQuestionImageFrame, playerQuestionImage, playerQuestionImageCredit, question?.image);
  playerOptionLabels.forEach((label) => {
    const optionIndex = Number(label.dataset.playerOption);
    renderOptionWithImage(label, playerOptionImages[optionIndex], options[optionIndex]);
  });
  answerButtons.forEach((button) => {
    button.classList.toggle('is-selected', Number(button.dataset.choice) === choice);
  });
  answerChangeNote.textContent = Number.isInteger(choice)
    ? `Answer recorded: ${choiceText(choice)}. Tap another answer to change it before time runs out.`
    : 'Tap an answer. You can change it until the timer runs out.';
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

function renderPlayerReveal() {
  const reveal = currentRevealSource();
  const revealQuestionIndex = Number.isInteger(reveal?.questionIndex)
    ? reveal.questionIndex
    : currentQuestionIndex();
  const correctIndex = Number.isInteger(reveal?.correctIndex) ? reveal.correctIndex : null;
  const choice = currentSubmittedChoice(revealQuestionIndex);
  const correctText = Number.isInteger(correctIndex) ? choiceText(correctIndex, reveal) : 'the correct answer';
  const correctLabel = Number.isInteger(correctIndex) ? `${answerLetter(correctIndex)} — ${correctText}` : correctText;
  const lastAwarded = Number(liveScores?.[currentPlayerUser?.uid]?.lastAwarded) || 0;
  playerRevealQuestion.textContent = reveal?.text || 'Question text unavailable';
  renderImageFrame(playerRevealImageFrame, playerRevealImage, playerRevealImageCredit, reveal?.image);
  renderAnswerDistribution(reveal?.distribution, correctIndex);

  if (!Number.isInteger(correctIndex)) {
    playerRevealTitle.textContent = 'Revealing the answer…';
    playerRevealCopy.textContent = 'The correct answer is loading.';
  } else if (!Number.isInteger(choice)) {
    playerRevealTitle.textContent = 'No answer submitted.';
    playerRevealCopy.textContent = `${correctLabel} was the correct answer.`;
  } else if (choice === correctIndex) {
    playerRevealTitle.textContent = 'Correct. Well played.';
    playerRevealCopy.textContent = `${correctLabel} was the correct answer. You gained ${lastAwarded.toLocaleString()} points.`;
  } else {
    playerRevealTitle.textContent = 'Not this time.';
    playerRevealCopy.textContent = `You chose ${choiceText(choice, reveal)}. ${correctLabel} was the correct answer.`;
  }

  playerRevealScore.textContent = ownScore().toLocaleString();
  playerRevealPosition.textContent = ordinal(ownScorePosition());

  if (Number.isInteger(correctIndex)) {
    const soundKey = `${activeLiveRoomCode}:reveal:${revealQuestionIndex}:${correctIndex}:${choice ?? 'none'}`;
    if (playerRevealSoundKey !== soundKey) {
      playerRevealSoundKey = soundKey;
      if (!Number.isInteger(choice)) {
        playerAudio.play('reveal');
      } else {
        playerAudio.play(choice === correctIndex ? 'correct' : 'wrong');
      }
    }
  }
}

function renderPlayerFinished() {
  const total = ownScore();
  const position = ownScorePosition();
  playerFinishedCopy.textContent = `You finished ${ordinal(position)} with ${total.toLocaleString()} points.`;
}

function renderLivePlayerState() {
  if (!activeLiveRoomCode || !liveMeta) {
    return;
  }

  const state = liveMeta.state || 'lobby';
  if (state === 'specialist-select') {
    renderedQuestionIndex = null;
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
      showAnswerError('');
    }

    if (submittedQuestionIndex !== questionIndex && storedAnswerChoice(activeLiveRoomCode, questionIndex) !== null) {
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
    renderPlayerFinished();
    showPlayerState('finished');
    const finishedKey = `${activeLiveRoomCode}:finished`;
    if (playerFinishedSoundKey !== finishedKey) {
      playerFinishedSoundKey = finishedKey;
      playerAudio.play('finish');
    }
  } else {
    renderedQuestionIndex = null;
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

  const { firebaseDatabase, ref, serverTimestamp, set } = playerFirebase;
  answerWriteInProgress = true;
  answerButtons.forEach((answer) => {
    answer.disabled = true;
  });
  showAnswerError('');

  try {
    await set(ref(firebaseDatabase, `sessions/${activeLiveRoomCode}/answers/${questionIndex}/${currentPlayerUser.uid}`), {
      choice,
      submittedAt: serverTimestamp(),
    });
    submittedQuestionIndex = questionIndex;
    rememberAnswerChoice(activeLiveRoomCode, questionIndex, choice);
    playerAudio.play('submit');
    submittedChoiceTitle.textContent = `You chose ${choiceLabel}.`;
  } catch (error) {
    showAnswerError('Your answer was not accepted. Time may have expired.');
  } finally {
    answerWriteInProgress = false;
    renderPlayerQuestion();
  }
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
  playerSelectionSoundKey = '';
  playerFinishedSoundKey = '';
  playerRevealSoundKey = '';
  playerCountdownSoundKey = '';
  playerCountdownSecond = null;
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
      } else if (['specialist-select', 'question', 'reveal'].includes(liveMeta.state)) {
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
        roomCleared = true;
        clearStoredRoomIf(roomCode);
        waitingCopy.textContent = 'The host has cleared this room. Use Join different room when a new code is ready.';
        showPlayerState('waiting');
        return;
      }
      liveMeta = snapshot.val() || {};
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

async function joinLiveRoom(roomCode, nickname, { autoRejoin = false } = {}) {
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

    const playerRef = ref(firebaseDatabase, `sessions/${roomCode}/players/${currentPlayerUser.uid}`);
    await set(playerRef, {
      name: nickname.slice(0, 24),
      joinedAt: existingPlayer?.joinedAt || serverTimestamp(),
      connected: true,
      ...(existingPlayer?.specialistSubject ? { specialistSubject: existingPlayer.specialistSubject } : {}),
    });
    await onDisconnect(playerRef).update({ connected: false });

    enterLiveRoom(roomCode, nickname);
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
          void joinLiveRoom(storedRoom, storedName, { autoRejoin: true });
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
