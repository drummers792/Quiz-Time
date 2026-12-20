import {
  HOST_COMMAND_LABELS,
  hostControlAvailability,
  isHostCommandType,
  totalQuestionCountForMeta,
} from './host-control.js';

const authCard = document.querySelector('#remote-auth-card');
const connectCard = document.querySelector('#remote-connect-card');
const controlCard = document.querySelector('#remote-control-card');
const signinForm = document.querySelector('#remote-signin-form');
const emailInput = document.querySelector('#remote-email');
const passwordInput = document.querySelector('#remote-password');
const emailSigninButton = document.querySelector('#remote-email-signin-button');
const googleSigninButton = document.querySelector('#remote-google-signin-button');
const signoutButton = document.querySelector('#remote-signout-button');
const controlSignoutButton = document.querySelector('#remote-control-signout-button');
const authError = document.querySelector('#remote-auth-error');
const authDiagnostic = document.querySelector('#remote-auth-diagnostic');
const connectForm = document.querySelector('#remote-connect-form');
const roomCodeInput = document.querySelector('#remote-room-code');
const connectButton = document.querySelector('#remote-connect-button');
const connectError = document.querySelector('#remote-connect-error');
const changeRoomButton = document.querySelector('#remote-change-room-button');
const activeRoomLabel = document.querySelector('#remote-active-room');
const tvStatus = document.querySelector('#remote-tv-status');
const networkStatus = document.querySelector('#remote-network-status');
const stageLabel = document.querySelector('#remote-stage-label');
const questionLabel = document.querySelector('#remote-question-label');
const playerLabel = document.querySelector('#remote-player-label');
const automationLabel = document.querySelector('#remote-automation-label');
const startButton = document.querySelector('#remote-start-button');
const nextButton = document.querySelector('#remote-next-button');
const revealButton = document.querySelector('#remote-reveal-button');
const automationButton = document.querySelector('#remote-automation-button');
const endButton = document.querySelector('#remote-end-button');
const commandStatus = document.querySelector('#remote-command-status');
const controlError = document.querySelector('#remote-control-error');

const STATE_LABELS = {
  lobby: 'Lobby open',
  'specialist-select': 'Specialist selection',
  'round-intro': 'Round introduction',
  'wager-select': 'Wager selection',
  question: 'Question live',
  reveal: 'Answer reveal',
  finished: 'Finished',
};

const AUTOMATION_LABELS = {
  manual: 'Manual',
  questions: 'Auto questions',
  full: 'Fully automatic',
};

let firebaseApi = null;
let activeUser = null;
let activeRoomCode = '';
let liveMeta = null;
let livePlayers = {};
let liveCommands = {};
let liveHostPresence = null;
let lastCommandId = '';
let autoConnectAttempted = false;
let unsubscribeMeta = null;
let unsubscribePlayers = null;
let unsubscribeCommands = null;
let unsubscribeHostPresence = null;

function metaRevision(meta) {
  const revision = Number(meta?.updatedAt);
  return Number.isFinite(revision) ? revision : 0;
}

function normaliseRoomCode(value) {
  return String(value || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
}

function showAuthError(message) {
  authError.textContent = message;
  authError.hidden = !message;
}

function showConnectError(message) {
  connectError.textContent = message;
  connectError.hidden = !message;
}

function showControlError(message) {
  controlError.textContent = message;
  controlError.hidden = !message;
}

function setPill(element, text, tone = 'neutral') {
  element.textContent = text;
  element.classList.remove('is-good', 'is-warning', 'is-error');
  if (tone !== 'neutral') {
    element.classList.add(`is-${tone}`);
  }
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
    return 'Permission denied. Publish the latest database rules and use the host account that created this room.';
  }
  if (/network|unavailable/i.test(code)) {
    return 'The Realtime Database could not be reached. Check the network connection.';
  }
  return `The remote-control database operation failed. (${code})`;
}

function connectedPlayerEntries() {
  return Object.entries(livePlayers || {})
    .filter(([, player]) => player && player.connected !== false)
    .sort(([, a], [, b]) => (a.joinedAt || 0) - (b.joinedAt || 0));
}

