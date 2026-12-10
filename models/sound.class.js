/**
 * Manages all game audio using the Web Audio API for low-latency SFX
 * and lazy-loaded HTMLAudioElements for looping tracks (with graceful fallback).
 */
class SoundManager {
  static SFX_FILES = {
    bottleShatter: "audio/bottle-shattering.mp3",
    smash: "audio/smash-sound.mp3",
    coinCollect: "audio/coin-collect.mp3",
    win: "audio/win-sound.mp3",
    gameOver: "audio/game-over-sound.mp3",
    ouch: "audio/ouch-sound.mp3",
    endbossGrowl: "audio/endboss-growl.mp3",
    jump: "audio/jump.mp3",
    landing: "audio/landing.mp3",
    deathScream: "audio/death-scream.mp3",
  };

  static LOOP_FILES = {
    backgroundMusic: "audio/elpolloloco-background-music.mp3",
    bottleThrow: "audio/throwing-bottle.mp3",
    chicken: "audio/chicken-sound.mp3",
    smallChicken: "audio/chicken-small-sound.mp3",
    snore: "audio/snore-sound.mp3",
    endbossChicken: "audio/endboss-chicken-sound.mp3",
  };

  audioCtx = null;
  sfxBuffers = new Map();
  sfxLoading = false;
  htmlAudioCache = new Map();

  isMusicMuted = false;
  isSoundsMuted = false;
  wasMusicPlayingBeforeHide = false;

  /**
   * Creates a new SoundManager and restores mute state from localStorage.
   */
  constructor() {
    this.isMusicMuted = localStorage.getItem("isMusicMuted") === "true";
    this.isSoundsMuted = localStorage.getItem("isSoundsMuted") === "true";
  }

  /**
   * Unlocks the Web Audio API context on user gesture and pre-decodes short SFX.
   */
  unlock() {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (AudioCtx && !this.audioCtx) {
      try {
        this.audioCtx = new AudioCtx();
      } catch (_) {
        this.audioCtx = null;
      }
    }
    if (this.audioCtx && this.audioCtx.state === "suspended") {
      this.audioCtx.resume().catch(() => {});
    }
    if (this.audioCtx && !this.sfxLoading && window.location.protocol !== "file:") {
      this.sfxLoading = true;
      this.preloadSfxBuffers();
    }
  }

  /**
   * Fetches and decodes all short sound effects into Web Audio buffers.
   */
  preloadSfxBuffers() {
    Object.entries(SoundManager.SFX_FILES).forEach(([key, url]) => {
      fetch(url)
        .then((res) => (res.ok ? res.arrayBuffer() : Promise.reject()))
        .then((buf) => this.audioCtx.decodeAudioData(buf))
        .then((decoded) => {
          this.sfxBuffers.set(key, decoded);
        })
        .catch(() => {
          // Falls back silently to HTMLAudioElement if fetch/decode fails
        });
    });
  }

  /**
   * Lazily creates and caches an HTMLAudioElement for the given key and URL.
   * @param {string} key - Audio identifier.
   * @param {string} url - File path.
   * @param {boolean} [loop=false] - Whether the track should loop.
   * @returns {HTMLAudioElement}
   */
  getHtmlAudio(key, url, loop = false) {
    let audio = this.htmlAudioCache.get(key);
    if (!audio) {
      audio = new Audio(url);
      audio.loop = loop;
      audio.preload = "auto";
      this.htmlAudioCache.set(key, audio);
    }
    return audio;
  }

  /**
   * Plays a one-shot sound effect via Web Audio API (zero latency) or HTMLAudio fallback.
   * @param {string} key - Key in SoundManager.SFX_FILES.
   */
  playSfx(key) {
    if (this.isSoundsMuted) return;

    const buffer = this.sfxBuffers.get(key);
    if (this.audioCtx && buffer) {
      if (this.audioCtx.state === "suspended") {
        this.audioCtx.resume().catch(() => {});
      }
      const source = this.audioCtx.createBufferSource();
      source.buffer = buffer;
      source.connect(this.audioCtx.destination);
      source.start(0);
      return;
    }

    const url = SoundManager.SFX_FILES[key];
    if (!url) return;
    const audio = this.getHtmlAudio(key, url, false);
    audio.currentTime = 0;
    audio.play().catch(() => {});
  }

