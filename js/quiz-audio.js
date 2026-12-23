const EFFECT_ASSETS = {
  select: 'assets/audio/sound-select.wav',
  join: 'assets/audio/sound-join.wav',
  submit: 'assets/audio/sound-submit.wav',
  start: 'assets/audio/sound-start.wav',
  question: 'assets/audio/sound-question.wav',
  tick: 'assets/audio/sound-tick.wav',
  timeup: 'assets/audio/sound-timeup.wav',
  reveal: 'assets/audio/sound-reveal.wav',
  correct: 'assets/audio/sound-correct.wav',
  wrong: 'assets/audio/sound-wrong.wav',
  finish: 'assets/audio/sound-finish.wav',
  'round-standard': 'assets/audio/sound-round-standard.wav',
  'round-true-false': 'assets/audio/sound-round-true-false.wav',
  'round-lightning': 'assets/audio/sound-round-lightning.wav',
  'round-double-points': 'assets/audio/sound-round-double-points.wav',
  'round-wager': 'assets/audio/sound-round-wager.wav',
  'round-specialist': 'assets/audio/sound-round-specialist.wav',
};
const MUSIC_ASSET = 'assets/audio/quiz-music-loop.mp3';

export function createQuizAudio({
  storageKey = 'quiz-time-audio-muted',
  musicVolume = 0.16,
  effectVolume = 0.72,
  voiceVolume = 0.9,
} = {}) {
  let context = null;
  let masterGain = null;
  let musicGain = null;
  let effectsGain = null;
  let voiceGain = null;
  let musicSource = null;
  let musicStartPromise = null;
  let musicWanted = false;
  let voiceSource = null;
  let voiceToken = 0;
  let voiceActiveUntil = 0;
  let unlockPromise = null;
  let hasUnlocked = false;
  let muted = localStorage.getItem(storageKey) === 'true';
  const categories = Object.fromEntries(['music', 'effects', 'countdown', 'voice'].map((category) => [
    category,
    localStorage.getItem(`${storageKey}-category-${category}`) !== 'false',
  ]));
  const buffers = new Map();
  const bufferPromises = new Map();

  function emit(type) {
    window.dispatchEvent(new CustomEvent('quiztime:audio', { detail: { type } }));
  }

  function isCategoryEnabled(category) {
    return categories[category] !== false;
  }

  function setCategoryEnabled(category, enabled) {
    if (!(category in categories)) {
      return false;
    }
    categories[category] = Boolean(enabled);
    localStorage.setItem(`${storageKey}-category-${category}`, String(categories[category]));
    if (category === 'music' && !categories.music) {
      stopMusic();
    }
    if (category === 'voice' && !categories.voice) {
      stopSpeaking();
    }
    emit(`category-${category}-${categories[category] ? 'on' : 'off'}`);
    return categories[category];
  }

  function effectCategory(name) {
    return ['tick', 'timeup'].includes(name) ? 'countdown' : 'effects';
  }

  function ensureContext() {
    if (context) {
      return context;
    }
    const AudioContextConstructor = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextConstructor) {
      return null;
    }

    context = new AudioContextConstructor();
    masterGain = context.createGain();
    musicGain = context.createGain();
    effectsGain = context.createGain();
    voiceGain = context.createGain();
    masterGain.gain.value = muted ? 0 : 1;
    musicGain.gain.value = musicVolume;
    effectsGain.gain.value = effectVolume;
    voiceGain.gain.value = voiceVolume;
    musicGain.connect(masterGain);
    effectsGain.connect(masterGain);
    voiceGain.connect(masterGain);
    masterGain.connect(context.destination);
    return context;
  }

  function canPlay() {
    return !muted && context?.state === 'running';
  }

  function suspendForLifecycle() {
    stopSpeaking();
    if (context?.state === 'running') {
      void context.suspend().catch(() => {});
    }
  }

  function resumeFromLifecycle() {
    if (document.hidden || muted || !hasUnlocked || context?.state !== 'suspended') {
      return;
    }
    void context.resume().catch(() => {});
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      suspendForLifecycle();
    } else {
      resumeFromLifecycle();
    }
  });
  window.addEventListener('pagehide', suspendForLifecycle);
  window.addEventListener('pageshow', resumeFromLifecycle);
  window.addEventListener('freeze', suspendForLifecycle);

  function decodeAudioData(audioContext, data) {
    return new Promise((resolve, reject) => {
      let settled = false;
      const succeed = (buffer) => {
        if (!settled) {
          settled = true;
          resolve(buffer);
        }
      };
      const fail = (error) => {
        if (!settled) {
          settled = true;
          reject(error);
        }
      };

      try {
        const promise = audioContext.decodeAudioData(data, succeed, fail);
        if (promise?.then) {
          promise.then(succeed, fail);
        }
      } catch (error) {
        fail(error);
      }
    });
  }

  function primeContextOutput(audioContext) {
    try {
      const silentBuffer = audioContext.createBuffer(1, 1, 22050);
      const source = audioContext.createBufferSource();
      source.buffer = silentBuffer;
      source.connect(audioContext.destination);
      source.onended = () => source.disconnect();
      source.start(0);
    } catch (error) {
      // Some browsers do not need or allow the silent-priming workaround.
    }
  }

  async function loadBuffer(url) {
    if (buffers.has(url)) {
      return buffers.get(url);
    }
    if (bufferPromises.has(url)) {
      return bufferPromises.get(url);
    }
    const promise = fetch(url)
      .then((response) => {
        if (!response.ok) {
          throw new Error(`Audio asset failed: ${url}`);
        }
        return response.arrayBuffer();
      })
      .then((data) => decodeAudioData(context, data))
      .then((buffer) => {
        buffers.set(url, buffer);
        bufferPromises.delete(url);
        return buffer;
      })
      .catch((error) => {
        bufferPromises.delete(url);
        throw error;
      });
    bufferPromises.set(url, promise);
    return promise;
  }

  async function preloadEffects() {
    await Promise.all(Object.values(EFFECT_ASSETS).map((url) => loadBuffer(url)));
  }

  async function unlock() {
    if (muted) {
      return false;
    }
    const audioContext = ensureContext();
    if (!audioContext) {
      return false;
    }

    if (audioContext.state === 'suspended') {
      try {
        const resumeAttempt = audioContext.resume();
        if (resumeAttempt?.catch) {
          resumeAttempt.catch(() => {});
        }
        primeContextOutput(audioContext);
      } catch (error) {
        // A non-activation event can fail; a later tap retries.
      }
    }

    if (unlockPromise) {
      return unlockPromise;
    }

    unlockPromise = (async () => {
      const deadline = Date.now() + 850;
      while (audioContext.state !== 'running' && Date.now() < deadline) {
        await new Promise((resolve) => window.setTimeout(resolve, 35));
      }
      if (audioContext.state !== 'running') {
        return false;
      }
      if (!hasUnlocked) {
        hasUnlocked = true;
        emit('unlocked');
      }
      void preloadEffects().catch(() => {});
      return true;
    })().finally(() => {
      unlockPromise = null;
    });
    return unlockPromise;
  }

  function duckMusic(amount = 0.28, holdSeconds = 0.65) {
    if (!context || !musicGain) {
      return;
    }
    const now = context.currentTime;
    musicGain.gain.cancelScheduledValues(now);
    musicGain.gain.setTargetAtTime(musicVolume * amount, now, 0.025);
    musicGain.gain.setTargetAtTime(musicVolume, now + holdSeconds, 0.35);
  }

  function startEffectBuffer(buffer) {
    if (!canPlay()) {
      return false;
    }
    const source = context.createBufferSource();
    source.buffer = buffer;
    source.connect(effectsGain);
    duckMusic();
    source.start();
    return true;
  }

  function play(name) {
    const url = EFFECT_ASSETS[name];
    if (!url || muted || !isCategoryEnabled(effectCategory(name))) {
      return false;
    }
    if (!canPlay()) {
      if (unlockPromise) {
        void unlockPromise.then((unlocked) => {
          if (unlocked) {
            play(name);
          }
        });
        return true;
      }
      return false;
    }
    const cached = buffers.get(url);
    if (cached) {
      const started = startEffectBuffer(cached);
      if (started) {
        emit(name);
      }
      return started;
    }

    void loadBuffer(url)
      .then((buffer) => {
        if (!canPlay() || !isCategoryEnabled(effectCategory(name))) {
          return;
        }
        if (startEffectBuffer(buffer)) {
          emit(name);
        }
      })
      .catch(() => {});
    return true;
  }

  async function startMusic() {
    if (muted || !isCategoryEnabled('music')) {
      return false;
    }
    musicWanted = true;
    if (!canPlay()) {
      if (unlockPromise) {
        void unlockPromise.then((unlocked) => {
          if (unlocked) {
            void startMusic();
          }
        });
        return true;
      }
      return false;
    }
    if (musicSource) {
      return true;
    }
    if (musicStartPromise) {
      return musicStartPromise;
    }

    musicStartPromise = loadBuffer(MUSIC_ASSET)
      .then((buffer) => {
        if (!musicWanted || !canPlay() || !isCategoryEnabled('music') || musicSource) {
          return Boolean(musicSource);
        }
        musicSource = context.createBufferSource();
        musicSource.buffer = buffer;
        musicSource.loop = true;
        musicSource.connect(musicGain);
        musicSource.start();
        emit('music');
        return true;
      })
      .catch(() => false)
      .finally(() => {
        musicStartPromise = null;
      });
    return musicStartPromise;
  }

  function stopMusic() {
    musicWanted = false;
    if (musicSource) {
      try {
        musicSource.stop();
      } catch (error) {
        // Source may already have stopped.
      }
      musicSource.disconnect();
      musicSource = null;
    }
  }

  function stopSpeaking() {
    voiceToken += 1;
    voiceActiveUntil = 0;
    if (voiceSource) {
      try {
        voiceSource.stop();
      } catch (error) {
        // Source may already have stopped.
      }
      voiceSource.disconnect();
      voiceSource = null;
    }
    if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
  }

  async function playVoiceClip(url) {
    if (muted || !url || !isCategoryEnabled('voice')) {
      return false;
    }
    try {
      if (unlockPromise) {
        await unlockPromise;
      }
      if (!canPlay()) {
        return false;
      }
      stopSpeaking();
      const token = ++voiceToken;
      const buffer = await loadBuffer(url);
      if (token !== voiceToken || !canPlay() || !isCategoryEnabled('voice')) {
        return false;
      }
      voiceSource = context.createBufferSource();
      voiceSource.buffer = buffer;
      voiceSource.connect(voiceGain);
      duckMusic(0.12, Math.max(0.8, buffer.duration * 0.72));
      voiceSource.onended = () => {
        if (voiceSource?.buffer === buffer) {
          voiceSource.disconnect();
          voiceSource = null;
          voiceActiveUntil = 0;
        }
      };
      voiceSource.start();
      voiceActiveUntil = Date.now() + (buffer.duration * 1000) + 250;
      emit('speech');
      return true;
    } catch (error) {
      return false;
    }
  }

  function pickSpeechVoice() {
    if (!('speechSynthesis' in window)) {
      return null;
    }
    const voices = window.speechSynthesis.getVoices();
    return voices.find((voice) => /natural|neural|ryan|sonia|libby|connor|mitchell/i.test(voice.name) && /^en[-_](GB|IE|AU|NZ)/i.test(voice.lang))
      || voices.find((voice) => /^en[-_](GB|IE|AU|NZ)/i.test(voice.lang) && /daniel|george|arthur|brian|male|ryan/i.test(voice.name))
      || voices.find((voice) => /^en[-_](GB|IE|AU|NZ)/i.test(voice.lang))
      || voices.find((voice) => /natural|neural|aria|andrew|brian|guy/i.test(voice.name) && /^en/i.test(voice.lang))
      || voices.find((voice) => /google.*english/i.test(voice.name))
      || voices.find((voice) => /^en/i.test(voice.lang))
      || voices[0]
      || null;
  }

  function speak(text, { rate = 0.98, pitch = 0.92, volume = 0.95 } = {}) {
    if (muted || !text || !isCategoryEnabled('voice') || !('speechSynthesis' in window)) {
      return false;
    }
    stopSpeaking();
    const utterance = new SpeechSynthesisUtterance(text);
    const voice = pickSpeechVoice();
    if (voice) {
      utterance.voice = voice;
      utterance.lang = voice.lang;
    }
    utterance.rate = rate;
    utterance.pitch = pitch;
    utterance.volume = volume;
    const speechToken = voiceToken;
    const clearSpeechTimer = () => {
      if (speechToken === voiceToken) {
        voiceActiveUntil = 0;
      }
    };
    utterance.onstart = () => emit('speech');
    utterance.onend = clearSpeechTimer;
    utterance.onerror = clearSpeechTimer;
    voiceActiveUntil = Date.now() + Math.min(11000, 1400 + ((text.length * 62) / rate));
    window.speechSynthesis.speak(utterance);
    return true;
  }

  function setMuted(nextMuted) {
    muted = Boolean(nextMuted);
    localStorage.setItem(storageKey, String(muted));
    if (masterGain && context) {
      masterGain.gain.setTargetAtTime(muted ? 0 : 1, context.currentTime, 0.02);
    }
    if (muted) {
      stopSpeaking();
    }
    emit(muted ? 'muted' : 'unmuted');
    return muted;
  }

  function isVoiceActive() {
    return Date.now() < voiceActiveUntil;
  }

  return {
    canPlay,
    isCategoryEnabled,
    isMuted: () => muted,
    isUnlocked: () => context?.state === 'running' && !unlockPromise,
    isVoiceActive,
    play,
    playVoiceClip,
    setCategoryEnabled,
    setMuted,
    speak,
    startMusic,
    stopMusic,
    stopSpeaking,
    unlock,
  };
}