function remoteControls() {
  const connectedEntries = connectedPlayerEntries();
  return hostControlAvailability(liveMeta, {
    connectedPlayerCount: connectedEntries.length,
    allPlayersSelected: connectedEntries.length > 0 && connectedEntries.every(([, player]) => Boolean(player?.specialistSubject)),
  });
}

function renderCommandStatus() {
  if (!commandStatus) {
    return;
  }
  commandStatus.classList.remove('is-good', 'is-warning', 'is-error');
  const latestEntry = Object.entries(liveCommands || {})
    .sort(([, a], [, b]) => (b.createdAt || 0) - (a.createdAt || 0))[0];
  const commandId = lastCommandId || latestEntry?.[0] || '';
  const command = commandId ? liveCommands?.[commandId] : null;
  if (!command) {
    commandStatus.textContent = lastCommandId
      ? 'Sending command to the TV…'
      : 'The TV executes each command and reports back here.';
    if (lastCommandId) {
      commandStatus.classList.add('is-warning');
    }
    return;
  }

  const label = HOST_COMMAND_LABELS[command.type] || 'Remote command';
  if (command.status === 'pending' || command.status === 'processing') {
    commandStatus.textContent = `Waiting for TV: ${label}.`;
    commandStatus.classList.add('is-warning');
  } else if (command.status === 'completed') {
    commandStatus.textContent = `TV completed: ${label}.`;
    commandStatus.classList.add('is-good');
  } else if (command.status === 'ignored') {
    commandStatus.textContent = `Ignored: ${command.message || 'the room changed before the command arrived.'}`;
    commandStatus.classList.add('is-warning');
  } else if (command.status === 'error') {
    commandStatus.textContent = command.message || `${label} failed on the TV.`;
    commandStatus.classList.add('is-error');
  } else {
    commandStatus.textContent = 'The TV executes each command and reports back here.';
  }
}

function renderRemote() {
  if (!activeRoomCode) {
    return;
  }

  const controls = remoteControls();
  const state = liveMeta?.state || 'lobby';
  const connectedCount = connectedPlayerEntries().length;
  const totalQuestions = totalQuestionCountForMeta(liveMeta);
  const questionIndex = Number.isInteger(liveMeta?.questionIndex) ? liveMeta.questionIndex : 0;
  const automationMode = AUTOMATION_LABELS[liveMeta?.automationMode] || 'Manual';

  activeRoomLabel.textContent = activeRoomCode;
  stageLabel.textContent = STATE_LABELS[state] || state;
  questionLabel.textContent = totalQuestions > 0
    ? `${Math.min(questionIndex + 1, totalQuestions)} of ${totalQuestions}`
    : '—';
  playerLabel.textContent = `${connectedCount} connected`;
  automationLabel.textContent = liveMeta?.automationMode && liveMeta.automationMode !== 'manual'
    ? `${automationMode}${liveMeta.automationPaused === true ? ' — paused' : ''}`
    : automationMode;

  if (liveHostPresence?.connected === true) {
    setPill(tvStatus, 'TV connected', 'good');
  } else {
    setPill(tvStatus, 'TV not connected', 'warning');
  }

  startButton.disabled = !controls.canStart;
  startButton.textContent = controls.startLabel;
  nextButton.disabled = !controls.canAdvance;
  nextButton.textContent = controls.nextLabel;
  revealButton.disabled = !controls.canReveal;
  revealButton.textContent = controls.revealLabel;
  automationButton.disabled = !controls.canToggleAutomation;
  automationButton.textContent = controls.automationLabel;
  endButton.disabled = !controls.canEnd;

  renderCommandStatus();
}

function unsubscribeRoom() {
  if (unsubscribeMeta) {
    unsubscribeMeta();
    unsubscribeMeta = null;
  }
  if (unsubscribePlayers) {
    unsubscribePlayers();
    unsubscribePlayers = null;
  }
  if (unsubscribeCommands) {
    unsubscribeCommands();
    unsubscribeCommands = null;
  }
  if (unsubscribeHostPresence) {
    unsubscribeHostPresence();
    unsubscribeHostPresence = null;
  }
}