  /**
   * Plays a looping audio track if not already playing.
   * @param {string} key - Key in SoundManager.LOOP_FILES.
   * @param {boolean} [reset=false] - Whether to restart from 0.
   */
  playLoop(key, reset = false) {
    const isMusic = key === "backgroundMusic";
    if (isMusic ? this.isMusicMuted : this.isSoundsMuted) return;

    const url = SoundManager.LOOP_FILES[key];
    if (!url) return;
    const audio = this.getHtmlAudio(key, url, true);
    if (reset) {
      audio.currentTime = 0;
    }
    if (audio.paused) {
      audio.play().catch(() => {});
    }
  }

  /**
   * Stops a looping audio track.
   * @param {string} key - Key in SoundManager.LOOP_FILES.
   * @param {boolean} [reset=false] - Whether to reset currentTime to 0.
   */
  stopLoop(key, reset = false) {
    const audio = this.htmlAudioCache.get(key);
    if (!audio) return;
    if (!audio.paused) {
      audio.pause();
    }
    if (reset) {
      audio.currentTime = 0;
    }
  }

  /**
   * Pauses all active audio when the page/app goes to the background.
   */
  pauseAllForBackground() {
    const bg = this.htmlAudioCache.get("backgroundMusic");
    this.wasMusicPlayingBeforeHide = Boolean(bg && !bg.paused);
    this.stopLoop("backgroundMusic", false);
    this.stopAllGameplaySounds();
    if (this.audioCtx && this.audioCtx.state === "running") {
      this.audioCtx.suspend().catch(() => {});
    }
  }

  /**
   * Resumes audio after returning from background.
   */
  resumeAfterBackground() {
    if (this.audioCtx && this.audioCtx.state === "suspended") {
      this.audioCtx.resume().catch(() => {});
    }
    if (this.wasMusicPlayingBeforeHide && !this.isMusicMuted) {
      this.playLoop("backgroundMusic", false);
    }
  }

  // --- Public API (backwards-compatible) ---

  playEndbossGrowlSound() {
    this.playSfx("endbossGrowl");
  }

  playEndbossChickenSound() {
    this.playLoop("endbossChicken");
  }

  stopEndbossChickenSound() {
    this.stopLoop("endbossChicken");
  }

  playOuchSound() {
    this.playSfx("ouch");
  }

  playWinSound() {
    this.playSfx("win");
  }

  playGameOverSound() {
    this.playSfx("gameOver");
  }

  playCoinCollectSound() {
    this.playSfx("coinCollect");
  }

  playSmashSound() {
    this.playSfx("smash");
  }

  playSnoreSound() {
    this.playLoop("snore");
  }

  stopSnoreSound() {
    this.stopLoop("snore");
  }

  playChickenSound() {
    this.playLoop("chicken");
  }

  stopChickenSound() {
    this.stopLoop("chicken");
  }

  playSmallChickenSound() {
    this.playLoop("smallChicken");
  }

  stopSmallChickenSound() {
    this.stopLoop("smallChicken");
  }

  playBackgroundMusic() {
    this.playLoop("backgroundMusic");
  }

  pauseBackgroundMusic() {
    this.stopLoop("backgroundMusic", true);
  }

  playBottleThrowSound() {
    this.playLoop("bottleThrow", true);
  }

  stopBottleThrowSound() {
    this.stopLoop("bottleThrow", true);
  }

  playBottleShatterSound() {
    this.playSfx("bottleShatter");
  }

  playJumpSound() {
    this.playSfx("jump");
  }

  playLandingSound() {
    this.playSfx("landing");
  }

  playDeathScreamSound() {
    this.playSfx("deathScream");
  }

  stopAllGameplaySounds() {
    this.stopChickenSound();
    this.stopSmallChickenSound();
    this.stopEndbossChickenSound();
    this.stopSnoreSound();
    this.stopBottleThrowSound();
  }
}
