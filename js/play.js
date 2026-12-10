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
  activeRoomCode.textContent = roomCode;
  activePlayerName.textContent = nickname;
  joinCard.hidden = true;
  gameCard.hidden = false;
  playerPreviewNote.hidden = true;
  playerPreviewControls.hidden = true;
  showPlayerState('waiting');
}

function enterDemoPreview() {
  activeRoomCode.textContent = 'DEMO';
  activePlayerName.textContent = 'Preview';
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
    void joinLiveRoom(roomCode, nickname);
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

let playerFirebase = null;
let currentPlayerUser = null;
let unsubscribeLobbyPlayers = null;

function showJoinError(message) {
  joinError.textContent = message;
  joinError.hidden = !message;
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

function watchPlayerRoom(roomCode) {
  if (!playerFirebase) {
    return;
  }
  const { firebaseDatabase, onValue, ref } = playerFirebase;

  if (unsubscribeLobbyPlayers) {
    unsubscribeLobbyPlayers();
  }
  unsubscribeLobbyPlayers = onValue(
    ref(firebaseDatabase, `sessions/${roomCode}/players`),
    (snapshot) => {
      const players = snapshot.val() || {};
      const connectedCount = Object.values(players).filter((player) => player && player.connected !== false).length;
      waitingCopy.textContent = connectedCount > 1
        ? `${connectedCount} players are in the lobby. The game will begin when the quizmaster starts the first question.`
        : 'You are the first player in the lobby. The game will begin when the quizmaster starts the first question.';
      showPlayerState('waiting');
    },
    () => {
      waitingCopy.textContent = 'The lobby connection was interrupted. Your answer controller will reconnect when the network returns.';
      showPlayerState('waiting');
    },
  );
}

async function joinLiveRoom(roomCode, nickname) {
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
      return;
    }

    const playersSnapshot = await get(ref(firebaseDatabase, `sessions/${roomCode}/players`));
    const players = playersSnapshot.val() || {};
    const existingPlayer = players[currentPlayerUser.uid];
    const meta = metaSnapshot.val() || {};
    const maxPlayers = Number.isInteger(meta.maxPlayers) ? meta.maxPlayers : 7;

    if (meta.state !== 'lobby' && !existingPlayer) {
      showJoinError('That room has already started. Ask the host to create a new lobby.');
      return;
    }

    if (!existingPlayer && countJoinedPlayers(players) >= maxPlayers) {
      showJoinError('That room is full. Only seven players can join.');
      return;
    }

    const playerRef = ref(firebaseDatabase, `sessions/${roomCode}/players/${currentPlayerUser.uid}`);
    await set(playerRef, {
      name: nickname.slice(0, 24),
      joinedAt: existingPlayer?.joinedAt || serverTimestamp(),
      connected: true,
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
  } = firebase;

  playerFirebase = {
    firebaseDatabase,
    get,
    onDisconnect,
    onValue,
    ref,
    serverTimestamp,
    set,
  };

  onAuthStateChanged(firebaseAuth, (user) => {
    currentPlayerUser = user;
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

if (new URLSearchParams(window.location.search).get('demo') === '1') {
  enterDemoPreview();
}

initialisePlayerFirebase();