function updateRoomUrl(roomCode) {
  const url = new URL(window.location.href);
  if (roomCode) {
    url.searchParams.set('room', roomCode);
  } else {
    url.searchParams.delete('room');
  }
  window.history.replaceState({}, '', `${url.pathname}${url.search}${url.hash}`);
}

function leaveRemoteRoom({ keepStoredRoom = false } = {}) {
  unsubscribeRoom();
  activeRoomCode = '';
  liveMeta = null;
  livePlayers = {};
  liveCommands = {};
  liveHostPresence = null;
  lastCommandId = '';
  controlCard.hidden = true;
  connectCard.hidden = !activeUser;
  if (!keepStoredRoom) {
    localStorage.removeItem('quiz-time-remote-room');
    updateRoomUrl('');
  }
}

function watchRemoteRoom(roomCode) {
  if (!firebaseApi) {
    return;
  }
  const { firebaseDatabase, onValue, ref } = firebaseApi;
  unsubscribeRoom();

  unsubscribeMeta = onValue(
    ref(firebaseDatabase, `sessions/${roomCode}/meta`),
    (snapshot) => {
      if (!snapshot.exists()) {
        liveMeta = null;
        showControlError('This room no longer exists. Ask the TV host to create a new room.');
      } else {
        liveMeta = snapshot.val() || {};
        showControlError('');
      }
      renderRemote();
    },
    (error) => showControlError(friendlyDatabaseError(error)),
  );
  unsubscribePlayers = onValue(
    ref(firebaseDatabase, `sessions/${roomCode}/players`),
    (snapshot) => {
      livePlayers = snapshot.val() || {};
      renderRemote();
    },
    () => {
      livePlayers = {};
      renderRemote();
    },
  );
  unsubscribeCommands = onValue(
    ref(firebaseDatabase, `sessions/${roomCode}/hostCommands`),
    (snapshot) => {
      liveCommands = snapshot.val() || {};
      renderRemote();
    },
    (error) => showControlError(friendlyDatabaseError(error)),
  );
  unsubscribeHostPresence = onValue(
    ref(firebaseDatabase, `sessions/${roomCode}/hostPresence`),
    (snapshot) => {
      liveHostPresence = snapshot.val() || null;
      renderRemote();
    },
    () => {
      liveHostPresence = null;
      renderRemote();
    },
  );
}

async function connectRemoteRoom(roomCode) {
  if (!firebaseApi || !activeUser) {
    showConnectError('Host sign-in is still loading. Wait a moment and try again.');
    return;
  }
  const { firebaseDatabase, get, ref } = firebaseApi;
  const normalisedCode = normaliseRoomCode(roomCode);
  if (!/^[A-Z0-9]{6}$/.test(normalisedCode)) {
    showConnectError('Enter the six-character room code shown on the TV.');
    roomCodeInput.focus();
    return;
  }

  showConnectError('');
  connectButton.disabled = true;
  connectButton.textContent = 'Connecting…';
  try {
    const snapshot = await get(ref(firebaseDatabase, `sessions/${normalisedCode}/meta`));
    if (!snapshot.exists()) {
      showConnectError('No live room exists for that code. Check the TV and try again.');
      return;
    }
    const meta = snapshot.val() || {};
    if (meta.hostUid !== activeUser.uid) {
      showConnectError('This host account did not create that room. Sign in with the TV host account.');
      return;
    }

    activeRoomCode = normalisedCode;
    localStorage.setItem('quiz-time-remote-room', normalisedCode);
    updateRoomUrl(normalisedCode);
    connectCard.hidden = true;
    controlCard.hidden = false;
    showControlError('');
    watchRemoteRoom(normalisedCode);
    renderRemote();
  } catch (error) {
    showConnectError(friendlyDatabaseError(error));
  } finally {
    connectButton.disabled = false;
    connectButton.textContent = 'Connect remote';
  }
}

