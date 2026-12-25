import {
  arrayLikeToArray,
  combinedSpecialistPack,
  isClosestNumberQuestion,
  isSingleSubjectSpecialistPack,
  isSpecialistNamedPack,
  isTrueFalseQuestion,
  optionImage,
  optionText,
  publicOptionFor,
  publicQuestionFor,
  questionEntries,
  questionType,
  questionIdFor,
  specialistQuestionCount,
  specialistSubjectEntries,
  validateQuestionPack,
} from './question-pack.js';
import {
  buildRoundTimeline,
  normalizeRoundType,
  questionLocationFor,
  roundEntryForStandardIndex,
  timelineQuestionCount,
} from './round-timeline.js';
import { createQuizAudio } from './quiz-audio.js';
import { createAvatarImage } from './avatars.js';
import {
  DISPLAY_THEMES,
  applyDisplayTheme,
  displayThemeFromMeta,
  displayThemePayload,
  normalizeDisplayTheme,
  readStoredDisplayTheme,
  storeDisplayTheme,
} from './theme-system.js';
import { normalizeWagerAmount, wagerCapForScore } from './wager.js';
import {
  HOST_COMMAND_LABELS,
  hostControlAvailability,
  isHostCommandType,
} from './host-control.js';

const AUTOMATION_QUESTION_GAP_MS = 2000;
const AUTOMATION_REVIEW_PAUSE_MS = 4000;
const AUTOMATION_FINAL_REVIEW_PAUSE_MS = 7000;
const ROUND_INTRO_MS = 4200;
const WAGER_SELECTION_SECONDS = 15;
const ALL_SPECIALIST_SOURCES_VALUE = 'all-specialist-sources';
const SESSION_INACTIVITY_RETENTION_MS = 24 * 60 * 60 * 1000;
const SESSION_INDEX_TOUCH_INTERVAL_MS = 5 * 60 * 1000;
const SESSION_CLEANUP_INTERVAL_MS = 15 * 60 * 1000;
const SESSION_CLEANUP_BATCH_SIZE = 12;

const panels = document.querySelectorAll('[data-state-panel]');
const stageCard = document.querySelector('.stage-card');
const studioTransition = document.querySelector('#studio-transition');
const buttons = document.querySelectorAll('[data-state-button]');
const presenter = document.querySelector('.host-presenter');
const poseImage = document.querySelector('#host-pose');
const RIGGED_HOST_ANIMATION = 'assets/host/rig/buzz-rigged-transparent.webp';
const QUESTION_HOST_ANIMATION = 'assets/host/rig/buzz-rigged-question.webp';
const reducedMotionQuery = window.matchMedia?.('(prefers-reduced-motion: reduce)');
const speech = document.querySelector('.host-speech');
const quipText = document.querySelector('#host-quip');

const moments = {
  idle: {
    pose: 'idle',
    quips: [
      'Welcome, brain athletes. Please remember: shouting at the screen is traditional, but ineffective.',
      'Seven seats, one crown, and absolutely no hiding behind the sofa.',
      'Remember: the correct answer is never automatically “the middle one”. Unless it is.',
    ],
  },
  question: {
    pose: 'question',
    quips: [
      'Eyes up, fingers ready, egos optional.',
      'Choose wisely. Or loudly. Loudly also works.',
      'This one separates the quiz legends from the enthusiastic guessers.',
    ],
  },
  listen: {
    pose: 'listen',
    quips: [
      'I can hear the sound of several brains buffering.',
      'One answer each. Buzz sees all, but judges only slightly.',
      'The clock is ticking. It does that professionally.',
    ],
  },
  correct: {
    pose: 'correct',
    quips: [
      'Correct! Somebody has been secretly revising.',
      'Absolutely right. The trophy cabinet trembles.',
      'A precision strike from the big brain department.',
    ],
  },
  mixed: {
    pose: 'correct',
    quips: [
      'Some of you nailed it. Others provided valuable entertainment.',
      'A mixed result: brilliance in places, interpretive guessing elsewhere.',
      'Points for some, character development for others.',
    ],
  },
  suspense: {
    pose: 'listen',
    quips: [
      'The answer matrix is thinking. Please enjoy this tension responsibly.',
      'Moment of truth. Drumroll optional, dignity even more so.',
      'Buzz is checking the official answer. No appeals before biscuits.',
    ],
  },
  empty: {
    pose: 'listen',
    quips: [
      'Nobody answered. A bold collective experiment in silence.',
      'No answers received. My circuits respect the minimalism.',
    ],
  },
  wrong: {
    pose: 'wrong',
    quips: [
      'A bold answer. Boldly wrong, but bold nonetheless.',
      'Incorrect, but delivered with tremendous confidence.',
      'That answer has been escorted from the building.',
    ],
  },
  finale: {
    pose: 'correct',
    quips: [
      'The scores are in, the legends are written, and the biscuits are well deserved.',
      'What a contest. My circuits are emotionally exhausted.',
      'Please applaud politely, wildly, or in interpretive dance form.',
    ],
  },
};

Object.values(moments).forEach(({ pose }) => {
  const image = new Image();
  image.src = `assets/host/buzz-${pose}.webp`;
});
if (!reducedMotionQuery?.matches) {
  const riggedHostImage = new Image();
  riggedHostImage.src = RIGGED_HOST_ANIMATION;
  const questionHostImage = new Image();
  questionHostImage.src = QUESTION_HOST_ANIMATION;
}
const themedBuzzAvailability = {};
Object.values(DISPLAY_THEMES).forEach((theme) => {
  if (!theme.buzzAsset) {
    return;
  }
  const probe = new Image();
  probe.onload = () => {
    themedBuzzAvailability[theme.id] = true;
    if (activeDisplayTheme === theme.id) {
      setPresenterImage(moments[activeMoment]?.pose || 'idle');
    }
  };
  probe.src = theme.buzzAsset;
});

const hostAudio = createQuizAudio({ musicVolume: 0.16, effectVolume: 0.75, voiceVolume: 0.95 });
const BUZZ_INTRODUCTIONS = {
  lobby: {
    audio: 'assets/audio/buzz-lobby-intro.mp3',
    text: 'Welcome to Quiz-Time! I’m Buzz, your fully charged quiz host. Players, grab your phones, scan the code, and get those answering fingers warmed up!',
  },
  specialistChoice: {
    audio: 'assets/audio/buzz-specialist-choice.mp3',
    text: 'The quiz is about to begin! First, choose your specialist subject. Pick a topic you can defend with honour, speed, and only moderate panic.',
  },
  specialistStart: {
    audio: 'assets/audio/buzz-specialist-start.mp3',
    text: 'Subjects are locked in! The specialist round starts now. Time to prove your niche knowledge is finally useful!',
  },
  standardStart: {
    audio: 'assets/audio/buzz-standard-start.mp3',
    text: 'The quiz is about to begin! Eyes down, fingers ready, and remember: confident guessing is still technically a strategy.',
  },
};
const BUZZ_COMMENTARY = {
  'clean-sweep': [
    ['A clean sweep! Every brain in the room fired at once.', 'assets/audio/buzz-commentary-clean-sweep-1.mp3'],
    ['Full marks across the room! Somebody check whether the questions are too easy.', 'assets/audio/buzz-commentary-clean-sweep-2.mp3'],
    ['Everyone got it! The room is synchronised and mildly terrifying.', 'assets/audio/buzz-commentary-clean-sweep-3.mp3'],
    ['A perfect sweep! Even the confident guessers can take a bow.', 'assets/audio/buzz-commentary-clean-sweep-4.mp3'],
  ],
  'no-correct': [
    ['No correct answers. That question has been reported to the quiz police.', 'assets/audio/buzz-commentary-no-correct-1.mp3'],
    ['Nobody cracked it. The question leaves with one point and no friends.', 'assets/audio/buzz-commentary-no-correct-2.mp3'],
    ['Zero correct answers. That one landed like a lead balloon in a vacuum.', 'assets/audio/buzz-commentary-no-correct-3.mp3'],
    ['No joy anywhere. The question board is currently winning by knockout.', 'assets/audio/buzz-commentary-no-correct-4.mp3'],
  ],
  'single-winner': [
    ['Only one correct answer! A lone lighthouse in a sea of confident nonsense.', 'assets/audio/buzz-commentary-single-winner-1.mp3'],
    ['One player got it. Everyone else has entered the character-building round.', 'assets/audio/buzz-commentary-single-winner-2.mp3'],
    ['Just one correct answer. Solitary brilliance surrounded by creative chaos.', 'assets/audio/buzz-commentary-single-winner-3.mp3'],
    ['One player stands alone with the points. Everyone else may now blame the question.', 'assets/audio/buzz-commentary-single-winner-4.mp3'],
  ],
  'streak': [
    ['That is a genuine hot streak. The rest of the room has officially been warned.', 'assets/audio/buzz-commentary-streak-1.mp3'],
    ['The streak continues! Somebody is turning correct answers into a habit.', 'assets/audio/buzz-commentary-streak-2.mp3'],
    ['That streak is still alive. The chasing pack needs a tactical miracle.', 'assets/audio/buzz-commentary-streak-3.mp3'],
    ['Another correct answer in the run. This is becoming less luck and more lifestyle.', 'assets/audio/buzz-commentary-streak-4.mp3'],
  ],
  'close-game': [
    ['The top of the leaderboard is extremely tight. One answer could flip everything.', 'assets/audio/buzz-commentary-close-game-1.mp3'],
    ['This is properly close now. Somebody in the room should probably stop breathing.', 'assets/audio/buzz-commentary-close-game-2.mp3'],
    ['The leaderboard is bunching up. The next answer may cause spontaneous shouting.', 'assets/audio/buzz-commentary-close-game-3.mp3'],
    ['It is tight at the top. One clever tap could rearrange the entire evening.', 'assets/audio/buzz-commentary-close-game-4.mp3'],
  ],
  'runaway-leader': [
    ['The leader is opening a gap. The chasing pack needs a big answer quickly.', 'assets/audio/buzz-commentary-runaway-leader-1.mp3'],
    ['There is daylight at the top, but quiz fortunes can turn very quickly.', 'assets/audio/buzz-commentary-runaway-leader-2.mp3'],
    ['The leader is pulling away. Everyone else needs points, quickly and preferably now.', 'assets/audio/buzz-commentary-runaway-leader-3.mp3'],
    ['That gap is growing. The chase is not over, but the pressure is definitely on.', 'assets/audio/buzz-commentary-runaway-leader-4.mp3'],
  ],
  'mixed': [
    ['A mixed result: brilliance in places, interpretive guessing elsewhere.', 'assets/audio/buzz-commentary-mixed-1.mp3'],
    ['Some of you nailed it. Others provided valuable entertainment.', 'assets/audio/buzz-commentary-mixed-2.mp3'],
    ['A split decision: some applause, some groans, all very entertaining.', 'assets/audio/buzz-commentary-mixed-3.mp3'],
    ['Half brilliance, half chaos. Exactly the balance Buzz is programmed to enjoy.', 'assets/audio/buzz-commentary-mixed-4.mp3'],
  ],
  'empty': [
    ['Nobody answered. A bold collective experiment in silence.', 'assets/audio/buzz-commentary-empty-1.mp3'],
    ['No answers received. My circuits respect the minimalism.', 'assets/audio/buzz-commentary-empty-2.mp3'],
    ['The room offered complete silence. Avant-garde, but not worth any points.', 'assets/audio/buzz-commentary-empty-3.mp3'],
    ['No answers at all. Somewhere, a countdown timer feels deeply unappreciated.', 'assets/audio/buzz-commentary-empty-4.mp3'],
  ],
  'finish-tie': [
    ['A tie at the top! Please applaud the champions, and perhaps commence arguing about a rematch.', 'assets/audio/buzz-commentary-finish-tie-1.mp3'],
    ['Level scores at the finish! Honour is shared, bragging rights are complicated.', 'assets/audio/buzz-commentary-finish-tie-2.mp3'],
    ['Dead level at the top! The only fair solution is applause, snacks, and a rematch.', 'assets/audio/buzz-commentary-finish-tie-3.mp3'],
    ['A tie for the title! Two legends, one leaderboard, absolutely no resolution.', 'assets/audio/buzz-commentary-finish-tie-4.mp3'],
  ],
  'finish-close': [
    ['What a finish! Decided by the narrowest of margins.', 'assets/audio/buzz-commentary-finish-close-1.mp3'],
    ['That went right to the wire. The winning margin was tiny, the drama enormous.', 'assets/audio/buzz-commentary-finish-close-2.mp3'],
    ['So close! One answer made the difference between glory and wounded pride.', 'assets/audio/buzz-commentary-finish-close-3.mp3'],
    ['That finish was razor thin. Please handle all bragging rights with care.', 'assets/audio/buzz-commentary-finish-close-4.mp3'],
  ],
  'finish-decisive': [
    ['A commanding win! The champion controlled that leaderboard.', 'assets/audio/buzz-commentary-finish-decisive-1.mp3'],
    ['A decisive victory! Brilliant, ruthless, and only mildly smug.', 'assets/audio/buzz-commentary-finish-decisive-2.mp3'],
    ['That is a dominant victory. The leaderboard was not merely won, it was conquered.', 'assets/audio/buzz-commentary-finish-decisive-3.mp3'],
    ['A clear champion emerges! The margin was wide enough to park a robot in.', 'assets/audio/buzz-commentary-finish-decisive-4.mp3'],
  ],
  'finish-standard': [
    ['The scores are in, the legends are written, and the biscuits are well deserved.', 'assets/audio/buzz-commentary-finish-standard-1.mp3'],
    ['What a contest. My circuits are emotionally exhausted.', 'assets/audio/buzz-commentary-finish-standard-2.mp3'],
    ['The final scores are complete. Please direct cheers, groans, and rematch demands this way.', 'assets/audio/buzz-commentary-finish-standard-3.mp3'],
    ['The quiz has spoken. Some are victorious, others are simply more experienced.', 'assets/audio/buzz-commentary-finish-standard-4.mp3'],
  ],
};

let hostHasActiveRoom = () => false;
let hostTimers = [];
let buzzAnnouncementUntil = 0;
let activeMoment = 'idle';
let hostVisualState = 'lobby';
let activeDisplayTheme = readStoredDisplayTheme(localStorage);
let revealOutcomeProvider = () => 'suspense';
let contextualCommentarySignature = '';
let contextualCommentaryScheduledFor = '';
const quipPositions = {};
const commentaryPositions = {};

function commentaryVariant(key) {
  const variants = BUZZ_COMMENTARY[key] || [];
  if (variants.length === 0) {
    return null;
  }
  const previousIndex = commentaryPositions[key];
  let nextIndex = Math.floor(Math.random() * variants.length);
  if (variants.length > 1 && Number.isInteger(previousIndex)) {
    nextIndex = Math.floor(Math.random() * (variants.length - 1));
    if (nextIndex >= previousIndex) {
      nextIndex += 1;
    }
  }
  commentaryPositions[key] = nextIndex;
  const [text, audio] = variants[nextIndex];
  return { text, audio };
}

function clearHostTimers() {
  hostTimers.forEach((timer) => {
    window.clearTimeout(timer);
    window.clearInterval(timer);
  });
  hostTimers = [];
}

function addHostTimer(callback, delay, repeat = false) {
  const timer = repeat ? window.setInterval(callback, delay) : window.setTimeout(callback, delay);
  hostTimers.push(timer);
  return timer;
}

function restartTransition() {
  presenter.classList.remove('is-transitioning');
  void presenter.offsetWidth;
  presenter.classList.add('is-transitioning');
}

const presenterEntranceClasses = [
  'buzz-enter-lobby',
  'buzz-enter-side',
  'buzz-enter-wings',
  'buzz-enter-reaction',
  'buzz-enter-finale',
];

function restartPresenterClass(className) {
  presenter.classList.remove(className);
  void presenter.offsetWidth;
  presenter.classList.add(className);
}

function restartPresenterEntrance(state) {
  if (reducedMotionQuery?.matches) {
    return;
  }
  presenter.classList.remove(...presenterEntranceClasses);
  const entrance = {
    lobby: 'buzz-enter-lobby',
    'specialist-select': 'buzz-enter-side',
    'wager-select': 'buzz-enter-side',
    question: 'buzz-enter-side',
    'round-intro': 'buzz-enter-wings',
    reveal: 'buzz-enter-reaction',
    finished: 'buzz-enter-finale',
  }[state];
  if (entrance) {
    restartPresenterClass(entrance);
    window.setTimeout(() => presenter.classList.remove(entrance), 1450);
  }
}

function presenterBlockingForState(state) {
  if (state === 'round-intro') {
    return 'wings';
  }
  if (state === 'reveal') {
    return 'reaction';
  }
  if (state === 'finished') {
    return 'finale';
  }
  if (state === 'question' || state === 'wager-select' || state === 'specialist-select') {
    return 'side';
  }
  return 'lobby';
}

function applyPresenterBlocking(state) {
  presenter.dataset.blocking = presenterBlockingForState(state);
  if (state !== 'reveal') {
    delete presenter.dataset.reaction;
    presenter.classList.remove('reaction-closeup');
  }
}

function showBuzzReaction(outcome) {
  const previousOutcome = presenter.dataset.reaction;
  presenter.dataset.reaction = outcome;
  if (previousOutcome !== outcome && !reducedMotionQuery?.matches) {
    presenter.classList.remove('reaction-closeup');
    void presenter.offsetWidth;
    presenter.classList.add('reaction-closeup');
    window.setTimeout(() => presenter.classList.remove('reaction-closeup'), 1180);
  }
}

function setQuip(text) {
  quipText.textContent = text;
  speech.classList.remove('quip-change');
  void speech.offsetWidth;
  speech.classList.add('quip-change');
}

async function announceBuzz(text, audioPath = '') {
  const holdMs = Math.min(11000, 2600 + text.length * 52);
  buzzAnnouncementUntil = Date.now() + holdMs;
  clearHostTimers();
  addHostTimer(() => scheduleHost(displayedStageState || 'lobby'), holdMs);
  setQuip(text);

  let speaking = false;
  if (audioPath) {
    speaking = await hostAudio.playVoiceClip(audioPath);
  }
  if (!speaking) {
    speaking = hostAudio.speak(text, { rate: 0.98, pitch: 0.92 });
  }
  return speaking;
}

function announceLobbyIntroduction() {
  hostAudio.play('start');
  if (!reducedMotionQuery?.matches) {
    restartPresenterEntrance('lobby');
  }
  void announceBuzz(BUZZ_INTRODUCTIONS.lobby.text, BUZZ_INTRODUCTIONS.lobby.audio);
}

function nextQuipIndex(moment) {
  const count = moments[moment].quips.length;
  quipPositions[moment] = ((quipPositions[moment] ?? -1) + 1) % count;
  return quipPositions[moment];
}

function randomQuipIndex(moment) {
  return Math.floor(Math.random() * moments[moment].quips.length);
}

function riggedAnimationSource() {
  if (reducedMotionQuery?.matches || hostVisualState === 'reveal') {
    return '';
  }
  if (Date.now() < buzzAnnouncementUntil
    || hostVisualState === 'lobby'
    || hostVisualState === 'round-intro'
    || hostVisualState === 'wager-select'
    || hostVisualState === 'finished') {
    return RIGGED_HOST_ANIMATION;
  }
  if (hostVisualState === 'question') {
    return QUESTION_HOST_ANIMATION;
  }
  return '';
}

function setPresenterImage(pose) {
  const theme = DISPLAY_THEMES[normalizeDisplayTheme(activeDisplayTheme)];
  const themedSource = theme.buzzAsset && themedBuzzAvailability[theme.id] === true ? theme.buzzAsset : '';
  const riggedSource = themedSource ? '' : riggedAnimationSource();
  const src = themedSource || riggedSource || `assets/host/buzz-${pose}.webp`;
  presenter.dataset.motion = riggedSource ? 'animated' : 'pose';
  if (poseImage.getAttribute('src') !== src) {
    poseImage.src = src;
  }
  poseImage.alt = themedSource
    ? theme.buzzAlt
    : riggedSource
      ? 'Buzz, the robot quiz host, performing an animated routine'
      : `Buzz, the robot quiz host — ${pose} pose`;
}

function applyHostDisplayTheme(themeId) {
  activeDisplayTheme = normalizeDisplayTheme(themeId);
  applyDisplayTheme(document, activeDisplayTheme);
  if (presenter && poseImage) {
    setPresenterImage(moments[activeMoment]?.pose || 'idle');
  }
}

function setMoment(moment, quipIndex = 0) {
  activeMoment = moment;
  const config = moments[moment];
  presenter.dataset.pose = config.pose;
  setPresenterImage(config.pose);
  setQuip(config.quips[quipIndex]);
  restartTransition();
}

function scheduleLobby() {
  setMoment('idle', nextQuipIndex('idle'));
  addHostTimer(() => {
    setQuip(moments.idle.quips[nextQuipIndex('idle')]);
  }, 5200, true);
}

function scheduleQuestion() {
  setMoment('question', nextQuipIndex('question'));

  addHostTimer(() => {
    if (activeMoment === 'question') {
      setMoment('listen', nextQuipIndex('listen'));
    }
  }, 3800);

  addHostTimer(() => {
    setQuip(moments[activeMoment].quips[nextQuipIndex(activeMoment)]);
  }, 5400, true);
}

function refreshBuzzReaction(force = false) {
  if (hostVisualState !== 'reveal') {
    return;
  }
  const outcome = revealOutcomeProvider();
  if (!force && presenter.dataset.reaction === outcome && activeMoment === outcome) {
    return;
  }
  showBuzzReaction(outcome);
  setMoment(outcome, randomQuipIndex(outcome));
}

function scheduleReveal() {
  const showOutcome = () => refreshBuzzReaction(true);
  showOutcome();

  addHostTimer(showOutcome, 4300, true);
}

function scheduleFinished() {
  setMoment('finale', nextQuipIndex('finale'));
  addHostTimer(() => {
    setQuip(moments.finale.quips[nextQuipIndex('finale')]);
  }, 5200, true);
}

function scheduleHost(state) {
  hostVisualState = state;
  applyPresenterBlocking(state);
  if (Date.now() < buzzAnnouncementUntil) {
    const moment = state === 'question' || state === 'round-intro' || state === 'wager-select' ? 'question' : state === 'reveal' ? 'correct' : state === 'finished' ? 'finale' : 'idle';
    const config = moments[moment];
    activeMoment = moment;
    presenter.dataset.pose = config.pose;
    setPresenterImage(config.pose);
    restartTransition();
    return;
  }

  clearHostTimers();

  if (state === 'question' || state === 'round-intro' || state === 'wager-select') {
    scheduleQuestion();
  } else if (state === 'reveal') {
    scheduleReveal();
  } else if (state === 'finished') {
    scheduleFinished();
  } else {
    scheduleLobby();
  }
}

let displayedStageState = '';

function showState(state) {
  panels.forEach((panel) => {
    panel.hidden = panel.dataset.statePanel !== state;
  });

  if (stageCard) {
    stageCard.dataset.stageState = state;
  }

  if (displayedStageState !== state && studioTransition && !reducedMotionQuery?.matches) {
    studioTransition.classList.remove('scene-shift');
    void studioTransition.offsetWidth;
    studioTransition.classList.add('scene-shift');
  }

  buttons.forEach((button) => {
    button.setAttribute('aria-pressed', String(button.dataset.stateButton === state));
  });

  if (displayedStageState !== state) {
    displayedStageState = state;
    scheduleHost(state);
    restartPresenterEntrance(state);
  }
}

buttons.forEach((button) => {
  button.addEventListener('click', () => showState(button.dataset.stateButton));
});

reducedMotionQuery?.addEventListener?.('change', () => {
  scheduleHost(displayedStageState || 'lobby');
});

scheduleHost('lobby');

