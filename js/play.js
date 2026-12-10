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

function enterPreview(roomCode, nickname) {
  activeRoomCode.textContent = roomCode;
  activePlayerName.textContent = nickname;
  joinCard.hidden = true;
  gameCard.hidden = false;
  showPlayerState('waiting');
}

if (roomInput) {
  const params = new URLSearchParams(window.location.search);
  const roomFromUrl = normaliseRoomCode(params.get('room') || '');
  roomInput.value = roomFromUrl;

  roomInput.addEventListener('input', () => {
    roomInput.value = normaliseRoomCode(roomInput.value);
  });
}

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
    enterPreview(roomCode, nickname);
  });
}

stateButtons.forEach((button) => {
  button.addEventListener('click', () => showPlayerState(button.dataset.playerStateButton));
});

answerButtons.forEach((button) => {
  button.addEventListener('click', () => {
    const choiceText = button.querySelector('span:last-child')?.textContent || 'that answer';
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
    onAuthStateChanged,
    onValue,
    ref,
    signInAnonymously,
  } = firebase;

  onAuthStateChanged(firebaseAuth, (user) => {
    if (user) {
      setPlayerDiagnostic(playerAuthDiagnostic, user.isAnonymous ? 'Signed in anonymously' : 'Signed in', 'good');
      setPlayerDiagnostic(playerUidDiagnostic, shortPlayerUid(user.uid), 'good');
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

  try {
    await signInAnonymously(firebaseAuth);
  } catch (error) {
    setPlayerDiagnostic(playerAuthDiagnostic, 'Sign-in failed', 'error');
    joinError.textContent = friendlyPlayerAuthError(error);
    joinError.hidden = false;
  }
}

initialisePlayerFirebase();