async function sendHostCommand(type, button) {
  if (!firebaseApi || !activeUser || !activeRoomCode || !liveMeta || !isHostCommandType(type)) {
    return;
  }
  if (type === 'end-session' && !window.confirm(`End session for room ${activeRoomCode}? The room data will be kept.`)) {
    return;
  }

  const { firebaseDatabase, push, ref, set } = firebaseApi;
  const originalDisabled = button.disabled;
  button.disabled = true;
  showControlError('');
  try {
    const commandsRef = ref(firebaseDatabase, `sessions/${activeRoomCode}/hostCommands`);
    const commandRef = push(commandsRef);
    await set(commandRef, {
      type,
      createdAt: firebaseApi.serverTimestamp(),
      createdBy: activeUser.uid,
      expectedUpdatedAt: metaRevision(liveMeta),
      status: 'pending',
    });
    lastCommandId = commandRef.key;
    renderCommandStatus();
  } catch (error) {
    showControlError(friendlyDatabaseError(error));
  } finally {
    button.disabled = originalDisabled;
    renderRemote();
  }
}

function requestedRoomCode() {
  const queryRoom = normaliseRoomCode(new URLSearchParams(window.location.search).get('room'));
  if (/^[A-Z0-9]{6}$/.test(queryRoom)) {
    return queryRoom;
  }
  const storedRoom = normaliseRoomCode(localStorage.getItem('quiz-time-remote-room'));
  return /^[A-Z0-9]{6}$/.test(storedRoom) ? storedRoom : '';
}

function updateNetworkStatus() {
  const online = navigator.onLine;
  setPill(networkStatus, online ? 'Phone online' : 'Phone offline', online ? 'good' : 'error');
}

async function initialiseRemoteFirebase() {
  updateNetworkStatus();
  window.addEventListener('online', updateNetworkStatus);
  window.addEventListener('offline', updateNetworkStatus);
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
    onValue,
    push,
    ref,
    serverTimestamp,
    set,
    signInWithEmailAndPassword,
    signInWithPopup,
    signOut,
  } = firebase;

  firebaseApi = {
    firebaseDatabase,
    get,
    onValue,
    push,
    ref,
    serverTimestamp,
    set,
  };

  onAuthStateChanged(firebaseAuth, (user) => {
    const signedIn = Boolean(user && !user.isAnonymous);
    activeUser = signedIn ? user : null;
    authCard.hidden = signedIn;
    connectCard.hidden = !signedIn || Boolean(activeRoomCode);
    controlCard.hidden = !signedIn || !activeRoomCode;

    if (signedIn) {
      authDiagnostic.textContent = `Signed in: ${user.email || 'host account'}`;
      showAuthError('');
      if (!autoConnectAttempted) {
        autoConnectAttempted = true;
        const roomCode = requestedRoomCode();
        if (roomCode) {
          roomCodeInput.value = roomCode;
          void connectRemoteRoom(roomCode);
        }
      }
    } else {
      authDiagnostic.textContent = user?.isAnonymous ? 'Host sign-in required' : 'Signed out';
      autoConnectAttempted = false;
      leaveRemoteRoom({ keepStoredRoom: true });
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

  async function signOutRemote() {
    showAuthError('');
    try {
      leaveRemoteRoom();
      await signOut(firebaseAuth);
    } catch (error) {
      showAuthError(friendlyAuthError(error));
    }
  }

  signoutButton.addEventListener('click', () => {
    void signOutRemote();
  });
  controlSignoutButton.addEventListener('click', () => {
    void signOutRemote();
  });
}

connectForm.addEventListener('submit', (event) => {
  event.preventDefault();
  void connectRemoteRoom(roomCodeInput.value);
});

changeRoomButton.addEventListener('click', () => {
  leaveRemoteRoom();
  roomCodeInput.value = '';
  roomCodeInput.focus();
});

startButton.addEventListener('click', () => {
  void sendHostCommand('start-game', startButton);
});
nextButton.addEventListener('click', () => {
  void sendHostCommand('advance', nextButton);
});
revealButton.addEventListener('click', () => {
  void sendHostCommand('reveal', revealButton);
});
automationButton.addEventListener('click', () => {
  void sendHostCommand('toggle-automation', automationButton);
});
endButton.addEventListener('click', () => {
  void sendHostCommand('end-session', endButton);
});

initialiseRemoteFirebase();