const hostSigninForm = document.querySelector('#host-signin-form');
const hostEmailInput = document.querySelector('#host-email');
const hostPasswordInput = document.querySelector('#host-password');
const emailSigninButton = document.querySelector('#email-signin-button');
const googleSigninButton = document.querySelector('#google-signin-button');
const signoutButton = document.querySelector('#signout-button');
const hostAuthError = document.querySelector('#host-auth-error');
const authDiagnostic = document.querySelector('#auth-diagnostic');
const networkDiagnostic = document.querySelector('#network-diagnostic');
const databaseDiagnostic = document.querySelector('#database-diagnostic');
const uidDiagnostic = document.querySelector('#uid-diagnostic');
const packSelect = document.querySelector('#pack-select');
const specialistPackSelect = document.querySelector('#specialist-pack-select');
const importSamplePackButton = document.querySelector('#import-sample-pack-button');
const importPackFileButton = document.querySelector('#import-pack-file-button');
const importPackFileInput = document.querySelector('#import-pack-file-input');
const refreshPacksButton = document.querySelector('#refresh-packs-button');
const packStatus = document.querySelector('#pack-status');
const packError = document.querySelector('#pack-error');
const createRoomButton = document.querySelector('#create-room-button');
const revealModeSelect = document.querySelector('#reveal-mode-select');
const automationModeSelect = document.querySelector('#automation-mode-select');
const automationPauseButton = document.querySelector('#automation-pause-button');
const questionTimeLimitInput = document.querySelector('#question-time-limit-input');
const scoringModeSelect = document.querySelector('#scoring-mode-select');
const roundCountInput = document.querySelector('#round-count-input');
const roundTypeList = document.querySelector('#round-type-list');
const christmasModeToggle = document.querySelector('#christmas-mode-toggle');
const questionUsageStatus = document.querySelector('#question-usage-status');
const resetUsageButton = document.querySelector('#reset-usage-button');
const resetSpecialistUsageButton = document.querySelector('#reset-specialist-usage-button');
const roomStatus = document.querySelector('#room-status');
const roomError = document.querySelector('#room-error');
const lobbyRoomCode = document.querySelector('#lobby-room-code');
const joinUrlElement = document.querySelector('#join-url');
const qrImage = document.querySelector('#qr-image');
const qrPlaceholderText = document.querySelector('#qr-placeholder-text');
const remoteLinkPanel = document.querySelector('#remote-link-panel');
const remoteLink = document.querySelector('#remote-link');
const remoteLinkQr = document.querySelector('#remote-link-qr');
const remoteLinkStatus = document.querySelector('#remote-link-status');
const copyRemoteLinkButton = document.querySelector('#copy-remote-link-button');
const playerRoster = document.querySelector('#player-roster');
const previewStatesCard = document.querySelector('#preview-states-card');
const questionProgressLabel = document.querySelector('#question-progress-label');
const hostTimer = document.querySelector('#host-timer');
const hostQuestionText = document.querySelector('#host-question-text');
const hostQuestionImageFrame = document.querySelector('#host-question-image-frame');
const hostQuestionImage = document.querySelector('#host-question-image');
const hostQuestionImageCredit = document.querySelector('#host-question-image-credit');
const questionMediaLayout = document.querySelector('.question-media-layout');
const hostOptionLabels = document.querySelectorAll('[data-host-option]');
const hostOptionImages = document.querySelectorAll('[data-host-option-image]');
const hostNumberQuestionHint = document.querySelector('#host-number-question-hint');
const hostAnswerCount = document.querySelector('#host-answer-count');
const hostAnswerProgress = document.querySelector('#host-answer-progress');
const hostAnswerAvatarTrack = document.querySelector('#host-answer-avatar-track');
const startGameButton = document.querySelector('#start-game-button');
const nextQuestionButton = document.querySelector('#next-question-button');
const revealAnswerButton = document.querySelector('#reveal-answer-button');
const endSessionButton = document.querySelector('#end-session-button');
const deleteSessionButton = document.querySelector('#delete-session-button');
const revealProgressLabel = document.querySelector('#reveal-progress-label');
const specialistSelectBoard = document.querySelector('#specialist-select-board');
const wagerProgressLabel = document.querySelector('#wager-progress-label');
const hostWagerTimer = document.querySelector('#host-wager-timer');
const wagerSelectBoard = document.querySelector('#wager-select-board');
const specialistQuestionBoard = document.querySelector('#specialist-question-board');
const specialistRevealBoard = document.querySelector('#specialist-reveal-board');
const hostWagerResults = document.querySelector('#host-wager-results');
const hostAnswerDistribution = document.querySelector('#host-answer-distribution');
const hostNumericRevealList = document.querySelector('#host-numeric-reveal-list');
const answerGrid = document.querySelector('.answer-grid');
const revealAnswerBox = document.querySelector('.reveal-answer');
const revealQuestionText = document.querySelector('#reveal-question-text');
const hostRevealImageFrame = document.querySelector('#host-reveal-image-frame');
const hostRevealImage = document.querySelector('#host-reveal-image');
const hostRevealImageCredit = document.querySelector('#host-reveal-image-credit');
const revealMediaLayout = document.querySelector('.reveal-media-layout');
const revealCorrectAnswer = document.querySelector('#reveal-correct-answer');
const revealExplanation = document.querySelector('#reveal-explanation');
const revealLeaderboard = document.querySelector('#reveal-leaderboard');
const finishedTitle = document.querySelector('#finished-title');
const finishedCopy = document.querySelector('#finished-copy');
const finalPodium = document.querySelector('#final-podium');
const finalPodiumRest = document.querySelector('#final-podium-rest');
const finalScoreDetails = document.querySelector('.final-score-details');
const finishedLeaderboard = document.querySelector('#finished-leaderboard');
const roundIntroPanel = document.querySelector('.round-intro-panel');
const roundIntroKicker = document.querySelector('#round-intro-kicker');
const roundIntroTitle = document.querySelector('#round-intro-title');
const roundIntroType = document.querySelector('#round-intro-type');
const roundIntroCopy = document.querySelector('#round-intro-copy');
const soundToggle = document.querySelector('#sound-toggle');
const presentationToggle = document.querySelector('#presentation-toggle');
const presentationExitButton = document.querySelector('#presentation-exit-button');
const presentationControls = document.querySelector('.presentation-controls');
const presentationStartGameButton = document.querySelector('#presentation-start-game-button');
const presentationNextQuestionButton = document.querySelector('#presentation-next-question-button');
const presentationRevealAnswerButton = document.querySelector('#presentation-reveal-answer-button');
const presentationAutomationPauseButton = document.querySelector('#presentation-automation-pause-button');
const presentationEndSessionButton = document.querySelector('#presentation-end-session-button');

const presentationControlPairs = [
  [presentationStartGameButton, startGameButton],
  [presentationNextQuestionButton, nextQuestionButton],
  [presentationRevealAnswerButton, revealAnswerButton],
  [presentationAutomationPauseButton, automationPauseButton],
  [presentationEndSessionButton, endSessionButton],
];

function syncPresentationControls() {
  presentationControlPairs.forEach(([presentationButton, sourceButton]) => {
    if (!presentationButton || !sourceButton) {
      return;
    }
    presentationButton.disabled = sourceButton.disabled;
    presentationButton.textContent = sourceButton.textContent;
  });
}

const PRESENTATION_CHROME_IDLE_MS = 3200;
let presentationChromeIdleTimer = null;

function setPresentationChromeIdle(idle) {
  const shouldIdle = idle && document.body.classList.contains('presentation-mode');
  presentationControls?.classList.toggle('presentation-controls--idle', shouldIdle);
  presentationExitButton?.classList.toggle('presentation-exit--idle', shouldIdle);
}

function wakePresentationChrome() {
  if (!document.body.classList.contains('presentation-mode')) {
    return;
  }
  setPresentationChromeIdle(false);
  window.clearTimeout(presentationChromeIdleTimer);
  presentationChromeIdleTimer = window.setTimeout(() => setPresentationChromeIdle(true), PRESENTATION_CHROME_IDLE_MS);
}

function clearPresentationChromeIdle() {
  window.clearTimeout(presentationChromeIdleTimer);
  presentationChromeIdleTimer = null;
  presentationControls?.classList.remove('presentation-controls--idle');
  presentationExitButton?.classList.remove('presentation-exit--idle');
}

function setPresentationMode(enabled) {
  document.body.classList.toggle('presentation-mode', enabled);
  if (presentationToggle) {
    presentationToggle.setAttribute('aria-pressed', String(enabled));
    presentationToggle.textContent = enabled ? 'Exit presentation' : 'Present';
  }
  if (presentationExitButton) {
    presentationExitButton.hidden = !enabled;
  }
  if (enabled) {
    window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
    wakePresentationChrome();
  } else {
    clearPresentationChromeIdle();
  }
}

['pointermove', 'pointerdown', 'touchstart', 'keydown', 'focusin'].forEach((eventName) => {
  document.addEventListener(eventName, wakePresentationChrome, { passive: true });
});

if (presentationToggle) {
  presentationToggle.addEventListener('click', () => {
    setPresentationMode(!document.body.classList.contains('presentation-mode'));
  });
}

if (presentationExitButton) {
  presentationExitButton.addEventListener('click', () => setPresentationMode(false));
}

document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && document.body.classList.contains('presentation-mode')) {
    setPresentationMode(false);
  }
});

function renderSoundToggle() {
  if (!soundToggle) {
    return;
  }
  if (hostAudio.isMuted()) {
    soundToggle.textContent = 'Enable sound';
  } else if (!hostAudio.isUnlocked()) {
    soundToggle.textContent = 'Tap for sound';
  } else {
    soundToggle.textContent = 'Mute sound';
  }
  soundToggle.setAttribute('aria-pressed', String(!hostAudio.isMuted()));
}

async function unlockHostSound() {
  if (hostAudio.isMuted()) {
    renderSoundToggle();
    return false;
  }
  const unlocked = await hostAudio.unlock();
  if (unlocked && hostHasActiveRoom()) {
    hostAudio.startMusic();
  }
  renderSoundToggle();
  return unlocked;
}

if (soundToggle) {
  soundToggle.addEventListener('click', () => {
    if (hostAudio.isMuted()) {
      hostAudio.setMuted(false);
      void unlockHostSound();
      return;
    }
    if (!hostAudio.isUnlocked()) {
      void unlockHostSound();
      return;
    }
    hostAudio.setMuted(true);
    renderSoundToggle();
  });
}

['pointerdown', 'touchend', 'click'].forEach((eventName) => {
  document.addEventListener(eventName, (event) => {
    if (event.target.closest('#sound-toggle')) {
      return;
    }
    void unlockHostSound();
  }, { passive: true });
});

document.querySelectorAll('[data-sound-category]').forEach((input) => {
  input.checked = hostAudio.isCategoryEnabled(input.dataset.soundCategory);
  input.addEventListener('change', () => {
    hostAudio.setCategoryEnabled(input.dataset.soundCategory, input.checked);
    if (input.dataset.soundCategory === 'music' && input.checked && hostHasActiveRoom()) {
      void unlockHostSound().then((unlocked) => {
        if (unlocked) {
          hostAudio.startMusic();
        }
      });
    }
  });
});

renderSoundToggle();

function setDiagnostic(element, text, tone = '') {
  if (!element) return;
  element.textContent = text;
  element.classList.remove('is-good', 'is-warning', 'is-error');
  if (tone) {
    element.classList.add(`is-${tone}`);
  }
}

function showHostAuthError(message) {
  hostAuthError.textContent = message;
  hostAuthError.hidden = !message;
}

function showPackError(message) {
  packError.textContent = message;
  packError.hidden = !message;
}

function showRoomError(message) {
  roomError.textContent = message;
  roomError.hidden = !message;
}

function renderEmptyRoster() {
  playerRoster.innerHTML = '';
  for (let index = 0; index < 7; index += 1) {
    const slot = document.createElement('div');
    slot.className = 'player-slot';
    slot.innerHTML = `<span>Player ${index + 1}</span><strong>Waiting</strong>`;
    playerRoster.append(slot);
  }
}

renderEmptyRoster();

function resetQuestionPackUi(message = 'Sign in to load packs.') {
  packSelect.innerHTML = '';
  const option = document.createElement('option');
  option.textContent = 'Sign in to load packs';
  packSelect.append(option);
  packSelect.disabled = true;
  specialistPackSelect.innerHTML = '';
  const specialistOption = document.createElement('option');
  specialistOption.textContent = 'Sign in to load packs';
  specialistPackSelect.append(specialistOption);
  specialistPackSelect.disabled = true;
  importSamplePackButton.disabled = true;
  importPackFileButton.disabled = true;
  refreshPacksButton.disabled = true;
  packStatus.textContent = message;
  showPackError('');
  createRoomButton.disabled = true;
}

function friendlyDatabaseError(error) {
  const code = error?.code || error?.message || 'unknown-error';
  if (/permission/i.test(code)) {
    return 'Permission denied. Deploy the latest database security rules and make sure this host UID is listed under config/hostUids.';
  }
  if (/network|unavailable/i.test(code)) {
    return 'The Realtime Database could not be reached. Check the network connection.';
  }
  return `The question-pack database operation failed. (${code})`;
}

