import { initializeApp } from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js';
import { getAuth } from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js';
import { getDatabase } from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-database.js';
import {
  initializeAppCheck,
  ReCaptchaEnterpriseProvider,
  ReCaptchaV3Provider,
} from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-app-check.js';
import { appCheckConfig, firebaseConfig } from './firebase-config.js';

export {
  GoogleAuthProvider,
  onAuthStateChanged,
  signInAnonymously,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
} from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js';

export {
  get,
  onDisconnect,
  onValue,
  push,
  ref,
  runTransaction,
  serverTimestamp,
  set,
  update,
} from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-database.js';

export const firebaseApp = initializeApp(firebaseConfig);

const isLocalhost = ['localhost', '127.0.0.1'].includes(window.location.hostname);
const localAppCheckDebugToken = isLocalhost ? window.localStorage.getItem('quiz-time-app-check-debug-token') : '';
if (localAppCheckDebugToken) {
  window.FIREBASE_APPCHECK_DEBUG_TOKEN = localAppCheckDebugToken === 'true' ? true : localAppCheckDebugToken;
}

function createAppCheckProvider() {
  return appCheckConfig.provider === 'recaptcha-v3'
    ? new ReCaptchaV3Provider(appCheckConfig.siteKey)
    : new ReCaptchaEnterpriseProvider(appCheckConfig.siteKey);
}

export const firebaseAppCheck = appCheckConfig.siteKey
  ? initializeAppCheck(firebaseApp, {
    provider: createAppCheckProvider(),
    isTokenAutoRefreshEnabled: true,
  })
  : null;

export const firebaseAuth = getAuth(firebaseApp);
export const firebaseDatabase = getDatabase(firebaseApp);
