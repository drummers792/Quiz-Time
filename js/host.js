const panels = document.querySelectorAll('[data-state-panel]');
const buttons = document.querySelectorAll('[data-state-button]');
const presenter = document.querySelector('.host-presenter');
const poseImage = document.querySelector('#host-pose');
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

let hostTimers = [];
let activeMoment = 'idle';
const quipPositions = {};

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

function setQuip(text) {
  quipText.textContent = text;
  speech.classList.remove('quip-change');
  void speech.offsetWidth;
  speech.classList.add('quip-change');
}

function nextQuipIndex(moment) {
  const count = moments[moment].quips.length;
  quipPositions[moment] = ((quipPositions[moment] ?? -1) + 1) % count;
  return quipPositions[moment];
}

function randomQuipIndex(moment) {
  return Math.floor(Math.random() * moments[moment].quips.length);
}

function setMoment(moment, quipIndex = 0) {
  activeMoment = moment;
  const config = moments[moment];
  presenter.dataset.pose = config.pose;
  poseImage.src = `assets/host/buzz-${config.pose}.webp`;
  poseImage.alt = `Buzz, the robot quiz host — ${config.pose} pose`;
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

function scheduleReveal() {
  let celebrating = true;
  setMoment('correct', 0);

  addHostTimer(() => {
    celebrating = !celebrating;
    setMoment(celebrating ? 'correct' : 'wrong', randomQuipIndex(celebrating ? 'correct' : 'wrong'));
  }, 4300, true);
}

function scheduleFinished() {
  setMoment('finale', nextQuipIndex('finale'));
  addHostTimer(() => {
    setQuip(moments.finale.quips[nextQuipIndex('finale')]);
  }, 5200, true);
}

function scheduleHost(state) {
  clearHostTimers();

  if (state === 'question') {
    scheduleQuestion();
  } else if (state === 'reveal') {
    scheduleReveal();
  } else if (state === 'finished') {
    scheduleFinished();
  } else {
    scheduleLobby();
  }
}

function showState(state) {
  panels.forEach((panel) => {
    panel.hidden = panel.dataset.statePanel !== state;
  });

  buttons.forEach((button) => {
    button.setAttribute('aria-pressed', String(button.dataset.stateButton === state));
  });

  scheduleHost(state);
}

buttons.forEach((button) => {
  button.addEventListener('click', () => showState(button.dataset.stateButton));
});

scheduleHost('lobby');
