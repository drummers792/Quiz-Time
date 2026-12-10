import { validateQuestionPack } from './question-pack.js';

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
const importSamplePackButton = document.querySelector('#import-sample-pack-button');
const refreshPacksButton = document.querySelector('#refresh-packs-button');
const packStatus = document.querySelector('#pack-status');
const packError = document.querySelector('#pack-error');
const createRoomButton = document.querySelector('#create-room-button');
const roomStatus = document.querySelector('#room-status');
const roomError = document.querySelector('#room-error');
const lobbyRoomCode = document.querySelector('#lobby-room-code');
const joinUrlElement = document.querySelector('#join-url');
const qrImage = document.querySelector('#qr-image');
const qrPlaceholderText = document.querySelector('#qr-placeholder-text');
const playerRoster = document.querySelector('#player-roster');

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
  importSamplePackButton.disabled = true;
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
    onValue,
    ref,
    runTransaction,
    set,
    signInWithEmailAndPassword,
    signInWithPopup,
    signOut,
  } = firebase;

  const loadedPacks = new Map();
  const maxPlayers = 7;
  let packLoadToken = 0;
  let activeHostUser = null;
  let selectedPackId = '';
  let selectedPack = null;
  let activeRoomCode = '';
  let unsubscribePlayers = null;
  let roomRestoreToken = 0;

  function updateCreateRoomButton() {
    createRoomButton.disabled = !(activeHostUser && selectedPack && !activeRoomCode);
  }

  function updateSelectedPackStatus() {
    selectedPackId = packSelect.value;
    selectedPack = loadedPacks.get(selectedPackId) || null;
    if (!selectedPack) {
      packStatus.textContent = 'No pack selected.';
      updateCreateRoomButton();
      return;
    }
    packStatus.textContent = `Selected “${selectedPack.title}” — ${selectedPack.questions.length} questions. Correct answers remain host-only.`;
    updateCreateRoomButton();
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

      if (validPacks.length === 0) {
        selectedPackId = '';
        selectedPack = null;
        updateCreateRoomButton();
        const option = document.createElement('option');
        option.textContent = invalidPacks.length > 0 ? 'No valid packs' : 'No packs found';
        packSelect.append(option);
        packSelect.disabled = true;
        packStatus.textContent = invalidPacks.length > 0
          ? 'Question packs were found but failed validation.'
          : 'No question packs exist yet. Import the sample pack or add one in Firebase.';
      } else {
        validPacks.forEach(([key, pack]) => {
          const option = document.createElement('option');
          option.value = key;
          option.textContent = `${pack.title} (${pack.questions.length})`;
          packSelect.append(option);
        });
        packSelect.disabled = false;
        updateSelectedPackStatus();
      }

      if (invalidPacks.length > 0) {
        const details = invalidPacks
          .slice(0, 2)
          .map(([key, errors]) => `${key}: ${errors[0]}`)
          .join(' ');
        showPackError(`Malformed question pack data. ${details}`);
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

  function renderLobbyPlayers(players) {
    const entries = Object.entries(players || {})
      .filter(([, player]) => player && typeof player.name === 'string')
      .sort(([, a], [, b]) => (a.joinedAt || 0) - (b.joinedAt || 0));
    const connectedCount = entries.filter(([, player]) => player.connected !== false).length;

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

      const label = document.createElement('span');
      label.textContent = `Player ${index + 1}${player && !connected ? ' · offline' : ''}`;
      const name = document.createElement('strong');
      name.textContent = player ? player.name : 'Waiting';
      slot.append(label, name);
      playerRoster.append(slot);
    }

    roomStatus.textContent = `Room ${activeRoomCode} live — ${connectedCount}/${maxPlayers} players connected.`;
  }

  function joinUrlForRoom(roomCode) {
    return new URL(`play.html?room=${encodeURIComponent(roomCode)}`, window.location.href);
  }

  function activateRoom(roomCode) {
    activeRoomCode = roomCode;
    localStorage.setItem('quiz-time-active-room', roomCode);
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

    if (unsubscribePlayers) {
      unsubscribePlayers();
    }
    unsubscribePlayers = onValue(
      ref(firebaseDatabase, `sessions/${roomCode}/players`),
      (snapshot) => renderLobbyPlayers(snapshot.val() || {}),
      (error) => showRoomError(friendlyDatabaseError(error)),
    );
    updateCreateRoomButton();
  }

  function resetRoomUi() {
    roomRestoreToken += 1;
    if (unsubscribePlayers) {
      unsubscribePlayers();
      unsubscribePlayers = null;
    }
    activeRoomCode = '';
    localStorage.removeItem('quiz-time-active-room');
    lobbyRoomCode.textContent = '------';
    joinUrlElement.textContent = 'Create a room to show the join link';
    qrImage.hidden = true;
    qrImage.removeAttribute('src');
    qrPlaceholderText.hidden = false;
    qrPlaceholderText.textContent = 'QR appears after room creation';
    renderEmptyRoster();
    roomStatus.textContent = 'No live room.';
    showRoomError('');
  }

  qrImage.addEventListener('error', () => {
    qrImage.hidden = true;
    qrPlaceholderText.hidden = false;
    qrPlaceholderText.textContent = 'QR unavailable — use the printed join link';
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

  async function createRoom() {
    if (!activeHostUser || !selectedPack || activeRoomCode) {
      return;
    }

    showRoomError('');
    createRoomButton.disabled = true;
    createRoomButton.textContent = 'Creating…';
    roomStatus.textContent = 'Creating a room…';

    try {
      for (let attempt = 0; attempt < 6; attempt += 1) {
        const roomCode = generateRoomCode();
        const result = await runTransaction(
          ref(firebaseDatabase, `sessions/${roomCode}`),
          (current) => {
            if (current !== null) {
              return undefined;
            }
            return {
              meta: {
                hostUid: activeHostUser.uid,
                packId: selectedPackId,
                state: 'lobby',
                questionIndex: 0,
                maxPlayers,
                createdAt: Date.now(),
                updatedAt: Date.now(),
              },
            };
          },
        );

        if (result.committed) {
          activateRoom(roomCode);
          return;
        }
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

  createRoomButton.addEventListener('click', () => {
    void createRoom();
  });

  packSelect.addEventListener('change', updateSelectedPackStatus);
  refreshPacksButton.addEventListener('click', () => {
    void loadQuestionPacks();
  });
  importSamplePackButton.addEventListener('click', () => {
    void importSamplePack();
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
    } else {
      packLoadToken += 1;
      selectedPackId = '';
      selectedPack = null;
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
