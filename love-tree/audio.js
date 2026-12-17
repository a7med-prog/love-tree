(function () {
  "use strict";

  const cfg = window.LoveTreeConfig || {};
  const musicCfg = cfg.music || {};

  function midiToFreq(midi) {
    return 440 * Math.pow(2, (midi - 69) / 12);
  }

  class AudioEngine {
    constructor() {
      this.src = musicCfg.src || "";
      this.targetVolume = typeof musicCfg.volume === "number" ? musicCfg.volume : 0.65;
      this.isPlaying = false;
      this.isMuted = false;
      this.mode = "none"; // "mp3" | "synth" | "none"

      this.audioEl = null;
      this.mp3State = this.src ? "loading" : "unavailable"; // "loading" | "ready" | "failed" | "unavailable"

      this.ctx = null;
      this.masterGain = null;
      this.delayNode = null;
      this.schedulerId = null;
      this.stepIndex = 0;
      this.fadeTimer = null;
      this.onStateChange = null;

      // Dreamy 4-bar romantic ballad loop (Am9 -> Fmaj7 -> Cmaj7 -> G6)
      // Each step = 380ms
      this.sequence = [
        // Bar 1: Am9
        { bass: 45, chord: [52, 57, 60, 64], melody: 72 }, // A2 | E3 A3 C4 E4 | C5
        { melody: 71 },                                  // B4
        { chord: [64], melody: 69 },                     // E4 | A4
        { melody: 64 },                                  // E4
        { chord: [60, 64], melody: 71 },                 // C4 E4 | B4
        { melody: 72 },                                  // C5
        { chord: [59], melody: 76 },                     // B3 | E5
        { melody: null },

        // Bar 2: Fmaj7
        { bass: 41, chord: [48, 53, 57, 60], melody: 74 }, // F2 | C3 F3 A3 C4 | D5
        { melody: 72 },                                  // C5
        { chord: [64], melody: 69 },                     // E4 | A4
        { melody: 67 },                                  // G4
        { chord: [60, 64], melody: 69 },                 // C4 E4 | A4
        { melody: 72 },                                  // C5
        { chord: [60], melody: 69 },                     // C4 | A4
        { melody: null },

        // Bar 3: Cmaj7
        { bass: 48, chord: [55, 60, 64, 67], melody: 71 }, // C3 | G3 C4 E4 G4 | B4
        { melody: 72 },                                  // C5
        { chord: [64], melody: 76 },                     // E4 | E5
        { melody: 74 },                                  // D5
        { chord: [60, 64], melody: 72 },                 // C4 E4 | C5
        { melody: 71 },                                  // B4
        { chord: [59], melody: 67 },                     // B3 | G4
        { melody: null },

        // Bar 4: G6 -> E7sus4 feel
        { bass: 43, chord: [50, 55, 59, 64], melody: 69 }, // G2 | D3 G3 B3 E4 | A4
        { melody: 71 },                                  // B4
        { chord: [62], melody: 74 },                     // D4 | D5
        { melody: 72 },                                  // C5
        { chord: [59, 62], melody: 71 },                 // B3 D4 | B4
        { melody: 67 },                                  // G4
        { chord: [59], melody: 64 },                     // B3 | E4
        { melody: null },
      ];

      this._preloadMp3();
    }

    _preloadMp3() {
      if (!this.src) return;
      const el = new Audio();
      el.src = this.src;
      el.loop = true;
      el.preload = "auto";
      el.volume = 0;

      el.addEventListener("canplay", () => {
        if (this.mp3State === "loading") {
          this.mp3State = "ready";
        }
      });

      el.addEventListener("error", () => {
        this.mp3State = "failed";
        if (this.mode === "mp3" && this.isPlaying) {
          // Gracefully switch to built-in melody if MP3 failed after click
          this._startSynth();
        }
      });

      this.audioEl = el;
    }

    _ensureAudioContext() {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;

      if (!this.ctx) {
        this.ctx = new AudioCtx();

        this.masterGain = this.ctx.createGain();
        this.masterGain.gain.setValueAtTime(0.0001, this.ctx.currentTime);

        const masterFilter = this.ctx.createBiquadFilter();
        masterFilter.type = "lowpass";
        masterFilter.frequency.setValueAtTime(1650, this.ctx.currentTime);
        masterFilter.Q.setValueAtTime(0.6, this.ctx.currentTime);

        // Soft ambient echo
        const delay = this.ctx.createDelay(1.0);
        delay.delayTime.setValueAtTime(0.32, this.ctx.currentTime);

        const feedback = this.ctx.createGain();
        feedback.gain.setValueAtTime(0.24, this.ctx.currentTime);

        const echoFilter = this.ctx.createBiquadFilter();
        echoFilter.type = "lowpass";
        echoFilter.frequency.setValueAtTime(950, this.ctx.currentTime);

        masterFilter.connect(this.masterGain);
        masterFilter.connect(delay);
        delay.connect(echoFilter);
        echoFilter.connect(feedback);
        feedback.connect(delay);
        echoFilter.connect(this.masterGain);

        this.masterGain.connect(this.ctx.destination);
        this.inputNode = masterFilter;
      }

      if (this.ctx.state === "suspended") {
        this.ctx.resume().catch(() => {});
      }

      return this.ctx;
    }

    _playNote(midi, durationSec, gainAmount, isWarmPad) {
      if (!this.ctx || !this.inputNode) return;
      const now = this.ctx.currentTime;
      const freq = midiToFreq(midi);

      const osc1 = this.ctx.createOscillator();
      const osc2 = this.ctx.createOscillator();
      const noteGain = this.ctx.createGain();

      osc1.type = "sine";
      osc1.frequency.setValueAtTime(freq, now);

      osc2.type = isWarmPad ? "sine" : "triangle";
      osc2.frequency.setValueAtTime(isWarmPad ? freq * 2 : freq, now);

      const subGain = this.ctx.createGain();
      subGain.gain.setValueAtTime(isWarmPad ? 0.08 : 0.24, now);

      osc1.connect(noteGain);
      osc2.connect(subGain);
      subGain.connect(noteGain);
      noteGain.connect(this.inputNode);

      const attack = isWarmPad ? 0.045 : 0.016;
      noteGain.gain.setValueAtTime(0.0001, now);
      noteGain.gain.linearRampToValueAtTime(gainAmount, now + attack);
      noteGain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);

      osc1.start(now);
      osc2.start(now);
      osc1.stop(now + durationSec + 0.05);
      osc2.stop(now + durationSec + 0.05);
    }

    _tickSynth() {
      if (!this.isPlaying || this.isMuted || this.mode !== "synth") return;
      const step = this.sequence[this.stepIndex % this.sequence.length];
      this.stepIndex++;

      if (step.bass) {
        this._playNote(step.bass, 2.5, 0.14, true);
      }
      if (step.chord) {
        step.chord.forEach((n, idx) => {
          setTimeout(() => {
            if (this.isPlaying && !this.isMuted && this.mode === "synth") {
              this._playNote(n, 1.8, 0.055, true);
            }
          }, idx * 28);
        });
      }
      if (step.melody) {
        this._playNote(step.melody, 1.55, 0.135, false);
      }
    }

    _startSynth() {
      if (this.mode === "synth" && this.isPlaying && this.schedulerId) return;
      const ctx = this._ensureAudioContext();
      if (!ctx) return;

      this.mode = "synth";
      this.isPlaying = true;
      this.isMuted = false;

      const now = ctx.currentTime;
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setValueAtTime(Math.max(this.masterGain.gain.value, 0.0001), now);
      this.masterGain.gain.linearRampToValueAtTime(this.targetVolume * 0.85, now + 0.6);

      if (this.schedulerId) {
        clearInterval(this.schedulerId);
      }
      this._tickSynth();
      this.schedulerId = setInterval(() => this._tickSynth(), 380);
      this._notify();
    }

    _fadeAudioElement(toVol, durationMs, onDone) {
      if (!this.audioEl) return;
      if (this.fadeTimer) clearInterval(this.fadeTimer);

      const startVol = this.audioEl.volume;
      const steps = 16;
      const stepMs = Math.max(15, durationMs / steps);
      let current = 0;

      this.fadeTimer = setInterval(() => {
        current++;
        const ratio = Math.min(1, current / steps);
        this.audioEl.volume = Math.max(0, Math.min(1, startVol + (toVol - startVol) * ratio));
        if (ratio >= 1) {
          clearInterval(this.fadeTimer);
          this.fadeTimer = null;
          if (onDone) onDone();
        }
      }, stepMs);
    }

    /**
     * Must be called synchronously inside a user click/tap handler
     * so mobile browsers (especially iOS Safari / WhatsApp in-app) unlock audio.
     */
    start() {
      // Always unlock Web Audio synchronously on first gesture
      this._ensureAudioContext();
      this.stepIndex = 0;
      this.isMuted = false;
      this.isPlaying = true;

      if (this.audioEl && this.mp3State !== "failed" && this.mp3State !== "unavailable") {
        this.mode = "mp3";
        this.audioEl.currentTime = 0;
        this.audioEl.volume = 0.02;
        const playPromise = this.audioEl.play();
        if (playPromise && typeof playPromise.then === "function") {
          playPromise
            .then(() => {
              this._fadeAudioElement(this.targetVolume, 900);
              this._notify();
            })
            .catch(() => {
              // Fallback to built-in romantic piano if MP3 is missing or blocked
              this._startSynth();
            });
        } else {
          this._fadeAudioElement(this.targetVolume, 900);
        }
        this._notify();
        return;
      }

      this._startSynth();
    }

    toggleMute() {
      if (!this.isPlaying && this.mode === "none") {
        this.start();
        return;
      }

      this.isMuted = !this.isMuted;

      if (this.mode === "mp3" && this.audioEl) {
        if (this.isMuted) {
          this._fadeAudioElement(0, 220, () => {
            if (this.isMuted && this.audioEl) this.audioEl.pause();
          });
        } else {
          this.audioEl.play().catch(() => {});
          this._fadeAudioElement(this.targetVolume, 300);
        }
      } else if (this.mode === "synth" && this.ctx && this.masterGain) {
        if (this.ctx.state === "suspended") {
          this.ctx.resume().catch(() => {});
        }
        const now = this.ctx.currentTime;
        this.masterGain.gain.cancelScheduledValues(now);
        this.masterGain.gain.setValueAtTime(Math.max(this.masterGain.gain.value, 0.0001), now);
        if (this.isMuted) {
          this.masterGain.gain.linearRampToValueAtTime(0.0001, now + 0.25);
        } else {
          this.masterGain.gain.linearRampToValueAtTime(this.targetVolume * 0.85, now + 0.35);
        }
      }

      this._notify();
    }

    getLabel() {
      if (this.isMuted) return "Muted";
      if (this.mode === "mp3") {
        return musicCfg.title || "Music";
      }
      return musicCfg.fallbackTitle || "Romantic Melody";
    }

    _notify() {
      if (typeof this.onStateChange === "function") {
        this.onStateChange({
          isPlaying: this.isPlaying && !this.isMuted,
          isMuted: this.isMuted,
          mode: this.mode,
          label: this.getLabel(),
        });
      }
    }
  }

  window.LoveTreeAudio = new AudioEngine();
})();