function shortUid(uid) {
  return uid ? `${uid.slice(0, 8)}…${uid.slice(-4)}` : 'None';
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

function updateNetworkDiagnostic() {
  const online = navigator.onLine;
  setDiagnostic(networkDiagnostic, online ? 'Online' : 'Offline', online ? 'good' : 'error');
}

async function initialiseHostFirebase() {
  updateNetworkDiagnostic();
  window.addEventListener('online', updateNetworkDiagnostic);
  window.addEventListener('offline', updateNetworkDiagnostic);
  setDiagnostic(authDiagnostic, 'Loading Firebase', 'warning');

  let firebase;
  try {
    firebase = await import('./firebase-client.js');
  } catch (error) {
    setDiagnostic(authDiagnostic, 'Firebase SDK unavailable', 'error');
    setDiagnostic(databaseDiagnostic, 'Unavailable', 'error');
    showHostAuthError('The Firebase SDK could not be loaded. Check the network connection and CDN access.');
    return;
  }

  const {
    firebaseAuth,
    firebaseDatabase,
    GoogleAuthProvider,
    get,
    onAuthStateChanged,
    onDisconnect,
    onValue,
    ref,
    runTransaction,
    serverTimestamp,
    set,
    signInWithEmailAndPassword,
    signInWithPopup,
    signOut,
    update,
  } = firebase;

  christmasModeToggle.checked = activeDisplayTheme === 'christmas';
  applyHostDisplayTheme(activeDisplayTheme);
  christmasModeToggle.addEventListener('change', () => {
    const enabled = christmasModeToggle.checked;
    const themeId = enabled ? 'christmas' : 'standard';
    storeDisplayTheme(localStorage, themeId);
    applyHostDisplayTheme(themeId);
    if (!activeRoomCode || !activeHostUser) {
      return;
    }
    update(ref(firebaseDatabase, `sessions/${activeRoomCode}/meta`), displayThemePayload(themeId)).catch((error) => {
      const rollbackThemeId = enabled ? 'standard' : 'christmas';
      christmasModeToggle.checked = !enabled;
      storeDisplayTheme(localStorage, rollbackThemeId);
      applyHostDisplayTheme(rollbackThemeId);
      showRoomError(friendlyDatabaseError(error));
    });
  });

  const loadedPacks = new Map();
  const maxPlayers = 7;
  let packLoadToken = 0;
  let activeHostUser = null;
  let selectedPackId = '';
  let selectedPack = null;
  let selectedSpecialistPackId = '';
  let selectedSpecialistPack = null;
  let selectedSpecialistPackErrors = [];
  let selectedSpecialistSubjectSources = {};
  let selectedPackUsage = {};
  let specialistPackUsage = {};
  let specialistUsageLoadToken = 0;
  let specialistUsageLoadedForKey = '';
  let usageLoadToken = 0;
  let usageLoadedForPack = '';
  let activeRoomCode = '';
  let unsubscribePlayers = null;
  let unsubscribeMeta = null;
  let unsubscribePublicQuestion = null;
  let unsubscribeAnswers = null;
  let unsubscribeReveal = null;
  let unsubscribeSpecialistPublicQuestions = null;
  let unsubscribeSpecialistReveal = null;
  let unsubscribeScores = null;
  let unsubscribeHostCommands = null;
  let hostCommandProcessing = false;
  let roomRestoreToken = 0;
  let liveMeta = null;
  let livePublicQuestion = null;
  let livePlayers = {};
  let liveAnswers = {};
  let liveReveal = null;
  let liveSpecialistPublicQuestions = {};
  let liveSpecialistReveal = {};
  let liveScores = {};
  const animatedScoreTotals = new Map();
  let finalPodiumAnimatedFor = '';
  let questionPresentationKey = '';
  let revealPresentationKey = '';
  let serverTimeOffset = 0;
  let automationActionInFlight = false;
  let automationRetryAt = 0;
  let automationLastStepKey = '';
  let roundIntroActionInFlight = false;
  let hostSoundSignature = '';
  let hostRoundIntroAnnouncementKey = '';
  let hostCountdownSoundKey = '';
  let hostCountdownSecond = null;
  let sessionIndexLastTouchedAt = 0;
  let sessionCleanupInProgress = false;
  hostHasActiveRoom = () => Boolean(activeRoomCode);

  function serverNow() {
    return Date.now() + serverTimeOffset;
  }

  function sessionCleanupDeadline(activityAt = serverNow()) {
    return activityAt + SESSION_INACTIVITY_RETENTION_MS;
  }

  async function writeSessionIndex(roomCode, entry) {
    if (!activeHostUser || !roomCode) {
      return;
    }
    try {
      await set(ref(firebaseDatabase, `hostSessions/${activeHostUser.uid}/${roomCode}`), entry);
    } catch (error) {
      console.warn('Quiz-Time session index write failed; automatic cleanup may be unavailable until the latest rules are published.', error);
    }
  }

  async function updateSessionIndex(roomCode, fields) {
    if (!activeHostUser || !roomCode) {
      return;
    }
    const prefix = `hostSessions/${activeHostUser.uid}/${roomCode}`;
    const updates = Object.fromEntries(Object.entries(fields).map(([key, value]) => [`${prefix}/${key}`, value]));
    try {
      await update(ref(firebaseDatabase), updates);
    } catch (error) {
      console.warn('Quiz-Time session index update failed; automatic cleanup may be unavailable until the latest rules are published.', error);
    }
  }

  async function removeSessionIndex(roomCode) {
    if (!activeHostUser || !roomCode) {
      return;
    }
    try {
      await set(ref(firebaseDatabase, `hostSessions/${activeHostUser.uid}/${roomCode}`), null);
    } catch (error) {
      console.warn('Quiz-Time session index removal failed.', error);
    }
  }

  function touchSessionIndex(roomCode) {
    if (!activeHostUser || !roomCode) {
      return;
    }
    const now = serverNow();
    if (now - sessionIndexLastTouchedAt < SESSION_INDEX_TOUCH_INTERVAL_MS) {
      return;
    }
    sessionIndexLastTouchedAt = now;
    void updateSessionIndex(roomCode, {
      updatedAt: now,
      cleanupAfter: sessionCleanupDeadline(now),
    });
  }

  async function cleanupExpiredSessions(user = activeHostUser) {
    if (!user || sessionCleanupInProgress) {
      return;
    }
    sessionCleanupInProgress = true;
    try {
      const snapshot = await get(ref(firebaseDatabase, `hostSessions/${user.uid}`));
      const expiredEntries = Object.entries(snapshot.val() || {})
        .filter(([roomCode, entry]) => roomCode !== activeRoomCode && Number.isFinite(Number(entry?.cleanupAfter)) && Number(entry.cleanupAfter) <= serverNow())
        .sort(([, a], [, b]) => Number(a.cleanupAfter) - Number(b.cleanupAfter))
        .slice(0, SESSION_CLEANUP_BATCH_SIZE);
      if (expiredEntries.length === 0) {
        return;
      }

      const updates = {};
      for (const [roomCode] of expiredEntries) {
        const metaSnapshot = await get(ref(firebaseDatabase, `sessions/${roomCode}/meta`)).catch(() => null);
        const meta = metaSnapshot?.val?.() || null;
        if (meta?.hostUid === user.uid) {
          updates[`sessions/${roomCode}`] = null;
        }
        updates[`hostSessions/${user.uid}/${roomCode}`] = null;
      }
      await update(ref(firebaseDatabase), updates);
      console.info(`Quiz-Time cleaned up ${expiredEntries.length} expired session${expiredEntries.length === 1 ? '' : 's'}.`);
    } catch (error) {
      console.warn('Quiz-Time automatic session cleanup failed; automatic cleanup may be unavailable until the latest rules are published.', error);
    } finally {
      sessionCleanupInProgress = false;
    }
  }

  function connectedPlayerCount() {
    return Object.values(livePlayers || {}).filter((player) => player && player.connected !== false).length;
  }

  function connectedPlayerEntries() {
    return Object.entries(livePlayers || {})
      .filter(([, player]) => player && player.connected !== false)
      .sort(([, a], [, b]) => (a.joinedAt || 0) - (b.joinedAt || 0));
  }

  function packForActiveRoom() {
    if (liveMeta?.packId) {
      return loadedPacks.get(liveMeta.packId) || null;
    }
    return selectedPack;
  }

  function packHasSpecialistRound(pack) {
    return specialistQuestionCount(pack) > 0;
  }

  function packContributesSpecialistSubjects(pack, packKey) {
    return packHasSpecialistRound(pack) || isSingleSubjectSpecialistPack(pack, packKey);
  }

  function specialistSourceEntries() {
    return [...loadedPacks.entries()]
      .filter(([packKey, pack]) => packContributesSpecialistSubjects(pack, packKey));
  }

  function specialistAggregateEntries() {
    const entries = specialistSourceEntries();
    const namedEntries = entries.filter(([packKey, pack]) => isSpecialistNamedPack(pack, packKey));
    return namedEntries.length > 0 ? namedEntries : entries;
  }

  function specialistSourceIdsFromMeta(meta) {
    const stored = meta?.specialistPackIds;
    if (Array.isArray(stored)) {
      return stored.filter((packId) => typeof packId === 'string');
    }
    if (!stored || typeof stored !== 'object') {
      return [];
    }
    return Object.keys(stored).filter((packId) => stored[packId] === true);
  }

  function combinedSpecialistPackResultForIds(packIds) {
    const entries = packIds
      .map((packId) => [packId, loadedPacks.get(packId)])
      .filter(([, pack]) => Boolean(pack));
    return combinedSpecialistPack(entries);
  }

  function specialistSourceIdsForSelection(selectionId = selectedSpecialistPackId) {
    if (selectionId === ALL_SPECIALIST_SOURCES_VALUE) {
      return specialistAggregateEntries().map(([packId]) => packId);
    }
    return loadedPacks.has(selectionId) ? [selectionId] : [];
  }

  function specialistPackResultForSelection(selectionId = selectedSpecialistPackId) {
    return combinedSpecialistPackResultForIds(specialistSourceIdsForSelection(selectionId));
  }

  function specialistSelectionValueForMeta(meta) {
    const sourceIds = specialistSourceIdsFromMeta(meta);
    if (sourceIds.length > 1) {
      return ALL_SPECIALIST_SOURCES_VALUE;
    }
    if (sourceIds.length === 1) {
      return sourceIds[0];
    }
    return meta?.specialistPackId || (meta?.specialistEnabled ? meta?.packId : '');
  }

  function specialistEntriesForSubject(subject) {
    return (subject?.questions || []).map((question, sourceIndex) => ({
      id: questionIdFor(question),
      question,
      sourceIndex,
    }));
  }

  function specialistPackWithQuestionOrder(pack, storedOrder) {
    if (!pack?.specialistRound?.subjects || !storedOrder || typeof storedOrder !== 'object') {
      return pack;
    }

    const subjects = Object.fromEntries(specialistSubjectEntries(pack).map(([subjectId, subject]) => {
      const orderedIds = arrayLikeToArray(storedOrder[subjectId]) || [];
      if (orderedIds.length === 0) {
        return [subjectId, subject];
      }
      const entries = specialistEntriesForSubject(subject);
      const questions = orderedIds
        .map((questionId) => entries.find((entry) => entry.id === questionId)?.question)
        .filter(Boolean);
      return [subjectId, {
        ...subject,
        questions: questions.length > 0 ? questions : subject.questions,
      }];
    }));

    return {
      ...pack,
      specialistRound: {
        ...pack.specialistRound,
        subjects,
      },
    };
  }

  function sampleSpecialistPackForRoom(pack, questionCount, subjectSources = {}, fallbackSourceIds = []) {
    const subjects = {};
    const questionOrder = {};
    const entries = specialistSubjectEntries(pack);
    if (entries.length === 0 || questionCount < 1) {
      return null;
    }

    let hasInsufficientSubject = false;
    entries.forEach(([subjectId, subject]) => {
      const sourcePackId = specialistSourceIdForSubject(subjectId, subjectSources, fallbackSourceIds);
      const unusedEntries = unusedSpecialistEntriesForSubject(subject, sourcePackId);
      if (unusedEntries.length < questionCount) {
        hasInsufficientSubject = true;
      }
      const selectedEntries = shuffledEntries(unusedEntries).slice(0, questionCount);
      subjects[subjectId] = {
        ...subject,
        questions: selectedEntries.map((entry) => entry.question),
      };
      questionOrder[subjectId] = selectedEntries.map((entry) => entry.id);
    });

    if (hasInsufficientSubject) {
      return null;
    }

    return {
      pack: {
        ...pack,
        specialistRound: {
          ...pack.specialistRound,
          subjects,
        },
      },
      questionOrder,
    };
  }

  function specialistPackForActiveRoom(meta = liveMeta) {
    let pack = null;
    const sourceIds = specialistSourceIdsFromMeta(meta);
    if (sourceIds.length > 0) {
      const result = combinedSpecialistPackResultForIds(sourceIds);
      pack = result.pack || selectedSpecialistPack || null;
    } else {
      const packId = meta?.specialistPackId || meta?.packId;
      pack = packId && loadedPacks.has(packId)
        ? loadedPacks.get(packId)
        : selectedSpecialistPack || selectedPack;
    }
    return specialistPackWithQuestionOrder(pack, meta?.specialistQuestionOrder);
  }

  function specialistSubjectSourcesForActiveRoom(meta = liveMeta) {
    const sourceIds = specialistSourceIdsFromMeta(meta);
    if (sourceIds.length > 0) {
      return combinedSpecialistPackResultForIds(sourceIds).subjectSources || {};
    }

    const packId = meta?.specialistPackId || meta?.packId;
    const pack = packId && loadedPacks.has(packId) ? loadedPacks.get(packId) : null;
    if (!packId || !pack) {
      return {};
    }
    return Object.fromEntries(specialistSubjectEntries(pack).map(([subjectId]) => [subjectId, packId]));
  }

  function specialistSourceIdForActiveSubject(subjectId, meta = liveMeta) {
    const sourceIds = specialistSourceIdsFromMeta(meta);
    const legacyPackId = meta?.specialistPackId || meta?.packId;
    return specialistSourceIdForSubject(
      subjectId,
      specialistSubjectSourcesForActiveRoom(meta),
      sourceIds.length > 0 ? sourceIds : [legacyPackId].filter(Boolean),
    );
  }

  function roomHasSpecialistRound(meta = liveMeta) {
    return meta?.specialistEnabled === true && packHasSpecialistRound(specialistPackForActiveRoom(meta));
  }

  function specialistStepCount(meta = liveMeta) {
    if (!roomHasSpecialistRound(meta)) {
      return 0;
    }
    return Number.isInteger(meta?.specialistQuestionCount) && meta.specialistQuestionCount > 0
      ? meta.specialistQuestionCount
      : specialistQuestionCount(specialistPackForActiveRoom(meta));
  }

  function roundTimelineFor(meta = liveMeta) {
    return buildRoundTimeline({
      roundCount: configuredRoundCount(meta),
      roundTypes: meta?.roundTypes,
      roundConfigs: meta?.roundConfigs,
      standardQuestionCount: standardQuestionCount(meta),
      specialistQuestionCount: specialistStepCount(meta),
    });
  }

  function questionLocationForIndex(questionIndex, meta = liveMeta) {
    return questionLocationFor(roundTimelineFor(meta), questionIndex);
  }

  function isSpecialistQuestionIndex(questionIndex, meta = liveMeta) {
    return questionLocationForIndex(questionIndex, meta)?.mode === 'specialist';
  }

  function specialistStepIndexFor(questionIndex, meta = liveMeta) {
    return questionLocationForIndex(questionIndex, meta)?.specialistStepIndex ?? -1;
  }

  function standardQuestionIndexFor(questionIndex, meta = liveMeta) {
    return questionLocationForIndex(questionIndex, meta)?.standardIndex ?? -1;
  }

  function selectedQuestionOrder(meta = liveMeta) {
    return arrayLikeToArray(meta?.questionOrder) || [];
  }

  function selectedQuestionEntryAt(pack, standardIndex, meta = liveMeta) {
    const entries = questionEntries(pack);
    const order = selectedQuestionOrder(meta);
    if (order.length > 0) {
      return entries.find((entry) => entry.id === order[standardIndex]) || null;
    }
    return entries[standardIndex] || null;
  }

  function standardQuestionCount(meta = liveMeta) {
    if (Number.isInteger(meta?.questionCount) && meta.questionCount >= 0) {
      return meta.questionCount;
    }
    const selectedCount = selectedQuestionOrder(meta).length;
    return selectedCount > 0 ? selectedCount : (packForActiveRoom()?.questions?.length || 0);
  }

  function totalQuestionCount(meta = liveMeta) {
    const timelineCount = timelineQuestionCount(roundTimelineFor(meta));
    return timelineCount > 0 ? timelineCount : standardQuestionCount(meta) + specialistStepCount(meta);
  }

  function activeRoundSize(meta = liveMeta) {
    const roundSize = Number(meta?.roundSize);
    return Number.isInteger(roundSize) && roundSize >= 1 && roundSize <= 20 ? roundSize : 0;
  }

  function configuredRoundCount(meta = liveMeta) {
    const roundCount = Number(meta?.roundCount);
    return Number.isInteger(roundCount) && roundCount >= 1 && roundCount <= 10 ? roundCount : 0;
  }

  function roundForStandardIndex(standardIndex, meta = liveMeta) {
    const timelineEntry = roundEntryForStandardIndex(roundTimelineFor(meta), standardIndex);
    if (timelineEntry) {
      return timelineEntry.round;
    }

    const roundSize = activeRoundSize(meta);
    if (roundSize > 0) {
      return Math.floor(standardIndex / roundSize) + 1;
    }
    return questionRound(selectedQuestionEntryAt(packForActiveRoom(), standardIndex, meta)?.question);
  }

  function roundTypeForRound(round, meta = liveMeta) {
    const roundTypes = arrayLikeToArray(meta?.roundTypes) || [];
    return normalizeRoundType(roundTypes[round - 1]);
  }

  function roundTypeForQuestionIndex(questionIndex, meta = liveMeta) {
    return questionLocationForIndex(questionIndex, meta)?.type
      || roundTypeForRound(roundForStandardIndex(standardQuestionIndexFor(questionIndex, meta), meta), meta);
  }

  function specialistQuestionFor(pack, subjectId, stepIndex) {
    return specialistSubjectEntries(pack)
      .find(([id]) => id === subjectId)?.[1]?.questions?.[stepIndex] || null;
  }

  function questionForPlayerAt(pack, questionIndex, player, meta = liveMeta) {
    if (!isSpecialistQuestionIndex(questionIndex, meta)) {
      return selectedQuestionEntryAt(pack, standardQuestionIndexFor(questionIndex, meta), meta)?.question || null;
    }
    return specialistQuestionFor(specialistPackForActiveRoom(meta), player?.specialistSubject, specialistStepIndexFor(questionIndex, meta));
  }

  function playerHasValidSpecialistSubject(player, pack = specialistPackForActiveRoom()) {
    return specialistSubjectEntries(pack).some(([subjectId]) => subjectId === player?.specialistSubject);
  }

  function allConnectedPlayersSelected() {
    const entries = connectedPlayerEntries();
    return entries.length > 0 && entries.every(([, player]) => playerHasValidSpecialistSubject(player));
  }

  function specialistTitle(subjectId, pack = specialistPackForActiveRoom()) {
    return specialistSubjectEntries(pack).find(([id]) => id === subjectId)?.[1]?.title || 'Not chosen';
  }

  function usageStatsForSelectedPack() {
    const entries = questionEntries(selectedPack);
    const usedIds = new Set(entries.filter((entry) => selectedPackUsage[entry.id]).map((entry) => entry.id));
    return {
      total: entries.length,
      used: usedIds.size,
      unused: entries.length - usedIds.size,
      unusedEntries: entries.filter((entry) => !usedIds.has(entry.id)),
    };
  }

  function specialistUsageKeyForIds(sourceIds) {
    return [...sourceIds].sort().join('|');
  }

  function specialistUsageKeyForSelection() {
    return specialistUsageKeyForIds(specialistSourceIdsForSelection());
  }

  function specialistUsageLoadedForSelection() {
    const key = specialistUsageKeyForSelection();
    return key !== '' && specialistUsageLoadedForKey === key;
  }

  function specialistSourceIdForSubject(subjectId, subjectSources = {}, fallbackSourceIds = []) {
    return subjectSources[subjectId] || (fallbackSourceIds.length === 1 ? fallbackSourceIds[0] : null);
  }

  function unusedSpecialistEntriesForSubject(subject, sourcePackId) {
    const usage = sourcePackId ? specialistPackUsage[sourcePackId] || {} : {};
    return specialistEntriesForSubject(subject).filter((entry) => !usage[entry.id]);
  }

  function specialistUnusedQuestionCount(pack, subjectSources = {}, fallbackSourceIds = []) {
    const counts = specialistSubjectEntries(pack).map(([subjectId, subject]) => (
      unusedSpecialistEntriesForSubject(subject, specialistSourceIdForSubject(subjectId, subjectSources, fallbackSourceIds)).length
    ));
    return counts.length > 0 ? Math.min(...counts) : 0;
  }

  function specialistUsedEntryCount(sourceIds = specialistSourceIdsForSelection()) {
    return sourceIds.reduce((count, packId) => count + Object.keys(specialistPackUsage[packId] || {}).length, 0);
  }

  const MAX_ROUND_COUNT = 10;
  const MAX_QUESTIONS_PER_ROUND = 20;
  function roundTypeLabel(type) {
    if (type === 'wager') {
      return 'Wager';
    }
    if (type === 'true-false') {
      return 'True/False';
    }
    if (type === 'lightning') {
      return 'Lightning';
    }
    if (type === 'double-points') {
      return 'Double Points';
    }
    if (type === 'specialist') {
      return 'Specialist';
    }
    return 'Standard';
  }

  function roundIntroAudioPath(round, type) {
    return type === 'specialist'
      ? 'assets/audio/buzz-specialist-start.mp3'
      : `assets/audio/buzz-round-${round}-${type}.mp3`;
  }

  function setStageRoundType(type) {
    if (stageCard) {
      stageCard.dataset.roundType = normalizeRoundType(type);
    }
  }

  function roundIntroContent(round, type) {
    if (type === 'wager') {
      return {
        title: 'Wager round!',
        copy: 'Players stake up to their score, with a minimum 500 point cap. Correct answers win the stake; wrong or missing answers lose it.',
        quip: `Round ${round}: Wager round! Choose your stake carefully. Fortune favours the brave, but bankruptcy is watching!`,
      };
    }
    if (type === 'true-false') {
      return {
        title: 'True or false round!',
        copy: 'Every answer is either true or false. Commit quickly and trust your judgement.',
        quip: `Round ${round}: True or False! Fifty-fifty never felt this dangerous!`,
      };
    }
    if (type === 'lightning') {
      return {
        title: 'Lightning round!',
        copy: 'Timers are halved. Trust your first instinct and answer fast.',
        quip: `Round ${round}: Lightning! Trust your first instinct!`,
      };
    }
    if (type === 'double-points') {
      return {
        title: 'Double Points round!',
        copy: 'Correct answers are worth twice as much in this round.',
        quip: `Round ${round}: Double Points! Answers score double!`,
      };
    }
    if (type === 'specialist') {
      return {
        title: 'Specialist subject round!',
        copy: 'Players answer questions from their chosen specialist subjects.',
        quip: `Round ${round}: Specialist subjects! Time for niche knowledge to shine!`,
      };
    }
    return {
      title: `Round ${round}`,
      copy: 'Standard scoring and the full question timer. Settle in — but not too comfortably.',
      quip: round === 1
        ? 'Round one! Let the brain games begin!'
        : `Round ${round}! Steady minds, sharp fingers!`,
    };
  }

  function roundTypeSelectElements() {
    return [...roundTypeList.querySelectorAll('.round-type-select')];
  }

  function roundQuestionCountInputElements() {
    return [...roundTypeList.querySelectorAll('.round-question-count-input')];
  }

  function defaultQuestionCountForRoundType(type) {
    if (type === 'wager') {
      return 1;
    }
    if (type === 'lightning') {
      return 8;
    }
    if (type === 'true-false') {
      return 10;
    }
    if (type === 'specialist') {
      return 4;
    }
    return 5;
  }

  function renderRoundTypeControls() {
    const requestedCount = Number(roundCountInput.value);
    if (!Number.isInteger(requestedCount)) {
      return;
    }
    const count = Math.max(1, Math.min(MAX_ROUND_COUNT, requestedCount));
    const existingConfigs = roundTypeSelectElements().map((select, index) => ({
      type: select.value,
      questionCount: Number(roundQuestionCountInputElements()[index]?.value),
    }));
    if (roundTypeSelectElements().length === count) {
      return;
    }

    roundTypeList.innerHTML = '';
    for (let round = 1; round <= count; round += 1) {
      const row = document.createElement('div');
      row.className = 'round-type-row';
      const label = document.createElement('span');
      label.textContent = `Round ${round}`;
      const select = document.createElement('select');
      select.className = 'pack-select round-type-select';
      select.dataset.round = String(round);
      [
        ['standard', 'Standard'],
        ['lightning', 'Lightning — half time'],
        ['double-points', 'Double Points'],
        ['true-false', 'True/False'],
        ['wager', 'Wager — points at risk'],
        ['specialist', 'Specialist subject'],
      ].forEach(([value, text]) => {
        const option = document.createElement('option');
        option.value = value;
        option.textContent = text;
        select.append(option);
      });
      select.value = normalizeRoundType(existingConfigs[round - 1]?.type);
      select.dataset.previousType = select.value;

      const countInput = document.createElement('input');
      countInput.className = 'pack-select round-question-count-input';
      countInput.type = 'number';
      countInput.min = '1';
      countInput.max = String(MAX_QUESTIONS_PER_ROUND);
      countInput.step = '1';
      countInput.setAttribute('aria-label', `Round ${round} question count`);
      const existingQuestionCount = Number(existingConfigs[round - 1]?.questionCount);
      countInput.value = String(
        Number.isInteger(existingQuestionCount) && existingQuestionCount >= 1 && existingQuestionCount <= MAX_QUESTIONS_PER_ROUND
          ? existingQuestionCount
          : defaultQuestionCountForRoundType(select.value),
      );

      select.addEventListener('input', () => {
        const previousType = select.dataset.previousType || 'standard';
        const previousDefault = defaultQuestionCountForRoundType(previousType);
        const countWasDefault = Number(countInput.value) === previousDefault;
        if (countInput.dataset.touched !== 'true' || countWasDefault) {
          countInput.value = String(defaultQuestionCountForRoundType(select.value));
        }
        select.dataset.previousType = select.value;
        updateCreateRoomButton();
      });
      countInput.addEventListener('input', () => {
        countInput.dataset.touched = 'true';
        updateCreateRoomButton();
      });
      row.append(label, select, countInput);
      roundTypeList.append(row);
    }
  }

  function configuredRoundConfigs(roundCount) {
    const countInputs = roundQuestionCountInputElements();
    return roundTypeSelectElements()
      .slice(0, roundCount)
      .map((select, index) => ({
        type: normalizeRoundType(select.value),
        questionCount: Number(countInputs[index]?.value),
      }));
  }

  function configuredRoundTypes(roundCount) {
    return configuredRoundConfigs(roundCount).map((config) => config.type);
  }

  function questionSelectionConfig() {
    if (!selectedPack) {
      return { error: 'Select a question pack.' };
    }
    if (usageLoadedForPack !== selectedPackId) {
      return { error: 'Pack usage is still loading.' };
    }

    const stats = usageStatsForSelectedPack();
    const roundCount = Number(roundCountInput.value);
    if (!Number.isInteger(roundCount) || roundCount < 1 || roundCount > MAX_ROUND_COUNT) {
      return { error: `Choose 1 to ${MAX_ROUND_COUNT} rounds for this game.`, stats };
    }

    const roundConfigs = configuredRoundConfigs(roundCount);
    if (roundConfigs.length !== roundCount) {
      return { error: 'Round types are still loading.', stats };
    }
    const invalidRoundIndex = roundConfigs.findIndex((config) => (
      !Number.isInteger(config.questionCount) || config.questionCount < 1 || config.questionCount > MAX_QUESTIONS_PER_ROUND
    ));
    if (invalidRoundIndex >= 0) {
      return { error: `Round ${invalidRoundIndex + 1} needs 1 to ${MAX_QUESTIONS_PER_ROUND} questions.`, stats };
    }

    const roundTypes = roundConfigs.map((config) => config.type);
    const specialistRoundCount = roundTypes.filter((type) => type === 'specialist').length;
    if (specialistRoundCount > 1) {
      return { error: 'Choose Specialist subject for only one round.', stats };
    }
    if (specialistRoundCount === 1 && !packHasSpecialistRound(selectedSpecialistPack)) {
      const detail = selectedSpecialistPackErrors[0] || 'Select specialist source packs containing at least two compatible subjects.';
      return { error: `Specialist sources are not ready: ${detail}`, stats };
    }
    if (specialistRoundCount === 1 && !specialistUsageLoadedForSelection()) {
      return { error: 'Specialist question usage is still loading.', stats };
    }

    const packRoundConfigs = roundConfigs.filter((config) => config.type !== 'specialist');
    const trueFalseQuestionCount = packRoundConfigs
      .filter((config) => config.type === 'true-false')
      .reduce((total, config) => total + config.questionCount, 0);
    const generalQuestionCount = packRoundConfigs
      .filter((config) => config.type !== 'true-false')
      .reduce((total, config) => total + config.questionCount, 0);
    const questionCount = trueFalseQuestionCount + generalQuestionCount;
    const unusedTrueFalseCount = stats.unusedEntries.filter((entry) => isTrueFalseQuestion(entry.question)).length;

    if (questionCount > 0 && stats.unused <= 0) {
      return { error: 'No unused questions remain in this pack. Reset usage or choose another pack.', stats };
    }
    if (trueFalseQuestionCount > unusedTrueFalseCount) {
      return { error: `True/False rounds need ${trueFalseQuestionCount} unused true/false questions, but only ${unusedTrueFalseCount} remain. Lower those round counts or reset usage.`, stats };
    }
    if (questionCount > stats.unused) {
      return { error: `Round counts need ${questionCount} unused pack questions, but only ${stats.unused} remain. Lower the round counts or reset usage.`, stats };
    }

    const specialistConfig = roundConfigs.find((config) => config.type === 'specialist');
    const specialistQuestionCount = specialistConfig?.questionCount || 0;
    if (specialistConfig) {
      const unusedSpecialistCount = specialistUnusedQuestionCount(
        selectedSpecialistPack,
        selectedSpecialistSubjectSources,
        specialistSourceIdsForSelection(),
      );
      if (specialistQuestionCount > unusedSpecialistCount) {
        return { error: `The specialist round needs ${specialistQuestionCount} unused questions per subject, but the fewest remaining is ${unusedSpecialistCount}. Lower the round count or reset specialist usage.`, stats };
      }
    }

    return {
      questionCount,
      specialistQuestionCount,
      roundCount,
      roundConfigs,
      roundTypes,
      stats,
      error: '',
    };
  }

  function renderPackUsageStatus() {
    if (!selectedPack) {
      questionUsageStatus.textContent = 'Pack usage loads after selecting a pack.';
      resetUsageButton.disabled = true;
      return;
    }
    if (usageLoadedForPack !== selectedPackId) {
      resetUsageButton.disabled = true;
      return;
    }

    const stats = usageStatsForSelectedPack();
    const selection = questionSelectionConfig();
    const roundTypes = selection.roundTypes || [];
    const specialistRoundCount = roundTypes.filter((type) => type === 'specialist').length;
    const selectionParts = [];
    if (!selection.error && selection.questionCount > 0) {
      selectionParts.push(`${selection.questionCount} pack questions`);
    }
    if (!selection.error && specialistRoundCount === 1) {
      selectionParts.push(`${selection.specialistQuestionCount} specialist questions per subject`);
    }
    const roundSummary = !selection.error && selection.roundConfigs
      ? selection.roundConfigs.map((config, index) => `R${index + 1} ${config.questionCount} ${roundTypeLabel(config.type)}`).join(' · ')
      : '';
    const selectedTotal = selectionParts.length > 0 ? ` Selecting ${selectionParts.join(' and ')}${roundSummary ? ` (${roundSummary})` : ''}.` : '';
    const specialistUsageText = specialistRoundCount === 1
      ? specialistUsageLoadedForSelection()
        ? ` Specialist sources: ${specialistUsedEntryCount()} used; fewest ${specialistUnusedQuestionCount(selectedSpecialistPack, selectedSpecialistSubjectSources, specialistSourceIdsForSelection())} unused in a subject.`
        : ' Specialist usage is loading.'
      : '';
    questionUsageStatus.textContent = `${stats.total} questions in pack — ${stats.used} used, ${stats.unused} unused.${selectedTotal}${specialistUsageText}${selection.error ? ` ${selection.error}` : ''}`;
    resetUsageButton.disabled = Boolean(activeRoomCode) || stats.used === 0;
  }

  function updateCreateRoomButton() {
    const selectionReady = Boolean(selectedPack) && questionSelectionConfig().error === '';
    createRoomButton.disabled = !(activeHostUser && selectedPack && !activeRoomCode && selectionReady);
    revealModeSelect.disabled = Boolean(activeRoomCode);
    automationModeSelect.disabled = Boolean(activeRoomCode);
    questionTimeLimitInput.disabled = Boolean(activeRoomCode);
    scoringModeSelect.disabled = Boolean(activeRoomCode);
    roundCountInput.disabled = Boolean(activeRoomCode);
    roundTypeSelectElements().forEach((select) => {
      select.disabled = Boolean(activeRoomCode);
    });
    roundQuestionCountInputElements().forEach((input) => {
      input.disabled = Boolean(activeRoomCode);
    });
    const hasSpecialistPacks = [...loadedPacks.entries()].some(([packId, pack]) => packContributesSpecialistSubjects(pack, packId));
    specialistPackSelect.disabled = !activeHostUser || Boolean(activeRoomCode) || !hasSpecialistPacks;
    resetUsageButton.disabled = Boolean(activeRoomCode) || !selectedPack || usageLoadedForPack !== selectedPackId || usageStatsForSelectedPack().used === 0;
    const selectedSpecialistSourceIds = specialistSourceIdsForSelection();
    const hasSpecialistUsage = specialistUsedEntryCount(selectedSpecialistSourceIds) > 0;
    resetSpecialistUsageButton.disabled = !activeHostUser
      || Boolean(activeRoomCode)
      || selectedSpecialistSourceIds.length === 0
      || !specialistUsageLoadedForSelection()
      || !hasSpecialistUsage;
    renderPackUsageStatus();
    updateGameControls();
  }

  async function loadSelectedPackUsage() {
    const token = ++usageLoadToken;
    selectedPackUsage = {};
    usageLoadedForPack = '';
    renderPackUsageStatus();
    updateCreateRoomButton();

    if (!activeHostUser || !selectedPackId) {
      return;
    }

    questionUsageStatus.textContent = 'Loading question usage…';
    try {
      const snapshot = await get(ref(firebaseDatabase, `hostPackUsage/${activeHostUser.uid}/${selectedPackId}`));
      if (token !== usageLoadToken) {
        return;
      }
      selectedPackUsage = snapshot.val() || {};
      usageLoadedForPack = selectedPackId;
      renderPackUsageStatus();
    } catch (error) {
      if (token === usageLoadToken) {
        questionUsageStatus.textContent = 'Question usage could not be loaded. Deploy the latest database rules.';
        showRoomError(friendlyDatabaseError(error));
      }
    } finally {
      if (token === usageLoadToken) {
        updateCreateRoomButton();
      }
    }
  }

  function updateSelectedPackStatus() {
    selectedPackId = packSelect.value;
    selectedPack = loadedPacks.get(selectedPackId) || null;
    if (!selectedPack) {
      packStatus.textContent = 'No pack selected.';
      usageLoadToken += 1;
      selectedPackUsage = {};
      usageLoadedForPack = '';
      renderPackUsageStatus();
      updateCreateRoomButton();
      return;
    }
    const specialistCount = specialistQuestionCount(selectedPack);
    const standardCount = selectedPack.questions?.length || 0;
    packStatus.textContent = specialistCount > 0
      ? `Selected “${selectedPack.title}” — ${standardCount} standard questions plus a ${specialistCount}-step specialist round. Correct answers remain host-only.`
      : `Selected “${selectedPack.title}” — ${standardCount} questions. Correct answers remain host-only.`;
    void loadSelectedPackUsage();
  }

  async function loadSelectedSpecialistPackUsage() {
    const token = ++specialistUsageLoadToken;
    const sourceIds = specialistSourceIdsForSelection();
    const usageKey = specialistUsageKeyForIds(sourceIds);
    specialistPackUsage = {};
    specialistUsageLoadedForKey = '';

    if (!activeHostUser || sourceIds.length === 0) {
      updateCreateRoomButton();
      return;
    }

    try {
      const snapshots = await Promise.all(sourceIds.map(async (packId) => [
        packId,
        (await get(ref(firebaseDatabase, `hostPackUsage/${activeHostUser.uid}/${packId}`))).val() || {},
      ]));
      if (token !== specialistUsageLoadToken) {
        return;
      }
      specialistPackUsage = Object.fromEntries(snapshots);
      specialistUsageLoadedForKey = usageKey;
    } catch (error) {
      if (token === specialistUsageLoadToken) {
        showRoomError(friendlyDatabaseError(error));
      }
    } finally {
      if (token === specialistUsageLoadToken) {
        updateCreateRoomButton();
      }
    }
  }

  function updateSelectedSpecialistPackStatus() {
    selectedSpecialistPackId = specialistPackSelect.value;
    const result = specialistPackResultForSelection(selectedSpecialistPackId);
    selectedSpecialistPack = result.valid ? result.pack : null;
    selectedSpecialistPackErrors = result.errors || [];
    selectedSpecialistSubjectSources = result.subjectSources || {};
    void loadSelectedSpecialistPackUsage();
    updateCreateRoomButton();
  }

  async function resetSelectedPackUsage() {
    if (!activeHostUser || !selectedPackId || activeRoomCode) {
      return;
    }
    if (!window.confirm(`Make all questions in “${selectedPack.title}” available again?\n\nQuiz-Time will forget which questions you have already used from this pack, so players may see questions repeated in future games.`)) {
      return;
    }

    resetUsageButton.disabled = true;
    resetUsageButton.textContent = 'Resetting…';
    try {
      await set(ref(firebaseDatabase, `hostPackUsage/${activeHostUser.uid}/${selectedPackId}`), null);
      selectedPackUsage = {};
      usageLoadedForPack = selectedPackId;
      showRoomError('');
      renderPackUsageStatus();
    } catch (error) {
      showRoomError(friendlyDatabaseError(error));
    } finally {
      resetUsageButton.textContent = 'Reset usage for selected pack';
      updateCreateRoomButton();
    }
  }

  async function resetSelectedSpecialistUsage() {
    const sourceIds = specialistSourceIdsForSelection();
    if (!activeHostUser || sourceIds.length === 0 || activeRoomCode) {
      return;
    }
    const sourceLabel = sourceIds.length === 1 ? 'the selected specialist source' : `all ${sourceIds.length} selected specialist sources`;
    if (!window.confirm(`Make all specialist questions in ${sourceLabel} available again?\n\nQuiz-Time will forget which specialist questions you have already used, so players may see questions repeated in future games.`)) {
      return;
    }

    resetSpecialistUsageButton.disabled = true;
    resetSpecialistUsageButton.textContent = 'Resetting…';
    try {
      const updates = Object.fromEntries(sourceIds.map((packId) => [
        `hostPackUsage/${activeHostUser.uid}/${packId}`,
        null,
      ]));
      await update(ref(firebaseDatabase), updates);
      sourceIds.forEach((packId) => {
        specialistPackUsage[packId] = {};
      });
      specialistUsageLoadedForKey = specialistUsageKeyForIds(sourceIds);
      showRoomError('');
    } catch (error) {
      showRoomError(friendlyDatabaseError(error));
    } finally {
      resetSpecialistUsageButton.textContent = 'Reset specialist source usage';
      updateCreateRoomButton();
    }
  }

  function packOperationError(error) {
    if (!error?.code && error?.message) {
      return error.message;
    }
    return friendlyDatabaseError(error);
  }

  async function loadQuestionPacks() {
    const token = ++packLoadToken;
    showPackError('');
    packStatus.textContent = 'Loading question packs…';
    packSelect.disabled = true;
    refreshPacksButton.disabled = true;
    importSamplePackButton.disabled = true;
    importPackFileButton.disabled = true;

    try {
      const snapshot = await get(ref(firebaseDatabase, 'questionPacks'));
      if (token !== packLoadToken) {
        return;
      }

      const rawPacks = snapshot.val() || {};
      const validPacks = [];
      const invalidPacks = [];
      loadedPacks.clear();

      Object.entries(rawPacks).forEach(([key, rawPack]) => {
        const result = validateQuestionPack(rawPack);
        if (result.valid) {
          validPacks.push([key, result.pack]);
          loadedPacks.set(key, result.pack);
        } else {
          invalidPacks.push([key, result.errors]);
        }
      });

      validPacks.sort(([, a], [, b]) => a.title.localeCompare(b.title));
      packSelect.innerHTML = '';
      specialistPackSelect.innerHTML = '';

      if (validPacks.length === 0) {
        selectedPackId = '';
        selectedPack = null;
        selectedSpecialistPackId = '';
        selectedSpecialistPack = null;
        selectedSpecialistPackErrors = [];
        selectedSpecialistSubjectSources = {};
        specialistPackUsage = {};
        specialistUsageLoadedForKey = '';
        specialistUsageLoadToken += 1;
        updateCreateRoomButton();
        const option = document.createElement('option');
        option.textContent = invalidPacks.length > 0 ? 'No valid packs' : 'No packs found';
        packSelect.append(option);
        packSelect.disabled = true;
        const specialistOption = document.createElement('option');
        specialistOption.textContent = invalidPacks.length > 0 ? 'No valid packs' : 'No packs found';
        specialistPackSelect.append(specialistOption);
        specialistPackSelect.disabled = true;
        packStatus.textContent = invalidPacks.length > 0
          ? 'Question packs were found but failed validation.'
          : 'No question packs exist yet. Import the sample pack or add one in Firebase.';
      } else {
        validPacks.forEach(([key, pack]) => {
          const option = document.createElement('option');
          option.value = key;
          option.textContent = `${pack.title} (${pack.questions?.length || 0} standard)`;
          packSelect.append(option);
        });
        packSelect.disabled = false;
        if (activeRoomCode && liveMeta?.packId && loadedPacks.has(liveMeta.packId)) {
          packSelect.value = liveMeta.packId;
        }

        const specialistPacks = validPacks.filter(([key, pack]) => packContributesSpecialistSubjects(pack, key));
        specialistPacks.forEach(([key, pack]) => {
          const embeddedSubjectCount = specialistSubjectEntries(pack).length;
          const option = document.createElement('option');
          option.value = key;
          option.textContent = embeddedSubjectCount > 0
            ? `${pack.title} (${embeddedSubjectCount} subjects)`
            : `${pack.title} (single subject)`;
          specialistPackSelect.append(option);
        });
        specialistPackSelect.disabled = specialistPacks.length === 0;
        if (specialistPacks.length === 0) {
          const option = document.createElement('option');
          option.textContent = 'No specialist-capable packs';
          specialistPackSelect.append(option);
          selectedSpecialistPackId = '';
          selectedSpecialistPack = null;
          selectedSpecialistPackErrors = [];
          selectedSpecialistSubjectSources = {};
          specialistPackUsage = {};
          specialistUsageLoadedForKey = '';
          specialistUsageLoadToken += 1;
        } else {
          const aggregateEntries = (() => {
            const namedEntries = specialistPacks.filter(([key, pack]) => isSpecialistNamedPack(pack, key));
            return namedEntries.length > 0 ? namedEntries : specialistPacks;
          })();
          const aggregateResult = combinedSpecialistPack(aggregateEntries);
          const allOption = document.createElement('option');
          allOption.value = ALL_SPECIALIST_SOURCES_VALUE;
          allOption.textContent = `All specialist packs (${specialistSubjectEntries(aggregateResult.pack).length} subjects)`;
          specialistPackSelect.prepend(allOption);

          const validValues = new Set([...specialistPackSelect.options].map((option) => option.value));
          const preferredIds = [
            selectedSpecialistPackId,
            specialistSelectionValueForMeta(liveMeta),
            ALL_SPECIALIST_SOURCES_VALUE,
          ];
          specialistPackSelect.value = preferredIds.find((packId) => packId && validValues.has(packId)) || ALL_SPECIALIST_SOURCES_VALUE;
        }

        updateSelectedPackStatus();
        updateSelectedSpecialistPackStatus();
      }

      if (invalidPacks.length > 0) {
        const details = invalidPacks
          .slice(0, 2)
          .map(([key, errors]) => `${key}: ${errors[0]}`)
          .join(' ');
        showPackError(`Malformed question pack data. ${details}`);
      }
      if (activeRoomCode) {
        renderLiveStage();
      }
    } catch (error) {
      if (token === packLoadToken) {
        packSelect.innerHTML = '';
        const option = document.createElement('option');
        option.textContent = 'Packs unavailable';
        packSelect.append(option);
        packSelect.disabled = true;
        packStatus.textContent = 'Question packs could not be loaded.';
        showPackError(friendlyDatabaseError(error));
      }
    } finally {
      if (token === packLoadToken) {
        refreshPacksButton.disabled = false;
        importSamplePackButton.disabled = false;
        importPackFileButton.disabled = false;
      }
    }
  }

  async function importSamplePack() {
    showPackError('');
    importSamplePackButton.disabled = true;
    importSamplePackButton.textContent = 'Importing…';

    try {
      const response = await fetch('question-packs/sample-brain-burst.json', { cache: 'no-store' });
      if (!response.ok) {
        throw new Error(`The bundled sample pack could not be loaded from this site. (HTTP ${response.status})`);
      }

      const samplePack = await response.json();
      const validation = validateQuestionPack(samplePack);
      if (!validation.valid) {
        throw new Error(`The bundled sample pack is malformed: ${validation.errors[0]}`);
      }

      const packId = validation.pack.id || 'sample-brain-burst';
      await set(ref(firebaseDatabase, `questionPacks/${packId}`), validation.pack);
      packStatus.textContent = `Imported “${validation.pack.title}”. Refreshing packs…`;
      await loadQuestionPacks();
      packSelect.value = packId;
      updateSelectedPackStatus();
    } catch (error) {
      showPackError(packOperationError(error));
    } finally {
      importSamplePackButton.disabled = false;
      importSamplePackButton.textContent = 'Import sample pack';
    }
  }

  async function importPackFiles() {
    const files = Array.from(importPackFileInput.files || []);
    if (files.length === 0) {
      return;
    }

    showPackError('');
    importPackFileButton.disabled = true;
    importPackFileButton.textContent = 'Importing…';

    try {
      const validatedPacks = [];
      for (const file of files) {
        let rawPack;
        try {
          rawPack = JSON.parse(await file.text());
        } catch {
          throw new Error(`“${file.name}” is not valid JSON.`);
        }

        const validation = validateQuestionPack(rawPack);
        if (!validation.valid) {
          throw new Error(`“${file.name}” is malformed: ${validation.errors[0]}`);
        }
        if (!validation.pack.id) {
          throw new Error(`“${file.name}” needs an id before it can be imported.`);
        }
        if (validatedPacks.some(([packId]) => packId === validation.pack.id)) {
          throw new Error(`Two selected files use the question-pack id “${validation.pack.id}”.`);
        }
        if (loadedPacks.has(validation.pack.id)) {
          throw new Error(`A stored pack already uses the id “${validation.pack.id}”. Open the pack manager to review or replace it safely.`);
        }
        validatedPacks.push([validation.pack.id, validation.pack]);
      }

      await update(
        ref(firebaseDatabase),
        Object.fromEntries(validatedPacks.map(([packId, pack]) => [`questionPacks/${packId}`, pack])),
      );

      packStatus.textContent = validatedPacks.length === 1
        ? `Imported “${validatedPacks[0][1].title}”. Refreshing packs…`
        : `Imported ${validatedPacks.length} question packs. Refreshing packs…`;
      await loadQuestionPacks();
      packSelect.value = validatedPacks[0][0];
      updateSelectedPackStatus();
    } catch (error) {
      showPackError(packOperationError(error));
    } finally {
      importPackFileInput.value = '';
      importPackFileButton.disabled = false;
      importPackFileButton.textContent = 'Import pack files';
    }
  }

  function renderLobbyPlayers(players) {
    const entries = Object.entries(players || {})
      .filter(([, player]) => player && typeof player.name === 'string')
      .sort(([, a], [, b]) => (a.joinedAt || 0) - (b.joinedAt || 0));

    playerRoster.innerHTML = '';
    for (let index = 0; index < maxPlayers; index += 1) {
      const entry = entries[index];
      const player = entry?.[1];
      const connected = player?.connected !== false;
      const slot = document.createElement('div');
      slot.className = 'player-slot';
      if (player) {
        slot.classList.add('player-slot--filled');
        if (!connected) {
          slot.classList.add('player-slot--offline');
        }
      }

      if (player) {
        slot.append(createAvatarImage(player, { className: 'avatar-image avatar-image--slot' }));
      } else {
        const emptyAvatar = document.createElement('span');
        emptyAvatar.className = 'avatar-image avatar-image--slot avatar-image--empty';
        emptyAvatar.setAttribute('aria-hidden', 'true');
        slot.append(emptyAvatar);
      }
      const label = document.createElement('span');
      label.textContent = `Player ${index + 1}${player && !connected ? ' · offline' : ''}`;
      const name = document.createElement('strong');
      name.textContent = player ? player.name : 'Waiting';
      slot.append(label, name);
      playerRoster.append(slot);
    }

    if ((liveMeta?.state || 'lobby') === 'specialist-select') {
      renderSpecialistSelectionBoard();
    } else if ((liveMeta?.state || 'lobby') === 'question' && isSpecialistQuestionIndex(currentQuestionIndex())) {
      renderSpecialistQuestionBoard();
    }
    renderRoomStatus();
    updateGameControls();
  }

  function currentQuestionIndex() {
    return Number.isInteger(liveMeta?.questionIndex) ? liveMeta.questionIndex : 0;
  }

  function activeRevealMode() {
    const mode = liveMeta?.revealMode || revealModeSelect.value;
    return ['question', 'round', 'game'].includes(mode) ? mode : 'question';
  }

  function activeAutomationMode() {
    const mode = liveMeta?.automationMode || automationModeSelect.value;
    return ['manual', 'questions', 'full'].includes(mode) ? mode : 'manual';
  }

  function configuredQuestionTimeLimit() {
    const rawValue = questionTimeLimitInput.value.trim();
    if (!rawValue) {
      return { seconds: null, error: '' };
    }

    const seconds = Number(rawValue);
    if (!Number.isInteger(seconds) || seconds < 5 || seconds > 120) {
      return { seconds: null, error: 'Enter a question timer from 5 to 120 seconds, or leave it blank to use pack timing.' };
    }
    return { seconds, error: '' };
  }

  function questionTimeLimitFor(publicQuestion, questionIndex = currentQuestionIndex()) {
    const override = liveMeta?.questionTimeLimitSeconds;
    const baseSeconds = Number.isInteger(override) && override >= 5 && override <= 120
      ? override
      : publicQuestion.timeLimitSeconds;
    return roundTypeForQuestionIndex(questionIndex) === 'lightning'
      ? Math.max(5, Math.floor(baseSeconds / 2))
      : baseSeconds;
  }

  function activeScoringMode(meta = liveMeta) {
    const mode = meta?.scoringMode;
    if (['speed', 'fixed'].includes(mode)) {
      return mode;
    }
    return meta ? 'fixed' : scoringModeSelect.value;
  }

  function questionRound(question) {
    return Number.isInteger(question?.round) && question.round > 0 ? question.round : 1;
  }

  function isFinalQuestion(questionIndex) {
    const totalQuestions = totalQuestionCount();
    return totalQuestions > 0 && questionIndex >= totalQuestions - 1;
  }

  function isRoundBoundary(questionIndex) {
    return questionLocationForIndex(questionIndex)?.lastInRound !== false;
  }

  function shouldRevealAfterQuestion(questionIndex) {
    if (roundTypeForQuestionIndex(questionIndex) === 'wager') {
      return true;
    }
    const location = questionLocationForIndex(questionIndex);
    const nextLocation = questionLocationForIndex(questionIndex + 1);
    if (nextLocation?.type === 'wager' && nextLocation.round !== location?.round) {
      return true;
    }
    const mode = activeRevealMode();
    if (mode === 'question') {
      return true;
    }
    if (mode === 'round') {
      return isRoundBoundary(questionIndex);
    }
    return isFinalQuestion(questionIndex);
  }

  function nextRevealIndex(meta = liveMeta) {
    if (Number.isInteger(meta?.nextRevealIndex)) {
      return meta.nextRevealIndex;
    }
    const questionIndex = Number.isInteger(meta?.questionIndex) ? meta.questionIndex : 0;
    return activeRevealMode() === 'question' ? questionIndex : 0;
  }

  function answersForCurrentQuestion() {
    return liveAnswers?.[currentQuestionIndex()] || {};
  }

  function answerHasSubmittedResponse(answer) {
    return Number.isInteger(answer?.choice) || Number.isFinite(Number(answer?.value));
  }

  function currentRevealQuestionIndex() {
    return Number.isInteger(liveReveal?.questionIndex)
      ? liveReveal.questionIndex
      : Number.isInteger(liveMeta?.revealIndex)
        ? liveMeta.revealIndex
        : currentQuestionIndex();
  }

  function correctIndexForPlayerAt(questionIndex, player) {
    if (!isSpecialistQuestionIndex(questionIndex)) {
      const packQuestion = questionForPlayerAt(packForActiveRoom(), questionIndex, player);
      return Number.isInteger(liveReveal?.correctIndex) && liveReveal?.questionIndex === questionIndex
        ? liveReveal.correctIndex
        : packQuestion?.correctIndex;
    }

    const packQuestion = questionForPlayerAt(packForActiveRoom(), questionIndex, player);
    const subjectReveal = liveSpecialistReveal?.[player?.specialistSubject];
    return Number.isInteger(subjectReveal?.correctIndex) && subjectReveal?.questionIndex === questionIndex
      ? subjectReveal.correctIndex
      : packQuestion?.correctIndex;
  }

  function closestNumberScopeUids(questionIndex, player, players, meta = liveMeta) {
    if (!isSpecialistQuestionIndex(questionIndex, meta)) {
      return null;
    }
    return Object.entries(players || {})
      .filter(([, otherPlayer]) => otherPlayer?.specialistSubject === player?.specialistSubject)
      .map(([uid]) => uid);
  }

  function answerIsWinning(uid, player, answer, question, questionAnswers, players, questionIndex, meta = liveMeta) {
    if (!answer || !question) {
      return false;
    }
    if (isClosestNumberQuestion(question)) {
      if (!Number.isFinite(Number(question.correctNumber)) || !Number.isFinite(Number(answer.value))) {
        return false;
      }
      const results = closestNumberResults(
        questionAnswers,
        question,
        closestNumberScopeUids(questionIndex, player, players, meta),
      );
      return results.winnerUids.has(uid);
    }
    return Number.isInteger(answer.choice) && answer.choice === question.correctIndex;
  }

  function analyzeCurrentReveal() {
    const questionIndex = currentRevealQuestionIndex();
    const answers = liveAnswers?.[questionIndex] || {};
    let submitted = 0;
    let correct = 0;
    const correctUids = [];

    Object.entries(answers).forEach(([uid, answer]) => {
      const player = livePlayers?.[uid];
      const question = questionForPlayerAt(packForActiveRoom(), questionIndex, player);
      const hasAnswer = isClosestNumberQuestion(question)
        ? Number.isFinite(Number(answer?.value))
        : Number.isInteger(answer?.choice);
      if (!hasAnswer) {
        return;
      }
      submitted += 1;
      if (answerIsWinning(uid, player, answer, question, answers, livePlayers, questionIndex)) {
        correct += 1;
        correctUids.push(uid);
      }
    });

    const entries = scoreEntries();
    const margin = entries.length > 1 ? Math.max(0, entries[0].total - entries[1].total) : 0;
    const totalQuestions = totalQuestionCount();
    const questionBreakdowns = Object.fromEntries(Object.keys(livePlayers || {}).map((uid) => [
      uid,
      liveScores?.[uid]?.breakdown?.questions || {},
    ]));
    const streaks = Object.fromEntries(Object.entries(questionBreakdowns).map(([uid, questions]) => {
      let streak = 0;
      for (let index = questionIndex; index >= 0; index -= 1) {
        if ((Number(questions[index]) || 0) <= 0) {
          break;
        }
        streak += 1;
      }
      return [uid, streak];
    }));
    const maxStreak = Math.max(0, ...Object.values(streaks));

    return {
      questionIndex,
      submitted,
      correct,
      correctUids,
      entries,
      margin,
      totalQuestions,
      streaks,
      maxStreak,
      lateGame: totalQuestions > 0 && questionIndex >= totalQuestions - 3,
    };
  }

  function calculateRevealOutcome() {
    const analysis = analyzeCurrentReveal();
    let submitted = analysis.submitted;
    let correct = analysis.correct;
    if (submitted === 0) {
      const distribution = arrayLikeToArray(liveReveal?.distribution) || [];
      const correctIndex = Number.isInteger(liveReveal?.correctIndex) ? liveReveal.correctIndex : null;
      if (correctIndex !== null && distribution.some((count) => Number(count) > 0)) {
        submitted = distribution.reduce((sum, count) => sum + (Number(count) || 0), 0);
        correct = Number(distribution[correctIndex]) || 0;
      }
    }
    if (submitted === 0) {
      return 'empty';
    }
    if (correct === submitted) {
      return 'correct';
    }
    if (correct > 0) {
      return 'mixed';
    }
    return 'wrong';
  }

  function revealCommentaryKey() {
    const analysis = analyzeCurrentReveal();
    if (analysis.submitted === 0) {
      return 'empty';
    }
    if (analysis.correct === analysis.submitted) {
      return 'clean-sweep';
    }
    if (analysis.correct === 0) {
      return 'no-correct';
    }
    if (analysis.entries.length > 1 && analysis.margin <= 500 && analysis.lateGame) {
      return 'close-game';
    }
    if (analysis.maxStreak >= 3) {
      return 'streak';
    }
    if (analysis.correct === 1 && analysis.submitted > 1) {
      return 'single-winner';
    }
    if (analysis.entries.length > 1 && analysis.margin >= 1500 && analysis.questionIndex >= 3) {
      return 'runaway-leader';
    }
    return 'mixed';
  }

  function finishCommentaryKey() {
    const entries = scoreEntries();
    if (entries.length === 0) {
      return '';
    }
    const topScore = entries[0].total;
    const winners = entries.filter((entry) => entry.total === topScore);
    if (winners.length > 1) {
      return 'finish-tie';
    }
    const margin = entries.length > 1 ? Math.max(0, entries[0].total - entries[1].total) : topScore;
    if (entries.length > 1 && margin <= 500) {
      return 'finish-close';
    }
    if (margin >= 1500 || (topScore > 0 && margin / topScore >= 0.5)) {
      return 'finish-decisive';
    }
    return 'finish-standard';
  }

  function commentaryMomentForKey(key) {
    if (['clean-sweep', 'streak', 'single-winner', 'finish-close', 'finish-decisive', 'finish-standard', 'finish-tie'].includes(key)) {
      return 'correct';
    }
    if (key === 'close-game') {
      return 'suspense';
    }
    if (key === 'empty') {
      return 'empty';
    }
    if (['no-correct', 'runaway-leader'].includes(key)) {
      return 'wrong';
    }
    return 'mixed';
  }

  function maybeAnnounceContextualCommentary(state) {
    const key = state === 'reveal'
      ? revealCommentaryKey()
      : state === 'finished'
        ? finishCommentaryKey()
        : '';
    if (!key) {
      return;
    }
    const contextIndex = state === 'reveal' ? currentRevealQuestionIndex() : 'final';
    const signature = `${activeRoomCode}:${state}:${contextIndex}:${key}`;
    if (signature === contextualCommentarySignature) {
      return;
    }
    const variant = commentaryVariant(key);
    if (!variant) {
      return;
    }

    contextualCommentarySignature = signature;
    void announceBuzz(variant.text, variant.audio);
    const moment = commentaryMomentForKey(key);
    activeMoment = moment;
    presenter.dataset.pose = moments[moment].pose;
    setPresenterImage(moments[moment].pose);
    restartTransition();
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

  function closestNumberResults(answerMap = {}, question = {}, uids = null) {
    const allowedUids = uids ? new Set(uids) : null;
    const correctNumber = Number(question?.correctNumber);
    const entries = Object.entries(answerMap || {})
      .filter(([uid, answer]) => (!allowedUids || allowedUids.has(uid)) && Number.isFinite(Number(answer?.value)))
      .map(([uid, answer]) => ({
        uid,
        value: Number(answer.value),
        submittedAt: Number(answer.submittedAt) || 0,
        difference: Math.abs(Number(answer.value) - correctNumber),
      }))
      .sort((a, b) => (a.difference - b.difference) || (a.submittedAt - b.submittedAt));
    const bestDifference = entries.length > 0 ? entries[0].difference : null;
    const winnerUids = new Set(entries
      .filter((entry) => Number.isFinite(bestDifference) && Math.abs(entry.difference - bestDifference) < 1e-9)
      .map((entry) => entry.uid));
    return { entries, bestDifference, winnerUids };
  }

  function numericRevealEntries(answerMap, players, question, uids = null) {
    const results = closestNumberResults(answerMap, question, uids);
    return results.entries.map((entry) => ({
      name: players?.[entry.uid]?.name || 'Player',
      avatarId: players?.[entry.uid]?.avatarId || '',
      avatarColor: players?.[entry.uid]?.avatarColor || '',
      value: entry.value,
      difference: entry.difference,
      winner: results.winnerUids.has(entry.uid),
    }));
  }

  function closestNumberFields(question, { includeCorrect = false } = {}) {
    return {
      type: 'closest-number',
      ...(includeCorrect ? { correctNumber: question.correctNumber } : {}),
      ...(Number.isFinite(question.minValue) ? { minValue: question.minValue } : {}),
      ...(Number.isFinite(question.maxValue) ? { maxValue: question.maxValue } : {}),
      ...(Number.isInteger(question.decimalPlaces) ? { decimalPlaces: question.decimalPlaces } : {}),
      ...(question.unit ? { unit: question.unit } : {}),
    };
  }

  function revealPayloadForQuestion(question, answersForQuestion, players, uids, extraFields = {}) {
    if (!question) {
      throw new Error('The correct answer for this question could not be loaded from the host-only pack.');
    }

    const numericQuestion = isClosestNumberQuestion(question);
    if (numericQuestion && !Number.isFinite(Number(question.correctNumber))) {
      throw new Error('The correct number for this question could not be loaded from the host-only pack.');
    }
    if (!numericQuestion && !Number.isInteger(question.correctIndex)) {
      throw new Error('The correct answer for this question could not be loaded from the host-only pack.');
    }

    const payload = {
      type: questionType(question),
      explanation: question.explanation || '',
      text: question.text,
      ...(question.image ? { image: { ...question.image } } : {}),
      ...extraFields,
    };

    if (numericQuestion) {
      const results = closestNumberResults(answersForQuestion, question, uids);
      Object.assign(payload, closestNumberFields(question, { includeCorrect: true }), {
        numericAnswers: numericRevealEntries(answersForQuestion, players, question, uids),
      });
      if (results.bestDifference !== null) {
        payload.winningDifference = results.bestDifference;
      }
    } else {
      Object.assign(payload, {
        correctIndex: question.correctIndex,
        options: question.options.map(publicOptionFor),
        distribution: distributionCounts(answersForQuestion, uids, question.options.length),
      });
    }

    return payload;
  }

  function renderNumericRevealList(target, numericAnswers, source, title = 'Closest-number answers') {
    target.innerHTML = '';
    const entries = arrayLikeToArray(numericAnswers) || [];
    if (entries.length === 0) {
      target.hidden = true;
      return;
    }
    const heading = document.createElement('h2');
    heading.textContent = title;
    target.append(heading);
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
      target.append(row);
    });
    target.hidden = false;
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

  function distributionCounts(answerMap = {}, uids = null, optionCount = 4) {
    const counts = Array.from({ length: optionCount }, () => 0);
    const allowedUids = uids ? new Set(uids) : null;
    Object.entries(answerMap || {}).forEach(([uid, answer]) => {
      if (allowedUids && !allowedUids.has(uid)) {
        return;
      }
      if (Number.isInteger(answer?.choice) && answer.choice >= 0 && answer.choice < counts.length) {
        counts[answer.choice] += 1;
      }
    });
    return counts;
  }

  function appendDistributionRows(target, distribution, correctIndex, binaryLabels = false) {
    const counts = arrayLikeToArray(distribution) || [];
    const total = counts.reduce((sum, count) => sum + (Number(count) || 0), 0);
    counts.slice(0, counts.length || 4).forEach((countValue, index) => {
      const count = Number(countValue) || 0;
      const percent = total > 0 ? Math.round((count / total) * 100) : 0;
      const row = document.createElement('div');
      row.className = 'distribution-row';
      row.style.setProperty('--row-index', index);
      row.style.setProperty('--row-delay', `${index * 70}ms`);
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
      target.append(row);
    });
  }

  function renderWagerResults(target, wagerResults) {
    target.innerHTML = '';
    const entries = arrayLikeToArray(wagerResults) || [];
    if (entries.length === 0) {
      target.hidden = true;
      return;
    }

    const heading = document.createElement('h2');
    heading.textContent = 'Wager results';
    target.append(heading);
    entries.forEach((entry) => {
      const row = document.createElement('div');
      row.className = 'wager-result-row';
      row.classList.toggle('is-winner', entry?.won === true);
      row.classList.toggle('is-loser', entry?.won !== true && Number(entry?.wager) > 0);
      const name = document.createElement('span');
      name.className = 'avatar-name';
      name.append(createAvatarImage(entry, { className: 'avatar-image avatar-image--tiny' }));
      const nameText = document.createElement('span');
      nameText.textContent = entry?.name || 'Player';
      name.append(nameText);
      const stake = document.createElement('strong');
      stake.textContent = `Stake ${(Number(entry?.wager) || 0).toLocaleString()}`;
      const points = document.createElement('span');
      points.className = 'wager-result-points';
      const pointValue = Number(entry?.points) || 0;
      points.textContent = `${pointValue >= 0 ? '+' : ''}${pointValue.toLocaleString()}`;
      row.append(name, stake, points);
      target.append(row);
    });
    target.hidden = false;
  }

  function renderAnswerDistribution(target, distribution, correctIndex, title = 'How players answered') {
    target.innerHTML = '';
    if (!distribution) {
      target.hidden = true;
      return;
    }
    const heading = document.createElement('h2');
    heading.textContent = title;
    target.append(heading);
    appendDistributionRows(target, distribution, correctIndex, questionType({ type: liveReveal?.type }) === 'true-false');
    target.hidden = false;
  }

  function renderSpecialistDistributions(target) {
    target.innerHTML = '';
    const heading = document.createElement('h2');
    heading.textContent = 'How players answered by subject';
    target.append(heading);
    let rendered = false;
    specialistSubjectEntries(specialistPackForActiveRoom()).forEach(([subjectId, subject]) => {
      const reveal = liveSpecialistReveal?.[subjectId];
      if (!reveal?.distribution) {
        return;
      }
      rendered = true;
      const subjectHeading = document.createElement('h3');
      subjectHeading.textContent = subject.title;
      target.append(subjectHeading);
      appendDistributionRows(target, reveal.distribution, reveal.correctIndex, questionType(reveal) === 'true-false');
    });
    target.hidden = !rendered;
  }

  function renderSpecialistNumericRevealLists(target) {
    target.innerHTML = '';
    let rendered = false;
    specialistSubjectEntries(specialistPackForActiveRoom()).forEach(([subjectId, subject]) => {
      const reveal = liveSpecialistReveal?.[subjectId];
      if (!reveal?.numericAnswers) {
        return;
      }
      const section = document.createElement('div');
      target.append(section);
      renderNumericRevealList(section, reveal.numericAnswers, reveal, subject.title);
      rendered = rendered || !section.hidden;
    });
    target.hidden = !rendered;
  }

  function wagerProgress() {
    const entries = connectedPlayerEntries();
    const answers = liveAnswers?.[currentQuestionIndex()] || {};
    const submitted = entries.filter(([uid]) => Number.isFinite(Number(answers?.[uid]?.wager))).length;
    return { expected: entries.length, submitted, entries, answers };
  }

  function answerProgress() {
    const questionIndex = currentQuestionIndex();
    const eligibleEntries = connectedPlayerEntries()
      .filter(([, player]) => !isSpecialistQuestionIndex(questionIndex) || playerHasValidSpecialistSubject(player));
    const expected = eligibleEntries.length;
    const eligibleUids = new Set(eligibleEntries.map(([uid]) => uid));
    const submitted = Object.entries(answersForCurrentQuestion()).filter(([uid, answer]) => eligibleUids.has(uid) && answerHasSubmittedResponse(answer)).length;
    return { expected, submitted, entries: eligibleEntries };
  }

  function renderAnswerProgress() {
    const { expected, submitted, entries } = answerProgress();
    const answers = answersForCurrentQuestion();
    hostAnswerCount.textContent = `${submitted} of ${expected}`;
    hostAnswerProgress.style.width = expected > 0 ? `${Math.min(100, (submitted / expected) * 100)}%` : '0%';
    if (hostAnswerAvatarTrack) {
      hostAnswerAvatarTrack.innerHTML = '';
    }
    entries.forEach(([uid, player]) => {
      const answered = answerHasSubmittedResponse(answers[uid]);
      const chip = document.createElement('span');
      chip.className = 'answer-avatar-chip';
      chip.classList.toggle('is-answered', answered);
      chip.title = `${player.name || 'Player'}: ${answered ? 'answered' : 'waiting'}`;
      chip.setAttribute('aria-label', chip.title);
      chip.append(createAvatarImage(player, { className: 'avatar-image avatar-image--tiny' }));
      hostAnswerAvatarTrack?.append(chip);
    });
  }

  function renderWagerSelectionBoard() {
    const { entries, answers } = wagerProgress();
    renderSpecialistRows(
      wagerSelectBoard,
      entries.map(([uid, player]) => {
        const wagered = Number.isFinite(Number(answers?.[uid]?.wager));
        return {
          label: player.name || 'Player',
          value: wagered ? 'Stake locked' : 'Choosing…',
          complete: wagered,
          player,
        };
      }),
    );
  }

  function renderSpecialistRows(target, rows) {
    target.innerHTML = '';
    rows.forEach(({ label, value, complete = false, player = null }) => {
      const row = document.createElement('div');
      row.className = 'specialist-board-row';
      row.classList.toggle('is-complete', complete);
      const labelElement = document.createElement('span');
      if (player) {
        labelElement.className = 'avatar-name';
        labelElement.append(createAvatarImage(player, { className: 'avatar-image avatar-image--tiny' }));
      }
      const labelText = document.createElement('span');
      labelText.textContent = label;
      labelElement.append(labelText);
      const valueElement = document.createElement('strong');
      valueElement.textContent = value;
      row.append(labelElement, valueElement);
      target.append(row);
    });
  }

  function renderSpecialistSelectionBoard() {
    setStageRoundType('specialist');
    renderSpecialistRows(
      specialistSelectBoard,
      connectedPlayerEntries().map(([, player]) => ({
        label: player.name || 'Player',
        value: playerHasValidSpecialistSubject(player) ? specialistTitle(player.specialistSubject) : 'Choosing…',
        complete: playerHasValidSpecialistSubject(player),
        player,
      })),
    );
  }

  function renderSpecialistQuestionBoard() {
    const answers = answersForCurrentQuestion();
    renderSpecialistRows(
      specialistQuestionBoard,
      connectedPlayerEntries().map(([uid, player]) => ({
        label: `${player.name || 'Player'} — ${specialistTitle(player.specialistSubject)}`,
        value: answerHasSubmittedResponse(answers[uid]) ? 'Answered' : 'Waiting',
        complete: answerHasSubmittedResponse(answers[uid]),
        player,
      })),
    );
  }

  function renderRoomStatus() {
    if (!activeRoomCode) {
      roomStatus.textContent = 'No live room.';
      return;
    }

    const connectedCount = connectedPlayerCount();
    const state = liveMeta?.state || 'lobby';
    if (state === 'question') {
      const { expected, submitted } = answerProgress();
      const questionIndex = currentQuestionIndex();
      const action = shouldRevealAfterQuestion(questionIndex) ? 'reveal early' : 'advance early';
      roomStatus.textContent = expected > 0 && submitted >= expected
        ? `All connected players have answered — you can ${action}.`
        : `Question ${questionIndex + 1} live — ${submitted}/${expected} answers submitted.`;
    } else if (state === 'specialist-select') {
      const selected = connectedPlayerEntries().filter(([, player]) => playerHasValidSpecialistSubject(player)).length;
      roomStatus.textContent = `Specialist selection — ${selected}/${connectedPlayerCount()} connected players ready.`;
    } else if (state === 'wager-select') {
      const { expected, submitted } = wagerProgress();
      roomStatus.textContent = `Wager selection — ${submitted}/${expected} connected players have staked.`;
    } else if (state === 'round-intro') {
      roomStatus.textContent = `Round ${liveMeta?.roundIntroRound || ''} introduction is playing.`;
    } else if (state === 'reveal') {
      roomStatus.textContent = `Room ${activeRoomCode} is revealing answers.`;
    } else if (state === 'finished') {
      roomStatus.textContent = `Room ${activeRoomCode} has finished.`;
    } else {
      roomStatus.textContent = `Room ${activeRoomCode} live — ${connectedCount}/${maxPlayers} players connected.`;
    }
  }

  function renderStageTimerCritical() {
    if (!stageCard) {
      return;
    }
    const critical = hostTimer.classList.contains('is-low') || hostWagerTimer.classList.contains('is-low');
    stageCard.classList.toggle('timer-critical', critical);
  }

  function renderWagerCountdown() {
    const endsAt = liveMeta?.wagerEndsAt;
    if (!activeRoomCode || liveMeta?.state !== 'wager-select' || !Number.isFinite(endsAt)) {
      hostWagerTimer.textContent = '—';
      hostWagerTimer.classList.remove('is-low');
      renderStageTimerCritical();
      hostWagerTimer.style.setProperty('--timer-progress-angle', '0deg');
      hostWagerTimer.setAttribute('aria-label', 'No active wager timer');
      return;
    }

    const remainingMs = Math.max(0, endsAt - serverNow());
    const remaining = Math.ceil(remainingMs / 1000);
    const progressAngle = Math.max(0, Math.min(1, remainingMs / (WAGER_SELECTION_SECONDS * 1000))) * 360;
    hostWagerTimer.textContent = String(remaining);
    hostWagerTimer.classList.toggle('is-low', remaining <= 5);
    renderStageTimerCritical();
    hostWagerTimer.style.setProperty('--timer-progress-angle', `${progressAngle}deg`);
    hostWagerTimer.setAttribute('aria-label', `${remaining} seconds remaining`);
  }

  function renderHostCountdown() {
    const endsAt = liveMeta?.questionEndsAt;
    if (!activeRoomCode || liveMeta?.state !== 'question' || !Number.isFinite(endsAt)) {
      hostTimer.textContent = '—';
      hostTimer.classList.remove('is-low');
      renderStageTimerCritical();
      hostTimer.style.setProperty('--timer-progress-angle', '0deg');
      hostTimer.setAttribute('aria-label', 'No active question timer');
      hostCountdownSoundKey = '';
      hostCountdownSecond = null;
      return;
    }

    const countdownKey = `${activeRoomCode}:${currentQuestionIndex()}`;
    if (hostCountdownSoundKey !== countdownKey) {
      hostCountdownSoundKey = countdownKey;
      hostCountdownSecond = null;
    }
    const remainingMs = Math.max(0, endsAt - serverNow());
    const remaining = Math.ceil(remainingMs / 1000);
    const configuredSeconds = Number(livePublicQuestion?.timeLimitSeconds);
    const totalMs = Number.isFinite(configuredSeconds) && configuredSeconds > 0
      ? configuredSeconds * 1000
      : Math.max(remainingMs, 1000);
    const progressAngle = Math.max(0, Math.min(1, remainingMs / totalMs)) * 360;
    hostTimer.textContent = String(remaining);
    hostTimer.classList.toggle('is-low', remaining <= 5);
    renderStageTimerCritical();
    hostTimer.style.setProperty('--timer-progress-angle', `${progressAngle}deg`);
    hostTimer.setAttribute('aria-label', `${remaining} seconds remaining`);
    if (hostCountdownSecond !== remaining) {
      if (remaining > 0 && remaining <= 5) {
        hostAudio.play('tick');
      } else if (remaining === 0 && hostCountdownSecond !== null) {
        hostAudio.play('timeup');
      }
      hostCountdownSecond = remaining;
    }
  }

  function renderHostRoundIntro() {
    const round = Number.isInteger(liveMeta?.roundIntroRound) ? liveMeta.roundIntroRound : 1;
    const type = normalizeRoundType(liveMeta?.roundIntroType || roundTypeForRound(round));
    const content = roundIntroContent(round, type);
    const roundCount = configuredRoundCount();
    roundIntroKicker.textContent = roundCount > 0 ? `Round ${round} of ${roundCount}` : `Round ${round}`;
    roundIntroTitle.textContent = content.title;
    roundIntroType.textContent = type === 'standard'
      ? 'Standard scoring'
      : type === 'specialist'
        ? 'Chosen subjects'
        : type === 'true-false'
          ? 'Binary answers'
          : type === 'wager'
            ? 'Points at risk'
            : `${roundTypeLabel(type)} rules`;
    roundIntroCopy.textContent = content.copy;
    roundIntroPanel.dataset.roundType = type;
    setStageRoundType(type);

    const announcementKey = `${activeRoomCode}:${currentQuestionIndex()}:${liveMeta?.roundIntroEndsAt || ''}`;
    if (hostRoundIntroAnnouncementKey !== announcementKey) {
      hostRoundIntroAnnouncementKey = announcementKey;
      setQuip(content.quip);
      hostAudio.play(`round-${type}`);
      void hostAudio.playVoiceClip(roundIntroAudioPath(round, type)).then((speaking) => {
        if (!speaking && liveMeta?.state === 'round-intro' && hostRoundIntroAnnouncementKey === announcementKey) {
          hostAudio.speak(content.quip, { rate: 1.02, pitch: 0.95 });
        }
      });
    }
  }

  function renderHostWagerSelection() {
    setStageRoundType('wager');
    const questionIndex = currentQuestionIndex();
    const location = questionLocationForIndex(questionIndex);
    const totalQuestions = totalQuestionCount();
    const round = location?.round || roundForStandardIndex(standardQuestionIndexFor(questionIndex));
    wagerProgressLabel.textContent = totalQuestions > 0
      ? `Round ${round} · Wager · Question ${questionIndex + 1} of ${totalQuestions}`
      : `Round ${round} · Wager`;
    renderWagerSelectionBoard();
    renderWagerCountdown();
  }

  function restartCssAnimation(element) {
    if (!element || reducedMotionQuery?.matches) {
      return;
    }
    element.classList.add('animation-reset');
    void element.offsetWidth;
    element.classList.remove('animation-reset');
  }

  function restartQuestionPresentation() {
    restartCssAnimation(hostQuestionText);
    hostOptionLabels.forEach((label) => {
      restartCssAnimation(label.closest('.answer-tile'));
    });
  }

  function renderHostQuestion() {
    const pack = packForActiveRoom();
    const totalQuestions = totalQuestionCount();
    const questionIndex = currentQuestionIndex();
    const specialistQuestion = isSpecialistQuestionIndex(questionIndex);
    const roundType = roundTypeForQuestionIndex(questionIndex);
    setStageRoundType(roundType);
    const nextQuestionPresentationKey = `${activeRoomCode}:${questionIndex}:${livePublicQuestion?.text || ''}`;
    if (questionPresentationKey !== nextQuestionPresentationKey) {
      questionPresentationKey = nextQuestionPresentationKey;
      restartQuestionPresentation();
    }

    if (specialistQuestion) {
      const location = questionLocationForIndex(questionIndex);
      const specialistStep = (location?.specialistStepIndex ?? 0) + 1;
      const roundPrefix = location?.round > 0 ? `Round ${location.round} · ` : '';
      questionProgressLabel.textContent = `${roundPrefix}Specialist · Question ${specialistStep} of ${specialistStepCount()}`;
      hostQuestionText.textContent = 'Players are answering their chosen specialist subjects.';
      answerGrid.hidden = true;
      hostNumberQuestionHint.hidden = true;
      specialistQuestionBoard.hidden = false;
      renderImageFrame(hostQuestionImageFrame, hostQuestionImage, hostQuestionImageCredit, null);
      questionMediaLayout.classList.toggle('question-media-layout--with-image', false);
      hostOptionLabels.forEach((label) => {
        const optionIndex = Number(label.dataset.hostOption);
        renderOptionWithImage(label, hostOptionImages[optionIndex], null);
      });
      renderSpecialistQuestionBoard();
    } else {
      const standardIndex = standardQuestionIndexFor(questionIndex);
      const options = orderedOptionValues(livePublicQuestion?.options);
      const round = Number.isInteger(livePublicQuestion?.round)
        ? livePublicQuestion.round
        : roundForStandardIndex(standardIndex);
      const roundTypeCopy = roundType === 'standard' ? '' : ` · ${roundTypeLabel(roundType)}`;
      questionProgressLabel.textContent = totalQuestions > 0
        ? `Round ${round}${roundTypeCopy} · Question ${questionIndex + 1} of ${totalQuestions}`
        : `Round ${round}${roundTypeCopy} · Question ${questionIndex + 1}`;
      hostQuestionText.textContent = livePublicQuestion?.text || 'Waiting for the question to load…';
      renderImageFrame(hostQuestionImageFrame, hostQuestionImage, hostQuestionImageCredit, livePublicQuestion?.image);
      questionMediaLayout.classList.toggle('question-media-layout--with-image', Boolean(livePublicQuestion?.image?.url));
      const numericQuestion = isClosestNumberQuestion(livePublicQuestion);
      const binaryQuestion = !numericQuestion && (questionType(livePublicQuestion) === 'true-false' || options.length === 2);
      answerGrid.hidden = numericQuestion;
      answerGrid.classList.toggle('answer-grid--binary', binaryQuestion);
      hostNumberQuestionHint.hidden = !numericQuestion;
      if (numericQuestion) {
        const rangeCopy = Number.isFinite(livePublicQuestion?.minValue) && Number.isFinite(livePublicQuestion?.maxValue)
          ? ` between ${formatNumberWithUnit(livePublicQuestion.minValue, livePublicQuestion)} and ${formatNumberWithUnit(livePublicQuestion.maxValue, livePublicQuestion)}`
          : '';
        hostNumberQuestionHint.textContent = `Players enter a number${rangeCopy} on their phones.`;
      }
      specialistQuestionBoard.hidden = true;
      hostOptionLabels.forEach((label) => {
        const optionIndex = Number(label.dataset.hostOption);
        const option = numericQuestion ? null : options[optionIndex];
        const tile = label.closest('.answer-tile');
        if (tile) {
          tile.hidden = !numericQuestion && !option;
          const letter = tile.querySelector('.answer-letter');
          if (letter) {
            letter.textContent = binaryQuestion ? ['T', 'F'][optionIndex] || '' : answerLetter(optionIndex);
          }
        }
        renderOptionWithImage(label, hostOptionImages[optionIndex], option);
      });
    }

    renderAnswerProgress();
    renderHostCountdown();
  }

  function answerLetter(index) {
    return String.fromCharCode(65 + index);
  }

  function scoreEntries() {
    return Object.entries(livePlayers || {})
      .filter(([, player]) => player && typeof player.name === 'string')
      .map(([uid, player]) => ({
        uid,
        name: player.name,
        avatarId: player.avatarId || '',
        avatarColor: player.avatarColor || '',
        joinedAt: player.joinedAt || 0,
        total: Number(liveScores?.[uid]?.total) || 0,
        lastAwarded: Number(liveScores?.[uid]?.lastAwarded) || 0,
        breakdown: liveScores?.[uid]?.breakdown || null,
      }))
      .sort((a, b) => (b.total - a.total) || (a.joinedAt - b.joinedAt));
  }

  function animateNumberText(element, from, to, duration = 900, delay = 0) {
    if (!Number.isFinite(from) || !Number.isFinite(to) || from === to || reducedMotionQuery?.matches) {
      element.textContent = (Number.isFinite(to) ? to : 0).toLocaleString();
      return;
    }

    const startedAt = performance.now() + delay;
    element.textContent = from.toLocaleString();
    element.classList.add('score--counting');
    const update = (now) => {
      if (!element.isConnected) {
        return;
      }
      const progress = Math.max(0, Math.min(1, (now - startedAt) / duration));
      const eased = 1 - Math.pow(1 - progress, 3);
      const value = Math.round(from + ((to - from) * eased));
      element.textContent = value.toLocaleString();
      if (progress < 1) {
        window.requestAnimationFrame(update);
      } else {
        element.textContent = to.toLocaleString();
        element.classList.remove('score--counting');
        element.classList.add('score--settled');
      }
    };
    window.requestAnimationFrame(update);
  }

  function renderAnimatedScore(scoreElement, entry, animationDelay = 260, inferLastAwarded = false) {
    const key = `${activeRoomCode}:${entry.uid}`;
    const previousTotal = animatedScoreTotals.get(key);
    animatedScoreTotals.set(key, entry.total);
    if (Number.isInteger(previousTotal) && previousTotal !== entry.total) {
      animateNumberText(scoreElement, previousTotal, entry.total, 900, animationDelay);
      return;
    }
    if (!Number.isInteger(previousTotal) && inferLastAwarded && entry.lastAwarded !== 0) {
      animateNumberText(scoreElement, entry.total - entry.lastAwarded, entry.total, 900, animationDelay);
      return;
    }
    scoreElement.textContent = entry.total.toLocaleString();
  }

  function renderLeaderboard(target) {
    const previousPositions = new Map(
      [...target.children].map((row) => [row.dataset.uid, row.getBoundingClientRect()]),
    );
    target.innerHTML = '';
    const renderedRows = [];
    const revealQuestionIndex = currentRevealQuestionIndex();
    const displayEntries = scoreEntries().map((entry) => {
      const questionEntries = Object.entries(entry.breakdown?.questions || {});
      if (questionEntries.length === 0) {
        return entry;
      }
      const totalThroughReveal = questionEntries.reduce((sum, [questionKey, points]) => (
        Number(questionKey) <= revealQuestionIndex ? sum + (Number(points) || 0) : sum
      ), 0);
      return {
        ...entry,
        total: totalThroughReveal,
        lastAwarded: Number(entry.breakdown?.questions?.[revealQuestionIndex]) || 0,
      };
    }).sort((a, b) => (b.total - a.total) || (a.joinedAt - b.joinedAt));
    displayEntries.forEach((entry, index) => {
      const row = document.createElement('li');
      row.dataset.uid = entry.uid;
      row.classList.toggle('leaderboard-row--moving', previousPositions.has(entry.uid));
      row.style.setProperty('--row-index', index);
      row.style.setProperty('--row-delay', `${index * 70}ms`);
      const rank = document.createElement('span');
      rank.className = 'rank';
      rank.textContent = String(index + 1);
      const name = document.createElement('span');
      name.className = 'avatar-name leaderboard-player';
      name.append(createAvatarImage(entry, { className: 'avatar-image avatar-image--leaderboard' }));
      const nameText = document.createElement('span');
      nameText.textContent = entry.name;
      name.append(nameText);
      const scoreWrap = document.createElement('span');
      scoreWrap.className = 'score-wrap';
      if (entry.lastAwarded !== 0) {
        const delta = document.createElement('span');
        delta.className = `score-delta ${entry.lastAwarded > 0 ? 'score-delta--positive' : 'score-delta--negative'}`;
        delta.textContent = `${entry.lastAwarded > 0 ? '+' : ''}${entry.lastAwarded.toLocaleString()}`;
        scoreWrap.append(delta);
      }
      const score = document.createElement('span');
      score.className = 'score';
      renderAnimatedScore(score, entry, 1250 + (index * 90), true);
      scoreWrap.append(score);
      row.append(rank, name, scoreWrap);
      target.append(row);
      renderedRows.push(row);
    });

    if (!reducedMotionQuery?.matches) {
      renderedRows.forEach((row) => {
        const previousPosition = previousPositions.get(row.dataset.uid);
        if (!previousPosition) {
          return;
        }
        const nextPosition = row.getBoundingClientRect();
        const verticalMovement = previousPosition.top - nextPosition.top;
        if (Math.abs(verticalMovement) > 2) {
          row.animate([
            { transform: `translateY(${verticalMovement}px)` },
            { transform: 'translateY(0)' },
          ], {
            duration: 430,
            easing: 'cubic-bezier(0.16, 1, 0.3, 1)',
          });
        }
      });
    }
  }

  function breakdownRoundEntries(breakdown) {
    const roundNumber = (key) => Number(key.startsWith('round-') ? key.slice(6) : key);
    return Object.keys(breakdown?.rounds || {})
      .sort((a, b) => {
        if (a === 'specialist') return -1;
        if (b === 'specialist') return 1;
        return roundNumber(a) - roundNumber(b);
      })
      .map((key) => {
        const roundNumber = key.startsWith('round-') ? key.slice(6) : key;
        const roundType = key === 'specialist' ? 'standard' : roundTypeForRound(Number(roundNumber));
        const typeCopy = roundType === 'standard' ? '' : ` ${roundTypeLabel(roundType)}`;
        return {
          label: key === 'specialist' ? 'Specialist' : `Round ${roundNumber}${typeCopy}`,
          points: Number(breakdown.rounds[key]) || 0,
        };
      });
  }

  function breakdownQuestionEntries(breakdown) {
    return Object.keys(breakdown?.questions || {})
      .sort((a, b) => Number(a) - Number(b))
      .map((key) => {
        const questionIndex = Number(key);
        return {
          label: isSpecialistQuestionIndex(questionIndex)
            ? `S${specialistStepIndexFor(questionIndex) + 1}`
            : `Q${standardQuestionIndexFor(questionIndex) + 1}`,
          points: Number(breakdown.questions[key]) || 0,
        };
      });
  }

  function appendBreakdownChips(target, entries) {
    entries.forEach((entry) => {
      const chip = document.createElement('span');
      chip.className = 'score-breakdown-chip';
      chip.textContent = `${entry.label} ${entry.points.toLocaleString()}`;
      target.append(chip);
    });
  }

  function competitionRanks(entries) {
    const ranks = new Map();
    let previousTotal = null;
    let currentRank = 0;
    entries.forEach((entry, index) => {
      if (entry.total !== previousTotal) {
        currentRank = index + 1;
        previousTotal = entry.total;
      }
      ranks.set(entry.uid, currentRank);
    });
    return ranks;
  }

  function ordinalPlaceLabel(rank) {
    const mod100 = rank % 100;
    const mod10 = rank % 10;
    const suffix = mod100 >= 11 && mod100 <= 13
      ? 'th'
      : mod10 === 1
        ? 'st'
        : mod10 === 2
          ? 'nd'
          : mod10 === 3
            ? 'rd'
            : 'th';
    return `${rank}${suffix} place`;
  }

  function renderFinalPodium(entries) {
    finalPodium.innerHTML = '';
    finalPodiumRest.innerHTML = '';
    if (entries.length === 0) {
      finalPodium.hidden = true;
      finalPodiumRest.hidden = true;
      return;
    }

    const topScore = entries[0]?.total || 0;
    const tiedWinners = entries.filter((entry) => entry.total === topScore);
    const displayEntries = tiedWinners.length > 1
      ? tiedWinners
      : [entries[1], entries[0], entries[2]].filter(Boolean);
    const shouldAnimate = finalPodiumAnimatedFor !== activeRoomCode;
    const ranks = competitionRanks(entries);
    finalPodium.style.setProperty('--podium-count', Math.max(1, displayEntries.length));

    displayEntries.forEach((entry, displayIndex) => {
      const rank = ranks.get(entry.uid) || 1;
      const isChampion = entry.total === topScore;
      const card = document.createElement('article');
      card.className = 'final-podium-card';
      card.classList.toggle('is-champion', isChampion);
      card.classList.toggle('is-runner-up', !isChampion && rank === 2);
      card.classList.toggle('is-third-place', !isChampion && rank === 3);
      const ceremonyDelay = tiedWinners.length > 1
        ? displayIndex * 120
        : isChampion
          ? 320
          : rank === 2
            ? 140
            : 0;
      card.style.setProperty('--podium-index', displayIndex);
      card.style.setProperty('--podium-delay', `${ceremonyDelay}ms`);

      const rankLabel = document.createElement('p');
      rankLabel.className = 'final-podium-rank';
      rankLabel.textContent = isChampion
        ? tiedWinners.length > 1 ? 'Joint winner' : 'Winner'
        : ordinalPlaceLabel(rank);

      const avatarWrap = document.createElement('div');
      avatarWrap.className = 'final-podium-avatar';
      avatarWrap.append(createAvatarImage(entry, { className: 'avatar-image avatar-image--podium' }));

      const name = document.createElement('strong');
      name.className = 'final-podium-name';
      name.textContent = entry.name;

      const score = document.createElement('span');
      score.className = 'final-podium-score';
      if (shouldAnimate) {
        animateNumberText(score, 0, entry.total, 980, 520 + ceremonyDelay);
      } else {
        score.textContent = entry.total.toLocaleString();
      }

      const pedestal = document.createElement('div');
      pedestal.className = 'final-podium-pedestal';
      const pedestalRank = document.createElement('span');
      pedestalRank.textContent = String(isChampion ? 1 : rank);
      pedestal.append(pedestalRank);

      card.append(rankLabel, avatarWrap, name, score, pedestal);
      finalPodium.append(card);
    });

    finalPodium.hidden = false;

    const displayedUids = new Set(displayEntries.map((entry) => entry.uid));
    const restEntries = entries.filter((entry) => !displayedUids.has(entry.uid));
    restEntries.forEach((entry, restIndex) => {
      const rank = ranks.get(entry.uid) || entries.indexOf(entry) + 1;
      const chip = document.createElement('div');
      chip.className = 'final-rest-chip';
      chip.style.setProperty('--row-delay', `${260 + restIndex * 65}ms`);
      const rankElement = document.createElement('span');
      rankElement.className = 'rank';
      rankElement.textContent = String(rank);
      const name = document.createElement('span');
      name.className = 'avatar-name final-rest-name';
      name.append(createAvatarImage(entry, { className: 'avatar-image avatar-image--small' }));
      const nameText = document.createElement('span');
      nameText.textContent = entry.name;
      name.append(nameText);
      const score = document.createElement('strong');
      score.textContent = entry.total.toLocaleString();
      chip.append(rankElement, name, score);
      finalPodiumRest.append(chip);
    });
    finalPodiumRest.hidden = restEntries.length === 0;

    if (shouldAnimate) {
      finalPodiumAnimatedFor = activeRoomCode;
    }
  }

  function renderFinalLeaderboard() {
    const entries = scoreEntries();
    renderFinalPodium(entries);
    const ranks = competitionRanks(entries);
    finalScoreDetails.hidden = entries.length === 0;
    finishedLeaderboard.innerHTML = '';
    entries.forEach((entry, index) => {
      const row = document.createElement('li');
      row.className = 'final-result-row';
      row.style.setProperty('--row-index', index);
      row.style.setProperty('--row-delay', `${index * 70}ms`);

      const main = document.createElement('div');
      main.className = 'final-result-main';
      const rank = document.createElement('span');
      rank.className = 'rank';
      rank.textContent = String(ranks.get(entry.uid) || index + 1);
      const name = document.createElement('span');
      name.className = 'final-result-name avatar-name leaderboard-player';
      name.append(createAvatarImage(entry, { className: 'avatar-image avatar-image--leaderboard' }));
      const finalNameText = document.createElement('span');
      finalNameText.textContent = entry.name;
      name.append(finalNameText);
      const score = document.createElement('span');
      score.className = 'score';
      renderAnimatedScore(score, entry);
      main.append(rank, name, score);
      row.append(main);

      const roundEntries = breakdownRoundEntries(entry.breakdown);
      if (roundEntries.length > 0) {
        const rounds = document.createElement('div');
        rounds.className = 'score-breakdown score-breakdown--rounds';
        appendBreakdownChips(rounds, roundEntries);
        row.append(rounds);
      }

      const questionEntries = breakdownQuestionEntries(entry.breakdown);
      if (questionEntries.length > 0) {
        const details = document.createElement('details');
        details.className = 'question-score-details';
        const summary = document.createElement('summary');
        summary.textContent = 'Question-by-question points';
        const questions = document.createElement('div');
        questions.className = 'score-breakdown score-breakdown--questions';
        appendBreakdownChips(questions, questionEntries);
        details.append(summary, questions);
        row.append(details);
      }

      finishedLeaderboard.append(row);
    });
  }

  function renderHostReveal() {
    const questionIndex = Number.isInteger(liveReveal?.questionIndex)
      ? liveReveal.questionIndex
      : Number.isInteger(liveMeta?.revealIndex)
        ? liveMeta.revealIndex
        : currentQuestionIndex();
    setStageRoundType(roundTypeForQuestionIndex(questionIndex));

    if (isSpecialistQuestionIndex(questionIndex)) {
      const rows = specialistSubjectEntries(specialistPackForActiveRoom()).map(([subjectId, subject]) => {
        const subjectReveal = liveSpecialistReveal?.[subjectId];
        const numericReveal = isClosestNumberQuestion(subjectReveal);
        const correctIndex = Number.isInteger(subjectReveal?.correctIndex) ? subjectReveal.correctIndex : null;
        const correctNumber = Number.isFinite(Number(subjectReveal?.correctNumber)) ? Number(subjectReveal.correctNumber) : null;
        const options = orderedOptionValues(subjectReveal?.options);
        return {
          label: subject.title,
          value: numericReveal
            ? correctNumber !== null
              ? formatNumberWithUnit(correctNumber, subjectReveal)
              : 'Revealing…'
            : Number.isInteger(correctIndex)
              ? questionType(subjectReveal) === 'true-false'
                ? options[correctIndex] ? optionText(options[correctIndex]) : 'Correct answer'
                : `${answerLetter(correctIndex)} — ${options[correctIndex] ? optionText(options[correctIndex]) : 'Correct answer'}`
              : 'Revealing…',
          complete: numericReveal ? correctNumber !== null : Number.isInteger(correctIndex),
        };
      });
      revealProgressLabel.textContent = `Specialist answer reveal — question ${specialistStepIndexFor(questionIndex) + 1}`;
      revealQuestionText.textContent = 'Players answered different questions from their chosen subjects.';
      renderImageFrame(hostRevealImageFrame, hostRevealImage, hostRevealImageCredit, null);
      revealMediaLayout.classList.toggle('reveal-media-layout--with-image', false);
      revealAnswerBox.hidden = true;
      specialistRevealBoard.hidden = false;
      revealExplanation.textContent = 'Correct answers for each specialist subject are shown below.';
      renderSpecialistRows(specialistRevealBoard, rows);
      renderSpecialistDistributions(hostAnswerDistribution);
      renderSpecialistNumericRevealLists(hostNumericRevealList);
      renderWagerResults(hostWagerResults, null);
      renderLeaderboard(revealLeaderboard);
      return;
    }

    const standardIndex = standardQuestionIndexFor(questionIndex);
    const packQuestion = selectedQuestionEntryAt(packForActiveRoom(), standardIndex)?.question;
    const numericQuestion = (liveReveal?.type || packQuestion?.type) === 'closest-number';
    const correctIndex = Number.isInteger(liveReveal?.correctIndex)
      ? liveReveal.correctIndex
      : packQuestion?.correctIndex;
    const correctNumber = Number.isFinite(Number(liveReveal?.correctNumber))
      ? Number(liveReveal.correctNumber)
      : Number.isFinite(Number(packQuestion?.correctNumber))
        ? Number(packQuestion.correctNumber)
        : null;
    const options = orderedOptionValues(liveReveal?.options || packQuestion?.options);

    revealProgressLabel.textContent = `Answer reveal — question ${questionIndex + 1}`;
    revealQuestionText.textContent = liveReveal?.text || packQuestion?.text || 'Question text unavailable';
    const revealImage = liveReveal?.image || packQuestion?.image;
    renderImageFrame(hostRevealImageFrame, hostRevealImage, hostRevealImageCredit, revealImage);
    revealMediaLayout.classList.toggle('reveal-media-layout--with-image', Boolean(revealImage?.url));
    revealAnswerBox.hidden = false;
    specialistRevealBoard.hidden = true;
    const nextRevealPresentationKey = `${activeRoomCode}:${questionIndex}:${liveMeta?.revealIndex ?? questionIndex}:${correctIndex ?? correctNumber ?? 'unknown'}`;
    if (revealPresentationKey !== nextRevealPresentationKey) {
      revealPresentationKey = nextRevealPresentationKey;
      restartCssAnimation(revealAnswerBox);
      restartCssAnimation(revealCorrectAnswer);
    }
    if (numericQuestion) {
      revealCorrectAnswer.textContent = correctNumber !== null
        ? formatNumberWithUnit(correctNumber, liveReveal || packQuestion)
        : 'Correct answer unavailable';
      renderAnswerDistribution(hostAnswerDistribution, null, null);
      renderNumericRevealList(hostNumericRevealList, liveReveal?.numericAnswers, liveReveal || packQuestion);
    } else {
      if (Number.isInteger(correctIndex)) {
        const correctText = options[correctIndex] ? optionText(options[correctIndex]) : 'Correct answer';
        const trueFalseReveal = questionType(liveReveal || packQuestion) === 'true-false';
        revealCorrectAnswer.textContent = trueFalseReveal ? correctText : `${answerLetter(correctIndex)} — ${correctText}`;
      } else {
        revealCorrectAnswer.textContent = 'Correct answer unavailable';
      }
      const distribution = liveReveal?.distribution || distributionCounts(liveAnswers?.[questionIndex], null, options.length || 4);
      renderAnswerDistribution(hostAnswerDistribution, distribution, correctIndex);
      renderNumericRevealList(hostNumericRevealList, null, liveReveal || packQuestion);
    }
    revealExplanation.textContent = liveReveal?.explanation || packQuestion?.explanation || 'No explanation is available for this question.';
    renderWagerResults(hostWagerResults, liveReveal?.wagerResults);
    renderLeaderboard(revealLeaderboard);
  }

  function renderHostFinished() {
    setStageRoundType('standard');
    const entries = scoreEntries();
    const topScore = entries[0]?.total || 0;
    const winners = entries.filter((entry) => entry.total === topScore);
    if (entries.length === 0) {
      finishedTitle.textContent = 'Quiz-Time finished.';
      finishedCopy.textContent = 'No players joined this room.';
    } else if (winners.length > 1) {
      finishedTitle.textContent = 'It is a tie at the top.';
      finishedCopy.textContent = `${winners.map((entry) => entry.name).join(' and ')} finished level on ${topScore.toLocaleString()} points.`;
    } else {
      finishedTitle.textContent = `${winners[0].name} wins Quiz-Time.`;
      finishedCopy.textContent = `${winners[0].name} finished with ${topScore.toLocaleString()} points.`;
    }
    renderFinalLeaderboard();
  }

  function renderLiveStage() {
    if (!activeRoomCode || !liveMeta) {
      renderRoomStatus();
      updateGameControls();
      return;
    }

    const state = liveMeta.state || 'lobby';
    const soundSignature = [
      activeRoomCode,
      state,
      liveMeta.questionIndex ?? 0,
      liveMeta.revealIndex ?? '',
      liveMeta.questionMode || '',
    ].join(':');
    if (hostSoundSignature !== soundSignature) {
      hostSoundSignature = soundSignature;
      hostAudio.startMusic();
      if (state === 'question' || state === 'wager-select') {
        hostAudio.play('question');
      } else if (state === 'reveal') {
        hostAudio.play('reveal');
      } else if (state === 'finished') {
        hostAudio.play('finish');
      }
      if ((state === 'reveal' || state === 'finished') && contextualCommentaryScheduledFor !== soundSignature) {
        contextualCommentaryScheduledFor = soundSignature;
        window.setTimeout(() => {
          if (hostSoundSignature === soundSignature && contextualCommentaryScheduledFor === soundSignature) {
            maybeAnnounceContextualCommentary(state);
          }
        }, state === 'reveal' ? 300 : 150);
      }
    }
    if (state === 'question') {
      showState('question');
      renderHostQuestion();
    } else if (state === 'wager-select') {
      showState('wager-select');
      renderHostWagerSelection();
    } else if (state === 'round-intro') {
      showState('round-intro');
      renderHostRoundIntro();
    } else if (state === 'specialist-select') {
      showState('specialist-select');
      renderSpecialistSelectionBoard();
    } else if (state === 'reveal') {
      showState('reveal');
      renderHostReveal();
    } else if (state === 'finished') {
      showState('finished');
      renderHostFinished();
    } else {
      showState('lobby');
    }

    renderRoomStatus();
    updateGameControls();
  }

  function updateGameControls() {
    const controls = controlsForActiveRoom();

    startGameButton.disabled = !(activeRoomCode && controls.canStart);
    startGameButton.textContent = controls.startLabel;
    revealAnswerButton.disabled = !(activeRoomCode && controls.canReveal);
    revealAnswerButton.textContent = controls.revealLabel;
    nextQuestionButton.disabled = !(activeRoomCode && controls.canAdvance);
    nextQuestionButton.textContent = controls.nextLabel;
    automationPauseButton.disabled = !(activeRoomCode && controls.canToggleAutomation);
    automationPauseButton.textContent = controls.automationLabel;
    endSessionButton.disabled = !activeRoomCode;
    deleteSessionButton.disabled = !activeRoomCode;

    syncPresentationControls();
  }

  async function finishGame() {
    if (!activeRoomCode) {
      return;
    }

    const now = serverNow();
    await update(ref(firebaseDatabase), {
      [`sessions/${activeRoomCode}/meta/state`]: 'finished',
      [`sessions/${activeRoomCode}/meta/questionEndsAt`]: null,
      [`sessions/${activeRoomCode}/meta/wagerEndsAt`]: null,
      [`sessions/${activeRoomCode}/meta/revealIndex`]: null,
      [`sessions/${activeRoomCode}/meta/revealThrough`]: null,
      [`sessions/${activeRoomCode}/meta/roundIntroRound`]: null,
      [`sessions/${activeRoomCode}/meta/roundIntroType`]: null,
      [`sessions/${activeRoomCode}/meta/roundIntroEndsAt`]: null,
      [`sessions/${activeRoomCode}/meta/updatedAt`]: now,
    });
    await updateSessionIndex(activeRoomCode, {
      updatedAt: now,
      finishedAt: now,
      cleanupAfter: sessionCleanupDeadline(now),
    });
  }

  function pointsForWinningAnswer(answer, timing, scoringMode) {
    if (scoringMode !== 'speed') {
      return 500;
    }

    const submittedAt = Number(answer?.submittedAt);
    const startedAt = Number(timing?.startedAt);
    const endsAt = Number(timing?.endsAt);
    if (!Number.isFinite(submittedAt) || !Number.isFinite(startedAt) || !Number.isFinite(endsAt) || endsAt <= startedAt) {
      return 500;
    }

    const durationMs = endsAt - startedAt;
    const remainingRatio = Math.min(1, Math.max(0, (endsAt - submittedAt) / durationMs));
    return 500 + Math.round(500 * remainingRatio);
  }

  function pointsForAnswer(uid, player, answer, question, questionAnswers, timing, scoringMode, questionIndex, players, meta = liveMeta, scoreBefore = 0) {
    const winning = answerIsWinning(uid, player, answer, question, questionAnswers, players, questionIndex, meta);
    if (roundTypeForQuestionIndex(questionIndex, meta) === 'wager') {
      const wager = normalizeWagerAmount(answer?.wager, wagerCapForScore(scoreBefore));
      if (wager <= 0) {
        return 0;
      }
      return winning ? wager : -wager;
    }
    if (!winning) {
      return 0;
    }
    const points = pointsForWinningAnswer(answer, timing, scoringMode);
    return roundTypeForQuestionIndex(questionIndex, meta) === 'double-points' ? points * 2 : points;
  }

  function scoreRoundKeyForQuestionIndex(questionIndex, meta = liveMeta) {
    const location = questionLocationForIndex(questionIndex, meta);
    if (location?.mode === 'specialist') {
      return location.round > 0 ? `round-${location.round}` : 'specialist';
    }
    return `round-${location?.round || roundForStandardIndex(standardQuestionIndexFor(questionIndex, meta), meta)}`;
  }

  function scoreUpdatesThrough(pack, players, answers, throughIndex, questionTiming = {}, scoringMode = 'fixed', meta = liveMeta) {
    const updates = {};
    const wagerResults = [];

    Object.entries(players || {}).forEach(([uid, player]) => {
      let total = 0;
      const questionPoints = {};
      const roundPoints = {};
      for (let index = 0; index <= throughIndex; index += 1) {
        const question = questionForPlayerAt(pack, index, player, meta);
        const answer = answers?.[index]?.[uid];
        const scoreBefore = total;
        const points = pointsForAnswer(
          uid,
          player,
          answer,
          question,
          answers?.[index],
          questionTiming?.[index],
          scoringMode,
          index,
          players,
          meta,
          scoreBefore,
        );
        total += points;
        questionPoints[String(index)] = points;
        const roundKey = scoreRoundKeyForQuestionIndex(index, meta);
        roundPoints[roundKey] = (roundPoints[roundKey] || 0) + points;

        if (index === throughIndex && roundTypeForQuestionIndex(index, meta) === 'wager') {
          wagerResults.push({
            uid,
            name: player?.name || 'Player',
            avatarId: player?.avatarId || '',
            avatarColor: player?.avatarColor || '',
            joinedAt: player?.joinedAt || 0,
            wager: normalizeWagerAmount(answer?.wager, wagerCapForScore(scoreBefore)),
            points,
            won: points > 0,
          });
        }
      }

      const lastAwarded = questionPoints[String(throughIndex)] || 0;
      updates[`sessions/${activeRoomCode}/scores/${uid}`] = {
        total,
        lastAwarded,
        breakdown: {
          questions: questionPoints,
          rounds: roundPoints,
        },
      };
    });

    wagerResults.sort((a, b) => (a.joinedAt - b.joinedAt) || a.name.localeCompare(b.name));
    return { updates, wagerResults };
  }

  async function revealQuestionAt(questionIndex, revealThrough) {
    if (!activeRoomCode) {
      return;
    }

    const pack = packForActiveRoom();
    const [playersSnapshot, answersSnapshot, metaSnapshot] = await Promise.all([
      get(ref(firebaseDatabase, `sessions/${activeRoomCode}/players`)),
      get(ref(firebaseDatabase, `sessions/${activeRoomCode}/answers`)),
      get(ref(firebaseDatabase, `sessions/${activeRoomCode}/meta`)),
    ]);
    const players = playersSnapshot.val() || {};
    const answers = answersSnapshot.val() || {};
    const sessionMeta = metaSnapshot.val() || liveMeta || {};
    const scoringResult = scoreUpdatesThrough(
      pack,
      players,
      answers,
      questionIndex,
      sessionMeta.questionTiming || {},
      activeScoringMode(sessionMeta),
      sessionMeta,
    );
    const specialistRevealItem = isSpecialistQuestionIndex(questionIndex, sessionMeta);
    const now = serverNow();
    const updates = {
      [`sessions/${activeRoomCode}/meta/state`]: 'reveal',
      [`sessions/${activeRoomCode}/meta/questionMode`]: specialistRevealItem ? 'specialist' : 'standard',
      [`sessions/${activeRoomCode}/meta/revealIndex`]: questionIndex,
      [`sessions/${activeRoomCode}/meta/revealThrough`]: revealThrough,
      [`sessions/${activeRoomCode}/meta/nextRevealIndex`]: questionIndex + 1,
      [`sessions/${activeRoomCode}/meta/questionEndsAt`]: null,
      [`sessions/${activeRoomCode}/meta/wagerEndsAt`]: null,
      [`sessions/${activeRoomCode}/meta/updatedAt`]: now,
    };

    if (specialistRevealItem) {
      const specialistReveals = {};
      const specialistStepIndex = specialistStepIndexFor(questionIndex, sessionMeta);
      specialistSubjectEntries(specialistPackForActiveRoom(sessionMeta))
        .filter(([subjectId]) => Object.values(players).some((player) => player?.specialistSubject === subjectId))
        .forEach(([subjectId, subject]) => {
        const question = subject.questions?.[specialistStepIndex];
        const subjectUids = Object.entries(players)
          .filter(([, player]) => player?.specialistSubject === subjectId)
          .map(([uid]) => uid);
        specialistReveals[subjectId] = revealPayloadForQuestion(
          question,
          answers?.[questionIndex],
          players,
          subjectUids,
          { questionIndex, title: subject.title },
        );
      });
      updates[`sessions/${activeRoomCode}/specialistReveal`] = specialistReveals;
      updates[`sessions/${activeRoomCode}/reveal`] = null;
    } else {
      const standardIndex = standardQuestionIndexFor(questionIndex, sessionMeta);
      const question = selectedQuestionEntryAt(pack, standardIndex, sessionMeta)?.question;
      updates[`sessions/${activeRoomCode}/reveal`] = revealPayloadForQuestion(
        question,
        answers?.[questionIndex],
        players,
        null,
        {
          questionIndex,
          round: roundForStandardIndex(standardIndex, sessionMeta),
          ...(scoringResult.wagerResults.length > 0 ? { wagerResults: scoringResult.wagerResults } : {}),
        },
      );
      updates[`sessions/${activeRoomCode}/specialistReveal`] = null;
    }

    Object.assign(updates, scoringResult.updates);

    await update(ref(firebaseDatabase), updates);
  }

  async function startRevealBatch(meta = liveMeta) {
    if (!activeRoomCode || meta?.state !== 'question') {
      return;
    }

    const revealThrough = Number.isInteger(meta.questionIndex) ? meta.questionIndex : 0;
    const firstRevealIndex = Math.min(nextRevealIndex(meta), revealThrough);
    await revealQuestionAt(firstRevealIndex, revealThrough);
  }

  function shouldIntroduceRoundQuestion(questionIndex) {
    return questionLocationForIndex(questionIndex)?.firstInRound === true;
  }

  async function startWagerSelection(questionIndex) {
    if (!activeRoomCode) {
      return;
    }

    const now = serverNow();
    await update(ref(firebaseDatabase), {
      [`sessions/${activeRoomCode}/publicQuestion`]: null,
      [`sessions/${activeRoomCode}/specialistPublicQuestions`]: null,
      [`sessions/${activeRoomCode}/reveal`]: null,
      [`sessions/${activeRoomCode}/specialistReveal`]: null,
      [`sessions/${activeRoomCode}/meta/state`]: 'wager-select',
      [`sessions/${activeRoomCode}/meta/questionMode`]: 'standard',
      [`sessions/${activeRoomCode}/meta/questionIndex`]: questionIndex,
      [`sessions/${activeRoomCode}/meta/questionKey`]: String(questionIndex),
      [`sessions/${activeRoomCode}/meta/questionEndsAt`]: null,
      [`sessions/${activeRoomCode}/meta/wagerEndsAt`]: now + (WAGER_SELECTION_SECONDS * 1000),
      [`sessions/${activeRoomCode}/meta/revealIndex`]: null,
      [`sessions/${activeRoomCode}/meta/revealThrough`]: null,
      [`sessions/${activeRoomCode}/meta/roundIntroRound`]: null,
      [`sessions/${activeRoomCode}/meta/roundIntroType`]: null,
      [`sessions/${activeRoomCode}/meta/roundIntroEndsAt`]: null,
      [`sessions/${activeRoomCode}/meta/updatedAt`]: now,
    });
  }

  async function startQuestionOrWager(questionIndex) {
    if (roundTypeForQuestionIndex(questionIndex) === 'wager') {
      await startWagerSelection(questionIndex);
      return;
    }
    await startQuestion(questionIndex);
  }

  async function startRoundIntro(questionIndex) {
    if (!activeRoomCode) {
      return;
    }

    const location = questionLocationForIndex(questionIndex);
    const round = location?.round || roundForStandardIndex(standardQuestionIndexFor(questionIndex));
    const roundType = location?.type || roundTypeForQuestionIndex(questionIndex);
    const now = serverNow();
    await update(ref(firebaseDatabase), {
      [`sessions/${activeRoomCode}/publicQuestion`]: null,
      [`sessions/${activeRoomCode}/specialistPublicQuestions`]: null,
      [`sessions/${activeRoomCode}/reveal`]: null,
      [`sessions/${activeRoomCode}/specialistReveal`]: null,
      [`sessions/${activeRoomCode}/meta/state`]: 'round-intro',
      [`sessions/${activeRoomCode}/meta/questionMode`]: location?.mode || 'standard',
      [`sessions/${activeRoomCode}/meta/questionIndex`]: questionIndex,
      [`sessions/${activeRoomCode}/meta/questionKey`]: null,
      [`sessions/${activeRoomCode}/meta/questionEndsAt`]: null,
      [`sessions/${activeRoomCode}/meta/wagerEndsAt`]: null,
      [`sessions/${activeRoomCode}/meta/roundIntroRound`]: round,
      [`sessions/${activeRoomCode}/meta/roundIntroType`]: roundType,
      [`sessions/${activeRoomCode}/meta/roundIntroEndsAt`]: now + ROUND_INTRO_MS,
      [`sessions/${activeRoomCode}/meta/revealIndex`]: null,
      [`sessions/${activeRoomCode}/meta/revealThrough`]: null,
      [`sessions/${activeRoomCode}/meta/updatedAt`]: now,
    });
  }

  async function startRoundFlow(questionIndex) {
    if (questionIndex >= totalQuestionCount()) {
      await finishGame();
      return;
    }

    const location = questionLocationForIndex(questionIndex);
    if (location?.mode === 'specialist' && location.firstInRound) {
      await startSpecialistSelection(questionIndex);
      return;
    }
    if (shouldIntroduceRoundQuestion(questionIndex)) {
      await startRoundIntro(questionIndex);
      return;
    }
    await startQuestionOrWager(questionIndex);
  }

  async function advanceGame(meta = liveMeta) {
    if (!activeRoomCode || !meta) {
      return;
    }

    const state = meta.state || 'lobby';
    const questionIndex = Number.isInteger(meta.questionIndex) ? meta.questionIndex : 0;
    if (state === 'specialist-select') {
      if (allConnectedPlayersSelected()) {
        if ((questionLocationForIndex(questionIndex, meta)?.round || 0) > 0) {
          await startRoundIntro(questionIndex);
        } else {
          void announceBuzz(BUZZ_INTRODUCTIONS.specialistStart.text, BUZZ_INTRODUCTIONS.specialistStart.audio);
          await startQuestion(questionIndex);
        }
      }
      return;
    }

    if (state === 'wager-select') {
      await startQuestion(questionIndex);
      return;
    }

    if (state === 'round-intro') {
      await startQuestionOrWager(questionIndex);
      return;
    }

    if (state === 'question') {
      if (shouldRevealAfterQuestion(questionIndex)) {
        await startRevealBatch(meta);
      } else {
        await startRoundFlow(questionIndex + 1);
      }
      return;
    }

    if (state === 'reveal') {
      const revealIndex = Number.isInteger(meta.revealIndex) ? meta.revealIndex : questionIndex;
      const revealThrough = Number.isInteger(meta.revealThrough) ? meta.revealThrough : questionIndex;
      if (revealIndex < revealThrough) {
        await revealQuestionAt(revealIndex + 1, revealThrough);
      } else if (questionIndex >= totalQuestionCount(meta) - 1) {
        await finishGame();
      } else {
        await startRoundFlow(questionIndex + 1);
      }
    }
  }

  async function startQuestion(questionIndex) {
    if (!activeRoomCode) {
      return;
    }

    const pack = packForActiveRoom();
    const specialistQuestion = isSpecialistQuestionIndex(questionIndex);
    let publicQuestion = null;
    let specialistPublicQuestions = null;
    let selectedEntry = null;
    const specialistUsageEntries = [];

    if (specialistQuestion) {
      specialistPublicQuestions = {};
      let stepTimeLimitSeconds = null;
      const specialistStepIndex = specialistStepIndexFor(questionIndex);
      const chosenSubjectIds = new Set(
        Object.values(livePlayers)
          .map((player) => player?.specialistSubject)
          .filter(Boolean),
      );
      specialistSubjectEntries(specialistPackForActiveRoom())
        .filter(([subjectId]) => chosenSubjectIds.has(subjectId))
        .forEach(([subjectId, subject]) => {
          const question = subject.questions?.[specialistStepIndex];
          if (!question) {
            throw new Error(`The specialist question for “${subject.title}” could not be loaded from the host-only pack.`);
          }
          stepTimeLimitSeconds = Math.max(stepTimeLimitSeconds || 0, question.timeLimitSeconds);
          const sourcePackId = specialistSourceIdForActiveSubject(subjectId);
          if (sourcePackId) {
            specialistUsageEntries.push({ sourcePackId, questionId: questionIdFor(question) });
          }
          specialistPublicQuestions[subjectId] = {
            index: questionIndex,
            title: subject.title,
            type: questionType(question),
            text: question.text,
            ...(isClosestNumberQuestion(question)
              ? closestNumberFields(question)
              : { options: question.options.map(publicOptionFor) }),
            ...(question.image ? { image: { ...question.image } } : {}),
            timeLimitSeconds: question.timeLimitSeconds,
          };
        });
      if (Object.keys(specialistPublicQuestions).length === 0) {
        throw new Error('No chosen specialist subjects are available for this question.');
      }
      publicQuestion = { timeLimitSeconds: stepTimeLimitSeconds };
    } else {
      const standardIndex = standardQuestionIndexFor(questionIndex);
      selectedEntry = selectedQuestionEntryAt(pack, standardIndex);
      publicQuestion = selectedEntry ? publicQuestionFor(pack, selectedEntry.sourceIndex) : null;
      if (!publicQuestion) {
        await finishGame();
        return;
      }
      publicQuestion = {
        ...publicQuestion,
        index: questionIndex,
        round: roundForStandardIndex(standardIndex),
      };
    }

    const now = serverNow();
    const effectiveTimeLimitSeconds = questionTimeLimitFor(publicQuestion, questionIndex);
    const questionEndsAt = now + (effectiveTimeLimitSeconds * 1000);
    const updates = {
      [`sessions/${activeRoomCode}/publicQuestion`]: specialistQuestion
        ? null
        : { ...publicQuestion, timeLimitSeconds: effectiveTimeLimitSeconds },
      [`sessions/${activeRoomCode}/specialistPublicQuestions`]: specialistQuestion
        ? Object.fromEntries(Object.entries(specialistPublicQuestions).map(([subjectId, question]) => [
          subjectId,
          { ...question, timeLimitSeconds: effectiveTimeLimitSeconds },
        ]))
        : null,
      [`sessions/${activeRoomCode}/reveal`]: null,
      [`sessions/${activeRoomCode}/specialistReveal`]: null,
      [`sessions/${activeRoomCode}/meta/state`]: 'question',
      [`sessions/${activeRoomCode}/meta/questionMode`]: specialistQuestion ? 'specialist' : 'standard',
      [`sessions/${activeRoomCode}/meta/questionIndex`]: questionIndex,
      [`sessions/${activeRoomCode}/meta/questionKey`]: String(questionIndex),
      [`sessions/${activeRoomCode}/meta/wagerEndsAt`]: null,
      [`sessions/${activeRoomCode}/meta/questionEndsAt`]: questionEndsAt,
      [`sessions/${activeRoomCode}/meta/questionTiming/${questionIndex}`]: {
        startedAt: now,
        endsAt: questionEndsAt,
        timeLimitSeconds: effectiveTimeLimitSeconds,
      },
      [`sessions/${activeRoomCode}/meta/revealIndex`]: null,
      [`sessions/${activeRoomCode}/meta/revealThrough`]: null,
      [`sessions/${activeRoomCode}/meta/roundIntroRound`]: null,
      [`sessions/${activeRoomCode}/meta/roundIntroType`]: null,
      [`sessions/${activeRoomCode}/meta/roundIntroEndsAt`]: null,
      [`sessions/${activeRoomCode}/meta/updatedAt`]: now,
    };

    if (specialistQuestion) {
      specialistUsageEntries.forEach(({ sourcePackId, questionId }) => {
        const existingUsage = specialistPackUsage[sourcePackId]?.[questionId];
        const usageValue = {
          firstShownAt: existingUsage?.firstShownAt || now,
          lastShownAt: now,
          roomCode: activeRoomCode,
        };
        updates[`hostPackUsage/${activeHostUser.uid}/${sourcePackId}/${questionId}`] = usageValue;
        specialistPackUsage[sourcePackId] = {
          ...(specialistPackUsage[sourcePackId] || {}),
          [questionId]: usageValue,
        };
      });
    } else if (selectedEntry) {
      const packId = liveMeta?.packId || selectedPackId;
      const existingUsage = selectedPackUsage[selectedEntry.id];
      const usageValue = {
        firstShownAt: existingUsage?.firstShownAt || now,
        lastShownAt: now,
        roomCode: activeRoomCode,
      };
      updates[`hostPackUsage/${activeHostUser.uid}/${packId}/${selectedEntry.id}`] = usageValue;
      if (packId === selectedPackId) {
        selectedPackUsage[selectedEntry.id] = usageValue;
      }
    }

    await update(ref(firebaseDatabase), updates);
  }

  async function startSpecialistSelection(questionIndex) {
    if (!activeRoomCode) {
      return;
    }

    const subjects = Object.fromEntries(
      specialistSubjectEntries(specialistPackForActiveRoom()).map(([subjectId, subject]) => [
        subjectId,
        { title: subject.title },
      ]),
    );
    const now = serverNow();
    void announceBuzz(BUZZ_INTRODUCTIONS.specialistChoice.text, BUZZ_INTRODUCTIONS.specialistChoice.audio);
    await update(ref(firebaseDatabase), {
      [`sessions/${activeRoomCode}/specialistSubjects`]: subjects,
      [`sessions/${activeRoomCode}/publicQuestion`]: null,
      [`sessions/${activeRoomCode}/specialistPublicQuestions`]: null,
      [`sessions/${activeRoomCode}/reveal`]: null,
      [`sessions/${activeRoomCode}/specialistReveal`]: null,
      [`sessions/${activeRoomCode}/meta/state`]: 'specialist-select',
      [`sessions/${activeRoomCode}/meta/questionMode`]: 'specialist',
      [`sessions/${activeRoomCode}/meta/questionIndex`]: questionIndex,
      [`sessions/${activeRoomCode}/meta/questionKey`]: null,
      [`sessions/${activeRoomCode}/meta/questionEndsAt`]: null,
      [`sessions/${activeRoomCode}/meta/wagerEndsAt`]: null,
      [`sessions/${activeRoomCode}/meta/revealIndex`]: null,
      [`sessions/${activeRoomCode}/meta/revealThrough`]: null,
      [`sessions/${activeRoomCode}/meta/roundIntroRound`]: null,
      [`sessions/${activeRoomCode}/meta/roundIntroType`]: null,
      [`sessions/${activeRoomCode}/meta/roundIntroEndsAt`]: null,
      [`sessions/${activeRoomCode}/meta/updatedAt`]: now,
    });
  }

  async function startGameFlow() {
    await startRoundFlow(0);
  }

  async function endActiveSession() {
    if (!activeRoomCode) {
      return;
    }

    const endingRoomCode = activeRoomCode;
    if ((liveMeta?.state || 'lobby') !== 'finished') {
      const now = serverNow();
      await update(ref(firebaseDatabase), {
        [`sessions/${endingRoomCode}/meta/state`]: 'finished',
        [`sessions/${endingRoomCode}/meta/questionEndsAt`]: null,
        [`sessions/${endingRoomCode}/meta/wagerEndsAt`]: null,
        [`sessions/${endingRoomCode}/meta/updatedAt`]: now,
      });
    }
    await updateSessionIndex(endingRoomCode, {
      updatedAt: serverNow(),
      finishedAt: serverNow(),
      cleanupAfter: sessionCleanupDeadline(),
    });

    resetRoomUi();
    roomStatus.textContent = `Room ${endingRoomCode} ended. Create a new room when ready.`;
  }

  async function deleteActiveSession() {
    if (!activeRoomCode) {
      return;
    }

    const deletingRoomCode = activeRoomCode;
    const presenceRef = ref(firebaseDatabase, `sessions/${deletingRoomCode}/hostPresence`);
    await onDisconnect(presenceRef).cancel().catch(() => {});
    await set(ref(firebaseDatabase, `sessions/${deletingRoomCode}`), null);
    await removeSessionIndex(deletingRoomCode);
    resetRoomUi({ writeHostPresence: false });
    roomStatus.textContent = `Room ${deletingRoomCode} data was deleted. Create a new room when ready.`;
  }

  function automationStepKey(meta) {
    if (!meta) {
      return '';
    }
    return [
      meta.state || 'lobby',
      meta.questionIndex ?? 0,
      meta.revealIndex ?? '',
      meta.revealThrough ?? '',
      meta.questionEndsAt ?? '',
      meta.wagerEndsAt ?? '',
      meta.roundIntroEndsAt ?? '',
    ].join(':');
  }

  async function runAutomationStep(stepKey, expectedMeta) {
    if (!activeRoomCode || automationActionInFlight) {
      return;
    }

    automationActionInFlight = true;
    try {
      const snapshot = await get(ref(firebaseDatabase, `sessions/${activeRoomCode}/meta`));
      if (automationStepKey(snapshot.val()) !== stepKey) {
        return;
      }
      await advanceGame(expectedMeta);
      automationRetryAt = 0;
    } catch (error) {
      if (automationLastStepKey === stepKey) {
        automationLastStepKey = '';
      }
      automationRetryAt = serverNow() + 5000;
      showRoomError(packOperationError(error));
    } finally {
      automationActionInFlight = false;
    }
  }

  function roundIntroStepKey(meta) {
    if (!meta) {
      return '';
    }
    return [meta.state || '', meta.questionIndex ?? 0, meta.roundIntroEndsAt ?? ''].join(':');
  }

  async function completeRoundIntro(stepKey) {
    if (!activeRoomCode || roundIntroActionInFlight) {
      return;
    }

    roundIntroActionInFlight = true;
    try {
      const snapshot = await get(ref(firebaseDatabase, `sessions/${activeRoomCode}/meta`));
      const meta = snapshot.val();
      if (roundIntroStepKey(meta) !== stepKey) {
        return;
      }
      await startQuestionOrWager(Number.isInteger(meta.questionIndex) ? meta.questionIndex : 0);
    } catch (error) {
      showRoomError(packOperationError(error));
    } finally {
      roundIntroActionInFlight = false;
    }
  }

  function maybeCompleteRoundIntro() {
    if (
      !activeRoomCode
      || !liveMeta
      || liveMeta.state !== 'round-intro'
      || liveMeta.automationPaused === true
      || roundIntroActionInFlight
    ) {
      return;
    }

    const endsAt = Number(liveMeta.roundIntroEndsAt);
    if (!Number.isFinite(endsAt) || serverNow() < endsAt) {
      return;
    }
    void completeRoundIntro(roundIntroStepKey(liveMeta));
  }

  function maybeAutomateGame() {
    maybeCompleteRoundIntro();
    const mode = activeAutomationMode();
    if (
      !activeRoomCode
      || !liveMeta
      || mode === 'manual'
      || liveMeta.automationPaused === true
      || automationActionInFlight
      || serverNow() < automationRetryAt
    ) {
      return;
    }

    if (totalQuestionCount() === 0) {
      return;
    }

    const state = liveMeta.state || 'lobby';
    const questionIndex = currentQuestionIndex();
    if (state === 'specialist-select') {
      const updatedAt = Number.isFinite(liveMeta.updatedAt) ? liveMeta.updatedAt : 0;
      if (!allConnectedPlayersSelected() || serverNow() < updatedAt + AUTOMATION_QUESTION_GAP_MS) {
        return;
      }
      const stepKey = automationStepKey(liveMeta);
      if (stepKey !== automationLastStepKey) {
        automationLastStepKey = stepKey;
        void runAutomationStep(stepKey, { ...liveMeta });
      }
      return;
    }

    if (state === 'wager-select') {
      const { expected, submitted, entries, answers } = wagerProgress();
      const latestWagerAt = Math.max(0, ...entries.map(([uid]) => Number(answers?.[uid]?.wageredAt) || 0));
      const allWagered = expected > 0 && submitted >= expected;
      const endsAt = Number(liveMeta.wagerEndsAt);
      const wageringExpired = Number.isFinite(endsAt) && serverNow() >= endsAt + AUTOMATION_QUESTION_GAP_MS;
      const readyAfterAllWagers = allWagered && serverNow() >= latestWagerAt + 1200;
      if (!readyAfterAllWagers && !wageringExpired) {
        return;
      }
      const stepKey = automationStepKey(liveMeta);
      if (stepKey !== automationLastStepKey) {
        automationLastStepKey = stepKey;
        void runAutomationStep(stepKey, { ...liveMeta });
      }
      return;
    }

    if (state === 'question') {
      const endsAt = liveMeta.questionEndsAt;
      if (!Number.isFinite(endsAt) || serverNow() < endsAt + AUTOMATION_QUESTION_GAP_MS) {
        return;
      }
      if (mode === 'full' || !shouldRevealAfterQuestion(questionIndex)) {
        const stepKey = automationStepKey(liveMeta);
        if (stepKey !== automationLastStepKey) {
          automationLastStepKey = stepKey;
          void runAutomationStep(stepKey, { ...liveMeta });
        }
      }
      return;
    }

    if (state !== 'reveal') {
      return;
    }

    const updatedAt = Number.isFinite(liveMeta.updatedAt) ? liveMeta.updatedAt : 0;
    const revealIndex = Number.isInteger(liveMeta.revealIndex) ? liveMeta.revealIndex : questionIndex;
    const revealThrough = Number.isInteger(liveMeta.revealThrough) ? liveMeta.revealThrough : questionIndex;
    const revealBatchComplete = revealIndex >= revealThrough;
    const finalReview = revealBatchComplete && questionIndex >= totalQuestionCount() - 1;
    const reviewPauseMs = finalReview ? AUTOMATION_FINAL_REVIEW_PAUSE_MS : AUTOMATION_REVIEW_PAUSE_MS;
    if (serverNow() < updatedAt + reviewPauseMs || hostAudio.isVoiceActive()) {
      return;
    }

    if (mode === 'full' || revealBatchComplete) {
      const stepKey = automationStepKey(liveMeta);
      if (stepKey !== automationLastStepKey) {
        automationLastStepKey = stepKey;
        void runAutomationStep(stepKey, { ...liveMeta });
      }
    }
  }

  async function toggleAutomationPaused() {
    if (!activeRoomCode) {
      return;
    }

    await update(ref(firebaseDatabase), {
      [`sessions/${activeRoomCode}/meta/automationPaused`]: liveMeta?.automationPaused !== true,
      [`sessions/${activeRoomCode}/meta/updatedAt`]: serverNow(),
    });
  }

  function controlMetaForActiveRoom() {
    return liveMeta && activeRoomCode
      ? {
        ...liveMeta,
        questionCount: standardQuestionCount(),
        specialistQuestionCount: specialistStepCount(),
      }
      : liveMeta;
  }

  function controlsForActiveRoom() {
    return hostControlAvailability(controlMetaForActiveRoom(), {
      connectedPlayerCount: activeRoomCode ? connectedPlayerCount() : 0,
      allPlayersSelected: activeRoomCode ? allConnectedPlayersSelected() : false,
    });
  }

  function metaRevision(meta) {
    const revision = Number(meta?.updatedAt);
    return Number.isFinite(revision) ? revision : 0;
  }

  async function acknowledgeHostCommand(roomCode, commandId, status, message = '') {
    await update(ref(firebaseDatabase), {
      [`sessions/${roomCode}/hostCommands/${commandId}/status`]: status,
      [`sessions/${roomCode}/hostCommands/${commandId}/processedAt`]: serverTimestamp(),
      [`sessions/${roomCode}/hostCommands/${commandId}/message`]: message || null,
    });
  }

  async function claimHostCommand(roomCode, commandId) {
    const commandRef = ref(firebaseDatabase, `sessions/${roomCode}/hostCommands/${commandId}`);
    const result = await runTransaction(commandRef, (current) => {
      if (!current) {
        return current;
      }
      const processingAge = serverNow() - (Number(current.processingAt) || 0);
      const staleProcessing = current.status === 'processing' && processingAge > 30000;
      if (current.status !== 'pending' && !staleProcessing) {
        return;
      }
      return {
        ...current,
        status: 'processing',
        processingAt: serverNow(),
      };
    });
    return result.committed && result.snapshot.val()?.status === 'processing';
  }

  async function executeHostCommand(roomCode, commandId, command) {
    const label = HOST_COMMAND_LABELS[command?.type] || 'Unknown command';
    if (!await claimHostCommand(roomCode, commandId)) {
      return;
    }
    try {
      if (!isHostCommandType(command?.type)) {
        await acknowledgeHostCommand(roomCode, commandId, 'ignored', 'Unknown remote-control command.');
        return;
      }

      if (!liveMeta || metaRevision(liveMeta) !== Number(command.expectedUpdatedAt)) {
        await acknowledgeHostCommand(roomCode, commandId, 'ignored', 'The room changed before the TV received this command. Try again.');
        return;
      }

      const controls = controlsForActiveRoom();
      const available = {
        'start-game': controls.canStart,
        advance: controls.canAdvance,
        reveal: controls.canReveal,
        'toggle-automation': controls.canToggleAutomation,
        'end-session': Boolean(activeRoomCode),
      }[command.type];
      if (!available) {
        await acknowledgeHostCommand(roomCode, commandId, 'ignored', 'That control is not available in the current game state.');
        return;
      }

      if (command.type === 'start-game') {
        if ((liveMeta?.state || 'lobby') === 'specialist-select') {
          await advanceGame();
        } else {
          await startGameFlow();
        }
      } else if (command.type === 'advance') {
        await advanceGame();
      } else if (command.type === 'reveal') {
        await startRevealBatch();
      } else if (command.type === 'toggle-automation') {
        await toggleAutomationPaused();
      } else if (command.type === 'end-session') {
        await endActiveSession();
      }

      await acknowledgeHostCommand(roomCode, commandId, 'completed');
    } catch (error) {
      const message = `${label} failed on the TV host. ${packOperationError(error)}`.slice(0, 160);
      try {
        await acknowledgeHostCommand(roomCode, commandId, 'error', message);
      } catch (acknowledgementError) {
        void acknowledgementError;
      }
      showRoomError(message);
    }
  }

  async function processHostCommands(roomCode = activeRoomCode) {
    if (!roomCode || roomCode !== activeRoomCode || !liveMeta || hostCommandProcessing) {
      return;
    }

    hostCommandProcessing = true;
    try {
      while (roomCode === activeRoomCode && liveMeta) {
        const snapshot = await get(ref(firebaseDatabase, `sessions/${roomCode}/hostCommands`));
        const pending = Object.entries(snapshot.val() || {})
          .filter(([, command]) => command && (command.status === 'pending' || (
            command.status === 'processing'
            && serverNow() - (Number(command.processingAt) || 0) > 30000
          )))
          .sort(([, a], [, b]) => (a.createdAt || 0) - (b.createdAt || 0));
        if (pending.length === 0) {
          break;
        }
        const [commandId, command] = pending[0];
        await executeHostCommand(roomCode, commandId, command);
      }
    } catch (error) {
      showRoomError(packOperationError(error));
    } finally {
      hostCommandProcessing = false;
    }
  }

  async function runQuestionAction(button, busyLabel, action) {
    showRoomError('');
    button.disabled = true;
    const originalLabel = button.textContent;
    button.textContent = busyLabel;

    try {
      await action();
    } catch (error) {
      showRoomError(packOperationError(error));
    } finally {
      button.textContent = originalLabel;
      updateGameControls();
    }
  }

  function joinUrlForRoom(roomCode) {
    return new URL(`play.html?room=${encodeURIComponent(roomCode)}`, window.location.href);
  }

  function remoteUrlForRoom(roomCode) {
    return new URL(`remote.html?room=${encodeURIComponent(roomCode)}`, window.location.href);
  }

  function updateRemoteLinkPanel(roomCode) {
    if (!remoteLinkPanel || !remoteLink) {
      return;
    }
    if (!roomCode) {
      remoteLinkPanel.hidden = true;
      remoteLink.href = 'remote.html';
      if (remoteLinkQr) {
        remoteLinkQr.hidden = true;
        remoteLinkQr.removeAttribute('src');
      }
      if (remoteLinkStatus) {
        remoteLinkStatus.textContent = '';
      }
      return;
    }

    const remoteUrl = remoteUrlForRoom(roomCode);
    remoteLinkPanel.hidden = false;
    remoteLink.href = remoteUrl.href;
    if (remoteLinkStatus) {
      remoteLinkStatus.textContent = `${remoteUrl.host}${remoteUrl.pathname}${remoteUrl.search}`;
    }
    if (remoteLinkQr && window.qrcode) {
      const qr = window.qrcode(0, 'M');
      qr.addData(remoteUrl.href);
      qr.make();
      remoteLinkQr.src = qr.createDataURL(4, 4);
      remoteLinkQr.hidden = false;
    }
  }

  function markHostPresence(roomCode, connected) {
    if (!roomCode) {
      return;
    }
    const presenceRef = ref(firebaseDatabase, `sessions/${roomCode}/hostPresence`);
    void set(presenceRef, {
      connected,
      updatedAt: serverTimestamp(),
    }).catch(() => {});
  }

  function activateRoom(roomCode) {
    activeRoomCode = roomCode;
    sessionIndexLastTouchedAt = 0;
    hostSoundSignature = '';
    hostCountdownSoundKey = '';
    hostCountdownSecond = null;
    hostAudio.startMusic();
    localStorage.setItem('quiz-time-active-room', roomCode);
    liveMeta = null;
    livePublicQuestion = null;
    livePlayers = {};
    liveAnswers = {};
    liveReveal = null;
    liveSpecialistPublicQuestions = {};
    liveSpecialistReveal = {};
    liveScores = {};
    animatedScoreTotals.clear();
    finalPodiumAnimatedFor = '';
    questionPresentationKey = '';
    revealPresentationKey = '';
    automationActionInFlight = false;
    automationRetryAt = 0;
    automationLastStepKey = '';
    contextualCommentarySignature = '';
    contextualCommentaryScheduledFor = '';
    revealOutcomeProvider = calculateRevealOutcome;
    if (previewStatesCard) {
      previewStatesCard.hidden = true;
    }

    const playerUrl = joinUrlForRoom(roomCode);
    lobbyRoomCode.textContent = roomCode;
    joinUrlElement.textContent = `${playerUrl.host}${playerUrl.pathname}${playerUrl.search}`;
    if (window.qrcode) {
      const qr = window.qrcode(0, 'M');
      qr.addData(playerUrl.href);
      qr.make();
      qrImage.src = qr.createDataURL(6, 4);
      qrImage.hidden = false;
      qrPlaceholderText.hidden = true;
    } else {
      qrImage.hidden = true;
      qrPlaceholderText.hidden = false;
      qrPlaceholderText.textContent = 'QR unavailable — use the printed join link';
    }
    showRoomError('');
    updateRemoteLinkPanel(roomCode);
    markHostPresence(roomCode, true);
    const presenceRef = ref(firebaseDatabase, `sessions/${roomCode}/hostPresence`);
    void onDisconnect(presenceRef).update({ connected: false }).catch(() => {});

    if (unsubscribePlayers) {
      unsubscribePlayers();
    }
    if (unsubscribeMeta) {
      unsubscribeMeta();
    }
    if (unsubscribePublicQuestion) {
      unsubscribePublicQuestion();
    }
    if (unsubscribeAnswers) {
      unsubscribeAnswers();
    }
    if (unsubscribeReveal) {
      unsubscribeReveal();
    }
    if (unsubscribeSpecialistPublicQuestions) {
      unsubscribeSpecialistPublicQuestions();
    }
    if (unsubscribeSpecialistReveal) {
      unsubscribeSpecialistReveal();
    }
    if (unsubscribeScores) {
      unsubscribeScores();
    }
    if (unsubscribeHostCommands) {
      unsubscribeHostCommands();
    }

    unsubscribePlayers = onValue(
      ref(firebaseDatabase, `sessions/${roomCode}/players`),
      (snapshot) => {
        livePlayers = snapshot.val() || {};
        renderLobbyPlayers(livePlayers);
      },
      (error) => showRoomError(friendlyDatabaseError(error)),
    );
    unsubscribeMeta = onValue(
      ref(firebaseDatabase, `sessions/${roomCode}/meta`),
      (snapshot) => {
        liveMeta = snapshot.val() || {};
        const roomThemeId = displayThemeFromMeta(liveMeta);
        const roomChristmasMode = roomThemeId === 'christmas';
        if (christmasModeToggle.checked !== roomChristmasMode) {
          christmasModeToggle.checked = roomChristmasMode;
        }
        storeDisplayTheme(localStorage, roomThemeId);
        applyHostDisplayTheme(roomThemeId);
        if (['question', 'round', 'game'].includes(liveMeta.revealMode)) {
          revealModeSelect.value = liveMeta.revealMode;
        }
        if (['manual', 'questions', 'full'].includes(liveMeta.automationMode)) {
          automationModeSelect.value = liveMeta.automationMode;
        }
        questionTimeLimitInput.value = Number.isInteger(liveMeta.questionTimeLimitSeconds)
          ? String(liveMeta.questionTimeLimitSeconds)
          : '';
        if (['speed', 'fixed'].includes(liveMeta.scoringMode)) {
          scoringModeSelect.value = liveMeta.scoringMode;
        }
        if (Number.isInteger(liveMeta.roundCount)) {
          roundCountInput.value = String(liveMeta.roundCount);
        } else if (Number.isInteger(liveMeta.roundSize) && Number.isInteger(liveMeta.questionCount)) {
          roundCountInput.value = String(Math.ceil(liveMeta.questionCount / liveMeta.roundSize));
        }
        renderRoundTypeControls();
        const storedRoundTypes = arrayLikeToArray(liveMeta.roundTypes) || [];
        const storedRoundConfigs = arrayLikeToArray(liveMeta.roundConfigs) || [];
        const fallbackRoundSize = Number.isInteger(liveMeta.roundSize)
          ? liveMeta.roundSize
          : Number.isInteger(liveMeta.questionCount) && Number.isInteger(liveMeta.roundCount) && liveMeta.roundCount > 0
            ? Math.max(1, Math.ceil(liveMeta.questionCount / liveMeta.roundCount))
            : null;
        const countInputs = roundQuestionCountInputElements();
        roundTypeSelectElements().forEach((select, index) => {
          select.value = normalizeRoundType(storedRoundConfigs[index]?.type || storedRoundTypes[index]);
          const storedQuestionCount = Number(storedRoundConfigs[index]?.questionCount);
          countInputs[index].value = String(
            Number.isInteger(storedQuestionCount) && storedQuestionCount >= 1
              ? storedQuestionCount
              : fallbackRoundSize || defaultQuestionCountForRoundType(select.value),
          );
        });
        renderLiveStage();
        touchSessionIndex(roomCode);
        void processHostCommands(roomCode);
      },
      (error) => showRoomError(friendlyDatabaseError(error)),
    );
    unsubscribePublicQuestion = onValue(
      ref(firebaseDatabase, `sessions/${roomCode}/publicQuestion`),
      (snapshot) => {
        livePublicQuestion = snapshot.val() || null;
        renderLiveStage();
      },
      (error) => showRoomError(friendlyDatabaseError(error)),
    );
    unsubscribeAnswers = onValue(
      ref(firebaseDatabase, `sessions/${roomCode}/answers`),
      (snapshot) => {
        liveAnswers = snapshot.val() || {};
        renderAnswerProgress();
        if ((liveMeta?.state || 'lobby') === 'question' && isSpecialistQuestionIndex(currentQuestionIndex())) {
          renderSpecialistQuestionBoard();
        }
        if ((liveMeta?.state || 'lobby') === 'wager-select') {
          renderWagerSelectionBoard();
        }
        renderRoomStatus();
        refreshBuzzReaction();
      },
      () => {
        liveAnswers = {};
        renderAnswerProgress();
      },
    );
    unsubscribeReveal = onValue(
      ref(firebaseDatabase, `sessions/${roomCode}/reveal`),
      (snapshot) => {
        liveReveal = snapshot.val() || null;
        renderLiveStage();
        refreshBuzzReaction();
      },
      () => {
        liveReveal = null;
      },
    );
    unsubscribeSpecialistPublicQuestions = onValue(
      ref(firebaseDatabase, `sessions/${roomCode}/specialistPublicQuestions`),
      (snapshot) => {
        liveSpecialistPublicQuestions = snapshot.val() || {};
        renderLiveStage();
      },
      () => {
        liveSpecialistPublicQuestions = {};
      },
    );
    unsubscribeSpecialistReveal = onValue(
      ref(firebaseDatabase, `sessions/${roomCode}/specialistReveal`),
      (snapshot) => {
        liveSpecialistReveal = snapshot.val() || {};
        renderLiveStage();
      },
      () => {
        liveSpecialistReveal = {};
      },
    );
    unsubscribeScores = onValue(
      ref(firebaseDatabase, `sessions/${roomCode}/scores`),
      (snapshot) => {
        liveScores = snapshot.val() || {};
        renderLiveStage();
      },
      () => {
        liveScores = {};
      },
    );
    unsubscribeHostCommands = onValue(
      ref(firebaseDatabase, `sessions/${roomCode}/hostCommands`),
      () => {
        void processHostCommands(roomCode);
      },
      (error) => showRoomError(friendlyDatabaseError(error)),
    );
    updateCreateRoomButton();
  }

  function resetRoomUi({ writeHostPresence = true } = {}) {
    roomRestoreToken += 1;
    const previousRoomCode = activeRoomCode;
    if (previousRoomCode && writeHostPresence) {
      const presenceRef = ref(firebaseDatabase, `sessions/${previousRoomCode}/hostPresence`);
      void onDisconnect(presenceRef).cancel().catch(() => {});
      markHostPresence(previousRoomCode, false);
    }
    if (unsubscribePlayers) {
      unsubscribePlayers();
      unsubscribePlayers = null;
    }
    if (unsubscribeMeta) {
      unsubscribeMeta();
      unsubscribeMeta = null;
    }
    if (unsubscribePublicQuestion) {
      unsubscribePublicQuestion();
      unsubscribePublicQuestion = null;
    }
    if (unsubscribeAnswers) {
      unsubscribeAnswers();
      unsubscribeAnswers = null;
    }
    if (unsubscribeReveal) {
      unsubscribeReveal();
      unsubscribeReveal = null;
    }
    if (unsubscribeSpecialistPublicQuestions) {
      unsubscribeSpecialistPublicQuestions();
      unsubscribeSpecialistPublicQuestions = null;
    }
    if (unsubscribeSpecialistReveal) {
      unsubscribeSpecialistReveal();
      unsubscribeSpecialistReveal = null;
    }
    if (unsubscribeScores) {
      unsubscribeScores();
      unsubscribeScores = null;
    }
    if (unsubscribeHostCommands) {
      unsubscribeHostCommands();
      unsubscribeHostCommands = null;
    }

    activeRoomCode = '';
    hostSoundSignature = '';
    hostRoundIntroAnnouncementKey = '';
    hostCountdownSoundKey = '';
    hostCountdownSecond = null;
    liveMeta = null;
    livePublicQuestion = null;
    livePlayers = {};
    liveAnswers = {};
    liveReveal = null;
    liveSpecialistPublicQuestions = {};
    liveSpecialistReveal = {};
    liveScores = {};
    animatedScoreTotals.clear();
    finalPodiumAnimatedFor = '';
    questionPresentationKey = '';
    revealPresentationKey = '';
    automationActionInFlight = false;
    automationRetryAt = 0;
    automationLastStepKey = '';
    roundIntroActionInFlight = false;
    hostCommandProcessing = false;
    contextualCommentarySignature = '';
    contextualCommentaryScheduledFor = '';
    revealOutcomeProvider = () => 'suspense';
    if (previewStatesCard) {
      previewStatesCard.hidden = false;
    }
    localStorage.removeItem('quiz-time-active-room');
    lobbyRoomCode.textContent = '------';
    joinUrlElement.textContent = 'Create a room to show the join link';
    qrImage.hidden = true;
    qrImage.removeAttribute('src');
    qrPlaceholderText.hidden = false;
    qrPlaceholderText.textContent = 'QR appears after room creation';
    updateRemoteLinkPanel('');
    renderEmptyRoster();
    roomStatus.textContent = 'No live room.';
    renderHostCountdown();
    showState('lobby');
    showRoomError('');
    if (selectedPack && activeHostUser) {
      void loadSelectedPackUsage();
    }
    updateCreateRoomButton();
  }

  qrImage.addEventListener('error', () => {
    qrImage.hidden = true;
    qrPlaceholderText.hidden = false;
    qrPlaceholderText.textContent = 'QR unavailable — use the printed join link';
  });

  copyRemoteLinkButton?.addEventListener('click', async () => {
    if (!remoteLink?.href) {
      return;
    }
    try {
      await navigator.clipboard.writeText(remoteLink.href);
      if (remoteLinkStatus) {
        remoteLinkStatus.textContent = 'Remote link copied.';
      }
    } catch (error) {
      void error;
      if (remoteLinkStatus) {
        remoteLinkStatus.textContent = remoteLink.href;
      }
    }
  });

  function generateRoomCode() {
    const alphabet = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
    const random = new Uint32Array(6);
    crypto.getRandomValues(random);
    return [...random].map((value) => alphabet[value % alphabet.length]).join('');
  }

  async function resumeActiveRoom(user) {
    const token = roomRestoreToken + 1;
    roomRestoreToken = token;
    const storedRoomCode = localStorage.getItem('quiz-time-active-room');
    if (!storedRoomCode || activeRoomCode) {
      return;
    }

    try {
      const snapshot = await get(ref(firebaseDatabase, `sessions/${storedRoomCode}/meta`));
      if (token !== roomRestoreToken) {
        return;
      }
      const meta = snapshot.val();
      if (snapshot.exists() && meta?.hostUid === user.uid) {
        activateRoom(storedRoomCode);
      } else {
        localStorage.removeItem('quiz-time-active-room');
      }
    } catch (error) {
      if (token === roomRestoreToken) {
        showRoomError(friendlyDatabaseError(error));
      }
    }
  }

  function shuffledEntries(entries) {
    const shuffled = [...entries];
    const random = new Uint32Array(Math.max(0, shuffled.length - 1));
    crypto.getRandomValues(random);
    for (let index = shuffled.length - 1; index > 0; index -= 1) {
      const swapIndex = random[shuffled.length - 1 - index] % (index + 1);
      [shuffled[index], shuffled[swapIndex]] = [shuffled[swapIndex], shuffled[index]];
    }
    return shuffled;
  }

  function allocateQuestionEntriesForRounds(roundConfigs, unusedEntries) {
    const allocations = roundConfigs.map(() => []);
    const allocatedIds = new Set();
    const trueFalsePool = shuffledEntries(unusedEntries.filter((entry) => isTrueFalseQuestion(entry.question)));
    let trueFalseCursor = 0;

    roundConfigs.forEach((config, roundIndex) => {
      if (config.type !== 'true-false') {
        return;
      }
      const selected = trueFalsePool.slice(trueFalseCursor, trueFalseCursor + config.questionCount);
      trueFalseCursor += config.questionCount;
      allocations[roundIndex] = selected;
      selected.forEach((entry) => allocatedIds.add(entry.id));
    });

    if (allocations.some((entries, index) => roundConfigs[index].type === 'true-false' && entries.length < roundConfigs[index].questionCount)) {
      return null;
    }

    const generalPool = shuffledEntries(unusedEntries.filter((entry) => !allocatedIds.has(entry.id)));
    let generalCursor = 0;
    roundConfigs.forEach((config, roundIndex) => {
      if (config.type === 'specialist' || config.type === 'true-false') {
        return;
      }
      const selected = generalPool.slice(generalCursor, generalCursor + config.questionCount);
      generalCursor += config.questionCount;
      allocations[roundIndex] = selected;
    });

    if (allocations.some((entries, index) => !['specialist', 'true-false'].includes(roundConfigs[index].type) && entries.length < roundConfigs[index].questionCount)) {
      return null;
    }
    return allocations;
  }

  function orderedQuestionEntriesForRounds(roundConfigs, allocations) {
    const ordered = [];
    roundConfigs.forEach((config, roundIndex) => {
      if (config.type !== 'specialist') {
        ordered.push(...(allocations?.[roundIndex] || []));
      }
    });
    return ordered;
  }

  async function createRoom() {
    if (!activeHostUser || !selectedPack || activeRoomCode) {
      return;
    }

    const timerConfig = configuredQuestionTimeLimit();
    if (timerConfig.error) {
      showRoomError(timerConfig.error);
      return;
    }

    const selection = questionSelectionConfig();
    if (selection.error) {
      showRoomError(selection.error);
      return;
    }

    const allocations = allocateQuestionEntriesForRounds(selection.roundConfigs, selection.stats.unusedEntries);
    const selectedEntries = orderedQuestionEntriesForRounds(selection.roundConfigs, allocations);
    if (!allocations || selectedEntries.length !== selection.questionCount) {
      showRoomError('Those rounds could not be filled from the unused questions. Lower the round counts or reset usage.');
      return;
    }
    const questionOrder = selectedEntries.map((entry) => entry.id);
    const includeSpecialistRound = selection.roundTypes.includes('specialist') && packHasSpecialistRound(selectedSpecialistPack);
    const specialistSourceIds = includeSpecialistRound ? specialistSourceIdsForSelection() : [];
    const specialistSample = includeSpecialistRound
      ? sampleSpecialistPackForRoom(
        selectedSpecialistPack,
        selection.specialistQuestionCount,
        selectedSpecialistSubjectSources,
        specialistSourceIds,
      )
      : null;
    if (includeSpecialistRound && specialistSourceIds.length === 0) {
      showRoomError('The selected specialist source packs could not be loaded. Refresh packs and try again.');
      return;
    }
    if (includeSpecialistRound && !specialistSample) {
      showRoomError('The selected specialist subjects could not be sampled. Refresh packs and try again.');
      return;
    }
    showRoomError('');
    createRoomButton.disabled = true;
    createRoomButton.textContent = 'Creating…';
    roomStatus.textContent = 'Creating a room…';

    try {
      for (let attempt = 0; attempt < 6; attempt += 1) {
        const roomCode = generateRoomCode();
        const indexedAt = serverNow();
        await writeSessionIndex(roomCode, {
          createdAt: indexedAt,
          updatedAt: indexedAt,
          cleanupAfter: sessionCleanupDeadline(indexedAt),
        });
        const result = await runTransaction(
          ref(firebaseDatabase, `sessions/${roomCode}/meta`),
          (current) => {
            if (current !== null) {
              return undefined;
            }
            return {
              hostUid: activeHostUser.uid,
              packId: selectedPackId,
              state: 'lobby',
              questionIndex: 0,
              revealMode: revealModeSelect.value,
              automationMode: automationModeSelect.value,
              automationPaused: false,
              ...displayThemePayload(christmasModeToggle.checked ? 'christmas' : 'standard'),
              scoringMode: scoringModeSelect.value,
              questionOrder,
              questionCount: questionOrder.length,
              roundCount: selection.roundCount,
              roundTypes: selection.roundTypes,
              roundConfigs: selection.roundConfigs,
              specialistEnabled: includeSpecialistRound,
              ...(includeSpecialistRound
                ? { specialistPackIds: Object.fromEntries(specialistSourceIds.map((packId) => [packId, true])) }
                : {}),
              ...(includeSpecialistRound && specialistSourceIds.length === 1 ? { specialistPackId: specialistSourceIds[0] } : {}),
              specialistQuestionCount: includeSpecialistRound ? selection.specialistQuestionCount : 0,
              ...(includeSpecialistRound ? { specialistQuestionOrder: specialistSample.questionOrder } : {}),
              ...(timerConfig.seconds === null ? {} : { questionTimeLimitSeconds: timerConfig.seconds }),
              nextRevealIndex: 0,
              maxPlayers,
              createdAt: Date.now(),
              updatedAt: Date.now(),
            };
          },
        );

        if (result.committed) {
          activateRoom(roomCode);
          announceLobbyIntroduction();
          return;
        }
        await removeSessionIndex(roomCode);
      }
      throw new Error('Could not allocate an unused room code. Try again.');
    } catch (error) {
      roomStatus.textContent = 'Room creation failed.';
      showRoomError(packOperationError(error));
    } finally {
      createRoomButton.textContent = 'Create room';
      updateCreateRoomButton();
    }
  }

  function bindGameControls(sourceButton, presentationButton, handler) {
    sourceButton.addEventListener('click', () => handler(sourceButton));
    presentationButton?.addEventListener('click', () => handler(presentationButton));
  }

  createRoomButton.addEventListener('click', () => {
    void unlockHostSound();
    void createRoom();
  });
  bindGameControls(startGameButton, presentationStartGameButton, (controlButton) => {
    const specialistSelection = (liveMeta?.state || 'lobby') === 'specialist-select';
    const specialistRound = specialistSelection || questionLocationForIndex(0)?.mode === 'specialist';
    void unlockHostSound().then((unlocked) => {
      if (unlocked && specialistRound) {
        hostAudio.play('start');
      }
    });
    const action = specialistSelection ? advanceGame : startGameFlow;
    void runQuestionAction(controlButton, 'Starting…', action);
  });
  bindGameControls(nextQuestionButton, presentationNextQuestionButton, (controlButton) => {
    void runQuestionAction(controlButton, 'Advancing…', advanceGame);
  });
  bindGameControls(revealAnswerButton, presentationRevealAnswerButton, (controlButton) => {
    void runQuestionAction(controlButton, 'Revealing…', startRevealBatch);
  });
  bindGameControls(automationPauseButton, presentationAutomationPauseButton, (controlButton) => {
    const busyLabel = liveMeta?.automationPaused === true ? 'Resuming…' : 'Pausing…';
    void runQuestionAction(controlButton, busyLabel, toggleAutomationPaused);
  });
  bindGameControls(endSessionButton, presentationEndSessionButton, (controlButton) => {
    void runQuestionAction(controlButton, 'Ending…', endActiveSession);
  });
  deleteSessionButton.addEventListener('click', () => {
    if (!activeRoomCode || !window.confirm(`Delete all data for room ${activeRoomCode}? Players will lose this room and its results. This cannot be undone.`)) {
      return;
    }
    void runQuestionAction(deleteSessionButton, 'Deleting…', deleteActiveSession);
  });

  window.setInterval(() => {
    renderHostCountdown();
    renderWagerCountdown();
    maybeAutomateGame();
  }, 100);

  window.setInterval(() => {
    void cleanupExpiredSessions();
  }, SESSION_CLEANUP_INTERVAL_MS);

  packSelect.addEventListener('change', updateSelectedPackStatus);
  specialistPackSelect.addEventListener('change', updateSelectedSpecialistPackStatus);
  refreshPacksButton.addEventListener('click', () => {
    void loadQuestionPacks();
  });
  importSamplePackButton.addEventListener('click', () => {
    void importSamplePack();
  });
  importPackFileButton.addEventListener('click', () => {
    importPackFileInput.click();
  });
  importPackFileInput.addEventListener('change', () => {
    void importPackFiles();
  });
  renderRoundTypeControls();
  roundCountInput.addEventListener('input', () => {
    renderRoundTypeControls();
    updateCreateRoomButton();
  });
  resetUsageButton.addEventListener('click', () => {
    void resetSelectedPackUsage();
  });
  resetSpecialistUsageButton.addEventListener('click', () => {
    void resetSelectedSpecialistUsage();
  });

  onAuthStateChanged(firebaseAuth, (user) => {
    const signedIn = Boolean(user && !user.isAnonymous);
    activeHostUser = signedIn ? user : null;
    hostSigninForm.hidden = signedIn;
    googleSigninButton.hidden = signedIn;
    signoutButton.hidden = !signedIn;

    if (signedIn) {
      const identity = user.email || 'Host account';
      setDiagnostic(authDiagnostic, `Signed in: ${identity}`, 'good');
      setDiagnostic(uidDiagnostic, shortUid(user.uid), 'good');
      showHostAuthError('');
      void resumeActiveRoom(user);
      void loadQuestionPacks();
      void cleanupExpiredSessions(user);
    } else {
      packLoadToken += 1;
      usageLoadToken += 1;
      selectedPackId = '';
      selectedPack = null;
      selectedSpecialistPackId = '';
      selectedSpecialistPack = null;
      selectedSpecialistPackErrors = [];
      selectedSpecialistSubjectSources = {};
      selectedPackUsage = {};
      specialistPackUsage = {};
      specialistUsageLoadedForKey = '';
      specialistUsageLoadToken += 1;
      usageLoadedForPack = '';
      resetRoomUi();
      resetQuestionPackUi();
      if (user?.isAnonymous) {
        setDiagnostic(authDiagnostic, 'Host sign-in required', 'warning');
        setDiagnostic(uidDiagnostic, 'None');
      } else {
        setDiagnostic(authDiagnostic, 'Signed out', 'warning');
        setDiagnostic(uidDiagnostic, 'None');
      }
    }
  });

  onValue(
    ref(firebaseDatabase, '.info/connected'),
    (snapshot) => {
      const connected = snapshot.val() === true;
      setDiagnostic(databaseDiagnostic, connected ? 'Connected' : 'Disconnected', connected ? 'good' : 'warning');
    },
    (error) => {
      setDiagnostic(databaseDiagnostic, error.message, 'error');
    },
  );

  onValue(ref(firebaseDatabase, '.info/serverTimeOffset'), (snapshot) => {
    serverTimeOffset = Number(snapshot.val()) || 0;
  });

  hostSigninForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    showHostAuthError('');
    emailSigninButton.disabled = true;
    emailSigninButton.textContent = 'Signing in…';
    setDiagnostic(authDiagnostic, 'Signing in', 'warning');

    try {
      await signInWithEmailAndPassword(firebaseAuth, hostEmailInput.value.trim(), hostPasswordInput.value);
      hostPasswordInput.value = '';
    } catch (error) {
      setDiagnostic(authDiagnostic, 'Sign-in failed', 'error');
      showHostAuthError(friendlyAuthError(error));
    } finally {
      emailSigninButton.disabled = false;
      emailSigninButton.textContent = 'Sign in';
    }
  });

  googleSigninButton.addEventListener('click', async () => {
    showHostAuthError('');
    googleSigninButton.disabled = true;

    try {
      await signInWithPopup(firebaseAuth, new GoogleAuthProvider());
    } catch (error) {
      showHostAuthError(friendlyAuthError(error));
    } finally {
      googleSigninButton.disabled = false;
    }
  });

  signoutButton.addEventListener('click', async () => {
    showHostAuthError('');
    try {
      await signOut(firebaseAuth);
    } catch (error) {
      showHostAuthError(friendlyAuthError(error));
    }
  });
}

initialiseHostFirebase();
